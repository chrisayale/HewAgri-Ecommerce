import { STATUT_PAIEMENT } from "../__helpers/helper.paiementwebhook";
import { Request, Response } from "express";
import { Op } from "sequelize";
import { log } from "console";
import { HttpStatusCode } from "../__enums/enum.httpsstatuscode";
import { Responder } from "../__helpers/helper.responseserver";
import { saisonAgricole, statutCommande } from "../__helpers/helper.production";
import { LIBELLES_MODALITE, Modalite } from "../__helpers/helper.transport";
import { Commandes } from "../__models/model.commandes";
import { CommandesLots } from "../__models/model.commandeslots";
import { Cooperatives } from "../__models/model.cooperatives";
import { Historiquesmembersstocks } from "../__models/model.histories";
import { Livraisons } from "../__models/model.livraisons";
import { Paiements } from "../__models/model.payements";
import { Produits } from "../__models/model.produits";
import { Provinces } from "../__models/model.provinces";
import { Stocks } from "../__models/model.stocks";
import { Territoires } from "../__models/model.territoires";
import { Typelivraisons } from "../__models/model.typelivraison";
import { Unites } from "../__models/model.unitemesures";
import { Users } from "../__models/model.users";
import { ZonesLivraison } from "../__models/model.zoneslivraison";
import { Emballages } from "../__models/model.emballages";
import { dimensionsEmballage } from "../__helpers/helper.emballage";

/** Unité de vente : l'emballage (« Sac bande rouge ») si le produit en a un, sinon l'unité de mesure. */
const uniteVente = (p: any, u: any): string => (p?.id_emballage && p?.unite_mesure) || u?.unity || ''

const json = (r: any) => (r?.toJSON ? r.toJSON() : r)
const parId = <T extends { id?: any }>(rows: any[]) => new Map<number, T>(rows.map((r) => [Number(json(r).id), json(r)]))
const arrondi = (n: number) => Math.round((Number(n) || 0) * 1000) / 1000

/** Statut du paiement FlexPay (Paiements.status, voir STATUT_PAIEMENT). */
function statutPaiement(p: any, etatCommande: number) {
    if (Number(etatCommande) >= 2 && Number(etatCommande) !== 1) return { code: 'paye', libelle: 'Payé' }
    if (!p) return { code: 'non_initie', libelle: 'Non initié' }
    if (Number(p.status) === STATUT_PAIEMENT.PAYE) return { code: 'paye', libelle: 'Payé' }
    if (Number(p.status) === STATUT_PAIEMENT.ECHOUE) return { code: 'echoue', libelle: 'Paiement échoué' }
    return { code: 'en_attente', libelle: 'En attente de confirmation' }
}

/**
 * Données complètes d'une commande pour la facture et le bon de livraison
 * (accès par référence de transaction, comme /list/bytransaction). Le code
 * de remise n'est JAMAIS renvoyé : il sert de preuve de possession au
 * client (SMS) lors de la remise.
 */
export const __controllerDocumentsCommande = {
    /**
     * "Mes achats" : une entrée par commande (transaction) du client connecté,
     * avec articles, transport, total réellement facturé et statut.
     */
    mesAchats: async (req: Request, res: Response) => {
        const { currentuser } = req as any
        if (!currentuser?.__id) return Responder(res, HttpStatusCode.Unauthorized, "Connectez-vous pour voir vos achats.")
        try {
            const commandes = (await Commandes.findAll({ where: { createdby: currentuser.__id }, order: [['id', 'DESC']] })).map(json) as any[]
            const transactions = Array.from(new Set(commandes.map((c) => c.transaction)))
            if (transactions.length === 0) return Responder(res, HttpStatusCode.Ok, { count: 0, rows: [] })
            const [produits, unites, coops, livraisons] = await Promise.all([
                Produits.findAll({ where: { id: Array.from(new Set(commandes.map((c) => c.id_produit))) }, attributes: ['id', 'produit', 'image', 'id_emballage', 'unite_mesure'] }),
                Unites.findAll({ where: { id: Array.from(new Set(commandes.map((c) => c.id_unity))) }, attributes: ['id', 'unity'] }),
                Cooperatives.findAll({ where: { id: Array.from(new Set(commandes.map((c) => c.id_cooperative))) }, attributes: ['id', 'cooperative', 'sigle'] }),
                Livraisons.findAll({ where: { transaction: transactions } }),
            ])
            const mP = parId<any>(produits), mU = parId<any>(unites), mC = parId<any>(coops)
            const mL = new Map((livraisons.map(json) as any[]).map((l) => [String(l.transaction), l]))
            const rows = transactions.map((t) => {
                const lignes = commandes.filter((c) => c.transaction === t)
                const liv = mL.get(String(t))
                const sous_total = arrondi(lignes.reduce((s, c) => s + (Number(c.prix_total) || 0), 0))
                const frais = arrondi(Number(liv?.prix_livraison) || 0)
                const etat = Math.max(...lignes.map((c) => Number(c.state) || 0))
                return {
                    transaction: t,
                    date: lignes[lignes.length - 1].createdAt,
                    devise: String(lignes[0].currency || liv?.currency || 'CDF').toUpperCase(),
                    statut: statutCommande(lignes.some((c) => Number(c.state) === 1) && etat < 2 ? 1 : etat),
                    articles: lignes.map((c) => ({
                        produit: mP.get(Number(c.id_produit))?.produit || `Produit #${c.id_produit}`,
                        image: mP.get(Number(c.id_produit))?.image || null,
                        qte: Number(c.qte) || 0,
                        unite: uniteVente(mP.get(Number(c.id_produit)), mU.get(Number(c.id_unity))),
                        prix_total: arrondi(Number(c.prix_total)),
                        cooperative: mC.get(Number(c.id_cooperative))?.cooperative || '',
                    })),
                    livraison: liv ? {
                        statut: liv.statut, modalite: liv.mode, modalite_libelle: LIBELLES_MODALITE[liv.mode as Modalite] || liv.mode,
                        ville: liv.zone_ville || null, service: liv.service_livraison || null, adresse: liv.adresse_livraison || null,
                        delai: liv.detail_frais?.delai ?? null,
                    } : null,
                    sous_total, frais_livraison: frais, total: arrondi(sous_total + frais),
                }
            })
            return Responder(res, HttpStatusCode.Ok, { count: rows.length, rows })
        } catch (error) {
            log(error)
            return Responder(res, HttpStatusCode.InternalServerError, "Impossible de charger vos achats.")
        }
    },
    document: async (req: Request, res: Response) => {
        const { transaction } = req.params
        try {
            const commandes = (await Commandes.findAll({ where: { transaction }, order: [['id', 'ASC']] })).map(json) as any[]
            if (commandes.length === 0) return Responder(res, HttpStatusCode.NotFound, "Commande introuvable.")

            const ids = (k: string) => Array.from(new Set(commandes.map((c) => c[k]).filter((x) => x !== null && x !== undefined)))
            const [produits, unites, coops, livraisonRow, paiementRow, lots, service] = await Promise.all([
                Produits.findAll({ where: { id: ids('id_produit') }, attributes: ['id', 'produit', 'image', 'description', 'equivalence_kg', 'unite_mesure', 'id_emballage'] }),
                Unites.findAll({ where: { id: ids('id_unity') }, attributes: ['id', 'unity', 'equival_kgs'] }),
                Cooperatives.findAll({ where: { id: ids('id_cooperative') }, attributes: ['id', 'cooperative', 'sigle', 'adresse', 'phone', 'num_enregistrement', 'id_province', 'id_territoire', 'coordonnees_gps'] }),
                Livraisons.findOne({ where: { transaction } }),
                Paiements.findOne({ where: { [Op.or]: [{ realref: transaction }, { reference: transaction }] }, order: [['id', 'DESC']] }),
                CommandesLots.findAll({ where: { transaction } }),
                commandes[0].type_livraison ? Typelivraisons.findOne({ where: { id: commandes[0].type_livraison }, attributes: ['id', 'type', 'description'] }) : null,
            ])
            const mProduits = parId<any>(produits), mUnites = parId<any>(unites), mCoops = parId<any>(coops)
            const idsEmb = (produits.map(json) as any[]).map((p) => p.id_emballage).filter(Boolean)
            const mEmb = new Map(((idsEmb.length ? await Emballages.findAll({ where: { id: idsEmb } }) : []).map(json) as any[]).map((e) => [Number(e.id), {
                nom: e.nom, repere: e.repere, couleur: e.couleur, capacite_kg: e.capacite_kg, dimensions: dimensionsEmballage(e),
            }]))
            const coopsJson = coops.map(json) as any[]
            const [provinces, territoires] = await Promise.all([
                Provinces.findAll({ where: { id: coopsJson.map((c) => c.id_province).filter(Boolean) }, attributes: ['id', 'province'] }),
                Territoires.findAll({ where: { id: coopsJson.map((c) => c.id_territoire).filter(Boolean) }, attributes: ['id', 'territoire'] }),
            ])
            const mProv = parId<any>(provinces), mTerr = parId<any>(territoires)

            // Origine des lots vendus (date de production -> saison)
            const lotsJson = lots.map(json) as any[]
            const histos = lotsJson.length ? (await Historiquesmembersstocks.findAll({ where: { id: lotsJson.map((l) => l.id_historique) } })).map(json) as any[] : []
            const stocks = histos.length ? (await Stocks.findAll({ where: { id: histos.map((h) => h.TblEcomStockId).filter(Boolean) }, attributes: ['id', 'campagne', 'annee', 'date_production', 'date_expiration'] })).map(json) as any[] : []
            const mHisto = new Map(histos.map((h) => [Number(h.id), h])), mStock = new Map(stocks.map((s) => [Number(s.id), s]))

            const lignes = commandes.map((c, i) => {
                const p = mProduits.get(Number(c.id_produit)) || {}
                const u = mUnites.get(Number(c.id_unity)) || {}
                const coop = mCoops.get(Number(c.id_cooperative)) || {}
                const lotsLigne = lotsJson.filter((l) => Number(l.id_commande) === Number(c.id))
                const saisons = new Set<string>(), dates: string[] = []
                for (const l of lotsLigne) {
                    const h = mHisto.get(Number(l.id_historique)); if (!h) continue
                    const st = h.TblEcomStockId ? mStock.get(Number(h.TblEcomStockId)) : null
                    if (h.date_production) dates.push(String(h.date_production).slice(0, 10))
                    if (st?.campagne) saisons.add(`${st.campagne}${st.annee ? ` ${st.annee}` : ''}`)
                    else { const s = saisonAgricole(h.date_production); if (s) saisons.add(s.libelle) }
                }
                const qte = Number(c.qte) || 0
                const eq = Number(p.equivalence_kg) || Number(u.equival_kgs) || 1
                return {
                    numero: i + 1,
                    produit: p.produit || `Produit #${c.id_produit}`,
                    image: p.image || null,
                    unite: uniteVente(p, u),
                    poids_unitaire_kg: arrondi(eq),
                    emballage: p.id_emballage ? (mEmb.get(Number(p.id_emballage)) || null) : null,
                    qte,
                    poids_kg: arrondi(qte * eq),
                    prix_unitaire: qte ? arrondi(Number(c.prix_total) / qte) : 0,
                    prix_total: arrondi(Number(c.prix_total)),
                    currency: c.currency,
                    cooperative: coop.cooperative || coop.sigle || '',
                    origine: [coop.adresse, mTerr.get(Number(coop.id_territoire))?.territoire, mProv.get(Number(coop.id_province))?.province].filter(Boolean).join(' · '),
                    lots: lotsLigne.length,
                    dates_production: Array.from(new Set(dates)).sort(),
                    saisons: Array.from(saisons),
                    statut: statutCommande(c.state),
                }
            })

            const liv = json(livraisonRow) as any
            const zone = liv?.id_zone ? json(await ZonesLivraison.findOne({ where: { id: liv.id_zone } })) as any : null
            const devise = String(commandes[0].currency || liv?.currency || 'CDF').toUpperCase()
            const sous_total = arrondi(lignes.reduce((s, l) => s + l.prix_total, 0))
            const frais_livraison = arrondi(Number(liv?.prix_livraison) || 0)

            // Client : compte (createdby) ou invité (description "Invité: Nom")
            const premier = commandes[0]
            const user = premier.createdby ? json(await Users.findOne({ where: { id: premier.createdby }, attributes: ['id', 'nom', 'postnom', 'prenom', 'phone', 'email'] })) as any : null
            const nomInvite = String(premier.description || '').startsWith('Invité:') ? String(premier.description).replace('Invité:', '').trim() : null
            const pay = json(paiementRow) as any
            const etat = Math.max(...commandes.map((c) => Number(c.state) || 0))

            return Responder(res, HttpStatusCode.Ok, {
                transaction,
                numero_facture: `FAC-${transaction}`,
                numero_bon: `BL-${transaction}`,
                date: premier.createdAt,
                devise,
                statut: statutCommande(etat),
                client: {
                    nom: user ? [user.nom, user.postnom, user.prenom].filter(Boolean).join(' ') : (nomInvite || 'Client'),
                    telephone: user?.phone || pay?.customer_phone || premier.payament_phone || null,
                    email: user?.email || null,
                    type: user ? 'compte' : 'invite',
                },
                paiement: {
                    ...statutPaiement(pay, etat),
                    moyen: 'Mobile Money',
                    telephone: premier.payament_phone || pay?.phone || null,
                    montant: pay ? arrondi(Number(pay.amount)) : null,
                    reference_operateur: pay?.provider_reference || null,
                    date: pay?.updatedAt || pay?.createdAt || null,
                },
                lignes,
                livraison: liv ? {
                    statut: liv.statut,
                    modalite: liv.mode,
                    modalite_libelle: LIBELLES_MODALITE[liv.mode as Modalite] || liv.mode,
                    service: liv.service_livraison || (service ? String(json(service).type).trim() : null),
                    zone: zone ? { ville: zone.ville, province: zone.province, nom_entrepot: zone.nom_entrepot, adresse_entrepot: zone.adresse_entrepot, telephone: zone.telephone } : (liv.zone_ville ? { ville: liv.zone_ville } : null),
                    adresse: liv.adresse_livraison || null,
                    poids_kg: liv.poids_kg ?? arrondi(lignes.reduce((s, l) => s + l.poids_kg, 0)),
                    detail_frais: liv.detail_frais?.lignes ?? [],
                    delai: liv.detail_frais?.delai ?? null,
                    date_remise: liv.date_remise,
                    date_ouverture: liv.date_ouverture,
                } : null,
                totaux: {
                    sous_total,
                    frais_livraison,
                    total: arrondi(sous_total + frais_livraison),
                    nombre_articles: lignes.length,
                    poids_total_kg: arrondi(lignes.reduce((s, l) => s + l.poids_kg, 0)),
                },
            })
        } catch (error) {
            log(error)
            return Responder(res, HttpStatusCode.InternalServerError, "Impossible de générer le document de cette commande.")
        }
    },
}
