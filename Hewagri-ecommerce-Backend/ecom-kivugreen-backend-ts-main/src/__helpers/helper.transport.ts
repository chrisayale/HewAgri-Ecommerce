/**
 * Calcul pur (aucun accès DB) du coût de transport d'une commande vers une
 * zone de livraison - voir model.zoneslivraison.ts. Utilisé à l'identique
 * par le devis (affichage client) et par la commande (montant débité).
 *
 *   Acheminement   = par emballage : nombre de sacs x tarif de la zone pour
 *                    ce type d'emballage (zone.tarifs_emballage, ex. sac
 *                    bande rouge vers Goma) ; le reste (produits sans
 *                    emballage ou sans tarif) au poids : prix_kg x kg
 * + Remise         = forfait de la modalité (entrepôt / proximité / domicile)
 * + Service        = supplément du niveau de service (Standard, Express…)
 */
import { lieuxLivraison } from './helper.checkout'
import type { SegmentTrajet } from './helper.trajets'

export type Modalite = 'entrepot' | 'proximite' | 'domicile'

export const LIBELLES_MODALITE: Record<Modalite, string> = {
    entrepot: "Retrait à l'entrepôt",
    proximite: 'Point de retrait de proximité',
    domicile: 'Livraison à domicile',
}

export interface ZoneTarif {
    id: number
    ville: string
    est_entrepot?: boolean
    nom_entrepot?: string | null
    prix_kg?: number | null
    /** { [id_emballage]: prix CDF par emballage } */
    tarifs_emballage?: Record<string, number> | string | null
    forfait_entrepot?: number | null
    forfait_proximite?: number | null
    forfait_domicile?: number | null
    delai_min_jours?: number | null
    delai_max_jours?: number | null
    actif?: boolean
}

/** Unité de prix d'un service (chargement, déchargement…) : forfait, par kg ou par sac. */
export type UniteService = 'forfait' | 'kg' | 'sac'
export const UNITES_SERVICE: UniteService[] = ['forfait', 'kg', 'sac']

export interface ServiceLivraison {
    id: number
    type: string
    frais_livraison?: number | null
    lieux?: unknown
    unite_tarif?: UniteService | string | null
}

export interface LigneTransport {
    code: 'acheminement' | 'remise' | 'service'
    libelle: string
    calcul: string
    montant_cdf: number
}

/** Ce qui est transporté : une entrée par ligne de commande. */
export interface Colis {
    id_emballage?: number | null
    emballage?: string | null
    qte: number
    poids_kg: number
}

export interface ResultatTransport {
    disponible: boolean
    motif?: string
    lignes: LigneTransport[]
    total_cdf: number
    delai?: { min: number, max: number }
}

const num = (v: unknown) => {
    const n = Number(v)
    return Number.isFinite(n) && n > 0 ? n : 0
}

const arrondi = (n: number) => Math.round(n * 100) / 100

const sansAccents = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim()

/** Forfait de la modalité dans la zone ; null = modalité non proposée. */
export function forfaitModalite(zone: ZoneTarif, modalite: Modalite): number | null {
    const v = modalite === 'domicile' ? zone.forfait_domicile : modalite === 'proximite' ? zone.forfait_proximite : zone.forfait_entrepot
    if (v === null || v === undefined || (v as any) === '') return null
    const n = Number(v)
    return Number.isFinite(n) && n >= 0 ? n : null
}

/** Modalités réellement proposées dans une zone (retrait entrepôt seulement s'il y a un entrepôt). */
export function modalitesDisponibles(zone: ZoneTarif): Modalite[] {
    return (['entrepot', 'proximite', 'domicile'] as Modalite[]).filter((m) =>
        forfaitModalite(zone, m) !== null && (m !== 'entrepot' || zone.est_entrepot !== false)
    )
}

/**
 * Un niveau de service dessert une zone si sa liste de lieux est vide (partout)
 * ou contient la ville de la zone (comparaison sans accents/casse ; "Goma -
 * Entrepôt Central" compte pour Goma).
 */
export function serviceDessertZone(service: ServiceLivraison, zone: Pick<ZoneTarif, 'ville'>): boolean {
    const lieux = lieuxLivraison(service.lieux)
    if (lieux.length === 0) return true
    const ville = sansAccents(zone.ville)
    return lieux.some((l) => {
        const lieu = sansAccents(l)
        return lieu === ville || lieu.startsWith(`${ville} `) || lieu.startsWith(`${ville}-`)
    })
}

/** Poids d'une ligne en kg : quantité x équivalence kg de l'unité (1 par défaut). */
export function poidsLigneKg({ qte, equivalence_kg }: { qte: number, equivalence_kg?: number | string | null }): number {
    const eq = Number(equivalence_kg)
    return num(qte) * (Number.isFinite(eq) && eq > 0 ? eq : 1)
}

/** Tarifs par emballage d'une zone (JSON éventuellement sérialisé), prix > 0 uniquement. */
export function tarifsEmballage(zone: Pick<ZoneTarif, 'tarifs_emballage'> | null | undefined): Map<number, number> {
    let t: any = zone?.tarifs_emballage
    if (typeof t === 'string') { try { t = JSON.parse(t) } catch { t = null } }
    const m = new Map<number, number>()
    if (t && typeof t === 'object') for (const [k, v] of Object.entries(t)) { const n = Number(v); if (Number(k) > 0 && Number.isFinite(n) && n > 0) m.set(Number(k), n) }
    return m
}

const pluriel = (n: number, nom: string) => {
    if (n <= 1) return nom.toLowerCase()
    const [a, ...r] = nom.toLowerCase().split(' ')
    return [/[sxz]$/.test(a) ? a : `${a}s`, ...r].join(' ')
}

/**
 * Lignes d'acheminement : une par type d'emballage tarifé dans la zone
 * (prix par sac), puis une ligne au poids pour tout le reste.
 */
export function lignesAcheminement(zone: ZoneTarif, colis: Colis[]): LigneTransport[] {
    const tarifs = tarifsEmballage(zone)
    const parEmballage = new Map<number, { nom: string, qte: number, prix: number, kg: number }>()
    let resteKg = 0
    for (const c of colis) {
        const prix = c.id_emballage ? tarifs.get(Number(c.id_emballage)) : undefined
        if (prix) {
            const g = parEmballage.get(Number(c.id_emballage)) || { nom: c.emballage || 'Emballage', qte: 0, prix, kg: 0 }
            g.qte += num(c.qte)
            g.kg += num(c.poids_kg)
            parEmballage.set(Number(c.id_emballage), g)
        } else resteKg += num(c.poids_kg)
    }
    const lignes: LigneTransport[] = Array.from(parEmballage.values()).map((g) => ({
        code: 'acheminement',
        libelle: `Acheminement jusqu'à ${zone.ville} — ${g.nom}`,
        // La contenance d'un sac dépend du produit (170 kg de pommes de terre,
        // 200 kg de haricots…) : on indique le coût ramené au kg transporté.
        calcul: `${fmt(g.qte)} ${pluriel(g.qte, g.nom)} × ${fmt(g.prix)} CDF${g.kg > 0 ? ` · ${fmt(arrondi(g.kg))} kg, ≈ ${fmt(arrondi(g.qte * g.prix / g.kg))} CDF/kg` : ''}`,
        montant_cdf: arrondi(g.qte * g.prix),
    }))
    if (resteKg > 0 || lignes.length === 0) {
        const poids = arrondi(resteKg), prixKg = num(zone.prix_kg)
        lignes.push({
            code: 'acheminement',
            libelle: lignes.length ? `Acheminement jusqu'à ${zone.ville} — au poids` : `Acheminement jusqu'à ${zone.ville}`,
            calcul: `${fmt(poids)} kg × ${fmt(prixKg)} CDF/kg`,
            montant_cdf: arrondi(poids * prixKg),
        })
    }
    return lignes
}

const fmt = (n: number) => new Intl.NumberFormat('fr-FR', { maximumFractionDigits: 2 }).format(n).replace(/ | /g, ' ')

/** Montant d'un service pour l'envoi : forfait, ou prix × kg, ou prix × sacs. */
export function montantService({ service, poids_kg, sacs }: { service: ServiceLivraison, poids_kg: number, sacs: number }): { montant_cdf: number, calcul: string } {
    const prix = num(service.frais_livraison)
    if (service.unite_tarif === 'kg') return { montant_cdf: arrondi(prix * num(poids_kg)), calcul: `${fmt(arrondi(num(poids_kg)))} kg × ${fmt(prix)} CDF/kg` }
    if (service.unite_tarif === 'sac') return { montant_cdf: arrondi(prix * sacs), calcul: `${fmt(sacs)} sac${sacs > 1 ? 's' : ''} × ${fmt(prix)} CDF` }
    return { montant_cdf: arrondi(prix), calcul: 'Forfait' }
}

/** Nombre de sacs (sacs vendus + reste au poids ramené en sacs de 100 kg) - même règle que helper.trajets.ts. */
function sacsDe(colis: Colis[]): number {
    let sacs = 0, resteKg = 0
    for (const c of colis) { if (c.id_emballage) sacs += num(c.qte); else resteKg += num(c.poids_kg) }
    return sacs + (resteKg > 0 ? Math.ceil(resteKg / 100) : 0)
}

export function calculerTransport({ zone, modalite, service, services, poids_kg, colis, segments }: {
    zone: ZoneTarif | null | undefined
    modalite: Modalite
    /** Ancien appel : un seul niveau de service. */
    service?: ServiceLivraison | null
    /** Services facultatifs choisis (chargement, déchargement…), cumulés. */
    services?: ServiceLivraison[] | null
    poids_kg: number
    /** Détail par ligne (emballages) ; à défaut tout est acheminé au poids. */
    colis?: Colis[]
    /** Trajets chiffrés (helper.trajets.ts) : remplacent l'acheminement au tarif de la ville. */
    segments?: SegmentTrajet[] | null
}): ResultatTransport {
    if (!zone) return { disponible: false, motif: 'Choisissez votre zone de livraison.', lignes: [], total_cdf: 0 }
    if (zone.actif === false) return { disponible: false, motif: `La zone ${zone.ville} n'est plus desservie.`, lignes: [], total_cdf: 0 }

    const forfait = forfaitModalite(zone, modalite)
    if (forfait === null || !modalitesDisponibles(zone).includes(modalite)) {
        return { disponible: false, motif: `${LIBELLES_MODALITE[modalite]} n'est pas proposé(e) à ${zone.ville}.`, lignes: [], total_cdf: 0 }
    }
    const choisis = [...(service ? [service] : []), ...(services || [])].filter((s, i, t) => t.findIndex((x) => x.id === s.id) === i)
    const horsZone = choisis.find((s) => !serviceDessertZone(s, zone))
    if (horsZone) {
        return { disponible: false, motif: `Le service « ${horsZone.type} » ne dessert pas ${zone.ville}.`, lignes: [], total_cdf: 0 }
    }

    const envoi = colis && colis.length ? colis : [{ qte: 0, poids_kg: num(poids_kg) }]
    const lignes: LigneTransport[] = [
        ...(segments ? segments.flatMap((s) => s.lignes) : lignesAcheminement(zone, envoi)),
        {
            code: 'remise',
            libelle: modalite === 'entrepot' && zone.nom_entrepot ? `Retrait — ${zone.nom_entrepot}` : LIBELLES_MODALITE[modalite],
            calcul: 'Forfait',
            montant_cdf: arrondi(forfait),
        },
    ]
    const sacs = sacsDe(envoi)
    for (const s of choisis) {
        const { montant_cdf, calcul } = montantService({ service: s, poids_kg: num(poids_kg), sacs })
        lignes.push({ code: 'service', libelle: String(s.type).trim(), calcul: s.unite_tarif === 'kg' || s.unite_tarif === 'sac' ? calcul : 'Supplément service', montant_cdf })
    }
    let min = Number(zone.delai_min_jours) || 0
    let max = Math.max(min, Number(zone.delai_max_jours) || min)
    // Avec des trajets : la commande est complète quand le plus long est arrivé.
    const avecTrajet = (segments || []).filter((s) => s.mode !== 'sur_place')
    if (avecTrajet.length) {
        min = Math.max(...avecTrajet.map((s) => s.delai.min))
        max = Math.max(...avecTrajet.map((s) => s.delai.max))
    }
    return {
        disponible: true,
        lignes,
        total_cdf: arrondi(lignes.reduce((s, l) => s + l.montant_cdf, 0)),
        delai: { min, max },
    }
}
