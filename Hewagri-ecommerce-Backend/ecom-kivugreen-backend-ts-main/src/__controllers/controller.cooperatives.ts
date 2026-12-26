import { v4 as uuidv4 } from "uuid"
import { Cooperatives } from "../__models/model.cooperatives"
import { libelleCentre } from "../__helpers/helper.centres"
import { Centres } from "../__models/model.centres"
const brutCentre = (r: any) => (r?.toJSON ? r.toJSON() : r)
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
import { Parcelles } from "../__models/model.parcelles"
import { Chefferies } from "../__models/model.chefferies"
import { Groupements } from "../__models/model.groupements"
import { Villages } from "../__models/model.villages"
import { agregerExploitationCooperative } from "../__helpers/helper.exploitationcooperative"
import { ServiceImage } from "../__services/services.images"
import { checkFileType, calcPriceAsSomme } from "../__helpers/helper.all"
import { hashPWD, comparePWD, isValidPin4 } from "../__helpers/helper.passwords"
import { genererCodeChiffres } from "../__helpers/helper.verroupin"
import { messageCoopActivee } from "../__helpers/helper.assistant"
import { enRDC } from "../__helpers/helper.meteo"
import { Middleware } from "../__middlewares/middleware.cookies"
import { Op } from "sequelize"
import { Commandes } from "../__models/model.commandes"
import { Credits } from "../__models/model.credits"
import { Historiquesmembersstocks } from "../__models/model.histories"
import { Stocks } from "../__models/model.stocks"
import { DossiersCredit } from "../__models/model.dossierscredit"
import { statusCommandes } from "../__enums/enum.statecommande"
import { calculerCompositionCooperative, calculerTauxRemboursementInterne, calculerStatistiquesTelephone } from "../__helpers/helper.dossierscredit"
import { calculerIndiceDigitalisation } from "../__helpers/helper.digitalisation"
import { calculerIndiceFormalisation, validerFormalisation, validerNouveauDocument, validerDocumentLegalCreation, validerMembresMinimum, CATEGORIES_DOCUMENTS, LIBELLES_CATEGORIES_DOCUMENTS } from "../__helpers/helper.formalisation"
import { PaiementsAdhesion } from "../__models/model.paiementsadhesion"
import { Produits } from "../__models/model.produits"
import { Configs } from "../__models/model.configs"
import { Retributions } from "../__models/model.retributions"
import { ControleQualites } from "../__models/model.controlequalite"
import { PreparationsCommande } from "../__models/model.preparationscommande"
import { Hasproducts } from "../__models/model.hasproducts"
import { Unites } from "../__models/model.unitemesures"
import { agregerProduction, agregerVentes, calculerReputation } from "../__helpers/helper.vitrinecooperative"
import { calculerCashFlowCooperative } from "../__helpers/helper.cashflowengine"
import { ventesDirectesValidees, ventesDirectesEnCdf } from "../__services/service.encaissements"
import { repartirEncaissements, ilYADouzeMois } from "../__helpers/helper.encaissements"
import { calculerCashFlowBancableCooperative, creditsEnDefaut, detteCreditsEnCdf, echeancesCreditsEnCdf } from "../__helpers/helper.cashflowbancable"
import { determinerStatutCarte, calculerPrixCarteDevise } from "../__helpers/helper.cartemembre"

const { POS_WEB_BASE_URL } = process.env

// Moyens de paiement déclarés à la création/demande (voir model.cooperatives.ts
// mobile_money/comptes_bancaires) - Mobile Money obligatoire (1 à 4 entrées),
// comptes bancaires facultatifs (0 à 4 entrées).
const OPERATEURS_MOBILE_MONEY = ['Airtel Money', 'M-Pesa', 'Orange Money', 'Afrimoney']

// multer (add(), multipart) laisse les champs non-fichier en chaînes - un
// tableau JSON doit donc être désérialisé ; demande() (JSON) reçoit déjà de
// vrais tableaux, que cette fonction laisse passer tels quels.
function parseJSONField(v: any): any {
    if (typeof v !== 'string') return v
    try { return JSON.parse(v) } catch { return null }
}

function validerMoyensPaiement(mobile_money: any, comptes_bancaires: any): string | null {
    if (!Array.isArray(mobile_money) || mobile_money.length < 1 || mobile_money.length > 4) {
        return "Au moins 1 et au maximum 4 moyens Mobile Money sont requis"
    }
    for (const mm of mobile_money) {
        if (!mm || !OPERATEURS_MOBILE_MONEY.includes(mm.operateur) || !mm.numero || !mm.nom_compte) {
            return "Chaque moyen Mobile Money doit avoir un opérateur valide (Airtel Money, M-Pesa, Orange Money, Afrimoney), un numéro et un nom de compte"
        }
    }
    return validerComptesBancaires(comptes_bancaires)
}
function validerComptesBancaires(comptes_bancaires: any): string | null {
    if (comptes_bancaires !== undefined && comptes_bancaires !== null) {
        if (!Array.isArray(comptes_bancaires) || comptes_bancaires.length > 4) {
            return "Au maximum 4 comptes bancaires sont acceptés"
        }
        for (const cb of comptes_bancaires) {
            if (!cb || !cb.nom_compte || !cb.numero_compte || !cb.banque) {
                return "Chaque compte bancaire doit avoir un nom de compte, un numéro de compte et une banque"
            }
        }
    }
    return null
}

// Comité de gestion (voir model.cooperatives.ts comite_gestion) - 0 ou
// plusieurs membres, chacun avec un rôle de la liste ou 'Autre' + précision.
const ROLES_COMITE = [
    'Président/Coordonnateur', 'Vice-président/Vice-coordonnateur', 'Secrétaire général',
    'Comptable/Trésorerie', 'Conseiller/Conseillère', 'Opérateur POS/Informaticien', 'Autre',
]

function validerComiteGestion(comite_gestion: any): string | null {
    if (comite_gestion === undefined || comite_gestion === null) return null
    if (!Array.isArray(comite_gestion)) return "Le comité de gestion doit être une liste de membres"
    for (const m of comite_gestion) {
        if (!m || !m.nom || !ROLES_COMITE.includes(m.role)) {
            return "Chaque membre du comité doit avoir un nom et un rôle valide"
        }
        if (m.role === 'Autre' && !m.autre_role) {
            return "Précisez le rôle ('autre_role') pour un membre du comité avec le rôle 'Autre'"
        }
    }
    return null
}

function validerCulturesCultivees(cultures: any): string | null {
    if (cultures === undefined || cultures === null) return null
    if (!Array.isArray(cultures) || cultures.some((c: any) => typeof c !== 'string' || !c.trim())) {
        return "Les cultures cultivées doivent être une liste de libellés non vides"
    }
    return null
}

// Parcelles communautaires (voir model.cooperatives.ts a_parcelles_communautaires/
// parcelles_communautaires) - déclaratif à ce stade, champs alignés sur
// model.parcelles.ts (code_parcelle, superficie_ha, adresse, culture...).
function validerParcellesCommunautaires(a_parcelles: any, parcelles: any): string | null {
    const aParcelles = a_parcelles === true || a_parcelles === 'true' || a_parcelles === '1' || a_parcelles === 1
    if (!aParcelles) return null
    if (!Array.isArray(parcelles) || parcelles.length < 1) {
        return "Si la coopérative possède des parcelles communautaires, au moins une parcelle doit être renseignée"
    }
    for (const p of parcelles) {
        if (!p || !p.code_parcelle || p.superficie_ha === undefined || p.superficie_ha === null || isNaN(parseFloat(p.superficie_ha))) {
            return "Chaque parcelle communautaire doit avoir un code/nom et une superficie (ha) numérique"
        }
    }
    return null
}

// Frais d'adhésion (montant, périodicité, période active/datée) et taux de
// commission prélevé par la coopérative sur chaque vente - voir
// model.cooperatives.ts et PaiementsAdhesion (suivi des paiements).
const PERIODICITES_ADHESION = ['unique', 'mensuelle', 'saisonniere', 'annuelle', 'datee']

function validerConfigFinanciere(body: any): string | null {
    if (body.frais_adhesion_montant !== undefined && !(parseFloat(body.frais_adhesion_montant) >= 0)) {
        return "`frais_adhesion_montant` doit être un nombre supérieur ou égal à 0 !"
    }
    if (body.frais_adhesion_periodicite !== undefined && !PERIODICITES_ADHESION.includes(body.frais_adhesion_periodicite)) {
        return `\`frais_adhesion_periodicite\` doit être l'une de : ${PERIODICITES_ADHESION.join(', ')} !`
    }
    if (body.taux_commission_vente !== undefined) {
        const taux = parseFloat(body.taux_commission_vente)
        if (isNaN(taux) || taux < 0 || taux > 100) return "`taux_commission_vente` doit être compris entre 0 et 100 !"
    }
    if (body.frais_adhesion_periode_debut && body.frais_adhesion_periode_fin) {
        if (new Date(body.frais_adhesion_periode_debut) > new Date(body.frais_adhesion_periode_fin)) {
            return "`frais_adhesion_periode_debut` doit être antérieure ou égale à `frais_adhesion_periode_fin` !"
        }
    }
    return null
}

/**
 * Surface, zone, cultures, types d'agriculture et ménages agrégés sur les
 * membres (et leurs parcelles) - voir helper.exploitationcooperative.ts.
 * Jamais bloquant : en cas d'erreur, le profil reste servi sans ce bloc.
 */
async function chargerExploitation(membres: any[], id_cooperative: number) {
    try {
        const ids = membres.map((m) => m.id)
        const parcelles = ids.length ? (await Parcelles.findAll({
            where: { id_user: ids, [Op.or]: [{ id_cooperative }, { id_cooperative: null }] } as any,
            attributes: ['id_user', 'superficie_ha', 'culture', 'culture_libre', 'type_agriculture', 'idprovince', 'idterritoire', 'idchefferie', 'idgroupement', 'idvillage'],
        })).map((p: any) => p.toJSON()) : []
        const ids_de = (champ: string) => [...new Set([...membres, ...parcelles].map((x: any) => Number(x[champ])).filter(Boolean))]
        const noms = async (Modele: any, champ: string, colonne: string) => {
            const l = ids_de(champ)
            if (!l.length) return {}
            const rows = await Modele.findAll({ where: { id: l }, attributes: ['id', colonne] })
            return Object.fromEntries(rows.map((r: any) => { const j = r.toJSON(); return [j.id, j[colonne]] }))
        }
        const [province, territoire, chefferie, groupement, village] = await Promise.all([
            noms(Provinces, 'idprovince', 'province'), noms(Territoires, 'idterritoire', 'territoire'),
            noms(Chefferies, 'idchefferie', 'chefferie_secteur'), noms(Groupements, 'idgroupement', 'groupement'), noms(Villages, 'idvillage', 'village'),
        ])
        return agregerExploitationCooperative({ membres, parcelles, noms: { province, territoire, chefferie, groupement, village } })
    } catch (error) {
        log("Exploitation coopérative non calculée ==> ", error)
        return null
    }
}

/** Nouveau code PIN envoyé au numéro de la coopérative, jamais affiché ailleurs ; l'ancien reste valable si l'envoi échoue. */
async function envoyerCodeAcces(coop: any): Promise<boolean> {
    const c = coop.toJSON() as any, pin = genererCodeChiffres(4)
    const pos = /^https:/.test(POS_WEB_BASE_URL || '') ? POS_WEB_BASE_URL! : 'https://pos.kivugreen.cd'
    const envoi = await Services.onSendSMS({
        is_flash: false, to: c.phone, nature: 'otp', contexte: 'code_acces_cooperative',
        content: messageCoopActivee({ responsable: parseJSONField(c.comite_gestion)?.[0]?.nom, cooperative: c.cooperative, phone: c.phone, pin, pos }),
    }).catch(() => null)
    if (envoi?.code !== 200) return false
    await coop.update({ pin_hash: await hashPWD({ plaintext: pin }) })
    return true
}

export const __controllerCooperatives = {
    /** Super administrateur : envoie un nouveau code d'accès au POS (code oublié, ou jamais reçu). */
    codeAcces: async (req: Request, res: Response) => {
        try {
            const coop = await Cooperatives.findOne({ where: { id: req.params.idcooperative } })
            if (!(coop instanceof Cooperatives)) return Responder(res, HttpStatusCode.NotFound, "Coopérative introuvable.")
            const c = coop.toJSON() as any
            if (c.statut !== 'active' || !c.phone) return Responder(res, HttpStatusCode.NotAcceptable, "La coopérative doit être active et avoir un numéro de téléphone.")
            if (!(await envoyerCodeAcces(coop))) return Responder(res, HttpStatusCode.FailedDependency, `Le code n'a pas pu être envoyé au ${c.phone}. Vérifiez que ce numéro a WhatsApp.`)
            return Responder(res, HttpStatusCode.Ok, `Un nouveau code d'accès a été envoyé au ${c.phone}.`)
        } catch (error) {
            log(error)
            return Responder(res, HttpStatusCode.InternalServerError, "Le code n'a pas pu être envoyé.")
        }
    },
    /**
     * Vitrine publique (page e-commerce /cooperatives/:id) : production sur
     * HewAgri, ventes livrées, moyens de paiement déclarés (oui / non) et
     * réputation calculée - voir helper.vitrinecooperative.ts. Aucune donnée
     * personnelle : ni membres, ni numéros de compte, ni clients.
     */
    vitrine: async (req: Request, res: Response) => {
        const id = parseInt(req.params.idcooperative)
        if (!id) return Responder(res, HttpStatusCode.NotAcceptable, "Coopérative invalide.")
        try {
            const brut = (r: any) => (r?.toJSON ? r.toJSON() : r)
            const coop = brut(await Cooperatives.findOne({ where: { id } }))
            if (!coop || (coop.statut && coop.statut !== 'active')) return Responder(res, HttpStatusCode.NotFound, "Coopérative introuvable.")
            const [apports, ventes, preparations, controles, credits, enLigne, nbMembres] = await Promise.all([
                Historiquesmembersstocks.findAll({ where: { TblEcomCooperativeId: id } as any, attributes: ['qte', 'TblEcomProduitId', 'TblEcomUnitesmesureId', 'createdAt'] }),
                Commandes.findAll({ where: { id_cooperative: id }, attributes: ['transaction', 'qte', 'state', 'createdby'] }),
                PreparationsCommande.findAll({ where: { id_cooperative: id }, attributes: ['etape', 'penalite_appliquee'] }),
                ControleQualites.findAll({ where: { id_cooperative: id }, attributes: ['statut_conformite'] }),
                Credits.findAll({ where: { id_cooperative: id }, attributes: ['statut_remboursement'] }),
                Hasproducts.findAll({ where: { TblEcomCooperativeId: id, est_en_ligne: true } as any, attributes: ['TblEcomProduitId'] }),
                Hasmembers.count({ where: { TblEcomCooperativeId: id } as any }),
            ])
            const lignes = (apports || []).map(brut)
            const idsProduits = [...new Set(lignes.map((l: any) => l.TblEcomProduitId).filter(Boolean))]
            const idsUnites = [...new Set(lignes.map((l: any) => l.TblEcomUnitesmesureId).filter(Boolean))]
            const [produits, unites] = await Promise.all([
                idsProduits.length ? Produits.findAll({ where: { id: idsProduits }, attributes: ['id', 'produit'] }) : [],
                idsUnites.length ? Unites.findAll({ where: { id: idsUnites }, attributes: ['id', 'unity'] }) : [],
            ])
            const nomProduit = new Map((produits as any[]).map(brut).map((p: any) => [p.id, p.produit]))
            const nomUnite = new Map((unites as any[]).map(brut).map((u: any) => [u.id, u.unity]))
            const production = agregerProduction(lignes.map((l: any) => ({
                produit: nomProduit.get(l.TblEcomProduitId) || 'Produit', unite: nomUnite.get(l.TblEcomUnitesmesureId) || null, qte: l.qte, date: l.createdAt,
            })))
            const formalisation = calculerIndiceFormalisation({
                isformel: coop.isformel, forme_juridique: coop.forme_juridique, documents: coop.documents,
                comptes_bancaires: coop.comptes_bancaires, compte_mobile_money_business: coop.compte_mobile_money_business,
            })
            const liste = (v: any) => { if (Array.isArray(v)) return v; try { const x = JSON.parse(v || '[]'); return Array.isArray(x) ? x : [] } catch { return [] } }
            const reputation = calculerReputation({
                preparations: (preparations || []).map(brut), controles: (controles || []).map(brut), credits: (credits || []).map(brut),
                formalisation: formalisation?.score_total ?? null,
            })
            return Responder(res, HttpStatusCode.Ok, {
                id,
                production,
                ventes: agregerVentes((ventes || []).map(brut)),
                produits_en_ligne: new Set((enLigne || []).map((h: any) => brut(h).TblEcomProduitId)).size,
                membres_enregistres: nbMembres || 0,
                // Oui / non seulement : jamais les numéros de compte.
                finances: {
                    compte_bancaire: liste(coop.comptes_bancaires).length > 0,
                    mobile_money_pro: coop.compte_mobile_money_business === true || Number(coop.compte_mobile_money_business) === 1 || liste(coop.mobile_money).length > 0,
                },
                reputation,
                sur_hewagri_depuis: coop.createdAt || null,
                date_creation: coop.date_creation || null,
            })
        } catch (error) {
            log("Vitrine coopérative ==> ", error)
            return Responder(res, HttpStatusCode.InternalServerError, "La vitrine de la coopérative n'a pas pu être chargée.")
        }
    },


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

            // Profil coopérative unifié (POS mobile/Admin/E-commerce consomment
            // tous ce même endpoint) : digitalisation + composition genre
            // calculées ICI, une seule fois - voir helper.digitalisation.ts.
            const [row, nbApprovisionnements, nbCommandes] = await Promise.all([
                Cooperatives.findOne({
                    where: {
                        id: idcooperative
                    },
                    include: [
                        {
                            model: Provinces,
                            required: false,
                        },
                        {
                            model: Territoires,
                            required: false,
                        },
                        {
                            model: Users,
                            required: false,
                            attributes: ['id', 'nom', 'postnom', 'prenom', 'phone', 'email', 'sexe', 'a_telephone', 'lien_proche', 'lien_proche_autre', 'nom_proche', 'telephone_proche']
                        }
                    ]
                }),
                Stocks.count({ where: { id_cooperative: idcooperative } }),
                Commandes.count({ where: { id_cooperative: idcooperative } }),
            ])

            if (row instanceof Cooperatives) {
                const coop = row.toJSON() as any
                // Membres lus via Hasmembers : l'include Users ci-dessus est résolu
                // sur l'association globale Cooperatives.belongsTo(Users)
                // (responsable, voir associations.ts) et ne ramenait donc
                // jamais les membres - composition, téléphones et digitalisation
                // restaient à 0.
                const liens = await Hasmembers.findAll({ where: { TblEcomCooperativeId: idcooperative } })
                const idsMembres = [...new Set(liens.map(h => (h.toJSON() as any).TblEcomUserId).filter(Boolean))]
                const membresRows = idsMembres.length
                    ? (await Users.findAll({ where: { id: idsMembres }, attributes: ['id', 'sexe', 'a_telephone', 'hectare_cultive', 'culturesPhares', 'typeAgriculture', 'taille_menage', 'idprovince', 'idterritoire', 'idchefferie', 'idgroupement', 'idvillage'] })).map(u => u.toJSON() as any)
                    : []
                const exploitation = await chargerExploitation(membresRows, Number(idcooperative))
                const composition = calculerCompositionCooperative(membresRows)
                const statistiques_telephone = calculerStatistiquesTelephone(membresRows)
                const digitalisation = calculerIndiceDigitalisation({
                    membres_declares: coop.nombre_membres_declares,
                    membres_reels: composition.membres_actifs,
                    profil: coop,
                    a_approvisionnements: nbApprovisionnements > 0,
                    a_commandes: nbCommandes > 0,
                })
                const formalisation = calculerIndiceFormalisation({
                    isformel: coop.isformel,
                    forme_juridique: coop.forme_juridique,
                    documents: coop.documents,
                    comptes_bancaires: coop.comptes_bancaires,
                    compte_mobile_money_business: coop.compte_mobile_money_business,
                })
                const indicateurs = {
                    exploitation,
                    membres_digitalises: composition.membres_actifs,
                    composition_genre: composition,
                    statistiques_telephone,
                    taux_digitalisation_membres: digitalisation.score_total,
                    digitalisation,
                    formalisation,
                }
                // Visiteur non connecté (route en auth optionnelle, voir
                // isOptionalAuthRoute) : vue publique uniquement - jamais la
                // liste des membres (téléphones, emails, contacts d'urgence),
                // ni comptes bancaires, documents ou données de paiement.
                if (!(req as any).currentuser) {
                    const { id, cooperative, sigle, adresse, description, logo, cultures_cultivees, nombre_membres_declares, isformel, forme_juridique, statut, date_creation, createdAt, centre_collecte_ville } = coop
                    // Localisation et ancienneté : aperçu public (survol d'une coopérative sur la boutique).
                    const localisation = { province: coop.__tbl_ecom_province?.province || null, territoire: coop.__tbl_ecom_territoire?.territoire || null, ville: centre_collecte_ville || null }
                    return Responder(res, HttpStatusCode.Ok, { id, cooperative, sigle, adresse, description, logo, cultures_cultivees, nombre_membres_declares, isformel, forme_juridique, statut, date_creation, inscrite_le: createdAt, localisation, ...indicateurs })
                }

                // Centre choisi dans la liste de l'administrateur (POS, carte « Centre de collecte »).
                const centreRow = coop.id_centre_collecte ? brutCentre(await Centres.findOne({ where: { id: coop.id_centre_collecte } }).catch(() => null)) : null
                const centre = centreRow ? { id: centreRow.id, nom: centreRow.nom, type: centreRow.type, ville: centreRow.ville, adresse: centreRow.adresse, libelle: libelleCentre(centreRow) } : null

                return Responder(res, HttpStatusCode.Ok, {
                    ...coop,
                    centre,
                    exploitation,
                    membres_digitalises: composition.membres_actifs,
                    composition_genre: composition,
                    statistiques_telephone,
                    // Champ historique conservé (score global), désormais la
                    // formule pondérée 60/20/20 plutôt que le simple ratio.
                    taux_digitalisation_membres: digitalisation.score_total,
                    digitalisation,
                    formalisation,
                })
            } else {
                return Responder(res, HttpStatusCode.NotFound, row)
            }
        } catch (error) {
            return Responder(res, HttpStatusCode.InternalServerError, error)
        }
    },
    /**
     * Mini-dashboard complet d'une coopérative - réservé au super_admin
     * (superAdminOnly, voir routes.cooperatives.ts). Centralise profil,
     * progression de digitalisation, KPIs (ventes/approvisionnements/
     * stocks/crédits), dernier dossier de crédit généré et un journal
     * d'activités récentes. Filtre optionnel par période via
     * ?date_debut=&date_fin= (ISO) sur commandes/crédits.
     * NOTE : les paiements (Paiements) n'ont pas de id_cooperative direct
     * (seulement createdby + reference de transaction) - les corréler
     * proprement demanderait une jointure via Commandes, volontairement
     * hors périmètre ici ; idem pour les dossiers de crédit MEMBRE (jamais
     * id_cooperative - voir genererDossierMembre), seuls les dossiers de
     * type 'cooperative' sont donc inclus.
     */
    dashboard: async (req: Request, res: Response) => {
        const { idcooperative } = req.params as any
        const { date_debut, date_fin } = req.query as any
        try {
            const coop = await Cooperatives.findOne({ where: { id: idcooperative } })
            if (!(coop instanceof Cooperatives)) return Responder(res, HttpStatusCode.NotFound, "Coopérative introuvable !")
            const c = coop.toJSON() as any

            const whereDate: any = {}
            if (date_debut || date_fin) {
                whereDate.createdAt = {
                    ...(date_debut ? { [Op.gte]: new Date(date_debut) } : {}),
                    ...(date_fin ? { [Op.lte]: new Date(date_fin) } : {}),
                }
            }

            const [hasmembersRows, commandesRows, approRows, stocksRows, creditsCoopRows, creditsMembreRows, dernierDossier, paiementsAdhesionRows, retributionsRows, controlesRows, configRow, ventesDirectes] = await Promise.all([
                Hasmembers.findAll({ where: { TblEcomCooperativeId: idcooperative } }),
                Commandes.findAll({ where: { id_cooperative: idcooperative, ...whereDate } }),
                Historiquesmembersstocks.findAll({ where: { TblEcomCooperativeId: idcooperative, ...whereDate } }),
                Stocks.findAll({ where: { id_cooperative: idcooperative, ...whereDate } }),
                Credits.findAll({ where: { id_cooperative: idcooperative, type_credit: 'cooperative', ...whereDate }, order: [['id', 'DESC']] }),
                Credits.findAll({ where: { id_cooperative: idcooperative, type_credit: 'member', ...whereDate }, order: [['id', 'DESC']] }),
                DossiersCredit.findOne({ where: { id_cooperative: idcooperative, type: 'cooperative' }, order: [['id', 'DESC']] }),
                PaiementsAdhesion.findAll({ where: { TblEcomCooperativeId: idcooperative } }),
                Retributions.findAll({ where: { id_cooperative: idcooperative, statut: 'reussi' } }),
                ControleQualites.findAll({ where: { id_cooperative: idcooperative } }),
                Configs.findOne({ order: [['id', 'DESC']] }),
                ventesDirectesValidees(idcooperative, whereDate),
            ])

            const userIds = hasmembersRows.map(h => (h.toJSON() as any).TblEcomUserId).filter(Boolean)
            const usersRows = userIds.length ? await Users.findAll({ where: { id: userIds }, attributes: ['id', 'sexe', 'a_telephone'] }) : []
            const usersJson = usersRows.map(u => u.toJSON() as any)
            const composition = calculerCompositionCooperative(usersJson)
            const statistiques_telephone = calculerStatistiquesTelephone(usersJson)
            const digitalisation = calculerIndiceDigitalisation({
                membres_declares: c.nombre_membres_declares,
                membres_reels: composition.membres_actifs,
                profil: c,
                a_approvisionnements: approRows.length > 0,
                a_commandes: commandesRows.length > 0,
            })
            const taux_digitalisation_membres = digitalisation.score_total
            const formalisation = calculerIndiceFormalisation({
                isformel: c.isformel,
                forme_juridique: c.forme_juridique,
                documents: c.documents,
                comptes_bancaires: c.comptes_bancaires,
                compte_mobile_money_business: c.compte_mobile_money_business,
            })

            const commandesJson = commandesRows.map(r => r.toJSON() as any)
            // Une commande livrée a été payée avant : elle reste une vente (même règle que helper.encaissements.ts).
            const commandesPayees = commandesJson.filter(cmd => [statusCommandes['payed'], statusCommandes['shiiped']].includes(cmd.state))
            const creditsCoopJson = creditsCoopRows.map(r => r.toJSON() as any)
            const creditsMembreJson = creditsMembreRows.map(r => r.toJSON() as any)
            const taux_remboursement_interne_pct = calculerTauxRemboursementInterne(creditsMembreJson)
            const dossierJson = dernierDossier ? (dernierDossier.toJSON() as any) : null

            // Frais d'adhésion : "à jour" = au moins un paiement enregistré
            // pour la période active déclarée (frais_adhesion_periode_actuelle).
            // Sans période active configurée, le suivi reste vide (rien à
            // comparer) plutôt que de deviner une période.
            const paiementsAdhesionJson = paiementsAdhesionRows.map(r => r.toJSON() as any)

            // Moteur de cash flow coopérative (voir helper.cashflowengine.ts) :
            // encaissements = ventes nettes (part coopérative, déjà nette de la
            // commission KivuGreen) + adhésions ; décaissements = rétributions
            // versées + pénalités QC + échéances des crédits coopérative actifs.
            const taux_change = (configRow?.toJSON() as any)?.taux_change
            const creditsCoopActifs = creditsCoopJson.filter((cr: any) => cr.status === 1 && cr.statut_remboursement === 'en_cours')
            // Ancienne commande sans montant net enregistré : laissée hors de la trésorerie, sinon elle crée une saison à 0.
            const ventes_nettes = [
                ...commandesPayees.filter((c: any) => c.montant_net_cooperative != null).map((c: any) => ({ date: c.createdAt, montant: Number(c.montant_net_cooperative) || 0 })),
                ...ventesDirectesEnCdf(ventesDirectes, taux_change),
            ]
            const cashflow = calculerCashFlowCooperative({
                ventes_nettes,
                adhesions: paiementsAdhesionJson.map((p: any) => ({ date: p.createdAt, montant: Number(p.montant) || 0 })),
                retributions_versees: retributionsRows.map(r => { const d = r.toJSON() as any; return { date: d.createdAt, montant: Number(d.montant) || 0 } }),
                penalites: controlesRows.map(r => { const d = r.toJSON() as any; return { date: d.createdAt, montant: Number(d.penalite_montant) || 0 } }),
                echeances_credits: echeancesCreditsEnCdf(creditsCoopActifs, taux_change),
                taux_change,
            })
            // Cash Flow BANCABLE coopérative (voir helper.cashflowbancable.ts) -
            // DISTINCT de `cashflow` ci-dessus (vue financière générale) :
            // réservé à l'analyse de crédit côté banque (scan QR, dossier de
            // crédit), avec décaissements détaillés par nature et marge
            // saisonnière - utilisé notamment quand ce dashboard est consulté
            // via controller.banks.ts scanQr() sur une carte coopérative.
            const cashflow_bancable = { dette: detteCreditsEnCdf(creditsCoopActifs, taux_change), defaut: creditsEnDefaut(creditsCoopJson, taux_change), ...calculerCashFlowBancableCooperative({
                ventes_nettes,
                adhesions: paiementsAdhesionJson.map((p: any) => ({ date: p.createdAt, montant: Number(p.montant) || 0 })),
                retributions_versees: retributionsRows.map(r => { const d = r.toJSON() as any; return { date: d.createdAt, montant: Number(d.montant) || 0 } }),
                penalites: controlesRows.map(r => { const d = r.toJSON() as any; return { date: d.createdAt, montant: Number(d.penalite_montant) || 0 } }),
                echeances_credits: echeancesCreditsEnCdf(creditsCoopActifs, taux_change),
                taux_change,
            }) }
            const periodeActuelle = c.frais_adhesion_periode_actuelle
            const paiementsPeriodeActuelle = periodeActuelle ? paiementsAdhesionJson.filter(p => p.periode === periodeActuelle) : []
            const membresAJourIds = new Set(paiementsPeriodeActuelle.map(p => p.TblEcomUserId))
            const totalMembres = hasmembersRows.length
            const membresAJour = periodeActuelle ? hasmembersRows.filter(h => membresAJourIds.has((h.toJSON() as any).TblEcomUserId)).length : 0
            const total_encaisse_periode = paiementsPeriodeActuelle.reduce((s, p) => s + (p.montant || 0), 0)

            // Commission coopérative : montants snapshotés sur chaque Commandes
            // payée (voir Services.placecommande) - jamais recalculés après coup.
            // Les commandes antérieures à l'ajout de ce champ (NULL) comptent
            // pour 0 dans l'agrégat plutôt que de fausser la somme (NaN).
            const avecMontantPar0SiAbsent = (col: string) => commandesPayees.map(c => ({ ...c, [col]: c[col] || 0 }))
            const commission_cooperative = calcPriceAsSomme({ array: avecMontantPar0SiAbsent('montant_commission_cooperative'), column: 'montant_commission_cooperative' })
            const net_producteurs = calcPriceAsSomme({ array: avecMontantPar0SiAbsent('montant_net_producteur'), column: 'montant_net_producteur' })

            const activites_recentes = [
                ...commandesJson.map(d => ({ type: 'commande', date: d.createdAt, reference: d.transaction, libelle: `Commande #${d.id} - ${d.prix_total ?? 0} ${d.currency ?? ''}`.trim(), statut: d.state })),
                ...creditsCoopJson.map(d => ({ type: 'credit_cooperative', date: d.date_validation || d.createdAt, reference: `#${d.id}`, libelle: `Crédit coopérative - ${d.montant ?? 0} ${d.currency ?? ''}`.trim(), statut: d.statut_remboursement })),
                ...creditsMembreJson.map(d => ({ type: 'credit_membre', date: d.date_validation || d.createdAt, reference: `#${d.id}`, libelle: `Crédit membre - ${d.montant ?? 0} ${d.currency ?? ''}`.trim(), statut: d.statut_remboursement })),
                ...(dossierJson ? [{ type: 'dossier_credit', date: dossierJson.createdAt, reference: dossierJson.reference, libelle: `Dossier de crédit généré (score ${dossierJson.score ?? '-'}/100, classe ${dossierJson.classe ?? '-'})`, statut: dossierJson.classe }] : []),
                ...paiementsAdhesionJson.map(d => ({ type: 'paiement_adhesion', date: d.createdAt, reference: `#${d.id}`, libelle: `Paiement adhésion (${d.periode}) - ${d.montant ?? 0}`, statut: d.periode })),
            ]
                .filter(a => a.date)
                .sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime())
                .slice(0, 20)

            return Responder(res, HttpStatusCode.Ok, {
                profil: { ...c, membres_digitalises: composition.membres_actifs, taux_digitalisation_membres, digitalisation, formalisation },
                membres: composition,
                statistiques_telephone,
                kpis: {
                    ventes: {
                        count: commandesPayees.length,
                        valorisation: calcPriceAsSomme({ array: commandesPayees, column: 'prix_total' }),
                        commission_cooperative,
                        net_producteurs,
                    },
                    approvisionnements: { count: approRows.length, quantite_totale: approRows.reduce((s, r) => s + ((r.toJSON() as any).qte || 0), 0) },
                    stocks: { count: stocksRows.length },
                    credits: {
                        cooperative: { count: creditsCoopJson.length },
                        membre: { count: creditsMembreJson.length, taux_remboursement_interne_pct },
                    },
                    adhesions: {
                        periode_actuelle: periodeActuelle || null,
                        total_membres: totalMembres,
                        membres_a_jour: membresAJour,
                        membres_en_attente: periodeActuelle ? totalMembres - membresAJour : totalMembres,
                        total_encaisse_periode,
                    },
                },
                dossier_credit: dossierJson ? { reference: dossierJson.reference, score: dossierJson.score, classe: dossierJson.classe, date: dossierJson.createdAt } : null,
                cashflow,
                cashflow_bancable,
                activites_recentes,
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

        const mobile_money = parseJSONField(req.body.mobile_money)
        const comptes_bancaires = parseJSONField(req.body.comptes_bancaires)
        const comite_gestion = parseJSONField(req.body.comite_gestion)
        const cultures_cultivees = parseJSONField(req.body.cultures_cultivees)
        const parcelles_communautaires = parseJSONField(req.body.parcelles_communautaires)
        const erreurValidation = validerMoyensPaiement(mobile_money, comptes_bancaires)
            || validerComiteGestion(comite_gestion)
            || validerCulturesCultivees(cultures_cultivees)
            || validerParcellesCommunautaires(req.body.a_parcelles_communautaires, parcelles_communautaires)
            || validerConfigFinanciere(req.body)
            || validerFormalisation(isformel, req.body.forme_juridique)
        if (erreurValidation) return Responder(res, HttpStatusCode.NotAcceptable, erreurValidation)

        let payload = { ...req.body }
        delete payload.pin
        payload.mobile_money = mobile_money
        payload.comptes_bancaires = comptes_bancaires ?? []
        payload.comite_gestion = comite_gestion ?? []
        payload.cultures_cultivees = cultures_cultivees ?? []
        payload.a_parcelles_communautaires = req.body.a_parcelles_communautaires === true || req.body.a_parcelles_communautaires === 'true' || req.body.a_parcelles_communautaires === '1'
        payload.parcelles_communautaires = payload.a_parcelles_communautaires ? parcelles_communautaires : []
        if (payload.frais_adhesion_montant !== undefined) payload.frais_adhesion_montant = parseFloat(payload.frais_adhesion_montant)
        if (payload.taux_commission_vente !== undefined) payload.taux_commission_vente = parseFloat(payload.taux_commission_vente)
        // Documents ajoutés progressivement (voir ajouterDocument()) - jamais
        // directement ici, toujours [] à la création.
        payload.documents = []
        payload.compte_mobile_money_business = req.body.compte_mobile_money_business === true || req.body.compte_mobile_money_business === 'true' || req.body.compte_mobile_money_business === '1'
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
        const { id_territoire, id_province, coordonnees_gps, adresse, phone, email, num_enregistrement, isformel, forme_juridique, compte_mobile_money_business, sigle, cooperative, id_adjoint, id_responsable, description, id_category, date_creation, nombre_membres_declares, pin,
            frais_adhesion_montant, frais_adhesion_periodicite, frais_adhesion_periode_actuelle, frais_adhesion_periode_debut, frais_adhesion_periode_fin, taux_commission_vente } = req.body as any
        if (pin !== undefined && !isValidPin4(pin)) return Responder(res, HttpStatusCode.NotAcceptable, "Le code PIN doit comporter exactement 4 chiffres !")
        const erreurConfigFinanciere = validerConfigFinanciere(req.body)
        if (erreurConfigFinanciere) return Responder(res, HttpStatusCode.NotAcceptable, erreurConfigFinanciere)
        // Validé seulement si `isformel` est explicitement inclus dans CETTE
        // requête (mise à jour partielle - ne force pas la ressaisie de
        // forme_juridique si seul un autre champ est modifié).
        if (isformel !== undefined) {
            const erreurFormalisation = validerFormalisation(isformel, forme_juridique)
            if (erreurFormalisation) return Responder(res, HttpStatusCode.NotAcceptable, erreurFormalisation)
        }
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
                forme_juridique,
                compte_mobile_money_business: compte_mobile_money_business !== undefined
                    ? (compte_mobile_money_business === true || compte_mobile_money_business === 'true' || compte_mobile_money_business === '1')
                    : undefined,
                sigle,
                cooperative,
                id_adjoint,
                id_responsable,
                description,
                id_category,
                date_creation,
                nombre_membres_declares: nombre_membres_declares !== undefined ? parseInt(nombre_membres_declares) : undefined,
                frais_adhesion_montant: frais_adhesion_montant !== undefined ? parseFloat(frais_adhesion_montant) : undefined,
                frais_adhesion_periodicite,
                frais_adhesion_periode_actuelle,
                frais_adhesion_periode_debut,
                frais_adhesion_periode_fin,
                taux_commission_vente: taux_commission_vente !== undefined ? parseFloat(taux_commission_vente) : undefined,
                ...(pin_hash ? { pin_hash } : {})
            })
                .then(U => Responder(res, HttpStatusCode.Ok, U))
                .catch(Err => Responder(res, HttpStatusCode.InternalServerError, Err))
        } catch (error) {
            return Responder(res, HttpStatusCode.InternalServerError, error)
        }
    },

    /**
     * Mise à jour du LOGO uniquement - endpoint dédié, léger, utilisable par
     * un responsable de SA PROPRE coopérative (requireManagementRole +
     * ownCooperativeParam, voir routes.cooperatives.ts), contrairement à
     * update() ci-dessus qui reste superAdminOnly pour les champs plus
     * sensibles (num_enregistrement, taux de commission, etc.).
     */
    /**
     * Centre de la coopérative (POS, gestionnaire de la coopérative) : elle le
     * CHOISIT parmi les centres de l'administrateur (model.centres.ts) - lieu
     * de départ de ses produits, relié aux villes par les trajets de l'admin
     * sur lesquels les transporteurs fixent leur prix (helper.trajets.ts).
     * id_centre null : retire le centre.
     */
    updateCentreCollecte: async (req: Request, res: Response) => {
        const { idcooperative } = req.params as any
        const brutId = req.body?.id_centre
        const idCentre = brutId === null || brutId === '' || brutId === undefined ? null : Number(brutId)
        if (idCentre !== null && (!Number.isInteger(idCentre) || idCentre <= 0)) return Responder(res, HttpStatusCode.NotAcceptable, { message: "Choisissez un centre dans la liste." })
        try {
            const coop = await Cooperatives.findOne({ where: { id: idcooperative } })
            if (!(coop instanceof Cooperatives)) return Responder(res, HttpStatusCode.NotFound, { message: "Coopérative introuvable." })
            let centre: any = null
            if (idCentre !== null) {
                centre = brutCentre(await Centres.findOne({ where: { id: idCentre, actif: true } }))
                if (!centre) return Responder(res, HttpStatusCode.NotAcceptable, { message: "Ce centre n'existe pas ou n'est plus actif." })
            }
            const c: any = coop
            const avant = { id_centre_collecte: c.id_centre_collecte ?? null, centre_collecte_ville: c.centre_collecte_ville ?? null, centre_collecte_adresse: c.centre_collecte_adresse ?? null }
            const apres = { id_centre_collecte: centre ? Number(centre.id) : null, centre_collecte_ville: centre?.ville ?? null, centre_collecte_adresse: centre?.adresse ?? null }
            await coop.update(apres as any)
            const { currentuser } = req as any
            Services.enregistrerAudit({
                entite: 'Cooperatives', id_entite: Number(idcooperative), action: 'centre_collecte', acteur_id: currentuser?.__id,
                avant, apres, contexte: 'POS - profil coopérative',
            })
            return Responder(res, HttpStatusCode.Ok, { ...apres, centre: centre ? { id: centre.id, nom: centre.nom, type: centre.type, ville: centre.ville, adresse: centre.adresse, libelle: libelleCentre(centre) } : null })
        } catch (error) {
            return Responder(res, HttpStatusCode.InternalServerError, error)
        }
    },

    updateLogo: async (req: Request, res: Response) => {
        const { idcooperative } = req.params as any
        const logoFile = (req.files as any)?.logo?.[0]
        if (!logoFile) return Responder(res, HttpStatusCode.NotAcceptable, "Ce champ fichier est requis : logo.")
        const { mimetype } = logoFile
        const type: false | any = checkFileType({ as: 'img', mimetype })
        if (!type) return Responder(res, HttpStatusCode.NotAcceptable, "Le logo doit être une image valide (jpg, png, webp).")
        try {
            const coop = await Cooperatives.findOne({ where: { id: idcooperative } })
            if (!(coop instanceof Cooperatives)) return Responder(res, HttpStatusCode.NotFound, "Coopérative introuvable !")

            const uploadResult: any = await new Promise((resolve) => {
                ServiceImage.onUploadImage({
                    inputs: { file: req, saveas: 'as_image', type: 'logo' },
                    callBack: (err: any, done: any) => resolve(done),
                })
            })
            if (uploadResult?.code !== 200) return Responder(res, HttpStatusCode.NotAcceptable, "Erreur lors du téléversement du logo.")

            await coop.update({ logo: uploadResult.data.fullpath })
            return Responder(res, HttpStatusCode.Ok, coop)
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
            coordonnees_gps, isformel, forme_juridique, compte_mobile_money_business, date_creation, nombre_membres_declares, pin, mobile_money, comptes_bancaires,
            comite_gestion, cultures_cultivees, a_parcelles_communautaires, parcelles_communautaires } = req.body as any
        if (!cooperative || !phone || !adresse) return Responder(res, HttpStatusCode.NotAcceptable, "This request must have at least cooperative, phone et adresse !")
        if (pin !== undefined && !isValidPin4(pin)) return Responder(res, HttpStatusCode.NotAcceptable, "Le code PIN doit comporter exactement 4 chiffres !")
        const mobileMoney = parseJSONField(mobile_money)
        const comptesBancaires = parseJSONField(comptes_bancaires)
        const comiteGestion = parseJSONField(comite_gestion)
        const culturesCultivees = parseJSONField(cultures_cultivees)
        const parcellesCommunautaires = parseJSONField(parcelles_communautaires)
        const erreurValidation = validerMoyensPaiement(mobileMoney, comptesBancaires)
            || validerComiteGestion(comiteGestion)
            || validerCulturesCultivees(culturesCultivees)
            || validerParcellesCommunautaires(a_parcelles_communautaires, parcellesCommunautaires)
            || validerFormalisation(isformel, forme_juridique)
            || validerMembresMinimum(isformel, forme_juridique, nombre_membres_declares)
        if (erreurValidation) return Responder(res, HttpStatusCode.NotAcceptable, erreurValidation)
        // express-fileupload : un champ fichier est un objet (tableau s'il est
        // envoyé plusieurs fois) - le logo était lu à tort comme un tableau
        // (`logo?.[0]`) et donc toujours ignoré.
        const premierFichier = (f: any) => (Array.isArray(f) ? f[0] : f) || undefined
        // Au moins UN document légal est exigé au dépôt de la demande ; les
        // autres pièces s'ajoutent ensuite (ajouterDocument()).
        const { document_categorie, document_libelle } = req.body as any
        const documentLegal = premierFichier((req.files as any)?.document)
        const erreurDocument = validerDocumentLegalCreation(document_categorie, documentLegal)
        if (erreurDocument) return Responder(res, HttpStatusCode.NotAcceptable, erreurDocument)
        const aParcelles = a_parcelles_communautaires === true || a_parcelles_communautaires === 'true' || a_parcelles_communautaires === '1'
        try {
            // Une seule demande en attente par numéro de téléphone (la route est
            // publique : évite les doublons et les envois répétés).
            const enCours = await Cooperatives.findOne({ where: { phone, statut: 'en_attente' }, attributes: ['id'] })
            if (enCours) return Responder(res, HttpStatusCode.NotAcceptable, "Une demande est déjà en cours d'examen pour ce numéro de téléphone.")
            // Logo FACULTATIF ici (contrairement à add(), réservé au
            // super_admin) - demande() reste un formulaire léger utilisable
            // depuis l'e-commerce (/devenir-cooperative) ou le POS.
            let logoPath: string | undefined
            const logoFile = premierFichier((req.files as any)?.logo)
            if (logoFile) {
                const { mimetype } = logoFile
                const type: false | any = checkFileType({ as: 'img', mimetype })
                if (!type) return Responder(res, HttpStatusCode.NotAcceptable, "Le logo doit être une image valide (jpg, png, webp).")
                const uploadResult: any = await new Promise((resolve) => {
                    ServiceImage.onUploadImage({
                        inputs: { file: req, saveas: 'as_image', type: 'logo' },
                        callBack: (err: any, done: any) => resolve(done),
                    })
                })
                if (uploadResult?.code === 200) logoPath = uploadResult.data.fullpath
                else return Responder(res, HttpStatusCode.NotAcceptable, "Erreur lors du téléversement du logo.")
            }

            if (Array.isArray((req.files as any)?.document)) (req.files as any).document = documentLegal
            const upDoc = await Services.uploadfile({ inputs: { file: req, saveas: 'as_docs', type: 'document' } }).catch(() => null)
            if (upDoc?.code !== 200) return Responder(res, HttpStatusCode.NotAcceptable, "Échec du téléversement du document légal.")
            const formeChoisie = (CATEGORIES_DOCUMENTS as any)[forme_juridique]
            const documents = [{
                categorie: document_categorie,
                type: formeChoisie?.obligatoires?.includes(document_categorie) ? 'obligatoire' : 'additionnel',
                libelle: (typeof document_libelle === 'string' && document_libelle.trim()) || LIBELLES_CATEGORIES_DOCUMENTS[document_categorie] || undefined,
                fichier: upDoc.data.fullpath,
                date_ajout: new Date().toISOString().slice(0, 10),
                id: uuidv4(),
                statut: 'en_attente',
                source: 'cooperative',
            }]

            const pin_hash = pin ? await hashPWD({ plaintext: pin }) : undefined
            const coop = await Cooperatives.create({
                ...(logoPath ? { logo: logoPath } : {}),
                cooperative, phone, email, adresse, sigle, description,
                id_category: id_category !== undefined ? parseInt(id_category) : undefined,
                id_province: id_province !== undefined ? parseInt(id_province) : undefined,
                id_territoire: id_territoire !== undefined ? parseInt(id_territoire) : undefined,
                coordonnees_gps,
                isformel: isformel !== undefined ? parseInt(isformel) : 0,
                forme_juridique: forme_juridique || null,
                compte_mobile_money_business: compte_mobile_money_business === true || compte_mobile_money_business === 'true' || compte_mobile_money_business === '1',
                documents,
                date_creation,
                nombre_membres_declares: nombre_membres_declares !== undefined ? parseInt(nombre_membres_declares) : undefined,
                mobile_money: mobileMoney,
                comptes_bancaires: comptesBancaires ?? [],
                comite_gestion: comiteGestion ?? [],
                cultures_cultivees: culturesCultivees ?? [],
                a_parcelles_communautaires: aParcelles,
                parcelles_communautaires: aParcelles ? parcellesCommunautaires : [],
                num_enregistrement: randomLongNumber({ length: 12 }),
                statut: 'en_attente',
                demande_par: currentuser?.__id,
                pin_hash
            } as any)
            // Réponse minimale : jamais pin_hash (le defaultScope ne s'applique
            // pas à l'instance renvoyée par create()).
            const { id, num_enregistrement, statut } = coop.toJSON() as any
            return Responder(res, HttpStatusCode.Ok, { id, cooperative, num_enregistrement, statut })
        } catch (error) {
            return Responder(res, HttpStatusCode.InternalServerError, error)
        }
    },

    /**
     * La coopérative complète elle-même son profil (POS, après validation).
     * Les comptes de paiement ne s'ajoutent que s'il n'y en a aucun : les
     * changer ensuite passe par l'administration (détournement de fonds).
     * Province et territoire : même règle, ils ne se complètent que s'ils manquent.
     */
    completerProfil: async (req: Request, res: Response) => {
        const b = (req.body || {}) as any
        try {
            const coop = await Cooperatives.findOne({ where: { id: req.params.idcooperative } })
            if (!(coop instanceof Cooperatives)) return Responder(res, HttpStatusCode.NotFound, "Coopérative introuvable.")
            const c = coop.toJSON() as any, maj: Record<string, any> = {}
            const texte = (v: any, max: number) => String(v ?? '').replace(/\s+/g, ' ').trim().slice(0, max)
            for (const [k, max] of [['sigle', 40], ['description', 250], ['adresse', 250]] as const) if (b[k] !== undefined) maj[k] = texte(b[k], max)
            if (maj.adresse === '') return Responder(res, HttpStatusCode.NotAcceptable, "Indiquez l'adresse de la coopérative.")
            if (b.email !== undefined) { maj.email = texte(b.email, 160); if (maj.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(maj.email)) return Responder(res, HttpStatusCode.NotAcceptable, "L'adresse e-mail n'est pas valide.") }
            if (b.date_creation) { if (!/^\d{4}-\d{2}-\d{2}$/.test(b.date_creation) || isNaN(Date.parse(b.date_creation)) || Date.parse(b.date_creation) > Date.now()) return Responder(res, HttpStatusCode.NotAcceptable, 'La date de création doit être passée, au format AAAA-MM-JJ.'); maj.date_creation = b.date_creation }
            if (b.nombre_membres_declares !== undefined) { const n = Number(b.nombre_membres_declares); if (!Number.isInteger(n) || n < 1 || n > 100000) return Responder(res, HttpStatusCode.NotAcceptable, 'Le nombre de membres doit être un nombre entier.'); maj.nombre_membres_declares = n }
            if (b.forme_juridique) {
                const erreur = validerFormalisation(1, b.forme_juridique) || validerMembresMinimum(1, b.forme_juridique, maj.nombre_membres_declares ?? c.nombre_membres_declares)
                if (!c.isformel || erreur) return Responder(res, HttpStatusCode.NotAcceptable, erreur || 'Votre coopérative est déclarée informelle : la forme juridique se demande par la formalisation.')
                maj.forme_juridique = b.forme_juridique
            }
            if (b.cultures_cultivees !== undefined) { const erreur = validerCulturesCultivees(b.cultures_cultivees); if (erreur) return Responder(res, HttpStatusCode.NotAcceptable, erreur); maj.cultures_cultivees = (b.cultures_cultivees || []).slice(0, 40).map((x: string) => texte(x, 60)) }
            if (b.comite_gestion !== undefined) { const erreur = validerComiteGestion(b.comite_gestion); if (erreur) return Responder(res, HttpStatusCode.NotAcceptable, erreur); maj.comite_gestion = (b.comite_gestion || []).slice(0, 30).map((m: any) => ({ nom: texte(m.nom, 100), role: m.role, ...(m.role === 'Autre' ? { autre_role: texte(m.autre_role, 60) } : {}), ...(m.telephone ? { telephone: texte(m.telephone, 20) } : {}) })) }
            if (b.mobile_money !== undefined) {
                if ((parseJSONField(c.mobile_money) || []).length) return Responder(res, HttpStatusCode.NotAcceptable, "Vos comptes de paiement sont déjà enregistrés. Contactez HewAgri pour les changer.")
                const erreur = validerMoyensPaiement(b.mobile_money, undefined)
                if (erreur) return Responder(res, HttpStatusCode.NotAcceptable, erreur)
                maj.mobile_money = b.mobile_money.map((x: any) => ({ operateur: x.operateur, numero: texte(x.numero, 20), nom_compte: texte(x.nom_compte, 100) }))
            }
            if (b.comptes_bancaires !== undefined) {
                if ((parseJSONField(c.comptes_bancaires) || []).length) return Responder(res, HttpStatusCode.NotAcceptable, "Vos comptes bancaires sont déjà enregistrés. Contactez HewAgri pour les changer.")
                const erreur = Array.isArray(b.comptes_bancaires) ? validerComptesBancaires(b.comptes_bancaires) : 'Les comptes bancaires doivent être une liste.'
                if (erreur) return Responder(res, HttpStatusCode.NotAcceptable, erreur)
                maj.comptes_bancaires = b.comptes_bancaires.map((x: any) => ({ banque: texte(x.banque, 80), numero_compte: texte(x.numero_compte, 40), nom_compte: texte(x.nom_compte, 100) }))
            }
            if (b.id_province !== undefined || b.id_territoire !== undefined) {
                const province = Number(b.id_province ?? c.id_province), territoire = b.id_territoire ? Number(b.id_territoire) : null
                if ((c.id_province && c.id_province !== province) || (c.id_territoire && territoire && c.id_territoire !== territoire)) return Responder(res, HttpStatusCode.NotAcceptable, 'La province et le territoire sont déjà enregistrés. Contactez HewAgri pour les changer.')
                if (!(await Provinces.findOne({ where: { id: province || 0 } }))) return Responder(res, HttpStatusCode.NotAcceptable, 'Choisissez une province de la liste.')
                if (territoire !== null && !(await Territoires.findOne({ where: { id: territoire, idprovince: province } as any }))) return Responder(res, HttpStatusCode.NotAcceptable, 'Ce territoire ne fait pas partie de la province choisie.')
                maj.id_province = province
                if (territoire !== null) maj.id_territoire = territoire
            }
            if (b.coordonnees_gps) {
                const [lat, lon] = String(b.coordonnees_gps).split(',').map((x) => (x.trim() ? Number(x) : NaN))
                if (!enRDC(lat, lon)) return Responder(res, HttpStatusCode.NotAcceptable, 'Cette position GPS est hors de la RD Congo.')
                maj.coordonnees_gps = `${lat.toFixed(6)},${lon.toFixed(6)}`
            }
            if (b.a_parcelles_communautaires !== undefined) {
                const a = b.a_parcelles_communautaires === true, erreur = validerParcellesCommunautaires(a, b.parcelles_communautaires)
                if (erreur || (a && b.parcelles_communautaires.some((p: any) => !(Number(p.superficie_ha) > 0)))) return Responder(res, HttpStatusCode.NotAcceptable, erreur || "La superficie d'une parcelle doit être supérieure à 0.")
                maj.a_parcelles_communautaires = a
                maj.parcelles_communautaires = a ? b.parcelles_communautaires.slice(0, 10).map((p: any) => ({ ...p, code_parcelle: texte(p.code_parcelle, 80), superficie_ha: Number(p.superficie_ha), adresse: texte(p.adresse, 160), culture: texte(p.culture, 60) })) : []
            }
            if (!Object.keys(maj).length) return Responder(res, HttpStatusCode.NotAcceptable, 'Aucune information à enregistrer.')
            await coop.update(maj)
            return Responder(res, HttpStatusCode.Ok, maj)
        } catch (error) {
            log(error)
            return Responder(res, HttpStatusCode.InternalServerError, "Le profil n'a pas été enregistré. Réessayez.")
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
            // Une demande déposée sans code PIN (assistant WhatsApp, formulaire du
            // site) ne pourrait jamais se connecter au POS : un code lui est envoyé.
            const c = coop.toJSON() as any
            const { pin: _pin, pin_hash: _hash, ...complements } = (req.body || {}) as any
            const sansPin = ['en_attente', 'rejetee'].includes(c.statut) && c.phone && !(await Cooperatives.unscoped().findOne({ where: { id: c.id }, attributes: ['pin_hash'], raw: true }) as any)?.pin_hash
            await coop.update({ ...complements, statut: 'active', motif_rejet: null })
            const code_envoye = sansPin ? await envoyerCodeAcces(coop) : null
            const { pin_hash, ...vue } = coop.toJSON() as any
            return Responder(res, HttpStatusCode.Ok, { ...vue, code_envoye })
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
    },

    /**
     * Enregistre le paiement des frais d'adhésion d'un membre pour une
     * période - opération courante (POS/admin), réservée aux responsables de
     * gestion (requireManagementRole + ownCooperativeParam, voir
     * routes.cooperatives.ts), contrairement à la CONFIGURATION du montant/
     * taux (update(), superAdminOnly).
     */
    /**
     * Synthèse financière POS (frais d'adhésion + commissions coopérative/
     * KivuGreen-HewAgri) - réservée aux responsables de gestion de LEUR
     * PROPRE coopérative (requireManagementRole + ownCooperativeParam, voir
     * routes.cooperatives.ts) ; super_admin peut consulter n'importe
     * laquelle. Lecture seule - ne permet jamais de modifier un taux (voir
     * update(), superAdminOnly). Filtrable par saison (?campagne=&annee=,
     * dimension des approvisionnements/lots) et par date pour les ventes
     * (?date_debut=&date_fin=, les commandes n'ayant pas de saison propre) ;
     * ?periode= cible une période d'adhésion précise, sinon la période
     * active de la coopérative.
     */
    syntheseFinanciere: async (req: Request, res: Response) => {
        const { idcooperative } = req.params as any
        const { campagne, annee, periode, date_debut, date_fin } = req.query as any
        try {
            const coop = await Cooperatives.findOne({ where: { id: idcooperative } })
            if (!(coop instanceof Cooperatives)) return Responder(res, HttpStatusCode.NotFound, "Coopérative introuvable !")
            const c = coop.toJSON() as any

            Historiquesmembersstocks.belongsTo(Stocks)
            Historiquesmembersstocks.belongsTo(Produits)
            Historiquesmembersstocks.belongsTo(Users)
            PaiementsAdhesion.belongsTo(Users)

            const periodeFiltre = periode || c.frais_adhesion_periode_actuelle
            const whereStock: any = {}
            if (campagne) whereStock.campagne = campagne
            if (annee) whereStock.annee = parseInt(annee)
            const whereCommande: any = { id_cooperative: idcooperative }
            if (date_debut || date_fin) {
                whereCommande.createdAt = {
                    ...(date_debut ? { [Op.gte]: new Date(date_debut) } : {}),
                    ...(date_fin ? { [Op.lte]: new Date(date_fin) } : {}),
                }
            }

            const [hasmembersRows, paiementsRows, approRows, commandesRows, configRow, ventesDirectes] = await Promise.all([
                Hasmembers.findAll({ where: { TblEcomCooperativeId: idcooperative } }),
                periodeFiltre
                    ? PaiementsAdhesion.findAll({
                        where: { TblEcomCooperativeId: idcooperative, periode: periodeFiltre },
                        include: [{ model: Users, required: false, attributes: ['id', 'nom', 'postnom', 'prenom'] }],
                        order: [['id', 'DESC']],
                    })
                    : Promise.resolve([]),
                Historiquesmembersstocks.findAll({
                    where: { TblEcomCooperativeId: idcooperative },
                    include: [
                        { model: Stocks, required: true, where: whereStock, attributes: ['id', 'campagne', 'annee'] },
                        { model: Produits, required: false, attributes: ['id', 'produit'] },
                        { model: Users, required: false, attributes: ['id', 'nom', 'postnom', 'prenom'] },
                    ],
                    order: [['id', 'DESC']],
                }),
                Commandes.findAll({ where: whereCommande, order: [['id', 'DESC']] }),
                Configs.findOne({ order: [['id', 'DESC']] }),
                ventesDirectesValidees(idcooperative, whereCommande.createdAt ? { createdAt: whereCommande.createdAt } : {}),
            ])

            // --- Frais d'adhésion : cumul par membre pour déterminer à jour/en attente ---
            const paiementsJson = paiementsRows.map(r => r.toJSON() as any)
            const tarif = parseFloat(c.frais_adhesion_montant) || 0
            const cumulParMembre: Record<number, number> = {}
            for (const p of paiementsJson) {
                cumulParMembre[p.TblEcomUserId] = (cumulParMembre[p.TblEcomUserId] || 0) + (Number(p.montant) || 0)
            }
            const totalMembres = hasmembersRows.length
            const membresAJour = tarif > 0
                ? hasmembersRows.filter(h => (cumulParMembre[(h.toJSON() as any).TblEcomUserId] || 0) >= tarif).length
                : 0
            const totalEncaisse = paiementsJson.reduce((s, p) => s + (Number(p.montant) || 0), 0)

            // Situation de chaque membre pour la période (liste détaillée POS) :
            // a_jour / partiel / en_attente, ou non_configure sans barème.
            const idsMembresAdh = hasmembersRows.map(h => (h.toJSON() as any).TblEcomUserId).filter(Boolean)
            const usersAdh = idsMembresAdh.length
                ? (await Users.findAll({ where: { id: idsMembresAdh }, attributes: ['id', 'nom', 'postnom', 'prenom', 'phone', 'sexe'] })).map(u => u.toJSON() as any)
                : []
            const dernierPaiement: Record<number, any> = {}
            for (const p of paiementsJson) {
                const d = dernierPaiement[p.TblEcomUserId]
                if (!d || new Date(p.createdAt) > new Date(d)) dernierPaiement[p.TblEcomUserId] = p.date_paiement || p.createdAt
            }
            const adhesionConfiguree = tarif > 0 && !!periodeFiltre
            const membresAdhesion = usersAdh.map(u => {
                const paye = cumulParMembre[u.id] || 0
                const statut = !adhesionConfiguree ? 'non_configure' : paye >= tarif ? 'a_jour' : paye > 0 ? 'partiel' : 'en_attente'
                return { id: u.id, nom: u.nom, postnom: u.postnom, prenom: u.prenom, phone: u.phone, sexe: u.sexe, paye, reste: adhesionConfiguree ? Math.max(0, tarif - paye) : 0, statut, dernier_paiement: dernierPaiement[u.id] || null }
            }).sort((a, b) => b.reste - a.reste || String(a.nom || '').localeCompare(String(b.nom || '')))
            const membresPartiels = membresAdhesion.filter(m => m.statut === 'partiel').length

            // --- Commissions coopérative/KivuGreen : approvisionnements (saison) ---
            const approJson = approRows.map(r => r.toJSON() as any)
            const cumulCommissionCoopAppro = approJson.reduce((s, d) => s + (Number(d.montant_commission_cooperative) || 0), 0)
            const cumulKivugreenParStatut: Record<string, number> = { en_attente: 0, validee: 0, payee: 0 }
            for (const d of approJson) {
                const statut = d.statut_validation_kivugreen || 'en_attente'
                cumulKivugreenParStatut[statut] = (cumulKivugreenParStatut[statut] || 0) + (Number(d.montant_commission_kivugreen) || 0)
            }

            // --- Commissions coopérative : ventes (date, pas de saison propre) ---
            const commandesJson = commandesRows.map(r => r.toJSON() as any)
            const commandesPayees = commandesJson.filter(d => d.state === statusCommandes['payed'])
            const cumulCommissionCoopVentes = commandesPayees.reduce((s, d) => s + (Number(d.montant_commission_cooperative) || 0), 0)

            // --- Cartes membres PVC (tableau de bord POS) ---
            const { taux_change, commission_price, prix_carte_membre } = (configRow?.toJSON() as any) || { taux_change: 2800, commission_price: 0, prix_carte_membre: 5000 }
            const hasmembersJson = hasmembersRows.map(r => r.toJSON() as any)
            const statutsCartes = hasmembersJson.map(h => determinerStatutCarte({ date_achat_carte: h.date_achat_carte, date_expiration_carte: h.date_expiration_carte }))
            const cartes = {
                actives: statutsCartes.filter(s => s === 'active').length,
                expirees: statutsCartes.filter(s => s === 'expiree').length,
                a_commander: statutsCartes.filter(s => s === 'non_achetee').length,
                prix: {
                    CDF: calculerPrixCarteDevise({ prix_carte_cdf: prix_carte_membre || 5000, devise: 'CDF', taux_change }),
                    USD: calculerPrixCarteDevise({ prix_carte_cdf: prix_carte_membre || 5000, devise: 'USD', taux_change }),
                },
            }

            // --- Ventes encaissées par moyen de paiement (en ligne + comptoir) ---
            const debutMois = new Date(new Date().getFullYear(), new Date().getMonth(), 1)
            const repartir = (depuis: Date | null) => repartirEncaissements({ commandes: commandesJson, ventes: ventesDirectes, taux_change, depuis })

            return Responder(res, HttpStatusCode.Ok, {
                taux_change, commission_price,
                cartes,
                encaissements: { mois: repartir(debutMois), douze_mois: repartir(ilYADouzeMois()), tout: repartir(null) },
                profil: { id: c.id, cooperative: c.cooperative, sigle: c.sigle, taux_commission_vente: c.taux_commission_vente },
                filtre: { campagne: campagne || null, annee: annee ? parseInt(annee) : null, periode_adhesion: periodeFiltre || null, date_debut: date_debut || null, date_fin: date_fin || null },
                adhesions: {
                    tarif,
                    periodicite: c.frais_adhesion_periodicite,
                    periode_active: c.frais_adhesion_periode_actuelle,
                    total_membres: totalMembres,
                    membres_a_jour: membresAJour,
                    membres_en_attente: totalMembres - membresAJour,
                    membres_partiels: membresPartiels,
                    configure: adhesionConfiguree,
                    total_attendu: adhesionConfiguree ? tarif * totalMembres : 0,
                    reste_a_encaisser: membresAdhesion.reduce((s, m) => s + m.reste, 0),
                    membres: membresAdhesion,
                    total_encaisse: totalEncaisse,
                    historique: paiementsJson,
                },
                commissions_cooperative: {
                    cumul: {
                        approvisionnements: cumulCommissionCoopAppro,
                        ventes: cumulCommissionCoopVentes,
                        total: cumulCommissionCoopAppro + cumulCommissionCoopVentes,
                    },
                    historique_approvisionnements: approJson.map(d => ({
                        id: d.id,
                        produit: d.__tbl_ecom_produit?.produit,
                        membre: d.__tbl_ecom_user,
                        qte: d.qte,
                        prix_unitaire: d.prix_unitaire ?? null,
                        currency: d.currency || null,
                        montant_brut: (d.qte || 0) * (d.prix_unitaire || 0),
                        montant_commission_cooperative: d.montant_commission_cooperative,
                        statut_validation_kivugreen: d.statut_validation_kivugreen || 'en_attente',
                        campagne: d.__tbl_ecom_stock?.campagne,
                        annee: d.__tbl_ecom_stock?.annee,
                        date: d.createdAt,
                    })),
                    historique_ventes: commandesPayees.map(d => ({
                        id: d.id,
                        montant_brut: d.prix_total,
                        taux_commission_applique: d.taux_commission_applique,
                        montant_commission_cooperative: d.montant_commission_cooperative,
                        date: d.createdAt,
                    })),
                },
                commissions_kivugreen: {
                    cumul: cumulKivugreenParStatut,
                    historique: approJson.map(d => {
                        const dateLimite = d.date_validation_qualite
                            ? new Date(new Date(d.date_validation_qualite).getTime() + 7 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10)
                            : null
                        return {
                            id: d.id,
                            produit: d.__tbl_ecom_produit?.produit,
                            montant_commission_kivugreen: d.montant_commission_kivugreen,
                            membre: d.__tbl_ecom_user,
                            qte: d.qte,
                            prix_unitaire: d.prix_unitaire ?? null,
                            currency: d.currency || null,
                            statut_validation_kivugreen: d.statut_validation_kivugreen || 'en_attente',
                            date_validation_qualite: d.date_validation_qualite || null,
                            date_paiement_kivugreen: d.date_paiement_kivugreen || null,
                            date_limite_paiement: dateLimite,
                            date: d.createdAt,
                        }
                    }),
                },
            })
        } catch (error) {
            return Responder(res, HttpStatusCode.InternalServerError, error)
        }
    },

    /**
     * Ajout PROGRESSIF d'un document (pièce obligatoire, additionnelle,
     * import-export ou bancaire - voir helper.formalisation.ts) - un seul
     * document à la fois, jamais un lot complet imposé d'un coup. Réservé
     * aux responsables de gestion de LEUR PROPRE coopérative
     * (requireManagementRole + ownCooperativeParam, voir routes.cooperatives.ts),
     * comme payerAdhesion() ci-dessous.
     */
    ajouterDocument: async (req: Request, res: Response) => {
        const { idcooperative } = req.params as any
        const { categorie, type, libelle } = req.body as any
        const fichierUpload = (req.files as any)?.fichier
        const erreur = validerNouveauDocument(categorie, type, fichierUpload)
        if (erreur) return Responder(res, HttpStatusCode.NotAcceptable, erreur)
        try {
            const coop = await Cooperatives.findOne({ where: { id: idcooperative } })
            if (!(coop instanceof Cooperatives)) return Responder(res, HttpStatusCode.NotFound, "Coopérative introuvable !")

            const { code, data } = await Services.uploadfile({ inputs: { file: req, saveas: 'as_docs', type: 'fichier' } })
            if (code !== 200) return Responder(res, HttpStatusCode.NotAcceptable, "Échec de l'upload du document !")
            const { fullpath } = data

            const documentsActuels = Array.isArray((coop.toJSON() as any).documents) ? (coop.toJSON() as any).documents : []
            // Chaque pièce attend la vérification de l'administration
            // (controller.formalisation.ts verifierDocument()) avant de compter
            // dans l'indice de formalisation.
            const documents = [...documentsActuels, {
                id: uuidv4(),
                categorie,
                type: type || 'additionnel',
                libelle: libelle || LIBELLES_CATEGORIES_DOCUMENTS[categorie] || undefined,
                fichier: fullpath,
                date_ajout: new Date().toISOString().slice(0, 10),
                statut: 'en_attente',
                source: 'cooperative',
                ajoute_par: (req as any).currentuser?.__id ?? null,
            }]
            await coop.update({ documents })
            return Responder(res, HttpStatusCode.Ok, { documents })
        } catch (error) {
            return Responder(res, HttpStatusCode.InternalServerError, error)
        }
    },

    payerAdhesion: async (req: Request, res: Response) => {
        const { idcooperative } = req.params as any
        const { id_membre, montant, periode, date_paiement } = req.body as any
        const { currentuser } = req as any
        if (!id_membre || montant === undefined || !(parseFloat(montant) > 0)) {
            return Responder(res, HttpStatusCode.NotAcceptable, "This request must have at least id_membre et montant (> 0) !")
        }
        try {
            const coop = await Cooperatives.findOne({ where: { id: idcooperative } })
            if (!(coop instanceof Cooperatives)) return Responder(res, HttpStatusCode.NotFound, "Coopérative introuvable !")
            const { frais_adhesion_periode_actuelle, frais_adhesion_montant } = coop.toJSON() as any

            const periodeAppliquee = periode || frais_adhesion_periode_actuelle
            if (!periodeAppliquee) return Responder(res, HttpStatusCode.NotAcceptable, "Aucune période active n'est configurée pour cette coopérative (frais_adhesion_periode_actuelle) - précisez `periode` ou configurez-la au préalable.")

            const membre = await Hasmembers.findOne({ where: { TblEcomUserId: id_membre, TblEcomCooperativeId: idcooperative } })
            if (!membre) return Responder(res, HttpStatusCode.NotFound, "Ce membre n'appartient pas à cette coopérative !")

            // Unicité/solde : le tarif (frais_adhesion_montant) est le montant dû
            // pour LA période - un membre déjà à jour ne peut pas repayer, et un
            // paiement ne peut jamais faire dépasser le solde restant dû (évite
            // les doublons/erreurs de saisie au POS).
            const tarif = parseFloat(frais_adhesion_montant) || 0
            if (tarif > 0) {
                const paiementsExistants = await PaiementsAdhesion.findAll({
                    where: { TblEcomUserId: id_membre, TblEcomCooperativeId: idcooperative, periode: periodeAppliquee }
                })
                const montantDejaPaye = paiementsExistants.reduce((s, p) => s + (Number((p.toJSON() as any).montant) || 0), 0)
                const soldeRestant = tarif - montantDejaPaye
                if (soldeRestant <= 0) {
                    return Responder(res, HttpStatusCode.Conflict, `Ce membre est déjà à jour des frais d'adhésion pour la période ${periodeAppliquee}.`)
                }
                if (parseFloat(montant) > soldeRestant) {
                    return Responder(res, HttpStatusCode.NotAcceptable, `Le montant (${montant}) dépasse le solde restant dû pour cette période (${soldeRestant}).`)
                }
            }

            const paiement = await PaiementsAdhesion.create({
                TblEcomCooperativeId: parseInt(idcooperative),
                TblEcomUserId: parseInt(id_membre),
                montant: parseFloat(montant),
                periode: periodeAppliquee,
                date_paiement: date_paiement || new Date().toISOString().slice(0, 10),
                createdby: currentuser?.__id,
            } as any)
            return Responder(res, HttpStatusCode.Ok, paiement)
        } catch (error) {
            return Responder(res, HttpStatusCode.InternalServerError, error)
        }
    }
}