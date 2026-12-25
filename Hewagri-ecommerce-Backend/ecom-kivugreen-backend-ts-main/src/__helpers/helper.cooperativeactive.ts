import { Cooperatives } from "../__models/model.cooperatives";

export const COOP_DESACTIVEE = "Cette coopérative est désactivée. Contactez l'administrateur."

/** Les administrateurs de la plateforme (rôles 1 et 2) ne sont jamais bloqués par une coopérative désactivée. */
export const estAdministrateur = (roles: unknown): boolean => Array.isArray(roles) && roles.some((r) => r === 1 || r === 2)

/**
 * Coopérative d'un responsable. `desactivee` : le compte n'est responsable que
 * de coopératives désactivées.
 */
export const cooperativeDuResponsable = async (id_responsable: number): Promise<{ id?: number, desactivee: boolean }> => {
    const coops = (await Cooperatives.findAll({ where: { id_responsable }, attributes: ['id', 'statut'], order: [['id', 'ASC']] })).map(c => c.toJSON() as any)
    const utilisable = coops.find(c => c.statut !== 'inactive')
    return { id: utilisable?.id, desactivee: coops.length > 0 && !utilisable }
}

/** Même réponse pour la coopérative déjà inscrite dans un jeton. */
export const cooperativeDuJeton = async (id: number): Promise<{ id?: number, desactivee: boolean }> => {
    const coop = await Cooperatives.findOne({ where: { id }, attributes: ['id', 'statut'] })
    const desactivee = (coop?.toJSON() as any)?.statut === 'inactive'
    return { id: desactivee ? undefined : id, desactivee }
}
