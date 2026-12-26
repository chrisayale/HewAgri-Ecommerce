/** Réglages météo et messages en cours, relus au plus toutes les 30 secondes. */
import { log } from 'console'
import { Op } from 'sequelize'
import { Seuils, SEUILS_DEFAUT } from '../__helpers/helper.meteo'
import { lireSeuils, MessageMeteo, messageVue } from '../__helpers/helper.reglagesmeteo'
import { MessagesMeteo, ReglagesMeteo } from '../__models/model.meteo'

export interface ReglagesLus { actif: boolean, seuils: Seuils, messages: MessageMeteo[] }
let garde: { lu: number, r: ReglagesLus } | null = null

export async function reglagesMeteo(): Promise<ReglagesLus> {
    if (garde && Date.now() - garde.lu < 30000) return garde.r
    let r: ReglagesLus = garde?.r || { actif: true, seuils: SEUILS_DEFAUT, messages: [] }
    try {
        const [x, m]: any[] = await Promise.all([ReglagesMeteo.findOne({ where: { id: 1 }, raw: true }), MessagesMeteo.findAll({ where: { arrete: false, fin: { [Op.gt]: new Date() } } as any, raw: true })])
        r = { actif: x ? Boolean(x.actif) : true, seuils: lireSeuils(x?.seuils), messages: m.map(messageVue) }
    } catch (e: any) { log('Météo : réglages illisibles, derniers réglages connus gardés', e?.message) }
    garde = { lu: Date.now(), r }
    return r
}
export const oublierReglagesMeteo = () => { garde = null }
