/**
 * Assistant WhatsApp : décide quoi répondre à un message reçu par le service
 * WhatsApp (Hewagri-whatsapp-service/assistant.go). Textes et règles : helper.assistant.ts.
 *  - éteint par défaut, allumé dans l'administration ;
 *  - se tait dès qu'une personne de l'équipe écrit depuis le téléphone ;
 *  - fonctionne sans IA ; la clé Gemini ajoute le diagnostic photo et les questions libres.
 */
import { log } from 'console'
import { Op } from 'sequelize'
import { Categories } from '../__models/model.categories'
import { Cooperatives } from '../__models/model.cooperatives'
import { Hasproducts } from '../__models/model.hasproducts'
import { Produits } from '../__models/model.produits'
import { Provinces } from '../__models/model.provinces'
import { Territoires } from '../__models/model.territoires'
import { Unites } from '../__models/model.unitemesures'
import { randomLongNumber } from '../__helpers/helper.random'
import { Services } from './serives.all'
import { ConversationsAssistant, ReglagesAssistant } from '../__models/model.assistant'
import { Users } from '../__models/model.users'
import { PROVINCES_CULTURE } from '../__helpers/helper.intrants'
import { lireObjetJSON } from '../__helpers/helper.annonces'
import { limitesIA } from '../__helpers/helper.hewagriai'
import {
    DUREE_INSCRIPTION_MS, FicheCoop, Geographie, Recolte, avancerCoop, debutCoop, ficheRecolte, filtrerRecoltes, listeRecoltes, motsUtiles, numeroCongolais, plat, rappelCoop, regrouperRecoltes, veutAcheter, veutSemer,
    CONSIGNE_ASSISTANT, Criteres, MAX_MESSAGES_JOUR, MAX_PHOTOS_JOUR, MAX_QUESTIONS_JOUR, PAR_LISTE, PAUSE_EQUIPE_MS, PAUSE_HUMAIN_MS, ATTENTE_LIEU_MS, meteoPendantPause, menuDAccueil, aRattraper, attendReponse, heureDeRattrapage, RATTRAPAGE_MAX_MS, T, criteresDe, ecrituresNumero, estQuestion, estVille, ficheProduit,
    TM, cultureDite, lieuDemande, legendeCulture, legendeGuide, legendeMeteo, MAX_VARIETES, texteCulture, texteGuide, texteMeteo,
    intentionDe, libelleCriteres, listeCommandes, listeProduits, menu, texteAssistant, texteRapport, texteWhatsApp,
} from '../__helpers/helper.assistant'
import { catalogue, commandesDuNumero, produitPublic } from '../__controllers/controller.intrants'
import { diagnostiquerPhoto } from '../__controllers/controller.hewagriai'
import { bulletinDe, conseilsPour, Lieu, lieuParId, parcellesDe, rechercherLieux } from '../__controllers/controller.meteo'
import { cleLieu, distinguer, essaisLieu, estVilleOuTerritoire, lieuxDistincts, replisLieu, villeDe } from '../__helpers/helper.meteo'
import { Culture, cultureDe, CULTURES, saisonDe } from '../__helpers/helper.meteoculture'
import { Carte, carteCulture, carteGuide, carteMeteo } from '../__helpers/helper.cartemeteo'
import { ImageWhatsApp, photoCarte, rendreCarte } from './service.cartemeteo'
import { ErreurMeteo } from './service.meteo'
import { preparerVocal, voixDisponible } from './service.voix'
import { texteAudio } from '../__helpers/helper.audiometeo'
import { ErreurIA, iaDisponible, repondreAssistant } from './service.hewagriai'
import { WhatsAppService } from './services.whatsapp'

export interface MessageRecu { id: string, telephone: string, nom?: string, genre: 'texte' | 'photo' | 'position' | 'autre', texte?: string, position?: { lat: number, lon: number, en_direct?: boolean }, de_nous?: boolean, photo?: string, /** Le service WhatsApp sait envoyer des images. */ accepte_images?: boolean, /** …et des vocaux. */ accepte_audio?: boolean }
/** Une image et sa légende ; `secours` est la version écrite, envoyée si l'image manque ou ne part pas. */
export interface Envoi extends Partial<ImageWhatsApp> { legende: string, secours: string }
export interface Decision { reponses: string[], envois?: Envoi[], veut_photo?: boolean, /** Jetons des vocaux à demander ensuite sur /assistant/audio. */ audios?: string[] }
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

/** Ce qui concerne une même personne est traité l'un après l'autre. */
function aLaSuite<R>(telephone: string, faire: () => Promise<R>): Promise<R> {
    const avant = files.get(telephone) || Promise.resolve()
    const suite = avant.catch(() => { }).then(faire)
    const fin = suite.catch(() => { }).then(() => { if (files.get(telephone) === fin) files.delete(telephone) })
    files.set(telephone, fin)
    return suite
}
export const traiterMessage = (m: MessageRecu): Promise<Decision> => aLaSuite(m.telephone, () => decider(m))

const aujourdhui = () => new Date().toISOString().slice(0, 10)

async function decider(m: MessageRecu): Promise<Decision> {
    if (!(await assistantActif()) || dejaVu(`${m.telephone}:${m.id}${m.photo ? ':photo' : ''}`)) return RIEN
    // Une position en direct arrive encore et encore : une seule réponse par heure.
    if (m.position?.en_direct && dejaVu(`${m.telephone}:direct:${new Date().toISOString().slice(0, 13)}`)) return RIEN
    const [ligne] = await ConversationsAssistant.findOrCreate({ where: { telephone: m.telephone }, defaults: { telephone: m.telephone, nom: m.de_nous ? null : m.nom || null, jour: aujourdhui() } })
    const c: any = ligne.toJSON()

    // L'équipe a répondu depuis le téléphone : l'assistant lui laisse la conversation.
    // Un choix de météo en attente est oublié : le « 2 » qui suit répond à l'équipe.
    const contexte = lireObjetJSON(c.contexte)
    if (m.de_nous) { await ligne.update({ pause_jusqua: new Date(Date.now() + PAUSE_EQUIPE_MS), attend_humain_depuis: null, demande: null, ...(/^meteo/.test(contexte.etape || '') ? { contexte: contexte.sans_audio ? { sans_audio: true } : {} } : contexte.attente ? { contexte: { ...contexte, attente: undefined } } : {}) }); return RIEN }

    const i = m.genre === 'texte' ? intentionDe(m.texte || '') : { type: 'autre' as const }
    const enPause = c.muet || (c.pause_jusqua && new Date(c.pause_jusqua) > new Date())
    const inscription = contexte.etape === 'coop' && Date.now() - (contexte.fiche?.debut || 0) <= DUREE_INSCRIPTION_MS
    const meteoSeule = Boolean(enPause && !c.muet && !inscription && meteoPendantPause(m, contexte)) && !(contexte.etape === 'meteo' && i.type === 'autre' && m.genre === 'texte' && (await citeProduit(m.texte!)))
    // « stop » vaut aussi pendant une pause : sinon la personne recevrait le rattrapage.
    const arret = Boolean(enPause && !c.muet && i.type === 'stop')
    // Seule l'heure est notée, pas le message : voir rattraperMessages.
    const noterAttente = async () => { if (!c.muet && !contexte.attente && attendReponse(m.genre, m.texte)) await ligne.update({ contexte: { ...contexte, attente: Date.now() } }) }
    if (enPause && !meteoSeule && !arret && i.type !== 'menu') {
        // La demande destinée à l'équipe s'affiche dans l'administration.
        if (c.attend_humain_depuis && !m.photo) await ligne.update({ demande: [c.demande, m.genre === 'texte' ? m.texte : `[${m.genre === 'photo' ? 'photo' : m.genre === 'position' ? 'position' : 'pièce jointe'}]`].filter(Boolean).join(' / ').slice(-500) })
        await noterAttente()
        return RIEN
    }
    // « Bonjour » adressé à la personne de l'équipe qui vient d'écrire ne réveille pas l'assistant ; « menu » si.
    if (enPause && !meteoSeule && !arret && !/^(menu|0)$/.test(plat(m.texte))) { await noterAttente(); return RIEN }

    const memeJour = c.jour === aujourdhui(), n = (k: string) => (memeJour ? Number(c[k]) || 0 : 0)
    // La photo suit un message déjà compté. À la limite, la personne est prévenue une fois, puis silence.
    if (!m.photo && n('messages_jour') === MAX_MESSAGES_JOUR) { await ligne.update({ jour: aujourdhui(), messages_jour: MAX_MESSAGES_JOUR + 1 }); return dire(T.limite) }
    if (n('messages_jour') > MAX_MESSAGES_JOUR) return RIEN
    const etat: any = {
        jour: aujourdhui(), messages_jour: n('messages_jour') + (m.photo ? 0 : 1), photos_jour: n('photos_jour'), questions_jour: n('questions_jour'), nom: m.nom || c.nom,
        ...(enPause && !meteoSeule && !arret ? { muet: false, pause_jusqua: null, attend_humain_depuis: null, demande: null } : {}),
    }
    let r: Decision
    m.accepte_audio = m.accepte_audio && !contexte.sans_audio
    try { r = await repondre(m, i, contexte, etat, c) } catch (e: any) { log('Assistant WhatsApp :', e?.message); r = dire(T.panne) }
    // « stop audio » reste vrai quand la conversation change de sujet.
    const sans = i.type === 'sans_audio' ? true : i.type === 'audio' ? undefined : contexte.sans_audio
    if (sans || contexte.sans_audio) etat.contexte = { ...(etat.contexte || contexte), sans_audio: sans }
    // La météo donnée pendant une pause ne répond pas à la question posée à l'équipe ; toute autre réponse, si.
    if (contexte.attente) etat.contexte = { ...(etat.contexte || contexte), attente: meteoSeule ? contexte.attente : undefined }
    await ligne.update(etat)
    return r
}

const MAX_RATTRAPAGES = 5
let rattrapage = false
/**
 * Appelée chaque minute : une personne a écrit pendant une pause et l'équipe ne lui répond pas (aRattraper).
 * L'assistant s'excuse, envoie le menu, une seule fois, et reprend la conversation. Peu d'envois à la fois : WhatsApp bloque les rafales.
 */
export async function rattraperMessages(maintenant = new Date()): Promise<number> {
    if (rattrapage || !heureDeRattrapage(maintenant)) return 0
    rattrapage = true
    let envoyes = 0
    try {
        if (!(await assistantActif())) return 0
        const lignes: any[] = await ConversationsAssistant.findAll({ where: { muet: false, pause_jusqua: { [Op.gt]: new Date(maintenant.getTime() - RATTRAPAGE_MAX_MS) } } as any, order: [['pause_jusqua', 'ASC']], raw: true })
        const dues = lignes.filter((c) => aRattraper({ ...c, contexte: lireObjetJSON(c.contexte) }, maintenant)).slice(0, MAX_RATTRAPAGES)
        if (!dues.length || (await WhatsAppService.statut()).etat !== 'connecte') return 0
        for (const { telephone } of dues) if (await aLaSuite(telephone, () => rattraper(telephone, maintenant))) envoyes++
    } catch (e: any) { log('Assistant WhatsApp, rattrapage :', e?.message) } finally { rattrapage = false }
    return envoyes
}
async function rattraper(telephone: string, maintenant: Date): Promise<boolean> {
    // Relue ici : l'équipe ou la personne a pu écrire entre-temps.
    const ligne = await ConversationsAssistant.findOne({ where: { telephone } })
    const c: any = ligne?.toJSON(), contexte = lireObjetJSON(c?.contexte)
    if (!ligne || !aRattraper({ ...c, contexte }, maintenant)) return false
    const deja = c.jour === aujourdhui() ? Number(c.messages_jour) || 0 : 0
    if (deja >= MAX_MESSAGES_JOUR) return false
    const inscription = contexte.etape === 'coop' && contexte.fiche && Date.now() - contexte.fiche.debut <= DUREE_INSCRIPTION_MS
    const excuse = c.attend_humain_depuis ? T.attenteConseiller : T.attente
    // Noté avant l'envoi : en cas de doute, mieux vaut un message perdu que deux messages.
    await ligne.update({
        contexte: { ...(inscription ? contexte : { etape: 'menu', ...(contexte.sans_audio ? { sans_audio: true } : {}) }), attente: undefined }, pause_jusqua: null, jour: aujourdhui(), messages_jour: deja + 1,
        ...(c.jour === aujourdhui() ? {} : { photos_jour: 0, questions_jour: 0 }),
    })
    const r = await WhatsAppService.envoyer({ to: telephone, message: `${excuse}\n\n${inscription ? rappelCoop(contexte.fiche, numeroCongolais(telephone)) : menu(c.nom)}` })
    if (r.code !== 200) log('Assistant WhatsApp, rattrapage non envoyé :', r.message)
    return r.code === 200
}

async function repondre(m: MessageRecu, i: ReturnType<typeof intentionDe>, contexte: any, etat: any, c: any): Promise<Decision> {
    if (contexte.etape === 'coop' && i.type !== 'stop') { const r = await suivreInscription(m, contexte.fiche, etat); if (r) return r }
    // Personne à qui l'assistant n'a encore jamais répondu (le compteur garde le total du dernier jour).
    if (!Number(c.messages_jour) && menuDAccueil(m.genre, i.type)) { etat.contexte = { etape: 'menu' }; return dire(menu(etat.nom)) }
    if (m.genre === 'photo') return recevoirPhoto(m, etat)
    if (m.genre === 'position' && m.position) return meteoIci(m, m.position, contexte, etat)
    if (m.genre === 'autre') return dire(T.autre)

    const accueil = () => { etat.contexte = { etape: 'menu' }; return dire(menu(etat.nom)) }
    const humain = () => { etat.contexte = { attente: Date.now() }; etat.attend_humain_depuis = new Date(); etat.pause_jusqua = new Date(Date.now() + PAUSE_HUMAIN_MS); etat.demande = null; return dire(T.humain) }
    const photo = async () => { if (!(await iaDisponible())) return dire(T.iaFermee); etat.contexte = { etape: 'photo' }; return dire(T.photo) }
    const commandes = async (reference?: string) => dire(listeCommandes(await commandesDuNumero(ecrituresNumero(m.telephone), reference), reference))

    switch (i.type) {
        case 'menu': return accueil()
        case 'stop': etat.muet = true; return dire(T.stop)
        case 'sans_audio': return dire(TM.sansAudio)
        case 'audio': return dire((await voixDisponible()) ? TM.avecAudio : TM.audioAbsent)
        case 'humain': return humain()
        case 'commande': return commandes(i.reference)
        case 'vendre': return dire(T.vendre)
        case 'cooperative': return inscrire(m, etat)
        case 'diagnostic': return photo()
        case 'meteo': { const { culture, reste } = cultureDite(lieuDemande(m.texte!)); return meteo(m, reste, etat, culture) }
        case 'politesse': return /merci|asante|matondo|melesi/i.test(m.texte!) ? dire(T.merci) : RIEN
        case 'suite': if (contexte.etape === 'liste') return lister(contexte.criteres, contexte.page + 1, etat); if (contexte.etape === 'recoltes') return listerRecoltes(contexte.filtre, contexte.page + 1, etat); if (contexte.etape === 'meteo_culture' && contexte.culture) return conseilsDeCulture(m, contexte.lieu, contexte.culture, etat, true); break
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
            if (contexte.etape === 'rayons') { const categorie = contexte.noms?.[x - 1]; return categorie ? listerRecoltes({ categorie }, 1, etat) : dire(T.choixInvalide(contexte.noms?.length || 1)) }
            if (contexte.etape === 'recoltes') {
                const nom = contexte.noms?.[x - 1]
                if (!nom) return dire(T.choixInvalide(contexte.noms?.length || 1))
                const g = regrouperRecoltes(filtrerRecoltes(await recoltes(), contexte.filtre)).find((y) => y.nom === nom)
                return dire(g ? ficheRecolte(g.nom, g.offres) : "Ce produit n'est plus en vente.")
            }
            if (contexte.etape === 'meteo' && contexte.ids?.length) {
                const id = contexte.ids[x - 1]
                if (!id) return dire(T.choixInvalide(contexte.ids.length))
                return bulletin(m, await lieuDuMessage(m, id), etat, contexte.culture)
            }
            if (contexte.etape === 'meteo_culture') {
                const k = CULTURES[x - 1]
                return k ? conseilsDeCulture(m, contexte.lieu, k.cle, etat) : dire(T.choixInvalide(CULTURES.length))
            }
            if (contexte.etape === 'deux_sens') {
                if (x === 1) return listerRecoltes(contexte.filtre, 1, etat)
                if (x === 2) return lister(contexte.criteres, 1, etat)
                return dire(T.choixInvalide(2))
            }
            if (x === 1) return choisirRayon(etat)
            if (x === 2 || x === 3) return choisirCulture(x === 2 ? 'semence' : 'phyto', etat)
            if (x === 4) return photo()
            if (x === 5) return commandes()
            if (x === 6) return inscrire(m, etat)
            if (x === 7) return dire(T.vendre)
            if (x === 8) return humain()
            if (x === 9) return meteo(m, '', etat)
            return accueil()
        }
    }
    // L'assistant vient de demander un lieu : le message suivant en est un, sauf s'il parle d'autre chose.
    if (contexte.etape === 'meteo' && Date.now() - contexte.quand < ATTENTE_LIEU_MS && !estQuestion(m.texte!) && !veutSemer(m.texte!) && !veutAcheter(m.texte!) && !(await citeProduit(m.texte!))) return meteo(m, lieuDemande(m.texte!), etat, contexte.culture)
    // Après un bulletin, le nom d'une culture seul demande ses conseils ; « acheter du riz » reste un achat.
    if (contexte.etape === 'meteo_culture' && Date.now() - contexte.quand < ATTENTE_LIEU_MS && !veutAcheter(m.texte!) && !veutSemer(m.texte!)) {
        const { culture, reste } = cultureDite(lieuDemande(m.texte!))
        if (culture && !reste) return conseilsDeCulture(m, contexte.lieu, culture, etat)
    }
    return chercher(m.texte || '', contexte, etat, c)
}

/* --------------------------------- Météo --------------------------------- */

const MAX_LIEUX_PROPOSES = 6
const compteDe = async (telephone: string): Promise<number> => ((await Users.findOne({ where: { phone: { [Op.in]: ecrituresNumero(telephone) } } as any, attributes: ['id'], raw: true })) as any)?.id || 0
/** « riz » n'est pas un village, même si « Kabirizi » le contient. */
async function citeProduit(message: string): Promise<boolean> {
    const lu = criteresDe(message, (await catalogue({})).categories), mots = motsUtiles(message)
    return Boolean(lu.categorie || lu.famille || (mots.length && filtrerRecoltes(await recoltes(), { mots }).length))
}
/** Une parcelle ne se lit que par son propriétaire. */
const lieuDuMessage = async (m: MessageRecu, id: string) => lieuParId(id, id.startsWith('parcelle-') ? await compteDe(m.telephone) : 0)
/** Chaque réponse en image signée HewAgri ; une image ratée n'empêche jamais la réponse. */
async function enCartes(m: MessageRecu, liste: { carte: () => Carte | Promise<Carte>, legende: string, secours: string }[]): Promise<Decision> {
    if (!m.accepte_images) return dire(...liste.map((x) => x.secours))
    return { reponses: [], envois: await Promise.all(liste.map(async ({ carte, legende, secours }) => {
        try { return { ...(await rendreCarte(await carte())), legende, secours } } catch (e: any) { log('Carte météo :', e?.message); return { legende, secours } }
    })) }
}
/** Le vocal se prépare pendant que l'image part ; sans lui, la réponse ne change pas. */
async function avecVocal(m: MessageRecu, d: Decision, texte: () => string): Promise<Decision> {
    if (!m.accepte_audio || !d.envois?.length) return d
    try {
        const jeton = await preparerVocal(texte())
        if (!jeton) return d
        const envois = d.envois.map((e, i, l) => (i === l.length - 1 ? { ...e, legende: `${e.legende}\n\n${TM.vocal}`, secours: `${e.secours}\n\n${TM.vocal}` } : e))
        return { ...d, envois, audios: [jeton] }
    } catch (e: any) { log('Vocal météo :', e?.message); return d }
}
const cultureLue = (c: Awaited<ReturnType<typeof conseilsPour>>, avecMeteo: boolean) => ({ avecMeteo, nom: c.culture.nom, article: c.culture.article, conseils: conseilsLus(c.conseils as any), semences: Math.min(c.semences.rows.length, MAX_VARIETES), guide: c.guide.length > 0 })
/** Comme sur la carte : l'eau et les maladies seulement s'il y a quelque chose à faire. */
const conseilsLus = (l: any[]) => l.filter((c) => c.avis !== 'favorable' || !['eau', 'maladies'].includes(c.cle))
async function ficheCulture(lieu: Lieu, culture: Culture, b: Awaited<ReturnType<typeof bulletinDe>>) {
    const c = await conseilsPour(lieu, culture)
    const carte = async () => carteCulture({ c, culture, lieu, b, varietes: await Promise.all(c.semences.rows.slice(0, MAX_VARIETES).map(async (v) => ({ ...v, photo: await photoCarte(v.image) }))) })
    return { c, carte, legende: legendeCulture(c, lieu), secours: texteCulture({ c, lieu, jours: b.jours }) }
}
/** Bulletin, puis conseils de la culture si elle est connue (dite dans le message ou enregistrée avec la parcelle) ; sinon la liste des cultures. */
async function bulletin(m: MessageRecu, lieu: Lieu | string, etat: any, culture?: string | null, demande?: string): Promise<Decision> {
    etat.contexte = {}
    if (typeof lieu === 'string') return dire(lieu)
    const k = cultureDe(culture || lieu.culture)
    try {
        const b = await bulletinDe(lieu), saison = saisonDe(b.date, lieu.province), seul = Boolean(k)
        const cartes = [{ carte: () => carteMeteo({ lieu, b, saison, seul }), legende: legendeMeteo({ lieu, demande, ...b, seul }), secours: texteMeteo({ lieu, demande, ...b, saison, seul }) } as Parameters<typeof enCartes>[1][number]]
        const fiche = k ? await ficheCulture(lieu, k, b) : null
        if (fiche) cartes.push(fiche)
        etat.contexte = { etape: 'meteo_culture', quand: Date.now(), lieu: lieu.id, culture: k?.cle }
        return await avecVocal(m, await enCartes(m, cartes), () => texteAudio({ lieu, bulletin: b, culture: fiche ? cultureLue(fiche.c, true) : undefined }))
    } catch (e) { if (e instanceof ErreurMeteo) return dire(e.message); throw e }
}
async function conseilsDeCulture(m: MessageRecu, id: string, culture: string, etat: any, guide = false): Promise<Decision> {
    const lieu = await lieuDuMessage(m, id), k = cultureDe(culture)
    if (typeof lieu === 'string' || !k) { etat.contexte = {}; return dire(typeof lieu === 'string' ? lieu : T.incompris) }
    etat.contexte = { etape: 'meteo_culture', quand: Date.now(), lieu: id, culture }
    try {
        const b = await bulletinDe(lieu)
        if (!guide) { const fiche = await ficheCulture(lieu, k, b); return await avecVocal(m, await enCartes(m, [fiche]), () => texteAudio({ lieu, bulletin: b, culture: cultureLue(fiche.c, false) })) }
        const c = await conseilsPour(lieu, k)
        return c.guide.length ? await enCartes(m, [{ carte: () => carteGuide({ c, date: b.date }), legende: legendeGuide(c), secours: texteGuide(c) }]) : dire(texteGuide(c))
    } catch (e) { if (e instanceof ErreurMeteo) return dire(e.message); throw e }
}
/** Position partagée : météo de ce point, et de la culture déjà demandée (« météo maïs », puis la position). Arrondie à 1 km, jamais le point exact. */
async function meteoIci(m: MessageRecu, p: { lat: number, lon: number }, contexte: any, etat: any): Promise<Decision> {
    const lieu = await lieuParId(`gps-${p.lat.toFixed(2)},${p.lon.toFixed(2)}`, 0), culture = contexte.etape === 'meteo' ? contexte.culture : null
    if (typeof lieu === 'string') { etat.contexte = { etape: 'meteo', quand: Date.now(), culture, ids: [] }; return dire(TM.horsPays) }
    return bulletin(m, lieu, etat, culture)
}
async function meteo(m: MessageRecu, q: string, etat: any, culture?: string | null): Promise<Decision> {
    const attendre = (lieux: { id: string }[], texte: string) => { etat.contexte = { etape: 'meteo', quand: Date.now(), culture, ids: lieux.map((l) => l.id) }; return dire(texte) }
    if (!q) { const parcelles = (await parcellesDe(await compteDe(m.telephone))).slice(0, MAX_LIEUX_PROPOSES); return attendre(parcelles, TM.lieu(parcelles)) }
    // Une province n'a pas une seule météo ; Kinshasa est aussi une ville.
    if (Object.values(PROVINCES_CULTURE).some((p) => cleLieu(p) === cleLieu(q)) && !villeDe(cleLieu(q))) return attendre([], TM.province(q))
    let lieux: Lieu[] = []
    for (const [nom, ou] of essaisLieu(q)) { lieux = lieuxDistincts(nom, await rechercherLieux(nom, ou)); if (lieux.length) break }
    if (!lieux.length) {
        for (const nom of replisLieu(q)) {
            const l = (await rechercherLieux(nom)).find((x) => estVilleOuTerritoire(nom, x))
            if (l) return bulletin(m, l, etat, culture, q)
        }
        return attendre([], TM.inconnu(q))
    }
    if (lieux.length > 1) { const l = distinguer(lieux.slice(0, MAX_LIEUX_PROPOSES)); return attendre(l, TM.choix(q, l, lieux.length > l.length)) }
    return bulletin(m, lieux[0], etat, culture)
}

/* --------------------------- Produits agricoles --------------------------- */

/** Offres des coopératives actives réellement en vente sur le site, au prix du site ; relues au plus une fois par minute. */
let vente: { lu: number, offres: Recolte[] } | null = null
async function recoltes(): Promise<Recolte[]> {
    if (vente && Date.now() - vente.lu < 60000) return vente.offres
    const lignes = await Hasproducts.findAll({ where: { est_en_ligne: true, qte_en_ligne: { [Op.gt]: 0 }, qte: { [Op.gt]: 0 } } as any, limit: 3000, raw: true }) as any[]
    const lire = async (M: any, cle: string, attributes: string[], where: any = {}) => new Map<number, any>((await M.findAll({ where: { ...where, id: Array.from(new Set(lignes.map((l) => l[cle]).filter(Boolean))) }, attributes, raw: true }) as any[]).map((x) => [x.id, x]))
    const [P, C, U, K, V] = await Promise.all([
        lire(Produits, 'TblEcomProduitId', ['id', 'produit', 'id_category'], { actif_marketplace: true }), lire(Cooperatives, 'TblEcomCooperativeId', ['id', 'cooperative', 'id_province'], { statut: 'active' }), lire(Unites, 'TblEcomUnitesmesureId', ['id', 'unity']),
        Categories.findAll({ raw: true }).then((l: any[]) => new Map(l.map((x) => [x.id, x.category]))), Provinces.findAll({ raw: true }).then((l: any[]) => new Map(l.map((x) => [x.id, x.province]))),
    ])
    const visibles = lignes.filter((l) => P.has(l.TblEcomProduitId) && C.has(l.TblEcomCooperativeId) && U.has(l.TblEcomUnitesmesureId))
    const offres = (await Services.appliquerFraisTransfert({ produits: visibles })).map((l: any) => {
        const p = P.get(l.TblEcomProduitId), k = C.get(l.TblEcomCooperativeId)
        return { id: l.id, nom: p.produit, categorie: K.get(l.TblEcomCategoryId || p.id_category) || null, prix: Number(l.prix_ecommerce ?? l.prix_plus_commission), devise: l.currency || 'CDF', unite: U.get(l.TblEcomUnitesmesureId).unity, quantite: Math.min(l.qte, l.qte_en_ligne), cooperative: k.cooperative, province: V.get(k.id_province) || null } as Recolte
    }).filter((o) => o.prix > 0)
    vente = { lu: Date.now(), offres }
    return offres
}
async function choisirRayon(etat: any): Promise<Decision> {
    const noms = Array.from(new Set((await recoltes()).map((o) => o.categorie).filter(Boolean) as string[])).sort((a, b) => a.localeCompare(b, 'fr'))
    if (!noms.length) return dire(T.ferme)
    etat.contexte = { etape: 'rayons', noms }
    return dire(T.rayons(noms))
}
async function listerRecoltes(filtre: any, page: number, etat: any): Promise<Decision> {
    const groupes = regrouperRecoltes(filtrerRecoltes(await recoltes(), filtre)), vus = page * PAR_LISTE
    if ((page - 1) * PAR_LISTE >= groupes.length) return dire(page > 1 ? "C'est tout pour cette recherche. Répondez avec un numéro de la liste, ou 0️⃣ pour le menu." : T.ferme)
    etat.contexte = { etape: 'recoltes', filtre, page, noms: groupes.slice(0, vus).map((g) => g.nom) }
    return dire(listeRecoltes({ groupes, page, titre: [filtre.categorie || (filtre.mots?.length ? filtre.mots.join(' ') : 'Produits agricoles'), filtre.province && PROVINCES_CULTURE[filtre.province]].filter(Boolean).join(' · ') }))
}
/** Filtre qui donne au moins un produit agricole, ou null. La province s'efface si elle ne donne rien. */
async function chercherRecoltes(message: string, lu: Criteres, contexte: any): Promise<any | null> {
    if (veutSemer(message) || ['liste', 'cultures'].includes(contexte.etape)) return null
    const offres = await recoltes(), province = lu.aire, enCours = ['recoltes', 'rayons'].includes(contexte.etape)
    const lieu = province ? plat(PROVINCES_CULTURE[province]).split(' ') : []
    const mots = motsUtiles(message).filter((x) => !lieu.includes(x) && !(province && estVille(x)))
    const essais = mots.length ? [{ mots, province }, { mots }] : province && enCours ? [{ ...(contexte.filtre || {}), province }] : veutAcheter(message) ? [{ province }] : []
    return essais.find((f) => filtrerRecoltes(offres, f).length) || null
}

/* ----------------------- Inscription d'une coopérative ----------------------- */

let lieux: { lu: number, geo: Geographie } | null = null
async function geographie(): Promise<Geographie> {
    if (lieux && Date.now() - lieux.lu < 3600000) return lieux.geo
    const [p, t] = await Promise.all([Provinces.findAll({ raw: true }), Territoires.findAll({ raw: true })]) as any[][]
    lieux = { lu: Date.now(), geo: { provinces: p.map((x) => ({ id: x.id, nom: x.province })), territoires: t.map((x) => ({ id: x.id, nom: x.territoire, id_province: x.idprovince })) } }
    return lieux.geo
}
const MAX_INSCRIPTIONS_JOUR = 3
const inscriptions = new Map<string, number>()
const cleJour = (telephone: string) => `${aujourdhui()}:${telephone}`

async function inscrire(m: MessageRecu, etat: any): Promise<Decision> {
    if ((inscriptions.get(cleJour(m.telephone)) || 0) >= MAX_INSCRIPTIONS_JOUR) return dire(T.coopTrop)
    const { fiche, texte } = debutCoop(numeroCongolais(m.telephone))
    etat.contexte = { etape: 'coop', fiche }
    return dire(texte)
}
/** Tant que l'inscription est ouverte, chaque message est une réponse ; null si elle est trop ancienne. */
async function suivreInscription(m: MessageRecu, fiche: FicheCoop, etat: any): Promise<Decision | null> {
    if (!fiche || Date.now() - fiche.debut > DUREE_INSCRIPTION_MS) { etat.contexte = {}; return null }
    const numero = numeroCongolais(m.telephone), texte = m.texte || '', t = plat(texte)
    if (m.genre !== 'texte') return dire(`Répondez par écrit, s'il vous plaît.\n\n${rappelCoop(fiche, numero)}`)
    if (/^(annuler|annule|quitter)$/.test(t)) { etat.contexte = {}; return dire(T.coopAnnulee) }
    if (/^(0|menu|conseiller)$/.test(t)) { etat.contexte = {}; return null }
    if (/^(bonjour|bonsoir|salut|bjr|jambo|mbote|hello|merci|ok|aide)$/.test(t) && !(fiche.etape === 'verification' && t === 'ok')) return dire(rappelCoop(fiche, numero))
    const r = avancerCoop(fiche, texte, await geographie(), numero)
    if (!r.envoyer) { etat.contexte = { etape: 'coop', fiche: r.fiche }; return dire(r.texte) }
    const numeroDemande = await creerCooperative(r.fiche)
    etat.contexte = {}
    if (!numeroDemande) return dire(T.coopDeja)
    inscriptions.forEach((_, k) => { if (!k.startsWith(aujourdhui())) inscriptions.delete(k) })
    inscriptions.set(cleJour(m.telephone), (inscriptions.get(cleJour(m.telephone)) || 0) + 1)
    return dire(T.coopEnvoyee(numeroDemande, r.fiche.telephone!))
}
/** Même demande que le formulaire du site, en plus court : toujours « en attente », validée par le super administrateur. */
async function creerCooperative(f: FicheCoop): Promise<string | null> {
    if (await Cooperatives.findOne({ where: { phone: ecrituresNumero(`243${f.telephone!.slice(1)}`), statut: ['en_attente', 'active', 'inactive'] } as any, attributes: ['id'] })) return null
    const num_enregistrement = String(randomLongNumber({ length: 12 }))
    await Cooperatives.create({
        cooperative: f.nom, phone: f.telephone, adresse: f.adresse, id_province: f.id_province, id_territoire: f.id_territoire || undefined, isformel: f.formelle ? 1 : 0, nombre_membres_declares: f.membres,
        comite_gestion: [{ nom: f.responsable, role: 'Autre', autre_role: 'Responsable', telephone: f.telephone }], mobile_money: [], comptes_bancaires: [], cultures_cultivees: [], documents: [], parcelles_communautaires: [],
        num_enregistrement, statut: 'en_attente', createdAt: new Date(),
    } as any)
    return num_enregistrement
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
    if (!rows.length) return dire(page > 1 ? "C'est tout pour cette recherche. Répondez avec un numéro de la liste, ou 0️⃣ pour le menu." : `Aucun résultat pour ${libelleCriteres(criteres, nomDe(r, criteres))}.\n\nÉlargissez la recherche, ou répondez 0️⃣ pour le menu.`)
    // Les numéros continuent d'une page à l'autre : « 2 » désigne toujours la même variété.
    etat.contexte = { etape: 'liste', criteres, page, slugs: r.rows.slice(0, debut + rows.length).map((p: any) => p.slug) }
    return dire(listeProduits({ rows, total: r.rows.length, page, uneCulture: Boolean(criteres.categorie), titre: libelleCriteres(criteres, nomDe(r, criteres)), conseil: criteres.famille !== 'phyto' && !criteres.aire && r.rows.length > PAR_LISTE ? 'Écrivez votre province pour trier, par exemple _Nord-Kivu_.' : '' }))
}
const nomDe = (r: any, c: Criteres) => r.categories.find((k: any) => k.id === c.categorie)?.nom

async function chercher(message: string, contexte: any, etat: any, c: any): Promise<Decision> {
    const { categories, total } = await catalogue({})
    const lu = criteresDe(message, categories), ia = await iaDisponible()
    const question = estQuestion(message)
    const trouvees = !question || !ia ? await chercherRecoltes(message, lu, contexte) : null
    if (trouvees) {
        // « haricot » seul peut être une récolte à acheter ou une semence : on demande.
        const semences = total && !veutAcheter(message) && contexte.etape !== 'recoltes' && contexte.etape !== 'rayons' && Object.keys(lu).length ? (await catalogue(lu)).rows.length : 0
        if (!semences) return listerRecoltes(trouvees, 1, etat)
        etat.contexte = { etape: 'deux_sens', filtre: trouvees, criteres: lu }
        return dire(T.deuxSens(message))
    }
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
        const mots = motsUtiles(message), vente = (await recoltes()).filter((o) => mots.some((x) => plat(o.nom).includes(x))).slice(0, 6)
        const e = echanges.get(c.telephone), liste = e && Date.now() - e.quand < 1800000 ? e.liste : []
        etat.questions_jour++
        try {
            const r = texteWhatsApp((await repondreAssistant(CONSIGNE_ASSISTANT, texteAssistant({ message, produits, recoltes: vente, echange: liste }))).texte)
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
    const r = await diagnostiquerPhoto({ compte: (await compteDe(m.telephone)) || null, source, notes: m.texte || '' })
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
