/**
 * Réseau logistique défini par l'administrateur (calcul pur, aucun accès DB) :
 * centres (collecte, récupération, déchargement) et trajets d'un centre vers
 * une ville de livraison. Voir model.centres.ts et controller.centres.ts.
 */
import type { ICentre, ITrajetReseau, TypeCentre, UniteDelai } from '../__models/model.centres'
import { libelleDelai, MAX_DELAI, UNITES_DELAI } from './helper.partenaires'

export const TYPES_CENTRE: Record<TypeCentre, string> = {
    collecte: 'Centre de collecte',
    recuperation: 'Centre de récupération de la production',
    dechargement: 'Centre de déchargement',
}

const propre = (v: unknown, max: number) => String(v ?? '').replace(/\s+/g, ' ').trim().slice(0, max)
const majuscule = (s: string) => (s ? s.charAt(0).toUpperCase() + s.slice(1) : s)

/** Valide un centre saisi par l'administrateur. */
export function normaliserCentre(body: any): { centre?: Omit<ICentre, 'id' | 'createdby'>, erreur?: string } {
    const nom = majuscule(propre(body?.nom, 120))
    if (nom.length < 2) return { erreur: 'Indiquez le nom du centre.' }
    const type = String(body?.type ?? 'collecte') as TypeCentre
    if (!TYPES_CENTRE[type]) return { erreur: 'Type de centre inconnu (collecte, récupération ou déchargement).' }
    const ville = majuscule(propre(body?.ville, 120))
    if (ville.length < 2) return { erreur: 'Indiquez la ville ou la cité du centre.' }
    const adresse = propre(body?.adresse, 255)
    if (adresse.length < 5) return { erreur: "Indiquez l'adresse exacte du centre (quartier, avenue, repère)." }
    const telephone = String(body?.telephone ?? '').replace(/[^\d+]/g, '').slice(0, 20)
    if (telephone && !/^\+?\d{9,15}$/.test(telephone)) return { erreur: 'Le téléphone du centre n\'est pas valide.' }
    return {
        centre: {
            nom, type, ville, adresse,
            province: majuscule(propre(body?.province, 80)) || null,
            telephone: telephone || null,
            actif: body?.actif === undefined ? true : Boolean(body.actif),
        },
    }
}

/** Valide un trajet saisi par l'administrateur (les ids sont vérifiés en base par le contrôleur). */
export function normaliserTrajetReseau(body: any): { trajet?: Omit<ITrajetReseau, 'id' | 'createdby'>, erreur?: string } {
    const id_centre_depart = Number(body?.id_centre_depart)
    if (!Number.isInteger(id_centre_depart) || id_centre_depart <= 0) return { erreur: 'Choisissez le centre de départ.' }
    const id_zone_arrivee = Number(body?.id_zone_arrivee)
    if (!Number.isInteger(id_zone_arrivee) || id_zone_arrivee <= 0) return { erreur: "Choisissez la ville d'arrivée (entrepôt)." }
    const brutArrivee = body?.id_centre_arrivee
    const id_centre_arrivee = brutArrivee === undefined || brutArrivee === null || brutArrivee === '' ? null : Number(brutArrivee)
    if (id_centre_arrivee !== null && (!Number.isInteger(id_centre_arrivee) || id_centre_arrivee <= 0)) return { erreur: 'Point de déchargement invalide.' }
    if (id_centre_arrivee === id_centre_depart) return { erreur: "Le point de déchargement doit être différent du centre de départ." }
    const delai = Number(body?.delai)
    if (!Number.isInteger(delai) || delai < 1 || delai > MAX_DELAI) return { erreur: 'Indiquez le délai du trajet (nombre entier).' }
    const delai_unite = String(body?.delai_unite ?? '') as UniteDelai
    if (!UNITES_DELAI[delai_unite]) return { erreur: 'Choisissez un délai en heures, jours, semaines ou mois.' }
    return { trajet: { id_centre_depart, id_zone_arrivee, id_centre_arrivee, delai, delai_unite, actif: body?.actif === undefined ? true : Boolean(body.actif) } }
}

/** « Centre de Mutwanga (Beni) ». */
export function libelleCentre(c: { nom?: string | null, ville?: string | null } | null | undefined): string {
    if (!c) return ''
    const nom = String(c.nom ?? '').trim(), ville = String(c.ville ?? '').trim()
    if (!nom) return ville
    return ville && !nom.toLowerCase().includes(ville.toLowerCase()) ? `${nom} (${ville})` : nom
}

/** Trajet prêt à afficher et à chiffrer (centres et zone résolus). */
export interface TrajetResolu {
    id: number
    id_centre_depart: number
    id_zone_arrivee: number
    id_centre_arrivee: number | null
    depart: string
    ville_depart: string
    adresse_depart: string
    arrivee: string
    ville_arrivee: string
    /** Lieu de déchargement : point choisi par l'admin, sinon l'entrepôt de la ville. */
    lieu_arrivee: string
    adresse_arrivee: string | null
    delai: number
    delai_unite: UniteDelai
    delai_libelle: string
    actif: boolean
}

type CentreLu = ICentre & { id: number }
type ZoneLue = { id: number, ville: string, est_entrepot?: boolean, nom_entrepot?: string | null, adresse_entrepot?: string | null }

/** Résout les trajets : seuls ceux dont le centre de départ et la ville existent sont gardés. */
export function resoudreTrajets({ trajets, centres, zones }: { trajets: (ITrajetReseau & { id: number })[], centres: CentreLu[], zones: ZoneLue[] }): TrajetResolu[] {
    const mc = new Map(centres.map((c) => [Number(c.id), c]))
    const mz = new Map(zones.map((z) => [Number(z.id), z]))
    const r: TrajetResolu[] = []
    for (const t of trajets) {
        const dep = mc.get(Number(t.id_centre_depart)), zone = mz.get(Number(t.id_zone_arrivee))
        if (!dep || !zone) continue
        const point = t.id_centre_arrivee ? mc.get(Number(t.id_centre_arrivee)) : undefined
        r.push({
            id: Number(t.id),
            id_centre_depart: Number(t.id_centre_depart),
            id_zone_arrivee: Number(t.id_zone_arrivee),
            id_centre_arrivee: point ? Number(point.id) : null,
            depart: libelleCentre(dep),
            ville_depart: dep.ville,
            adresse_depart: dep.adresse,
            arrivee: zone.ville,
            ville_arrivee: zone.ville,
            lieu_arrivee: point ? libelleCentre(point) : (zone.est_entrepot && zone.nom_entrepot) || `Entrepôt KivuGreen de ${zone.ville}`,
            adresse_arrivee: point ? point.adresse : zone.adresse_entrepot ?? null,
            delai: Number(t.delai),
            delai_unite: t.delai_unite,
            delai_libelle: libelleDelai(t),
            actif: Boolean(t.actif) && Boolean(dep.actif),
        })
    }
    return r.sort((a, b) => a.depart.localeCompare(b.depart, 'fr') || a.arrivee.localeCompare(b.arrivee, 'fr'))
}
