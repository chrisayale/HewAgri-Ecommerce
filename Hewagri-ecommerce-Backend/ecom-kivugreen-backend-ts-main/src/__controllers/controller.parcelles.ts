import { HttpStatusCode } from "../__enums/enum.httpsstatuscode";
import { Responder } from "../__helpers/helper.responseserver";
import { Parcelles } from "../__models/model.parcelles";
import { Users } from "../__models/model.users";
import { Provinces } from "../__models/model.provinces";
import { Territoires } from "../__models/model.territoires";
import { Villages } from "../__models/model.villages";
import { NextFunction, Response, Request } from "express";
import { Op } from "sequelize";

export const __controllerParcelles = {
    list: async (req: Request, res: Response, next: NextFunction) => {
        try {
            const { id_user, id_cooperative, page = 1, limit = 50 } = req.query;
            const offset = (Number(page) - 1) * Number(limit);

            const where: any = {};
            if (id_user) where.id_user = Number(id_user);
            if (id_cooperative) where.id_cooperative = Number(id_cooperative);

            Parcelles.findAndCountAll({
                order: [['id', 'DESC']],
                where,
                limit: Number(limit),
                offset,
                include: [
                    {
                        model: Users,
                        as: 'user',
                        required: false,
                        attributes: ['id', 'nom', 'postnom', 'prenom', 'phone']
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
                .then(({ rows, count }) => {
                    return Responder(res, HttpStatusCode.Ok, { count, rows })
                })
                .catch(err => Responder(res, HttpStatusCode.Conflict, err))
        } catch (error) {
            return Responder(res, HttpStatusCode.InternalServerError, error)
        }
    },

    getById: async (req: Request, res: Response, next: NextFunction) => {
        try {
            const { id } = req.params;
            const parcelle = await Parcelles.findOne({
                where: { id: Number(id) },
                include: [
                    {
                        model: Users,
                        as: 'user',
                        required: false,
                        attributes: ['id', 'nom', 'postnom', 'prenom', 'phone', 'email']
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
            });

            if (!parcelle) {
                return Responder(res, HttpStatusCode.NotFound, "Parcelle non trouvée")
            }

            return Responder(res, HttpStatusCode.Ok, parcelle)
        } catch (error) {
            return Responder(res, HttpStatusCode.InternalServerError, error)
        }
    },

    create: async (req: Request, res: Response, next: NextFunction) => {
        try {
            const {
                code_parcelle,
                superficie_ha,
                adresse,
                culture,
                culture_libre,
                gps_latitude,
                gps_longitude,
                type_agriculture,
                rendement_observe,
                unite_rendement,
                tenure_fonciere,
                campagne,
                annee,
                statut,
                id_user,
                id_cooperative,
                idprovince,
                idterritoire,
                idvillage,
                observations
            } = req.body;

            // Validate required fields
            if (!code_parcelle || !superficie_ha || !id_user) {
                return Responder(res, HttpStatusCode.NotAcceptable, "Champs requis manquants: code_parcelle, superficie_ha, id_user")
            }

            // Check if user exists
            const user = await Users.findByPk(id_user);
            if (!user) {
                return Responder(res, HttpStatusCode.NotFound, "Utilisateur non trouvé")
            }

            // Check if code_parcelle already exists
            const existing = await Parcelles.findOne({ where: { code_parcelle } });
            if (existing) {
                return Responder(res, HttpStatusCode.Conflict, "Ce code de parcelle existe déjà")
            }

            const parcelle = await Parcelles.create({
                code_parcelle,
                superficie_ha,
                adresse,
                culture,
                culture_libre,
                gps_latitude,
                gps_longitude,
                type_agriculture,
                rendement_observe,
                unite_rendement,
                tenure_fonciere,
                campagne,
                annee,
                statut: statut || 'active',
                id_user,
                id_cooperative,
                idprovince,
                idterritoire,
                idvillage,
                observations
            });

            return Responder(res, HttpStatusCode.Created, parcelle)
        } catch (error) {
            return Responder(res, HttpStatusCode.InternalServerError, error)
        }
    },

    update: async (req: Request, res: Response, next: NextFunction) => {
        try {
            const { id } = req.params;
            const parcelle = await Parcelles.findByPk(id);

            if (!parcelle) {
                return Responder(res, HttpStatusCode.NotFound, "Parcelle non trouvée")
            }

            // Check if code_parcelle is being changed and if it conflicts
            if (req.body.code_parcelle && req.body.code_parcelle !== parcelle.code_parcelle) {
                const existing = await Parcelles.findOne({ where: { code_parcelle: req.body.code_parcelle } });
                if (existing) {
                    return Responder(res, HttpStatusCode.Conflict, "Ce code de parcelle existe déjà")
                }
            }

            await parcelle.update(req.body);
            return Responder(res, HttpStatusCode.Ok, parcelle)
        } catch (error) {
            return Responder(res, HttpStatusCode.InternalServerError, error)
        }
    },

    delete: async (req: Request, res: Response, next: NextFunction) => {
        try {
            const { id } = req.params;
            const parcelle = await Parcelles.findByPk(id);

            if (!parcelle) {
                return Responder(res, HttpStatusCode.NotFound, "Parcelle non trouvée")
            }

            await parcelle.destroy();
            return Responder(res, HttpStatusCode.Ok, "Parcelle supprimée avec succès")
        } catch (error) {
            return Responder(res, HttpStatusCode.InternalServerError, error)
        }
    },

    // Get parcelles by user (for KYC display)
    listByUser: async (req: Request, res: Response, next: NextFunction) => {
        try {
            const { id_user } = req.params;
            const parcelles = await Parcelles.findAll({
                where: { id_user: Number(id_user) },
                order: [['createdAt', 'DESC']],
                include: [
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
            });

            return Responder(res, HttpStatusCode.Ok, { count: parcelles.length, rows: parcelles })
        } catch (error) {
            return Responder(res, HttpStatusCode.InternalServerError, error)
        }
    }
}
