/**
 * Répartition d'une production livrée entre les parcelles du membre (pur, sans DB).
 * - une seule parcelle : elle porte toute la quantité ;
 * - plusieurs parcelles avec quantités : leur somme doit égaler la quantité livrée ;
 * - plusieurs parcelles sans quantité : estimation au prorata des surfaces
 *   (à parts égales si une surface manque), signalée comme 'estimee'.
 */
export interface ParcelleConnue { id: number, id_user: number, code_parcelle: string, superficie_ha?: number | string | null }
export interface LigneRepartition { id_parcelle: number, code_parcelle: string, qte: number, repartition: 'saisie' | 'estimee' }

export const PARCELLES_MAX_PAR_LIGNE = 50
const centimes = (n: number) => Math.round(n * 100)
const vide = (v: any) => v === undefined || v === null || v === ''

/** Répartit `qte` selon des poids ; la somme des parts vaut exactement `qte`. */
export function repartirAuProrata(qte: number, surfaces: Array<number | null | undefined>): number[] {
    const n = surfaces.length
    if (!n) return []
    const connues = surfaces.every((s) => Number(s) > 0)
    const poids = surfaces.map((s) => (connues ? Number(s) : 1))
    const total = poids.reduce((a, b) => a + b, 0)
    const cible = centimes(qte)
    let cumul = 0, attribue = 0
    return poids.map((p, i) => {
        cumul += p
        // Arrondi du cumul : aucune part négative, et aucun reste à la fin.
        const jusquIci = i === n - 1 ? cible : Math.round((cible * cumul) / total)
        const part = jusquIci - attribue
        attribue = jusquIci
        return part / 100
    })
}

/** Identifiants de parcelles cités dans les lignes d'un approvisionnement. */
export function idsParcellesDemandees(items: any[]): number[] {
    const ids = items.flatMap((i) => (Array.isArray(i?.parcelles) ? i.parcelles : [])).map((p: any) => Number(p?.id_parcelle ?? p))
    return [...new Set(ids.filter((x) => Number.isInteger(x) && x > 0))]
}

export function preparerRepartition({ qte, id_member, parcelles, connues }: {
    qte: number, id_member: number, parcelles: any, connues: Map<number, ParcelleConnue>
}): { erreur?: string, lignes: LigneRepartition[] } {
    if (parcelles === undefined || parcelles === null) return { lignes: [] }
    const refus = (erreur: string) => ({ erreur, lignes: [] as LigneRepartition[] })
    if (!Array.isArray(parcelles)) return refus('Liste de parcelles invalide.')
    if (!parcelles.length) return { lignes: [] }
    if (parcelles.length > PARCELLES_MAX_PAR_LIGNE) return refus(`${PARCELLES_MAX_PAR_LIGNE} parcelles au plus par produit.`)
    const demandes = parcelles.map((p: any) => ({ id: Number(p?.id_parcelle ?? p), qte: p?.qte }))
    if (new Set(demandes.map((d) => d.id)).size !== demandes.length) return refus('La même parcelle est indiquée deux fois pour un produit.')
    const trouvees: ParcelleConnue[] = []
    for (const d of demandes) {
        const p = connues.get(d.id)
        if (!p || Number(p.id_user) !== Number(id_member)) return refus('Une parcelle indiquée n’appartient pas à ce membre.')
        trouvees.push(p)
    }
    const total = Number(qte)
    if (!(total > 0)) return refus('Quantité livrée invalide.')
    const ligne = (i: number, q: number, repartition: 'saisie' | 'estimee'): LigneRepartition =>
        ({ id_parcelle: trouvees[i].id, code_parcelle: trouvees[i].code_parcelle, qte: q, repartition })

    const sansQte = demandes.filter((d) => vide(d.qte)).length
    if (sansQte === demandes.length) {
        if (demandes.length === 1) return { lignes: [ligne(0, total, 'saisie')] }
        const parts = repartirAuProrata(total, trouvees.map((p) => Number(p.superficie_ha)))
        return { lignes: parts.map((q, i) => ligne(i, q, 'estimee')) }
    }
    if (sansQte) return refus('Indiquez la quantité de chaque parcelle, ou d’aucune.')
    const qtes = demandes.map((d) => Number(d.qte))
    if (qtes.some((q) => !(q > 0))) return refus('La quantité de chaque parcelle doit être supérieure à 0.')
    const somme = qtes.reduce((a, b) => a + centimes(b), 0)
    if (somme !== centimes(total)) return refus(`Les quantités par parcelle (${somme / 100}) ne correspondent pas à la quantité livrée (${total}).`)
    return { lignes: qtes.map((q, i) => ligne(i, q, 'saisie')) }
}

export interface LienProduction {
    id_parcelle: number, id_historique: number, id_produit: number, id_unite?: number | null, qte: number | string
    repartition?: string, campagne?: string | null, annee?: number | null, createdAt?: Date | string | null
}

/** Productions d'une parcelle, cumulées par produit, unité et saison (plus récentes d'abord). */
export function regrouperProductions(liens: LienProduction[], produits: Map<number, string>, unites: Map<number, string>) {
    const parParcelle = new Map<number, Map<string, any>>()
    for (const l of liens) {
        const id = Number(l.id_parcelle)
        const groupes = parParcelle.get(id) || new Map<string, any>()
        parParcelle.set(id, groupes)
        const cle = [l.id_produit, l.id_unite, l.campagne, l.annee].join('|')
        const g = groupes.get(cle) || {
            id_produit: l.id_produit, produit: produits.get(Number(l.id_produit)) || `Produit #${l.id_produit}`,
            unite: unites.get(Number(l.id_unite)) || null, campagne: l.campagne ?? null, annee: l.annee ?? null,
            qte: 0, livraisons: 0, estimee: false, derniere: null as string | null,
        }
        g.qte = (centimes(g.qte) + centimes(Number(l.qte) || 0)) / 100
        g.livraisons += 1
        if (l.repartition === 'estimee') g.estimee = true
        const d = l.createdAt ? new Date(l.createdAt).toISOString() : null
        if (d && (!g.derniere || d > g.derniere)) g.derniere = d
        groupes.set(cle, g)
    }
    return new Map([...parParcelle].map(([id, g]) => [id, [...g.values()].sort((a, b) => String(b.derniere || '').localeCompare(String(a.derniere || '')))]))
}
