/**
 * Transport d'une commande par TRAJETS (calcul pur, aucun accès DB) - utilisé
 * à l'identique par le devis du panier et par la commande (serives.all.ts).
 *
 * Une commande peut réunir des produits de plusieurs coopératives situées
 * dans des provinces différentes. L'administrateur définit les centres
 * (collecte, récupération, déchargement) et les trajets d'un centre vers une
 * ville de livraison (model.centres.ts) ; chaque coopérative choisit son
 * centre dans le POS (Cooperatives.id_centre_collecte). Les produits sont
 * regroupés par centre de départ ; pour chaque groupe on propose les
 * transporteurs validés qui ont fixé un prix (au kg ou au sac) sur le trajet
 * de l'admin reliant ce centre à la ville de livraison, le moins cher
 * présélectionné ; le client peut en choisir un autre et son prix s'applique.
 *
 * Aucun transporteur sur le trajet (ou coopérative sans lieu de collecte) :
 * le tarif KivuGreen de la ville (prix au kg / par sac de la zone) s'applique.
 * Départ = arrivée : les produits sont déjà sur place, pas de trajet.
 */
import { libelleDelai, TrajetTarif } from './helper.partenaires'
import type { TrajetResolu } from './helper.centres'
import { Colis, LigneTransport, lignesAcheminement, ZoneTarif } from './helper.transport'

/** Contenance retenue pour facturer « au sac » un produit vendu au kg. */
export const POIDS_SAC_KG = 100

/** Tarif d'un transporteur rattaché au trajet de l'admin (voir tarifsSurReseau). */
export type TarifTrajet = TrajetTarif & {
    id_centre_depart?: number, id_zone_arrivee?: number,
    /** Adresse exacte d'enlèvement et lieu de déchargement fixés par l'admin. */
    adresse_depart?: string, remise?: string,
}

export interface TransporteurTrajets {
    id: number
    nom: string
    phone?: string | null
    trajets: TarifTrajet[]
}

/** Produits d'une commande qui partent d'un même centre. */
export interface GroupeDepart {
    /** Centre de départ choisi par la coopérative (null : non renseigné). */
    id_centre: number | null
    /** Ville ou cité du centre (produits déjà sur place si c'est la ville de livraison). */
    ville: string | null
    origine: string | null
    cooperatives: string[]
    ids_lignes: number[]
    colis: Colis[]
}

export interface OptionTransporteur {
    id_transporteur: number
    /** Trajet de l'admin sur lequel le transporteur a fixé ce prix. */
    id_trajet?: number | null
    adresse_depart?: string | null
    remise?: string | null
    transporteur: string
    phone: string | null
    prix_cdf: number
    calcul: string
    delai_jours: number
    delai_libelle: string
}

export type ModeTrajet = 'transporteur' | 'kivugreen' | 'sur_place'

export interface SegmentTrajet {
    /** Clé stable du lieu de départ (voir cleLieu), '' si inconnu. */
    cle: string
    origine: string | null
    destination: string
    cooperatives: string[]
    ids_lignes: number[]
    poids_kg: number
    mode: ModeTrajet
    /** Pourquoi le tarif KivuGreen s'applique (aucun transporteur, lieu inconnu). */
    motif: string | null
    options: OptionTransporteur[]
    choisi: OptionTransporteur | null
    lignes: LigneTransport[]
    montant_cdf: number
    delai: { min: number, max: number }
    delai_libelle: string
}

const arrondi = (n: number) => Math.round(n * 100) / 100
const positif = (v: unknown) => { const n = Number(v); return Number.isFinite(n) && n > 0 ? n : 0 }
const fmt = (n: number) => new Intl.NumberFormat('fr-FR', { maximumFractionDigits: 2 }).format(n).replace(/ | /g, ' ')

/** Clé de comparaison d'un lieu : sans accents, casse, ponctuation ni suffixe (« Goma - Entrepôt » = « goma »). */
export function cleLieu(v: unknown): string {
    const s = String(v ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
    return s.split(/\s[-–(]\s?|,/)[0].replace(/[^a-z0-9]+/g, ' ').trim()
}

export function memeLieu(a: unknown, b: unknown): boolean {
    const ka = cleLieu(a)
    return ka !== '' && ka === cleLieu(b)
}

/** Délai d'un trajet en jours (arrondi au jour supérieur ; 1 jour minimum). */
export function delaiEnJours(t: Partial<TrajetTarif>): number {
    const n = positif(t?.delai)
    if (!n) return 0
    const facteur = t?.delai_unite === 'heure' ? 1 / 24 : t?.delai_unite === 'semaine' ? 7 : t?.delai_unite === 'mois' ? 30 : 1
    return Math.max(1, Math.ceil(n * facteur))
}

/** Nombre de sacs d'un envoi : sacs réels (vente par emballage) + reste au poids ramené en sacs. */
export function nombreSacs(colis: Colis[]): number {
    let sacs = 0, resteKg = 0
    for (const c of colis) {
        if (c.id_emballage) sacs += positif(c.qte)
        else resteKg += positif(c.poids_kg)
    }
    return sacs + (resteKg > 0 ? Math.ceil(resteKg / POIDS_SAC_KG) : 0)
}

export const poidsColis = (colis: Colis[]) => arrondi(colis.reduce((s, c) => s + positif(c.poids_kg), 0))

/** Prix d'un trajet pour un envoi, en CDF (trajet en USD converti au taux du jour). */
export function prixTrajetCdf({ trajet, colis, taux }: { trajet: Partial<TrajetTarif>, colis: Colis[], taux: number }): { prix_cdf: number, calcul: string } {
    const prix = positif(trajet.prix)
    const usd = trajet.devise === 'USD'
    const versCdf = (n: number) => (usd ? n * (positif(taux) || 1) : n)
    if (trajet.unite === 'sac') {
        const sacs = nombreSacs(colis)
        return { prix_cdf: arrondi(versCdf(sacs * prix)), calcul: `${fmt(sacs)} sac${sacs > 1 ? 's' : ''} × ${fmt(prix)} ${usd ? 'USD' : 'CDF'}` }
    }
    const kg = poidsColis(colis)
    return { prix_cdf: arrondi(versCdf(kg * prix)), calcul: `${fmt(kg)} kg × ${fmt(prix)} ${usd ? 'USD' : 'CDF'}/kg` }
}

/**
 * Rattache les prix des transporteurs aux trajets ACTUELS de l'admin : départ,
 * arrivée et délai viennent du trajet ; un prix sur un trajet supprimé ou
 * désactivé n'est plus proposé.
 */
export function tarifsSurReseau(transporteurs: { id: number, nom: string, phone?: string | null, trajets?: TrajetTarif[] | null }[], reseau: TrajetResolu[]): TransporteurTrajets[] {
    const actifs = new Map(reseau.filter((t) => t.actif).map((t) => [t.id, t]))
    return transporteurs.map((t) => ({
        id: Number(t.id), nom: t.nom, phone: t.phone ?? null,
        trajets: (Array.isArray(t.trajets) ? t.trajets : []).flatMap((tarif) => {
            // Trajet mis en pause par le transporteur (pas de véhicule…) : non proposé.
            if (tarif?.actif === false) return []
            const ref = actifs.get(Number(tarif?.id_trajet))
            return ref ? [{
                ...tarif, id_trajet: ref.id, depart: ref.depart, arrivee: ref.arrivee, delai: ref.delai, delai_unite: ref.delai_unite,
                id_centre_depart: ref.id_centre_depart, id_zone_arrivee: ref.id_zone_arrivee,
                adresse_depart: ref.adresse_depart, remise: [ref.lieu_arrivee, ref.adresse_arrivee].filter(Boolean).join(', '),
            }] : []
        }),
    }))
}

/** Transporteurs (validés) qui relient le centre `id_centre` à la ville `id_zone`, du moins cher au plus cher. */
export function optionsTransport({ id_centre, id_zone, transporteurs, colis, taux }: {
    id_centre: number, id_zone: number, transporteurs: TransporteurTrajets[], colis: Colis[], taux: number,
}): OptionTransporteur[] {
    const options: OptionTransporteur[] = []
    for (const t of transporteurs) {
        // Un transporteur peut déclarer plusieurs fois le même trajet (au kg et au sac) : on garde le moins cher.
        let meilleur: OptionTransporteur | null = null
        for (const trajet of Array.isArray(t.trajets) ? t.trajets : []) {
            if (Number(trajet?.id_centre_depart) !== Number(id_centre) || Number(trajet?.id_zone_arrivee) !== Number(id_zone) || !positif(trajet?.prix)) continue
            const { prix_cdf, calcul } = prixTrajetCdf({ trajet, colis, taux })
            const option: OptionTransporteur = {
                id_transporteur: Number(t.id), transporteur: t.nom, phone: t.phone ?? null, prix_cdf, calcul,
                id_trajet: trajet.id_trajet ?? null, adresse_depart: trajet.adresse_depart ?? null, remise: trajet.remise || null,
                delai_jours: delaiEnJours(trajet), delai_libelle: libelleDelai(trajet),
            }
            if (!meilleur || option.prix_cdf < meilleur.prix_cdf) meilleur = option
        }
        if (meilleur) options.push(meilleur)
    }
    return options.sort((a, b) => a.prix_cdf - b.prix_cdf || a.delai_jours - b.delai_jours || a.transporteur.localeCompare(b.transporteur))
}

/** Clé d'un centre de départ (aussi clé du choix de transporteur envoyé par le panier). */
export const cleCentre = (id: unknown) => (Number(id) > 0 ? `c${Number(id)}` : '')

/** Regroupe les lignes d'une commande par centre de départ de leur coopérative. */
export function grouperParDepart(lignes: { id: number, id_centre?: number | null, ville?: string | null, origine?: string | null, cooperative?: string | null, colis: Colis }[]): GroupeDepart[] {
    const groupes = new Map<string, GroupeDepart>()
    for (const l of lignes) {
        const cle = cleCentre(l.id_centre)
        const g = groupes.get(cle) || {
            id_centre: cle ? Number(l.id_centre) : null, ville: cle ? l.ville ?? null : null,
            origine: cle ? String(l.origine || l.ville || '').trim() || null : null, cooperatives: [], ids_lignes: [], colis: [],
        }
        if (l.cooperative && !g.cooperatives.includes(l.cooperative)) g.cooperatives.push(l.cooperative)
        g.ids_lignes.push(l.id)
        g.colis.push(l.colis)
        groupes.set(cle, g)
    }
    return Array.from(groupes.values())
}

const libelleJours = (min: number, max: number) =>
    max <= 0 ? '' : min === max ? `${max} jour${max > 1 ? 's' : ''}` : `${min} à ${max} jours`

/**
 * Chiffre chaque trajet de la commande vers la zone de livraison.
 * `choix` : { [cle du lieu de départ]: id du transporteur choisi } ; un choix
 * absent ou qui ne dessert plus le trajet retombe sur le moins cher.
 */
export function chiffrerTrajets({ zone, groupes, transporteurs, choix, taux }: {
    zone: ZoneTarif, groupes: GroupeDepart[], transporteurs: TransporteurTrajets[],
    choix?: Record<string, number | string | null | undefined> | null, taux: number,
}): SegmentTrajet[] {
    const destination = zone.ville
    return groupes.map((g) => {
        const cle = cleCentre(g.id_centre)
        const base = { cle, origine: g.origine, destination, cooperatives: g.cooperatives, ids_lignes: g.ids_lignes, poids_kg: poidsColis(g.colis) }

        if (cle && memeLieu(g.ville, destination)) {
            return { ...base, mode: 'sur_place' as ModeTrajet, motif: null, options: [], choisi: null, lignes: [], montant_cdf: 0, delai: { min: 0, max: 0 }, delai_libelle: 'Déjà sur place' }
        }

        const options = cle ? optionsTransport({ id_centre: Number(g.id_centre), id_zone: Number(zone.id), transporteurs, colis: g.colis, taux }) : []
        if (options.length) {
            const voulu = Number(choix?.[cle])
            const choisi = options.find((o) => o.id_transporteur === voulu) || options[0]
            return {
                ...base, mode: 'transporteur' as ModeTrajet, motif: null, options, choisi,
                lignes: [{ code: 'acheminement' as const, libelle: `${choisi.transporteur} : ${g.origine} → ${destination}`, calcul: choisi.calcul, montant_cdf: choisi.prix_cdf }],
                montant_cdf: choisi.prix_cdf,
                delai: { min: choisi.delai_jours, max: choisi.delai_jours },
                delai_libelle: choisi.delai_libelle || libelleJours(choisi.delai_jours, choisi.delai_jours),
            }
        }

        // Tarif KivuGreen de la ville (au kg / par sac).
        const lignes = lignesAcheminement(zone, g.colis).map((l) => ({
            ...l,
            libelle: `Transport KivuGreen : ${g.origine || 'coopérative'} → ${destination}${l.libelle.includes('—') ? ` —${l.libelle.split('—').slice(1).join('—')}` : ''}`,
        }))
        const min = Number(zone.delai_min_jours) || 0
        const max = Math.max(min, Number(zone.delai_max_jours) || min)
        return {
            ...base, mode: 'kivugreen' as ModeTrajet,
            motif: cle ? `Aucun transporteur partenaire sur le trajet ${g.origine} → ${destination} : tarif KivuGreen.` : `Centre de collecte non choisi${g.cooperatives.length ? ` (${g.cooperatives.join(', ')})` : ''} : tarif KivuGreen.`,
            options: [], choisi: null, lignes,
            montant_cdf: arrondi(lignes.reduce((s, l) => s + l.montant_cdf, 0)),
            delai: { min, max }, delai_libelle: libelleJours(min, max),
        }
    })
}

/** Délai global : la commande est complète quand le trajet le plus long est arrivé. */
export function delaiCommande(segments: SegmentTrajet[]): { min: number, max: number } {
    return segments.reduce((d, s) => ({ min: Math.max(d.min, s.delai.min), max: Math.max(d.max, s.delai.max) }), { min: 0, max: 0 })
}

/** Nettoie les choix du client (corps de requête) : { clé du centre: id transporteur }, 30 trajets au plus. */
export function lireChoixTransporteurs(v: unknown): Record<string, number> {
    const r: Record<string, number> = {}
    if (!v || typeof v !== 'object' || Array.isArray(v)) return r
    for (const [k, id] of Object.entries(v as Record<string, unknown>).slice(0, 30)) {
        const n = Number(id)
        if (Number.isInteger(n) && n > 0) r[cleLieu(k)] = n
    }
    return r
}

/** Nettoie la liste des services cochés : ids entiers distincts, 10 au plus. */
export function lireIdsServices(v: unknown): number[] {
    const liste = Array.isArray(v) ? v : v === undefined || v === null || v === '' ? [] : [v]
    return Array.from(new Set(liste.map(Number).filter((n) => Number.isInteger(n) && n > 0))).slice(0, 10)
}

/** Nettoie un nom de lieu saisi (centre de collecte, départ/arrivée d'un trajet). */
export function normaliserLieu(v: unknown): string {
    const s = String(v ?? '').replace(/\s+/g, ' ').trim().slice(0, 120)
    return s ? s.charAt(0).toUpperCase() + s.slice(1) : ''
}

/** Liste de lieux distincts (comparés sans accents ni casse), triée. */
export function lieuxDistincts(noms: unknown[]): string[] {
    const vus = new Map<string, string>()
    for (const n of noms) {
        const lieu = normaliserLieu(n), cle = cleLieu(lieu)
        if (cle && !vus.has(cle)) vus.set(cle, lieu)
    }
    return Array.from(vus.values()).sort((a, b) => a.localeCompare(b, 'fr'))
}

/* ------------------------------------------------------------------ */
/*  Notification du transporteur choisi, au paiement confirmé          */
/* ------------------------------------------------------------------ */

/** Trajet tel que figé sur la livraison (Livraisons.detail_frais.trajets, voir placecommande). */
export interface TrajetFige {
    origine: string | null
    destination: string
    mode: ModeTrajet
    cooperatives?: string[]
    ids_cooperatives?: number[]
    id_transporteur?: number | null
    transporteur?: string | null
    telephone_transporteur?: string | null
    montant_cdf?: number
    calcul?: string | null
    delai_libelle?: string
    poids_kg?: number
    id_trajet?: number | null
    /** Adresse exacte du centre de départ et lieu de déchargement (trajet de l'admin). */
    adresse_depart?: string | null
    remise?: string | null
    /** Date ISO du message envoyé au transporteur (jamais renvoyé ensuite). */
    transporteur_prevenu_le?: string | null
}

/** Lit detail_frais (JSON éventuellement sérialisé) et renvoie ses trajets. */
export function trajetsFiges(detail: unknown): TrajetFige[] {
    let d: any = detail
    if (typeof d === 'string') { try { d = JSON.parse(d) } catch { d = null } }
    return Array.isArray(d?.trajets) ? d.trajets : []
}

/** Trajets confiés à un transporteur joignable et pas encore prévenu. */
export function trajetsANotifier(trajets: TrajetFige[]): number[] {
    return trajets
        .map((t, i) => ({ t, i }))
        .filter(({ t }) => t.mode === 'transporteur' && String(t.telephone_transporteur ?? '').replace(/\D/g, '').length >= 9 && !t.transporteur_prevenu_le)
        .map(({ i }) => i)
}

/** Message au transporteur : trajet, chargement, prix convenu, délai, lieu de remise. */
export function messageTransporteur({ trajet, transaction, remise }: { trajet: TrajetFige, transaction: string, remise: string }): string {
    const fmtN = (n: number) => new Intl.NumberFormat('fr-FR', { maximumFractionDigits: 2 }).format(n).replace(/[\u00a0\u202f]/g, ' ')
    const coops = (trajet.cooperatives || []).filter(Boolean)
    return [
        `HewAgri : nouvelle commande à transporter (réf. ${transaction}).`,
        `Trajet : ${trajet.origine} → ${trajet.destination}${trajet.poids_kg ? `, ${fmtN(trajet.poids_kg)} kg` : ''}.`,
        `Enlèvement : ${trajet.origine}${trajet.adresse_depart ? `, ${trajet.adresse_depart}` : ''}${coops.length ? ` (${coops.join(', ')})` : ''}.`,
        `Prix convenu : ${fmtN(Number(trajet.montant_cdf) || 0)} CDF${trajet.calcul ? ` (${trajet.calcul})` : ''}${trajet.delai_libelle ? `, délai ${trajet.delai_libelle}` : ''}.`,
        `Déchargement : ${trajet.remise || remise}.`,
        `Détails dans votre espace transporteur sur kivugreen.cd.`,
    ].filter(Boolean).join(' ')
}
