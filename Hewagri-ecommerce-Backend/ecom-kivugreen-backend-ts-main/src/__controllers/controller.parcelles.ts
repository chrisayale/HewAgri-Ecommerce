import { HttpStatusCode } from "../__enums/enum.httpsstatuscode";
import { Responder } from "../__helpers/helper.responseserver";
import { Parcelles } from "../__models/model.parcelles";
import { Users } from "../__models/model.users";
import { Provinces } from "../__models/model.provinces";
import { Territoires } from "../__models/model.territoires";
import { Villages } from "../__models/model.villages";
import { Hasmembers } from "../__models/model.hasmembers";
import { Cooperatives } from "../__models/model.cooperatives";
import { NextFunction, Response, Request } from "express";
import { Op } from "sequelize";
import { lirePolygoneStocke, mesurerParcelle, preparerParcelle, PRECISION_FIABLE_M, SURFACE_MAX_HA } from "../__helpers/helper.parcellesgeo";
import { ProductionsParcelles } from "../__models/model.productionsparcelles";
import { productionsDesParcelles } from "../__services/service.productionparcelles";

/**
 * Parcelles des agriculteurs. Accès :
 * - administrateurs de la plateforme (rôles 1, 2) : toutes les parcelles ;
 * - équipe d'une coopérative : les parcelles de ses membres ;
 * - le membre lui-même : ses parcelles (lecture).
 * La surface d'une parcelle relevée au GPS est calculée ici depuis son
 * contour (helper.parcellesgeo.ts), jamais reprise du téléphone.
 */

const roles = (req: Request): number[] => ((req as any).currentuser?.roles || []).map(Number);
const estAdminPlateforme = (req: Request) => roles(req).some((r) => r === 1 || r === 2);
const moi = (req: Request) => Number((req as any).currentuser?.__id) || null;
const maCoop = (req: Request) => Number((req as any).currentuser?.id_cooperative) || null;

/** Le membre appartient-il à la coopérative de l'utilisateur connecté ? */
async function estMembreDeMaCoop(req: Request, idUser: number) {
    const coop = maCoop(req);
    if (!coop) return false;
    return Boolean(await Hasmembers.findOne({ where: { TblEcomUserId: idUser, TblEcomCooperativeId: coop } as any, attributes: ['id'] }));
}

async function peutVoirMembre(req: Request, idUser: number) {
    return estAdminPlateforme(req) || moi(req) === idUser || estMembreDeMaCoop(req, idUser);
}

/** Modifier / supprimer : admin plateforme, ou équipe de la coopérative de la parcelle. */
async function peutGererParcelle(req: Request, p: { id_user: number; id_cooperative?: number | null }) {
    if (estAdminPlateforme(req)) return true;
    const coop = maCoop(req);
    if (!coop || roles(req).includes(5)) return false;
    return (p.id_cooperative && Number(p.id_cooperative) === coop) || estMembreDeMaCoop(req, Number(p.id_user));
}

const LIEUX = [
    { model: Provinces, as: 'province', required: false, attributes: ['id', 'province'] },
    { model: Territoires, as: 'territoire', required: false, attributes: ['id', 'territoire'] },
    { model: Villages, as: 'village', required: false, attributes: ['id', 'village'] },
];
const AGRICULTEUR = { model: Users, as: 'user', required: false, attributes: ['id', 'nom', 'postnom', 'prenom', 'phone', 'sexe', 'avatar'] };

/** Parcelle telle que renvoyée aux interfaces : contour en tableau, nombres en nombres. */
function serialiser(p: any, coops?: Map<number, any>, productions?: Map<number, any[]>) {
    const j = typeof p?.toJSON === 'function' ? p.toJSON() : p;
    const n = (v: any) => (v === null || v === undefined || v === '' ? null : Number(v));
    const precision = n(j.gps_precision_moy);
    return {
        ...j,
        superficie_ha: n(j.superficie_ha),
        superficie_declaree_ha: n(j.superficie_declaree_ha),
        perimetre_m: n(j.perimetre_m),
        gps_latitude: n(j.gps_latitude),
        gps_longitude: n(j.gps_longitude),
        gps_precision_moy: precision,
        gps_polygone: lirePolygoneStocke(j.gps_polygone),
        mesure_fiable: j.mode_mesure === 'polygone' ? precision === null || precision <= PRECISION_FIABLE_M : null,
        // Produits récoltés sur la parcelle et livrés (approvisionnements).
        productions: productions ? productions.get(Number(j.id)) || [] : undefined,
        cooperative: coops && j.id_cooperative ? coops.get(Number(j.id_cooperative)) ?? null : undefined,
    };
}

/** Une coopérative ne voit que les productions qui lui ont été livrées. */
const productionsDe = (req: Request, rows: any[], idMembre?: number) =>
    productionsDesParcelles(rows.map((r) => r.id), estAdminPlateforme(req) || (idMembre && moi(req) === idMembre) ? null : maCoop(req));

async function coopsDe(rows: any[]) {
    const ids = [...new Set(rows.map((r) => Number(r.id_cooperative)).filter(Boolean))];
    if (!ids.length) return new Map<number, any>();
    const cs = await Cooperatives.findAll({ where: { id: ids }, attributes: ['id', 'cooperative', 'sigle'] });
    return new Map<number, any>(cs.map((c: any) => [Number(c.id), { id: c.id, cooperative: c.cooperative, sigle: c.sigle }]));
}

/** Chiffres d'ensemble d'une liste de parcelles (page admin). */
function resumer(rows: any[]) {
    const ha = (r: any) => Number(r.superficie_ha) || 0;
    const mesurees = rows.filter((r) => r.mode_mesure === 'polygone');
    const parCulture = new Map<string, { culture: string; parcelles: number; ha: number }>();
    for (const r of rows) {
        const c = (r.culture === 'autre' && r.culture_libre) || r.culture || 'non précisée';
        const e = parCulture.get(c) || { culture: c, parcelles: 0, ha: 0 };
        e.parcelles++; e.ha += ha(r); parCulture.set(c, e);
    }
    const arr = (x: number) => Math.round(x * 100) / 100;
    return {
        parcelles: rows.length,
        agriculteurs: new Set(rows.map((r) => r.id_user)).size,
        cooperatives: new Set(rows.map((r) => r.id_cooperative).filter(Boolean)).size,
        surface_ha: arr(rows.reduce((s, r) => s + ha(r), 0)),
        mesurees: mesurees.length,
        surface_mesuree_ha: arr(mesurees.reduce((s, r) => s + ha(r), 0)),
        peu_fiables: mesurees.filter((r) => Number(r.gps_precision_moy) > PRECISION_FIABLE_M).length,
        par_culture: [...parCulture.values()].map((c) => ({ ...c, ha: arr(c.ha) })).sort((a, b) => b.ha - a.ha),
    };
}

const CHAMPS_MODIFIABLES = ['adresse', 'culture', 'culture_libre', 'type_agriculture', 'rendement_observe', 'unite_rendement',
    'tenure_fonciere', 'campagne', 'annee', 'statut', 'observations', 'idprovince', 'idterritoire', 'idvillage'];

export const __controllerParcelles = {
    /**
     * GET /parcelles/list?id_cooperative&id_user&mode_mesure&culture&statut&q
     * Toutes les parcelles filtrées (avec contours) + résumé chiffré.
     */
    list: async (req: Request, res: Response, next: NextFunction) => {
        try {
            const { id_user, id_cooperative, mode_mesure, culture, statut, q } = req.query as Record<string, string>;
            const limite = Math.min(Math.max(Number(req.query.limit) || 2000, 1), 5000);
            const where: any = {};
            if (estAdminPlateforme(req)) {
                if (id_cooperative) where.id_cooperative = Number(id_cooperative);
            } else {
                const coop = maCoop(req);
                if (!coop || roles(req).includes(5)) return Responder(res, HttpStatusCode.Forbidden, "Réservé aux administrateurs et aux coopératives.");
                where.id_cooperative = coop;
            }
            if (id_user) where.id_user = Number(id_user);
            if (mode_mesure === 'polygone' || mode_mesure === 'declaratif') where.mode_mesure = mode_mesure;
            if (culture) where.culture = String(culture);
            if (statut) where.statut = String(statut);
            const include: any[] = [{ ...AGRICULTEUR }, ...LIEUX];
            const texte = String(q || '').trim();
            if (texte) {
                const like = { [Op.like]: `%${texte}%` };
                where[Op.or] = [{ code_parcelle: like }, { adresse: like }, { culture_libre: like },
                    { '$user.nom$': like }, { '$user.postnom$': like }, { '$user.prenom$': like }, { '$user.phone$': like }];
            }
            const rows = await Parcelles.findAll({ where, include, order: [['id', 'DESC']], limit: limite, subQuery: false });
            const [coops, productions] = await Promise.all([coopsDe(rows), productionsDe(req, rows)]);
            return Responder(res, HttpStatusCode.Ok, { count: rows.length, resume: resumer(rows), rows: rows.map((r) => serialiser(r, coops, productions)) });
        } catch (error) {
            console.error('[parcelles.list]', error);
            return Responder(res, HttpStatusCode.InternalServerError, "Liste des parcelles indisponible.")
        }
    },

    getById: async (req: Request, res: Response, next: NextFunction) => {
        try {
            const parcelle = await Parcelles.findOne({ where: { id: Number(req.params.id) }, include: [{ ...AGRICULTEUR }, ...LIEUX] });
            if (!parcelle) return Responder(res, HttpStatusCode.NotFound, "Parcelle non trouvée")
            if (!(await peutVoirMembre(req, Number(parcelle.id_user)))) return Responder(res, HttpStatusCode.Forbidden, "Accès refusé à cette parcelle.")
            return Responder(res, HttpStatusCode.Ok, serialiser(parcelle, await coopsDe([parcelle]), await productionsDe(req, [parcelle], Number(parcelle.id_user))))
        } catch (error) {
            return Responder(res, HttpStatusCode.InternalServerError, "Parcelle indisponible.")
        }
    },

    /** POST /parcelles/add : une parcelle pour un membre (contour GPS ou surface déclarée). */
    create: async (req: Request, res: Response, next: NextFunction) => {
        try {
            const idUser = Number(req.body?.id_user);
            if (!idUser) return Responder(res, HttpStatusCode.NotAcceptable, "Agriculteur (id_user) manquant.")
            const user = await Users.findByPk(idUser, { attributes: ['id'] });
            if (!user) return Responder(res, HttpStatusCode.NotFound, "Utilisateur non trouvé")
            const admin = estAdminPlateforme(req);
            if (!admin && !(maCoop(req) && !roles(req).includes(5) && (await estMembreDeMaCoop(req, idUser)))) {
                return Responder(res, HttpStatusCode.Forbidden, "Vous ne pouvez ajouter des parcelles qu'aux membres de votre coopérative.")
            }
            const deja = await Parcelles.count({ where: { id_user: idUser } });
            const { erreur, champs } = preparerParcelle(req.body, idUser, deja);
            if (erreur) return Responder(res, HttpStatusCode.NotAcceptable, erreur)
            if (await Parcelles.findOne({ where: { code_parcelle: champs!.code_parcelle }, attributes: ['id'] })) {
                return Responder(res, HttpStatusCode.Conflict, `Le code ${champs!.code_parcelle} existe déjà pour ce membre.`)
            }
            const libres: any = {};
            for (const k of CHAMPS_MODIFIABLES) if (req.body[k] !== undefined && req.body[k] !== '') libres[k] = req.body[k];
            const parcelle = await Parcelles.create({
                ...libres,
                ...champs!,
                statut: libres.statut || 'active',
                id_user: idUser,
                id_cooperative: admin ? (Number(req.body.id_cooperative) || null) : maCoop(req),
                client_uuid: req.body.client_uuid || null,
                gps_captured_at: req.body.gps_captured_at ? new Date(req.body.gps_captured_at) : null,
            } as any);
            return Responder(res, HttpStatusCode.Created, serialiser(parcelle))
        } catch (error) {
            console.error('[parcelles.create]', error);
            return Responder(res, HttpStatusCode.InternalServerError, "La parcelle n'a pas pu être enregistrée.")
        }
    },

    /** PUT /parcelles/:id : informations, et nouveau contour (surface recalculée). */
    update: async (req: Request, res: Response, next: NextFunction) => {
        try {
            const parcelle: any = await Parcelles.findByPk(req.params.id);
            if (!parcelle) return Responder(res, HttpStatusCode.NotFound, "Parcelle non trouvée")
            if (!(await peutGererParcelle(req, parcelle))) return Responder(res, HttpStatusCode.Forbidden, "Accès refusé à cette parcelle.")
            const maj: any = {};
            for (const k of CHAMPS_MODIFIABLES) if (req.body[k] !== undefined) maj[k] = req.body[k];
            if (req.body.superficie_declaree_ha !== undefined) maj.superficie_declaree_ha = Number(req.body.superficie_declaree_ha) || null;
            if (req.body.gps_polygone) {
                const { mesure, erreur } = mesurerParcelle(req.body.gps_polygone);
                if (erreur) return Responder(res, HttpStatusCode.NotAcceptable, erreur)
                Object.assign(maj, {
                    mode_mesure: 'polygone', superficie_ha: mesure!.superficie_ha, gps_polygone: JSON.stringify(mesure!.gps_polygone),
                    perimetre_m: mesure!.perimetre_m, gps_nb_points: mesure!.gps_nb_points, gps_precision_moy: mesure!.gps_precision_moy,
                    gps_latitude: mesure!.gps_latitude, gps_longitude: mesure!.gps_longitude,
                    gps_captured_at: req.body.gps_captured_at ? new Date(req.body.gps_captured_at) : new Date(),
                });
            } else if (req.body.superficie_ha !== undefined) {
                // Une surface mesurée ne se corrige pas à la main : il faut refaire le tour.
                if (parcelle.mode_mesure === 'polygone') return Responder(res, HttpStatusCode.NotAcceptable, "Surface mesurée au GPS : refaites le tour de la parcelle pour la changer.")
                const ha = Number(req.body.superficie_ha);
                if (!(ha > 0 && ha <= SURFACE_MAX_HA)) return Responder(res, HttpStatusCode.NotAcceptable, "Surface invalide.")
                maj.superficie_ha = ha;
            }
            if (!Object.keys(maj).length) return Responder(res, HttpStatusCode.NotAcceptable, "Rien à modifier.")
            await parcelle.update(maj);
            return Responder(res, HttpStatusCode.Ok, serialiser(parcelle))
        } catch (error) {
            console.error('[parcelles.update]', error);
            return Responder(res, HttpStatusCode.InternalServerError, "La parcelle n'a pas pu être modifiée.")
        }
    },

    delete: async (req: Request, res: Response, next: NextFunction) => {
        try {
            const parcelle: any = await Parcelles.findByPk(req.params.id);
            if (!parcelle) return Responder(res, HttpStatusCode.NotFound, "Parcelle non trouvée")
            if (!(await peutGererParcelle(req, parcelle))) return Responder(res, HttpStatusCode.Forbidden, "Accès refusé à cette parcelle.")
            // Garder l'origine des productions déjà livrées.
            if (await ProductionsParcelles.count({ where: { id_parcelle: parcelle.id } })) {
                return Responder(res, HttpStatusCode.Conflict, "Des productions livrées viennent de cette parcelle : changez son statut (vendue, abandonnée) au lieu de la supprimer.")
            }
            await parcelle.destroy();
            return Responder(res, HttpStatusCode.Ok, "Parcelle supprimée avec succès")
        } catch (error) {
            return Responder(res, HttpStatusCode.InternalServerError, "La parcelle n'a pas pu être supprimée.")
        }
    },

    /** GET /parcelles/byuser/:id_user : parcelles d'un agriculteur (fiche, POS). */
    listByUser: async (req: Request, res: Response, next: NextFunction) => {
        try {
            const idUser = Number(req.params.id_user);
            if (!(await peutVoirMembre(req, idUser))) return Responder(res, HttpStatusCode.Forbidden, "Accès refusé aux parcelles de ce membre.")
            const parcelles = await Parcelles.findAll({ where: { id_user: idUser }, order: [['createdAt', 'DESC']], include: LIEUX });
            const [coops, productions] = await Promise.all([coopsDe(parcelles), productionsDe(req, parcelles, idUser)]);
            return Responder(res, HttpStatusCode.Ok, { count: parcelles.length, resume: resumer(parcelles), rows: parcelles.map((p) => serialiser(p, coops, productions)) })
        } catch (error) {
            return Responder(res, HttpStatusCode.InternalServerError, "Parcelles indisponibles.")
        }
    }
}
