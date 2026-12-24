import { HttpStatusCode } from '../__enums/enum.httpsstatuscode';
import { Responder } from '../__helpers/helper.responseserver';
import { Request, Response, NextFunction } from 'express';
import { Roles } from '../__models/model.roles';
import { Hasroles } from '../__models/model.hasroles';
import { Users } from '../__models/model.users';
import { log } from 'console';
import { Services } from '../__services/serives.all';

/**
 * Rôles « système » : leurs id sont écrits en dur dans le code (1=super_admin,
 * 2=admin, 3=manager, 4=agent, 5=client - voir controller.users.ts ;
 * 6=banque_partenaire controller.banks.ts ; 7=partenaire
 * controller.partenaires.ts ; 8=transporteur_partenaire
 * controller.transporteurs.ts ; 9=guichet_unique, agents du Guichet unique,
 * controller.formalisation.ts). Les renommer ou les supprimer casserait les
 * contrôles d'accès : seule leur description reste modifiable.
 */
export const ROLES_SYSTEME = [1, 2, 3, 4, 5, 6, 7, 8, 9];

/** Nom de rôle au format du catalogue : minuscules, sans accents, mots séparés par « _ ». */
export const normaliserNomRole = (brut: unknown): string =>
    String(brut ?? "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").trim().toLowerCase()
        .replace(/[\s\-]+/g, "_").replace(/[^a-z0-9_]/g, "").replace(/_+/g, "_").replace(/^_|_$/g, "");

const lireRole = (body: any): { erreur: string } | { role: string; description: string } => {
    const role = normaliserNomRole(body?.role);
    const description = typeof body?.description === "string" ? body.description.replace(/\s+/g, " ").trim() : "";
    if (role.length < 3 || role.length > 40) return { erreur: "Le nom du rôle doit compter entre 3 et 40 caractères (lettres, chiffres, « _ »)." };
    if (!description) return { erreur: "Ajoutez une description du rôle." };
    if (description.length > 255) return { erreur: "La description ne doit pas dépasser 255 caractères." };
    return { role, description };
};

const nomComplet = (u: any) => [u?.prenom, u?.nom, u?.postnom].filter(Boolean).join(" ").trim();

export const __controllerRoles = {
    /**
     * Sans paramètre : { rows, count } inchangé (listes de rôles des autres pages).
     * ?stats=1 (admin plateforme) : titulaires de chaque rôle, attributions
     * récentes, aperçu des derniers comptes, comptes sans rôle ou multi-rôles.
     */
    list: async (req: Request, res: Response, next: NextFunction) => {
        try {
            const { rows, count } = await Roles.findAndCountAll({ order: [['id', 'DESC']], where: {} });
            if (String(req.query?.stats ?? "") !== "1") return Responder(res, HttpStatusCode.Ok, { rows, count });

            const roles: number[] = (req as any).currentuser?.roles || [];
            if (!roles.some((r) => [1, 2].includes(r))) return Responder(res, HttpStatusCode.Forbidden, "Réservé aux administrateurs de la plateforme.");

            const [liens, utilisateurs] = await Promise.all([
                Hasroles.findAll({ attributes: ['TblEcomUserId', 'TblEcomRoleId', 'createdAt'], raw: true }) as Promise<any[]>,
                Users.findAll({ attributes: ['id'], raw: true }) as Promise<any[]>,
            ]);
            const existants = new Set(utilisateurs.map((u) => Number(u.id)));
            const valides = liens.filter((l) => existants.has(Number(l.TblEcomUserId)));
            const ilYa30j = Date.now() - 30 * 24 * 3600 * 1000;

            const parUtilisateur = new Map<number, number>();
            valides.forEach((l) => parUtilisateur.set(Number(l.TblEcomUserId), (parUtilisateur.get(Number(l.TblEcomUserId)) ?? 0) + 1));

            const parRole = new Map<number, any[]>();
            valides.forEach((l) => { const k = Number(l.TblEcomRoleId); parRole.set(k, [...(parRole.get(k) ?? []), l]); });

            // Aperçu : les 5 derniers comptes ayant reçu chaque rôle.
            const apercuIds = new Set<number>();
            const derniers = new Map<number, number[]>();
            parRole.forEach((ls, k) => {
                const ids = [...ls].sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()).slice(0, 5).map((l) => Number(l.TblEcomUserId));
                derniers.set(k, ids); ids.forEach((i) => apercuIds.add(i));
            });
            const fiches: any[] = apercuIds.size
                ? await Users.findAll({ attributes: ['id', 'nom', 'postnom', 'prenom', 'avatar'], where: { id: [...apercuIds] } as any, raw: true }) as any[]
                : [];
            const ficheDe = new Map(fiches.map((f) => [Number(f.id), f]));

            const lignes = (rows as any[]).map((r) => {
                const brut = typeof r.toJSON === 'function' ? r.toJSON() : r;
                const ls = parRole.get(Number(brut.id)) ?? [];
                const dates = ls.map((l) => new Date(l.createdAt).getTime()).filter((t) => Number.isFinite(t));
                return {
                    ...brut,
                    systeme: ROLES_SYSTEME.includes(Number(brut.id)),
                    stats: {
                        titulaires: ls.length,
                        nouveaux_30j: dates.filter((t) => t >= ilYa30j).length,
                        derniere_attribution: dates.length ? new Date(Math.max(...dates)).toISOString() : null,
                        multi_roles: ls.filter((l) => (parUtilisateur.get(Number(l.TblEcomUserId)) ?? 0) > 1).length,
                    },
                    apercu: (derniers.get(Number(brut.id)) ?? []).map((id) => ficheDe.get(id)).filter(Boolean)
                        .map((f: any) => ({ id: f.id, nom: nomComplet(f) || `Compte n° ${f.id}`, avatar: f.avatar ?? null })),
                };
            });

            return Responder(res, HttpStatusCode.Ok, {
                rows: lignes,
                count,
                comptes: {
                    total: existants.size,
                    avec_role: parUtilisateur.size,
                    sans_role: existants.size - parUtilisateur.size,
                    multi_roles: [...parUtilisateur.values()].filter((n) => n > 1).length,
                },
            })
        } catch (error) {
            return Responder(res, HttpStatusCode.InternalServerError, error)
        }
    },
    addtouser: async (req: Request, res: Response, next: NextFunction) => {
        const { id_roles, id_user } = req.body;
        if (!id_roles || !id_user) return Responder(res, HttpStatusCode.NotAcceptable, "This request must have at least !id_roles || !id_user")
        if (!Array.isArray(id_roles)) return Responder(res, HttpStatusCode.NotAcceptable, "id_roles must be a type of array !")
        if (Array.from(id_roles).length === 0) return Responder(res, HttpStatusCode.NotAcceptable, "id_roles must be a type of array ! and should not be empty ")

        try {
            const rls = (await Services.rawRolesAsTableOfIds()) as number[];
            const isIn = (Services.estInclus({ arr1: id_roles, arr2: rls }));
            const { code, message, roles } = isIn
            if (code === 400) {
                return Responder(res, HttpStatusCode.NotAcceptable, `Sorry this values are not acceptable ( ${roles.join(",")} )`)
            }
            Services.addRoleToUser({
                inputs: {
                    idroles: [...id_roles],
                    iduser: id_user
                },
                transaction: null,
                cb: (err: any, ro: any) => {
                    if (ro) {
                        const { code, message, data } = ro
                        if (code === 200) {
                            return Responder(res, HttpStatusCode.Ok, ro)
                        } else return Responder(res, HttpStatusCode.BadRequest, data)
                    } else return Responder(res, HttpStatusCode.BadRequest, err)
                }
            })
        } catch (error) {
            return Responder(res, HttpStatusCode.InternalServerError, error)
        }
    },
    removeroletouser: async (req: Request, res: Response, next: NextFunction) => {
        const { id_roles, id_user } = req.body;
        if (!id_roles || !id_user) return Responder(res, HttpStatusCode.NotAcceptable, "This request must have at least !id_roles || !id_user")
        if (!Array.isArray(id_roles)) return Responder(res, HttpStatusCode.NotAcceptable, "id_roles must be a type of array !")
        if (Array.from(id_roles).length === 0) return Responder(res, HttpStatusCode.NotAcceptable, "id_roles must be a type of array ! and should not be empty ")

        try {
            const rls = (await Services.rawRolesAsTableOfIds()) as number[];
            const isIn = (Services.estInclus({ arr1: id_roles, arr2: rls }));
            const { code, message, roles } = isIn
            if (code === 400) {
                return Responder(res, HttpStatusCode.NotAcceptable, `Sorry this values are not acceptable ( ${roles.join(",")} )`)
            }

            Services.removeRoleToUser({
                inputs: {
                    idroles: [...id_roles],
                    iduser: id_user
                },
                transaction: null,
                cb: (err: any, ro: any) => {
                    if (ro) {
                        const { code, message, data } = ro
                        if (code === 200) {
                            return Responder(res, HttpStatusCode.Ok, ro)
                        } else {
                            return Responder(res, HttpStatusCode.BadRequest, data)
                        }
                    } else {
                        log(err)
                        return Responder(res, HttpStatusCode.BadRequest, err)
                    }
                }
            })
        } catch (e: any) {
            log(e)
            return Responder(res, HttpStatusCode.InternalServerError, e)
        }
    },
    add: async (req: Request, res: Response, next: NextFunction) => {
        const corps = lireRole(req.body);
        if ("erreur" in corps) return Responder(res, HttpStatusCode.NotAcceptable, corps.erreur);
        try {
            // Roles est paranoid avec un nom unique : un rôle supprimé garde son nom en base.
            const existant: any = await Roles.findOne({ where: { role: corps.role }, paranoid: false } as any);
            if (existant && !existant.deletedAt) return Responder(res, HttpStatusCode.Conflict, `Le rôle « ${corps.role} » existe déjà.`);
            if (existant) {
                await existant.restore();
                await existant.update({ description: corps.description });
                return Responder(res, HttpStatusCode.Ok, existant)
            }
            const ro = await Roles.create(corps as any);
            return Responder(res, HttpStatusCode.Ok, ro)
        } catch (error) {
            return Responder(res, HttpStatusCode.InternalServerError, error)
        }
    },
    update: async (req: Request, res: Response) => {
        const { id } = req.params as any
        const corps = lireRole(req.body);
        if ("erreur" in corps) return Responder(res, HttpStatusCode.NotAcceptable, corps.erreur);
        try {
            const role: any = await Roles.findOne({ where: { id } });
            if (!role) return Responder(res, HttpStatusCode.NotFound, "Rôle introuvable.");
            if (ROLES_SYSTEME.includes(Number(id)) && corps.role !== role.role)
                return Responder(res, HttpStatusCode.NotAcceptable, `« ${role.role} » est un rôle système utilisé par l'application : seul sa description peut changer.`);
            if (corps.role !== role.role) {
                const doublon: any = await Roles.findOne({ where: { role: corps.role }, paranoid: false } as any);
                if (doublon) return Responder(res, HttpStatusCode.Conflict, `Le nom « ${corps.role} » est déjà pris.`);
            }
            await role.update(corps);
            return Responder(res, HttpStatusCode.Ok, role)
        } catch (error) {
            return Responder(res, HttpStatusCode.InternalServerError, error)
        }
    },
    delete: async (req: Request, res: Response,) => {
        const { id } = req.params as any
        try {
            const role: any = await Roles.findOne({ where: { id } });
            if (!role) return Responder(res, HttpStatusCode.NotFound, "Rôle introuvable.");
            if (ROLES_SYSTEME.includes(Number(id)))
                return Responder(res, HttpStatusCode.Conflict, `« ${role.role} » est un rôle système utilisé par l'application : il ne peut pas être supprimé.`);
            const titulaires = Number(await Hasroles.count({ where: { TblEcomRoleId: id } } as any));
            if (titulaires > 0)
                return Responder(res, HttpStatusCode.Conflict, `${titulaires} compte${titulaires > 1 ? "s ont" : " a"} ce rôle : retirez-le d'abord de ${titulaires > 1 ? "ces comptes" : "ce compte"}.`);
            await role.destroy();
            return Responder(res, HttpStatusCode.Ok, `Item with id:::${id} was successfuly deleted `)
        } catch (error) {
            return Responder(res, HttpStatusCode.InternalServerError, error)
        }
    }
}
