import { fillphone } from "../__helpers/helper.fillphone";
import { HttpStatusCode } from "../__enums/enum.httpsstatuscode";
import { Responder } from "../__helpers/helper.responseserver";
import { Users } from "../__models";
import { Banks } from "../__models/model.banks";
import { NextFunction, Request, Response } from "express";
import { comparePWD, hashPWD } from "../__helpers/helper.passwords";
import { Middleware } from "../__middlewares/middleware.cookies";
import { Op } from "sequelize";
import { Hasroles } from "../__models/model.hasroles";
import { randomLongNumber } from "../__helpers/helper.random";
import { Services } from "../__services/serives.all";
import { peutTraiterDemande, construireMessageCompteCree } from "../__helpers/helper.partenaires";
import { v4 as uuidv4 } from 'uuid';
import { log } from "console";
import { Cooperatives } from "../__models/model.cooperatives";
import { Hasmembers } from "../__models/model.hasmembers";
import { Credits } from "../__models/model.credits";
import { Historiquesmembersstocks } from "../__models/model.histories";
import { DepensesProduction } from "../__models/model.depensesproduction";
import { __controllerCooperatives } from "./controller.cooperatives";
import { agregerSaisonsMembre, mapCreditsAnterieurs } from "../__helpers/helper.dossierscredit";
import { calculerCashFlowSaison } from "../__helpers/helper.cashflowsaison";
import { Retributions } from "../__models/model.retributions";
import { Configs } from "../__models/model.configs";
import { calculerCashFlowBancableMembre, calculerDSCRBancable, creditsEnDefaut, detteCreditsEnCdf, echeancesCreditsEnCdf, montantCreditCdf } from "../__helpers/helper.cashflowbancable";
import { validerDemandeBanque, suiviDemandeBanque, accesEspaceBanque, decoderCodeCarte, decisionConnexionBanque, normaliserConnexionBanque } from "../__helpers/helper.espacebanque";


/**
 * Banque rattachée à l'utilisateur connecté (id_responsable). Un même
 * utilisateur peut apparaître sur plusieurs lignes (données historiques) :
 * la banque ACTIVE est prioritaire, sinon la plus récente.
 */
export async function trouverBanqueUtilisateur(idUser: any): Promise<any | null> {
    if (!idUser) return null
    const lignes = await Banks.findAll({ where: { id_responsable: idUser }, order: [['id', 'DESC']] })
    return lignes.find((b) => (b.toJSON() as any).statut === 'active') || lignes[0] || null
}

// Rôle attribué au responsable d'une banque partenaire à la création du
// compte (voir startup.seed.ts seedRoles) - purement identificatoire pour
// router vers l'espace banque côté e-commerce, jamais utilisé pour
// restreindre l'accès (signin()/placecommande() etc. n'ont aucune
// restriction de rôle, voir serives.all.ts).
const ROLE_BANQUE_PARTENAIRE = 6

// Durée de session de l'espace banque (secondes) - journée de travail.
const DUREE_SESSION_BANQUE_S = 8 * 3600

export const __controllerBanks = {
    /**
     * Connexion d'une banque partenaire à l'espace banque e-commerce :
     * téléphone ou e-mail + code PIN reçu par SMS (voir creerCompte()).
     * Réservée aux comptes responsables d'une banque ACTIVE - à la différence
     * de /users/user/auth/bank, utilisée par le portail d'administration.
     */
    connexion: async (req: Request, res: Response) => {
        const corps = req.body as any
        const { identifiant, estEmail, pin } = normaliserConnexionBanque({ identifiant: corps?.identifiant || corps?.phone, pin: corps?.pin || corps?.password })
        if (!identifiant || !pin) return Responder(res, HttpStatusCode.NotAcceptable, "Saisissez l'identifiant et le code PIN de la banque.")
        try {
            const conditions: any[] = estEmail ? [{ email: identifiant }] : [{ phone: fillphone({ phone: identifiant }) }]
            const compte = await Users.findOne({ where: { [Op.or]: conditions } })
            const c = compte ? (compte.toJSON() as any) : null
            const motDePasseValide = c ? await comparePWD({ hashedtext: c.password || '', plaintext: pin }).catch(() => false) : false
            const banqueModele = c && motDePasseValide ? await trouverBanqueUtilisateur(c.id) : null
            const banque = banqueModele ? (banqueModele.toJSON() as any) : null
            const decision = decisionConnexionBanque({ compte: c, motDePasseValide: !!motDePasseValide, banque })
            if (!decision.autorise) return Responder(res, decision.code === 406 ? HttpStatusCode.NotAcceptable : HttpStatusCode.Forbidden, decision.message)

            const roles = (await Hasroles.findAll({ where: { TblEcomUserId: c.id }, attributes: ['TblEcomRoleId'], raw: true }).catch(() => []) as any[])
                .map((r) => r.TblEcomRoleId).filter(Boolean)
            Middleware.onSignin({
                expiresIn: `${DUREE_SESSION_BANQUE_S}s`,
                data: { phone: c.phone, uuid: c.uuid, __id: c.id, roles: roles.length ? roles : [ROLE_BANQUE_PARTENAIRE] },
            }, (reject: string, token: string) => {
                if (!token) return Responder(res, HttpStatusCode.InternalServerError, "Impossible d'ouvrir la session, réessayez.")
                const { password, pin_hash, isvalidated, ...user } = c
                return Responder(res, HttpStatusCode.Ok, {
                    token,
                    expires_in: DUREE_SESSION_BANQUE_S,
                    // creerCompte() remplit postnom avec « --- » : on ne l'affiche pas.
                    user: { ...user, postnom: user.postnom === '---' ? '' : user.postnom, id_bank: banque.id },
                    banque: { id: banque.id, bank: banque.bank, statut: banque.statut, reference: suiviDemandeBanque(banque).reference },
                })
            })
        } catch (error) {
            log(error)
            return Responder(res, HttpStatusCode.InternalServerError, "Connexion impossible pour le moment.")
        }
    },
    /**
     * Banques ACTIVES, champs minimaux - utilisé par les formulaires de
     * demande de crédit (POS + espace agriculteur e-commerce) pour choisir
     * "Toutes les banques" ou une sélection précise (voir
     * helper.creditrequest.ts normaliserBanquesCibles()). Accessible à tout
     * utilisateur authentifié, aucune donnée sensible.
     */
    listActives: async (req: Request, res: Response) => {
        try {
            const rows = await Banks.findAll({ where: { statut: 'active' }, attributes: ['id', 'bank'], order: [['bank', 'ASC']] })
            return Responder(res, HttpStatusCode.Ok, { count: rows.length, rows: rows.map(r => r.toJSON()) })
        } catch (error) {
            return Responder(res, HttpStatusCode.InternalServerError, error)
        }
    },

    list: async (req: Request, res: Response, next: NextFunction) => {
        const { statut } = req.query as any
        try {
            Banks.belongsTo(Users, { foreignKey: "id_responsable" })
            Banks.findAndCountAll({
                order: [
                    ['id', 'DESC']
                ],
                where: statut ? { statut } : {},
                include: [
                    {
                        model: Users,
                        required: false,
                        attributes: ["id", "nom", "postnom", "prenom", "phone", "email"]
                    }
                ]
            })
                .then(({ rows, count }) => {
                    return Responder(res, HttpStatusCode.Ok, { count, rows, })
                })
                .catch(err => Responder(res, HttpStatusCode.Conflict, err))
        } catch (error) {
            return Responder(res, HttpStatusCode.InternalServerError, error)
        }
    },
    add: async (req: Request, res: Response, next: NextFunction) => {
        const { phone } = req.body
        const { currentuser } = req as any;
        const { __id } = currentuser

        try {
            Banks.create({
                ...req.body,
                phone: fillphone({ phone }),
                statut: 'active',
                createdby: __id
            })
                .then(bnk => {
                    if (bnk instanceof Banks) return Responder(res, HttpStatusCode.Ok, bnk)
                    else return Responder(res, HttpStatusCode.Conflict, bnk)
                })
                .catch(err => Responder(res, HttpStatusCode.InternalServerError, err))
        } catch (error) {
            return Responder(res, HttpStatusCode.InternalServerError, error)
        }
    },
    update: async (req: Request, res: Response, next: NextFunction) => {
        const { phone } = req.body
        const { idbank } = req.params
        try {
            Banks.update({
                ...req.body,
                ...(phone ? { phone: fillphone({ phone }) } : {}),
            }, {
                where: {
                    id: parseInt(idbank)
                }
            })
                .then(bnk => {
                    return Responder(res, HttpStatusCode.Ok, bnk)
                })
                .catch(err => Responder(res, HttpStatusCode.InternalServerError, err))
        } catch (error) {
            return Responder(res, HttpStatusCode.InternalServerError, error)
        }
    },
    delete: async (req: Request, res: Response, next: NextFunction) => {
        const { idbank } = req.params
        try {
            Banks.destroy({
                where: {
                    id: parseInt(idbank)
                }
            })
                .then(dest => Responder(res, HttpStatusCode.Ok, `Item with status ${idbank} was successfuly deleted !`))
                .catch(err => Responder(res, HttpStatusCode.BadRequest, err))
        } catch (error) {
            return Responder(res, HttpStatusCode.InternalServerError, error)
        }
    },

    /**
     * Demande PUBLIQUE de partenariat bancaire (whitelisted dans
     * middleware.cookies.ts) - crée une ligne 'en_attente', sans compte de
     * connexion (id_responsable reste vide tant que creerCompte() n'a pas
     * été appelé par le super_admin).
     */
    demande: async (req: Request, res: Response) => {
        const { bank, email, phone, description } = req.body as any
        const { currentuser } = req as any
        try {
            const existantes = (await Banks.findAll({ attributes: ['id', 'bank', 'email', 'phone', 'statut'] })).map((b) => b.toJSON() as any)
            const decision = validerDemandeBanque({ bank, email, phone, description, existantes })
            if (!decision.valide || !decision.donnees) return Responder(res, decision.motif_rejet?.includes('déjà') ? HttpStatusCode.Conflict : HttpStatusCode.NotAcceptable, decision.motif_rejet)
            const d = decision.donnees
            const banque = await Banks.create({
                bank: d.bank, email: d.email, phone: fillphone({ phone: d.phone }), description: d.description || '',
                id_responsable: null as any,
                statut: 'en_attente',
                demande_par: currentuser?.__id,
            })
            return Responder(res, HttpStatusCode.Created, suiviDemandeBanque(banque.toJSON()))
        } catch (error) {
            log(error)
            return Responder(res, HttpStatusCode.InternalServerError, error)
        }
    },

    /**
     * Suivi PUBLIC d'une demande de partenariat (whitelisted) : e-mail ET
     * téléphone doivent correspondre - jamais de recherche par un seul champ.
     */
    suiviDemande: async (req: Request, res: Response) => {
        const { email, phone } = req.query as any
        if (!email || !phone) return Responder(res, HttpStatusCode.NotAcceptable, "L'e-mail et le téléphone utilisés pour la demande sont requis.")
        try {
            const banque = await Banks.findOne({
                where: { email: String(email).trim().toLowerCase(), phone: fillphone({ phone: String(phone) }) },
                order: [['id', 'DESC']],
            })
            if (!(banque instanceof Banks)) return Responder(res, HttpStatusCode.NotFound, "Aucune demande ne correspond à cet e-mail et ce téléphone.")
            return Responder(res, HttpStatusCode.Ok, suiviDemandeBanque(banque.toJSON()))
        } catch (error) {
            return Responder(res, HttpStatusCode.InternalServerError, error)
        }
    },

    rejeter: async (req: Request, res: Response) => {
        const { idbank } = req.params as any
        const { motif_rejet } = req.body as any
        if (!motif_rejet) return Responder(res, HttpStatusCode.NotAcceptable, "Le motif de rejet est requis.")
        try {
            const banque = await Banks.findOne({ where: { id: parseInt(idbank) } })
            if (!(banque instanceof Banks)) return Responder(res, HttpStatusCode.NotFound, "Banque introuvable.")
            const decision = peutTraiterDemande({ statut: (banque.toJSON() as any).statut })
            if (!decision.autorise) return Responder(res, HttpStatusCode.NotAcceptable, decision.motif_rejet)
            await banque.update({ statut: 'rejetee', motif_rejet })
            return Responder(res, HttpStatusCode.Ok, banque)
        } catch (error) {
            return Responder(res, HttpStatusCode.InternalServerError, error)
        }
    },

    /**
     * Création du compte de connexion (super_admin) : génère un code PIN
     * (6 chiffres, utilisé comme mot de passe initial), crée/rattache le
     * Users responsable, envoie le SMS identifiant+PIN, et fait passer la
     * banque à 'active'. Fonctionne aussi bien pour valider une demande
     * 'en_attente' que pour créer directement une nouvelle banque.
     */
    creerCompte: async (req: Request, res: Response) => {
        const { idbank } = req.params as any
        const { nom, postnom } = req.body as any
        try {
            const banque = await Banks.findOne({ where: { id: parseInt(idbank) } })
            if (!(banque instanceof Banks)) return Responder(res, HttpStatusCode.NotFound, "Banque introuvable.")
            const { statut, phone, email, bank, id_responsable } = banque.toJSON() as any
            if (id_responsable) return Responder(res, HttpStatusCode.Conflict, "Cette banque a déjà un compte de connexion.")
            if (statut === 'rejetee') return Responder(res, HttpStatusCode.NotAcceptable, "Cette demande a été rejetée, impossible de créer un compte.")

            const pin = randomLongNumber({ length: 6 })
            const pwd = await hashPWD({ plaintext: pin })

            const user = await Users.create({
                uuid: uuidv4(),
                nom: nom || bank,
                postnom: postnom || '---',
                phone: fillphone({ phone }),
                email,
                password: pwd,
                isvalidated: 1,
            })
            await Services.addRoleToUser({
                inputs: { idroles: [ROLE_BANQUE_PARTENAIRE], iduser: (user as any).id },
                transaction: undefined as any,
                cb: () => { },
            })
            await banque.update({ id_responsable: (user as any).id, statut: 'active', motif_rejet: null })

            Services.onSendSMS({
                is_flash: false,
                to: phone,
                content: construireMessageCompteCree({ identifiant: fillphone({ phone }), pin, nom: bank }),
            }).then(() => { }).catch((err: any) => { log(err) })

            return Responder(res, HttpStatusCode.Ok, { message: `Compte créé, PIN envoyé par SMS au ${phone}.`, banque })
        } catch (error) {
            log(error)
            return Responder(res, HttpStatusCode.InternalServerError, error)
        }
    },

    activerDesactiver: async (req: Request, res: Response) => {
        const { idbank } = req.params as any
        try {
            const banque = await Banks.findOne({ where: { id: parseInt(idbank) } })
            if (!(banque instanceof Banks)) return Responder(res, HttpStatusCode.NotFound, "Banque introuvable.")
            const { statut } = banque.toJSON() as any
            if (statut !== 'active' && statut !== 'inactive') {
                return Responder(res, HttpStatusCode.NotAcceptable, "Seule une banque active ou inactive peut changer de statut ici.")
            }
            await banque.update({ statut: statut === 'active' ? 'inactive' : 'active' })
            return Responder(res, HttpStatusCode.Ok, banque)
        } catch (error) {
            return Responder(res, HttpStatusCode.InternalServerError, error)
        }
    },

    /** Profil de la banque de l'appelant (espace banque e-commerce), avec l'état d'accès. */
    moncompte: async (req: Request, res: Response) => {
        const { currentuser } = req as any
        try {
            const banque = await trouverBanqueUtilisateur(currentuser?.__id)
            if (!(banque instanceof Banks)) return Responder(res, HttpStatusCode.NotFound, "Aucune banque associée à votre compte.")
            const b = banque.toJSON() as any
            const acces = accesEspaceBanque(b)
            return Responder(res, HttpStatusCode.Ok, { ...b, acces_actif: acces.autorise, message_acces: acces.motif_rejet || null, reference: `BNK-${String(b.id).padStart(5, '0')}` })
        } catch (error) {
            return Responder(res, HttpStatusCode.InternalServerError, error)
        }
    },

    /**
     * Résolution d'un QR/code de carte (coopérative ou agriculteur) pour
     * une banque authentifiée - fiche d'aide à la décision de crédit.
     * Détection automatique du type : num_enregistrement (coopérative) en
     * premier, puis Hasmembers.carte (agriculteur). Le code peut venir d'un
     * scan QR ou d'une saisie manuelle côté client - identique ici.
     *
     * Coopérative : délègue à __controllerCooperatives.dashboard (profil +
     * formalisation/digitalisation/genre + approvisionnements/ventes +
     * adhésions/commissions + historique crédits), déjà réservé en interne
     * aux responsables de LEUR coopérative via le middleware de route - ici
     * la banque y accède pour N'IMPORTE QUELLE coopérative, gardée par la
     * vérification Banks ci-dessous (pas de middleware coop-isolation).
     *
     * Agriculteur : profil + historique crédits + synthèse livraisons/
     * dépenses/cash-flow PAR coopérative dont il est membre (jamais une
     * coopérative dont il n'est PAS membre).
     */
    scanQr: async (req: Request, res: Response) => {
        const { currentuser } = req as any
        const code = (req.params.code || req.query.code) as string
        if (!code) return Responder(res, HttpStatusCode.NotAcceptable, "Le code de la carte est requis.")
        try {
            const bank = await trouverBanqueUtilisateur(currentuser?.__id)
            const acces = accesEspaceBanque(bank ? (bank.toJSON() as any) : null)
            if (!acces.autorise) return Responder(res, HttpStatusCode.Forbidden, acces.motif_rejet)

            const decode = decoderCodeCarte(code)
            const coop = decode.type === 'cooperative_id'
                ? await Cooperatives.findOne({ where: { id: decode.id_cooperative } })
                : decode.type === 'brut' ? await Cooperatives.findOne({ where: { num_enregistrement: decode.code } }) : null
            if (coop instanceof Cooperatives) {
                (req.params as any).idcooperative = String((coop.toJSON() as any).id)
                return __controllerCooperatives.dashboard(req, res)
            }
            if (decode.type === 'cooperative_id') return Responder(res, HttpStatusCode.NotFound, "Coopérative introuvable pour ce QR code.")

            const adhesion = decode.type === 'membre_id'
                ? await Hasmembers.findOne({ where: { TblEcomUserId: decode.id_membre, ...(decode.id_cooperative ? { TblEcomCooperativeId: decode.id_cooperative } : {}) } })
                : await Hasmembers.findOne({ where: { carte: decode.code } })
            if (!adhesion) return Responder(res, HttpStatusCode.NotFound, "Aucune carte coopérative ou agriculteur ne correspond à ce code.")
            const { TblEcomUserId: id_membre } = adhesion.toJSON() as any

            const membreRow = await Users.findOne({ where: { id: id_membre } })
            if (!(membreRow instanceof Users)) return Responder(res, HttpStatusCode.NotFound, "Agriculteur introuvable.")
            const membre = membreRow.toJSON() as any

            const [memberships, creditsRows, livraisonsGlobal, depensesGlobal, retributionsGlobal, configRow] = await Promise.all([
                Hasmembers.findAll({ where: { TblEcomUserId: id_membre } }),
                Credits.findAll({ where: { id_user: id_membre }, order: [['id', 'DESC']] }),
                Historiquesmembersstocks.findAll({ where: { TblEcomUserId: id_membre } }),
                DepensesProduction.findAll({ where: { TblEcomUserId: id_membre } }),
                Retributions.findAll({ where: { id_membre, statut: 'reussi' } }),
                Configs.findOne({ order: [['id', 'DESC']] }),
            ])
            const taux_change = (configRow?.toJSON() as any)?.taux_change
            const idsCooperatives = memberships.map(m => (m.toJSON() as any).TblEcomCooperativeId).filter(Boolean)
            const cooperativesRows = idsCooperatives.length ? await Cooperatives.findAll({ where: { id: idsCooperatives }, attributes: ['id', 'cooperative', 'sigle'] }) : []
            const cooperativesParId = new Map(cooperativesRows.map(c => [(c.toJSON() as any).id, c.toJSON() as any]))

            // Jamais les coopératives dont il N'EST PAS membre : une
            // synthèse par coopérative de `memberships` uniquement.
            const parCooperative = await Promise.all(memberships.map(async (m) => {
                const adh = m.toJSON() as any
                const id_cooperative = adh.TblEcomCooperativeId
                const [livraisonsRows, depensesRows] = await Promise.all([
                    Historiquesmembersstocks.findAll({ where: { TblEcomUserId: id_membre, TblEcomCooperativeId: id_cooperative } }),
                    DepensesProduction.findAll({ where: { TblEcomUserId: id_membre, TblEcomCooperativeId: id_cooperative } }),
                ])
                const creditsCoop = creditsRows.map(c => c.toJSON() as any).filter((c: any) => c.id_cooperative === id_cooperative)
                const saisons = agregerSaisonsMembre(livraisonsRows.map(l => l.toJSON() as any))
                const cashflow = calculerCashFlowSaison({
                    revenus: livraisonsRows.map(l => l.toJSON() as any),
                    depenses: depensesRows.map(d => d.toJSON() as any),
                    credits: creditsCoop.map((c: any) => ({ ...c, montant: montantCreditCdf(c, taux_change) })),
                })
                return {
                    cooperative: cooperativesParId.get(id_cooperative) || { id: id_cooperative },
                    statut_membre: adh.statut,
                    est_principale: adh.est_principale,
                    date_adhesion: adh.date_adhesion,
                    cotisation_a_jour: adh.is_payed === 1,
                    saisons,
                    cashflow,
                }
            }))

            // Cash Flow BANCABLE agriculteur (voir helper.cashflowbancable.ts) -
            // DISTINCT du Cash Flow "Agricole & Coopératif" simple affiché par
            // coopérative dans `parCooperative` ci-dessus (helper.cashflowsaison.ts).
            // Agrégé sur L'ENSEMBLE des coopératives dont il est membre :
            // encaissements = UNIQUEMENT le revenu net des livraisons/ventes
            // (jamais + rétributions, qui ne feraient que régler cette même
            // créance - double comptage) ; décaissements = dépenses de
            // production détaillées PAR POSTE + échéances des crédits actifs.
            const creditsJson = creditsRows.map(c => c.toJSON() as any)
            const creditsActifs = creditsJson.filter((c: any) => c.status === 1 && c.statut_remboursement === 'en_cours')
            const dette = detteCreditsEnCdf(creditsActifs, taux_change)
            const activite = {
                revenus_approvisionnement: livraisonsGlobal.map(l => { const d = l.toJSON() as any; return { date: d.date_production, montant: (Number(d.montant_cdf) || 0) - (Number(d.montant_commission_kivugreen) || 0) - (Number(d.montant_commission_cooperative) || 0) } }),
                depenses_production: depensesGlobal.map(dp => { const d = dp.toJSON() as any; return { campagne: d.campagne, annee: d.annee, poste: d.poste, montant: Number(d.montant) || 0 } }),
                taux_change,
            }
            const cashflow_bancable = { dette, defaut: creditsEnDefaut(creditsJson, taux_change), ...calculerCashFlowBancableMembre({ ...activite, echeances_credits: echeancesCreditsEnCdf(creditsActifs, taux_change) }) }
            // Capacité pour un nouveau crédit : on retire aussi les mensualités à venir des
            // crédits en cours (4 mois par saison), même si aucune n'est encore échue.
            const net_moyen_disponible = Math.min(
                cashflow_bancable.cash_flow_net_moyen_par_saison_cdf,
                calculerCashFlowBancableMembre({ ...activite, echeances_credits: [] }).cash_flow_net_moyen_par_saison_cdf - dette.prochaine_echeance_cdf * 4,
            )
            // DSCR bancable calculé sur la demande de crédit EN ATTENTE la plus
            // récente (celle que la banque est probablement en train
            // d'examiner) - absent s'il n'y a aucune demande en attente.
            const creditEnAttente = creditsJson.find((c: any) => c.status === 0) || null
            const dscr_bancable = creditEnAttente ? calculerDSCRBancable({
                cash_flow_net_moyen_par_saison: net_moyen_disponible,
                montant_credit_demande: montantCreditCdf(creditEnAttente, taux_change),
                periode_remboursement_mois: creditEnAttente.periode_remboursement,
            }) : null
            // Rétributions reçues (toutes coopératives) - informatif
            // uniquement (règlement déjà perçu de créances passées), jamais
            // additionné au cash flow bancable ci-dessus (voir note de
            // fiabilité en tête de helper.cashflowbancable.ts).
            const total_retributions_recues_cdf = retributionsGlobal.reduce((s, r) => s + (Number((r.toJSON() as any).montant) || 0), 0)

            return Responder(res, HttpStatusCode.Ok, {
                type: 'agriculteur',
                format_code: decode.type,
                cashflow_bancable,
                dscr_bancable,
                total_retributions_recues_cdf,
                credit_en_attente: creditEnAttente ? { id: creditEnAttente.id, montant: creditEnAttente.montant, currency: creditEnAttente.currency, periode_remboursement: creditEnAttente.periode_remboursement } : null,
                profil: {
                    id: membre.id, nom: membre.nom, postnom: membre.postnom, prenom: membre.prenom,
                    phone: membre.phone, email: membre.email, sexe: membre.sexe,
                },
                credits_anterieurs: mapCreditsAnterieurs(creditsRows.map(c => c.toJSON() as any)),
                credits_bruts: creditsRows.map(c => c.toJSON() as any).map((c: any) => ({
                    id: c.id, montant: c.montant, currency: c.currency, status: c.status, motif: c.motif,
                    date_validation: c.date_validation, statut_remboursement: c.statut_remboursement,
                })),
                cooperatives: parCooperative,
            })
        } catch (error) {
            log(error)
            return Responder(res, HttpStatusCode.InternalServerError, error)
        }
    },
}
