/** Lecture des ventes directes pour les finances et le crédit (voir helper.encaissements.ts). */
import { VentesDirectes, VentesDirectesLignes } from '../__models/model.ventesdirectes'

/** Ventes au comptoir non annulées ; `where` : filtre de date facultatif. */
export async function ventesDirectesValidees(id_cooperative: number | string, where: any = {}): Promise<any[]> {
    return VentesDirectes.findAll({ where: { id_cooperative: Number(id_cooperative), statut: 'validee', ...where }, raw: true }) as any
}

export async function lignesVentesDirectes(ids: number[]): Promise<any[]> {
    return ids.length ? VentesDirectesLignes.findAll({ where: { id_vente: ids }, attributes: ['id_vente', 'lots'], raw: true }) as any : []
}

/** Encaissements en CDF, au format des moteurs de cash flow (même règle de change que les commandes). */
export function ventesDirectesEnCdf(ventes: any[], taux_change: number | null | undefined): Array<{ date: any, montant: number }> {
    const taux = Number(taux_change) || 0
    return ventes.map((v) => ({ date: v.createdAt, montant: (Number(v.total) || 0) * (v.currency === 'USD' ? taux : 1) }))
}
