import { Request, Response, NextFunction } from 'express';
import { Hasmembers } from '../__models/model.hasmembers';
import { Credits } from '../__models/model.credits';
import { Stocks } from '../__models/model.stocks';
import { Historiquesmembersstocks } from '../__models/model.histories';
import { Cooperatives } from '../__models/model.cooperatives';
import { Responder } from '../__helpers/helper.responseserver';
import { HttpStatusCode } from '../__enums/enum.httpsstatuscode';

// Map des modèles pour accès dynamique
const MODEL_MAP: Record<string, any> = {
  Credits,
  Stocks,
  Historiquesmembersstocks,
  Cooperatives,
  Hasmembers,
};

export const cooperativeIsolation = {
  /**
   * Middleware pour les ressources ayant un champ id_cooperative direct
   * (Credits, Stocks, Histories)
   */
  resource: (resourceModelName: string, resourceIdField = 'id_cooperative') => {
    return async (req: Request, res: Response, next: NextFunction) => {
      const { currentuser } = req as any;
      const userCoopId = currentuser?.id_cooperative;
      const userRoles = currentuser?.roles || [];

      // Super admin (rôle 1) : pas de restriction
      if (userRoles.includes(1)) {
        return next();
      }

      // Vérifier que l'utilisateur a une coopérative associée
      if (!userCoopId) {
        return Responder(res, HttpStatusCode.Forbidden, "Aucune coopérative associée à votre compte. Contactez l'administrateur.");
      }

      // Récupérer l'ID de la ressource depuis params, body ou query
      const resourceId = req.params.id
        || req.params.idcredit
        || req.params.idstock
        || req.params.idhistory
        || req.body[resourceIdField]
        || req.query[resourceIdField];

      if (resourceId) {
        const Model = MODEL_MAP[resourceModelName];
        if (!Model) {
          console.error(`[cooperativeIsolation] Modèle inconnu: ${resourceModelName}`);
          return next(); // Laisser passer si modèle inconnu (fallback)
        }

        try {
          const resource = await Model.findOne({
            where: { id: parseInt(resourceId) },
            attributes: ['id', resourceIdField]
          });

          if (resource && resource[resourceIdField] !== userCoopId) {
            return Responder(res, HttpStatusCode.Forbidden,
              `Accès refusé : cette ressource appartient à une autre coopérative (${resource[resourceIdField]} vs ${userCoopId})`);
          }
        } catch (error) {
          console.error('[cooperativeIsolation.resource] Erreur:', error);
          return Responder(res, HttpStatusCode.InternalServerError, "Erreur lors de la vérification d'accès");
        }
      }

      next();
    };
  },

  /**
   * Middleware pour les routes où le paramètre d'URL EST directement l'id de
   * la coopérative visée (ex: GET /credits/bycooperative/:id_cooperative),
   * par opposition à `resource()` qui va chercher l'id_cooperative d'une
   * ressource existante (ex: un crédit) via son propre id.
   */
  ownCooperativeParam: (paramName = 'id_cooperative') => {
    return (req: Request, res: Response, next: NextFunction) => {
      const { currentuser } = req as any;
      const userCoopId = currentuser?.id_cooperative;
      const userRoles = currentuser?.roles || [];

      // Super admin (rôle 1) : pas de restriction
      if (userRoles.includes(1)) {
        return next();
      }

      if (!userCoopId) {
        return Responder(res, HttpStatusCode.Forbidden, "Aucune coopérative associée à votre compte. Contactez l'administrateur.");
      }

      const requestedCoopId = req.params[paramName];
      if (requestedCoopId !== undefined && parseInt(requestedCoopId) !== userCoopId) {
        return Responder(res, HttpStatusCode.Forbidden,
          `Accès refusé : vous ne pouvez consulter que les données de votre propre coopérative (${requestedCoopId} vs ${userCoopId})`);
      }

      next();
    };
  },

  /**
   * Middleware générique pour réserver une route au super_admin (rôle 1),
   * ex: /members/list/byothercooperative/:idcooperative qui liste
   * volontairement les membres des AUTRES coopératives (usage transverse,
   * pas un usage "Coop Admin").
   */
  superAdminOnly: (req: Request, res: Response, next: NextFunction) => {
    const { currentuser } = req as any;
    const userRoles = currentuser?.roles || [];

    if (!userRoles.includes(1)) {
      return Responder(res, HttpStatusCode.Forbidden, "Cette ressource est réservée au super-administrateur.");
    }

    next();
  },

  /**
   * Réserve une route au personnel plateforme (super_admin/admin, rôles 1/2)
   * - ex: les statistiques globales du dashboard admin, agrégées sur TOUTES
   * les coopératives. Un manager (rôle 3) gère une seule coopérative : il
   * n'a pas de raison métier de voir ces chiffres plateforme, contrairement
   * à `requireManagementRole` qui l'autorise à juste titre sur les données
   * financières scoping SA coopérative.
   */
  platformAdminOnly: (req: Request, res: Response, next: NextFunction) => {
    const { currentuser } = req as any;
    const userRoles: number[] = currentuser?.roles || [];

    if (!userRoles.some((r: number) => [1, 2].includes(r))) {
      return Responder(res, HttpStatusCode.Forbidden, "Réservé aux administrateurs de la plateforme.");
    }

    next();
  },

  /**
   * Middleware pour les routes dont le paramètre est l'id Users (pas
   * l'id Hasmembers ni la carte) d'un membre, ex:
   * GET /stocks/byuser/historiques/:id_membre.
   * Contrairement à `member()` (qui lit idmember/id/carte), celui-ci lit
   * uniquement le nom de paramètre donné et résout via TblEcomUserId.
   */
  memberByUserId: (paramName = 'id_membre') => {
    return async (req: Request, res: Response, next: NextFunction) => {
      const { currentuser } = req as any;
      const userCoopId = currentuser?.id_cooperative;
      const userRoles = currentuser?.roles || [];

      if (userRoles.includes(1)) {
        return next();
      }

      if (!userCoopId) {
        return Responder(res, HttpStatusCode.Forbidden, "Aucune coopérative associée à votre compte. Contactez l'administrateur.");
      }

      const userId = req.params[paramName];
      if (userId) {
        try {
          const member = await Hasmembers.findOne({
            where: { TblEcomUserId: parseInt(userId) },
            attributes: ['id', 'TblEcomCooperativeId', 'TblEcomUserId']
          });

          if (member && member.TblEcomCooperativeId !== userCoopId) {
            return Responder(res, HttpStatusCode.Forbidden,
              `Ce membre n'appartient pas à votre coopérative (coop: ${member.TblEcomCooperativeId}, vous: ${userCoopId})`);
          }
        } catch (error) {
          console.error('[cooperativeIsolation.memberByUserId] Erreur:', error);
          return Responder(res, HttpStatusCode.InternalServerError, "Erreur lors de la vérification du membre");
        }
      }

      next();
    };
  },

  /**
   * Réserve une route aux rôles de gestion (super_admin/admin/manager).
   * À chaîner AVANT ownCooperativeParam() sur les routes qui exposent des
   * données FINANCIÈRES agrégées au niveau coopérative (dossiers de crédit,
   * indicateurs de gouvernance, historique de remboursement) : appartenir
   * à la même coopérative ne suffit pas - un agent/livreur (rôle 4) ou un
   * client (rôle 5) n'a pas besoin de voir ces chiffres.
   */
  requireManagementRole: (req: Request, res: Response, next: NextFunction) => {
    const { currentuser } = req as any;
    const userRoles: number[] = currentuser?.roles || [];

    if (!userRoles.some((r: number) => [1, 2, 3].includes(r))) {
      return Responder(res, HttpStatusCode.Forbidden, "Réservé aux responsables de coopérative (manager, admin ou super-administrateur).");
    }

    next();
  },

  /**
   * Pour les routes financières scoping un MEMBRE précis (dossier/
   * historique de crédit d'un membre) : autorise le membre concerné à
   * consulter SES PROPRES données (quel que soit son rôle), ou un
   * responsable (manager/admin/super_admin) de SA coopérative à consulter
   * un de ses membres. Un agent/livreur ou un client ne peut jamais
   * consulter le dossier financier d'un AUTRE membre.
   */
  financialMemberAccess: (paramName = 'id_membre') => {
    return async (req: Request, res: Response, next: NextFunction) => {
      const { currentuser } = req as any;
      const targetUserId = parseInt(req.params[paramName]);

      // Le membre consulte ses propres données.
      if (currentuser?.__id === targetUserId) {
        return next();
      }

      const userRoles: number[] = currentuser?.roles || [];
      if (userRoles.includes(1)) {
        return next();
      }

      if (!userRoles.some((r: number) => [2, 3].includes(r))) {
        return Responder(res, HttpStatusCode.Forbidden, "Réservé au membre concerné ou à un responsable de sa coopérative.");
      }

      const userCoopId = currentuser?.id_cooperative;
      if (!userCoopId) {
        return Responder(res, HttpStatusCode.Forbidden, "Aucune coopérative associée à votre compte. Contactez l'administrateur.");
      }

      try {
        const member = await Hasmembers.findOne({
          where: { TblEcomUserId: targetUserId },
          attributes: ['id', 'TblEcomCooperativeId', 'TblEcomUserId']
        });

        if (member && member.TblEcomCooperativeId !== userCoopId) {
          return Responder(res, HttpStatusCode.Forbidden,
            `Ce membre n'appartient pas à votre coopérative (coop: ${member.TblEcomCooperativeId}, vous: ${userCoopId})`);
        }
      } catch (error) {
        console.error('[cooperativeIsolation.financialMemberAccess] Erreur:', error);
        return Responder(res, HttpStatusCode.InternalServerError, "Erreur lors de la vérification du membre");
      }

      next();
    };
  },

  /**
   * Middleware pour les membres (relation via Hasmembers -> Cooperatives)
   */
  member: async (req: Request, res: Response, next: NextFunction) => {
    const { currentuser } = req as any;
    const userCoopId = currentuser?.id_cooperative;
    const userRoles = currentuser?.roles || [];

    // Super admin : pas de restriction
    if (userRoles.includes(1)) {
      return next();
    }

    // Vérifier que l'utilisateur a une coopérative associée
    if (!userCoopId) {
      return Responder(res, HttpStatusCode.Forbidden, "Aucune coopérative associée à votre compte.");
    }

    // Récupérer l'identifiant du membre (id ou carte NFC)
    const memberIdentifier = req.params.idmember
      || req.params.id
      || req.body.id_member
      || req.body.carte
      || req.query.carte;

    if (memberIdentifier) {
      try {
        const where = isNaN(Number(memberIdentifier))
          ? { carte: memberIdentifier }
          : { id: parseInt(memberIdentifier) };

        const member = await Hasmembers.findOne({
          where,
          attributes: ['id', 'TblEcomCooperativeId', 'carte']
        });

        if (member && member.TblEcomCooperativeId !== userCoopId) {
          return Responder(res, HttpStatusCode.Forbidden,
            `Ce membre n'appartient pas à votre coopérative (coop: ${member.TblEcomCooperativeId}, vous: ${userCoopId})`);
        }
      } catch (error) {
        console.error('[cooperativeIsolation.member] Erreur:', error);
        return Responder(res, HttpStatusCode.InternalServerError, "Erreur lors de la vérification du membre");
      }
    }

    next();
  },

  /**
   * Middleware pour injecter automatiquement le filtre coopérative dans les requêtes LIST
   * À utiliser sur tous les endpoints de liste (GET /list, /history, etc.)
   */
  listFilter: (req: Request, res: Response, next: NextFunction) => {
    const { currentuser } = req as any;
    const userCoopId = currentuser?.id_cooperative;
    const userRoles = currentuser?.roles || [];

    // Super admin : pas de filtre (voit tout)
    if (userRoles.includes(1)) {
      req.cooperativeFilter = null; // null = pas de filtre
      return next();
    }

    // Vérifier que l'utilisateur a une coopérative associée
    if (!userCoopId) {
      return Responder(res, HttpStatusCode.Forbidden, "Aucune coopérative associée à votre compte.");
    }

    // Injecter le filtre pour que les contrôleurs l'utilisent
    req.cooperativeFilter = { id_cooperative: userCoopId };
    next();
  },

  /**
   * Middleware pour valider le type_credit selon le rôle
   * Seul un admin/manager (rôles 1,2,3) peut créer/modifier des crédits 'cooperative'
   */
  validateCreditType: (req: Request, res: Response, next: NextFunction) => {
    const { currentuser } = req as any;
    const { type_credit } = req.body;
    const userRoles = currentuser?.roles || [];

    // Si type_credit n'est pas fourni, laisser passer (validation ailleurs)
    if (!type_credit) {
      return next();
    }

    // Vérifier les droits pour 'cooperative'
    if (type_credit === 'cooperative') {
      const canManageCoopCredits = userRoles.some((r: number) => [1, 2, 3].includes(r));
      if (!canManageCoopCredits) {
        return Responder(res, HttpStatusCode.Forbidden,
          "Seuls les administrateurs et managers de coopérative peuvent créer des crédits de type 'cooperative'");
      }
    }

    // Pour 'member', tout utilisateur authentifié avec coopérative peut créer.
    // NOTE: le modèle Credits déclare type_credit comme ENUM('cooperative', 'member')
    // (voir model.credits.ts) ; ce bloc comparait avec 'membre' (FR) et ne
    // s'exécutait donc jamais.
    if (type_credit === 'member') {
      if (!currentuser?.id_cooperative && !userRoles.includes(1)) {
        return Responder(res, HttpStatusCode.Forbidden, "Aucune coopérative associée pour créer un crédit membre");
      }
    }

    next();
  },

  /**
   * Utilitaire : forcer l'id_cooperative dans le body depuis le token utilisateur
   * À appeler dans les contrôleurs avant create/update
   */
  enforceCooperativeId: (req: Request) => {
    const { currentuser } = req as any;
    const userCoopId = currentuser?.id_cooperative;
    const userRoles = currentuser?.roles || [];

    if (userRoles.includes(1)) {
      // Super admin : utiliser l'id_cooperative du body s'il est fourni
      return req.body.id_cooperative;
    }

    if (!userCoopId) {
      throw new Error("Aucune coopérative associée à l'utilisateur");
    }

    // Forcer l'id_cooperative de l'utilisateur (ignorer celui du body)
    req.body.id_cooperative = userCoopId;
    return userCoopId;
  },
};

export default cooperativeIsolation;