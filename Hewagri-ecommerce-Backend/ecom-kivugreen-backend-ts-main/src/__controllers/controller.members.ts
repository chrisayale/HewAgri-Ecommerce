import { Users } from "../__models/model.users";
import { HttpStatusCode } from "../__enums/enum.httpsstatuscode";
import { Responder } from "../__helpers/helper.responseserver";
import { Hasmembers } from "../__models/model.hasmembers";
import { NextFunction, Request, Response } from "express";
import { log } from "console";
import { Cooperatives } from "../__models/model.cooperatives";
import { Extras } from "../__models/model.extras";
import { Op } from "sequelize";
import { fillphone } from "../__helpers/helper.fillphone";
import { determinerRattachementMembre } from "../__helpers/helper.multiappartenance";
import { Services } from "../__services/serives.all";
import { now } from "../__helpers/helper.moment";
import { determinerStatutCarte } from "../__helpers/helper.cartemembre";
import { agregerApportsParMembre, libellesCultures, libellesTypesAgriculture } from "../__helpers/helper.profilmembre";
import { Historiquesmembersstocks } from "../__models/model.histories";
import { Produits } from "../__models/model.produits";
import { Unites } from "../__models/model.unitemesures";
import { Provinces } from "../__models/model.provinces";
import { Territoires } from "../__models/model.territoires";
import { Villages } from "../__models/model.villages";

export const __controllerMembers = {

    /**
     * "Mes coopératives" (espace agriculteur E-commerce) : liste TOUTES les
     * adhésions (principale + secondaires, multi-appartenance) du membre
     * connecté - jamais pour un AUTRE membre (self-access strict, même un
     * responsable de coopérative ne voit pas la liste complète d'un de ses
     * membres ici, seulement via identite() au moment du rattachement).
     */
    mesCooperatives: async (req: Request, res: Response) => {
        const { id_membre } = req.params as any
        if (!id_membre) return Responder(res, HttpStatusCode.NotAcceptable, "Ce paramètre est requis : id_membre.")
        const { currentuser } = req as any
        const roles: number[] = currentuser?.roles || []
        if (!roles.includes(1) && currentuser?.__id !== parseInt(id_membre)) {
            return Responder(res, HttpStatusCode.Forbidden, "Réservé au membre concerné.")
        }
        try {
            Hasmembers.belongsTo(Cooperatives)
            const adhesions = await Hasmembers.findAll({
                where: { TblEcomUserId: parseInt(id_membre) },
                include: [{ model: Cooperatives, required: true, attributes: ['id', 'cooperative', 'sigle', 'logo', 'adresse'] }],
                order: [['est_principale', 'DESC']],
            })
            return Responder(res, HttpStatusCode.Ok, { count: adhesions.length, rows: adhesions })
        } catch (error) {
            log(error)
            return Responder(res, HttpStatusCode.InternalServerError, error)
        }
    },

    /**
     * Profil membre "très détaillé" (POS - MemberMiniDashboard, ou espace
     * agriculteur E-commerce) : identité + statut de SON adhésion dans LA
     * coopérative visée (principale ou secondaire), + état de sa carte PVC.
     * Jamais les données financières d'une AUTRE coopérative à laquelle ce
     * membre serait aussi rattaché (multi-appartenance) - voir
     * helper.multiappartenance.ts. Un responsable de coopérative (son
     * currentuser.id_cooperative) ne voit que SA coopérative ; le membre
     * lui-même (self-access, token e-commerce sans id_cooperative) peut
     * choisir LAQUELLE de ses coopératives consulter via ?id_cooperative=.
     */
    profilcooperatif: async (req: Request, res: Response) => {
        const { id_membre } = req.params;
        if (!id_membre) return Responder(res, HttpStatusCode.NotAcceptable, "Ce paramètre est requis : id_membre.")
        try {
            const { currentuser } = req as any;
            const roles: number[] = currentuser?.roles || [];
            const estLeMembreLuiMeme = currentuser?.__id === parseInt(id_membre);
            const idCooperative = (roles.includes(1) || estLeMembreLuiMeme)
                ? parseInt((req.query.id_cooperative as any) || currentuser?.id_cooperative)
                : currentuser?.id_cooperative;
            if (!estLeMembreLuiMeme && !roles.includes(1) && !roles.some((r: number) => [2, 3].includes(r))) {
                return Responder(res, HttpStatusCode.Forbidden, "Réservé au membre concerné ou à un responsable de sa coopérative.")
            }
            if (!idCooperative) return Responder(res, HttpStatusCode.Forbidden, "Aucune coopérative associée à votre compte.")

            Hasmembers.belongsTo(Cooperatives)
            const adhesion = await Hasmembers.findOne({
                where: { TblEcomUserId: parseInt(id_membre), TblEcomCooperativeId: idCooperative },
                include: [{ model: Cooperatives, required: true, attributes: ['id', 'cooperative', 'sigle'] }]
            })
            if (!adhesion) return Responder(res, HttpStatusCode.NotFound, "Ce membre n'appartient pas à votre coopérative.")
            const a = adhesion.toJSON() as any

            const membre = await Users.findOne({ where: { id: parseInt(id_membre) }, attributes: ['id', 'cooperative_principale_id', 'a_telephone', 'lien_proche', 'lien_proche_autre', 'nom_proche', 'telephone_proche'] })
            const membreJson = (membre?.toJSON() as any) || {}
            const cooperativePrincipaleId = membreJson.cooperative_principale_id
            let cooperative_principale = null
            if (cooperativePrincipaleId && cooperativePrincipaleId !== idCooperative) {
                const coopPrincipale = await Cooperatives.findOne({ where: { id: cooperativePrincipaleId }, attributes: ['id', 'cooperative', 'sigle'] })
                if (coopPrincipale) cooperative_principale = coopPrincipale.toJSON()
            }

            return Responder(res, HttpStatusCode.Ok, {
                est_principale: !!a.est_principale,
                cooperative_principale, // null si la coopérative ACTIVE est déjà la principale
                // Agriculteur sans téléphone personnel (voir helper.enrolementmembre.ts) :
                // "Sans téléphone (via [lien] : [nom] - [tél])" côté POS/Admin.
                a_telephone: membreJson.a_telephone !== false,
                proche: membreJson.a_telephone === false ? {
                    lien: membreJson.lien_proche === 'Autre' ? membreJson.lien_proche_autre : membreJson.lien_proche,
                    nom: membreJson.nom_proche,
                    telephone: membreJson.telephone_proche,
                } : null,
                statut_adhesion: a.statut,
                date_adhesion: a.date_adhesion,
                carte_qr: a.carte,
                carte_pvc: {
                    statut: determinerStatutCarte({ date_achat_carte: a.date_achat_carte, date_expiration_carte: a.date_expiration_carte }),
                    date_achat_carte: a.date_achat_carte,
                    date_expiration_carte: a.date_expiration_carte,
                },
                cooperative_active: a.__tbl_ecom_cooperative,
            })
        } catch (error) {
            log(error)
            return Responder(res, HttpStatusCode.InternalServerError, error)
        }
    },

    list: async (req: Request, res: Response, next: NextFunction) => {
        try {
            Hasmembers.belongsTo(Users, { foreignKey: "TblEcomUserId" })
            Hasmembers.belongsTo(Cooperatives)

            // SECURITY: this used to return every member of every
            // cooperative to any authenticated user. cooperativeIsolation.listFilter
            // (mounted on the route) sets req.cooperativeFilter to
            // {id_cooperative: <user's coop>} for non-super-admins, or null for
            // super_admin. Hasmembers' own FK is TblEcomCooperativeId, not
            // id_cooperative, hence the small mapping below.
            const where = req.cooperativeFilter
                ? { TblEcomCooperativeId: req.cooperativeFilter.id_cooperative }
                : {};

            Hasmembers.findAll({
                where,
                order: [
                    ['id', 'DESC']
                ],
                include: [
                    {
                        model: Users,
                        required: true,
                        // Profil affiché dans la liste admin : jamais de pièce d'identité,
                        // de PIN ni de numéro mobile money (seulement l'opérateur).
                        attributes: ['id', 'nom', 'postnom', 'prenom', 'phone', 'email', 'avatar', 'sexe', 'date_naiss', 'a_telephone', 'hectare_cultive', 'culturesPhares', 'typeAgriculture', 'taille_menage', 'etat_civil', 'operateur_mobile_money', 'statut_verification', 'kyc_completion', 'idprovince', 'idterritoire', 'idvillage', 'annee_adhesion', 'consent_kyc', 'createdAt']
                    },
                    {
                        model: Cooperatives,
                        required: true
                    }
                ]
            })
                .then(async list => {
                    // Activité réelle (apports) et libellés : un passage par table, pas
                    // une requête par membre. En cas d'échec, la liste reste servie.
                    let rows: any[] = list.map((l) => l.toJSON() as any)
                    try {
                        const ids = [...new Set(rows.map((r) => r.TblEcomUserId).filter(Boolean))]
                        const idsProv = [...new Set(rows.map((r) => r.__tbl_ecom_user?.idprovince).filter(Boolean))]
                        const idsTerr = [...new Set(rows.map((r) => r.__tbl_ecom_user?.idterritoire).filter(Boolean))]
                        const idsVil = [...new Set(rows.map((r) => r.__tbl_ecom_user?.idvillage).filter(Boolean))]
                        const [apports, produits, unites, provinces, territoires, villages] = await Promise.all([
                            ids.length ? Historiquesmembersstocks.findAll({ attributes: ['TblEcomUserId', 'qte', 'TblEcomProduitId', 'TblEcomUnitesmesureId', 'createdAt'], where: { TblEcomUserId: ids, ...(req.cooperativeFilter ? { TblEcomCooperativeId: req.cooperativeFilter.id_cooperative } : {}) } as any }) : [],
                            Produits.findAll({ attributes: ['id', 'produit'] }),
                            Unites.findAll({ attributes: ['id', 'unity'] }),
                            idsProv.length ? Provinces.findAll({ attributes: ['id', 'province'], where: { id: idsProv } as any }) : [],
                            idsTerr.length ? Territoires.findAll({ attributes: ['id', 'territoire'], where: { id: idsTerr } as any }) : [],
                            idsVil.length ? Villages.findAll({ attributes: ['id', 'village'], where: { id: idsVil } as any }) : [],
                        ])
                        const nom = (l: any[], champ: string) => new Map(l.map((x: any) => (x?.toJSON ? x.toJSON() : x)).map((x: any) => [Number(x.id), x[champ]]))
                        const produit = nom(produits as any[], 'produit'), unite = nom(unites as any[], 'unity')
                        const province = nom(provinces as any[], 'province'), territoire = nom(territoires as any[], 'territoire'), village = nom(villages as any[], 'village')
                        const activite = agregerApportsParMembre((apports as any[]).map((a: any) => (a?.toJSON ? a.toJSON() : a)).map((a: any) => ({
                            user: a.TblEcomUserId, qte: a.qte, unite: unite.get(Number(a.TblEcomUnitesmesureId)) || null,
                            produit: produit.get(Number(a.TblEcomProduitId)) || null, createdAt: a.createdAt,
                        })))
                        rows = rows.map((r) => {
                            const u = r.__tbl_ecom_user || {}
                            return {
                                ...r,
                                profil: {
                                    cultures: libellesCultures(u.culturesPhares),
                                    types_agriculture: libellesTypesAgriculture(u.typeAgriculture),
                                    province: province.get(Number(u.idprovince)) || null,
                                    territoire: territoire.get(Number(u.idterritoire)) || null,
                                    village: village.get(Number(u.idvillage)) || null,
                                },
                                activite: activite[Number(r.TblEcomUserId)] || { apports: 0, production_kg: 0, premier_apport: null, dernier_apport: null, produits: [], par_produit: [] },
                            }
                        })
                    } catch (e) {
                        log('Liste membres, enrichissement ignoré ==> ', e)
                    }
                    return Responder(res, HttpStatusCode.Ok, { count: rows.length, rows })
                    // const __: any[] = []
                    // for (let index = 0; index < list.length; index++) {
                    //     const { TblEcomUserId } = list[index].toJSON() as any;
                    //     const element = list[index].toJSON() as any;
                    //     const extra = await Extras.findOne({
                    //         attributes: ['id','carte', 'date_expiration', 'date_expiration_unix', 'createdAt'],
                    //         where: {
                    //             id_user: TblEcomUserId
                    //         }
                    //     })
                    //     __.push({
                    //         ...extra?.toJSON(),
                    //         ...element,
                    //     })
                    // }
                })
                .catch(err => {
                    log(err)
                    return Responder(res, HttpStatusCode.InternalServerError, err)
                })
        } catch (error) {
            return Responder(res, HttpStatusCode.InternalServerError, error)
        }
    },
    listbycooperative: async (req: Request, res: Response) => {
        const { idcooperative } = req.params;
        if (!idcooperative) return Responder(res, HttpStatusCode.NotAcceptable, "this request must have at least idcooperative ")
        try {
            Hasmembers.belongsTo(Users, { foreignKey: "TblEcomUserId" })
            Hasmembers.belongsTo(Cooperatives)
            Hasmembers.findAll({
                order: [
                    ['id', 'DESC']
                ],
                where: {
                    TblEcomCooperativeId: parseInt(idcooperative)
                },
                include: [
                    {
                        model: Users,
                        required: true,
                        // Liste POS : profil résumé (sexe, hectares, KYC,
                        // coopérative principale) + photo KYC (Extras).
                        attributes: ['id', 'nom', 'postnom', 'prenom', 'phone', 'email', 'sexe', 'date_naiss', 'a_telephone', 'telephone_proche', 'hectare_cultive', 'statut_verification', 'kyc_completion', 'cooperative_principale_id', 'createdAt'],
                        include: [{ model: Extras, as: 'extra', attributes: ['photo_kyc'], required: false }],
                    },
                    {
                        model: Cooperatives,
                        required: true,
                    }
                ]
            })
                .then(async list => {
                    // const __: any[] = []
                    // for (let index = 0; index < list.length; index++) {
                    //     const { TblEcomUserId } = list[index].toJSON() as any;
                    //     const element = list[index].toJSON() as any;
                    //     const extra = await Extras.findOne({
                    //         attributes: ['id','carte', 'date_expiration', 'date_expiration_unix', 'createdAt'],
                    //         where: {
                    //             id_user: TblEcomUserId
                    //         }
                    //     })
                    //     __.push({
                    //         ...extra?.toJSON(),
                    //         ...element,
                    //     })
                    // }
                    return Responder(res, HttpStatusCode.Ok, { count: list.length, rows: list })
                })
                .catch(err => {
                    log(err)
                    return Responder(res, HttpStatusCode.InternalServerError, err)
                })
        } catch (error) {
            return Responder(res, HttpStatusCode.InternalServerError, error)
        }
    },
    listbyothercooperative: async (req: Request, res: Response) => {
        const { idcooperative } = req.params;
        if (!idcooperative) return Responder(res, HttpStatusCode.NotAcceptable, "this request must have at least idcooperative ")
        try {
            Hasmembers.belongsTo(Users, { foreignKey: "TblEcomUserId" })
            Hasmembers.belongsTo(Cooperatives)
            Hasmembers.findAll({
                where: {
                    TblEcomCooperativeId: {
                        [Op.ne]: idcooperative
                    }
                },
                order: [
                    ['id', 'DESC']
                ],
                include: [
                    {
                        model: Users,
                        required: true,
                        attributes: ['id', 'nom', 'postnom', 'prenom', 'prenom', 'phone', 'email']
                    },
                    {
                        model: Cooperatives,
                        required: true,
                    }
                ]
            })
                .then(async list => {
                    // const __: any[] = []
                    // for (let index = 0; index < list.length; index++) {
                    //     const { TblEcomUserId } = list[index].toJSON() as any;
                    //     const element = list[index].toJSON() as any;
                    //     const extra = await Extras.findOne({
                    //         attributes: ['id','carte', 'date_expiration', 'date_expiration_unix', 'createdAt'],
                    //         where: {
                    //             id_user: TblEcomUserId
                    //         }
                    //     })
                    //     __.push({
                    //         ...extra?.toJSON(),
                    //         ...element,
                    //     })
                    // }
                    return Responder(res, HttpStatusCode.Ok, { count: list.length, rows: list })
                })
                .catch(err => {
                    log(err)
                    return Responder(res, HttpStatusCode.InternalServerError, err)
                })
        } catch (error) {
            return Responder(res, HttpStatusCode.InternalServerError, error)
        }
    },

    /**
     * Enrôlement POS - étape "Cet agriculteur est-il déjà enregistré dans
     * une autre coopérative ?" (Oui) : identifie un agriculteur par sa
     * carte de membre (scan QR) ou, à défaut (panne camera), son numéro de
     * téléphone (saisie manuelle), et retourne UNIQUEMENT son identité de
     * base - JAMAIS ses données financières/stock/production, qui restent
     * strictement scoping sa/ses coopérative(s) (voir
     * cooperativeIsolation.resource/member). `deja_membre_ici` permet au
     * POS de bloquer le bouton "Ajouter comme notre nouveau membre" avant
     * même d'appeler attacher().
     */
    identite: async (req: Request, res: Response) => {
        const { carte, phone } = req.query as { carte?: string, phone?: string };
        if (!carte && !phone) return Responder(res, HttpStatusCode.NotAcceptable, "Fournir carte (scan QR) ou phone (saisie manuelle).")
        try {
            const { currentuser } = req as any;
            const userCoopId = currentuser?.id_cooperative;
            const isSuperAdmin = (currentuser?.roles || []).includes(1);
            if (!userCoopId && !isSuperAdmin) {
                return Responder(res, HttpStatusCode.Forbidden, "Aucune coopérative associée à votre compte.")
            }

            let idUser: number | undefined;
            if (carte) {
                const adhesion = await Hasmembers.findOne({ where: { carte: String(carte) }, attributes: ['TblEcomUserId'] })
                if (!adhesion) return Responder(res, HttpStatusCode.NotFound, "Carte de membre inconnue.")
                idUser = (adhesion.toJSON() as any).TblEcomUserId
            } else {
                const user = await Users.findOne({ where: { phone: fillphone({ phone: phone as string }) }, attributes: ['id'] })
                if (!user) return Responder(res, HttpStatusCode.NotFound, "Aucun agriculteur trouvé avec ce numéro.")
                idUser = (user.toJSON() as any).id
            }

            const identite = await Users.findOne({
                where: { id: idUser },
                attributes: ['id', 'nom', 'postnom', 'prenom', 'phone', 'email', 'sexe', 'avatar', 'date_naiss', 'cooperative_principale_id', 'createdAt']
            })
            if (!identite) return Responder(res, HttpStatusCode.NotFound, "Agriculteur introuvable.")

            const dejaMembreIci = await Hasmembers.findOne({
                where: { TblEcomUserId: idUser, TblEcomCooperativeId: isSuperAdmin ? (req.query.id_cooperative || userCoopId) : userCoopId },
                attributes: ['id']
            })

            return Responder(res, HttpStatusCode.Ok, {
                ...(identite.toJSON() as any),
                deja_membre_ici: !!dejaMembreIci,
            })
        } catch (error) {
            log(error)
            return Responder(res, HttpStatusCode.InternalServerError, error)
        }
    },

    /**
     * Enrôlement POS - bouton "Ajouter comme notre nouveau membre" :
     * rattache un agriculteur déjà identifié (identite()) à la coopérative
     * courante, SANS jamais créer de doublon de profil ni toucher à sa
     * coopérative principale existante (voir helper.multiappartenance.ts).
     * Bloque avec 409 s'il est déjà membre de CETTE coopérative.
     */
    attacher: async (req: Request, res: Response) => {
        const { id_user } = req.body;
        if (!id_user) return Responder(res, HttpStatusCode.NotAcceptable, "Ce champ est requis : id_user.")
        try {
            const { currentuser } = req as any;
            const userRoles: number[] = currentuser?.roles || [];
            const isSuperAdmin = userRoles.includes(1);
            const idCooperative = isSuperAdmin ? parseInt(req.body.id_cooperative) : currentuser?.id_cooperative;
            if (!idCooperative) {
                return Responder(res, HttpStatusCode.Forbidden, "Aucune coopérative associée à votre compte.")
            }

            const user = await Users.findOne({ where: { id: parseInt(id_user) } })
            if (!user) return Responder(res, HttpStatusCode.NotFound, "Agriculteur introuvable.")
            const { phone, nom, cooperative_principale_id } = user.toJSON() as any

            const dejaMembreDeCetteCooperative = !!(await Hasmembers.findOne({
                where: { TblEcomUserId: parseInt(id_user), TblEcomCooperativeId: idCooperative }
            }))

            const decision = determinerRattachementMembre({
                dejaMembreDeCetteCooperative,
                aUneCooperativePrincipale: !!cooperative_principale_id,
            })
            if (!decision.autorise) {
                return Responder(res, HttpStatusCode.Conflict, decision.motif_rejet)
            }

            const { code, data } = await Services.onGenerateCardMember({ id_cooperative: idCooperative, id_user: parseInt(id_user) })
            if (code !== 200) return Responder(res, HttpStatusCode.InternalServerError, "Erreur lors de la génération de la carte de membre.")
            const { card, expiresInString, expiresInUnix } = data

            Services.addMemberToCoopec({
                inputs: {
                    idcooperative: idCooperative,
                    idmember: parseInt(id_user),
                    card,
                    expiresIn: expiresInString,
                    expiresInUnix: expiresInUnix.toString(),
                    est_principale: decision.est_principale,
                    date_adhesion: new Date(),
                },
                transaction: null,
                cb: async (err: any, done: any) => {
                    if (!done || done.code !== 200) {
                        log(err, done)
                        return Responder(res, HttpStatusCode.InternalServerError, "Erreur lors du rattachement du membre.")
                    }

                    if (decision.est_principale && !cooperative_principale_id) {
                        await Users.update({ cooperative_principale_id: idCooperative }, { where: { id: parseInt(id_user) } })
                    }

                    Services.onSendSMS({
                        to: fillphone({ phone }),
                        is_flash: false,
                        content: `Bonjour ${nom}, vous avez été rattaché(e) comme nouveau membre à une coopérative en date du ${now({ options: {} })}. Votre carte de membre sera expirée le ${expiresInString.toString()}`
                    }).then(() => { }).catch(() => { })

                    return Responder(res, HttpStatusCode.Ok, done.data)
                }
            })
        } catch (error) {
            log(error)
            return Responder(res, HttpStatusCode.InternalServerError, error)
        }
    },
}