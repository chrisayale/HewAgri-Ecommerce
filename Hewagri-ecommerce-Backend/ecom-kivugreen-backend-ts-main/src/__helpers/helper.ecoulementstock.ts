import { toTime } from './helper.stockallocation'

/**
 * Analyse d'écoulement du stock d'une coopérative, par produit.
 *
 * - entré      = somme des approvisionnements (historiques de stock)
 * - écoulé     = entré - stock actuel (ventes + autres sorties)
 * - vitesse    = ventes payées des 90 derniers jours / 90 ; à défaut de
 *                ventes récentes, écoulé moyen depuis la première entrée
 *                (source 'estimee')
 * - couverture = stock actuel / vitesse (jours avant rupture)
 * - à commander = quantité pour couvrir 30 jours de ventes + le seuil critique
 */
export type EntreeStock = { id_produit: number, qte: number, date: any, id_membre?: number | null }
export type VenteStock = { id_produit: number, qte: number, prix_total?: number | null, currency?: string | null, date: any }
export type ProduitStock = {
    id_produit: number, id_hasproduct?: number | null, produit: string, image?: any, categorie?: string | null,
    unity?: string | null, qte: number, qte_critique?: number | null, cout_unitaire?: number | null,
    currency_cout?: string | null, dernier_mouvement?: any,
}

const JOUR = 86400000
const FENETRE_VENTES = 90
const HORIZON_REAPPRO = 30
const SEUIL_SURVEILLANCE = 14

// Date d'entrée saisie en JJ-MM-AAAA (jour local) : renvoyée en AAAA-MM-JJ sans décalage de fuseau.
const jourLocal = (t: number) => { const d = new Date(t); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}` }
const arrondi = (n: number, d = 2) => Math.round(n * 10 ** d) / 10 ** d
const temps = (d: any): number | null => { const t = toTime(d); return typeof t === "number" && Number.isFinite(t) && t > 0 ? t : null }

export const analyserEcoulement = ({ produits, entrees, ventes, aujourdhui = new Date() }: {
    produits: ProduitStock[], entrees: EntreeStock[], ventes: VenteStock[], aujourdhui?: Date
}) => {
    const maintenant = aujourdhui.getTime()
    const debutFenetre = maintenant - FENETRE_VENTES * JOUR

    const lignes = produits.map((p) => {
        const es = entrees.filter((e) => e.id_produit === p.id_produit)
        const vs = ventes.filter((v) => v.id_produit === p.id_produit)
        const qte = Math.max(0, Number(p.qte) || 0)
        const seuil = Math.max(0, Number(p.qte_critique) || 0)

        const datesEntree = es.map((e) => temps(e.date)).filter((t): t is number => t !== null)
        const premiere = datesEntree.length ? Math.min(...datesEntree) : null
        const derniere = datesEntree.length ? Math.max(...datesEntree) : null
        const entre = es.reduce((s, e) => s + (Number(e.qte) || 0), 0)
        const ecoule = Math.max(0, entre - qte)

        const datesVente = vs.map((v) => temps(v.date)).filter((t): t is number => t !== null)
        const derniereVente = datesVente.length ? Math.max(...datesVente) : null
        const qteVendue = vs.reduce((s, v) => s + (Number(v.qte) || 0), 0)
        const vendu90 = vs.filter((v) => (temps(v.date) ?? 0) >= debutFenetre).reduce((s, v) => s + (Number(v.qte) || 0), 0)
        const vendu30 = vs.filter((v) => (temps(v.date) ?? 0) >= maintenant - 30 * JOUR).reduce((s, v) => s + (Number(v.qte) || 0), 0)
        const chiffre: Record<string, number> = {}
        for (const v of vs) { const c = v.currency || 'CDF'; chiffre[c] = arrondi((chiffre[c] || 0) + (Number(v.prix_total) || 0)) }

        let vitesse = 0
        let source: 'ventes' | 'estimee' | 'aucune' = 'aucune'
        if (vendu90 > 0) { vitesse = vendu90 / FENETRE_VENTES; source = 'ventes' }
        else if (ecoule > 0 && premiere !== null) {
            vitesse = ecoule / Math.max(1, (maintenant - premiere) / JOUR); source = 'estimee'
        }
        const couverture = vitesse > 0 ? Math.floor(qte / vitesse) : null

        const statut = qte <= 0 ? 'rupture' : seuil > 0 && qte <= seuil ? 'critique'
            : couverture !== null && couverture <= SEUIL_SURVEILLANCE ? 'surveiller' : 'ok'
        const a_commander = statut === 'ok' ? 0 : Math.max(0, Math.ceil(vitesse * HORIZON_REAPPRO + seuil - qte))

        const finRupture = Math.max(derniereVente || 0, temps(p.dernier_mouvement) || 0)
        const jours = (t: number | null) => (t === null ? null : Math.max(0, Math.floor((maintenant - t) / JOUR)))

        return {
            id_produit: p.id_produit, id_hasproduct: p.id_hasproduct ?? null, produit: p.produit, image: p.image ?? null,
            categorie: p.categorie ?? null, unity: p.unity || 'kg',
            statut, qte_actuelle: arrondi(qte), seuil_critique: arrondi(seuil),
            entre_total: arrondi(entre), nb_entrees: es.length,
            nb_producteurs: new Set(es.map((e) => e.id_membre).filter((x) => x !== null && x !== undefined)).size,
            premiere_entree: premiere ? jourLocal(premiere) : null,
            derniere_entree: derniere ? jourLocal(derniere) : null,
            jours_depuis_entree: jours(derniere),
            ecoule_total: arrondi(ecoule), taux_ecoulement: entre > 0 ? arrondi((ecoule / entre) * 100, 1) : null,
            ventes: {
                qte: arrondi(qteVendue), nb: vs.length, qte_30j: arrondi(vendu30), qte_90j: arrondi(vendu90),
                derniere: derniereVente ? new Date(derniereVente).toISOString() : null, jours_depuis: jours(derniereVente), chiffre_affaires: chiffre,
            },
            sorties_hors_ventes: arrondi(Math.max(0, ecoule - qteVendue)),
            vitesse_jour: arrondi(vitesse, 3), source_vitesse: source,
            couverture_jours: couverture,
            date_rupture_estimee: couverture !== null && qte > 0 ? new Date(maintenant + couverture * JOUR).toISOString() : null,
            jours_en_rupture: statut === 'rupture' && finRupture ? jours(finRupture) : null,
            a_commander: arrondi(a_commander),
            valeur_stock: p.cout_unitaire ? arrondi(qte * Number(p.cout_unitaire)) : null,
            currency_cout: p.currency_cout || null,
        }
    })

    const rang: Record<string, number> = { rupture: 0, critique: 1, surveiller: 2, ok: 3 }
    lignes.sort((a, b) => (rang[a.statut] - rang[b.statut]) || ((a.couverture_jours ?? 1e9) - (b.couverture_jours ?? 1e9)) || (b.taux_ecoulement ?? 0) - (a.taux_ecoulement ?? 0))

    const compte = (s: string) => lignes.filter((l) => l.statut === s).length
    return {
        fenetre_ventes_jours: FENETRE_VENTES, horizon_reappro_jours: HORIZON_REAPPRO, seuil_surveillance_jours: SEUIL_SURVEILLANCE,
        synthese: {
            produits: lignes.length, rupture: compte('rupture'), critique: compte('critique'), surveiller: compte('surveiller'), ok: compte('ok'),
            // Moyenne des taux par produit (les unités diffèrent d'un produit à l'autre).
            taux_ecoulement_moyen: (() => { const t = lignes.filter((l) => l.taux_ecoulement !== null); return t.length ? arrondi(t.reduce((s, l) => s + (l.taux_ecoulement || 0), 0) / t.length, 1) : null })(),
            ventes_nb: lignes.reduce((s, l) => s + l.ventes.nb, 0),
            sans_vente_90j: lignes.filter((l) => l.qte_actuelle > 0 && l.ventes.qte_90j === 0).length,
            a_reapprovisionner: lignes.filter((l) => l.a_commander > 0).length,
        },
        rows: lignes,
    }
}
