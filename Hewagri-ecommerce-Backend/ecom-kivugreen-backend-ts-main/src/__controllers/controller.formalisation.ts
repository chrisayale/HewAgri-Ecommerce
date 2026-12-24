/**
 * Formalisation des coopératives :
 *  - administration : vérification (validation / rejet) des documents légaux
 *    joints par les coopératives, gestion des comptes du Guichet unique ;
 *  - coopérative (POS) : ses documents et leurs statuts, ses demandes de
 *    formalisation au Guichet unique ;
 *  - Guichet unique (espace formalisation e-commerce) : connexion par
 *    identifiant + code PIN, traitement des demandes, documents délivrés.
 * Règles métier : helper.formalisation.ts / helper.demandeformalisation.ts.
 */
import { NextFunction, Request, Response } from 'express'
import { Op } from 'sequelize'
import { v4 as uuidv4 } from 'uuid'
import { log } from 'console'
import { HttpStatusCode } from '../__enums/enum.httpsstatuscode'
import { Responder } from '../__helpers/helper.responseserver'
import { fillphone } from '../__helpers/helper.fillphone'
import { comparePWD, hashPWD } from '../__helpers/helper.passwords'
import { randomLongNumber } from '../__helpers/helper.random'
import { Middleware } from '../__middlewares/middleware.cookies'
import { Services } from '../__services/serives.all'
import { Users } from '../__models/model.users'
import { Hasroles } from '../__models/model.hasroles'
import { Hasmembers } from '../__models/model.hasmembers'
import { Cooperatives } from '../__models/model.cooperatives'
import { Provinces } from '../__models/model.provinces'
import { Territoires } from '../__models/model.territoires'
import { AgentsGuichet, DemandesFormalisation } from '../__models/model.formalisation'
import {
    CATEGORIES_DOCUMENTS, LIBELLES_CATEGORIES_DOCUMENTS, LIBELLES_STATUTS_DOCUMENT,
    appliquerVerification, calculerIndiceFormalisation, compterDocuments, normaliserDocuments, validerFormatDocument,
} from '../__helpers/helper.formalisation'
import {
    ActionDemande, LIBELLES_DOCUMENTS_ETAT, LIBELLES_STATUTS_DEMANDE, STATUTS_DEMANDE_ACTIFS, StatutDemande,
    ajouterHistorique, avancementDemande, libelleDocument, lireListe, referenceDemande, statutApres,
    validerNouvelleDemande, verifierAction,
} from '../__helpers/helper.demandeformalisation'

export const ROLE_GUICHET_UNIQUE = 9
const ROLES_ADMIN = [1, 2]
const DUREE_SESSION_GUICHET_S = 8 * 3600

const lireJSON = (v: any) => { if (typeof v === 'string') { try { return JSON.parse(v) } catch { return null } } return v }
const rolesDe = (req: Request): number[] => ((req as any).currentuser?.roles || []).map((r: any) => Number(r))
const estAdmin = (req: Request) => rolesDe(req).some((r) => ROLES_ADMIN.includes(r))
const nomComplet = (u: any) => u ? [u.prenom, u.nom, u.postnom && u.postnom !== '---' ? u.postnom : null].filter(Boolean).join(' ') : null

function nomFichierValide(fichier: any): string | null {
    if (!fichier) return 'Joignez le fichier du document (PDF ou photo).'
    return validerFormatDocument(fichier)
}

async function agentDe(idUser: any) {
    if (!idUser) return null
    const a = await AgentsGuichet.findOne({ where: { TblEcomUserId: idUser } })
    return a ? (a.toJSON() as any) : null
}

/** Accès à l'espace formalisation : agent du Guichet actif, ou admin de la plateforme. */
export async function accesGuichet(req: Request, res: Response, next: NextFunction) {
    try {
        const { currentuser } = req as any
        if (!currentuser?.__id) return Responder(res, HttpStatusCode.Unauthorized, 'Connectez-vous à l’espace formalisation.')
        if (estAdmin(req)) return next()
        const agent = await agentDe(currentuser.__id)
        if (!agent || agent.statut !== 'actif') return Responder(res, HttpStatusCode.Forbidden, 'Accès réservé aux agents du Guichet unique.')
        ;(req as any).agentGuichet = agent
        return next()
    } catch (error) {
        log(error)
        return Responder(res, HttpStatusCode.InternalServerError, 'Vérification de l’accès impossible.')
    }
}

async function lieuxDe(coops: any[]) {
    const idsP = Array.from(new Set(coops.map((c) => c.id_province).filter(Boolean)))
    const idsT = Array.from(new Set(coops.map((c) => c.id_territoire).filter(Boolean)))
    const [ps, ts] = await Promise.all([
        idsP.length ? Provinces.findAll({ where: { id: idsP }, attributes: ['id', 'province'], raw: true }) : [],
        idsT.length ? Territoires.findAll({ where: { id: idsT }, raw: true }) : [],
    ])
    const P = new Map((ps as any[]).map((p) => [p.id, p.province]))
    const T = new Map((ts as any[]).map((t) => [t.id, t.territoire || t.nom || null]))
    return (c: any) => ({ province: P.get(c.id_province) || null, territoire: T.get(c.id_territoire) || null })
}

const coopResume = (c: any, lieu: any) => c ? {
    id: c.id, cooperative: c.cooperative, sigle: c.sigle, logo: c.logo, isformel: c.isformel, forme_juridique: c.forme_juridique,
    phone: c.phone, email: c.email, ...lieu(c),
} : null

function demandeVue(d: any, coop: any, lieu: any, agents?: Map<number, any>) {
    const docsCoop = lireJSON(coop?.documents) || []
    return {
        id: d.id, reference: d.reference, statut: d.statut, libelle_statut: LIBELLES_STATUTS_DEMANDE[d.statut as StatutDemande] || d.statut,
        documents_demandes: lireListe(lireJSON(d.documents_demandes)),
        forme_juridique_visee: d.forme_juridique_visee,
        libelle_forme_visee: d.forme_juridique_visee ? (CATEGORIES_DOCUMENTS as any)[d.forme_juridique_visee]?.libelle || d.forme_juridique_visee : null,
        message: d.message, motif: d.motif,
        historique: lireListe(lireJSON(d.historique)),
        date_prise_en_charge: d.date_prise_en_charge, date_cloture: d.date_cloture, createdAt: d.createdAt, updatedAt: d.updatedAt,
        agent: d.agent_id && agents?.get(d.agent_id) ? agents.get(d.agent_id) : null,
        avancement: avancementDemande({ reference: d.reference, documents_demandes: lireJSON(d.documents_demandes) }, docsCoop),
        cooperative: coopResume(coop, lieu),
    }
}

async function agentsParId(ids: any[]) {
    const uniques = Array.from(new Set(ids.filter(Boolean)))
    if (!uniques.length) return new Map<number, any>()
    const [users, agents] = await Promise.all([
        Users.findAll({ where: { id: uniques }, attributes: ['id', 'nom', 'postnom', 'prenom'], raw: true }),
        AgentsGuichet.findAll({ where: { TblEcomUserId: uniques }, raw: true }),
    ])
    const A = new Map((agents as any[]).map((a) => [a.TblEcomUserId, a]))
    return new Map((users as any[]).map((u) => [u.id, { id: u.id, nom: nomComplet(u), service: A.get(u.id)?.service || 'Administration HewAgri' }]))
}

/** Applique une action du cycle de vie et l'inscrit à l'historique. */
async function appliquerAction(req: Request, res: Response, demande: any, action: ActionDemande, message?: string | null, extra: Record<string, any> = {}) {
    const d = demande.toJSON() as any
    const erreur = verifierAction(action, d.statut, message)
    if (erreur) return Responder(res, HttpStatusCode.Conflict, erreur)
    const { currentuser } = req as any
    const u = await Users.findOne({ where: { id: currentuser?.__id }, attributes: ['nom', 'postnom', 'prenom'], raw: true }).catch(() => null)
    const statut = statutApres(action, d.statut)
    const texte = typeof message === 'string' && message.trim() ? message.trim().slice(0, 1000) : null
    await demande.update({
        statut,
        historique: ajouterHistorique(lireJSON(d.historique), { date: new Date().toISOString(), statut, action, par: currentuser?.__id ?? null, nom: nomComplet(u), message: texte }),
        ...extra,
    })
    return null
}

export const __controllerFormalisation = {
    // ------------------------------------------------------------------ public
    /** Connexion d'un agent du Guichet unique (identifiant + code PIN reçu par SMS). */
    connexion: async (req: Request, res: Response) => {
        const brut = String((req.body as any)?.identifiant || (req.body as any)?.phone || '').trim()
        const pin = String((req.body as any)?.pin || (req.body as any)?.password || '').trim()
        if (!brut || !pin) return Responder(res, HttpStatusCode.NotAcceptable, 'Saisissez votre identifiant et votre code PIN.')
        try {
            const estEmail = brut.includes('@')
            const compte = await Users.findOne({ where: estEmail ? { email: brut.toLowerCase() } : { phone: fillphone({ phone: brut }) } })
            const c = compte ? (compte.toJSON() as any) : null
            const ok = c ? await comparePWD({ hashedtext: c.password || '', plaintext: pin }).catch(() => false) : false
            if (!c || !ok) return Responder(res, HttpStatusCode.Forbidden, 'Identifiant ou code PIN incorrect.')
            const agent = await agentDe(c.id)
            if (!agent) return Responder(res, HttpStatusCode.Forbidden, 'Ce compte n’est pas un compte du Guichet unique.')
            if (agent.statut !== 'actif') return Responder(res, HttpStatusCode.Forbidden, 'Ce compte est suspendu. Contactez l’administration HewAgri.')
            const roles = ((await Hasroles.findAll({ where: { TblEcomUserId: c.id }, attributes: ['TblEcomRoleId'], raw: true }).catch(() => [])) as any[]).map((r) => r.TblEcomRoleId).filter(Boolean)
            Middleware.onSignin({
                expiresIn: `${DUREE_SESSION_GUICHET_S}s`,
                data: { phone: c.phone, uuid: c.uuid, __id: c.id, roles: roles.length ? roles : [ROLE_GUICHET_UNIQUE] },
            }, (_reject: string, token: string) => {
                if (!token) return Responder(res, HttpStatusCode.InternalServerError, 'Impossible d’ouvrir la session, réessayez.')
                return Responder(res, HttpStatusCode.Ok, {
                    token,
                    expires_in: DUREE_SESSION_GUICHET_S,
                    user: { id: c.id, nom: nomComplet(c), phone: c.phone, email: c.email },
                    agent: { service: agent.service, fonction: agent.fonction },
                })
            })
        } catch (error) {
            log(error)
            return Responder(res, HttpStatusCode.InternalServerError, 'Connexion impossible pour le moment.')
        }
    },

    /** Catalogue (libellés) - partagé par le POS, l'admin et l'espace formalisation. */
    catalogue: async (_req: Request, res: Response) => {
        return Responder(res, HttpStatusCode.Ok, {
            documents_etat: Object.entries(LIBELLES_DOCUMENTS_ETAT).map(([categorie, libelle]) => ({ categorie, libelle })),
            categories_documents: Object.entries(LIBELLES_CATEGORIES_DOCUMENTS).map(([categorie, libelle]) => ({ categorie, libelle })),
            formes: Object.entries(CATEGORIES_DOCUMENTS).map(([code, f]) => ({ code, libelle: f.libelle, obligatoires: f.obligatoires, membres_min: f.membres_min || null })),
            statuts_document: LIBELLES_STATUTS_DOCUMENT,
            statuts_demande: LIBELLES_STATUTS_DEMANDE,
        })
    },

    // ------------------------------------------------------------- coopérative
    /** Documents de la coopérative (avec statuts) et ses demandes de formalisation. */
    espaceCooperative: async (req: Request, res: Response) => {
        const { idcooperative } = req.params as any
        try {
            const coop = await Cooperatives.findOne({ where: { id: idcooperative } })
            if (!coop) return Responder(res, HttpStatusCode.NotFound, 'Coopérative introuvable.')
            const c = coop.toJSON() as any
            const docs = lireJSON(c.documents) || []
            const demandes = await DemandesFormalisation.findAll({ where: { TblEcomCooperativeId: c.id }, order: [['id', 'DESC']], raw: true })
            const agents = await agentsParId((demandes as any[]).map((d) => d.agent_id))
            const lieu = await lieuxDe([c])
            const indice = calculerIndiceFormalisation({ isformel: c.isformel, forme_juridique: c.forme_juridique, documents: docs, comptes_bancaires: lireJSON(c.comptes_bancaires), compte_mobile_money_business: !!c.compte_mobile_money_business })
            return Responder(res, HttpStatusCode.Ok, {
                cooperative: coopResume(c, lieu),
                documents: normaliserDocuments(docs).reverse(),
                compteurs: compterDocuments(docs),
                indice,
                demandes: (demandes as any[]).map((d) => demandeVue(d, c, lieu, agents)),
                demande_active: (demandes as any[]).some((d) => STATUTS_DEMANDE_ACTIFS.includes(d.statut)),
            })
        } catch (error) {
            log(error)
            return Responder(res, HttpStatusCode.InternalServerError, 'Lecture des documents impossible.')
        }
    },

    /** Nouvelle demande de formalisation (une seule demande en cours à la fois). */
    creerDemande: async (req: Request, res: Response) => {
        const { idcooperative } = req.params as any
        const { erreur, valeurs } = validerNouvelleDemande(req.body)
        if (erreur || !valeurs) return Responder(res, HttpStatusCode.NotAcceptable, erreur)
        try {
            const coop = await Cooperatives.findOne({ where: { id: idcooperative } })
            if (!coop) return Responder(res, HttpStatusCode.NotFound, 'Coopérative introuvable.')
            const enCours = await DemandesFormalisation.findOne({ where: { TblEcomCooperativeId: idcooperative, statut: STATUTS_DEMANDE_ACTIFS } })
            if (enCours) return Responder(res, HttpStatusCode.Conflict, `Une demande est déjà en cours (${(enCours.toJSON() as any).reference}). Attendez sa clôture ou annulez-la.`)
            const { currentuser } = req as any
            const u = await Users.findOne({ where: { id: currentuser?.__id }, attributes: ['nom', 'postnom', 'prenom'], raw: true }).catch(() => null)
            const demande = await DemandesFormalisation.create({
                TblEcomCooperativeId: parseInt(idcooperative),
                ...valeurs,
                statut: 'soumise',
                demande_par: currentuser?.__id ?? null,
                historique: [{ date: new Date().toISOString(), statut: 'soumise', action: 'soumettre', par: currentuser?.__id ?? null, nom: nomComplet(u), message: valeurs.message }],
            })
            const reference = referenceDemande((demande as any).id)
            await demande.update({ reference })
            return Responder(res, HttpStatusCode.Ok, { message: `Demande ${reference} envoyée au Guichet unique.`, demande: { ...(demande.toJSON() as any), reference } })
        } catch (error) {
            log(error)
            return Responder(res, HttpStatusCode.InternalServerError, 'Envoi de la demande impossible.')
        }
    },

    /** Réponse de la coopérative à une demande de complément, ou annulation. */
    actionCooperative: (action: 'repondre' | 'annuler') => async (req: Request, res: Response) => {
        const { idcooperative, iddemande } = req.params as any
        try {
            const demande = await DemandesFormalisation.findOne({ where: { id: iddemande, TblEcomCooperativeId: idcooperative } })
            if (!demande) return Responder(res, HttpStatusCode.NotFound, 'Demande introuvable pour cette coopérative.')
            const fin = await appliquerAction(req, res, demande, action, (req.body as any)?.message, action === 'annuler' ? { date_cloture: new Date() } : {})
            if (fin) return fin
            return Responder(res, HttpStatusCode.Ok, { message: action === 'annuler' ? 'Demande annulée.' : 'Réponse envoyée au Guichet unique.', demande: demande.toJSON() })
        } catch (error) {
            log(error)
            return Responder(res, HttpStatusCode.InternalServerError, 'Action impossible.')
        }
    },

    // ---------------------------------------------------------- administration
    /** Documents des coopératives à vérifier (ou tous, selon ?statut=). */
    documentsAVerifier: async (req: Request, res: Response) => {
        const statut = String((req.query as any)?.statut || 'en_attente')
        try {
            const coops = (await Cooperatives.findAll({ raw: true })) as any[]
            const lieu = await lieuxDe(coops)
            const lignes: any[] = []
            const compteurs = { en_attente: 0, valide: 0, rejete: 0 }
            for (const c of coops) {
                for (const d of normaliserDocuments(lireJSON(c.documents))) {
                    compteurs[d.statut]++
                    if (statut === 'tous' || d.statut === statut) lignes.push({ document: d, cooperative: coopResume(c, lieu) })
                }
            }
            lignes.sort((a, b) => String(b.document.date_ajout || '').localeCompare(String(a.document.date_ajout || '')))
            const verificateurs = await agentsParId(lignes.map((l) => l.document.verifie_par))
            lignes.forEach((l) => { l.document.verifie_par_nom = l.document.verifie_par ? verificateurs.get(l.document.verifie_par)?.nom || null : null })
            return Responder(res, HttpStatusCode.Ok, { rows: lignes, compteurs, cooperatives_concernees: new Set(lignes.map((l) => l.cooperative.id)).size })
        } catch (error) {
            log(error)
            return Responder(res, HttpStatusCode.InternalServerError, 'Lecture des documents impossible.')
        }
    },

    /** Validation ou rejet d'un document par l'administration. */
    verifierDocument: async (req: Request, res: Response) => {
        const { idcooperative, iddocument } = req.params as any
        const { decision, motif } = req.body as any
        try {
            const coop = await Cooperatives.findOne({ where: { id: idcooperative } })
            if (!coop) return Responder(res, HttpStatusCode.NotFound, 'Coopérative introuvable.')
            const r = appliquerVerification(lireJSON((coop.toJSON() as any).documents), iddocument, { decision, motif, par: (req as any).currentuser?.__id ?? null })
            if (r.erreur) return Responder(res, r.code === 404 ? HttpStatusCode.NotFound : HttpStatusCode.NotAcceptable, r.erreur)
            await coop.update({ documents: r.documents })
            return Responder(res, HttpStatusCode.Ok, { message: decision === 'valide' ? 'Document validé.' : 'Document rejeté.', document: r.document, compteurs: compterDocuments(r.documents) })
        } catch (error) {
            log(error)
            return Responder(res, HttpStatusCode.InternalServerError, 'Vérification impossible.')
        }
    },

    /** Comptes du Guichet unique. */
    listeAgents: async (_req: Request, res: Response) => {
        try {
            const agents = (await AgentsGuichet.findAll({ order: [['id', 'DESC']], raw: true })) as any[]
            const ids = agents.map((a) => a.TblEcomUserId)
            const [users, traitees] = await Promise.all([
                ids.length ? Users.findAll({ where: { id: ids }, attributes: ['id', 'nom', 'postnom', 'prenom', 'phone', 'email'], raw: true }) : [],
                ids.length ? DemandesFormalisation.findAll({ where: { agent_id: ids }, attributes: ['agent_id', 'statut'], raw: true }) : [],
            ])
            const U = new Map((users as any[]).map((u) => [u.id, u]))
            return Responder(res, HttpStatusCode.Ok, {
                rows: agents.map((a) => {
                    const u = U.get(a.TblEcomUserId) || {}
                    const siennes = (traitees as any[]).filter((t) => t.agent_id === a.TblEcomUserId)
                    return { ...a, nom: nomComplet(u), phone: u.phone || null, email: u.email || null, demandes_traitees: siennes.length, demandes_terminees: siennes.filter((t) => t.statut === 'completee').length }
                }),
            })
        } catch (error) {
            log(error)
            return Responder(res, HttpStatusCode.InternalServerError, 'Lecture des comptes impossible.')
        }
    },

    /** Création d'un compte agent : code PIN à 6 chiffres envoyé par SMS. */
    creerAgent: async (req: Request, res: Response) => {
        const { nom, postnom, prenom, phone, email, service, fonction } = req.body as any
        if (!nom || !String(nom).trim() || !phone || !String(phone).trim() || !service || !String(service).trim()) {
            return Responder(res, HttpStatusCode.NotAcceptable, 'Le nom, le téléphone et le service sont obligatoires.')
        }
        try {
            const tel = fillphone({ phone: String(phone).trim() })
            const mail = typeof email === 'string' && email.trim() ? email.trim().toLowerCase() : null
            const existant = await Users.findOne({ where: { [Op.or]: [{ phone: tel }, ...(mail ? [{ email: mail }] : [])] } as any })
            if (existant) return Responder(res, HttpStatusCode.Conflict, 'Ce téléphone ou cet e-mail est déjà utilisé par un autre compte HewAgri.')
            const pin = randomLongNumber({ length: 6 })
            const user = await Users.create({
                uuid: uuidv4(), nom: String(nom).trim(), postnom: (postnom && String(postnom).trim()) || '---', prenom: (prenom && String(prenom).trim()) || null,
                phone: tel, email: mail, password: await hashPWD({ plaintext: pin }), isvalidated: 1,
            } as any)
            const iduser = (user as any).id
            await Services.addRoleToUser({ inputs: { idroles: [ROLE_GUICHET_UNIQUE], iduser }, transaction: undefined as any, cb: () => { } })
            const agent = await AgentsGuichet.create({ TblEcomUserId: iduser, service: String(service).trim().slice(0, 160), fonction: fonction ? String(fonction).trim().slice(0, 120) : null, statut: 'actif', cree_par: (req as any).currentuser?.__id ?? null })
            Services.onSendSMS({
                is_flash: false,
                to: tel,
                content: `Bonjour ${String(nom).trim()}, votre compte Guichet unique HewAgri est créé. Connectez-vous à l'espace formalisation avec ${tel} et le code PIN ${pin}. Ne le communiquez à personne.`,
            }).then(() => { }).catch((err: any) => { log(err) })
            return Responder(res, HttpStatusCode.Ok, { message: `Compte créé : le code PIN a été envoyé par SMS au ${tel}.`, agent: { ...(agent.toJSON() as any), nom: nomComplet({ nom, postnom, prenom }), phone: tel, email: mail } })
        } catch (error) {
            log(error)
            return Responder(res, HttpStatusCode.InternalServerError, 'Création du compte impossible.')
        }
    },

    /** Activer / suspendre un compte agent. */
    statutAgent: async (req: Request, res: Response) => {
        const { idagent } = req.params as any
        const { statut } = req.body as any
        if (statut !== 'actif' && statut !== 'suspendu') return Responder(res, HttpStatusCode.NotAcceptable, 'Le statut doit être « actif » ou « suspendu ».')
        try {
            const agent = await AgentsGuichet.findOne({ where: { id: idagent } })
            if (!agent) return Responder(res, HttpStatusCode.NotFound, 'Compte introuvable.')
            await agent.update({ statut })
            return Responder(res, HttpStatusCode.Ok, { message: statut === 'actif' ? 'Compte réactivé.' : 'Compte suspendu.', agent: agent.toJSON() })
        } catch (error) {
            log(error)
            return Responder(res, HttpStatusCode.InternalServerError, 'Modification impossible.')
        }
    },

    // ---------------------------------------------------------- Guichet unique
    /** Demandes reçues (filtre ?statut=, recherche ?q=), avec les compteurs. */
    listeDemandes: async (req: Request, res: Response) => {
        const statut = String((req.query as any)?.statut || '')
        const q = String((req.query as any)?.q || '').trim().toLowerCase()
        try {
            const toutes = (await DemandesFormalisation.findAll({ order: [['id', 'DESC']], raw: true })) as any[]
            const ids = Array.from(new Set(toutes.map((d) => d.TblEcomCooperativeId)))
            const coops = ids.length ? ((await Cooperatives.findAll({ where: { id: ids }, raw: true })) as any[]) : []
            const C = new Map(coops.map((c) => [c.id, c]))
            const lieu = await lieuxDe(coops)
            const agents = await agentsParId(toutes.map((d) => d.agent_id))
            const compteurs: Record<string, number> = { soumise: 0, en_cours: 0, complement_demande: 0, completee: 0, rejetee: 0, annulee: 0 }
            toutes.forEach((d) => { compteurs[d.statut] = (compteurs[d.statut] || 0) + 1 })
            const rows = toutes
                .filter((d) => !statut || statut === 'tous' || (statut === 'actives' ? STATUTS_DEMANDE_ACTIFS.includes(d.statut) : d.statut === statut))
                .map((d) => demandeVue(d, C.get(d.TblEcomCooperativeId), lieu, agents))
                .filter((d) => !q || [d.reference, d.cooperative?.cooperative, d.cooperative?.sigle, d.cooperative?.province, d.cooperative?.territoire].some((x) => String(x || '').toLowerCase().includes(q)))
            return Responder(res, HttpStatusCode.Ok, { rows, compteurs, total: toutes.length })
        } catch (error) {
            log(error)
            return Responder(res, HttpStatusCode.InternalServerError, 'Lecture des demandes impossible.')
        }
    },

    /** Dossier complet d'une demande : coopérative, pièces déjà validées, avancement. */
    detailDemande: async (req: Request, res: Response) => {
        const { iddemande } = req.params as any
        try {
            const demande = await DemandesFormalisation.findOne({ where: { id: iddemande }, raw: true }) as any
            if (!demande) return Responder(res, HttpStatusCode.NotFound, 'Demande introuvable.')
            const coop = await Cooperatives.findOne({ where: { id: demande.TblEcomCooperativeId }, raw: true }) as any
            const lieu = await lieuxDe(coop ? [coop] : [])
            const agents = await agentsParId([demande.agent_id])
            const [membres, responsable] = await Promise.all([
                coop ? Hasmembers.count({ where: { TblEcomCooperativeId: coop.id } as any }) : 0,
                coop?.id_responsable ? Users.findOne({ where: { id: coop.id_responsable }, attributes: ['nom', 'postnom', 'prenom', 'phone', 'email'], raw: true }) : null,
            ])
            const docs = normaliserDocuments(lireJSON(coop?.documents)).filter((d) => d.statut !== 'rejete').reverse()
            return Responder(res, HttpStatusCode.Ok, {
                demande: demandeVue(demande, coop, lieu, agents),
                dossier: coop ? {
                    adresse: coop.adresse, date_creation: coop.date_creation, num_enregistrement: coop.num_enregistrement,
                    membres, membres_declares: coop.nombre_membres_declares,
                    comite_gestion: lireListe(lireJSON(coop.comite_gestion)),
                    responsable: responsable ? { nom: nomComplet(responsable), phone: (responsable as any).phone, email: (responsable as any).email } : null,
                    document_creation: coop.file || null,
                    documents: docs,
                } : null,
            })
        } catch (error) {
            log(error)
            return Responder(res, HttpStatusCode.InternalServerError, 'Lecture de la demande impossible.')
        }
    },

    /** Prise en charge, demande de complément, clôture ou rejet par le Guichet. */
    actionGuichet: (action: 'prendre_en_charge' | 'demander_complement' | 'terminer' | 'rejeter') => async (req: Request, res: Response) => {
        const { iddemande } = req.params as any
        const message = (req.body as any)?.message
        try {
            const demande = await DemandesFormalisation.findOne({ where: { id: iddemande } })
            if (!demande) return Responder(res, HttpStatusCode.NotFound, 'Demande introuvable.')
            const d = demande.toJSON() as any
            const extra: Record<string, any> = {}
            if (action === 'prendre_en_charge') { extra.agent_id = (req as any).currentuser?.__id ?? null; extra.date_prise_en_charge = new Date() }
            if (action === 'demander_complement') extra.motif = String(message || '').trim().slice(0, 1000)
            if (action === 'rejeter') { extra.motif = String(message || '').trim().slice(0, 1000); extra.date_cloture = new Date() }
            if (action === 'terminer') extra.date_cloture = new Date()
            const fin = await appliquerAction(req, res, demande, action, message, extra)
            if (fin) return fin
            // Formalisation terminée avec une forme juridique visée : la
            // coopérative devient formelle sous cette forme.
            if (action === 'terminer' && d.forme_juridique_visee) {
                await Cooperatives.update({ isformel: 1, forme_juridique: d.forme_juridique_visee } as any, { where: { id: d.TblEcomCooperativeId } })
            }
            const messages: Record<string, string> = { prendre_en_charge: 'Demande prise en charge.', demander_complement: 'Complément demandé à la coopérative.', terminer: 'Demande terminée.', rejeter: 'Demande rejetée.' }
            return Responder(res, HttpStatusCode.Ok, { message: messages[action], demande: demande.toJSON() })
        } catch (error) {
            log(error)
            return Responder(res, HttpStatusCode.InternalServerError, 'Action impossible.')
        }
    },

    /** Document délivré par le Guichet : ajouté à la coopérative, validé d'office. */
    delivrerDocument: async (req: Request, res: Response) => {
        const { iddemande } = req.params as any
        const { categorie, numero, libelle } = req.body as any
        const fichier = (req.files as any)?.fichier
        const erreurFichier = nomFichierValide(fichier)
        if (erreurFichier) return Responder(res, HttpStatusCode.NotAcceptable, erreurFichier)
        try {
            const demande = await DemandesFormalisation.findOne({ where: { id: iddemande } })
            if (!demande) return Responder(res, HttpStatusCode.NotFound, 'Demande introuvable.')
            const d = demande.toJSON() as any
            const erreur = verifierAction('delivrer', d.statut)
            if (erreur) return Responder(res, HttpStatusCode.Conflict, erreur)
            if (!lireListe(lireJSON(d.documents_demandes)).includes(categorie)) return Responder(res, HttpStatusCode.NotAcceptable, 'Ce document ne fait pas partie de la demande.')
            const coop = await Cooperatives.findOne({ where: { id: d.TblEcomCooperativeId } })
            if (!coop) return Responder(res, HttpStatusCode.NotFound, 'Coopérative introuvable.')
            const { code, data } = await Services.uploadfile({ inputs: { file: req, saveas: 'as_docs', type: 'fichier' } })
            if (code !== 200) return Responder(res, HttpStatusCode.NotAcceptable, 'Échec du téléversement du document.')
            const c = coop.toJSON() as any
            const forme = (CATEGORIES_DOCUMENTS as any)[d.forme_juridique_visee || c.forme_juridique]
            const maintenant = new Date().toISOString()
            const idUser = (req as any).currentuser?.__id ?? null
            const document = {
                id: uuidv4(),
                categorie,
                type: forme?.obligatoires?.includes(categorie) ? 'obligatoire' : 'additionnel',
                libelle: (typeof libelle === 'string' && libelle.trim()) || libelleDocument(categorie),
                numero: typeof numero === 'string' && numero.trim() ? numero.trim().slice(0, 80) : null,
                fichier: data.fullpath,
                date_ajout: maintenant.slice(0, 10),
                statut: 'valide',
                source: 'guichet',
                demande_reference: d.reference,
                ajoute_par: idUser,
                verifie_par: idUser,
                date_verification: maintenant,
            }
            await coop.update({ documents: [...(lireJSON(c.documents) || []), document] })
            const u = await Users.findOne({ where: { id: idUser }, attributes: ['nom', 'postnom', 'prenom'], raw: true }).catch(() => null)
            await demande.update({ historique: ajouterHistorique(lireJSON(d.historique), { date: maintenant, statut: d.statut, action: 'delivrer', par: idUser, nom: nomComplet(u), message: `${document.libelle}${document.numero ? ` n° ${document.numero}` : ''} délivré` }) })
            return Responder(res, HttpStatusCode.Ok, { message: `${document.libelle} ajouté au dossier de la coopérative.`, document })
        } catch (error) {
            log(error)
            return Responder(res, HttpStatusCode.InternalServerError, 'Ajout du document impossible.')
        }
    },
}
