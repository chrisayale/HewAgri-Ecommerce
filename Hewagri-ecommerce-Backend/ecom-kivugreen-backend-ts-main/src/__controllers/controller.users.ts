import { log } from 'console';
import { connect } from '../__databases/connecte';
import { completeCodeCountryToPhoneNumber, fillphone } from '../__helpers/helper.fillphone';
import { Users } from '../__models/model.users';
import { Hasroles } from '../__models/model.hasroles';
import { Provinces } from '../__models/model.provinces';
import { Roles } from '../__models/model.roles';
import { Request, Response, NextFunction, } from 'express'
import { Territoires } from '../__models/model.territoires';
import { Villages } from '../__models/model.villages';
import { Op } from 'sequelize';
import { comparePWD, hashPWD, isValidPin4 } from '../__helpers/helper.passwords';
import { randomLongNumber } from '../__helpers/helper.random';
import { Responder } from '../__helpers/helper.responseserver';
import { HttpStatusCode } from '../__enums/enum.httpsstatuscode';
import { Middleware } from '../__middlewares/middleware.cookies';
import { capitalizeWords, formatUserModel, validatePhoneNumber } from '../__helpers/helper.all';
import dotenv from 'dotenv';
import { v4 as uuidv4 } from 'uuid';
import { Services } from '../__services/serives.all';
import { Extras } from '../__models/model.extras';
import { Hasmembers } from '../__models/model.hasmembers';
import { Cooperatives } from '../__models/model.cooperatives';
import { now } from '../__helpers/helper.moment';
import { Banks } from '../__models/model.banks';
import { Transporteurs } from '../__models/model.transporteurs';
import { Parcelles } from '../__models/model.parcelles';
import { preparerParcelle } from '../__helpers/helper.parcellesgeo';
import { verrouPin, messageBlocage, messageEchecPin, genererCodeChiffres, pinTropSimple, MESSAGE_PIN_TROP_SIMPLE, masquerTelephone } from '../__helpers/helper.verroupin';
import { validerDeclarationTelephone, construireEmailKivugreenCandidat, construireMessageCreationCompte, estVrai, decoderChampsJSON, validerPhotoKyc } from '../__helpers/helper.enrolementmembre';

dotenv.config()

const { APP_EXIPRES_IN_ADMIN, APP_EXIPRES_IN_ALL, APP_ESCAPESTRING, APP_NAME } = process.env
// Hash bcrypt valide d'une valeur aléatoire, jamais égal à un vrai PIN (voir authcooperative()).
const PIN_HASH_FACTICE = '$2b$10$QJF9o981T/2jgCtuzNMyqOA3NrPjKy7JUBkzKobLwjgqZfUbqe1ES'


// Role hierarchy: lower role id = higher privilege (see startup.seed.ts -
// 1=super_admin, 2=admin, 3=manager, 4=agent, 5=client). Used by
// update()/delete() to stop a caller from acting on an account whose best
// role outranks their own (e.g. an admin acting on a super_admin).
// Infinity when a user has no roles at all, so they're never "superior".
const highestPrivilegeLevel = (roles: number[]): number => roles.length ? Math.min(...roles) : Infinity;

/* ------------------------------------------------------------------ */
/*  Connexion par numéro + code PIN à 4 chiffres                       */
/*  (clients, agriculteurs, transporteurs - voir signinpin())          */
/* ------------------------------------------------------------------ */

/** Compte + rôles + espaces (banque, transporteur), comme signin(). */
const chargerCompteConnexion = (identifiant: string) => Users.findOne({
    where: {
        [Op.or]: [
            { email: identifiant },
            { phone: fillphone({ phone: identifiant }) }
        ]
    },
    include: [
        { model: Roles, required: true, attributes: ['id', 'role'] },
        { model: Provinces, as: 'province', required: false, attributes: ['id', 'province'] },
        { model: Territoires, as: 'territoire', required: false, attributes: ['id', 'territoire'] },
        { model: Villages, as: 'village', required: false, attributes: ['id', 'village'] },
        { model: Banks, as: 'bank', required: false, attributes: ['id', 'bank', 'statut'] },
        { model: Transporteurs, as: 'transporteur', required: false, attributes: ['id', 'nom', 'statut'] },
    ]
})

/** Le compte renvoyé au navigateur, sans aucun secret (mot de passe, PIN). */
const compteSansSecrets = (user: any) => {
    const { password, pin_hash, isvalidated, ...reste } = (user?.toJSON ? user.toJSON() : user) as any
    return reste
}

const emettreJeton = (user: any, roles: number[]): Promise<string | null> => new Promise(resolve => {
    Middleware.onSignin({
        expiresIn: APP_EXIPRES_IN_ALL || '45d',
        data: { phone: user.phone, uuid: user.uuid, __id: user.id, roles }
    }, (_reject: string, token: string) => resolve(token || null))
})

const lireIdentifiant = (valeur: unknown): string => typeof valeur === 'string' ? valeur.trim() : ''

export const __controllerUsers = {
    otp: async (req: Request, res: Response, next: NextFunction) => {
        const { phone, password } = req.body;
        const role = [1, 3, 2, 4, 5]// allowed roles to connect
        if (!phone) return Responder(res, HttpStatusCode.NotAcceptable, "This request must have at least !phone")

        try {

            const transaction = await connect.transaction();

            // Use pre-initialized associations from src/__models/associations.ts
            Users.findOne({
                where: {
                    [Op.or]: [
                        { email: phone },
                        { phone: fillphone({ phone }) }
                    ]
                },
                include: [
                    {
                        model: Roles,
                        required: true,
                        attributes: ['id', 'role']
                    },
                    {
                        model: Provinces,
                        as: 'province',
                        required: false,
                        attributes: ['id', 'province']
                    },
                    {
                        model: Territoires,
                        as: 'territoire',
                        required: false,
                        attributes: ['id', 'territoire']
                    },
                    {
                        model: Villages,
                        as: 'village',
                        required: false,
                        attributes: ['id', 'village']
                    }
                ]
            })
                .then(async user => {
                    if (user instanceof Users) {
                        const { password: aspassword, isvalidated, __tbl_ecom_roles, id, phone: asphone, uuid, nom, postnom } = user.toJSON() as any;
                        const extras = await Extras.findOne({
                            where: {
                                id_user: id
                            }
                        })
                        const roles = Array.from(__tbl_ecom_roles).map((role: any) => role['id']);
                        if ((Array.from(roles).some(r => role.includes(r))) && (extras instanceof Extras)) {
                            const { verification } = extras.toJSON() as any
                            Services.onSendSMS({
                                is_flash: false,
                                to: fillphone({ phone }),
                                content: `Bonjour ${capitalizeWords({ text: nom })} nous avons reçu une demande de connexion à votre compte utilisez ce code pour la vérification ${verification}`,
                            })
                                .then(suc => {
                                    transaction.commit()
                                    return Responder(res, HttpStatusCode.Created, `A verification code was sent to ${asphone}`)
                                })
                                .catch(err => {
                                    transaction.rollback()
                                    return Responder(res, HttpStatusCode.InternalServerError, extras)
                                })
                        } else {
                            transaction.rollback()
                            return Responder(res, HttpStatusCode.Unauthorized, "You dont have right access please contact admin system !")
                        }
                    } else {
                        const code_verfify = randomLongNumber({ length: 6 });
                        const pwd = await hashPWD({ plaintext: code_verfify });
                        const idroles: number[] = [5]
                        Users.create({
                            phone: fillphone({ phone }),
                            password: pwd,
                        })
                            .then(async newuser => {
                                if (newuser instanceof Users) {
                                    const newUserData = newuser?.toJSON();
                                const nom: string = newUserData?.nom || '';
                                const asphone: string = newUserData?.phone || '';
                                const id: number = newUserData?.id || 0;
                                    Services.addRoleToUser({
                                        inputs: {
                                            idroles,
                                            iduser: id || 0
                                        },
                                        transaction,
                                        cb: (err: any, done: any) => {
                                            if (done) {
                                                const { code } = done;
                                                if (code === 200) {
                                                    Extras.create({
                                                        verification: code_verfify,
                                                        id_user: id
                                                    })
                                                        .then(ext => {
                                                            if (ext instanceof Extras) {
                                                                Services.onSendSMS({
                                                                    is_flash: false,
                                                                    to: fillphone({ phone: asphone }),
                                                                    content: `Bonjour cher client votre compte a été crée avec succès. Ceci est votre code de vérification ${code_verfify}`,
                                                                })
                                                                    .then(suc => {
                                                                        transaction.commit()
                                                                        return Responder(res, HttpStatusCode.Created, `A verification code was sent to user ${asphone}`)
                                                                    })
                                                                    .catch(err => {
                                                                        transaction.rollback()
                                                                        return Responder(res, HttpStatusCode.InternalServerError, err)
                                                                    })
                                                            } else {
                                                                transaction.rollback()
                                                                return Responder(res, HttpStatusCode.Conflict, "Extras table was not succefuly initialized !")
                                                            }
                                                        })
                                                        .catch(er => {
                                                            transaction.rollback()
                                                            return Responder(res, HttpStatusCode.Conflict, "Extras table was not succefuly initialized !")
                                                        })
                                                }
                                            }
                                        }
                                    })
                                } else {
                                    transaction.rollback()
                                    return Responder(res, HttpStatusCode.Forbidden, "Item user was not successfuly initialized !")
                                }
                            })
                            .catch(err => {
                                transaction.rollback()
                                return Responder(res, HttpStatusCode.Forbidden, err.toString())
                            })
                    }
                })
                .catch(err => {
                    log(err)
                    return Responder(res, HttpStatusCode.Conflict, err)
                })
        } catch (error) {
            log(error)
            return Responder(res, HttpStatusCode.InternalServerError, error)
        }
    },
    signin: async (req: Request, res: Response, next: NextFunction) => {
        // This is the public e-commerce client entry point (POST /user/signin,
        // whitelisted in middleware.cookies.ts's exludedRoutes). It
        // intentionally accepts ANY known role - unlike /user/auth, which is
        // reserved to staff roles [1,2,3,4] - because a staff member can also
        // shop as a regular customer. The role check below used to re-fetch
        // every role id from the DB and concat it with a redundant hardcoded
        // [1,3,2,4,5], which always evaluated to true: dead weight removed,
        // this is now an explicit no-op by design rather than an accidental one.
        const { phone, password } = req.body;

        if (!phone || !password) {
            return Responder(res, HttpStatusCode.NotAcceptable, "This request must have at least !phone || !password");
        }

        const transaction = await connect.transaction();
        try {
            const filledPhone = fillphone({ phone });

            // if (!filledPhone || String(filledPhone).length <= 0 || isNaN(Number(filledPhone))) {
            //     return Responder(res, HttpStatusCode.NotAcceptable, "Invalid phone value: NaN");
            // }

            // Use associations already initialized in src/__models/associations.ts
            // Users.belongsToMany(Roles, { through: Hasroles, foreignKey: 'TblEcomUserId', otherKey: 'TblEcomRoleId' });
            // Roles.belongsToMany(Users, { through: Hasroles, foreignKey: 'TblEcomRoleId', otherKey: 'TblEcomUserId' });
            // Users.belongsTo(Provinces, { foreignKey: 'idprovince', as: 'province' });
            // Users.belongsTo(Territoires, { foreignKey: 'idterritoire', as: 'territoire' });
            // Users.belongsTo(Villages, { foreignKey: 'idvillage', as: 'village' });

            const user = await Users.findOne({
                where: {
                    [Op.or]: [
                        { email: phone },
                        { phone: filledPhone }
                    ]
                },
                include: [
                    {
                        model: Roles,
                        required: true,
                        attributes: ['id', 'role']
                    },
                    {
                        model: Provinces,
                        as: 'province',
                        required: false,
                        attributes: ['id', 'province']
                    },
                    {
                        model: Territoires,
                        as: 'territoire',
                        required: false,
                        attributes: ['id', 'territoire']
                    },
                    {
                        model: Villages,
                        as: 'village',
                        required: false,
                        attributes: ['id', 'village']
                    },
                    {
                        // Permet au front (ecommerce) de détecter une banque
                        // partenaire et de router vers /espace-banque - voir
                        // associations.ts Users.hasOne(Banks, {as:'bank'}).
                        model: Banks,
                        as: 'bank',
                        required: false,
                        attributes: ['id', 'bank', 'statut']
                    },
                    {
                        // Idem pour un transporteur partenaire -> /espace-transporteur,
                        // voir associations.ts Users.hasOne(Transporteurs, {as:'transporteur'}).
                        model: Transporteurs,
                        as: 'transporteur',
                        required: false,
                        attributes: ['id', 'nom', 'statut']
                    }
                ]
            });

            if (!user) {
                await transaction.rollback();
                return Responder(res, HttpStatusCode.Forbidden, "Phone | Email or Password incorrect!");
            }

            const userJson = user.toJSON() as any;
            const { password: hashedPassword, isvalidated, __tbl_ecom_roles } = userJson;
            const roles = __tbl_ecom_roles.map((role: any) => role['id']);

            comparePWD({
                hashedtext: hashedPassword || '',
                plaintext: password
            })
                .then(async p => {

                    if (isvalidated !== 1) {
                        await transaction.rollback();
                        return Responder(res, HttpStatusCode.NotAcceptable, "Account not validated!");
                    }

                    Middleware.onSignin({
                        expiresIn: APP_EXIPRES_IN_ALL || '45d',
                        data: {
                            phone: user.phone,
                            uuid: user.uuid,
                            __id: user.id,
                            roles
                        }
                    }, async (reject: string, token: string) => {
                        if (!token) {
                            await transaction.rollback();
                            return Responder(res, HttpStatusCode.Forbidden, "Your refresh token already expired! You must login to get a new one!");
                        }

                        if (user.hasOwnProperty('isvalidated')) delete user.isvalidated;
                        if (user.hasOwnProperty('password')) delete user.password;

                        await transaction.commit();
                        return Responder(res, HttpStatusCode.Ok, { token, user });
                    });
                })
                .catch(async err => {
                    await transaction.rollback();
                    return Responder(res, HttpStatusCode.Forbidden, "Phone | Email or Password incorrect!");
                })


            // if (!passwordMatch) {
            //     await transaction.rollback();
            //     return Responder(res, HttpStatusCode.Forbidden, "Phone | Email or Password incorrect!");
            // }

        } catch (error: any) {
            log(error)
            await transaction.rollback();
            return Responder(res, HttpStatusCode.InternalServerError, error.message);
        }
    },

    /**
     * Définit/change son propre code PIN (4 chiffres) pour la connexion
     * rapide par scan de carte membre (voir loginparcarte() ci-dessous) -
     * en libre-service, authentifié, jamais défini par défaut à l'inscription.
     */
    definirpin: async (req: Request, res: Response) => {
        const { pin } = req.body as any
        const { currentuser } = req as any
        if (!isValidPin4(pin)) return Responder(res, HttpStatusCode.NotAcceptable, "Le code PIN doit comporter exactement 4 chiffres !")
        try {
            const user = await Users.findOne({ where: { id: currentuser?.__id } })
            if (!(user instanceof Users)) return Responder(res, HttpStatusCode.NotFound, "Utilisateur introuvable.")
            const pin_hash = await hashPWD({ plaintext: pin })
            await user.update({ pin_hash })
            return Responder(res, HttpStatusCode.Ok, { message: "Code PIN défini avec succès." })
        } catch (error) {
            return Responder(res, HttpStatusCode.InternalServerError, error)
        }
    },

    /**
     * Connexion agriculteur par scan de carte (Hasmembers.carte, QR généré
     * gratuitement à l'enrôlement - voir helper.multiappartenance.ts) + code
     * PIN (Users.pin_hash, voir definirpin() ci-dessus) - alternative à
     * signin() (phone+password), public (whitelisted dans
     * middleware.cookies.ts), même format de token/réponse que signin().
     */
    loginparcarte: async (req: Request, res: Response) => {
        const { carte, pin } = req.body as any
        if (!carte || !isValidPin4(pin)) return Responder(res, HttpStatusCode.NotAcceptable, "Ces champs sont requis : carte, et pin (4 chiffres).")
        try {
            const adhesion = await Hasmembers.findOne({ where: { carte } })
            if (!adhesion) return Responder(res, HttpStatusCode.NotFound, "Carte introuvable.")
            const { TblEcomUserId } = adhesion.toJSON() as any

            const user = await Users.findOne({
                where: { id: TblEcomUserId },
                include: [{ model: Roles, required: true, attributes: ['id', 'role'] }]
            })
            if (!(user instanceof Users)) return Responder(res, HttpStatusCode.NotFound, "Compte introuvable pour cette carte.")
            const userJson = user.toJSON() as any
            const { pin_hash, isvalidated, __tbl_ecom_roles } = userJson
            if (!pin_hash) return Responder(res, HttpStatusCode.NotAcceptable, "Aucun code PIN défini pour ce compte. Connectez-vous avec votre mot de passe puis définissez-en un.")
            if (isvalidated !== 1) return Responder(res, HttpStatusCode.NotAcceptable, "Compte non validé.")

            const matched = await comparePWD({ hashedtext: pin_hash, plaintext: pin }).catch(() => false)
            if (!matched) return Responder(res, HttpStatusCode.Forbidden, "Code PIN incorrect.")

            const roles = __tbl_ecom_roles.map((role: any) => role['id'])
            Middleware.onSignin({
                expiresIn: APP_EXIPRES_IN_ALL || '45d',
                data: { phone: user.phone, uuid: user.uuid, __id: user.id, roles }
            }, (reject: string, token: string) => {
                if (!token) return Responder(res, HttpStatusCode.Forbidden, "Erreur lors de la génération du token.")
                if (user.hasOwnProperty('isvalidated')) delete user.isvalidated
                if (user.hasOwnProperty('password')) delete user.password
                if (user.hasOwnProperty('pin_hash')) delete user.pin_hash
                return Responder(res, HttpStatusCode.Ok, { token, user })
            })
        } catch (error) {
            log(error)
            return Responder(res, HttpStatusCode.InternalServerError, error)
        }
    },

    /**
     * Connexion par numéro de téléphone (ou email) + code PIN à 4 chiffres -
     * le mode de connexion des clients, agriculteurs et transporteurs sur le
     * site. Public (whitelisté dans middleware.cookies.ts) + limiterSignin
     * par IP + verrouPin par compte (5 essais ratés = 15 min de blocage).
     * Réponses (data.code) : PIN_ABSENT (428) si le compte n'a pas encore de
     * PIN -> le site propose de le créer par SMS (demandercodepin puis
     * definirpinparcode) ; PIN_INCORRECT (403) ; PIN_BLOQUE (429) ;
     * COMPTE_NON_VALIDE (406, comme signin).
     */
    signinpin: async (req: Request, res: Response) => {
        const identifiant = lireIdentifiant((req.body as any)?.phone)
        const { pin } = req.body as any
        if (!identifiant || !isValidPin4(pin))
            return Responder(res, HttpStatusCode.BadRequest, { message: "Saisissez votre numéro de téléphone et votre code PIN à 4 chiffres." })
        try {
            const user = await chargerCompteConnexion(identifiant)
            if (!(user instanceof Users)) {
                // Même temps de réponse qu'un vrai compte : ne révèle pas si le numéro existe.
                await comparePWD({ hashedtext: PIN_HASH_FACTICE, plaintext: pin }).catch(() => false)
                return Responder(res, HttpStatusCode.Forbidden, { code: 'PIN_INCORRECT', message: "Numéro ou code PIN incorrect." })
            }
            const cle = `user:${(user as any).id}`
            const bloque = verrouPin.minutesRestantes(cle)
            if (bloque) return Responder(res, HttpStatusCode.TooManyRequests, { code: 'PIN_BLOQUE', message: messageBlocage(bloque) })

            const { pin_hash, isvalidated, __tbl_ecom_roles } = user.toJSON() as any
            if (!pin_hash)
                return Responder(res, HttpStatusCode.PreconditionRequired, { code: 'PIN_ABSENT', message: "Ce compte n'a pas encore de code PIN. Créez-le en quelques secondes avec un code reçu par SMS." })

            const correct = await comparePWD({ hashedtext: pin_hash, plaintext: pin }).catch(() => false)
            if (!correct) {
                const restants = verrouPin.echec(cle)
                return Responder(res, restants ? HttpStatusCode.Forbidden : HttpStatusCode.TooManyRequests, {
                    code: restants ? 'PIN_INCORRECT' : 'PIN_BLOQUE',
                    message: messageEchecPin(restants, verrouPin.minutesRestantes(cle)),
                    essais_restants: restants,
                })
            }
            verrouPin.reussite(cle)

            if (isvalidated !== 1)
                return Responder(res, HttpStatusCode.NotAcceptable, { code: 'COMPTE_NON_VALIDE', message: "Votre compte n'est pas encore vérifié." })

            const roles = (__tbl_ecom_roles || []).map((role: any) => role['id'])
            const token = await emettreJeton(user, roles)
            if (!token) return Responder(res, HttpStatusCode.InternalServerError, { message: "Connexion impossible pour le moment, réessayez." })
            return Responder(res, HttpStatusCode.Ok, { token, user: compteSansSecrets(user) })
        } catch (error) {
            log(error)
            return Responder(res, HttpStatusCode.InternalServerError, { message: "Connexion impossible pour le moment, réessayez." })
        }
    },

    /**
     * Envoie par SMS un code à 6 chiffres pour créer ou réinitialiser son
     * code PIN (comptes existants sans PIN, ou PIN oublié). Le code est
     * rangé dans Extras.verification, comme pour la validation du compte.
     */
    demandercodepin: async (req: Request, res: Response) => {
        const identifiant = lireIdentifiant((req.body as any)?.phone)
        if (!identifiant) return Responder(res, HttpStatusCode.BadRequest, { message: "Saisissez votre numéro de téléphone." })
        try {
            const user = await Users.findOne({
                where: { [Op.or]: [{ email: identifiant }, { phone: fillphone({ phone: identifiant }) }] }
            })
            if (!(user instanceof Users))
                return Responder(res, HttpStatusCode.NotFound, { message: "Aucun compte HewAgri n'utilise ce numéro. Vérifiez-le ou créez un compte." })

            const { id, phone } = user.toJSON() as any
            if (!phone) return Responder(res, HttpStatusCode.NotAcceptable, { message: "Ce compte n'a pas de numéro de téléphone pour recevoir le code." })
            const code = genererCodeChiffres(6)
            const extras = await Extras.findOne({ where: { id_user: id } })
            if (extras instanceof Extras) await extras.update({ verification: code })
            else await Extras.create({ id_user: id, verification: code })

            await Services.onSendSMS({
                is_flash: false,
                to: phone,
                content: `${code} est votre code HewAgri pour créer votre code PIN. Ne le communiquez à personne.`,
            })
            return Responder(res, HttpStatusCode.Ok, {
                message: `Code envoyé par SMS au ${masquerTelephone(phone)}.`,
                telephone_masque: masquerTelephone(phone),
            })
        } catch (error) {
            log(error)
            return Responder(res, HttpStatusCode.InternalServerError, { message: "Le SMS n'a pas pu être envoyé. Réessayez dans un instant." })
        }
    },

    /**
     * Crée ou remplace le code PIN avec le code SMS de demandercodepin(),
     * puis connecte directement. Le code SMS est à usage unique ; les essais
     * ratés comptent dans le même verrou que la connexion. Le code reçu par
     * SMS prouve la possession du numéro : le compte est aussi validé.
     */
    definirpinparcode: async (req: Request, res: Response) => {
        const identifiant = lireIdentifiant((req.body as any)?.phone)
        const { code, pin } = req.body as any
        const codeSaisi = typeof code === 'string' ? code.trim() : ''
        if (!identifiant || !/^\d{6}$/.test(codeSaisi) || !isValidPin4(pin))
            return Responder(res, HttpStatusCode.BadRequest, { message: "Saisissez le code à 6 chiffres reçu par SMS et un code PIN à 4 chiffres." })
        if (pinTropSimple(pin)) return Responder(res, HttpStatusCode.NotAcceptable, { code: 'PIN_TROP_SIMPLE', message: MESSAGE_PIN_TROP_SIMPLE })
        try {
            const user = await chargerCompteConnexion(identifiant)
            if (!(user instanceof Users))
                return Responder(res, HttpStatusCode.NotFound, { message: "Aucun compte HewAgri n'utilise ce numéro." })
            const cle = `user:${(user as any).id}`
            const bloque = verrouPin.minutesRestantes(cle)
            if (bloque) return Responder(res, HttpStatusCode.TooManyRequests, { code: 'PIN_BLOQUE', message: messageBlocage(bloque) })

            const extras = await Extras.findOne({ where: { id_user: (user as any).id } })
            const attendu = extras instanceof Extras ? String((extras.toJSON() as any).verification || '') : ''
            if (!attendu || attendu !== codeSaisi) {
                const restants = verrouPin.echec(cle)
                return Responder(res, restants ? HttpStatusCode.Forbidden : HttpStatusCode.TooManyRequests, {
                    code: restants ? 'CODE_INCORRECT' : 'PIN_BLOQUE',
                    message: restants
                        ? `Code SMS incorrect. Il vous reste ${restants} essai${restants > 1 ? 's' : ''}.`
                        : messageBlocage(verrouPin.minutesRestantes(cle)),
                    essais_restants: restants,
                })
            }
            verrouPin.reussite(cle)

            // Code à usage unique : remplacé aussitôt par une valeur inconnue.
            await (extras as any).update({ verification: genererCodeChiffres(6) })
            const pin_hash = await hashPWD({ plaintext: pin })
            await user.update({ pin_hash, isvalidated: 1 })

            const { phone, __tbl_ecom_roles } = user.toJSON() as any
            Services.onSendSMS({
                is_flash: false,
                to: phone,
                content: "Votre code PIN HewAgri vient d'être enregistré. Si ce n'est pas vous, contactez-nous au +243825391607.",
            }).then(() => { }).catch((err: any) => log(err))

            const roles = (__tbl_ecom_roles || []).map((role: any) => role['id'])
            const token = await emettreJeton(user, roles)
            if (!token) return Responder(res, HttpStatusCode.Ok, { message: "Code PIN enregistré. Connectez-vous avec votre numéro et ce code." })
            return Responder(res, HttpStatusCode.Ok, { token, user: compteSansSecrets(user), message: "Code PIN enregistré." })
        } catch (error) {
            log(error)
            return Responder(res, HttpStatusCode.InternalServerError, { message: "Le code PIN n'a pas pu être enregistré. Réessayez." })
        }
    },

    /**
     * Connexion POS d'une coopérative par son code PIN (Cooperatives.pin_hash,
     * défini à la création/validation - voir controller.cooperatives.ts).
     * Identifiant : n° d'enregistrement, téléphone ou e-mail de la coopérative.
     * Publique (whitelistée dans middleware.cookies.ts) + limiterSignin.
     * Le jeton est scopé sur cette seule coopérative (id_cooperative) avec le
     * rôle manager (3), comme posAccess() - jamais les rôles plus élevés que
     * pourrait avoir le compte responsable.
     */
    authcooperative: async (req: Request, res: Response) => {
        const identifiant = String((req.body as any)?.identifiant ?? '').trim()
        const pin = String((req.body as any)?.pin ?? '').trim()
        if (!identifiant || !isValidPin4(pin)) return Responder(res, HttpStatusCode.NotAcceptable, "Ces champs sont requis : identifiant de la coopérative, et code PIN (4 chiffres).")
        const refus = "Identifiant ou code PIN incorrect."
        try {
            const conditions: any[] = [{ num_enregistrement: identifiant }, { email: identifiant }]
            if (/^\+?\d{9,15}$/.test(identifiant.replace(/\s/g, ''))) conditions.push({ phone: fillphone({ phone: identifiant.replace(/\s/g, '') }) })
            const candidates = await Cooperatives.scope('withPin').findAll({ where: { [Op.or]: conditions } })
            let coop: any = null
            for (const c of candidates) {
                const cj = c.toJSON() as any
                if (!cj.pin_hash) continue
                const ok = await comparePWD({ plaintext: pin, hashedtext: cj.pin_hash }).catch(() => false)
                if (ok) { coop = cj; break }
            }
            if (!coop) {
                // Comparaison factice si aucun candidat n'avait de PIN : temps de réponse
                // comparable, pour ne pas révéler si l'identifiant existe.
                if (!candidates.some(c => (c.toJSON() as any).pin_hash)) await comparePWD({ plaintext: pin, hashedtext: PIN_HASH_FACTICE }).catch(() => false)
                return Responder(res, HttpStatusCode.Forbidden, refus)
            }
            if (coop.statut !== 'active') return Responder(res, HttpStatusCode.NotAcceptable, "Cette coopérative n'est pas encore active. Contactez l'administrateur.")

            const responsable = coop.id_responsable ? await Users.findOne({ where: { id: coop.id_responsable } }) : null
            const r = responsable ? (responsable.toJSON() as any) : {}
            // Session du terminal POS de la coopérative : une journée de
            // travail (12 h par défaut, APP_EXPIRES_IN_POS). Les 45 min
            // d'APP_EXIPRES_IN_ADMIN déconnectaient le caissier en pleine
            // opération (401 -> le POS vide la session et recharge l'app).
            Middleware.onSignin({
                expiresIn: process.env.APP_EXPIRES_IN_POS || '12h',
                data: {
                    phone: r.phone || coop.phone,
                    uuid: r.uuid || `coop-pin-${coop.id}`,
                    __id: coop.id_responsable ?? null,
                    roles: [3],
                    id_cooperative: coop.id,
                }
            }, (reject: string, token: string) => {
                if (!token) return Responder(res, HttpStatusCode.InternalServerError, "Erreur lors de la génération du token.")
                log(`[auth-cooperative] connexion PIN coopérative id=${coop.id}`)
                return Responder(res, HttpStatusCode.Ok, {
                    token,
                    user: {
                        id: coop.id_responsable ?? null,
                        nom: r.nom || coop.cooperative,
                        postnom: r.postnom || '',
                        prenom: r.prenom || '',
                        phone: r.phone || coop.phone,
                        email: r.email || coop.email,
                        uuid: r.uuid || `coop-pin-${coop.id}`,
                        sexe: r.sexe || null,
                        avatar: r.avatar || coop.logo,
                        lastlogin: new Date().toISOString(),
                        id_cooperative: coop.id,
                        __tbl_ecom_roles: [{ id: 3, role: 'Manager' }],
                    }
                })
            })
        } catch (error) {
            log(error)
            return Responder(res, HttpStatusCode.InternalServerError, "Erreur serveur lors de la connexion.")
        }
    },

    changepassword: async (req: Request, res: Response,) => {
        const { oldpassword, newpassword } = req.body;
        const { currentuser } = req as any;
        const { __id, roles, uuid, phone } = currentuser;
        if (!oldpassword || !newpassword) return Responder(res, HttpStatusCode.NotAcceptable, "This request must have at least newpassword and oldpassword")
        try {
            Users.findOne({
                where: {
                    id: __id
                }
            })
                .then(async user => {
                    if (user instanceof Users) {
                        const { password } = user.toJSON()
                        comparePWD({ hashedtext: password || '', plaintext: oldpassword })
                            .then(async matched => {
                                const newpwd = await hashPWD({ plaintext: newpassword })
                                user.update({
                                    password: newpwd
                                })
                                    .then(_ => Responder(res, HttpStatusCode.Ok, user))
                                    .catch(_ => Responder(res, HttpStatusCode.NotAcceptable, "The old password did not matched ! "))
                            })
                            .catch(err => Responder(res, HttpStatusCode.NotAcceptable, "The old password did not matched ! "))

                    } else {
                        return Responder(res, HttpStatusCode.NotFound, user)
                    }
                })
                .catch(err => Responder(res, HttpStatusCode.InternalServerError, err))
        } catch (error) {
            return Responder(res, HttpStatusCode.InternalServerError, error)
        }
    },
    resetpassword: async (req: Request, res: Response, next: NextFunction) => {
        const { phone } = req.body
        if (!phone) return Responder(res, HttpStatusCode.NotAcceptable, "This request must have at least ! phone in body ")
        try {
            const user = await Users.findOne({
                where: {
                    [Op.or]: [
                        { email: phone },
                        { phone: fillphone({ phone }) }
                    ]
                }
            })
            if (user instanceof Users) {
                const { id, email, phone: asphone, nom } = user.toJSON() as any
                const code_ = randomLongNumber({ length: 6 })
                const extras = await Extras.findOne({
                    where: {
                        id_user: id
                    }
                })
                if (extras instanceof Extras) {
                    extras.update({
                        verification: code_
                    })
                        .then(V => {
                            Services.onSendSMS({
                                is_flash: false,
                                to: fillphone({ phone }),
                                content: `${code_} \nBonjour ${capitalizeWords({ text: nom })} Ceci est votre code de vérification, pour votre démande de réinitialisation de mot de passe`,
                            })
                                .then(suc => {
                                    return Responder(res, HttpStatusCode.Ok, `A verification code was sent to ${phone} use it to recover the password !`)
                                })
                                .catch(err => {
                                    return Responder(res, HttpStatusCode.InternalServerError, extras)
                                })
                        })
                        .catch(Err => {
                            return Responder(res, HttpStatusCode.InternalServerError, Err)
                        })
                } else {
                    Extras.create({
                        id_user: id,
                        verification: code_
                    })
                        .then(extras => {
                            Services.onSendSMS({
                                is_flash: false,
                                to: fillphone({ phone }),
                                content: `${code_} \nBonjour ${capitalizeWords({ text: nom })} Ceci est votre code de vérification, pour votre démande de réinitialisation de mot de passe`,
                            })
                                .then(suc => {
                                    return Responder(res, HttpStatusCode.Ok, `A verification code was sent to ${phone} use it to recover the password !`)
                                })
                                .catch(err => {
                                    return Responder(res, HttpStatusCode.InternalServerError, extras)
                                })
                        })
                        .catch(Errr => {
                            return Responder(res, HttpStatusCode.InternalServerError, Errr)
                        })
                }
            } else {
                return Responder(res, HttpStatusCode.NotFound, `User not found on this server ${phone}:::Users`)
            }
        } catch (error) {
            return Responder(res, HttpStatusCode.InternalServerError, error)
        }
    },
    recoverypassword: async (req: Request, res: Response, next: NextFunction) => {
        const { phone, verification_code, password } = req.body
        if (!phone || !verification_code || !password) return Responder(res, HttpStatusCode.NotAcceptable, "This request must have at least ! phone in body ")
        try {
            // Associations déjà initialisées dans src/__models/associations.ts
            // Users.belongsToMany(Roles, { through: Hasroles, foreignKey: 'TblEcomUserId', otherKey: 'TblEcomRoleId' });
            // Roles.belongsToMany(Users, { through: Hasroles, foreignKey: 'TblEcomRoleId', otherKey: 'TblEcomUserId' });

            Provinces.hasOne(Users, { foreignKey: "id" });
            Users.belongsTo(Provinces, { foreignKey: "idprovince" });

            Territoires.hasOne(Users, { foreignKey: "id" });
            Users.belongsTo(Territoires, { foreignKey: "idterritoire" });

            Villages.hasOne(Users, { foreignKey: "id" });
            Users.belongsTo(Villages, { foreignKey: "idvillage" });

            const user = await Users.findOne({
                attributes: {
                    exclude: ['password']
                },
                include: [
                    {
                        model: Roles,
                        required: true,
                        attributes: ['id', 'role']
                    },
                    {
                        model: Provinces,
                        required: false,
                        attributes: ['id', 'province']
                    },
                    {
                        model: Territoires,
                        required: false,
                        attributes: ['id', 'territoire']
                    },
                    {
                        model: Villages,
                        required: false,
                        attributes: ['id', 'village']
                    }
                ],
                where: {
                    [Op.or]: [
                        { email: phone },
                        { phone: fillphone({ phone }) }
                    ]
                }
            })
            const pwd = await hashPWD({ plaintext: password })

            if (user instanceof Users) {
                const { id, email, phone: asphone, nom } = user.toJSON()
                const extras = await Extras.findOne({
                    where: {
                        id_user: id
                    }
                })
                if (extras instanceof Extras) {
                    const { verification } = extras.toJSON()
                    if (String(verification) === String(verification_code)) {
                        extras.update({
                            verification: randomLongNumber({ length: 6 })
                        })
                        user.update({
                            password: pwd
                        })
                            .then(U => {
                                Services.onSendSMS({
                                    is_flash: false,
                                    to: fillphone({ phone }),
                                    content: `Bonjour ${nom}, votre mot de passe a été mise à jour avec succès !`,
                                })
                                    .then(suc => {
                                        const { __tbl_ecom_roles } = user.toJSON() as any
                                        const roles = __tbl_ecom_roles.map((role: any) => role['id']);
                                        Middleware.onSignin({
                                            expiresIn: APP_EXIPRES_IN_ADMIN || '45m',
                                            data: {
                                                phone: user.phone,
                                                uuid: user.uuid,
                                                __id: user.id,
                                                roles
                                            }
                                        }, async (reject: string, token: string) => {
                                            if (!token) {
                                                return Responder(res, HttpStatusCode.Forbidden, "Your refresh token already expired! You must login to get a new one!");
                                            }

                                            if (user.hasOwnProperty('isvalidated')) delete user.isvalidated;
                                            if (user.hasOwnProperty('password')) delete user.password;
                                            if (user.hasOwnProperty('__tbl_ecom_roles')) delete user['__tbl_ecom_roles'];

                                            return Responder(res, HttpStatusCode.Ok, { token, user: { ...user.toJSON(), roles } });
                                        });
                                    })
                                    .catch(err => {
                                        return Responder(res, HttpStatusCode.InternalServerError, extras)
                                    })
                            })
                    } else {
                        return Responder(res, HttpStatusCode.BadRequest, `Invalid code was used ${verification_code}:::Code`)
                    }
                } else {
                    return Responder(res, HttpStatusCode.BadRequest, `User not found on this server ${phone}:::Users`)
                }
            } else {
                return Responder(res, HttpStatusCode.NotFound, `User not found on this server ${phone}:::Users`)
            }
        } catch (error) {
            return Responder(res, HttpStatusCode.InternalServerError, error)
        }
    },
    signup: async (req: Request, res: Response, next: NextFunction) => {
        const { nom, postnom, prenom, email, phone, adresse, idprovince, idterritoire, idvillage, date_naiss, genre, password, pin, avatar } = req.body;
        // Le site envoie désormais un code PIN à 4 chiffres (pin) ; « password »
        // reste accepté pour les anciens clients (applications non mises à jour).
        const avecPin = pin !== undefined && pin !== null && pin !== ''
        const secret = avecPin ? pin : password
        if (!nom || !postnom || !phone || !secret)
            return Responder(res, HttpStatusCode.NotAcceptable, "This request must have at least ==> nom & postnom & phone & password")
        if (avecPin && !isValidPin4(pin))
            return Responder(res, HttpStatusCode.NotAcceptable, "Le code PIN doit comporter exactement 4 chiffres.")
        if (avecPin && pinTropSimple(pin))
            return Responder(res, HttpStatusCode.NotAcceptable, MESSAGE_PIN_TROP_SIMPLE)
        if (!validatePhoneNumber({ phoneNumber: completeCodeCountryToPhoneNumber({ phone, withoutplus: false }) }))
            return Responder(res, HttpStatusCode.NotAcceptable, "Please provide a valide phone number !")

        const existing = await Users.findOne({ where: { [Op.or]: [{ phone: fillphone({ phone }) }, ...(email ? [{ email }] : [])] } });
        if (existing instanceof Users) {
            const dup = existing.toJSON();
            if (dup.phone === fillphone({ phone }))
                return Responder(res, HttpStatusCode.Conflict, "Ce numéro de téléphone est déjà utilisé par un compte existant.")
            return Responder(res, HttpStatusCode.Conflict, "Cette adresse email est déjà utilisée par un compte existant.")
        }

        const code_ = randomLongNumber({ length: 6 })
        const idroles: number[] = [5]
        const transaction = await connect.transaction();

        try {
            const pwd = await hashPWD({ plaintext: secret })
            const uuid = uuidv4();

            Users.create({
                uuid,
                nom: capitalizeWords({ text: nom }),
                postnom: capitalizeWords({ text: postnom }),
                prenom: prenom ? capitalizeWords({ text: prenom }) : APP_ESCAPESTRING,
                email: email || fillphone({ phone }),
                phone: fillphone({ phone }),
                idprovince,
                idterritoire,
                idvillage,
                date_naiss,
                sexe: genre,
                password: pwd,
                ...(avecPin ? { pin_hash: pwd } : {})
            }, { transaction })
                .then(async user => {
                    if (user instanceof Users) {

                        user = user?.toJSON();
                        delete user['password'];
                        delete user['pin_hash'];
                        delete user['idprovince'];
                        delete user['idterritoire'];
                        delete user['idvillage'];
                        delete user['isvalidated'];
                        const { id, } = user

                        Services.addRoleToUser({
                            inputs: {
                                idroles,
                                iduser: id || 0
                            },
                            transaction,
                            cb: async (err: any, done: any) => {
                                if (done) {
                                    const { code } = done;
                                    const { id } = user
                                    if (code === 200) {
                                        log(err)
                                        Extras.create({
                                            id_user: id,
                                            verification: code_,
                                        }, { transaction })
                                            .then(async extras => {
                                                if (extras instanceof Extras) {
                                                    if (email) {
                                                        let chaine = JSON.stringify({
                                                            email: email,
                                                            phone: user['phone'],
                                                        })
                                                    }

                                                    Services.onSendSMS({
                                                        is_flash: false,
                                                        to: fillphone({ phone }),
                                                        content: `Bonjour ${capitalizeWords({ text: nom })} votre compte a été crée avec succès. Ceci est votre code de vérification ${code_}`,
                                                    })
                                                        .then(suc => {})
                                                        .catch(err => {})
                                                    await transaction.commit()
                                                    return Responder(res, HttpStatusCode.Created, user)
                                                } else {
                                                    await transaction.rollback()
                                                    return Responder(res, HttpStatusCode.InternalServerError, extras)
                                                }
                                            })
                                            .catch(async er => {
                                                log(er)
                                                await transaction.rollback()
                                                return Responder(res, HttpStatusCode.InternalServerError, er)
                                            })
                                    } else {
                                        await transaction.rollback()
                                        return Responder(res, HttpStatusCode.InternalServerError, "Role not initialized correctly !")
                                    }
                                } else {
                                    await transaction.rollback()
                                    return Responder(res, HttpStatusCode.InternalServerError, "Role not initialized correctly !")
                                }
                            }
                        })
                    } else {
                        await transaction.rollback()
                        return Responder(res, HttpStatusCode.BadRequest, user)
                    }
                })
                .catch(async err => {
                    log(err)
                    await transaction.rollback()
                    const message = err?.errors?.[0]?.message || err?.message || "Une erreur est survenue lors de la création du compte."
                    return Responder(res, HttpStatusCode.Conflict, { name: err?.name, error: message })
                })
        } catch (error) {
            log(error)
            await transaction.rollback()
            return Responder(res, HttpStatusCode.InternalServerError, error)
        }
    },
    auth: async (req: Request, res: Response, next: NextFunction) => {
        const { phone, password } = req.body;
        const role = [1, 3, 2, 4]// allowed roles to connect: super_admin(1), manager(3), admin(2), agent/livreur(4)
        if (!phone || !password) return Responder(res, HttpStatusCode.NotAcceptable, "This request must have at least !phone || !password")

        try {
            const transaction = await connect.transaction();

            // Use pre-initialized associations from src/__models/associations.ts
            // Include uses the alias names defined in associations: 'province', 'territoire', 'village'
            Users.findOne({
                where: {
                    [Op.or]: [
                        { email: phone },
                        { phone: fillphone({ phone }) }
                    ]
                },
                include: [
                    {
                        model: Roles,
                        required: true,
                        attributes: ['id', 'role']
                    },
                    {
                        model: Provinces,
                        as: 'province',
                        required: false,
                        attributes: ['id', 'province']
                    },
                    {
                        model: Territoires,
                        as: 'territoire',
                        required: false,
                        attributes: ['id', 'territoire']
                    },
                    {
                        model: Villages,
                        as: 'village',
                        required: false,
                        attributes: ['id', 'village']
                    }
                ]
            })
                .then(user => {
                    if (user instanceof Users) {
                        const { password: aspassword, isvalidated, __tbl_ecom_roles } = user.toJSON() as any;
                        const roles = Array.from(__tbl_ecom_roles).map((role: any) => role['id']);
                        comparePWD({
                            hashedtext: aspassword || '',
                            plaintext: password
                        })
                            .then(async verified => {
                                if (verified) {
                                    if (isvalidated === 1) {
                                        if (Array.from(roles).some(r => role.includes(r))) {
                                            const coopResponsable = await Cooperatives.findOne({ where: { id_responsable: (user as any)['id'] } })
                                            Middleware.onSignin({
                                                expiresIn: APP_EXIPRES_IN_ADMIN || '45m',
                                                data: {
                                                    phone: user && user['phone'],
                                                    uuid: user && user['uuid'],
                                                    __id: user && user['id'],
                                                    // SECURITY: this used to sign `role` (the endpoint's allowed-role
                                                    // allowlist [1,3,2,4]) instead of `roles` (this user's actual DB
                                                    // roles), so EVERY login via this endpoint - used by both the
                                                    // admin frontend and the POS app - minted a token claiming
                                                    // super_admin+admin+manager+agent regardless of the real role.
                                                    roles,
                                                    // Coopérative dont l'utilisateur est responsable, signée dans le jeton : les
                                                    // contrôles d'isolation (cooperativeIsolation, cartesmembres...) lisent currentuser.id_cooperative.
                                                    id_cooperative: coopResponsable ? (coopResponsable.toJSON() as any).id : undefined
                                                }
                                            },
                                                async (reject: string, token: string) => {
                                                    if (token) {
                                                        const { id } = (user as any).toJSON() as any || {}
                                                        const coopec = await Cooperatives.findOne({
                                                            where: {
                                                                id_responsable: id
                                                            }
                                                        })
                                                        // user = formatUserModel({ model: user })
                                                        if (user !== null) {
                                                            if (user.hasOwnProperty('isvalidated')) {
                                                                delete user['isvalidated']
                                                            }
                                                            if (user.hasOwnProperty('password')) {
                                                                delete user['password']
                                                            }
                                                        }
                                                        if (coopec instanceof Cooperatives && user instanceof Users) {
                                                            const { id } = coopec.toJSON()
                                                            user = user.toJSON() as any
                                                            if (user !== null) {
                                                                (user as any)['id_cooperative'] = id as number
                                                            }
                                                        }
                                                        transaction.commit()
                                                        return Responder(res, HttpStatusCode.Ok, { token, user })
                                                    } else {
                                                        transaction.rollback()
                                                        return Responder(res, HttpStatusCode.Forbidden, "Your refresh token already expired ! you must login to get a new one !")
                                                    }
                                                })
                                        } else {
                                            transaction.rollback()
                                            return Responder(res, HttpStatusCode.Unauthorized, "You dont have right access please contact admin system !")
                                        }
                                    } else {
                                        transaction.rollback()
                                        return Responder(res, HttpStatusCode.NotAcceptable, "Account not validated !")
                                    }
                                } else {
                                    transaction.rollback()
                                    return Responder(res, HttpStatusCode.Forbidden, "Phone | Email or Password incorrect !")
                                }
                            })
                            .catch(err => {
                                transaction.rollback()
                                return Responder(res, HttpStatusCode.Forbidden, "Phone | Email or Password incorrect !")
                            })
                    } else {
                        transaction.rollback()
                        return Responder(res, HttpStatusCode.Forbidden, "Phone | Email or Password incorrect !")
                    }
                })
                .catch(err => Responder(res, HttpStatusCode.Conflict, err))
        } catch (error) {
            return Responder(res, HttpStatusCode.InternalServerError, error)
        }
    },
    authbank: async (req: Request, res: Response, next: NextFunction) => {
        const { phone, password } = req.body;
        let role = await Roles.findAll({ where: {}, raw: true });
        role = [...role.map(r => r['id']), ...[1, 3, 2, 4, 5] as any];
        // const role = [6]// allowed roles to connect
        if (!phone || !password) return Responder(res, HttpStatusCode.NotAcceptable, "This request must have at least phone and password !")
        try {

            const transaction = await connect.transaction();

            // Associations déjà initialisées dans src/__models/associations.ts
            // Users.belongsToMany(Roles, { through: Hasroles, foreignKey: 'TblEcomUserId', otherKey: 'TblEcomRoleId' });
            // Roles.belongsToMany(Users, { through: Hasroles, foreignKey: 'TblEcomRoleId', otherKey: 'TblEcomUserId' });

            // Use pre-defined associations with proper aliases
            Users.findOne({
                where: {
                    [Op.or]: [
                        { email: phone },
                        { phone: fillphone({ phone }) }
                    ]
                },
                include: [
                    {
                        model: Banks,
                        as: 'bank',
                        required: false,
                    },
                    {
                        model: Roles,
                        required: true,
                        attributes: ['id', 'role']
                    },
                    {
                        model: Provinces,
                        as: 'province',
                        required: false,
                        attributes: ['id', 'province']
                    },
                    {
                        model: Territoires,
                        as: 'territoire',
                        required: false,
                        attributes: ['id', 'territoire']
                    },
                    {
                        model: Villages,
                        as: 'village',
                        required: false,
                        attributes: ['id', 'village']
                    }
                ]
            })
                .then(user => {
                    if (user instanceof Users) {
                        const { password: aspassword, isvalidated, __tbl_ecom_roles } = user.toJSON() as any;
                        const roles = Array.from(__tbl_ecom_roles).map((role: any) => role['id']);
                        comparePWD({
                            hashedtext: aspassword || '',
                            plaintext: password
                        })
                            .then(async verified => {
                                if (verified) {
                                    if (isvalidated === 1) {
                                        if (Array.from(roles).some(r => role.includes(r))) {
                                            const coopResponsable = await Cooperatives.findOne({ where: { id_responsable: (user as any)['id'] } })
                                            Middleware.onSignin({
                                                expiresIn: APP_EXIPRES_IN_ADMIN || '45m',
                                                data: {
                                                    phone: user && user['phone'],
                                                    uuid: user && user['uuid'],
                                                    __id: user && user['id'],
                                                    roles,
                                                    // Coopérative dont l'utilisateur est responsable, signée dans le jeton : les
                                                    // contrôles d'isolation (cooperativeIsolation, cartesmembres...) lisent currentuser.id_cooperative.
                                                    id_cooperative: coopResponsable ? (coopResponsable.toJSON() as any).id : undefined
                                                }
                                            },
                                                async (reject: string, token: string) => {
                                                    if (token) {
                                                        const { id } = (user as any).toJSON() as any || {}
                                                        const coopec = await Cooperatives.findOne({
                                                            where: {
                                                                id_responsable: id
                                                            }
                                                        })
                                                        // user = formatUserModel({ model: user })
                                                        if (user !== null) {
                                                            if (user.hasOwnProperty('isvalidated')) {
                                                                delete user['isvalidated']
                                                            }
                                                            if (user.hasOwnProperty('password')) {
                                                                delete user['password']
                                                            }
                                                        }
                                                        if (coopec instanceof Cooperatives && user instanceof Users) {
                                                            const { id } = coopec.toJSON()
                                                            user = user.toJSON() as any
                                                            if (user !== null) {
                                                                (user as any)['id_cooperative'] = id as number
                                                            }
                                                        }
                                                        transaction.commit()
                                                        return Responder(res, HttpStatusCode.Ok, { token, user })
                                                    } else {
                                                        transaction.rollback()
                                                        return Responder(res, HttpStatusCode.Forbidden, "Your refresh token already expired ! you must login to get a new one !")
                                                    }
                                                })
                                        } else {
                                            transaction.rollback()
                                            return Responder(res, HttpStatusCode.Unauthorized, "You dont have right access please contact admin system !")
                                        }
                                    } else {
                                        transaction.rollback()
                                        return Responder(res, HttpStatusCode.NotAcceptable, "Account not validated !")
                                    }
                                } else {
                                    transaction.rollback()
                                    return Responder(res, HttpStatusCode.Forbidden, "Phone | Email or Password incorrect !")
                                }
                            })
                            .catch(err => {
                                transaction.rollback()
                                return Responder(res, HttpStatusCode.Forbidden, "Phone | Email or Password incorrect !")
                            })
                    } else {
                        transaction.rollback()
                        return Responder(res, HttpStatusCode.Forbidden, "Phone | Email or Password incorrect !")
                    }
                })
                .catch(err => Responder(res, HttpStatusCode.Conflict, err))
        } catch (error) {
            return Responder(res, HttpStatusCode.InternalServerError, error)
        }
    },
    register: async (req: Request, res: Response, next: NextFunction) => {
        // Corps multipart (photos KYC) : champs JSON-stringifiés décodés ici
        // aussi (idempotent), pour les appels directs hors route.
        decoderChampsJSON(req.body)
        const {
          nom, postnom, prenom, email, phone, adresse, idprovince, idterritoire, idvillage,
          // Localisation administrative complète (AdminLocationPicker - POS)
          idpays, idchefferie, idgroupement, adresse_lieu_dit,
          date_naiss, genre, password, avatar, idroles, id_cooperative,
          // KYC Extended fields
          etat_civil, taille_menage, type_piece_identite, numero_piece_identite, zone_delivrance_piece,
          telephone_mobile_money, operateur_mobile_money,
          // Cooperative fields
          annee_adhesion, anciennete_cooperative,
          // Consent fields
          consent_kyc, consent_accepted, consent_at, consent_timestamp, collecteur_agent_id,
          // Parcelles
          parcelles,
          // Computed agricultural profile
          hectare_cultive, culturesPhares, typeAgriculture,
          // Client UUID for offline idempotence
          client_uuid,
          // Agriculteur sans téléphone personnel (voir helper.enrolementmembre.ts)
          a_telephone, lien_proche, lien_proche_autre, nom_proche, telephone_proche
        } = req.body;

        // a_telephone absent (ex. création de compte staff, /user/add) :
        // comportement historique inchangé, considéré "a un téléphone".
        const aTelephone = a_telephone === undefined ? true : (a_telephone === true || a_telephone === 'true' || a_telephone === '1');
        if (id_cooperative) {
            const decisionTelephone = validerDeclarationTelephone({ a_telephone: aTelephone, phone, lien_proche, lien_proche_autre, nom_proche, telephone_proche });
            if (!decisionTelephone.autorise) return Responder(res, HttpStatusCode.NotAcceptable, decisionTelephone.motif_rejet);
        }

        // SECURITY: idroles used to be forwarded straight to
        // Services.addRoleToUser with no check on the CALLER's own roles,
        // so any authenticated user (any role) could create an account -
        // or attach a role to one - with idroles:[1] and mint themselves
        // a super_admin. /user/register and /user/add both use this handler.
        const { currentuser } = req as any;
        const callerRoles: number[] = currentuser?.roles || [];
        const requestedRoles: number[] = Array.isArray(idroles)
            ? idroles.map((r: any) => parseInt(r))
            : (idroles !== undefined && idroles !== null ? [parseInt(idroles)] : []);

        if (requestedRoles.some(r => [1, 2].includes(r)) && !callerRoles.includes(1)) {
            return Responder(res, HttpStatusCode.Forbidden, "Seul un super-administrateur peut attribuer le rôle super_admin ou admin.");
        }
        if (requestedRoles.length > 0 && !callerRoles.some(r => [1, 2, 3].includes(r))) {
            return Responder(res, HttpStatusCode.Forbidden, "Vous n'avez pas le droit de créer un compte avec ce rôle.");
        }

        // Photos KYC (multipart) : format contrôlé AVANT toute écriture.
        const fichiers: any = (req as any).files || {}
        const erreurPhoto = validerPhotoKyc(fichiers.photo_kyc, 'Photo KYC') || validerPhotoKyc(fichiers.photo_carte_identite, "Photo de la carte d'identité")
        if (erreurPhoto) return Responder(res, HttpStatusCode.NotAcceptable, erreurPhoto)
        const televerser = async (champ: string): Promise<string | undefined> => {
            if (!fichiers[champ]) return undefined
            if (Array.isArray(fichiers[champ])) fichiers[champ] = fichiers[champ][0]
            const { code, data } = await Services.uploadfile({ inputs: { file: req, saveas: 'as_kyc', type: champ } })
            if (code !== 200) throw new Error(`Échec du téléversement : ${champ}`)
            return data.fullpath
        }
        let cheminPhotoKyc: string | undefined
        let cheminPhotoCarte: string | undefined
        try {
            cheminPhotoKyc = await televerser('photo_kyc')
            cheminPhotoCarte = await televerser('photo_carte_identite')
        } catch (e) {
            return Responder(res, HttpStatusCode.InternalServerError, "Impossible d'enregistrer les photos KYC, réessayez.")
        }
        const entierOuUndefined = (v: any) => (v === undefined || v === null || v === '' ? undefined : parseInt(v))

        const transaction = await connect.transaction();

        try {
            // Enrôlement membre (id_cooperative fourni) : code PIN aléatoire
            // (jamais le mot de passe envoyé par le client) - voir
            // helper.enrolementmembre.ts. Hors enrôlement (ex. compte
            // staff via /user/add) : comportement historique inchangé.
            const pinGenere = id_cooperative ? randomLongNumber({ length: 4 }) : undefined;
            const identifiantConnexion = pinGenere || password;
            const pwd = await hashPWD({ plaintext: identifiantConnexion })
            const uuid = uuidv4();

            // Adresse @kivugreen.cd générée UNIQUEMENT si aucun email fourni
            // (remplace l'ancien repli sur le numéro de téléphone comme
            // "email", qui empêchait aussi tout agriculteur sans téléphone
            // d'avoir le moindre identifiant). Boucle d'unicité réelle : un
            // même telephone_proche partagé entre plusieurs membres d'une
            // famille ne doit jamais produire deux fois le même identifiant.
            let emailFinal = email;
            if (!emailFinal) {
                for (let tentative = 0; tentative < 5; tentative++) {
                    const candidat = construireEmailKivugreenCandidat({ prenom, nom, tentative });
                    const existant = await Users.findOne({ where: { email: candidat }, transaction });
                    if (!existant) { emailFinal = candidat; break; }
                }
                if (!emailFinal) emailFinal = construireEmailKivugreenCandidat({ prenom, nom, tentative: Date.now() });
            }

            Users.create({
                uuid,
                nom: capitalizeWords({ text: nom }),
                postnom: capitalizeWords({ text: postnom }),
                prenom: prenom ? capitalizeWords({ text: prenom }) : APP_ESCAPESTRING,
                email: emailFinal,
                // a_telephone=false : jamais telephone_proche ici (il peut être
                // PARTAGÉ entre plusieurs membres - romprait l'unicité de `phone`).
                phone: aTelephone && phone ? fillphone({ phone }) : undefined,
                a_telephone: aTelephone,
                lien_proche: !aTelephone ? lien_proche : undefined,
                lien_proche_autre: !aTelephone ? (lien_proche_autre || undefined) : undefined,
                nom_proche: !aTelephone ? nom_proche : undefined,
                telephone_proche: !aTelephone ? fillphone({ phone: telephone_proche }) : undefined,
                idprovince: entierOuUndefined(idprovince),
                idterritoire: entierOuUndefined(idterritoire),
                idvillage: entierOuUndefined(idvillage),
                idpays: entierOuUndefined(idpays),
                idchefferie: entierOuUndefined(idchefferie),
                idgroupement: entierOuUndefined(idgroupement),
                adresse_lieu_dit: (typeof adresse_lieu_dit === 'string' && adresse_lieu_dit.trim()) || adresse || undefined,
                date_naiss,
                sexe: genre,
                password: pwd,
                isvalidated: 1,
                // Multi-appartenance (voir helper.multiappartenance.ts) :
                // coopérative principale fixée une seule fois ici, à la
                // création du compte - jamais réécrite ensuite par un
                // rattachement secondaire (controller.members.ts attacher()).
                cooperative_principale_id: id_cooperative || undefined,
                // KYC Extended fields
                etat_civil,
                taille_menage: taille_menage || 1,
                type_piece_identite,
                numero_piece_identite,
                zone_delivrance_piece,
                telephone_mobile_money,
                operateur_mobile_money,
                // Cooperative fields
                annee_adhesion,
                anciennete_cooperative: anciennete_cooperative || 0,
                // Consent fields
                consent_kyc: estVrai(consent_kyc),
                consent_accepted: estVrai(consent_accepted),
                consent_at: consent_at ? new Date(consent_at) : undefined,
                consent_timestamp: consent_timestamp ? new Date(consent_timestamp) : undefined,
                collecteur_agent_id: entierOuUndefined(collecteur_agent_id),
                // Agricultural profile (computed)
                hectare_cultive: hectare_cultive || 0,
                culturesPhares: culturesPhares || [],
                typeAgriculture: typeAgriculture || [],
                // Client UUID for offline idempotence
                client_uuid,
            }, { transaction })
                .then(async user => {
                    if (user instanceof Users) {

                        user = user?.toJSON();
                        delete user['password'];
                        delete user['idprovince'];
                        delete user['idterritoire'];
                        delete user['idvillage'];
                        delete user['isvalidated'];
                        const { id } = user as any

                        // Notification SMS de création de compte (PIN
                        // aléatoire + identifiant @kivugreen.cd) - envoyée au
                        // numéro personnel si a_telephone, sinon à
                        // telephone_proche (voir helper.enrolementmembre.ts).
                        if (pinGenere) {
                            const numeroNotification = aTelephone ? phone : telephone_proche;
                            if (numeroNotification) {
                                Services.onSendSMS({
                                    is_flash: false,
                                    to: fillphone({ phone: numeroNotification }),
                                    content: construireMessageCreationCompte({ nom: capitalizeWords({ text: nom }), identifiant: emailFinal, pin: pinGenere }),
                                })
                                    .then(() => { })
                                    .catch(() => { })
                            }
                        }

                        // Photos KYC : stockées dans Extras (dossier KYC du membre).
                        if (cheminPhotoKyc || cheminPhotoCarte) {
                            try {
                                await Extras.create({ id_user: id, photo_kyc: cheminPhotoKyc, photo_carte_identite: cheminPhotoCarte } as any, { transaction })
                            } catch (e) {
                                await transaction.rollback()
                                return Responder(res, HttpStatusCode.InternalServerError, "Impossible d'enregistrer le dossier KYC du membre.")
                            }
                        }

                        // Create parcelles if provided
                        if (parcelles && Array.isArray(parcelles) && parcelles.length > 0) {
                            // Surface : calculée ici depuis le contour GPS quand il
                            // existe (helper.parcellesgeo.ts), jamais celle du téléphone.
                            const preparees = parcelles.map((p: any, index: number) => preparerParcelle(p, id, index));
                            const invalide = preparees.find((x) => x.erreur);
                            if (invalide) {
                                await transaction.rollback()
                                return Responder(res, HttpStatusCode.NotAcceptable, invalide.erreur)
                            }
                            try {
                                const parcelleData = parcelles.map((p, index) => ({
                                    ...preparees[index].champs!,
                                    adresse: p.adresse || '',
                                    culture: p.culture || '',
                                    culture_libre: p.culture_libre || '',
                                    gps_accuracy: p.gps_accuracy ? parseFloat(p.gps_accuracy) : undefined,
                                    gps_captured_at: p.gps_captured_at ? new Date(p.gps_captured_at) : undefined,
                                    type_agriculture: p.type_agriculture || '',
                                    rendement_observe: p.rendement_observe ? parseFloat(p.rendement_observe) : undefined,
                                    unite_rendement: p.unite_rendement || 'kg/ha',
                                    tenure_fonciere: p.tenure_fonciere || '',
                                    campagne: p.campagne || '',
                                    annee: p.annee ? parseInt(p.annee) : new Date().getFullYear(),
                                    statut: p.statut || 'active',
                                    observations: p.observations || '',
                                    id_user: id,
                                    id_cooperative: id_cooperative,
                                    idprovince: p.idprovince || idprovince,
                                    idterritoire: p.idterritoire || idterritoire,
                                    idvillage: p.idvillage_parcelle || idvillage,
                                    client_uuid: p.client_uuid,
                                }));
                                await Parcelles.bulkCreate(parcelleData, { transaction });
                            } catch (parcelleError) {
                                // Jamais de membre créé sans ses parcelles : on annule tout.
                                console.error('Error creating parcelles:', parcelleError);
                                await transaction.rollback()
                                return Responder(res, HttpStatusCode.NotAcceptable, "Les parcelles n'ont pas pu être enregistrées : vérifiez superficie, culture et coordonnées, puis réessayez.")
                            }
                        }

                        Services.addRoleToUser({
                            inputs: {
                                idroles,
                                iduser: id
                            },
                            transaction,
                            cb: async (err: any, done: any) => {
                                if (done) {
                                    const { code } = done;
                                    if (code === 200) {
                                        if (email) {
                                            let chaine = JSON.stringify({
                                                email: email,
                                                phone: user['phone'],
                                            })
                                        }

                                        if (id_cooperative) {
                                            const coop = await Cooperatives.findOne({
                                                where: {
                                                    id: id_cooperative
                                                }
                                            })
                                            if (coop instanceof Cooperatives) {
                                                const { cooperative, id: asid_cooperative } = coop
                                                Services.onGenerateCardMember({
                                                    id_cooperative: id_cooperative,
                                                    id_user: id
                                                })
                                                    .then(async ({ code, message, data }) => {
                                                        log("Generated card is =======> ", data)
                                                        if (code === 200) {
                                                            // log("Generated card is =======> ", code, "=======", data)

                                                            const { card, expiresInString, expiresInUnix } = data

                                                            Services.addMemberToCoopec({
                                                                inputs: {
                                                                    idcooperative: parseInt(id_cooperative),
                                                                    idmember: id,
                                                                    card,
                                                                    expiresIn: expiresInString,
                                                                    expiresInUnix: expiresInUnix.toString(),
                                                                    // Première inscription : toujours la coopérative
                                                                    // principale (voir helper.multiappartenance.ts).
                                                                    est_principale: true,
                                                                    date_adhesion: new Date(),
                                                                },
                                                                transaction: transaction,
                                                                cb: async (err: any, done: any) => {
                                                                    log("Added member card is =======> ", code, "=======", done)
                                                                    if (done) {
                                                                        const { code, message, data } = done;
                                                                        if (code === 200) {
                                                                            Services.onSendSMS({
                                                                                to: fillphone({ phone: aTelephone ? phone : telephone_proche }),
                                                                                is_flash: false,
                                                                                content: `Bonjour ${nom}, votre enregistrement dans la coopérative ${cooperative} en date du ${now({ options: {} })} a réussi, votre carte de membre sera expiré le ${expiresInString.toString()}`
                                                                            })
                                                                                .then(m => {
                                                                                    // transaction.commit()
                                                                                    // return Responder(res, HttpStatusCode.Ok, user)
                                                                                })
                                                                                .catch(e => {
                                                                                    // transaction.rollback()
                                                                                    // log(data)
                                                                                    // return Responder(res, HttpStatusCode.InternalServerError, "Error on initializing members table !")
                                                                                })
                                                                            await transaction.commit()
                                                                            return Responder(res, HttpStatusCode.Ok, user)

                                                                        } else {
                                                                            await transaction.rollback()
                                                                            log(data)
                                                                            return Responder(res, HttpStatusCode.InternalServerError, "Error on initializing members table !")
                                                                        }
                                                                    } else {
                                                                        await transaction.rollback()
                                                                        log(done)
                                                                        return Responder(res, HttpStatusCode.InternalServerError, "Error on initializing members table ! ===")
                                                                    }
                                                                }
                                                            })

                                                        } else {
                                                            await transaction.rollback()
                                                            return Responder(res, HttpStatusCode.BadRequest, `The request can not be proceded cause the card can not be initialized !`)
                                                        }
                                                    })
                                                    .catch(async err => {
                                                        await transaction.rollback()
                                                        return Responder(res, HttpStatusCode.InternalServerError, err.toString())
                                                    })
                                            } else {
                                                log(coop)
                                                await transaction.rollback();
                                                return Responder(res, HttpStatusCode.NotFound, `The coopec with ID: XXXX:${id_cooperative} was not found !`)
                                            }
                                        } else {
                                            Services.onSendSMS({
                                                is_flash: false,
                                                to: fillphone({ phone }),
                                                content: `Bonjour ${capitalizeWords({ text: nom })} votre compte a été crée avec succès. Ceci est votre mot de passe par défaut ${password}`,
                                            })
                                                .then(sms => {})
                                                .catch(er => {})
                                            await transaction.commit()
                                            return Responder(res, HttpStatusCode.Created, user)
                                        }
                                    } else {
                                        await transaction.rollback()
                                        return Responder(res, HttpStatusCode.InternalServerError, "Role not initialized correctly !")
                                    }
                                } else {
                                    await transaction.rollback()
                                    return Responder(res, HttpStatusCode.InternalServerError, "Role not initialized correctly !")
                                }
                            }
                        })
                    } else {
                        await transaction.rollback()
                        return Responder(res, HttpStatusCode.BadRequest, user)
                    }
                })
                .catch(async err => {
                    await transaction.rollback()
                    const { name, errors = ["Une erreur inconnue vient de se produire !"] } = err;
                    const { message } = errors[0] || "Une erreur inconnue vient de se produire !";
                    return Responder(res, HttpStatusCode.Conflict, { name, error: message })
                })
        } catch (error) {
            await transaction.rollback()
            return Responder(res, HttpStatusCode.InternalServerError, error)
        }
    },
    validate: async (req: Request, res: Response, next: NextFunction) => {
        let { iduser } = req.params;
        if (!iduser) return Responder(res, HttpStatusCode.NotAcceptable, "This request must have at least iduser as paramter !")

        // SECURITY: no role check previously - any authenticated user
        // (any role) could approve/activate any pending account, bypassing
        // the intended admin-approval gate.
        const { currentuser } = req as any;
        const callerRoles: number[] = currentuser?.roles || [];
        if (!callerRoles.some(r => [1, 2, 3].includes(r))) {
            return Responder(res, HttpStatusCode.Forbidden, "Seuls les administrateurs peuvent valider un compte.");
        }
        try {
            const transaction = await connect.transaction();

            // Associations déjà initialisées dans src/__models/associations.ts
            // Users.belongsToMany(Roles, { through: Hasroles, foreignKey: 'TblEcomUserId', otherKey: 'TblEcomRoleId' });
            // Roles.belongsToMany(Users, { through: Hasroles, foreignKey: 'TblEcomRoleId', otherKey: 'TblEcomUserId' });

            Provinces.hasOne(Users, { foreignKey: "id" });
            Users.belongsTo(Provinces, { foreignKey: "idprovince" });

            Territoires.hasOne(Users, { foreignKey: "id" });
            Users.belongsTo(Territoires, { foreignKey: "idterritoire" });

            Villages.hasOne(Users, { foreignKey: "id" });
            Users.belongsTo(Villages, { foreignKey: "idvillage" });

            Users.findOne({
                where: {
                    [Op.or]: [
                        { id: parseInt(iduser) },
                        { uuid: iduser }
                    ]
                },
                attributes: {
                    exclude: ['password', 'pin_hash', 'isvalidated', 'idprovince', 'idterritoire', 'idvillage']
                },
                include: [
                    {
                        model: Roles,
                        required: true,
                        attributes: ['id', 'role']
                    },
                    {
                        model: Provinces,
                        required: false,
                        attributes: ['id', 'province']
                    },
                    {
                        model: Territoires,
                        required: false,
                        attributes: ['id', 'territoire']
                    },
                    {
                        model: Villages,
                        required: false,
                        attributes: ['id', 'village']
                    }
                ]
            })
                .then(user => {
                    if (user instanceof Users) {
                        const userData = user?.toJSON();
                        const phone: string = userData?.phone || '';
                        const nom: string = userData?.nom || '';
                        const isvalidated = userData?.isvalidated;
                        if (isvalidated !== 1) {
                            user.update({
                                isvalidated: 1
                            })
                                .then(U => {
                                    Services.onSendSMS({
                                        to: fillphone({ phone }),
                                        content: `Bonjour ${capitalizeWords({ text: nom })} votre compte a été validé avec succès; vous pouvez maintenant acceder à la plateforme de ${APP_NAME}`,
                                        is_flash: false
                                    })
                                    transaction.commit()
                                    return Responder(res, HttpStatusCode.Ok, user)
                                })
                        } else {
                            transaction.rollback()
                            return Responder(res, HttpStatusCode.Conflict, "Account is still validated !")
                        }
                    } else {
                        transaction.rollback()
                        return Responder(res, HttpStatusCode.NotFound, "User not found in the list of users !")
                    }
                })
        } catch (error) {
            return Responder(res, HttpStatusCode.InternalServerError, error)
        }
    },
    profile: async (req: Request, res: Response, next: NextFunction) => {
        let { iduser } = req.params;
        if (!iduser) return Responder(res, HttpStatusCode.NotAcceptable, "This request must have at least iduser as paramter !")
        try {
            const transaction = await connect.transaction();

            // Associations déjà initialisées dans src/__models/associations.ts
            // Users.belongsToMany(Roles, { through: Hasroles, foreignKey: 'TblEcomUserId', otherKey: 'TblEcomRoleId' });
            // Roles.belongsToMany(Users, { through: Hasroles, foreignKey: 'TblEcomRoleId', otherKey: 'TblEcomUserId' });

            Provinces.hasOne(Users, { foreignKey: "id" });
            Users.belongsTo(Provinces, { foreignKey: "idprovince" });

            Territoires.hasOne(Users, { foreignKey: "id" });
            Users.belongsTo(Territoires, { foreignKey: "idterritoire" });

            Villages.hasOne(Users, { foreignKey: "id" });
            Users.belongsTo(Villages, { foreignKey: "idvillage" });

            Users.hasOne(Hasmembers, {foreignKey: "TblEcomUserId"})
            Hasmembers.belongsTo(Cooperatives, {foreignKey: "TblEcomCooperativeId", targetKey: "id"})

            Users.findOne({
                subQuery: false,
                where: {
                    [Op.or]: [
                        { id: (iduser) },
                        { uuid: iduser }
                    ]
                },
                attributes: {
                    exclude: ['password', 'pin_hash', 'isvalidated', 'idprovince', 'idterritoire', 'idvillage']
                },
                include: [
                    {
                        model: Roles,
                        required: true,
                        attributes: ['id', 'role']
                    },
                    {
                        model: Hasmembers,
                        required: false,
                        attributes: ['id', 'carte', 'date_expiration', 'TblEcomUserId'],
                        include: [
                            {
                                model: Cooperatives,
                                required: true,
                                attributes: ['id', 'cooperative', 'sigle', 'adresse', 'phone', 'email', 'num_enregistrement']
                            }
                        ]
                    },
                    {
                        model: Provinces,
                        required: false,
                        attributes: ['id', 'province']
                    },
                    {
                        model: Territoires,
                        required: false,
                        attributes: ['id', 'territoire']
                    },
                    {
                        model: Villages,
                        required: false,
                        attributes: ['id', 'village']
                    },
                    {
                        // Photo KYC du profil agriculteur (dossier Extras)
                        model: Extras,
                        as: 'extra',
                        required: false,
                        attributes: ['photo_kyc', 'photo_carte_identite']
                    }
                ]
            })
                .then(user => {
                    if (user instanceof Users) {
                        const { password: aspassword, isvalidated, phone, date_naiss, nom } = user?.toJSON()
                        if (isvalidated !== 1) {
                            transaction.commit()
                            return Responder(res, HttpStatusCode.Ok, user)
                        } else {
                            transaction.rollback()
                            return Responder(res, HttpStatusCode.NotFound, {})
                        }
                    } else {
                        transaction.rollback()
                        return Responder(res, HttpStatusCode.NotFound, "User not found in the list of users !")
                    }
                })
        } catch (error) {
            return Responder(res, HttpStatusCode.InternalServerError, error)
        }
    },
    list: async (req: Request, res: Response, next: NextFunction) => {
        try {
            const transaction = await connect.transaction();

            // Associations déjà initialisées dans src/__models/associations.ts
            // Users.belongsToMany(Roles, { through: Hasroles, foreignKey: 'TblEcomUserId', otherKey: 'TblEcomRoleId' });
            // Roles.belongsToMany(Users, { through: Hasroles, foreignKey: 'TblEcomRoleId', otherKey: 'TblEcomUserId' });

            Provinces.hasOne(Users, { foreignKey: "id" });
            Users.belongsTo(Provinces, { foreignKey: "idprovince" });

            Territoires.hasOne(Users, { foreignKey: "id" });
            Users.belongsTo(Territoires, { foreignKey: "idterritoire" });

            Villages.hasOne(Users, { foreignKey: "id" });
            Users.belongsTo(Villages, { foreignKey: "idvillage" });

            Users.findAll({
                where: {
                    // isvalidated: 1
                },
                attributes: {
                    // Jamais de mot de passe ni d'empreinte de PIN ; isvalidated affiché par l'admin.
                    exclude: ['password', 'pin_hash', 'idprovince', 'idterritoire', 'idvillage']
                },
                include: [
                    {
                        model: Roles,
                        required: true,
                        attributes: ['id', 'role'],
                    },
                    {
                        model: Provinces,
                        required: false,
                        attributes: ['id', 'province']
                    },
                    {
                        model: Territoires,
                        required: false,
                        attributes: ['id', 'territoire']
                    },
                    {
                        model: Villages,
                        required: false,
                        attributes: ['id', 'village']
                    }
                ]
            })
                .then((users: any[]) => {
                    return Responder(res, HttpStatusCode.Ok, { count: users.length, rows: users })
                    // transaction.commit()
                    // users = Array.from(users).map(user => {
                    //     const rawUser = user.get({ plain: true });
                    //     const { __tbl_ecom_roles: asroles } = rawUser;
                    //     const roles = Array.from(asroles || []).map((r: any) => ({
                    //         id_role: r.id,
                    //         role: r.role,
                    //     }));

                    //     return {
                    //         ...rawUser,
                    //         __tbl_ecom_roles: roles,
                    //     };
                    // });
                    // return Responder(res, HttpStatusCode.Ok, { count: users.length, rows: users })
                })
                .catch(err => {
                    log(err)
                    return Responder(res, HttpStatusCode.InternalServerError, err)
                })
        } catch (error) {
            return Responder(res, HttpStatusCode.InternalServerError, error)
        }
    },
    listbyname: async (req: Request, res: Response, next: NextFunction) => {
        const { name: idrole } = req.params
        if (!idrole) return Responder(res, HttpStatusCode.NotAcceptable, "THis request must have at least name as param !")
        try {
            const transaction = await connect.transaction();

            // Associations déjà initialisées dans src/__models/associations.ts
            // Users.belongsToMany(Roles, { through: Hasroles, foreignKey: 'TblEcomUserId', otherKey: 'TblEcomRoleId' });
            // Roles.belongsToMany(Users, { through: Hasroles, foreignKey: 'TblEcomRoleId', otherKey: 'TblEcomUserId' });

            Provinces.hasOne(Users, { foreignKey: "id" });
            Users.belongsTo(Provinces, { foreignKey: "idprovince" });

            Territoires.hasOne(Users, { foreignKey: "id" });
            Users.belongsTo(Territoires, { foreignKey: "idterritoire" });

            Villages.hasOne(Users, { foreignKey: "id" });
            Users.belongsTo(Villages, { foreignKey: "idvillage" });

            Users.findAll({
                order: [
                    ['id', 'DESC']
                ],
                where: {
                    [Op.or]: [
                        {
                            nom: {
                                [Op.like]: `%${idrole}%`
                            }
                        },
                        {
                            postnom: {
                                [Op.like]: `%${idrole}%`
                            }
                        },
                        {
                            prenom: {
                                [Op.like]: `%${idrole}%`
                            }
                        },
                        {
                            phone: {
                                [Op.like]: `%${idrole}%`
                            }
                        },
                    ],
                    isvalidated: 1
                },
                attributes: {
                    exclude: ['password', 'pin_hash', 'isvalidated', 'idprovince', 'idterritoire', 'idvillage']
                },
                include: [
                    {
                        model: Roles,
                        required: true,
                        attributes: ['id', 'role']
                    },
                    {
                        model: Provinces,
                        required: false,
                        attributes: ['id', 'province']
                    },
                    {
                        model: Territoires,
                        required: false,
                        attributes: ['id', 'territoire']
                    },
                    {
                        model: Villages,
                        required: false,
                        attributes: ['id', 'village']
                    }
                ]
            })
                .then(user => {
                    transaction.commit()
                    return Responder(res, HttpStatusCode.Ok, { count: user.length, rows: user })
                })
        } catch (error) {
            return Responder(res, HttpStatusCode.InternalServerError, error)
        }
    },
    listbyrole: async (req: Request, res: Response, next: NextFunction) => {
        const { idrole } = req.params
        if (!idrole) return Responder(res, HttpStatusCode.NotAcceptable, "THis request must have at least idrole as param !")
        try {
            const transaction = await connect.transaction();

            // Associations déjà initialisées dans src/__models/associations.ts
            // Users.belongsToMany(Roles, { through: Hasroles, foreignKey: 'TblEcomUserId', otherKey: 'TblEcomRoleId' });
            // Roles.belongsToMany(Users, { through: Hasroles, foreignKey: 'TblEcomRoleId', otherKey: 'TblEcomUserId' });

            Provinces.hasOne(Users, { foreignKey: "id" });
            Users.belongsTo(Provinces, { foreignKey: "idprovince" });

            Territoires.hasOne(Users, { foreignKey: "id" });
            Users.belongsTo(Territoires, { foreignKey: "idterritoire" });

            Villages.hasOne(Users, { foreignKey: "id" });
            Users.belongsTo(Villages, { foreignKey: "idvillage" });

            Users.findAll({
                order: [
                    ['id', 'DESC']
                ],
                where: {
                    isvalidated: 1
                },
                attributes: {
                    exclude: ['password', 'pin_hash', 'isvalidated', 'idprovince', 'idterritoire', 'idvillage']
                },
                include: [
                    {
                        model: Roles,
                        required: true,
                        attributes: ['id', 'role'],
                        where: {
                            id: parseInt(idrole)
                        }
                    },
                    {
                        model: Provinces,
                        required: false,
                        attributes: ['id', 'province']
                    },
                    {
                        model: Territoires,
                        required: false,
                        attributes: ['id', 'territoire']
                    },
                    {
                        model: Villages,
                        required: false,
                        attributes: ['id', 'village']
                    }
                ]
            })
                .then(user => {
                    transaction.commit()
                    return Responder(res, HttpStatusCode.Ok, { count: user.length, rows: user })
                })
        } catch (error) {
            return Responder(res, HttpStatusCode.InternalServerError, error)
        }
    },
    verify: async (req: Request, res: Response, next: NextFunction) => {
        const { id_user, verification_code } = req.body
        if (!id_user || !verification_code) return Responder(res, HttpStatusCode.NotAcceptable, "This request must have at least !id_user || !verification_code")
        try {
            Users.hasOne(Extras, { foreignKey: "id_user" })

            // Associations déjà initialisées dans src/__models/associations.ts
            // Users.belongsToMany(Roles, { through: Hasroles, foreignKey: 'TblEcomUserId', otherKey: 'TblEcomRoleId' });
            // Roles.belongsToMany(Users, { through: Hasroles, foreignKey: 'TblEcomRoleId', otherKey: 'TblEcomUserId' });

            Users.findOne({
                include: [
                    {
                        model: Extras,
                        required: true
                    },
                    {
                        model: Roles,
                        required: true,
                        attributes: ['id', 'role']
                    },
                ],
                attributes: {
                    exclude: ['password']
                },
                where: {
                    [Op.or]: [
                        { id: parseInt(id_user) },
                        { phone: fillphone({ phone: id_user }) },
                        { uuid: id_user }
                    ]
                }
            })
                .then(user => {
                    if (user instanceof Users) {
                        const { isvalidated, __tbl_ecom_extra, phone: asphone, uuid, id, __tbl_ecom_roles } = user.toJSON() as any
                        if (1) { // isvalidated === 0
                            const { verification } = __tbl_ecom_extra;
                            const roles = Array.from(__tbl_ecom_roles).map((role: any) => role['id']);

                            if (String(verification_code).trim() === String(verification).toString()) {
                                user.update({
                                    isvalidated: 1
                                })
                                    .then(U => {
                                        Middleware.onSignin({
                                            expiresIn: APP_EXIPRES_IN_ADMIN || '45m',
                                            data: {
                                                phone: asphone || (user && user['phone']),
                                                uuid: uuid || (user && user['uuid']),
                                                __id: id || (user && user['id']),
                                                roles
                                            }
                                        },
                                            (reject: string, token: string) => {
                                                if (token) {
                                                    // user = formatUserModel({ model: user })
                                                    if (user !== null) {
                                                        if (user.hasOwnProperty('isvalidated')) {
                                                            delete user['isvalidated']
                                                        }
                                                        if (user.hasOwnProperty('password')) {
                                                            delete user['password']
                                                        }
                                                    }
                                                    // transaction.commit()
                                                    return Responder(res, HttpStatusCode.Ok, { token, user })
                                                } else {
                                                    // transaction.rollback()
                                                    return Responder(res, HttpStatusCode.Forbidden, "Your refresh token already expired ! you must login to get a new one !")
                                                }
                                            })
                                        // return Responder(res, HttpStatusCode.Ok, user)
                                    })
                                    .catch(Err => {
                                        return Responder(res, HttpStatusCode.BadRequest, Err)
                                    })
                            } else {
                                return Responder(res, HttpStatusCode.Forbidden, `Wrong code was used --- ${verification_code}`)
                            }
                        } else {
                            return Responder(res, HttpStatusCode.Conflict, "User is still verified !")
                        }
                    } else {
                        return Responder(res, HttpStatusCode.NotFound, "Record not found in Users ---list")
                    }
                })
        } catch (error) {
            return Responder(res, HttpStatusCode.InternalServerError, error)
        }
    },
    resendcode: async (req: Request, res: Response, next: NextFunction) => {
        const { id_user, verification_code } = req.body
        if (!id_user) return Responder(res, HttpStatusCode.NotAcceptable, "This request must have at least !id_user")
        try {
            Users.hasOne(Extras, { foreignKey: "id_user" })
            Users.findOne({
                include: [
                    {
                        model: Extras,
                        required: true
                    }
                ],
                attributes: {
                    exclude: ['password']
                },
                where: {
                    [Op.or]: [
                        { id: parseInt(id_user) },
                        { phone: fillphone({ phone: id_user }) },
                        { uuid: id_user }
                    ]
                }
            })
                .then(user => {
                    if (user instanceof Users) {
                        const { isvalidated, __tbl_ecom_extra, phone, nom } = user.toJSON() as any
                        if (1) { // isvalidated === 0
                            const { verification } = __tbl_ecom_extra;
                            const code_ = verification || randomLongNumber({ length: 6 })
                            Services.onSendSMS({
                                is_flash: false,
                                to: fillphone({ phone }),
                                content: `Bonjour ${capitalizeWords({ text: nom })} votre compte a été crée avec succès. Ceci est votre code de vérirification ${code_}`,
                            })
                                .then(suc => {
                                    return Responder(res, HttpStatusCode.Ok, `New Verification code was sent to ${phone} user`)
                                })
                                .catch(err => {
                                    return Responder(res, HttpStatusCode.InternalServerError, err)
                                })
                        } else {
                            return Responder(res, HttpStatusCode.Conflict, "User is still verified !")
                        }
                    } else {
                        return Responder(res, HttpStatusCode.NotFound, "Record not found in Users ---list")
                    }
                })
        } catch (error) {
            return Responder(res, HttpStatusCode.InternalServerError, error)
        }
    },
    update: async (req: Request, res: Response, next: NextFunction) => {
        const { iduser } = req.params
        if (!iduser) return Responder(res, HttpStatusCode.NotAcceptable, "This request must have at least iduser as param !")
        if (Object.keys(req.body).length <= 0) return Responder(res, HttpStatusCode.NotAcceptable, "The should not be empty")

        // SECURITY: this had no ownership/role check at all - any
        // authenticated user (any role) could edit ANY other user's
        // profile just by changing :iduser (IDOR). Only the account owner,
        // or a super_admin/admin acting on an EQUAL-OR-LOWER privilege
        // account, may update it. manager (role 3) keeps activation rights
        // via validate() only - it is NOT in canManageOthers here, so it
        // cannot edit other users' fields (nor their roles - roles aren't
        // even a Users column, they live in Hasroles and are only ever
        // touched via Services.addRoleToUser, which has its own guard).
        const { currentuser } = req as any;
        const callerRoles: number[] = currentuser?.roles || [];
        const isSelf = parseInt(iduser) === currentuser?.__id;
        const canManageOthers = callerRoles.some(r => [1, 2].includes(r));
        if (!isSelf && !canManageOthers) {
            return Responder(res, HttpStatusCode.Forbidden, "Vous ne pouvez modifier que votre propre compte.");
        }

        if (req.body.hasOwnProperty("password")) delete req.body.password;
        if (req.body.hasOwnProperty("phone")) req.body.phone = fillphone({ phone: req.body.phone as string })
        const _ = req.body as any;
        delete _['password'];
        delete _['avatar'];
        try {
            Users.findOne({
                where: {
                    id: parseInt(iduser)
                },
                include: [{ model: Roles, required: false, attributes: ['id'] }]
            })
                .then(U => {
                    if (U instanceof Users) {
                        if (!isSelf) {
                            const targetRoles = ((U.toJSON() as any).__tbl_ecom_roles || []).map((r: any) => r.id);
                            // Hierarchy: a caller cannot act on an account with a STRICTLY
                            // higher privilege level than their own best role (lower role id = higher privilege).
                            if (highestPrivilegeLevel(callerRoles) > highestPrivilegeLevel(targetRoles)) {
                                return Responder(res, HttpStatusCode.Forbidden, "Vous ne pouvez pas modifier un compte de niveau supérieur au vôtre.");
                            }
                        }
                        U.update({
                            ..._
                        })
                        return Responder(res, HttpStatusCode.Ok, U)
                    } else {
                        return Responder(res, HttpStatusCode.NotFound, U)
                    }
                })
                .catch(err => Responder(res, HttpStatusCode.InternalServerError, err))
        } catch (error) {
            return Responder(res, HttpStatusCode.InternalServerError, error)
        }
    },
    delete: async (req: Request, res: Response, next: NextFunction) => {
        const { iduser } = req.params;
        const transaction = null //await connect.transaction();

        // SECURITY: same IDOR as update() - no check at all previously,
        // so any authenticated user (any role) could delete ANY other
        // account, including a super_admin's. Same rule as update(): self,
        // or super_admin/admin acting on an equal-or-lower privilege
        // account. manager (role 3) is intentionally excluded - it only
        // gets activation rights via validate().
        const { currentuser } = req as any;
        const callerRoles: number[] = currentuser?.roles || [];
        const isSelf = parseInt(iduser) === currentuser?.__id;
        const canManageOthers = callerRoles.some(r => [1, 2].includes(r));
        if (!isSelf && !canManageOthers) {
            return Responder(res, HttpStatusCode.Forbidden, "Vous ne pouvez supprimer que votre propre compte.");
        }

        try {
            const user = await Users.findOne({
                include: [{ model: Roles, required: false, attributes: ['id'] }],
                where: {
                    id: parseInt(iduser)
                },
                transaction
            });

            if (user instanceof Users) {
                const targetJson = user.toJSON() as any;
                const { id } = targetJson;
                if (!isSelf) {
                    const targetRoles = (targetJson.__tbl_ecom_roles || []).map((r: any) => r.id);
                    if (highestPrivilegeLevel(callerRoles) > highestPrivilegeLevel(targetRoles)) {
                        return Responder(res, HttpStatusCode.Forbidden, "Vous ne pouvez pas supprimer un compte de niveau supérieur au vôtre.");
                    }
                }
                await Hasroles.destroy({
                    transaction,
                    where: {
                        TblEcomUserId: id
                    }
                })
                    .then(D => {
                        Hasmembers.destroy({
                            transaction,
                            where: {
                                TblEcomUserId: id
                            }
                        })
                            .then(DD => {
                                Extras.destroy({
                                    transaction,
                                    where: {
                                        id_user: id
                                    }
                                })
                                    .then(DDD => {
                                        user.destroy()
                                            .then(DDDD => {
                                                // transaction.commit()
                                                return Responder(res, HttpStatusCode.Ok, `The user with id ${iduser} was successfuly deleted`)
                                            })
                                    })
                                    .catch(Err => {
                                        // transaction.rollback()
                                        return Responder(res, HttpStatusCode.InternalServerError, Err)
                                    })
                            })
                            .catch(Err => {
                                // transaction.rollback()
                                return Responder(res, HttpStatusCode.InternalServerError, Err)
                            })
                    })
                    .catch(Err => {
                        // transaction.rollback()
                        return Responder(res, HttpStatusCode.InternalServerError, Err)
                    })
            } else {
                // transaction.rollback()
                return Responder(res, HttpStatusCode.NotFound, `The user with id ${iduser} not found in the table user !`)
            }
        } catch (error) {
            return Responder(res, HttpStatusCode.InternalServerError, error)
        }
    },
    updateavatar: async (req: Request, res: Response, next: NextFunction) => {
        const { avatar } = req.files as any
        const { currentuser } = req as any;
        const { __id, roles, uuid } = currentuser;
        if (!avatar) return Responder(res, HttpStatusCode.NotAcceptable, "This request must have at least avatar as file")

        // if(user !instanceof Users) return Responder(res, HttpStatusCode.NotFound, "This request must have at least user")
        try {
            Users.findOne({
                where: {
                    id: __id
                }
            })
                .then(user => {
                    if (user instanceof Users) {
                        Services.uploadfile({
                            inputs: {
                                file: req,
                                saveas: "as_avatar",
                                type: "avatar"
                            }
                        })
                            .then(({ code, data, message }) => {
                                if (code === 200) {
                                    const { filename, fullpath } = data
                                    user.update({
                                        avatar: fullpath,
                                    })
                                    // log(filename, fullpath)
                                    return Responder(res, HttpStatusCode.Ok, user)
                                } else {
                                    return Responder(res, HttpStatusCode.BadRequest, data)
                                }
                            })
                            .catch(err => Responder(res, HttpStatusCode.InternalServerError, err))
                    } else {
                        return Responder(res, HttpStatusCode.NotAcceptable, user)
                    }
                })

        } catch (error) {
            return Responder(res, HttpStatusCode.InternalServerError, error)
        }
    }
}