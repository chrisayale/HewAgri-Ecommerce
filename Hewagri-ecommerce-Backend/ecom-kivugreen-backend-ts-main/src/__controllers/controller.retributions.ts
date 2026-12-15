import { Request, Response } from "express";
import { Retributions } from "../__models/model.retributions";
import { Historiquesmembersstocks } from "../__models/model.histories";
import { Hasmembers } from "../__models/model.hasmembers";
import { HttpStatusCode } from "../__enums/enum.httpsstatuscode";
import { Responder } from "../__helpers/helper.responseserver";
import { Services } from "../__services/serives.all";
import { generateIdentifier } from "../__helpers/helper.random";
import { validerRetributionCash, validerRetributionMobileMoney, calculerRecapitulatifMembre, syntheseCaisseCooperative } from "../__helpers/helper.retributionmembre";
import { Users } from "../__models/model.users";
import { log } from "console";

/**
 * Caisse de rétribution membre : Coopérative -> Producteur/Agriculteur - voir
 * helper.retributionmembre.ts et model.retributions.ts. Distinct du
 * règlement KivuGreen -> Coopérative (controller.reversements.ts).
 */

export const __controllerRetributions = {
    /**
     * Synthèse de la caisse d'une coopérative : solde dû par membre,
     * totaux par devise, paiements du mois et derniers paiements - voir
     * syntheseCaisseCooperative(). Lecture seule.
     */
    syntheseCooperative: async (req: Request, res: Response) => {
        const { id_cooperative } = req.params as any
        try {
            const adhesions = await Hasmembers.findAll({ where: { TblEcomCooperativeId: id_cooperative }, raw: true }) as any[]
            const ids = adhesions.map((a) => a.TblEcomUserId)
            const [users, livraisons, retributions] = await Promise.all([
                Users.findAll({ where: { id: ids }, attributes: ['id', 'nom', 'postnom', 'prenom', 'phone'], raw: true }) as any,
                Historiquesmembersstocks.findAll({ where: { TblEcomCooperativeId: id_cooperative }, attributes: ['TblEcomUserId', 'montant_net_producteur', 'currency', 'qte', 'prix_unitaire', 'createdAt'], raw: true }) as any,
                Retributions.findAll({ where: { id_cooperative }, order: [['id', 'DESC']], raw: true }) as any,
            ])
            const carte = new Map(adhesions.map((a) => [a.TblEcomUserId, a.carte]))
            const membres = (users as any[]).map((u) => ({ ...u, carte: carte.get(u.id) || '' }))
            const synthese = syntheseCaisseCooperative({ membres, livraisons, retributions })
            const nom = new Map(membres.map((m) => [m.id, [m.nom, m.postnom, m.prenom].filter(Boolean).join(' ')]))
            return Responder(res, HttpStatusCode.Ok, {
                ...synthese,
                derniers_paiements: (retributions as any[]).slice(0, 10).map((r) => ({ ...r, membre: nom.get(r.id_membre) || `Membre #${r.id_membre}` })),
            })
        } catch (error) {
            log(error)
            return Responder(res, HttpStatusCode.InternalServerError, error)
        }
    },

    /**
     * Récapitulatif financier d'un membre : total dû (livraisons
     * enregistrées), déjà rétribué et solde restant - PAR devise
     * (CDF/USD). Lecture seule.
     */
    recapitulatif: async (req: Request, res: Response) => {
        const { id_membre } = req.params as any
        try {
            const membre = await Hasmembers.findOne({ where: { TblEcomUserId: id_membre } })
            if (!(membre instanceof Hasmembers)) return Responder(res, HttpStatusCode.NotFound, "Membre introuvable.")

            const [livraisons, retributions] = await Promise.all([
                Historiquesmembersstocks.findAll({ where: { TblEcomUserId: id_membre }, attributes: ['montant_net_producteur', 'currency'] }),
                Retributions.findAll({ where: { id_membre }, order: [['id', 'DESC']] }),
            ])

            const recap = calculerRecapitulatifMembre({
                livraisons: livraisons.map(l => l.toJSON() as any),
                retributions: retributions.map(r => r.toJSON() as any),
            })

            return Responder(res, HttpStatusCode.Ok, {
                recapitulatif: recap,
                historique: retributions.map(r => r.toJSON()),
            })
        } catch (error) {
            log(error)
            return Responder(res, HttpStatusCode.InternalServerError, error)
        }
    },

    /**
     * Rétribution CASH : impression facture payée + reçu côté POS (pas
     * géré ici). Si `est_retrait_tiers`, exige nom + photo du mandataire +
     * image de la procuration (voir middleware.fileupload.ts
     * retributionPieces, expectedFields=[] - validation conditionnelle
     * faite ici, pas au niveau middleware).
     */
    creerCash: async (req: Request, res: Response) => {
        const { id_membre } = req.params as any
        const { id_cooperative, montant, currency, nom_mandataire } = req.body as any
        const est_retrait_tiers = req.body?.est_retrait_tiers === true || req.body?.est_retrait_tiers === 'true'
        const { currentuser } = req as any
        try {
            const files = req.files as { [fieldname: string]: any } | undefined
            const photoMandataireFile = files?.['photo_mandataire']
            const procurationFile = files?.['image_procuration']
            const recuFile = files?.['piece_jointe_recu']

            const decision = validerRetributionCash({
                montant: parseFloat(montant),
                est_retrait_tiers,
                nom_mandataire,
                photo_mandataire_presente: !!photoMandataireFile,
                procuration_presente: !!procurationFile,
            })
            if (!decision.autorise) return Responder(res, HttpStatusCode.NotAcceptable, decision.motif_rejet)
            if (!id_cooperative) return Responder(res, HttpStatusCode.NotAcceptable, "id_cooperative est requis.")

            let photo_mandataire_url: string | undefined
            let image_procuration_url: string | undefined
            let piece_jointe_recu_url: string | undefined

            if (photoMandataireFile) {
                const { code, data } = await Services.uploadfile({ inputs: { file: req, type: 'photo_mandataire', saveas: 'as_retributions' } })
                if (code !== 200) return Responder(res, HttpStatusCode.InternalServerError, "Erreur lors de l'envoi de la photo du mandataire.")
                photo_mandataire_url = data.fullpath
            }
            if (procurationFile) {
                const { code, data } = await Services.uploadfile({ inputs: { file: req, type: 'image_procuration', saveas: 'as_retributions' } })
                if (code !== 200) return Responder(res, HttpStatusCode.InternalServerError, "Erreur lors de l'envoi de la procuration.")
                image_procuration_url = data.fullpath
            }
            if (recuFile) {
                const { code, data } = await Services.uploadfile({ inputs: { file: req, type: 'piece_jointe_recu', saveas: 'as_retributions' } })
                if (code !== 200) return Responder(res, HttpStatusCode.InternalServerError, "Erreur lors de l'envoi du reçu.")
                piece_jointe_recu_url = data.fullpath
            }

            const retribution = await Retributions.create({
                id_membre: parseInt(id_membre),
                id_cooperative: parseInt(id_cooperative),
                reference: generateIdentifier({ prefix: 'RETR' }),
                montant: parseFloat(montant),
                currency: (currency || 'CDF').toUpperCase(),
                mode: 'cash',
                statut: 'reussi',
                est_retrait_tiers,
                nom_mandataire: est_retrait_tiers ? nom_mandataire : null,
                photo_mandataire_url,
                image_procuration_url,
                piece_jointe_recu_url,
                createdby: currentuser?.__id,
            })

            Services.enregistrerAudit({
                entite: 'Retribution', id_entite: (retribution.toJSON() as any)?.id, action: 'creation_cash',
                acteur_id: currentuser?.__id, role_acteur: (currentuser?.roles || []).join(','),
                avant: null, apres: retribution.toJSON(), contexte: 'retributions',
            }).then(() => { }).catch(() => { })

            return Responder(res, HttpStatusCode.Ok, retribution)
        } catch (error) {
            log(error)
            return Responder(res, HttpStatusCode.InternalServerError, error)
        }
    },

    /**
     * Rétribution MOBILE MONEY : téléphone, numéro de transaction (unique)
     * et capture d'écran OBLIGATOIRES ; reçu papier facultatif.
     */
    creerMobileMoney: async (req: Request, res: Response) => {
        const { id_membre } = req.params as any
        const { id_cooperative, montant, currency, telephone_destinataire, numero_transaction } = req.body as any
        const { currentuser } = req as any
        try {
            const files = req.files as { [fieldname: string]: any } | undefined
            const captureFile = files?.['capture_ecran']
            const recuFile = files?.['piece_jointe_recu']

            const decision = validerRetributionMobileMoney({
                montant: parseFloat(montant), telephone_destinataire, numero_transaction,
                capture_ecran_presente: !!captureFile,
            })
            if (!decision.autorise) return Responder(res, HttpStatusCode.NotAcceptable, decision.motif_rejet)
            if (!id_cooperative) return Responder(res, HttpStatusCode.NotAcceptable, "id_cooperative est requis.")

            const dejaExistant = await Retributions.findOne({ where: { numero_transaction } })
            if (dejaExistant) return Responder(res, HttpStatusCode.Conflict, "Ce numéro de transaction a déjà été enregistré.")

            const { code, data } = await Services.uploadfile({ inputs: { file: req, type: 'capture_ecran', saveas: 'as_retributions' } })
            if (code !== 200) return Responder(res, HttpStatusCode.InternalServerError, "Erreur lors de l'envoi de la capture d'écran.")

            let piece_jointe_recu_url: string | undefined
            if (recuFile) {
                const up = await Services.uploadfile({ inputs: { file: req, type: 'piece_jointe_recu', saveas: 'as_retributions' } })
                if (up.code !== 200) return Responder(res, HttpStatusCode.InternalServerError, "Erreur lors de l'envoi du reçu.")
                piece_jointe_recu_url = up.data.fullpath
            }

            const retribution = await Retributions.create({
                id_membre: parseInt(id_membre),
                id_cooperative: parseInt(id_cooperative),
                reference: generateIdentifier({ prefix: 'RETR' }),
                montant: parseFloat(montant),
                currency: (currency || 'CDF').toUpperCase(),
                mode: 'mobile_money',
                statut: 'reussi',
                telephone_destinataire,
                numero_transaction,
                capture_ecran_url: data.fullpath,
                piece_jointe_recu_url,
                createdby: currentuser?.__id,
            })

            Services.enregistrerAudit({
                entite: 'Retribution', id_entite: (retribution.toJSON() as any)?.id, action: 'creation_mobile_money',
                acteur_id: currentuser?.__id, role_acteur: (currentuser?.roles || []).join(','),
                avant: null, apres: retribution.toJSON(), contexte: 'retributions',
            }).then(() => { }).catch(() => { })

            return Responder(res, HttpStatusCode.Ok, retribution)
        } catch (error: any) {
            log(error)
            if (error?.name === 'SequelizeUniqueConstraintError') {
                return Responder(res, HttpStatusCode.Conflict, "Ce numéro de transaction a déjà été enregistré.")
            }
            return Responder(res, HttpStatusCode.InternalServerError, error)
        }
    },
}
