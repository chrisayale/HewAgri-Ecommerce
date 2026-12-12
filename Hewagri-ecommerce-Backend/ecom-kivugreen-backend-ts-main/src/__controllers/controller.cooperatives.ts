import { Cooperatives } from "../__models/model.cooperatives"
import { HttpStatusCode } from "../__enums/enum.httpsstatuscode"
import { Responder } from "../__helpers/helper.responseserver"
import { NextFunction, Request, Response } from "express"
import { Services } from "../__services/serives.all"
import { log } from "console"
import { Users } from "../__models/model.users"
import { Hasmembers } from "../__models/model.hasmembers"
import { randomLongNumber } from "../__helpers/helper.random"
import { fillphone } from "../__helpers/helper.fillphone"
import { now } from "../__helpers/helper.moment"
import { Provinces } from "../__models/model.provinces"
import { Territoires } from "../__models/model.territoires"
import { ServiceImage } from "../__services/services.images"
import { checkFileType } from "../__helpers/helper.all"
import { hashPWD, comparePWD, isValidPin4 } from "../__helpers/helper.passwords"
import { Middleware } from "../__middlewares/middleware.cookies"

const { POS_WEB_BASE_URL } = process.env

export const __controllerCooperatives = {

    // `?statut=en_attente` permet à l'admin de lister uniquement les
    // demandes à valider (voir __routesCooperatives "/list/demandes").
    list: async (req: Request, res: Response, next: NextFunction) => {
        const { statut } = req.query as any
        try {
            Users.belongsToMany(Cooperatives, { through: Hasmembers });
            Cooperatives.belongsToMany(Users, { through: Hasmembers });
            Cooperatives.findAndCountAll({
                order: [
                    ['id', 'DESC']
                ],
                where: statut ? { statut } : {},
                include: [
                    {
                        model: Users,
                        required: false,
                        attributes: ['id', 'nom', 'postnom', 'prenom', 'phone', 'email']
                        // isAliased: false,
                        // as: "resposable"
                    }
                ]
            })
                .then(({ rows, count }) => {
                    return Responder(res, HttpStatusCode.Ok, { count, rows })
                })
                .catch(err => {
                    return Responder(res, HttpStatusCode.Conflict, err)
                })
        } catch (error) {
            return Responder(res, HttpStatusCode.InternalServerError, error)
        }
    },
    getonebyid: async (req: Request, res: Response, next: NextFunction) => {
        const { idcooperative } = req.params
        try {

            Users.belongsToMany(Cooperatives, { through: Hasmembers });
            Cooperatives.belongsToMany(Users, { through: Hasmembers });
            Cooperatives.belongsTo(Provinces, { foreignKey: "id_province" });
            Cooperatives.belongsTo(Territoires, { foreignKey: "id_territoire" });

            Cooperatives.findOne({
                where: {
                    id: idcooperative
                },
                include: [
                    {
                        model: Provinces,
                        required: false,
                        // attributes: ['id', 'nom', 'postnom', 'prenom', 'phone', 'email']
                    },
                    {
                        model: Territoires,
                        required: false,
                        // attributes: ['id', 'nom', 'postnom', 'prenom', 'phone', 'email']
                    },
                    {
                        model: Users,
                        required: false,
                        attributes: ['id', 'nom', 'postnom', 'prenom', 'phone', 'email']
                    }
                ]
            })
                .then((row) => {
                    if (row instanceof Cooperatives) {
                        const coop = row.toJSON() as any
                        // Progression de digitalisation : membres réellement
                        // enregistrés (Hasmembers, via l'include Users
                        // ci-dessus) vs effectif déclaré par la coopérative.
                        // null si l'effectif n'a pas été déclaré (jamais 0/0).
                        const membres_digitalises = Array.isArray(coop.__tbl_ecom_users) ? coop.__tbl_ecom_users.length : 0
                        const taux_digitalisation_membres = coop.nombre_membres_declares
                            ? Math.round((membres_digitalises / coop.nombre_membres_declares) * 100)
                            : null
                        return Responder(res, HttpStatusCode.Ok, { ...coop, membres_digitalises, taux_digitalisation_membres })
                    } else {
                        return Responder(res, HttpStatusCode.NotFound, row)
                    }
                })
                .catch(err => {
                    return Responder(res, HttpStatusCode.Conflict, err)
                })
        } catch (error) {
            return Responder(res, HttpStatusCode.InternalServerError, error)
        }
    },
    add: async (req: Request, res: Response, next: NextFunction) => {

        const { isformel, pin, nombre_membres_declares } = req.body;
        const { currentuser } = req as any;
        if (!req.files) return Responder(res, HttpStatusCode.NotAcceptable, `This request must have at least req.files !`);
        const files = req.files as { [fieldname: string]: any[] };
        const logo = files?.logo?.[0];
        const file = files?.file?.[0];

        if (pin !== undefined && !isValidPin4(pin)) return Responder(res, HttpStatusCode.NotAcceptable, "Le code PIN doit comporter exactement 4 chiffres !")

        let payload = { ...req.body }
        delete payload.pin
        // Création directe par le super_admin (voir superAdminOnly sur cette
        // route) : la coopérative est active immédiatement, contrairement à
        // demande() qui crée toujours une ligne 'en_attente'.
        payload['statut'] = 'active'
        payload['demande_par'] = currentuser?.__id
        if (nombre_membres_declares !== undefined) payload['nombre_membres_declares'] = parseInt(nombre_membres_declares)
        try {
            if (parseInt(isformel) === 1) {
                if (!req.files) return Responder(res, HttpStatusCode.NotAcceptable, "Please upload a attached file for this cooperative !")
                if (!file) return Responder(res, HttpStatusCode.NotAcceptable, "Please provide the file cause this is formel cooperative");
                const { mimetype } = file
                const type: false | any = checkFileType({ as: 'doc', mimetype })
                if (!type) return Responder(res, HttpStatusCode.NotAcceptable, "Please provide the cooperative's logo as image file");
                const { code, message, data } = await Services.uploadfile({
                    inputs: {
                        file: req,
                        saveas: 'as_docs',
                        type: 'file'
                    }
                })
                if (code === 200) {
                    const { filename, fullpath } = data
                    payload['file'] = fullpath
                } else {
                    return Responder(res, HttpStatusCode.NotAcceptable, "The file was not successfuly uploaded, Error on uploading the file !")
                }
            }

            payload['isformel'] = parseInt(payload['isformel'])
            payload['id_category'] = parseInt(payload['id_category'])
            payload['id_responsable'] = parseInt(payload['id_responsable'])
            payload['id_adjoint'] = parseInt(payload['id_adjoint'])
            payload['id_territoire'] = parseInt(payload['id_territoire'])
            payload['id_province'] = parseInt(payload['id_province'])

            if (!logo) return Responder(res, HttpStatusCode.NotAcceptable, "Please provide the cooperative's logo as image file");
            const { mimetype } = logo
            const type: false | any = checkFileType({ as: 'img', mimetype })
            if (!type) return Responder(res, HttpStatusCode.NotAcceptable, "Please provide the cooperative's logo as image file");
            ServiceImage.onUploadImage({
                inputs: {
                    file: req,
                    saveas: 'as_image',
                    type: 'logo'
                },
                callBack: async (err: any, done: any) => {
                    if (done) {
                        const { code, message, data } = done;
                        if (code === 200) {
                            const { fullpath, filename } = data
                            const pin_hash = pin ? await hashPWD({ plaintext: pin }) : undefined
                            Cooperatives.create({
                                ...payload,
                                num_enregistrement: randomLongNumber({ length: 12 }),
                                logo: fullpath,
                                pin_hash
                            })
                                .then(coopec => {
                                    if (coopec instanceof Cooperatives){
                                        return Responder(res, HttpStatusCode.Ok, coopec)
                                    }else return Responder(res, HttpStatusCode.Conflict, coopec)
                                })
                                .catch(err => {
                                    return Responder(res, HttpStatusCode.Conflict, err)
                                })
                        } else {
                            return Responder(res, HttpStatusCode.Conflict, err)
                        }
                    } else {
                        return Responder(res, HttpStatusCode.InternalServerError, err)
                    }
                }
            })

        } catch (error) {
            log(error)
            return Responder(res, HttpStatusCode.InternalServerError, error)
        }
    },
    addmemebers: async (req: Request, res: Response, next: NextFunction) => {
        const { ids_members, id_cooperative } = req.body;
        if (!ids_members || !id_cooperative) return Responder(res, HttpStatusCode.NotAcceptable, "This request must have at least ids_members and id_cooperative !")
        try {
            const coopec = await Cooperatives.findOne({
                where: {
                    id: id_cooperative
                }
            })

            if (coopec instanceof Cooperatives) {
                const { adresse, cooperative, num_enregistrement } = coopec.toJSON() as any;
                const treated: any[] = []
                for (let index = 0; index < Array.from(ids_members).length; index++) {
                    const id_membre: number = ids_members[index]
                    Services.onGenerateCardMember({
                        id_cooperative: id_cooperative,
                        id_user: id_membre || index
                    })
                        .then(async ({ code, message, data }) => {
                            if (code === 200) {
                                const { card, expiresInString, expiresInUnix } = data

                                Services.addMemberToCoopec({
                                    inputs: {
                                        idcooperative: parseInt(id_cooperative),
                                        idmember: id_membre || index,
                                        card,
                                        expiresIn: expiresInString,
                                        expiresInUnix: expiresInUnix.toString()
                                    },
                                    transaction: null,
                                    cb: async (err: any, done: any) => {
                                        if (done) {
                                            const { code, message, data } = done;
                                            if (code === 200) {
                                                const treated: any[] = []
                                                for (let index = 0; index < Array.from(data).length; index++) {
                                                    const { TblEcomCooperativeId: ascoopec, TblEcomUserId: asuser } = Array.from(data)[index] as any;
                                                    const member = await Users.findOne({ where: { id: parseInt(asuser) } })
                                                    if (member instanceof Users) {
                                                        const { phone, email, id, nom } = member.toJSON() as any
                                                        Services.onGenerateCardMember({
                                                            id_cooperative: ascoopec,
                                                            id_user: asuser
                                                        })
                                                            .then(async ({ code, message, data }) => {
                                                                if (code === 200) {
                                                                    const { card, expiresInString, expiresInUnix } = data
                                                                    if (1) {
                                                                        Services.onSendSMS({
                                                                            to: fillphone({ phone }),
                                                                            is_flash: false,
                                                                            content: `Bonjour ${nom}, votre enregistrement dans la coopérative ${cooperative} en date du ${now({ options: {} })} a réussi, votre carte de membre a bien été générée et sera expiré le ${expiresInString.toString()}`
                                                                        })
                                                                            .then(m => { })
                                                                            .catch(e => { })
                                                                        // treated.push(ext.toJSON())
                                                                    }
                                                                } else { }
                                                            })
                                                            .catch((err) => {
                                                                log("Error on generating card member of ==> ", ascoopec, asuser, err)
                                                            })
                                                    } else {
                                                        log("Error on generating card member of ==> user not initialized ", ascoopec, asuser, err)
                                                    }
                                                }
                                                return Responder(res, HttpStatusCode.Ok, treated)
                                            } else {
                                                log(data)
                                                return Responder(res, HttpStatusCode.InternalServerError, "Error on initializing members table !")
                                            }
                                        } else {
                                            log(done)
                                            return Responder(res, HttpStatusCode.InternalServerError, "Error on initializing members table ! ===")
                                        }
                                    }
                                })

                            } else {
                                return Responder(res, HttpStatusCode.BadRequest, `The request can not be proceded cause the card can not be initialized !`)
                            }
                        })
                        .catch(err => {
                            return Responder(res, HttpStatusCode.InternalServerError, err.toString())
                        })
                }
            } else {
                return Responder(res, HttpStatusCode.NotFound, `We can not process with this request cause ${id_cooperative}has not corres in Coopes table`)
            }

        } catch (error) {
            return Responder(res, HttpStatusCode.InternalServerError, error)
        }
    },
    delete: async (req: Request, res: Response) => {
        const { idcooperative } = req.params;
        try {
            Cooperatives.findByPk(idcooperative)
                .then(coopec => {
                    if (coopec instanceof Cooperatives) {
                        coopec.destroy({ force: true })
                            .then(D => Responder(res, HttpStatusCode.Ok, D))
                            .catch(Er => Responder(res, HttpStatusCode.InternalServerError, Er))
                    } else {
                        return Responder(res, HttpStatusCode.NotFound, coopec)
                    }
                })
                .catch(err => {
                    return Responder(res, HttpStatusCode.InternalServerError, err)
                })
        } catch (error) {
            return Responder(res, HttpStatusCode.InternalServerError, error)
        }
    },
    // BUG fixé : les paramètres étaient déclarés (res, req) alors qu'Express
    // appelle toujours (req, res, next) - `req.params.idcooperative` lisait
    // en réalité `res.params` (undefined), et `if (idcooperative)` au lieu
    // de `if (!idcooperative)` laissait passer cette valeur undefined.
    // Résultat : cet endpoint ne fonctionnait jamais (Responder appelé sur
    // le vrai objet `req`, qui n'a pas .status/.json). N'accepte pas
    // `statut` - ne change jamais via update(), uniquement via
    // valider()/rejeter() (état contrôlé par le super_admin).
    update: async (req: Request, res: Response) => {
        const { idcooperative } = req.params
        if (!idcooperative) return Responder(res, HttpStatusCode.NotAcceptable, "This request must have at least idccoperative !")
        if (Object.keys(req.body).length <= 0) return Responder(res, HttpStatusCode.NotAcceptable, "The body should not be empty !");
        const { id_territoire, id_province, coordonnees_gps, adresse, phone, email, num_enregistrement, isformel, sigle, cooperative, id_adjoint, id_responsable, description, id_category, date_creation, nombre_membres_declares, pin } = req.body as any
        if (pin !== undefined && !isValidPin4(pin)) return Responder(res, HttpStatusCode.NotAcceptable, "Le code PIN doit comporter exactement 4 chiffres !")
        try {
            const coop = await Cooperatives.findOne({ where: { id: idcooperative } })
            if (!(coop instanceof Cooperatives)) {
                return Responder(res, HttpStatusCode.NotFound, coop)
            }
            const pin_hash = pin ? await hashPWD({ plaintext: pin }) : undefined
            coop.update({
                id_territoire,
                id_province,
                coordonnees_gps,
                adresse,
                phone,
                email,
                num_enregistrement,
                isformel,
                sigle,
                cooperative,
                id_adjoint,
                id_responsable,
                description,
                id_category,
                date_creation,
                nombre_membres_declares: nombre_membres_declares !== undefined ? parseInt(nombre_membres_declares) : undefined,
                ...(pin_hash ? { pin_hash } : {})
            })
                .then(U => Responder(res, HttpStatusCode.Ok, U))
                .catch(Err => Responder(res, HttpStatusCode.InternalServerError, Err))
        } catch (error) {
            return Responder(res, HttpStatusCode.InternalServerError, error)
        }
    },

    /**
     * Demande de création/statut de coopérative, soumise par un utilisateur
     * authentifié depuis l'ecommerce ou le mobile POS (voir routes.cooperatives.ts
     * - PAS de superAdminOnly ici). Contrairement à add() : pas de fichiers
     * requis (formulaire léger), et statut toujours 'en_attente' - ne crée
     * JAMAIS une coopérative active. Seul valider() (super_admin) peut
     * l'activer.
     */
    demande: async (req: Request, res: Response) => {
        const { currentuser } = req as any
        const { cooperative, phone, email, adresse, sigle, description, id_category, id_province, id_territoire,
            coordonnees_gps, isformel, date_creation, nombre_membres_declares, pin } = req.body as any
        if (!cooperative || !phone || !adresse) return Responder(res, HttpStatusCode.NotAcceptable, "This request must have at least cooperative, phone et adresse !")
        if (pin !== undefined && !isValidPin4(pin)) return Responder(res, HttpStatusCode.NotAcceptable, "Le code PIN doit comporter exactement 4 chiffres !")
        try {
            const pin_hash = pin ? await hashPWD({ plaintext: pin }) : undefined
            const coop = await Cooperatives.create({
                cooperative, phone, email, adresse, sigle, description,
                id_category: id_category !== undefined ? parseInt(id_category) : undefined,
                id_province: id_province !== undefined ? parseInt(id_province) : undefined,
                id_territoire: id_territoire !== undefined ? parseInt(id_territoire) : undefined,
                coordonnees_gps,
                isformel: isformel !== undefined ? parseInt(isformel) : 0,
                date_creation,
                nombre_membres_declares: nombre_membres_declares !== undefined ? parseInt(nombre_membres_declares) : undefined,
                num_enregistrement: randomLongNumber({ length: 12 }),
                statut: 'en_attente',
                demande_par: currentuser?.__id,
                pin_hash
            } as any)
            return Responder(res, HttpStatusCode.Ok, coop)
        } catch (error) {
            return Responder(res, HttpStatusCode.InternalServerError, error)
        }
    },

    // Réservé au super_admin (superAdminOnly, voir routes.cooperatives.ts).
    // body optionnel : permet de compléter des champs manquants (ex. id_category,
    // logo déjà uploadé séparément) en même temps que l'activation.
    valider: async (req: Request, res: Response) => {
        const { idcooperative } = req.params as any
        try {
            const coop = await Cooperatives.findOne({ where: { id: idcooperative } })
            if (!(coop instanceof Cooperatives)) return Responder(res, HttpStatusCode.NotFound, "Coopérative introuvable !")
            if ((coop.toJSON() as any).statut === 'active') return Responder(res, HttpStatusCode.NotAcceptable, "Cette coopérative est déjà active !")
            await coop.update({ ...req.body, statut: 'active', motif_rejet: null })
            return Responder(res, HttpStatusCode.Ok, coop)
        } catch (error) {
            return Responder(res, HttpStatusCode.InternalServerError, error)
        }
    },

    /**
     * Accès direct au POS mobile d'une coopérative pour le super_admin, sans
     * mot de passe ni PIN - réservé à superAdminOnly (voir
     * routes.cooperatives.ts). Mint un token signé via le même mécanisme que
     * /users/user/auth, scopé sur cette seule coopérative (id_cooperative
     * dans le payload - contrairement à un login normal, voir la note dans
     * middleware.cookies.ts sur l'absence de id_cooperative dans les tokens
     * standards), rôle 'manager' (3) pour que l'app POS traite la session
     * comme un Coop Admin. Jamais émis pour une coopérative inexistante ou
     * non active ; action journalisée.
     */
    posAccess: async (req: Request, res: Response) => {
        const { idcooperative } = req.params as any
        const { currentuser } = req as any
        try {
            const coop = await Cooperatives.findOne({ where: { id: idcooperative } })
            if (!(coop instanceof Cooperatives)) return Responder(res, HttpStatusCode.NotFound, "Coopérative introuvable !")
            const c = coop.toJSON() as any
            if (c.statut !== 'active') return Responder(res, HttpStatusCode.NotAcceptable, "Seule une coopérative active peut être ouverte dans le POS mobile !")

            Middleware.onSignin({
                // Session d'accès volontairement courte (bypass sans mot de
                // passe/PIN) - distincte des 45min habituelles d'un login staff.
                expiresIn: '2h',
                data: {
                    phone: c.phone,
                    uuid: `pos-access-coop-${c.id}-${Date.now()}`,
                    __id: c.id_responsable ?? null,
                    roles: [3],
                    id_cooperative: c.id,
                }
            }, (reject: string, token: string) => {
                if (!token) return Responder(res, HttpStatusCode.InternalServerError, reject || "Impossible de générer le jeton d'accès")

                log(`[pos-access] super_admin __id=${currentuser?.__id} a ouvert le POS mobile de la coopérative id=${c.id} (${c.cooperative})`)

                const base = POS_WEB_BASE_URL || 'http://localhost:8081'
                return Responder(res, HttpStatusCode.Ok, {
                    token,
                    id_cooperative: c.id,
                    cooperative: c.cooperative,
                    user: {
                        id: c.id_responsable ?? null,
                        nom: c.cooperative,
                        postnom: 'Accès',
                        prenom: 'Super Admin',
                        phone: c.phone,
                        email: c.email,
                        avatar: c.logo,
                        id_cooperative: c.id,
                        __tbl_ecom_roles: [{ id: 3, role: 'Manager' }],
                    },
                    url: `${base}/?pos_access_token=${token}&id_cooperative=${c.id}`,
                })
            })
        } catch (error) {
            return Responder(res, HttpStatusCode.InternalServerError, error)
        }
    },

    // Réservé au super_admin (superAdminOnly).
    rejeter: async (req: Request, res: Response) => {
        const { idcooperative } = req.params as any
        const { motif_rejet } = req.body as any
        try {
            const coop = await Cooperatives.findOne({ where: { id: idcooperative } })
            if (!(coop instanceof Cooperatives)) return Responder(res, HttpStatusCode.NotFound, "Coopérative introuvable !")
            await coop.update({ statut: 'rejetee', motif_rejet: motif_rejet || null })
            return Responder(res, HttpStatusCode.Ok, coop)
        } catch (error) {
            return Responder(res, HttpStatusCode.InternalServerError, error)
        }
    },

    // Réservé au super_admin (superAdminOnly) - suspend une coopérative déjà
    // active (ex. non-conformité détectée après coup) sans la supprimer ni
    // la traiter comme un rejet de demande. Réactivable via valider(), qui
    // accepte n'importe quel statut non-active en entrée.
    desactiver: async (req: Request, res: Response) => {
        const { idcooperative } = req.params as any
        try {
            const coop = await Cooperatives.findOne({ where: { id: idcooperative } })
            if (!(coop instanceof Cooperatives)) return Responder(res, HttpStatusCode.NotFound, "Coopérative introuvable !")
            if ((coop.toJSON() as any).statut !== 'active') return Responder(res, HttpStatusCode.NotAcceptable, "Seule une coopérative active peut être désactivée !")
            await coop.update({ statut: 'inactive' })
            return Responder(res, HttpStatusCode.Ok, coop)
        } catch (error) {
            return Responder(res, HttpStatusCode.InternalServerError, error)
        }
    },

    /**
     * Vérifie le code PIN d'une coopérative (authentification/accès
     * coopérative) - route publique (voir exludedRoutes), à l'image de
     * /users/user/auth/bank. Ne renvoie jamais pin_hash (scope 'withPin'
     * utilisé uniquement pour la comparaison bcrypt, jamais dans la réponse).
     */
    verifierPin: async (req: Request, res: Response) => {
        const { num_enregistrement, id_cooperative, pin } = req.body as any
        if ((!num_enregistrement && !id_cooperative) || !pin) return Responder(res, HttpStatusCode.NotAcceptable, "This request must have at least (num_enregistrement ou id_cooperative) et pin !")
        if (!isValidPin4(pin)) return Responder(res, HttpStatusCode.NotAcceptable, "Le code PIN doit comporter exactement 4 chiffres !")
        try {
            const coop = await Cooperatives.scope('withPin').findOne({
                where: id_cooperative ? { id: id_cooperative } : { num_enregistrement }
            })
            if (!(coop instanceof Cooperatives)) return Responder(res, HttpStatusCode.Ok, { valide: false })
            const { pin_hash, statut, id, cooperative } = coop.toJSON() as any
            if (!pin_hash || statut !== 'active') return Responder(res, HttpStatusCode.Ok, { valide: false })
            const ok = await comparePWD({ plaintext: pin, hashedtext: pin_hash }).catch(() => false)
            return Responder(res, HttpStatusCode.Ok, ok ? { valide: true, id_cooperative: id, cooperative } : { valide: false })
        } catch (error) {
            return Responder(res, HttpStatusCode.InternalServerError, error)
        }
    }
}