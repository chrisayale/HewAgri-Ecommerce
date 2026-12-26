/** Règles des ventes directes au comptoir (fonctions pures, voir controller.ventesdirectes.ts). */

export const DEVISES_VENTE = ['CDF', 'USD']
export const MODES_VENTE = ['cash', 'mobile_money']
const LIGNES_MAX = 50

export const arrondi = (n: number) => Math.round((n + Number.EPSILON) * 100) / 100
const texte = (v: any, max: number): string | null => (typeof v === 'string' || typeof v === 'number' ? String(v).trim().slice(0, max) || null : null)

export interface LigneVente { id_produit: number, qte: number, prix_unitaire: number, total: number }
export interface VenteValidee {
    cle_client: string, mode: 'cash' | 'mobile_money', currency: 'CDF' | 'USD', lignes: LigneVente[], total: number,
    client_nom: string | null, client_phone: string | null, montant_recu: number | null, monnaie_rendue: number | null,
    operateur: string | null, compte_numero: string | null, numero_transaction: string | null,
}

/** Contrôle la vente envoyée par le POS. Le total est toujours recalculé ici, jamais repris du client. */
export function validerVente(b: any, comptes: any[]): { erreur: string } | { vente: VenteValidee } {
    const cle_client = texte(b?.cle_client, 60)
    if (!cle_client) return { erreur: 'La clé de la vente est requise.' }
    if (!MODES_VENTE.includes(b.mode)) return { erreur: 'Choisissez le mode de paiement : espèces ou Mobile Money.' }
    if (!DEVISES_VENTE.includes(b.currency)) return { erreur: 'La devise doit être CDF ou USD.' }
    if (!Array.isArray(b.lignes) || !b.lignes.length) return { erreur: 'Ajoutez au moins un produit.' }
    if (b.lignes.length > LIGNES_MAX) return { erreur: `Une vente contient au maximum ${LIGNES_MAX} produits.` }

    const lignes: LigneVente[] = []
    for (const l of b.lignes) {
        const id_produit = Number(l?.id_produit), qte = Number(l?.qte), prix_unitaire = arrondi(Number(l?.prix_unitaire))
        if (!Number.isInteger(id_produit) || id_produit <= 0) return { erreur: 'Un produit de la vente est inconnu.' }
        // Le stock est compté en unités entières (Hasproducts.qte).
        if (!Number.isInteger(qte) || qte <= 0) return { erreur: 'La quantité doit être un nombre entier supérieur à 0.' }
        if (!(prix_unitaire > 0) || !Number.isFinite(prix_unitaire)) return { erreur: 'Le prix de chaque produit doit être supérieur à 0.' }
        if (lignes.some((x) => x.id_produit === id_produit)) return { erreur: 'Un même produit est présent deux fois dans la vente.' }
        lignes.push({ id_produit, qte, prix_unitaire, total: arrondi(qte * prix_unitaire) })
    }
    const total = arrondi(lignes.reduce((s, l) => s + l.total, 0))
    if (total > 1e12) return { erreur: 'Le total de la vente est trop élevé.' }

    const vente: VenteValidee = {
        cle_client, mode: b.mode, currency: b.currency, lignes, total,
        client_nom: texte(b.client_nom, 120), client_phone: texte(b.client_phone, 30),
        montant_recu: null, monnaie_rendue: null, operateur: null, compte_numero: null, numero_transaction: null,
    }
    if (vente.mode === 'cash') {
        // Montant reçu facultatif : non saisi = compte juste.
        const recu = b.montant_recu === undefined || b.montant_recu === null || b.montant_recu === '' ? total : arrondi(Number(b.montant_recu))
        if (!Number.isFinite(recu) || recu < total) return { erreur: 'Le montant reçu est inférieur au total de la vente.' }
        return { vente: { ...vente, montant_recu: recu, monnaie_rendue: arrondi(recu - total) } }
    }
    const compte = (comptes || []).find((c) => c?.numero && String(c.numero) === String(b.compte_numero))
    if (!compte) return { erreur: 'Choisissez un compte Mobile Money enregistré dans le profil de la coopérative.' }
    const numero_transaction = texte(b.numero_transaction, 60)?.replace(/\s+/g, '').toUpperCase() || null
    if (!numero_transaction || numero_transaction.length < 4) return { erreur: "Saisissez le numéro de transaction du message de l'opérateur." }
    return { vente: { ...vente, montant_recu: total, monnaie_rendue: 0, operateur: texte(compte.operateur, 40), compte_numero: texte(compte.numero, 30), numero_transaction } }
}

/** Prix proposé à la caisse : prix en ligne, sinon dernier prix vendu au comptoir, sinon coût d'achat. */
export function prixPropose({ est_en_ligne, prix_en_ligne, currency, dernier, cout }: {
    est_en_ligne?: boolean, prix_en_ligne?: number | null, currency?: string | null,
    dernier?: { prix: number, currency: string } | null, cout?: number | null,
}): { prix: number | null, currency: string, source: 'en_ligne' | 'derniere_vente' | 'cout' | null } {
    const devise = DEVISES_VENTE.includes(String(currency)) ? String(currency) : 'CDF'
    if (est_en_ligne && Number(prix_en_ligne) > 0) return { prix: Number(prix_en_ligne), currency: devise, source: 'en_ligne' }
    if (dernier && dernier.prix > 0) return { prix: dernier.prix, currency: dernier.currency, source: 'derniere_vente' }
    if (Number(cout) > 0) return { prix: Number(cout), currency: devise, source: 'cout' }
    return { prix: null, currency: devise, source: null }
}

/** Totaux de caisse par devise et par mode. Les ventes annulées sont comptées à part. */
export function syntheseVentes(ventes: { id: number, statut: string, mode: string, currency: string, total: any }[], lignes: { id_vente: number, id_produit: number, produit: string, unite?: string | null, qte: number, total: any }[]) {
    const vide = () => ({ cash: 0, mobile_money: 0, total: 0 })
    const devises: Record<string, { cash: number, mobile_money: number, total: number }> = { CDF: vide(), USD: vide() }
    const devise = new Map<number, string>()
    for (const v of ventes) {
        if (v.statut !== 'validee') continue
        devise.set(v.id, v.currency)
        const d = devises[v.currency], m = Number(v.total) || 0
        d[v.mode as 'cash' | 'mobile_money'] = arrondi(d[v.mode as 'cash' | 'mobile_money'] + m)
        d.total = arrondi(d.total + m)
    }
    const produits = new Map<number, any>()
    for (const l of lignes) {
        const dv = devise.get(l.id_vente)
        if (!dv) continue
        const p = produits.get(l.id_produit) || { id_produit: l.id_produit, produit: l.produit, unite: l.unite || null, qte: 0, CDF: 0, USD: 0 }
        p.qte += Number(l.qte) || 0
        p[dv] = arrondi(p[dv] + (Number(l.total) || 0))
        produits.set(l.id_produit, p)
    }
    return { nb_ventes: devise.size, nb_annulees: ventes.length - devise.size, devises, produits: [...produits.values()].sort((a, b) => b.qte - a.qte) }
}
