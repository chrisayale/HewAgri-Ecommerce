/**
 * Assistant WhatsApp : décide quoi répondre à un message reçu par le service
 * WhatsApp (Hewagri-whatsapp-service/assistant.go). Textes et règles : helper.assistant.ts.
 *  - éteint par défaut, allumé dans l'administration ;
 *  - se tait dès qu'une personne de l'équipe écrit depuis le téléphone ;
 *  - fonctionne sans IA ; la clé Gemini ajoute le diagnostic photo et les questions libres.
 */
import { log } from 'console'
import { Op } from 'sequelize'
import { ConversationsAssistant, ReglagesAssistant } from '../__models/model.assistant'
import { Users } from '../__models/model.users'
import { lireObjetJSON } from '../__helpers/helper.annonces'
import { limitesIA } from '../__helpers/helper.hewagriai'
import {
    CONSIGNE_ASSISTANT, Criteres, MAX_MESSAGES_JOUR, MAX_PHOTOS_JOUR, MAX_QUESTIONS_JOUR, PAR_LISTE, PAUSE_HUMAIN_MS, T, criteresDe, ecrituresNumero, estQuestion, ficheProduit,
    intentionDe, libelleCriteres, listeCommandes, listeProduits, menu, texteAssistant, texteRapport, texteWhatsApp,
} from '../__helpers/helper.assistant'
import { catalogue, commandesDuNumero, produitPublic } from '../__controllers/controller.intrants'
import { diagnostiquerPhoto } from '../__controllers/controller.hewagriai'
import { ErreurIA, iaDisponible, repondreAssistant } from './service.hewagriai'

export interface MessageRecu { id: string, telephone: string, nom?: string, genre: 'texte' | 'photo' | 'autre', texte?: string, de_nous?: boolean, photo?: string }
export interface Decision { reponses: string[], veut_photo?: boolean }
const RIEN: Decision = { reponses: [] }
const dire = (...reponses: string[]): Decision => ({ reponses })

let reglage: { actif: boolean, lu: number } | null = null
export async function assistantActif(): Promise<boolean> {
    if (!reglage || Date.now() - reglage.lu > 15000) reglage = { actif: Boolean(((await ReglagesAssistant.findOne({ where: { id: 1 }, raw: true })) as any)?.actif), lu: Date.now() }
    return reglage.actif
}
export async function reglerAssistant(actif: boolean, compte: number) {
    await ReglagesAssistant.upsert({ id: 1, actif, modifie_par: compte })
    reglage = null
}

/** Messages déjà traités : WhatsApp peut livrer deux fois le même. */
const vus = new Map<string, number>()
const dejaVu = (cle: string) => {
    const t = Date.now()
    if (vus.size > 2000) vus.forEach((quand, k) => { if (t - quand > 3600000) vus.delete(k) })
    if (vus.has(cle)) return true
    vus.set(cle, t)
    return false
}
/** Derniers échanges avec l'IA, en mémoire seulement et une demi-heure au plus. */
const echanges = new Map<string, { quand: number, liste: { q: string, r: string }[] }>()
const files = new Map<string, Promise<any>>()

/** Les messages d'une même personne sont traités l'un après l'autre. */
export function traiterMessage(m: MessageRecu): Promise<Decision> {
    const avant = files.get(m.telephone) || Promise.resolve()
    const suite = avant.catch(() => { }).then(() => decider(m))
    const fin = suite.catch(() => { }).then(() => { if (files.get(m.telephone) === fin) files.delete(m.telephone) })
    files.set(m.telephone, fin)
    return suite
}

const aujourdhui = () => new Date().toISOString().slice(0, 10)

async function decider(m: MessageRecu): Promise<Decision> {
    if (!(await assistantActif()) || dejaVu(`${m.telephone}:${m.id}${m.photo ? ':photo' : ''}`)) return RIEN
    const [ligne] = await ConversationsAssistant.findOrCreate({ where: { telephone: m.telephone }, defaults: { telephone: m.telephone, nom: m.de_nous ? null : m.nom || null, jour: aujourdhui() } })
    const c: any = ligne.toJSON()

    // L'équipe a répondu depuis le téléphone : l'assistant lui laisse la conversation.
    if (m.de_nous) { await ligne.update({ pause_jusqua: new Date(Date.now() + PAUSE_HUMAIN_MS), attend_humain_depuis: null, demande: null }); return RIEN }

    const i = m.genre === 'texte' ? intentionDe(m.texte || '') : { type: 'autre' as const }
    const enPause = c.muet || (c.pause_jusqua && new Date(c.pause_jusqua) > new Date())
    if (enPause && i.type !== 'menu') {
        // La demande destinée à l'équipe s'affiche dans l'administration.
        if (c.attend_humain_depuis && !m.photo) await ligne.update({ demande: [c.demande, m.genre === 'texte' ? m.texte : `[${m.genre === 'photo' ? 'photo' : 'pièce jointe'}]`].filter(Boolean).join(' / ').slice(-500) })
        return RIEN
    }
    // « Bonjour » adressé à la personne de l'équipe qui vient d'écrire ne réveille pas l'assistant ; « menu » si.
    if (enPause && !/^\s*(menu|0)\s*$/i.test(m.texte || '')) return RIEN

    const memeJour = c.jour === aujourdhui(), n = (k: string) => (memeJour ? Number(c[k]) || 0 : 0)
    if (n('messages_jour') >= MAX_MESSAGES_JOUR) return RIEN
    const etat: any = {
        jour: aujourdhui(), messages_jour: n('messages_jour') + (m.photo ? 0 : 1), photos_jour: n('photos_jour'), questions_jour: n('questions_jour'), nom: m.nom || c.nom,
        ...(enPause ? { muet: false, pause_jusqua: null, attend_humain_depuis: null, demande: null } : {}),
    }
    let r: Decision
    try { r = await repondre(m, i, lireObjetJSON(c.contexte), etat, c) } catch (e: any) { log('Assistant WhatsApp :', e?.message); r = dire(T.panne) }
    await ligne.update(etat)
    return r
}

async function repondre(m: MessageRecu, i: ReturnType<typeof intentionDe>, contexte: any, etat: any, c: any): Promise<Decision> {
    if (m.genre === 'photo') return recevoirPhoto(m, etat)
    if (m.genre === 'autre') return dire(T.autre)

    const accueil = () => { etat.contexte = { etape: 'menu' }; return dire(menu(etat.nom)) }
    const humain = () => { etat.contexte = {}; etat.attend_humain_depuis = new Date(); etat.pause_jusqua = new Date(Date.now() + PAUSE_HUMAIN_MS); etat.demande = null; return dire(T.humain) }
    const photo = async () => { if (!(await iaDisponible())) return dire(T.iaFermee); etat.contexte = { etape: 'photo' }; return dire(T.photo) }
    const commandes = async (reference?: string) => dire(listeCommandes(await commandesDuNumero(ecrituresNumero(m.telephone), reference), reference))

    switch (i.type) {
        case 'menu': return accueil()
        case 'stop': etat.muet = true; return dire(T.stop)
        case 'humain': return humain()
        case 'commande': return commandes(i.reference)
        case 'vendre': return dire(T.vendre)
        case 'diagnostic': return photo()
        case 'politesse': return /merci|asante|matondo|melesi/i.test(m.texte!) ? dire(T.merci) : RIEN
        case 'suite': if (contexte.etape === 'liste') return lister(contexte.criteres, contexte.page + 1, etat); break
        case 'nombre': {
            const x = i.nombre!
            if (contexte.etape === 'liste') {
                const slug = contexte.slugs?.[x - 1]
                if (!slug) return dire(T.choixInvalide(contexte.slugs?.length || 1))
                const p = await produitPublic(slug)
                return dire(p ? ficheProduit(p) : "Ce produit n'est plus proposé.")
            }
            if (contexte.etape === 'cultures') {
                const id = contexte.ids?.[x - 1]
                return id ? lister({ categorie: id, famille: contexte.famille }, 1, etat) : dire(T.choixInvalide(contexte.ids?.length || 1))
            }
            if (x === 1 || x === 2) return choisirCulture(x === 1 ? 'semence' : 'phyto', etat)
            if (x === 3) return photo()
            if (x === 4) return commandes()
            if (x === 5) return dire(T.vendre)
            if (x === 6) return humain()
            return accueil()
        }
    }
    return chercher(m.texte || '', contexte, etat, c)
}

async function choisirCulture(famille: string, etat: any): Promise<Decision> {
    const { categories, compteurs, total } = await catalogue({ famille })
    if (!total) return dire(T.vide)
    const utiles = categories.filter((k: any) => compteurs[k.id])
    etat.contexte = { etape: 'cultures', famille, ids: utiles.map((k: any) => k.id) }
    return dire(T.cultures(utiles.map((k: any) => k.nom), famille))
}

async function lister(criteres: Criteres, page: number, etat: any, deja?: any): Promise<Decision> {
    const r = deja || await catalogue(criteres)
    const debut = (page - 1) * PAR_LISTE, rows = r.rows.slice(debut, debut + PAR_LISTE)
    if (!rows.length) return dire(page > 1 ? "C'est tout pour cette recherche. Répondez avec un numéro de la liste, ou *0* pour le menu." : `Aucun résultat pour ${libelleCriteres(criteres, nomDe(r, criteres))}.\n\nÉlargissez la recherche, ou répondez *0* pour le menu.`)
    // Les numéros continuent d'une page à l'autre : « 2 » désigne toujours la même variété.
    etat.contexte = { etape: 'liste', criteres, page, slugs: r.rows.slice(0, debut + rows.length).map((p: any) => p.slug) }
    return dire(listeProduits({ rows, total: r.rows.length, page, uneCulture: Boolean(criteres.categorie), titre: libelleCriteres(criteres, nomDe(r, criteres)), conseil: criteres.famille !== 'phyto' && !criteres.aire && r.rows.length > PAR_LISTE ? 'Écrivez votre province pour trier, par exemple _Nord-Kivu_.' : '' }))
}
const nomDe = (r: any, c: Criteres) => r.categories.find((k: any) => k.id === c.categorie)?.nom

async function chercher(message: string, contexte: any, etat: any, c: any): Promise<Decision> {
    const { categories, total } = await catalogue({})
    const lu = criteresDe(message, categories), ia = await iaDisponible()
    const question = estQuestion(message)
    if (total && !(question && ia)) {
        // « Nord-Kivu » seul précise la recherche en cours.
        const precise = !lu.categorie && !lu.q && (lu.aire || lu.altitude) && ['liste', 'cultures'].includes(contexte.etape)
        const criteres: Criteres = precise ? { ...(contexte.criteres || { famille: contexte.famille }), ...lu } : lu
        if (Object.keys(criteres).length) {
            const r = await catalogue(criteres)
            if (r.rows.length) return lister(criteres, 1, etat, r)
            // Les mots en trop ne doivent pas cacher la culture ou la province comprise.
            const { q, ...large } = criteres
            if (q && Object.keys(large).length) { const s = await catalogue(large); if (s.rows.length) return lister(large, 1, etat, s) }
            if (!ia && (criteres.categorie || criteres.aire)) return lister(criteres, 1, etat, r)
        }
    }
    if (ia && etat.questions_jour < MAX_QUESTIONS_JOUR && await sousPlafond()) {
        const { q, ...large } = lu
        const produits = Object.keys(large).length ? (await catalogue(large)).rows.slice(0, 8) : []
        const e = echanges.get(c.telephone), liste = e && Date.now() - e.quand < 1800000 ? e.liste : []
        etat.questions_jour++
        try {
            const r = texteWhatsApp((await repondreAssistant(CONSIGNE_ASSISTANT, texteAssistant({ message, produits, echange: liste }))).texte)
            if (echanges.size > 500) echanges.clear()
            echanges.set(c.telephone, { quand: Date.now(), liste: [...liste, { q: message.slice(0, 300), r: r.slice(0, 400) }].slice(-3) })
            etat.contexte = {}
            return dire(r)
        } catch (error) { if (!(error instanceof ErreurIA)) throw error }
    }
    if (!total && (lu.categorie || lu.famille || lu.aire)) return dire(T.vide)
    // Deux messages incompris de suite : l'assistant n'insiste pas.
    const incompris = (Number(contexte.incompris) || 0) + 1
    etat.contexte = { ...contexte, incompris }
    return incompris > 2 ? RIEN : dire(incompris === 1 && !contexte.etape ? menu(etat.nom) : T.incompris)
}
const sousPlafond = async () => (Number(await ConversationsAssistant.sum('questions_jour', { where: { jour: aujourdhui() } as any })) || 0) < limitesIA().questions_total

async function recevoirPhoto(m: MessageRecu, etat: any): Promise<Decision> {
    if (!(await iaDisponible())) return dire(T.iaFermee)
    if (etat.photos_jour >= MAX_PHOTOS_JOUR) return dire(T.photosMax)
    if (!m.photo) return { reponses: [T.analyse], veut_photo: true }
    const source = Buffer.from(m.photo, 'base64')
    if (source.length < 1000) return dire(T.photoPerdue)
    const compte: any = await Users.findOne({ where: { phone: { [Op.in]: ecrituresNumero(m.telephone) } } as any, attributes: ['id'], raw: true })
    const r = await diagnostiquerPhoto({ compte: compte?.id || null, source, notes: m.texte || '' })
    if ('erreur' in r) return dire(r.erreur)
    etat.photos_jour++
    etat.contexte = {}
    return dire(texteRapport(r.rapport))
}

/* ---------------------------- Administration ---------------------------- */

export async function suiviAssistant() {
    const semaine = new Date(Date.now() - 7 * 24 * 3600 * 1000)
    const [actif, ia, attente, personnes, jour] = await Promise.all([
        assistantActif(), iaDisponible(),
        ConversationsAssistant.findAll({ where: { attend_humain_depuis: { [Op.ne]: null } } as any, attributes: ['id', 'telephone', 'nom', 'demande', 'attend_humain_depuis'], order: [['attend_humain_depuis', 'ASC']], limit: 100, raw: true }),
        ConversationsAssistant.count({ where: { updatedAt: { [Op.gte]: semaine }, messages_jour: { [Op.gt]: 0 } } as any }),
        ConversationsAssistant.findAll({ where: { jour: aujourdhui() } as any, attributes: ['messages_jour', 'photos_jour', 'questions_jour'], raw: true }) as Promise<any[]>,
    ])
    const somme = (k: string) => jour.reduce((t, x) => t + Number(x[k]), 0)
    return { actif, ia, attente, personnes_semaine: personnes, aujourdhui: { messages: somme('messages_jour'), photos: somme('photos_jour'), questions: somme('questions_jour') } }
}
/** La demande est traitée : l'assistant peut de nouveau répondre. */
export async function clorreDemande(id: number) {
    const [n] = await ConversationsAssistant.update({ attend_humain_depuis: null, demande: null, pause_jusqua: null }, { where: { id } })
    return n > 0
}
