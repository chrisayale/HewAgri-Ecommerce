/**
 * Assemble les BROUILLONS de dossier de crédit (profils membre et
 * coopérative) au format attendu par kivugreen_rapport_credit, à partir
 * des données déjà connues de la plateforme, et pilote la génération
 * finale (JSON/HTML/PDF) via ce même outil Python.
 *
 * Un brouillon ne prétend jamais être complet : les sections propres à
 * CHAQUE demande (montant, échéances, garanties, engagements, risques,
 * pièces jointes, signataires) ne sont pas dans la base - elles sont
 * laissées vides et listées dans `_a_completer`. La génération finale
 * (genererDossierMembre/Cooperative) fusionne le brouillon avec ces champs
 * saisis manuellement (body.completion) et REFUSE de continuer si des
 * champs obligatoires manquent encore - voir verifierCompletudeGeneration().
 */
import { Request, Response } from "express";
import { HttpStatusCode } from "../__enums/enum.httpsstatuscode";
import { Responder } from "../__helpers/helper.responseserver";
import { Users } from "../__models/model.users";
import { Hasmembers } from "../__models/model.hasmembers";
import { Parcelles } from "../__models/model.parcelles";
import { Credits } from "../__models/model.credits";
import { Historiquesmembersstocks } from "../__models/model.histories";
import { Configs } from "../__models/model.configs";
import { Cooperatives } from "../__models/model.cooperatives";
import { Commandes } from "../__models/model.commandes";
import { DossiersCredit } from "../__models/model.dossierscredit";
import {
    mapCreditsAnterieurs, agregerSaisonsMembre, agregerSaisonsCooperative,
    calculerCompositionCooperative, calculerTauxRemboursementInterne,
    appliquerCompletion, verifierCompletudeGeneration,
} from "../__helpers/helper.dossierscredit";
import { ventesDirectesValidees, ventesDirectesEnCdf } from "../__services/service.encaissements";
import { repartirEncaissements, ilYADouzeMois } from "../__helpers/helper.encaissements";
import { projeterDemandeDossier } from "../__helpers/helper.creditmotifs";
import { genererDossier, GenerationDossierError, FormatDossier } from "../__helpers/helper.kivugreenRapport";

const FORMATS_VALIDES: FormatDossier[] = ['pdf', 'html', 'json'];

const CODE_VERS_STATUT: Record<string, HttpStatusCode> = {
    config: HttpStatusCode.InternalServerError,
    donnees_invalides: HttpStatusCode.NotAcceptable,
    pdf_indisponible: HttpStatusCode.ServiceUnavailable,
    timeout: HttpStatusCode.RequestTimeout,
    erreur: HttpStatusCode.InternalServerError,
}

/** Demande de crédit en cours (en attente / en examen) la plus récente :
 * alimente `demande` (objet, montant, durée) et `garanties` du brouillon. */
function demandeEnCours(rows: any[], taux_usd_cdf?: number) {
    const enCours = rows.map(r => (r.toJSON ? r.toJSON() : r)).filter((c: any) => c.status === 0 || c.status === 2)
    const derniere = enCours.sort((a: any, b: any) => b.id - a.id)[0]
    if (!derniere) return { demande: {}, garanties: undefined as any[] | undefined, a_completer: (l: string[]) => l }
    const { demande, garanties } = projeterDemandeDossier(derniere, taux_usd_cdf)
    const a_completer = (l: string[]) => l.filter(c =>
        !(c === 'demande.montant_cdf' && demande.montant_cdf !== undefined) &&
        !(c === 'garanties' && garanties !== undefined))
    return { demande, garanties, a_completer }
}

/** Construction pure du brouillon membre (sans toucher à `res`), réutilisée
 * par brouillonMembre() et genererDossierMembre(). */
async function construireDossierMembre(id_membre: string | number): Promise<Record<string, any> | null> {
    const user = await Users.findOne({ where: { id: id_membre } })
    if (!(user instanceof Users)) {
        return null
    }
    const membre = user.toJSON() as any

    const [hasmember, parcellesRows, creditsRows, livraisonsRows, configs] = await Promise.all([
        Hasmembers.findOne({ where: { TblEcomUserId: id_membre } }),
        Parcelles.findAll({ where: { id_user: id_membre } }),
        Credits.findAll({ where: { id_user: id_membre }, order: [['id', 'ASC']] }),
        Historiquesmembersstocks.findAll({ where: { TblEcomUserId: id_membre }, order: [['id', 'ASC']] }),
        Configs.findOne({ where: { id: 1 } }),
    ])

    const vieCoop = hasmember instanceof Hasmembers ? hasmember.toJSON() as any : null
    const taux_usd_cdf = configs instanceof Configs ? (configs.toJSON() as any).taux_change : undefined

    const saisonsAgregees = agregerSaisonsMembre(livraisonsRows.map(l => l.toJSON() as any))
    const saisons = saisonsAgregees.map(s => ({
        code: s.code,
        annee: s.annee,
        quantite_vendue_kg: s.quantite_vendue_kg,
        ventes_cdf: s.ventes_cdf,
    }))

    const credits_anterieurs = mapCreditsAnterieurs(creditsRows.map(c => c.toJSON() as any))

    // Champs que la plateforme ne connaît pas et qui sont propres à
    // la demande en cours - un agent doit les compléter avant la
    // génération finale (voir genererDossierMembre / verifierCompletudeGeneration).
    const enCours = demandeEnCours(creditsRows, taux_usd_cdf)
    const _a_completer: string[] = enCours.a_completer([
        'demande.montant_cdf', 'demande.echeances', 'demande.taux_cout_total',
        'garanties', 'engagements', 'risques', 'pieces_jointes',
        'consentement', 'signataires', 'institution', 'lieu_emission',
    ])
    if (saisons.length === 0) {
        _a_completer.push('saisons (aucune livraison enregistrée pour ce membre)')
    } else if (saisonsAgregees.some(s => s.lignes_sans_prix > 0)) {
        _a_completer.push('saisons[].ventes_cdf (prix historique inconnu pour certaines livraisons antérieures à ce correctif)')
    }
    if (membre.statut_verification !== 'verifie') {
        _a_completer.push('pieces_disponibles.identite_verifiee (KYC pas encore vérifié par un agent)')
    }

    return {
        type: 'membre',
        reference: `BROUILLON-MBR-${id_membre}`,
        date_emission: new Date().toISOString().slice(0, 10),
        lieu_emission: null,
        taux_usd_cdf,
        demo: false,
        institution: null,
        demandeur: {
            nom: membre.nom,
            postnom: membre.postnom,
            prenom: membre.prenom,
            phone: membre.phone,
            email: membre.email,
            membre_depuis: membre.annee_adhesion ? `${membre.annee_adhesion}-01-01` : null,
        },
        parcelles: parcellesRows.map(p => p.toJSON()),
        saisons,
        vie_cooperative: vieCoop ? { cotisations_a_jour: vieCoop.is_payed === 1 } : null,
        credits_anterieurs,
        pieces_disponibles: {
            identite_verifiee: membre.statut_verification === 'verifie',
            consentement: !!membre.consent_accepted,
        },
        demande: enCours.demande,
        garanties: enCours.garanties || [],
        engagements: [],
        risques: [],
        pieces_jointes: [],
        _a_completer,
    }
}

/** Construction pure du brouillon coopérative, réutilisée par
 * brouillonCooperative() et genererDossierCooperative(). */
async function construireDossierCooperative(id_cooperative: string | number): Promise<Record<string, any> | null> {
    const coop = await Cooperatives.findOne({ where: { id: id_cooperative } })
    if (!(coop instanceof Cooperatives)) {
        return null
    }
    const cooperative = coop.toJSON() as any

    const [commandesRows, creditsCoopRows, creditsMembreRows, hasmembersRows, configs, ventesDirectes] = await Promise.all([
        Commandes.findAll({ where: { id_cooperative } }),
        Credits.findAll({ where: { id_cooperative, type_credit: 'cooperative' }, order: [['id', 'ASC']] }),
        Credits.findAll({ where: { id_cooperative, type_credit: 'member' } }),
        Hasmembers.findAll({ where: { TblEcomCooperativeId: id_cooperative } }),
        Configs.findOne({ where: { id: 1 } }),
        ventesDirectesValidees(id_cooperative),
    ])

    const userIds = hasmembersRows.map(h => (h.toJSON() as any).TblEcomUserId).filter(Boolean)
    const usersRows = userIds.length ? await Users.findAll({ where: { id: userIds }, attributes: ['id', 'sexe'] }) : []

    const taux_usd_cdf = configs instanceof Configs ? (configs.toJSON() as any).taux_change : undefined
    const commandes = commandesRows.map(c => c.toJSON() as any)
    // Vente au comptoir : vérifiable (4) si payée par Mobile Money, seulement déclarée (3) si payée en espèces.
    const comptoir = ventesDirectesEnCdf(ventesDirectes, taux_usd_cdf).map((v, i) => ({ date: v.date, prix_total: v.montant, state: ventesDirectes[i].mode === 'mobile_money' ? 4 : 3 }))
    const saisons = agregerSaisonsCooperative([...commandes.map((c: any) => ({ ...c, date: c.date ?? c.createdAt })), ...comptoir])
    const credits_anterieurs = mapCreditsAnterieurs(creditsCoopRows.map(c => c.toJSON() as any))
    const taux_remboursement_interne_pct = calculerTauxRemboursementInterne(creditsMembreRows.map(c => c.toJSON() as any))
    const composition = calculerCompositionCooperative(usersRows.map(u => u.toJSON() as any))

    // date_creation vient désormais du modèle (déclarée à la demande ou
    // complétée à la validation par le super_admin - voir
    // controller.cooperatives.ts demande()/valider()) - seulement listée
    // dans _a_completer si vraiment absente, au lieu de systématiquement.
    const enCours = demandeEnCours(creditsCoopRows, taux_usd_cdf)
    const _a_completer: string[] = enCours.a_completer([
        'cooperative.derniere_assemblee', 'cooperative.comite_membres',
        'cooperative.comptabilite_tenue', 'pieces_disponibles.etats_financiers_audites', 'pieces_disponibles.assurance_recolte',
        'pieces_disponibles.agrement_verifie (isformel est une déclaration, pas une vérification documentaire)',
        'demande.montant_cdf', 'demande.echeances', 'demande.taux_cout_total',
        'garanties', 'engagements', 'risques', 'pieces_jointes', 'consentement', 'signataires', 'institution', 'lieu_emission',
    ])
    if (!cooperative.date_creation) {
        _a_completer.unshift('cooperative.date_creation')
    }
    if (saisons.length === 0) {
        _a_completer.push('saisons (aucune vente enregistrée pour cette coopérative)')
    }
    if (taux_remboursement_interne_pct === null) {
        _a_completer.push('cooperative.taux_remboursement_interne_pct (aucun crédit membre encore clôturé)')
    }
    if (!cooperative.nombre_membres_declares) {
        _a_completer.push('cooperative.nombre_membres_declares (effectif déclaré manquant - progression de digitalisation non calculable)')
    }

    const taux_digitalisation_membres = cooperative.nombre_membres_declares
        ? Math.round((composition.membres_actifs / cooperative.nombre_membres_declares) * 100)
        : null

    return {
        type: 'cooperative',
        reference: `BROUILLON-COOP-${id_cooperative}`,
        date_emission: new Date().toISOString().slice(0, 10),
        lieu_emission: null,
        taux_usd_cdf,
        demo: false,
        institution: null,
        cooperative: {
            cooperative: cooperative.cooperative,
            sigle: cooperative.sigle,
            adresse: cooperative.adresse,
            phone: cooperative.phone,
            email: cooperative.email,
            num_enregistrement: cooperative.num_enregistrement,
            date_creation: cooperative.date_creation ?? null,
            membres_actifs: composition.membres_actifs,
            femmes: composition.femmes,
            nombre_membres_declares: cooperative.nombre_membres_declares ?? null,
            taux_digitalisation_membres,
            taux_remboursement_interne_pct,
        },
        encaissements: repartirEncaissements({ commandes, ventes: ventesDirectes, taux_change: taux_usd_cdf, depuis: ilYADouzeMois() }),
        saisons,
        credits_anterieurs,
        pieces_disponibles: {
            // isformel est une déclaration en base, pas une vérification
            // documentaire à part - traité comme une déclaration, pas une
            // preuve d'agrément vérifié.
            agrement_verifie: false,
        },
        demande: enCours.demande,
        garanties: enCours.garanties || [],
        engagements: [],
        risques: [],
        pieces_jointes: [],
        _a_completer,
    }
}

/** Fusionne le brouillon avec body.completion, bloque (406) si des champs
 * obligatoires manquent encore, puis appelle kivugreen_rapport_credit.
 * Partagé par les deux profils (membre/coopérative). */
async function genererEtRepondre(
    res: Response,
    brouillon: Record<string, any> | null,
    introuvable: string,
    completion: any,
    format: any,
    contexte: { type: 'membre' | 'cooperative'; id_membre?: number; id_cooperative?: number; genere_par?: number | null },
): Promise<void> {
    if (!brouillon) {
        Responder(res, HttpStatusCode.NotFound, introuvable)
        return
    }
    if (!FORMATS_VALIDES.includes(format)) {
        Responder(res, HttpStatusCode.NotAcceptable, `format doit valoir : ${FORMATS_VALIDES.join(', ')}`)
        return
    }
    const complet = appliquerCompletion(brouillon, completion || {}, process.env.KIVUGREEN_RAPPORT_VERIFICATION_URL)

    // BUG FIX : sans ça, le dossier FINAL (destiné à une banque) gardait la
    // référence placeholder du brouillon ("BROUILLON-MBR-..."), trompeur
    // pour un document censé être définitif. Ne s'applique que si la
    // complétion n'a pas explicitement fourni sa propre référence.
    if (!completion?.reference && String(complet.reference || '').startsWith('BROUILLON-')) {
        const prefixe = contexte.type === 'membre' ? 'MBR' : 'COOP'
        const idRef = contexte.id_membre ?? contexte.id_cooperative
        complet.reference = `DC-${prefixe}-${new Date().getFullYear()}-${idRef}`
    }

    const erreurs = verifierCompletudeGeneration(complet)
    if (erreurs.length > 0) {
        Responder(res, HttpStatusCode.NotAcceptable, { message: "Dossier incomplet pour la génération.", champs_manquants: erreurs })
        return
    }
    try {
        const resultat = await genererDossier({ donnees: complet, format })

        // Trace de génération pour l'endpoint public de vérification
        // (reference+empreinte) - ne bloque jamais la réponse si l'écriture
        // échoue, le dossier a déjà été produit avec succès.
        try {
            await DossiersCredit.create({
                reference: resultat.reference,
                type: contexte.type,
                id_membre: contexte.id_membre ?? null,
                id_cooperative: contexte.id_cooperative ?? null,
                empreinte: resultat.empreinte,
                score: resultat.score,
                classe: resultat.classe,
                format: resultat.format,
                genere_par: contexte.genere_par ?? null,
            } as any)
        } catch (erreurTrace) {
            console.error('[genererEtRepondre] Échec de l\'enregistrement de la trace de génération:', erreurTrace)
        }

        Responder(res, HttpStatusCode.Ok, resultat)
    } catch (error: any) {
        if (error instanceof GenerationDossierError) {
            Responder(res, CODE_VERS_STATUT[error.code] || HttpStatusCode.InternalServerError, error.message)
            return
        }
        Responder(res, HttpStatusCode.InternalServerError, error)
    }
}

export const __controllersDossiersCredit = {
    brouillonMembre: async (req: Request, res: Response) => {
        const { id_membre } = req.params as any
        if (!id_membre) return Responder(res, HttpStatusCode.NotAcceptable, "This request must have at least id_membre !")
        try {
            const dossier = await construireDossierMembre(id_membre)
            if (!dossier) {
                return Responder(res, HttpStatusCode.NotFound, `Membre avec id:::${id_membre} introuvable !`)
            }
            return Responder(res, HttpStatusCode.Ok, dossier)
        } catch (error) {
            return Responder(res, HttpStatusCode.InternalServerError, error)
        }
    },

    /**
     * Fusionne le brouillon avec les champs saisis pour la demande en cours
     * (body.completion) et appelle kivugreen_rapport_credit pour produire
     * le dossier final. Bloque (406) si des champs obligatoires manquent
     * encore après complétion, plutôt que de laisser passer un dossier
     * incomplet ou de deviner les valeurs manquantes.
     */
    genererDossierMembre: async (req: Request, res: Response) => {
        const { id_membre } = req.params as any
        const { format, completion, demo } = req.body as any
        if (!id_membre) return Responder(res, HttpStatusCode.NotAcceptable, "This request must have at least id_membre !")
        // SECURITY: un dossier démo ne doit jamais être généré sur ce chemin
        // (c'est le chemin de production, pas celui des exemples fictifs).
        // appliquerCompletion() force aussi demo=false en défense en
        // profondeur, mais on refuse explicitement une tentative délibérée.
        if (demo === true) {
            return Responder(res, HttpStatusCode.NotAcceptable, "La génération en mode démo n'est pas autorisée sur ce point d'entrée.")
        }
        try {
            const brouillon = await construireDossierMembre(id_membre)
            const { currentuser } = req as any
            return await genererEtRepondre(res, brouillon, `Membre avec id:::${id_membre} introuvable !`, completion, format, {
                type: 'membre', id_membre: parseInt(id_membre), genere_par: currentuser?.__id,
            })
        } catch (error) {
            return Responder(res, HttpStatusCode.InternalServerError, error)
        }
    },

    /**
     * Les deux SEULS indicateurs de gouvernance/remboursement interne
     * réellement calculables aujourd'hui pour une coopérative (voir le
     * rapport de préparation bancaire) : composition (membres/femmes,
     * via Hasmembers+Users) et taux de remboursement interne (via les
     * crédits 'member' déjà clôturés). Le reste (AG, comité, audit,
     * assurance récolte...) n'a aucune donnée source - jamais fabriqué,
     * toujours listé dans `_a_completer`.
     */
    indicateursCooperative: async (req: Request, res: Response) => {
        const { id_cooperative } = req.params as any
        if (!id_cooperative) return Responder(res, HttpStatusCode.NotAcceptable, "This request must have at least id_cooperative !")
        try {
            const [creditsRows, hasmembersRows, coop] = await Promise.all([
                Credits.findAll({ where: { id_cooperative, type_credit: 'member' } }),
                Hasmembers.findAll({ where: { TblEcomCooperativeId: id_cooperative } }),
                Cooperatives.findOne({ where: { id: id_cooperative }, attributes: ['date_creation', 'nombre_membres_declares'] }),
            ])

            const userIds = hasmembersRows.map(h => (h.toJSON() as any).TblEcomUserId).filter(Boolean)
            const usersRows = userIds.length ? await Users.findAll({ where: { id: userIds }, attributes: ['id', 'sexe'] }) : []

            const taux_remboursement_interne_pct = calculerTauxRemboursementInterne(creditsRows.map(c => c.toJSON() as any))
            const composition = calculerCompositionCooperative(usersRows.map(u => u.toJSON() as any))
            const { date_creation, nombre_membres_declares } = (coop?.toJSON() as any) || {}
            const taux_digitalisation_membres = nombre_membres_declares
                ? Math.round((composition.membres_actifs / nombre_membres_declares) * 100)
                : null

            const _a_completer: string[] = [
                'derniere_assemblee', 'comite_membres',
                'comptabilite_tenue', 'etats_financiers_audites', 'assurance_recolte',
            ]
            if (!date_creation) _a_completer.unshift('date_creation')
            if (!nombre_membres_declares) _a_completer.push('nombre_membres_declares (effectif déclaré manquant - progression de digitalisation non calculable)')
            if (taux_remboursement_interne_pct === null) {
                _a_completer.unshift('taux_remboursement_interne_pct (aucun crédit membre encore clôturé)')
            }

            return Responder(res, HttpStatusCode.Ok, {
                date_creation: date_creation ?? null,
                taux_remboursement_interne_pct,
                nombre_membres_declares: nombre_membres_declares ?? null,
                taux_digitalisation_membres,
                ...composition,
                _a_completer,
            })
        } catch (error) {
            return Responder(res, HttpStatusCode.InternalServerError, error)
        }
    },

    /**
     * Même logique que brouillonMembre, côté coopérative. Contrairement au
     * membre, les ventes (Commandes) ont déjà un prix réel figé par
     * transaction - aucune incertitude de prix à signaler ici. En revanche
     * la gouvernance (date_creation, AG, comité, audit...) n'a toujours
     * aucune donnée source : listée dans `_a_completer`, jamais fabriquée.
     */
    brouillonCooperative: async (req: Request, res: Response) => {
        const { id_cooperative } = req.params as any
        if (!id_cooperative) return Responder(res, HttpStatusCode.NotAcceptable, "This request must have at least id_cooperative !")
        try {
            const dossier = await construireDossierCooperative(id_cooperative)
            if (!dossier) {
                return Responder(res, HttpStatusCode.NotFound, `Coopérative avec id:::${id_cooperative} introuvable !`)
            }
            return Responder(res, HttpStatusCode.Ok, dossier)
        } catch (error) {
            return Responder(res, HttpStatusCode.InternalServerError, error)
        }
    },

    /** Même principe que genererDossierMembre(), côté coopérative. */
    genererDossierCooperative: async (req: Request, res: Response) => {
        const { id_cooperative } = req.params as any
        const { format, completion, demo } = req.body as any
        if (!id_cooperative) return Responder(res, HttpStatusCode.NotAcceptable, "This request must have at least id_cooperative !")
        if (demo === true) {
            return Responder(res, HttpStatusCode.NotAcceptable, "La génération en mode démo n'est pas autorisée sur ce point d'entrée.")
        }
        try {
            const brouillon = await construireDossierCooperative(id_cooperative)
            const { currentuser } = req as any
            return await genererEtRepondre(res, brouillon, `Coopérative avec id:::${id_cooperative} introuvable !`, completion, format, {
                type: 'cooperative', id_cooperative: parseInt(id_cooperative), genere_par: currentuser?.__id,
            })
        } catch (error) {
            return Responder(res, HttpStatusCode.InternalServerError, error)
        }
    },

    /**
     * Vérification publique (pas d'authentification - voir exludedRoutes
     * dans middleware.cookies.ts) d'un dossier déjà généré, via le QR code
     * imprimé sur le PDF/HTML (reference+empreinte). Ne confirme QUE
     * l'authenticité de la paire - ne renvoie jamais les données
     * financières complètes du dossier à un appelant anonyme, et ne
     * distingue pas "référence inconnue" de "empreinte invalide" (évite de
     * donner un oracle à qui chercherait à deviner une empreinte valide).
     */
    verifierDossier: async (req: Request, res: Response) => {
        const { ref, h } = req.query as any
        if (!ref || !h) return Responder(res, HttpStatusCode.NotAcceptable, "This request must have at least ref et h !")
        try {
            const trouve = await DossiersCredit.findOne({ where: { reference: ref, empreinte: h } })
            if (!trouve) {
                return Responder(res, HttpStatusCode.Ok, { valide: false })
            }
            const d = trouve.toJSON() as any
            return Responder(res, HttpStatusCode.Ok, {
                valide: true,
                type: d.type,
                score: d.score,
                classe: d.classe,
                date_generation: d.createdAt,
            })
        } catch (error) {
            return Responder(res, HttpStatusCode.InternalServerError, error)
        }
    },
}
