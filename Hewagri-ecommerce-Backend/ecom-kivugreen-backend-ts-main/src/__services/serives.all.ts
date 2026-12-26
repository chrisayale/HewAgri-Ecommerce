import { lireDateProduction } from '../__helpers/helper.dossierscredit'

/**
 * Ventes encaissées d'une coopérative, en CDF : commandes payées (3) ET
 * livrées (4). Montant net (après commission plateforme) ; pour les commandes
 * antérieures à ce calcul, prix total moins la commission connue.
 */
function ventesNettesCooperative(rows: any[], configRow: any) {
    const taux = Number(configRow?.toJSON?.()?.taux_change) || 0
    return rows.map((c: any) => {
        const d = c.toJSON() as any
        const net = d.montant_net_cooperative != null ? Number(d.montant_net_cooperative) : (Number(d.prix_total) || 0) - (Number(d.montant_commission_kivugreen) || 0)
        const enCdf = String(d.currency || 'CDF').toUpperCase() === 'USD' ? (taux > 0 ? net * taux : 0) : net
        return { date: d.createdAt, montant: enCdf }
    })
}
import { tries } from './../__middlewares/middleware.cookies';
import dotenv from 'dotenv';
import { ventesDirectesValidees, ventesDirectesEnCdf } from './service.encaissements';
import axios from 'axios';
import { Hasroles } from '../__models/model.hasroles';
import { generateFilename, randomLongNumber } from '../__helpers/helper.random';
import { capitalizeWords } from '../__helpers/helper.all';
import nodemailer from 'nodemailer';
import { Roles } from '../__models/model.roles';
import { Provinces } from '../__models/model.provinces';
import { Territoires } from '../__models/model.territoires';
import { Villages } from '../__models/model.villages';
import { fillphone } from '../__helpers/helper.fillphone';
import { log } from 'console';
import { Users } from '../__models/model.users';
import { Hasmembers } from '../__models/model.hasmembers';
import fs from 'fs';
import { Configs } from '../__models/model.configs';
import { addDaysThenReturnUnix, unixToDate } from '../__helpers/helper.moment';
import base64 from 'base-64';
import { NextFunction, Request, Response } from 'express';
import { Responder } from '../__helpers/helper.responseserver';
import { HttpStatusCode } from '../__enums/enum.httpsstatuscode';
import { Scheduler } from './services.scheduler';
import { Payements } from './services.payements';
import { Commandes } from '../__models/model.commandes';
import { PreparationsCommande } from '../__models/model.preparationscommande';
import { Hasproducts } from '../__models/model.hasproducts';
import { Cooperatives } from '../__models/model.cooperatives';
import { Stocks } from '../__models/model.stocks';
import { Unites } from '../__models/model.unitemesures';
import { Produits } from '../__models/model.produits';
import { connect } from '../__databases/connecte';
import { Op } from 'sequelize';
import { Categoriescooperatives } from '../__models/model.categscooperatives';
import { consommerStockLots } from '../__helpers/helper.stockexit';
import { validerLigneCommande } from '../__helpers/helper.validationcommande';
import { calculerCommissionVente, calculerCommissionKivugreen } from '../__helpers/helper.commissioncooperative';
import { KeccelService } from './services.keccel';
import { WhatsAppService } from './services.whatsapp';
import { envoyerSelonCanal, natureDuMessage, normaliserCanal, type Canal, type NatureMessage } from '../__helpers/helper.canauxmessagerie';
import { AuditLogs } from '../__models/model.auditlogs';
import { SmsLogs } from '../__models/model.smslogs';
import { Livraisons } from '../__models/model.livraisons';
import { FraisTransferts } from '../__models/model.fraistransferts';
import { calculerPrixEcommerce } from '../__helpers/helper.fraistransfert';
import { Historiquesmembersstocks } from '../__models/model.histories';
import { DepensesProduction } from '../__models/model.depensesproduction';
import { Retributions } from '../__models/model.retributions';
import { ControleQualites } from '../__models/model.controlequalite';
import { PaiementsAdhesion } from '../__models/model.paiementsadhesion';
import { Credits } from '../__models/model.credits';
import { calculerCashFlowMembre, calculerCashFlowCooperative } from '../__helpers/helper.cashflowengine';
import { calculerCashFlowBancableMembre, calculerCashFlowBancableCooperative } from '../__helpers/helper.cashflowbancable';
import { serialiserSnapshot } from '../__helpers/helper.auditlog';
import { modeLivraisonValide, resoudrePrixLivraison } from '../__helpers/helper.livraison';
import { adresseLivraisonRequise, calculerFraisLivraisonCdf, lieuxLivraison, analyserTelephoneMobileMoney, MINIMUM_PAIEMENT_USD } from '../__helpers/helper.checkout';
import { Typelivraisons } from '../__models/model.typelivraison';
import { ZonesLivraison } from '../__models/model.zoneslivraison';
import { calculerTransport, poidsLigneKg, LigneTransport, Modalite, Colis } from '../__helpers/helper.transport';
import { Transporteurs } from '../__models/model.transporteurs';
import { chiffrerTrajets, grouperParDepart, lireChoixTransporteurs, lireIdsServices, messageTransporteur, SegmentTrajet, tarifsSurReseau, trajetsANotifier, trajetsFiges } from '../__helpers/helper.trajets';
import { libelleCentre, resoudreTrajets } from '../__helpers/helper.centres';
import { Centres, TrajetsReseau } from '../__models/model.centres';
import { generateIdentifier } from '../__helpers/helper.random';

dotenv.config()

// L'envoi SMS générique passe désormais par Keccel (services.keccel.ts,
// KECCEL_SMS_* dans l'environnement) - API_SMS_ENDPOINT/API_SMS_TOKEN sont
// obsolètes et retirés d'ici.
const { APP_NAME, APP_FLEXPAYRETROCOMMISIONNE } = process.env
if (!APP_FLEXPAYRETROCOMMISIONNE || !APP_NAME) throw new Error

let tempfolder: string = 'as_assets'

let cacheCanaux: { valeur: { canal_otp: Canal, canal_notifications: Canal }, lu: number } | null = null

export const Services = {
    calcProductPrice: async ({ unit_price, tva = 16 }: { unit_price: number, tva: number }) => {
        const configs = await Configs.findOne({
            where: {
                id: 1
            }
        })
        const { taux_change, commission_price } = configs?.toJSON() as any;
        const commission = unit_price * commission_price;
        const prixAvecCommission = unit_price + commission;
        const TVA = prixAvecCommission * (tva / 100);

        const prixTotal = prixAvecCommission + TVA;

        return prixTotal;
    },
    accomplishePayement: async ({ }) => {

    },
    placecommande: async ({ req, res, next, id_transaction }: { req: Request, res: Response, next: NextFunction, id_transaction: any }) => {
        const { currentuser } = req as any;
        // Mode invité (voir middleware.accessvalidator.ts - /marketplace/command
        // et /commandes/commande/add sont désormais publics) : currentuser est
        // alors absent, jamais undefined.__id - __id reste undefined pour un
        // invité (createdby NULL sur Commandes, voir plus bas).
        const __id = currentuser?.__id;
        const { items, type_livraison, payament_phone, currency_payement, shipped_to, retry, guest_nom, guest_phone, guest_email, mode_livraison, prix_livraison: prix_livraison_saisi, id_zone, services: servicesBrut, choix_transporteurs: choixBrut } = req.body;
        const default_currency = "CDF"
        const estInvite = !__id
        // Mode de livraison final au client (entrepot/proximite/domicile) -
        // voir helper.livraison.ts/model.livraisons.ts, distinct de
        // type_livraison (FK Typelivraisons, retrait entrepôt vs domicile au
        // sens "lieu configuré"). Défaut 'entrepot' pour rester compatible
        // avec les appels existants qui ne l'envoient pas encore.
        const modeLivraisonFinal = modeLivraisonValide(mode_livraison) ? mode_livraison : 'entrepot'

        // Avec une ville de livraison (id_zone), les services sont facultatifs ;
        // sans zone (anciens appels, POS), type_livraison reste exigé.
        if (!items || !Array.isArray(items) || (!type_livraison && !id_zone)) return Responder(res, HttpStatusCode.NotAcceptable, "This request must have at least items and can not be empty ! and type_livraison or id_zone");
        // Adresse obligatoire pour une livraison à domicile (modalité) ou la
        // méthode "à adresse" - auparavant seul type_livraison === 4 (strict,
        // donc jamais vrai pour "4") était contrôlé, jamais la modalité domicile.
        const adresseRequise = id_zone ? modeLivraisonFinal === 'domicile' : adresseLivraisonRequise({ mode_livraison: modeLivraisonFinal, type_livraison })
        if (adresseRequise && !String(shipped_to ?? '').trim()) {
            return Responder(res, HttpStatusCode.NotAcceptable, "Adresse de livraison requise pour une livraison à domicile.")
        }
        if (estInvite && (!guest_nom || !guest_phone)) {
            return Responder(res, HttpStatusCode.NotAcceptable, "Mode invité : guest_nom et guest_phone sont requis pour passer une commande sans compte.")
        }
        try {
            const treated: any[] = []
            const c_treated: any[] = []
            const c_nottreated: any[] = []
            const nottreated: any[] = []
            const transaction = id_transaction || randomLongNumber({ length: 13 })
            const tr_ = await connect.transaction()

            // Client identifié (compte existant, quel que soit son rôle -
            // agriculteur, banque partenaire, client, etc. - jamais un rôle
            // imposé ici) OU client invité (coordonnées saisies au checkout).
            let clientInfo: { phone: string, email?: string, nom: string } | null = null
            if (!estInvite) {
                const currentUser = await Users.findOne({ where: { id: __id } })
                if (currentUser instanceof Users) {
                    const { phone, email, nom } = currentUser.toJSON() as any;
                    clientInfo = { phone, email, nom }
                }
            } else {
                clientInfo = { phone: guest_phone, email: guest_email, nom: guest_nom }
            }

            if (clientInfo) {
                const { phone, email, nom } = clientInfo;
                for (let index = 0; index < Array.from(items).length; index++) {
                    const { id_produit, qte } = items[index];

                    Hasproducts.belongsTo(Produits) // , { foreignKey: 'TblEcomProduitId' }
                    Hasproducts.belongsTo(Unites) // , { foreignKey: 'TblEcomUnitesmesureId' }
                    Hasproducts.belongsTo(Stocks) // , { foreignKey: 'TblEcomStockId' }
                    Hasproducts.belongsTo(Cooperatives) // , { foreignKey: 'TblEcomCooperativeId' }

                    const has = await Hasproducts.findOne({
                        transaction: tr_,
                        include: [
                            {
                                model: Produits,
                                required: true,
                                attributes: ['id', 'produit', 'image', 'description', 'qte_min_commande', 'equivalence_kg', 'id_emballage', 'unite_mesure']
                            },
                            {
                                model: Unites,
                                required: true,
                                attributes: ['id', 'unity', 'equival_kgs']
                            },
                            {
                                model: Stocks,
                                required: true,
                                attributes: ['id', 'transaction']
                            },
                            {
                                model: Cooperatives,
                                required: true,
                                attributes: ['id', 'coordonnees_gps', 'phone', 'num_enregistrement', 'cooperative', 'sigle', 'centre_collecte_ville', 'id_centre_collecte']
                            }
                        ],
                        where: {
                            id: id_produit
                        }
                    })

                    if (has instanceof Hasproducts) {
                        // qte_en_ligne (quantité PUBLIÉE, "Mettre en ligne") -
                        // jamais qte (stock physique total, qui peut dépasser
                        // ce qui a été choisi pour la vente) - voir
                        // helper.marketplacepricing.ts.
                        const { id, qte_en_ligne: asqte, prix_unitaire, currency, __tbl_ecom_produit, __tbl_ecom_unitesmesure, __tbl_ecom_stock, __tbl_ecom_cooperative, TblEcomProduitId } = has.toJSON() as any
                        const resultat = validerLigneCommande({ qte, qte_disponible: asqte, qte_min_commande: __tbl_ecom_produit?.qte_min_commande })
                        if (resultat.accepte) {
                            treated.push({ ...has.toJSON(), qte })
                        } else {
                            nottreated.push({ item: has.toJSON() as any, message: resultat.motif })
                        }
                    } else {
                        nottreated.push({ item: items[index] as any, message: `Item can not be found !` })
                    }
                }

                if (treated.length > 0) {
                    const somme: number[] = [0, 0]
                    // Taux KivuGreen-HewAgri courant (voir helper.commissioncooperative.ts
                    // calculerCommissionKivugreen) - une seule lecture pour tout le panier,
                    // snapshoté sur chaque ligne comme taux_commission_applique ci-dessous.
                    const configRow = await Configs.findOne({ order: [['id', 'DESC']], transaction: tr_ })
                    const { commission_price, prix_livraison_entrepot, prix_livraison_proximite, prix_livraison_domicile, taux_change: tauxCommande } = (configRow?.toJSON() as any) || {}
                    for (let index = 0; index < treated.length; index++) {
                        const { id, qte, prix_unitaire, currency, __tbl_ecom_cooperative, __tbl_ecom_stock, prix_plus_commission, __tbl_ecom_unitesmesure, __tbl_ecom_produit, tva, TblEcomProduitId }: any = treated[index] as any;
                        const { produit, id_unity } = __tbl_ecom_produit
                        const { unity } = __tbl_ecom_unitesmesure
                        const { id: id_cooperative } = __tbl_ecom_cooperative as any;
                        // Prix e-commerce = Prix coopérative (prix_plus_commission) +
                        // Frais de transfert coopérative -> entrepôt (par unité de mesure
                        // principale, voir helper.fraistransfert.ts) - toujours en CDF,
                        // absence de configuration = 0 (jamais bloquant pour la vente).
                        const fraisTransfertRow = await FraisTransferts.findOne({ where: { id_cooperative, id_produit: TblEcomProduitId }, transaction: tr_ })
                        const frais_transfert_unitaire = Number((fraisTransfertRow?.toJSON() as any)?.montant_cdf) || 0
                        let price: number = ((parseFloat(prix_plus_commission) + frais_transfert_unitaire) * parseFloat(qte))
                        let { code, data, message } = await Services.converterDevise({ amount: price, currency: currency_payement ? currency_payement : currency });
                        if (code === 200) {
                            const { amount: converted_price, currency: converted_currency } = data
                            somme.push(converted_price)
                            if (retry && retry === true) {
                                c_treated.push({ currency: converted_currency, amount: converted_price, qte, unity, produit })
                            } else {
                                // Commission coopérative : snapshotée À LA VENTE sur le montant brut
                                // producteur (qte * prix_unitaire, avant commission plateforme/TVA) -
                                // jamais recalculée après coup même si le taux change ensuite.
                                const coopRow = await Cooperatives.findOne({ where: { id: id_cooperative }, attributes: ['id', 'taux_commission_vente'], transaction: tr_ })
                                const { taux_commission_applique, montant_commission_cooperative, montant_net_producteur } = calculerCommissionVente({
                                    prix_unitaire, qte, taux_commission_vente: (coopRow?.toJSON() as any)?.taux_commission_vente
                                })
                                // Ventilation du paiement client -> part KivuGreen-HewAgri / net
                                // dû à la coopérative (voir model.reversements.ts) - calculée sur
                                // le prix TOTAL payé par le client pour cette ligne, pas sur le
                                // montant_brut_producteur ci-dessus (axe différent).
                                const { taux_commission_kivugreen_applique, montant_commission_kivugreen, montant_net_cooperative } = calculerCommissionKivugreen({
                                    prix_total: converted_price, commission_price
                                })

                                const cmmd = await Commandes.create({
                                    id_produit: TblEcomProduitId, //id,
                                    is_pending: 1,
                                    id_cooperative,
                                    id_unity,
                                    shipped_to: adresseRequise ? String(shipped_to).trim() : "---",
                                    payament_phone: payament_phone || phone,
                                    currency: currency_payement || converted_currency,
                                    prix_total: converted_price,
                                    prix_unit: prix_unitaire,
                                    qte,
                                    state: 0,
                                    transaction,
                                    type_livraison,
                                    createdby: __id,
                                    // Pas de ligne Users pour une commande invité (createdby NULL) -
                                    // seul moyen de retrouver son nom au récapitulatif/suivi.
                                    description: estInvite ? `Invité: ${nom}` : undefined,
                                    taux_commission_applique,
                                    montant_commission_cooperative,
                                    taux_commission_kivugreen_applique,
                                    montant_commission_kivugreen,
                                    montant_net_cooperative,
                                    montant_net_producteur,
                                    frais_transfert_unitaire,
                                    frais_transfert_total: frais_transfert_unitaire * qte,
                                }, { transaction: tr_ })
                                if (cmmd instanceof Commandes) {
                                    // Sortie de stock réelle : le stock agrégé (Hasproducts.qte,
                                    // comparé plus haut à la quantité commandée) n'était auparavant
                                    // jamais décrémenté lors d'une commande - et les lots FIFO/FEFO
                                    // jamais consommés. Les deux sont désormais appliqués ici, dans
                                    // la même transaction que la commande.
                                    await Hasproducts.decrement(['qte', 'qte_en_ligne'], { by: qte, where: { id }, transaction: tr_ })
                                    await consommerStockLots({ id_produit: TblEcomProduitId, id_cooperative, quantite: qte, transaction: tr_, commande: { id: (cmmd as any).get?.("id") ?? (cmmd as any).id, transaction } })
                                    c_treated.push({ currency: converted_currency, amount: converted_price, qte, unity, produit })
                                    // Une ligne de préparation/transfert PAR (transaction, coopérative) -
                                    // jamais par ligne Commandes : c'est l'EXPÉDITION de cette coopérative
                                    // pour cette transaction qui est acceptée/préparée/transférée, voir
                                    // helper.preparationcommande.ts et model.preparationscommande.ts.
                                    await PreparationsCommande.findOrCreate({
                                        where: { transaction, id_cooperative },
                                        defaults: { transaction, id_cooperative, etape: 'nouvelle', createdby: __id },
                                        transaction: tr_,
                                    })
                                }
                            }
                        }
                    }

                    if (c_treated.length > 0) {

                        // Transport (zone de livraison ciblée : acheminement au kg +
                        // forfait de remise + supplément de service, voir
                        // helper.transport.ts) - même calcul que le devis affiché au
                        // client, inclus dans le montant débité, figé sur la Livraison.
                        const poidsCommandeKg = treated.reduce((p: number, t: any) => p + poidsLigneKg({
                            qte: Number(t.qte), equivalence_kg: t.__tbl_ecom_produit?.equivalence_kg || t.__tbl_ecom_unitesmesure?.equival_kgs,
                        }), 0)
                        // Transport payé par emballage (sac bande rouge…) selon la zone.
                        const colis: Colis[] = treated.map((t: any) => ({
                            id_emballage: t.__tbl_ecom_produit?.id_emballage ?? null,
                            emballage: t.__tbl_ecom_produit?.id_emballage ? t.__tbl_ecom_produit?.unite_mesure : null,
                            qte: Number(t.qte),
                            poids_kg: poidsLigneKg({ qte: Number(t.qte), equivalence_kg: t.__tbl_ecom_produit?.equivalence_kg || t.__tbl_ecom_unitesmesure?.equival_kgs }),
                        }))
                        // Transport par trajet : lieu de collecte de chaque coopérative →
                        // ville de livraison, transporteur choisi au panier (helper.trajets.ts).
                        const lignesTrajet = treated.map((t: any, i: number) => ({
                            id: Number(t.id), id_centre: t.__tbl_ecom_cooperative?.id_centre_collecte ?? null,
                            cooperative: t.__tbl_ecom_cooperative?.cooperative || t.__tbl_ecom_cooperative?.sigle || null, colis: colis[i],
                        }))
                        const transport = await Services.resoudreTransport({
                            id_zone, type_livraison, modalite: modeLivraisonFinal as Modalite, poids_kg: poidsCommandeKg, colis,
                            services: lireIdsServices(servicesBrut), choix_transporteurs: lireChoixTransporteurs(choixBrut),
                            lignes: lignesTrajet, taux: Number(tauxCommande) || 3000,
                            config: { prix_livraison_entrepot, prix_livraison_proximite, prix_livraison_domicile }, transaction: tr_,
                        })
                        if (!transport.resultat.disponible) {
                            tr_.rollback()
                            return Responder(res, HttpStatusCode.NotAcceptable, transport.resultat.motif || "Livraison impossible pour cette zone.")
                        }
                        const fraisLivraisonConverti = await Services.converterDevise({
                            amount: transport.resultat.total_cdf,
                            currency: currency_payement || default_currency,
                        })
                        // Antifraude : le prix "saisi" ne peut JAMAIS venir d'un appel
                        // public/invité (le client pourrait sinon se fixer un prix de
                        // livraison nul) - seul le personnel de gestion (Admin/POS,
                        // rôles 1/2/3) peut saisir un prix différent du tarif configuré.
                        const rolesAppelant: number[] = currentuser?.roles || []
                        const peutSaisirPrix = rolesAppelant.some((r: number) => [1, 2, 3].includes(r))
                        const prixLivraisonFinal = resoudrePrixLivraison({
                            prix_saisi: peutSaisirPrix ? prix_livraison_saisi : undefined, prix_configure: fraisLivraisonConverti?.data?.amount,
                        })
                        if (prixLivraisonFinal > 0) {
                            somme.push(prixLivraisonFinal)
                            c_treated.push({ currency: c_treated[0].currency, amount: prixLivraisonFinal, qte: 1, unity: '', produit: 'Frais de livraison' })
                        }
                        if (!(retry && retry === true)) {
                            const code_remise = generateIdentifier({ prefix: 'LIV' })
                            await Livraisons.create({
                                transaction, mode: modeLivraisonFinal, prix_livraison: prixLivraisonFinal,
                                currency: currency_payement || default_currency, code_remise, statut: 'en_attente',
                                adresse_livraison: adresseRequise ? String(shipped_to).trim() : null,
                                id_zone: transport.zone?.id ?? null,
                                zone_ville: transport.zone?.ville ?? null,
                                service_livraison: transport.services?.length ? transport.services.map((sv: any) => String(sv.type ?? '').trim()).join(', ').slice(0, 250) : null,
                                poids_kg: Math.round(poidsCommandeKg * 100) / 100,
                                detail_frais: {
                                    lignes: transport.resultat.lignes, total_cdf: transport.resultat.total_cdf, delai: transport.resultat.delai ?? null, prix_saisi: peutSaisirPrix && prix_livraison_saisi !== undefined,
                                    // Un trajet par lieu de collecte : transporteur retenu, prix, délai, produits.
                                    trajets: (transport.segments ?? []).map((sg) => ({
                                        origine: sg.origine, destination: sg.destination, mode: sg.mode, cooperatives: sg.cooperatives, ids_produits: sg.ids_lignes,
                                        ids_cooperatives: Array.from(new Set(treated.filter((t: any) => sg.ids_lignes.includes(Number(t.id))).map((t: any) => Number(t.__tbl_ecom_cooperative?.id)).filter(Boolean))),
                                        id_transporteur: sg.choisi?.id_transporteur ?? null, transporteur: sg.choisi?.transporteur ?? null, telephone_transporteur: sg.choisi?.phone ?? null,
                                        id_trajet: sg.choisi?.id_trajet ?? null, adresse_depart: sg.choisi?.adresse_depart ?? null, remise: sg.choisi?.remise ?? null,
                                        montant_cdf: sg.montant_cdf, calcul: sg.choisi?.calcul ?? null, delai: sg.delai, delai_libelle: sg.delai_libelle, poids_kg: sg.poids_kg,
                                    })),
                                },
                                createdby: __id,
                            }, { transaction: tr_ })
                        }

                        const currency_tobe_displayed = c_treated[0].currency
                        const amount_tobe_payed = c_treated.map(t => t.amount).concat([0, 0]).reduce((p, n) => parseFloat(p) + parseFloat(n));
                        const product_tobe_payed = c_treated.map(t => String(t.produit).concat(` ( ${t.qte}${t.unity},${t.amount}${t.currency} )`));

                        // La commande n'est validée (stock retiré) qu'une fois la demande de
                        // paiement acceptée par FlexPay ; le client n'est invité à valider
                        // sur son téléphone qu'à ce moment-là. Si FlexPay est injoignable
                        // ou refuse, tout est annulé : rien n'est débité, le panier reste.
                        const ________ = () => {
                            const total = somme.reduce((p, c) => p + c)
                            Payements.pay({
                                amount: total,
                                currency: currency_payement || default_currency,
                                phone: payament_phone || phone,
                                createdby: __id,
                                reference: transaction,
                                customer_phone: phone
                            })
                                .then(async ({ code }) => {
                                    if (code !== 200) throw { code, message: 'Paiement refusé par FlexPay' }
                                    await tr_.commit()
                                    Services.onSendSMS({
                                        is_flash: false,
                                        to: fillphone({ phone }),
                                        content: `Bonjour ${nom} nous avons reçu votre commande de ${product_tobe_payed}, veuillez acceptez le paiement sur votre téléphone, montant à payer ${amount_tobe_payed}${currency_payement ? currency_payement : default_currency}, transID: ${transaction}`
                                    })
                                        .then(sms => { })
                                        .catch((err: any) => { })
                                    Scheduler.checkPayement({ munites: 1, secondes: 45 })
                                    return Responder(res, HttpStatusCode.Ok, { id_transaction: transaction, prix_totale: total, currency: "CDF", c_treated, c_nottreated })
                                })
                                .catch(async (err: any) => {
                                    log('Paiement non lancé, commande annulée ==> ', transaction, err?.message || err?.code || err)
                                    await Promise.resolve(tr_.rollback()).catch(() => { })
                                    // 424 et non 502 : Cloudflare remplace les 502 de l'origine par sa propre
                                    // page (sans en-têtes CORS), le navigateur n'aurait vu qu'une « erreur CORS ».
                                    return Responder(res, HttpStatusCode.FailedDependency, "Le paiement mobile money n'a pas pu être lancé (service de paiement momentanément indisponible). Votre commande n'a pas été enregistrée et rien n'a été débité : réessayez dans quelques minutes.")
                                })
                        }

                        switch (currency_payement) {
                            case "USD":
                                if (amount_tobe_payed >= 1) {
                                    ________()
                                } else {
                                    Services.onSendSMS({
                                        is_flash: false,
                                        to: fillphone({ phone }),
                                        content: `Bonjour ${nom} nous n'acceptons pas des paiements de moins de 1USD, passez en CDF, transID: ${transaction}`
                                    })
                                        .then(sms => { })
                                        .catch((err: any) => { })
                                    tr_.rollback()
                                    return Responder(res, HttpStatusCode.NotAcceptable, `We can not process the commande cause amount ${amount_tobe_payed}${currency_tobe_displayed} is less than 1USD`)
                                }
                                break;
                            case "CDF":
                                ________()
                                break;
                            default:
                                tr_.rollback()
                                return Responder(res, HttpStatusCode.NotAcceptable, `We can not process the commande cause amount ${amount_tobe_payed}${currency_tobe_displayed} is less than 1USD`)
                                break;
                        }

                    } else {
                        tr_.rollback()
                        return Responder(res, HttpStatusCode.InternalServerError, "Commande can not be proceded cause the table of all commande is empty !")
                    }

                } else {
                    tr_.rollback()
                    return Responder(res, HttpStatusCode.InternalServerError, "Commande can not be proceded cause the table of all commande is empty !")
                }
            } else {
                tr_.rollback()
                return Responder(res, HttpStatusCode.InternalServerError, `User can not be found in ---USER:${__id} `)
            }

        } catch (error) {
            return Responder(res, HttpStatusCode.InternalServerError, error)
        }
    },
    /**
     * Transport d'une commande : avec une zone ciblée (id_zone), tarif de la
     * zone (helper.transport.ts) ; sans zone (anciens appels, ex. POS),
     * ancien calcul conservé : tarif du service + supplément de modalité
     * configuré (Configs.prix_livraison_*).
     */
    resoudreTransport: async ({ id_zone, type_livraison, services: idsServices, modalite, poids_kg, colis, lignes, choix_transporteurs, taux, config, transaction }: {
        id_zone?: number | string | null, type_livraison?: number | string | null, modalite: Modalite, poids_kg: number, colis?: Colis[],
        /** Services facultatifs cochés (chargement, déchargement…). */
        services?: (number | string)[] | null,
        /** Lignes avec le centre choisi par leur coopérative : transport par trajet (helper.trajets.ts). */
        lignes?: { id: number, id_centre?: number | null, cooperative?: string | null, colis: Colis }[] | null,
        /** { [clé du centre de départ, ex. « c12 »]: id du transporteur choisi par le client } */
        choix_transporteurs?: Record<string, number | string | null | undefined> | null,
        taux?: number,
        config: { prix_livraison_entrepot?: number, prix_livraison_proximite?: number, prix_livraison_domicile?: number }, transaction?: any,
    }) => {
        const ids = Array.from(new Set([type_livraison, ...(Array.isArray(idsServices) ? idsServices : [])].map(Number).filter((n) => n > 0)))
        const serviceRows = (ids.length ? await Typelivraisons.findAll({ where: { id: ids }, transaction }) : null) || []
        const services = serviceRows.map((r) => r.toJSON() as any)
        const service = services.find((s) => Number(s.id) === Number(type_livraison)) || services[0] || null
        if (id_zone) {
            const zoneRow = await ZonesLivraison.findOne({ where: { id: id_zone }, transaction })
            const zone = (zoneRow?.toJSON() as any) || null
            let segments: SegmentTrajet[] | null = null
            if (zone && lignes && lignes.length) {
                // Réseau de l'admin : centres et trajets vers CETTE ville ; prix fixés par les transporteurs.
                const [centresRows, trajetsRows, transporteursRows] = await Promise.all([
                    Centres.findAll({ transaction }),
                    TrajetsReseau.findAll({ where: { actif: true, id_zone_arrivee: zone.id }, transaction }),
                    Transporteurs.findAll({ where: { statut: 'active' }, attributes: ['id', 'nom', 'phone', 'trajets'], transaction }),
                ])
                const centres = (centresRows || []).map((c: any) => (c.toJSON ? c.toJSON() : c))
                const reseau = resoudreTrajets({ trajets: (trajetsRows || []).map((t: any) => (t.toJSON ? t.toJSON() : t)), centres, zones: [zone] })
                const transporteurs = tarifsSurReseau((transporteursRows || []).map((t: any) => ({ id: t.id, nom: t.nom, phone: t.phone, trajets: t.trajets || [] })), reseau)
                const parId = new Map(centres.map((c: any) => [Number(c.id), c]))
                const lignesCentre = lignes.map((l) => {
                    const c: any = l.id_centre ? parId.get(Number(l.id_centre)) : null
                    return { ...l, id_centre: c ? Number(c.id) : null, ville: c?.ville ?? null, origine: c ? libelleCentre(c) : null }
                })
                segments = chiffrerTrajets({ zone, groupes: grouperParDepart(lignesCentre), transporteurs, choix: choix_transporteurs, taux: Number(taux) || 0 })
            }
            return { zone, service, services, segments, resultat: calculerTransport({ zone, modalite, services, poids_kg, colis, segments }) }
        }
        const frais_modalite = Number(modalite === 'domicile' ? config.prix_livraison_domicile : modalite === 'proximite' ? config.prix_livraison_proximite : config.prix_livraison_entrepot) || 0
        const lignesFrais: LigneTransport[] = []
        if (service) lignesFrais.push({ code: 'service', libelle: `Service ${String(service.type ?? '').trim()}`, calcul: 'Tarif', montant_cdf: Number(service.frais_livraison) || 0 })
        if (frais_modalite > 0) lignesFrais.push({ code: 'remise', libelle: modalite, calcul: 'Supplément', montant_cdf: frais_modalite })
        return {
            zone: null, service, services, segments: null as SegmentTrajet[] | null,
            resultat: { disponible: true, lignes: lignesFrais, total_cdf: calculerFraisLivraisonCdf({ frais_methode: service?.frais_livraison, frais_modalite }) } as any,
        }
    },
    /**
     * Devis du panier, EN LECTURE SEULE (aucune écriture, aucun stock touché) :
     * même recherche produit, même règle d'acceptation (validerLigneCommande),
     * même prix (prix_plus_commission + frais de transfert) et mêmes frais de
     * livraison que placecommande - le client voit avant de payer exactement
     * ce qui sera débité, ligne par ligne, et chaque anomalie détectée.
     */
    devisCommande: async ({ items, type_livraison, services, choix_transporteurs, mode_livraison, currency_payement, shipped_to, payament_phone, id_zone }: {
        items: { id_produit: number | string, qte: number, prix_affiche?: number }[], type_livraison?: number | string, id_zone?: number | string,
        services?: (number | string)[], choix_transporteurs?: Record<string, number | string>,
        mode_livraison?: string, currency_payement?: string, shipped_to?: string, payament_phone?: string,
    }) => {
        const devise = String(currency_payement || 'CDF').toUpperCase() === 'USD' ? 'USD' : 'CDF'
        const modeFinal = modeLivraisonValide(String(mode_livraison)) ? String(mode_livraison) : 'entrepot'
        const configRow = await Configs.findOne({ order: [['id', 'DESC']] })
        const config = (configRow?.toJSON() as any) || {}
        const taux = Number(config.taux_change) || 3000
        const versDevise = (cdf: number) => devise === 'USD' ? Number((cdf / taux).toFixed(3)) : cdf

        Hasproducts.belongsTo(Produits)
        Hasproducts.belongsTo(Unites)
        Hasproducts.belongsTo(Cooperatives)

        const lignes: any[] = []
        const rejets: any[] = []
        const alertes: { niveau: 'erreur' | 'attention', code: string, message: string }[] = []

        for (const item of Array.isArray(items) ? items : []) {
            const qte = Number(item?.qte) || 0
            const has = await Hasproducts.findOne({
                include: [
                    { model: Produits, required: true, attributes: ['id', 'produit', 'image', 'qte_min_commande', 'id_emballage', 'unite_mesure', 'equivalence_kg'] },
                    { model: Unites, required: true, attributes: ['id', 'unity', 'equival_kgs'] },
                    { model: Cooperatives, required: true, attributes: ['id', 'cooperative', 'sigle', 'centre_collecte_ville', 'id_centre_collecte'] },
                ],
                where: { id: item?.id_produit },
            })
            if (!(has instanceof Hasproducts)) {
                rejets.push({ id_produit: item?.id_produit, produit: null, qte, motif: "Produit introuvable ou retiré de la vente." })
                continue
            }
            const h = has.toJSON() as any
            const produit = h.__tbl_ecom_produit?.produit
            // Vente par emballage (ex. « Sac bande rouge ») : l'unité affichée est l'emballage.
            const unite = (h.__tbl_ecom_produit?.id_emballage && h.__tbl_ecom_produit?.unite_mesure) || h.__tbl_ecom_unitesmesure?.unity || ''
            const cooperative = h.__tbl_ecom_cooperative?.cooperative || h.__tbl_ecom_cooperative?.sigle || ''
            const qte_disponible = Number(h.qte_en_ligne) || 0
            const qte_min = Number(h.__tbl_ecom_produit?.qte_min_commande) || 1
            const verdict = validerLigneCommande({ qte, qte_disponible, qte_min_commande: qte_min })
            if (!verdict.accepte) {
                const motif = qte < qte_min
                    ? `Quantité minimum : ${qte_min} ${unite} (demandé : ${qte}).`
                    : qte_disponible <= 0 ? 'Rupture de stock.' : `Stock insuffisant : ${qte_disponible} ${unite} disponible(s), ${qte} demandé(s).`
                rejets.push({ id_produit: h.id, produit, cooperative, unite, qte, qte_disponible, qte_min, motif })
                continue
            }
            const fraisTransfertRow = await FraisTransferts.findOne({ where: { id_cooperative: h.__tbl_ecom_cooperative?.id, id_produit: h.TblEcomProduitId } })
            const frais_transfert = Number((fraisTransfertRow?.toJSON() as any)?.montant_cdf) || 0
            const prix_unitaire_cdf = (parseFloat(h.prix_plus_commission) || 0) + frais_transfert
            const prix_affiche = item?.prix_affiche !== undefined ? Number(item.prix_affiche) : undefined
            const prix_modifie = prix_affiche !== undefined && Number.isFinite(prix_affiche) && Math.abs(prix_affiche - prix_unitaire_cdf) >= 0.01
            if (prix_modifie) {
                alertes.push({ niveau: 'attention', code: 'PRIX_MODIFIE', message: `Le prix de « ${produit} » a changé : ${prix_affiche} → ${prix_unitaire_cdf} CDF / ${unite}. Le nouveau prix sera appliqué.` })
            }
            lignes.push({
                id_produit: h.id, produit, image: h.__tbl_ecom_produit?.image, cooperative, unite, qte, qte_disponible, qte_min,
                prix_unitaire_cdf, prix_affiche_cdf: prix_affiche ?? null, prix_modifie,
                total_cdf: prix_unitaire_cdf * qte, total: versDevise(prix_unitaire_cdf * qte),
                poids_kg: poidsLigneKg({ qte, equivalence_kg: h.__tbl_ecom_produit?.equivalence_kg || h.__tbl_ecom_unitesmesure?.equival_kgs }),
                id_emballage: h.__tbl_ecom_produit?.id_emballage ?? null,
                origine: h.__tbl_ecom_cooperative?.centre_collecte_ville || null,
                id_centre: h.__tbl_ecom_cooperative?.id_centre_collecte ?? null,
            })
        }
        for (const r of rejets) {
            alertes.push({ niveau: 'erreur', code: 'LIGNE_REJETEE', message: `${r.produit ? `« ${r.produit} »` : `Article #${r.id_produit}`} ne sera pas commandé : ${r.motif}` })
        }

        // Livraison : zone ciblée + modalité + niveau de service
        const poids_kg = Math.round(lignes.reduce((p, l) => p + l.poids_kg, 0) * 100) / 100
        // Les services (chargement, déchargement…) sont facultatifs.
        if (!id_zone) alertes.push({ niveau: 'erreur', code: 'ZONE_MANQUANTE', message: 'Choisissez votre ville / zone de livraison.' })
        const colisDe = (l: any): Colis => ({ id_emballage: l.id_emballage, emballage: l.id_emballage ? l.unite : null, qte: l.qte, poids_kg: l.poids_kg })
        const transport = (type_livraison || id_zone) ? await Services.resoudreTransport({
            id_zone, type_livraison, services, choix_transporteurs, taux, modalite: modeFinal as Modalite, poids_kg,
            lignes: lignes.map((l: any) => ({ id: Number(l.id_produit), id_centre: l.id_centre, cooperative: l.cooperative, colis: colisDe(l) })),
            colis: lignes.map(colisDe),
            config: { prix_livraison_entrepot: config.prix_livraison_entrepot, prix_livraison_proximite: config.prix_livraison_proximite, prix_livraison_domicile: config.prix_livraison_domicile },
        }) : null
        if (transport && !transport.resultat.disponible && id_zone) {
            alertes.push({ niveau: 'erreur', code: 'LIVRAISON_IMPOSSIBLE', message: transport.resultat.motif || 'Livraison impossible.' })
        }
        if (type_livraison && !transport?.service) alertes.push({ niveau: 'erreur', code: 'SERVICE_INCONNU', message: "Le niveau de service choisi n'existe plus." })
        // Délai par produit : celui du trajet qui l'achemine.
        for (const seg of transport?.segments ?? []) {
            for (const l of lignes) if (seg.ids_lignes.includes(Number(l.id_produit))) { l.delai_libelle = seg.delai_libelle; l.mode_transport = seg.mode; l.transporteur = seg.choisi?.transporteur ?? null }
        }
        const methode = transport?.service ?? null
        const frais_livraison_cdf = transport?.resultat.disponible ? transport.resultat.total_cdf : 0
        const adresse_requise = id_zone ? modeFinal === 'domicile' : adresseLivraisonRequise({ mode_livraison: modeFinal, type_livraison })
        if (adresse_requise && !String(shipped_to ?? '').trim()) {
            alertes.push({ niveau: 'erreur', code: 'ADRESSE_MANQUANTE', message: 'Saisissez votre adresse de livraison (livraison à domicile).' })
        }

        // Paiement
        if (payament_phone !== undefined) {
            const tel = analyserTelephoneMobileMoney(payament_phone)
            if (!tel.valide) alertes.push({ niveau: 'erreur', code: 'TELEPHONE_INVALIDE', message: `Numéro de paiement invalide : ${tel.motif}` })
        }
        const sous_total_cdf = lignes.reduce((s, l) => s + l.total_cdf, 0)
        const total_cdf = lignes.length > 0 ? sous_total_cdf + frais_livraison_cdf : 0
        const total = lignes.reduce((s, l) => s + l.total, 0) + (lignes.length > 0 ? versDevise(frais_livraison_cdf) : 0)
        if (lignes.length === 0) {
            alertes.push({ niveau: 'erreur', code: 'PANIER_VIDE', message: 'Aucun article commandable dans le panier.' })
        }
        if (devise === 'USD' && lignes.length > 0 && total < MINIMUM_PAIEMENT_USD) {
            alertes.push({ niveau: 'erreur', code: 'MINIMUM_USD', message: `Paiement minimum en USD : ${MINIMUM_PAIEMENT_USD} USD. Payez en CDF pour ce montant.` })
        }

        return {
            devise, taux_change: taux,
            lignes, rejets,
            livraison: {
                methode: methode ? { id: methode.id, type: String(methode.type ?? '').trim(), description: methode.description, lieux: lieuxLivraison(methode.lieux) } : null,
                zone: transport?.zone ? {
                    id: transport.zone.id, ville: transport.zone.ville, province: transport.zone.province, est_entrepot: transport.zone.est_entrepot,
                    nom_entrepot: transport.zone.nom_entrepot, adresse_entrepot: transport.zone.adresse_entrepot, telephone: transport.zone.telephone,
                } : null,
                modalite: modeFinal,
                poids_kg,
                detail: (transport?.resultat.lignes ?? []).map((l: LigneTransport) => ({ ...l, montant: versDevise(l.montant_cdf) })),
                delai: transport?.resultat.delai ?? null,
                services: (transport?.services ?? []).map((sv: any) => ({ id: sv.id, type: String(sv.type ?? '').trim() })),
                trajets: (transport?.segments ?? []).map((sg) => ({
                    ...sg,
                    montant: versDevise(sg.montant_cdf),
                    options: sg.options.map((o) => ({ ...o, prix: versDevise(o.prix_cdf) })),
                    produits: lignes.filter((l) => sg.ids_lignes.includes(Number(l.id_produit))).map((l) => l.produit),
                })),
                disponible: Boolean(transport?.resultat.disponible),
                motif_indisponible: transport?.resultat.disponible ? null : (transport?.resultat.motif ?? null),
                frais_cdf: frais_livraison_cdf, frais: versDevise(frais_livraison_cdf),
                adresse_requise,
            },
            sous_total_cdf, sous_total: lignes.reduce((s, l) => s + l.total, 0),
            total_cdf, total: Number(total.toFixed(3)),
            alertes,
            peut_payer: !alertes.some(a => a.niveau === 'erreur'),
        }
    },
    calcAmountBeforePaiement: ({ amount }: { amount: number }) => {
        const comm: number = parseFloat(APP_FLEXPAYRETROCOMMISIONNE) || 0
        return (amount - (amount * (comm / 100)));
    },
    reCalcAmountBeforePaiement: ({ amount }: { amount: number }) => {
        const comm: number = parseFloat(APP_FLEXPAYRETROCOMMISIONNE) || 0
        return (amount + (amount * (comm / 100)));
    },
    /**
     * Journal d'audit (traçabilité/antifraude) - appelé sur les
     * modifications sensibles (commandes, transferts, QC/pénalités,
     * rétributions/paiements, crédits, devises/tarifs, statuts de
     * livraison). Ne bloque jamais l'action principale : une erreur
     * d'écriture du journal est loguée, pas remontée à l'appelant.
     */
    enregistrerAudit: async ({
        entite, id_entite, action, acteur_id, role_acteur, avant, apres, justification, contexte,
    }: {
        entite: string, id_entite?: number | null, action: string, acteur_id?: number | null, role_acteur?: string | null,
        avant?: any, apres?: any, justification?: string | null, contexte?: string | null,
    }) => {
        try {
            await AuditLogs.create({
                entite, id_entite: id_entite ?? null, action,
                acteur_id: acteur_id ?? null, role_acteur: role_acteur ?? null,
                valeurs_avant: serialiserSnapshot(avant), valeurs_apres: serialiserSnapshot(apres),
                justification: justification ?? null, contexte: contexte ?? null,
            })
        } catch (error) {
            log("Erreur lors de l'enregistrement de l'audit ==> ", error)
        }
    },
    /**
     * Décore une liste de produits marketplace (lignes Hasproducts déjà
     * sérialisées) avec la décomposition "Prix coopérative + Frais de
     * transfert = Prix e-commerce" (voir helper.fraistransfert.ts) - UNE
     * seule requête batch, jamais une par produit (voir
     * controller.marketplaces.ts).
     */
    appliquerFraisTransfert: async ({ produits }: { produits: any[] }): Promise<any[]> => {
        const paires = produits
            .map(p => ({ id_cooperative: p.TblEcomCooperativeId, id_produit: p.TblEcomProduitId }))
            .filter(p => p.id_cooperative && p.id_produit)
        if (paires.length === 0) return produits

        const lignes = await FraisTransferts.findAll({
            where: {
                id_cooperative: { [Op.in]: paires.map(p => p.id_cooperative) },
                id_produit: { [Op.in]: paires.map(p => p.id_produit) },
            },
        })
        const parClef = new Map<string, number>()
        for (const l of lignes) {
            const { id_cooperative, id_produit, montant_cdf } = l.toJSON() as any
            parClef.set(`${id_cooperative}-${id_produit}`, montant_cdf)
        }

        return produits.map(p => {
            const frais_transfert = parClef.get(`${p.TblEcomCooperativeId}-${p.TblEcomProduitId}`) ?? 0
            const prix_cooperative = Number(p.prix_plus_commission) || 0
            return { ...p, prix_cooperative, frais_transfert, prix_ecommerce: calculerPrixEcommerce({ prix_cooperative, frais_transfert }) }
        })
    },
    /**
     * Cash flow AGRICULTEUR actuel (agrégé sur toutes ses coopératives) -
     * voir helper.cashflowengine.ts. Réutilisé pour le snapshot à la
     * demande de crédit (controller.credits.ts add()) ET pour l'affichage
     * actualisé (controller.banks.ts scanQr() fait sa propre agrégation
     * dédiée, avec les données déjà chargées pour la fiche complète).
     */
    calculerCashFlowActuelMembre: async ({ id_membre }: { id_membre: number }) => {
        const [livraisons, depenses, retributions, creditsRows, configRow] = await Promise.all([
            Historiquesmembersstocks.findAll({ where: { TblEcomUserId: id_membre } }),
            DepensesProduction.findAll({ where: { TblEcomUserId: id_membre } }),
            Retributions.findAll({ where: { id_membre, statut: 'reussi' } }),
            Credits.findAll({ where: { id_user: id_membre } }),
            Configs.findOne({ order: [['id', 'DESC']] }),
        ])
        const creditsActifs = creditsRows.map(c => c.toJSON() as any).filter((c: any) => c.status === 1 && c.statut_remboursement === 'en_cours')
        return calculerCashFlowMembre({
            revenus_approvisionnement: livraisons.map(l => { const d = l.toJSON() as any; return { date: lireDateProduction(d.date_production, d.createdAt), montant: (Number(d.montant_cdf) || 0) - (Number(d.montant_commission_kivugreen) || 0) - (Number(d.montant_commission_cooperative) || 0) } }),
            retributions: retributions.map(r => { const d = r.toJSON() as any; return { date: d.createdAt, montant: Number(d.montant) || 0 } }),
            depenses_production: depenses.map(dp => { const d = dp.toJSON() as any; return { campagne: d.campagne, annee: d.annee, montant: Number(d.montant) || 0 } }),
            echeances_credits: creditsActifs.map((c: any) => ({ campagne: c.campagne, annee: c.annee, date: c.createdAt, montant: Number(c.montant) || 0 })),
            taux_change: (configRow?.toJSON() as any)?.taux_change,
        })
    },
    /** Cash flow COOPÉRATIVE actuel - voir helper.cashflowengine.ts. */
    calculerCashFlowActuelCooperative: async ({ id_cooperative }: { id_cooperative: number }) => {
        const [commandesPayeesRows, adhesionsRows, retributionsRows, controlesRows, creditsRows, configRow, ventesDirectes] = await Promise.all([
            // Ventes encaissées : payées (3) ET livrées (4) - une commande payée qui
            // passe à « livrée » reste un encaissement (avant : seul l'état 3 comptait).
            Commandes.findAll({ where: { id_cooperative, state: [3, 4] } }),
            PaiementsAdhesion.findAll({ where: { TblEcomCooperativeId: id_cooperative } }),
            Retributions.findAll({ where: { id_cooperative, statut: 'reussi' } }),
            ControleQualites.findAll({ where: { id_cooperative } }),
            Credits.findAll({ where: { id_cooperative, type_credit: 'cooperative' } }),
            Configs.findOne({ order: [['id', 'DESC']] }),
            ventesDirectesValidees(id_cooperative),
        ])
        const creditsActifs = creditsRows.map(c => c.toJSON() as any).filter((c: any) => c.status === 1 && c.statut_remboursement === 'en_cours')
        return calculerCashFlowCooperative({
            ventes_nettes: [...ventesNettesCooperative(commandesPayeesRows, configRow), ...ventesDirectesEnCdf(ventesDirectes, (configRow?.toJSON() as any)?.taux_change)],
            adhesions: adhesionsRows.map(p => { const d = p.toJSON() as any; return { date: d.createdAt, montant: Number(d.montant) || 0 } }),
            retributions_versees: retributionsRows.map(r => { const d = r.toJSON() as any; return { date: d.createdAt, montant: Number(d.montant) || 0 } }),
            penalites: controlesRows.map(r => { const d = r.toJSON() as any; return { date: d.createdAt, montant: Number(d.penalite_montant) || 0 } }),
            echeances_credits: creditsActifs.map((c: any) => ({ campagne: c.campagne, annee: c.annee, date: c.createdAt, montant: Number(c.montant) || 0 })),
            taux_change: (configRow?.toJSON() as any)?.taux_change,
        })
    },
    /**
     * Cash Flow BANCABLE agriculteur actuel - DISTINCT de
     * calculerCashFlowActuelMembre ci-dessus (vue générale) : réservé au
     * snapshot pris à la demande de crédit (controller.credits.ts add()),
     * voir helper.cashflowbancable.ts (détail dépenses par poste, aucun
     * double comptage revenus/rétributions).
     */
    calculerCashFlowBancableActuelMembre: async ({ id_membre }: { id_membre: number }) => {
        const [livraisons, depenses, configRow] = await Promise.all([
            Historiquesmembersstocks.findAll({ where: { TblEcomUserId: id_membre } }),
            DepensesProduction.findAll({ where: { TblEcomUserId: id_membre } }),
            Configs.findOne({ order: [['id', 'DESC']] }),
        ])
        return calculerCashFlowBancableMembre({
            revenus_approvisionnement: livraisons.map(l => { const d = l.toJSON() as any; return { date: d.date_production, montant: (Number(d.montant_cdf) || 0) - (Number(d.montant_commission_kivugreen) || 0) - (Number(d.montant_commission_cooperative) || 0) } }),
            depenses_production: depenses.map(dp => { const d = dp.toJSON() as any; return { campagne: d.campagne, annee: d.annee, poste: d.poste, montant: Number(d.montant) || 0 } }),
            echeances_credits: [],
            taux_change: (configRow?.toJSON() as any)?.taux_change,
        })
    },
    /** Cash Flow BANCABLE coopérative actuel - voir helper.cashflowbancable.ts. */
    calculerCashFlowBancableActuelCooperative: async ({ id_cooperative }: { id_cooperative: number }) => {
        const [commandesPayeesRows, adhesionsRows, retributionsRows, controlesRows, configRow, ventesDirectes] = await Promise.all([
            Commandes.findAll({ where: { id_cooperative, state: [3, 4] } }),
            PaiementsAdhesion.findAll({ where: { TblEcomCooperativeId: id_cooperative } }),
            Retributions.findAll({ where: { id_cooperative, statut: 'reussi' } }),
            ControleQualites.findAll({ where: { id_cooperative } }),
            Configs.findOne({ order: [['id', 'DESC']] }),
            ventesDirectesValidees(id_cooperative),
        ])
        return calculerCashFlowBancableCooperative({
            ventes_nettes: [...ventesNettesCooperative(commandesPayeesRows, configRow), ...ventesDirectesEnCdf(ventesDirectes, (configRow?.toJSON() as any)?.taux_change)],
            adhesions: adhesionsRows.map(p => { const d = p.toJSON() as any; return { date: d.createdAt, montant: Number(d.montant) || 0 } }),
            retributions_versees: retributionsRows.map(r => { const d = r.toJSON() as any; return { date: d.createdAt, montant: Number(d.montant) || 0 } }),
            penalites: controlesRows.map(r => { const d = r.toJSON() as any; return { date: d.createdAt, montant: Number(d.penalite_montant) || 0 } }),
            echeances_credits: [],
            taux_change: (configRow?.toJSON() as any)?.taux_change,
        })
    },
    converterDevise: async ({ amount, currency }: { currency: string, amount: number }) => {
        try {
            const configs = await Configs.findAll({
                order: [['id', 'DESC']],
                limit: 1
            });

            if (configs.length === 0) {
                return { code: 500, message: 'Erreur : Configurations non trouvées.', data: { currency, amount } };
            }

            const { taux_change, commission_price } = configs[0].toJSON() as any;
            const tauxDeChange = taux_change || 3000;

            if (typeof currency !== 'string') {
                return { code: 400, message: 'Erreur : La devise doit être une chaîne de caractères.', data: { currency, amount } };
            }

            currency = currency.toUpperCase();
            switch (currency) {
                case 'USD':
                    // Le montant d'entrée (CDF, devise principale) est converti EN USD
                    // ici - le message précédent disait l'inverse ("de USD à CDF"),
                    // simple erreur de libellé, le calcul (diviser par le taux) était
                    // déjà correct.
                    const convertedAmountToUSD = (amount / tauxDeChange).toFixed(3);
                    return {
                        code: 200,
                        message: `Montant converti de CDF à USD avec un taux de ${tauxDeChange}.`,
                        data: { currency, amount: parseFloat(convertedAmountToUSD) }
                    };

                case 'CDF':
                    return {
                        code: 200,
                        message: 'La devise est déjà en CDF, pas de conversion nécessaire.',
                        data: { currency, amount }
                    };

                default:
                    return {
                        code: 400,
                        message: 'Erreur : Devise non supportée.',
                        data: { currency, amount }
                    };
            }

        } catch (error: any) {
            // En cas d'erreur lors de l'exécution de la requête ou autre
            return {
                code: 500,
                message: `Erreur serveur : ${error.message}`,
                data: { currency, amount }
            };
        }
    },
    convertCurrency: async ({ amount, fromCurrency, toCurrency }: { amount: number, fromCurrency: string, toCurrency: string }) => {
        const apiKey = 'YOUR_API_KEY';
        const url = `http://data.fixer.io/api/latest?access_key=${apiKey}&base=${fromCurrency}&symbols=${toCurrency}`;

        try {
            const response = await fetch(url);
            const data = await response.json();

            if (!response.ok || data.error) {
                throw new Error(data.error ? data.error.info : 'Erreur lors de la récupération des taux de change');
            }

            if (!data.rates.hasOwnProperty(toCurrency)) {
                throw new Error("La devise cible n'est pas prise en charge");
            }

            const rate = data.rates[toCurrency];
            const convertedAmount = amount * rate;

            return convertedAmount;
        } catch (error: any) {
            return error.message;
        }
    },
    loggerSystem: ({ message, title }: { message: any, title: string }) => {
        const fl = fs.createWriteStream('src/__assets/as_log/log.system.infos.ini', {
            flags: 'a' // 'a' means appending (old data will be preserved)
        })
        fl.write(`\n Title => ${title}\n Info => ${message}\n Temps => ${new Date().toLocaleDateString()} - ${new Date().toLocaleTimeString()}`);
        fl.write(`\n--------------------------------------------------------------------`);
        fl.close()
    },
    // Délègue à Keccel (services.keccel.ts, POST /sms/v2/message.asp) - signature
    // et contrat (resolve en succès, reject sinon) inchangés pour les ~20 appelants
    // existants (PIN, identifiants @kivugreen.cd, proches, partenaires/banques).
    /**
     * Point d'envoi SMS UNIQUE de la plateforme (OTP/PIN, paiement
     * coopérative, notification acheteur, etc.) - centralise la
     * journalisation (SmsLogs) de chaque tentative, succès ou échec, sans
     * que chaque appelant ait à s'en soucier. `contexte`/`reference` sont
     * facultatifs (rétrocompatibles avec les appels existants).
     */
    //
    // Malgré son nom (gardé pour les ~37 appelants), c'est l'envoi de TOUT
    // message à une personne : WhatsApp (service whatsmeow), SMS (Keccel) ou
    // les deux, selon le réglage de l'administration - Configs.canal_otp pour
    // les codes (OTP, PIN, identifiants, reconnus automatiquement ou via
    // `nature`), Configs.canal_notifications pour le reste. Avec WhatsApp
    // seul, le SMS prend le relais si WhatsApp échoue. Résout si au moins un
    // canal a réussi, rejette sinon (contrat inchangé).
    // `canal` impose le canal (messages groupés de l'administration, voir
    // controller.diffusions.ts) au lieu du réglage.
    onSendSMS: async ({ to, content, is_flash, contexte, reference, nature, canal: canalImpose }: { to: string, content: string, is_flash: boolean, contexte?: string, reference?: string, nature?: NatureMessage, canal?: Canal }): Promise<{ code: number, message: string, data?: any }> => {
        const genre = natureDuMessage(content, nature)
        const canaux = canalImpose ? null : await Services.lireCanauxMessagerie()
        const canal: Canal = canalImpose || (genre === 'otp' ? canaux!.canal_otp : canaux!.canal_notifications)

        const { succes, tentatives } = await envoyerSelonCanal({
            canal,
            envoyerWhatsApp: () => WhatsAppService.envoyer({ to, message: content }),
            envoyerSms: () => KeccelService.sendSms({ to, message: content }),
        })
        // Jamais le contenu dans les journaux : il peut contenir un code ou un PIN.
        log(`Message ${genre} à ${to} : ${tentatives.map(t => `${t.canal}${t.secours ? ' (secours)' : ''}=${t.succes ? 'ok' : t.resultat.code}`).join(', ')}`)
        for (const t of tentatives) {
            try {
                SmsLogs.create({
                    telephone: to,
                    contenu: content,
                    contexte: contexte || 'generique',
                    statut_envoi: t.succes ? 'succes' : 'echec',
                    code_erreur: t.succes ? null : String(t.resultat.code),
                    reference_liee: reference || null,
                    canal: t.canal,
                }).then(() => { }).catch(() => { })
            } catch (e) { }
        }
        const reussie = tentatives.find(t => t.succes)
        if (succes && reussie) return reussie.resultat
        throw tentatives[tentatives.length - 1]?.resultat || { code: 500, message: "Aucun canal d'envoi disponible." }
    },

    /**
     * Paiement confirmé : prévient chaque transporteur choisi au panier
     * (Livraisons.detail_frais.trajets) - trajet, chargement, prix convenu,
     * délai et lieu de remise (entrepôt KivuGreen de la ville, d'où part la
     * distribution en ville). WhatsApp ou SMS selon le réglage des
     * notifications. Appelé par le webhook FlexPay ET par la vérification
     * périodique : chaque trajet est marqué « prévenu » avant l'envoi, donc
     * jamais prévenu deux fois ; la marque est retirée si l'envoi échoue.
     * Ne lève jamais d'exception.
     */
    notifierTransporteursCommande: async ({ transaction }: { transaction: string }): Promise<number> => {
        try {
            if (!transaction) return 0
            const livraison: any = await Livraisons.findOne({ where: { transaction } })
            if (!livraison) return 0
            const detail = typeof livraison.detail_frais === 'string' ? JSON.parse(livraison.detail_frais) : (livraison.detail_frais || {})
            const trajets = trajetsFiges(detail)
            const indices = trajetsANotifier(trajets)
            if (indices.length === 0) return 0

            const zone: any = livraison.id_zone ? (await ZonesLivraison.findOne({ where: { id: livraison.id_zone } }))?.toJSON() : null
            const ville = zone?.ville || livraison.zone_ville || trajets[indices[0]].destination
            const remise = zone?.est_entrepot
                ? `${zone.nom_entrepot || `entrepôt KivuGreen de ${ville}`}${zone.adresse_entrepot ? `, ${zone.adresse_entrepot}` : ''}${zone.telephone ? ` (tél. ${zone.telephone})` : ''}`
                : `KivuGreen à ${ville}${zone?.telephone ? ` (tél. ${zone.telephone})` : ''}`

            const enregistrer = async (liste: any[]) => {
                livraison.detail_frais = { ...detail, trajets: liste }
                livraison.changed('detail_frais', true)
                await livraison.save()
            }
            // Le transporteur choisi est pré-attribué aux préparations des coopératives
            // du trajet : la commande apparaît dans son espace (mesTrajets) et la
            // coopérative le voit déjà choisi au transfert (sans écraser un choix fait).
            for (const i of indices) {
                const t: any = trajets[i]
                const ids = Array.isArray(t.ids_cooperatives) ? t.ids_cooperatives.map(Number).filter(Boolean) : []
                if (t.id_transporteur && ids.length) {
                    await PreparationsCommande.update({ id_transporteur: t.id_transporteur } as any, { where: { transaction, id_cooperative: ids, id_transporteur: null } as any })
                        .catch((e: any) => log('Pré-attribution du transporteur impossible ==> ', e?.message))
                }
            }

            // Marque d'abord (évite un double envoi si les deux chemins de confirmation passent).
            const marque = new Date().toISOString()
            const liste = trajets.map((t, i) => (indices.includes(i) ? { ...t, transporteur_prevenu_le: marque } : t))
            await enregistrer(liste)

            let envoyes = 0
            for (const i of indices) {
                const t = liste[i]
                try {
                    await Services.onSendSMS({
                        is_flash: false, nature: 'notification', contexte: 'transporteur_commande', reference: transaction,
                        to: fillphone({ phone: String(t.telephone_transporteur) }),
                        content: messageTransporteur({ trajet: t, transaction, remise }),
                    })
                    envoyes++
                } catch (e) {
                    liste[i] = { ...t, transporteur_prevenu_le: null }
                    log(`Transporteur ${t.transporteur} non prévenu pour ${transaction}`)
                }
            }
            if (envoyes < indices.length) await enregistrer(liste)
            return envoyes
        } catch (error) {
            log('Erreur notification transporteurs ==> ', error)
            return 0
        }
    },

    /** Réglage des canaux (lu en base au plus toutes les 30 s). */
    lireCanauxMessagerie: async (): Promise<{ canal_otp: Canal, canal_notifications: Canal }> => {
        const maintenant = Date.now()
        if (cacheCanaux && maintenant - cacheCanaux.lu < 30000) return cacheCanaux.valeur
        let valeur = { canal_otp: normaliserCanal(undefined), canal_notifications: normaliserCanal(undefined) }
        try {
            const config: any = await Configs.findOne({ order: [['id', 'DESC']], attributes: ['canal_otp', 'canal_notifications'] })
            if (config) valeur = { canal_otp: normaliserCanal(config.canal_otp), canal_notifications: normaliserCanal(config.canal_notifications) }
        } catch (e) { /* colonnes absentes (migration non passée) : valeurs par défaut */ }
        cacheCanaux = { valeur, lu: maintenant }
        return valeur
    },
    oublierCanauxMessagerie: () => { cacheCanaux = null },
    onSendMailConfirmation: async ({
        cb,
        to,
        content: {
            fullname,
            confirmationink
        }
    }: { cb: Function, to: string, content: { fullname: string, confirmationink: string } }) => {
        cb = cb ? cb : () => { }
        fullname = capitalizeWords({ text: fullname })
        const transporter = nodemailer.createTransport({
            service: 'gmail',
            auth: {
                user: 'mukulima.app@gmail.com',
                pass: 'zusa tcto irad zvqb'
            }
        });

        const mailOptions = {
            from: 'Mukulima App, mukulima.app@gmail.com',
            to,
            subject: 'Configuration',
            html: `<!DOCTYPE html>
            <html xmlns:v="urn:schemas-microsoft-com:vml"
                xmlns:o="urn:schemas-microsoft-com:office:office" lang="en">
            
                <head>
                    <title></title>
                    <meta http-equiv="Content-Type" content="text/html; charset=utf-8">
                    <meta name="viewport"
                        content="width=device-width, initial-scale=1.0"><!--[if mso]><xml><o:OfficeDocumentSettings><o:PixelsPerInch>96</o:PixelsPerInch><o:AllowPNG/></o:OfficeDocumentSettings></xml><![endif]--><!--[if !mso]><!-->
                    <link href="https://fonts.googleapis.com/css?family=Noto+Serif"
                        rel="stylesheet" type="text/css">
                    <link
                        href="https://fonts.googleapis.com/css2?family=Inter&amp;family=Work+Sans:wght@700&amp;display=swap"
                        rel="stylesheet" type="text/css"><!--<![endif]-->
                    <style>
                    * {
                        box-sizing: border-box;
                    }
            
                    body {
                        margin: 0;
                        padding: 0;
                    }
            
                    a[x-apple-data-detectors] {
                        color: inherit !important;
                        text-decoration: inherit !important;
                    }
            
                    #MessageViewBody a {
                        color: inherit;
                        text-decoration: none;
                    }
            
                    p {
                        line-height: inherit
                    }
            
                    .desktop_hide,
                    .desktop_hide table {
                        mso-hide: all;
                        display: none;
                        max-height: 0px;
                        overflow: hidden;
                    }
            
                    .image_block img+div {
                        display: none;
                    }
            
                    @media (max-width:720px) {
                        .desktop_hide table.icons-inner {
                            display: inline-block !important;
                        }
            
                        .icons-inner {
                            text-align: center;
                        }
            
                        .icons-inner td {
                            margin: 0 auto;
                        }
            
                        .mobile_hide {
                            display: none;
                        }
            
                        .row-content {
                            width: 100% !important;
                        }
            
                        .stack .column {
                            width: 100%;
                            display: block;
                        }
            
                        .mobile_hide {
                            min-height: 0;
                            max-height: 0;
                            max-width: 0;
                            overflow: hidden;
                            font-size: 0px;
                        }
            
                        .desktop_hide,
                        .desktop_hide table {
                            display: table !important;
                            max-height: none !important;
                        }
            
                        .row-13 .column-1 .block-1.heading_block h1,
                        .row-13 .column-2 .block-1.paragraph_block td.pad>div,
                        .row-14 .column-2 .block-1.paragraph_block td.pad>div,
                        .row-2 .column-2 .block-1.paragraph_block td.pad>div,
                        .row-3 .column-1 .block-4.heading_block h1,
                        .row-6 .column-2 .block-1.heading_block h1,
                        .row-6 .column-2 .block-2.heading_block h1,
                        .row-6 .column-2 .block-3.paragraph_block td.pad>div,
                        .row-7 .column-2 .block-1.heading_block h1,
                        .row-7 .column-2 .block-2.heading_block h1,
                        .row-7 .column-2 .block-3.paragraph_block td.pad>div {
                            text-align: center !important;
                        }
            
                        .row-13 .column-2 .block-1.paragraph_block td.pad {
                            padding: 0 !important;
                        }
            
                        .row-14 .column-1,
                        .row-2 .column-1,
                        .row-4 .column-1,
                        .row-9 .column-1 {
                            padding: 20px 10px !important;
                        }
            
                        .row-2 .column-2 {
                            padding: 5px 25px 20px !important;
                        }
            
                        .row-6 .column-1,
                        .row-7 .column-1 {
                            padding: 15px 25px 0 !important;
                        }
            
                        .row-6 .column-2,
                        .row-7 .column-2 {
                            padding: 15px 20px 25px !important;
                        }
            
                        .row-10 .column-1 {
                            padding: 40px 20px !important;
                        }
            
                        .row-12 .column-1 {
                            padding: 0 20px 40px !important;
                        }
            
                        .row-13 .column-1 {
                            padding: 40px 25px 25px !important;
                        }
            
                        .row-13 .column-2 {
                            padding: 5px 25px 40px !important;
                        }
            
                        .row-14 .column-2 {
                            padding: 5px 30px 20px 25px !important;
                        }
                    }
                </style>
                </head>
            
                <body
                    style="background-color: #f7f7f7; margin: 0; padding: 0; -webkit-text-size-adjust: none; text-size-adjust: none;">
                    <table class="nl-container" width="100%" border="0" cellpadding="0"
                        cellspacing="0" role="presentation"
                        style="mso-table-lspace: 0pt; mso-table-rspace: 0pt; background-color: #f7f7f7;">
                        <tbody>
                            <tr>
                                <td>
                                    <table class="row row-1" align="center" width="100%"
                                        border="0" cellpadding="0" cellspacing="0"
                                        role="presentation"
                                        style="mso-table-lspace: 0pt; mso-table-rspace: 0pt;">
                                        <tbody>
                                            <tr>
                                                <td>
                                                    <table class="row-content stack"
                                                        align="center" border="0"
                                                        cellpadding="0" cellspacing="0"
                                                        role="presentation"
                                                        style="mso-table-lspace: 0pt; mso-table-rspace: 0pt; border-radius: 0; color: #000000; width: 700px; margin: 0 auto;"
                                                        width="700">
                                                        <tbody>
                                                            <tr>
                                                                <td class="column column-1"
                                                                    width="100%"
                                                                    style="mso-table-lspace: 0pt; mso-table-rspace: 0pt; font-weight: 400; text-align: left; padding-bottom: 5px; padding-top: 5px; vertical-align: top; border-top: 0px; border-right: 0px; border-bottom: 0px; border-left: 0px;">
                                                                    <div
                                                                        class="spacer_block block-1"
                                                                        style="height:15px;line-height:15px;font-size:1px;">&#8202;</div>
                                                                </td>
                                                            </tr>
                                                        </tbody>
                                                    </table>
                                                </td>
                                            </tr>
                                        </tbody>
                                    </table>
                                    <table class="row row-3" align="center" width="100%"
                                        border="0" cellpadding="0" cellspacing="0"
                                        role="presentation"
                                        style="mso-table-lspace: 0pt; mso-table-rspace: 0pt;">
                                        <tbody>
                                            <tr>
                                                <td>
                                                    <table class="row-content stack"
                                                        align="center" border="0"
                                                        cellpadding="0" cellspacing="0"
                                                        role="presentation"
                                                        style="mso-table-lspace: 0pt; mso-table-rspace: 0pt; background-color: #efeef4; border-bottom: 0 solid #EFEEF4; border-left: 0 solid #EFEEF4; border-right: 0px solid #EFEEF4; border-top: 0 solid #EFEEF4; color: #000000; width: 700px; margin: 0 auto;"
                                                        width="700">
                                                        <tbody>
                                                            <tr>
                                                                <td class="column column-1"
                                                                    width="100%"
                                                                    style="mso-table-lspace: 0pt; mso-table-rspace: 0pt; font-weight: 400; text-align: left; padding-bottom: 25px; padding-left: 25px; padding-right: 25px; padding-top: 35px; vertical-align: top; border-top: 0px; border-right: 0px; border-bottom: 0px; border-left: 0px;">
                                                                    <table
                                                                        class="icons_block block-1"
                                                                        width="100%"
                                                                        border="0"
                                                                        cellpadding="0"
                                                                        cellspacing="0"
                                                                        role="presentation"
                                                                        style="mso-table-lspace: 0pt; mso-table-rspace: 0pt;">
                                                                        <tr>
                                                                            <td class="pad"
                                                                                style="vertical-align: middle; color: #4f5aba; font-family: 'Noto Serif', Georgia, serif; font-size: 24px; letter-spacing: 0px; padding-bottom: 10px; padding-top: 10px; text-align: center;">
                                                                                <table
                                                                                    class="alignment"
                                                                                    cellpadding="0"
                                                                                    cellspacing="0"
                                                                                    role="presentation"
                                                                                    align="center"
                                                                                    style="mso-table-lspace: 0pt; mso-table-rspace: 0pt;">
                                                                                    <tr>
                                                                                        <td
                                                                                            style="vertical-align: middle; text-align: center; padding-top: 0px; padding-bottom: 0px; padding-left: 20px; padding-right: 20px;"><a
                                                                                                href="https://mukulima.com"
                                                                                                target="_self"
                                                                                                style="text-decoration: none;"><img
                                                                                                    class="icon"
                                                                                                    src="https://backend.mukulima.com/assets/s/fgreen.png"
                                                                                                    alt="new year celebration"
                                                                                                    height="128"
                                                                                                    width="109"
                                                                                                    align="center"
                                                                                                    style="display: block; height: auto; margin: 0 auto; border: 0;"></a></td>
                                                                                    </tr>
                                                                                </table>
                                                                            </td>
                                                                        </tr>
                                                                    </table>
                                                                    <table
                                                                        class="heading_block block-2"
                                                                        width="100%"
                                                                        border="0"
                                                                        cellpadding="0"
                                                                        cellspacing="0"
                                                                        role="presentation"
                                                                        style="mso-table-lspace: 0pt; mso-table-rspace: 0pt;">
                                                                        <tr>
                                                                            <td class="pad"
                                                                                style="padding-top:10px;text-align:center;width:100%;">
                                                                                <h1
                                                                                    style="margin: 0; color: #003300; direction: ltr; font-family: 'Noto Serif', Georgia, serif; font-size: 41px; font-weight: 700; letter-spacing: normal; line-height: 120%; text-align: center; margin-top: 0; margin-bottom: 0; mso-line-height-alt: 49.199999999999996px;"><span
                                                                                        class="tinyMce-placeholder">FELICITATION&nbsp;</span></h1>
                                                                            </td>
                                                                        </tr>
                                                                    </table>
                                                                    <table
                                                                        class="heading_block block-3"
                                                                        width="100%"
                                                                        border="0"
                                                                        cellpadding="0"
                                                                        cellspacing="0"
                                                                        role="presentation"
                                                                        style="mso-table-lspace: 0pt; mso-table-rspace: 0pt;">
                                                                        <tr>
                                                                            <td class="pad"
                                                                                style="padding-bottom:10px;padding-top:10px;text-align:center;width:100%;">
                                                                                <h2
                                                                                    style="margin: 0; color: #201f42; direction: ltr; font-family: 'Noto Serif', Georgia, serif; font-size: 24px; font-weight: 700; letter-spacing: normal; line-height: 120%; text-align: center; margin-top: 0; margin-bottom: 0; mso-line-height-alt: 28.799999999999997px;">${fullname}</h2>
                                                                            </td>
                                                                        </tr>
                                                                    </table>
                                                                    <table
                                                                        class="heading_block block-4"
                                                                        width="100%"
                                                                        border="0"
                                                                        cellpadding="10"
                                                                        cellspacing="0"
                                                                        role="presentation"
                                                                        style="mso-table-lspace: 0pt; mso-table-rspace: 0pt;">
                                                                        <!-- <tr>
                                                                            <td class="pad">
                                                                                <h1
                                                                                    style="margin: 0; color: #201f42; direction: ltr; font-family: Inter, sans-serif; font-size: 18px; font-weight: 400; letter-spacing: normal; line-height: 150%; text-align: center; margin-top: 0; margin-bottom: 0; mso-line-height-alt: 27px;"><span
                                                                                        class="tinyMce-placeholder">DECEMBER
                                                                                        18TH
                                                                                        2023<br>7:00
                                                                                        -
                                                                                        9:30
                                                                                        PM<br></span></h1>
                                                                            </td>
                                                                        </tr> -->
                                                                    </table>
                                                                    <table
                                                                        class="paragraph_block block-5"
                                                                        width="100%"
                                                                        border="0"
                                                                        cellpadding="0"
                                                                        cellspacing="0"
                                                                        role="presentation"
                                                                        style="mso-table-lspace: 0pt; mso-table-rspace: 0pt; word-break: break-word;">
                                                                        <tr>
                                                                            <td class="pad"
                                                                                style="padding-left:10px;padding-right:10px;">
                                                                                <div
                                                                                    style="color:#201f42;direction:ltr;font-family:Inter, sans-serif;font-size:16px;font-weight:400;letter-spacing:0px;line-height:180%;text-align:center;mso-line-height-alt:28.8px;">
                                                                                    <p
                                                                                        style="margin: 0;">Nous
                                                                                        sommes
                                                                                        ravis
                                                                                        de
                                                                                        vous
                                                                                        accueillir
                                                                                        chez
                                                                                        APPNAME
                                                                                        !
                                                                                        Merci
                                                                                        de
                                                                                        choisir
                                                                                        notre
                                                                                        service.
            
                                                                                        Pour
                                                                                        finaliser
                                                                                        votre
                                                                                        inscription,
                                                                                        veuillez
                                                                                        confirmer
                                                                                        votre
                                                                                        adresse
                                                                                        e-mail
                                                                                        en
                                                                                        cliquant
                                                                                        sur
                                                                                        le
                                                                                        lien
                                                                                        ci-dessous
                                                                                        :
            
                                                                                        [${confirmationink}]
            
                                                                                        Cette
                                                                                        étape
                                                                                        est
                                                                                        cruciale
                                                                                        pour
                                                                                        garantir
                                                                                        la
                                                                                        sécurité
                                                                                        de
                                                                                        votre
                                                                                        compte
                                                                                        et
                                                                                        vous
                                                                                        tenir
                                                                                        informé(e)
                                                                                        de
                                                                                        toutes
                                                                                        les
                                                                                        mises
                                                                                        à
                                                                                        jour
                                                                                        importantes.
                                                                                        En
                                                                                        cas
                                                                                        de
                                                                                        problème,
                                                                                        n'hésitez
                                                                                        pas
                                                                                        à
                                                                                        nous
                                                                                        contacter
                                                                                        à
                                                                                        [{MAILAPP}].
            
                                                                                        Nous
                                                                                        sommes
                                                                                        impatients
                                                                                        de
                                                                                        vous
                                                                                        offrir
                                                                                        la
                                                                                        meilleure
                                                                                        expérience
                                                                                        possible.
            
                                                                                        Cordialement&nbsp;</p>
                                                                                </div>
                                                                            </td>
                                                                        </tr>
                                                                    </table>
                                                                    <table
                                                                        class="button_block block-6"
                                                                        width="100%"
                                                                        border="0"
                                                                        cellpadding="0"
                                                                        cellspacing="0"
                                                                        role="presentation"
                                                                        style="mso-table-lspace: 0pt; mso-table-rspace: 0pt;">
                                                                        <tr>
                                                                            <td class="pad"
                                                                                style="padding-bottom:15px;padding-top:20px;text-align:center;">
                                                                                <div
                                                                                    class="alignment"
                                                                                    align="center"><a
                                                                                        href="${confirmationink}"
                                                                                        target="_blank"
                                                                                        style="text-decoration:none;display:inline-block;color:#ffffff;background-color:#003300;border-radius:0px;width:auto;border-top:1px solid #201F42;font-weight:400;border-right:1px solid #201F42;border-bottom:1px solid #201F42;border-left:1px solid #201F42;padding-top:5px;padding-bottom:5px;font-family:'Noto Serif', Georgia, serif;font-size:16px;text-align:center;mso-border-alt:none;word-break:keep-all;"><span
                                                                                            style="padding-left:30px;padding-right:30px;font-size:16px;display:inline-block;letter-spacing:normal;"><span
                                                                                                style="word-break: break-word; line-height: 32px;">CONFIRMER
                                                                                                LE
                                                                                                MAIL</span></span></a><!--[if mso]></center></v:textbox></v:roundrect><![endif]--></div>
                                                                            </td>
                                                                        </tr>
                                                                    </table>
                                                                </td>
                                                            </tr>
                                                        </tbody>
                                                    </table>
                                                </td>
                                            </tr>
                                        </tbody>
                                    </table>
                                    <table class="row row-4" align="center" width="100%"
                                        border="0" cellpadding="0" cellspacing="0"
                                        role="presentation"
                                        style="mso-table-lspace: 0pt; mso-table-rspace: 0pt;">
                                        <tbody>
                                            <tr>
                                                <td>
                                                    <table class="row-content stack"
                                                        align="center" border="0"
                                                        cellpadding="0" cellspacing="0"
                                                        role="presentation"
                                                        style="mso-table-lspace: 0pt; mso-table-rspace: 0pt; background-image: url('https://d1oco4z2z1fhwp.cloudfront.net/templates/default/7836/Header-bg.png'); background-repeat: no-repeat; background-size: cover; border-radius: 0; color: #000000; background-color: #efeef4; width: 700px; margin: 0 auto;"
                                                        width="700">
                                                        <tbody>
                                                            <tr>
                                                                <td class="column column-1"
                                                                    width="100%"
                                                                    style="mso-table-lspace: 0pt; mso-table-rspace: 0pt; font-weight: 400; text-align: left; padding-bottom: 25px; padding-left: 10px; padding-right: 10px; padding-top: 25px; vertical-align: middle; border-top: 0px; border-right: 0px; border-bottom: 0px; border-left: 0px;">
                                                                    <div
                                                                        class="spacer_block block-1"
                                                                        style="height:60px;line-height:60px;font-size:1px;">&#8202;</div>
                                                                </td>
                                                            </tr>
                                                        </tbody>
                                                    </table>
                                                </td>
                                            </tr>
                                        </tbody>
                                    </table>
                                    <table class="row row-13" align="center" width="100%"
                                        border="0" cellpadding="0" cellspacing="0"
                                        role="presentation"
                                        style="mso-table-lspace: 0pt; mso-table-rspace: 0pt;">
                                        <tbody>
                                            <tr>
                                                <td>
                                                    <table class="row-content stack"
                                                        align="center" border="0"
                                                        cellpadding="0" cellspacing="0"
                                                        role="presentation"
                                                        style="mso-table-lspace: 0pt; mso-table-rspace: 0pt;  background-repeat: no-repeat; background-size: cover; background-color: #003300; border-radius: 0; color: #000000; width: 700px; margin: 0 auto;"
                                                        width="700">
                                                        <tbody>
                                                            <tr>
                                                                <td class="column column-1"
                                                                    width="50%"
                                                                    style="mso-table-lspace: 0pt; mso-table-rspace: 0pt; font-weight: 400; text-align: left; padding-bottom: 40px; padding-left: 25px; padding-right: 25px; padding-top: 40px; vertical-align: middle; border-top: 0px; border-right: 0px; border-bottom: 0px; border-left: 0px;">
                                                                    <table
                                                                        class="heading_block block-1"
                                                                        width="100%"
                                                                        border="0"
                                                                        cellpadding="0"
                                                                        cellspacing="0"
                                                                        role="presentation"
                                                                        style="mso-table-lspace: 0pt; mso-table-rspace: 0pt;">
                                                                        <tr>
                                                                            <td class="pad"
                                                                                style="padding-bottom:5px;padding-left:10px;padding-top:5px;text-align:center;width:100%;">
                                                                                <h1
                                                                                    style="margin: 0; color: #ffffff; direction: ltr; font-family: 'Noto Serif', Georgia, serif; font-size: 40px; font-weight: 700; letter-spacing: normal; line-height: 120%; text-align: left; margin-top: 0; margin-bottom: 0; mso-line-height-alt: 48px;"><span
                                                                                        class="tinyMce-placeholder">Pour
                                                                                        plus
                                                                                        d'informations<br></span></h1>
                                                                            </td>
                                                                        </tr>
                                                                    </table>
                                                                </td>
                                                                <td class="column column-2"
                                                                    width="50%"
                                                                    style="mso-table-lspace: 0pt; mso-table-rspace: 0pt; font-weight: 400; text-align: left; padding-bottom: 40px; padding-left: 25px; padding-right: 25px; padding-top: 40px; vertical-align: middle; border-top: 0px; border-right: 0px; border-bottom: 0px; border-left: 0px;">
                                                                    <table
                                                                        class="paragraph_block block-1"
                                                                        width="100%"
                                                                        border="0"
                                                                        cellpadding="0"
                                                                        cellspacing="0"
                                                                        role="presentation"
                                                                        style="mso-table-lspace: 0pt; mso-table-rspace: 0pt; word-break: break-word;">
                                                                        <tr>
                                                                            <td class="pad"
                                                                                style="padding-right:10px;">
                                                                                <div
                                                                                    style="color:#ffffff;direction:ltr;font-family:Inter, sans-serif;font-size:16px;font-weight:400;letter-spacing:0px;line-height:120%;text-align:right;mso-line-height-alt:19.2px;">
                                                                                    <p
                                                                                        style="margin: 0;"><a
                                                                                            href="mailto:kivugreencorp@gmail.com"
                                                                                            target="_blank"
                                                                                            style="text-decoration: underline; color: #ffffff;"
                                                                                            rel="noopener"><u>Nous
                                                                                                contacter
                                                                                            </u>
                                                                                            -&gt;</a></p>
                                                                                </div>
                                                                            </td>
                                                                        </tr>
                                                                    </table>
                                                                </td>
                                                            </tr>
                                                        </tbody>
                                                    </table>
                                                </td>
                                            </tr>
                                        </tbody>
                                    </table>
                                    <table class="row row-14" align="center" width="100%"
                                        border="0" cellpadding="0" cellspacing="0"
                                        role="presentation"
                                        style="mso-table-lspace: 0pt; mso-table-rspace: 0pt; background-size: auto;">
                                        <tbody>
                                            <tr>
                                                <td>
                                                    <table class="row-content stack"
                                                        align="center" border="0"
                                                        cellpadding="0" cellspacing="0"
                                                        role="presentation"
                                                        style="mso-table-lspace: 0pt; mso-table-rspace: 0pt; border-radius: 0; color: #000000; background-size: auto; background-color: #201f42; width: 700px; margin: 0 auto;"
                                                        width="700">
                                                        <tbody>
                                                            <tr>
                                                                <td class="column column-1"
                                                                    width="33.333333333333336%"
                                                                    style="mso-table-lspace: 0pt; mso-table-rspace: 0pt; font-weight: 400; text-align: left; padding-bottom: 20px; padding-left: 30px; padding-right: 10px; padding-top: 20px; vertical-align: middle; border-top: 0px; border-right: 0px; border-bottom: 0px; border-left: 0px;">
                                                                    <table
                                                                        class="image_block block-1"
                                                                        width="100%"
                                                                        border="0"
                                                                        cellpadding="0"
                                                                        cellspacing="0"
                                                                        role="presentation"
                                                                        style="mso-table-lspace: 0pt; mso-table-rspace: 0pt;">
                                                                        <tr>
                                                                            <td class="pad"
                                                                                style="width:100%;padding-right:0px;padding-left:0px;">
                                                                                <div
                                                                                    class="alignment"
                                                                                    align="center"
                                                                                    style="line-height:10px">
                                                                                    <div
                                                                                        style="max-width: 60.66666666666663px;"><a
                                                                                            href="https://mukulima.com"
                                                                                            target="_blank"
                                                                                            style="outline:none"
                                                                                            tabindex="-1"><img
                                                                                                src="https://backend.mukulima.com/assets/s/fblanc.png"
                                                                                                style="display: block; height: auto; border: 0; width: 100%;"
                                                                                                width="154.66666666666663"
                                                                                                alt="Mukulima"
                                                                                                title="Mukulima"></a></div>
                                                                                </div>
                                                                            </td>
                                                                        </tr>
                                                                    </table>
                                                                </td>
                                                                <td class="column column-2"
                                                                    width="66.66666666666667%"
                                                                    style="mso-table-lspace: 0pt; mso-table-rspace: 0pt; font-weight: 400; text-align: left; padding-bottom: 5px; padding-left: 25px; padding-right: 30px; padding-top: 5px; vertical-align: middle; border-top: 0px; border-right: 0px; border-bottom: 0px; border-left: 0px;">
                                                                    <table
                                                                        class="paragraph_block block-1"
                                                                        width="100%"
                                                                        border="0"
                                                                        cellpadding="0"
                                                                        cellspacing="0"
                                                                        role="presentation"
                                                                        style="mso-table-lspace: 0pt; mso-table-rspace: 0pt; word-break: break-word;">
                                                                        <tr>
                                                                            <td class="pad">
                                                                                <div
                                                                                    style="color:#ffffff;direction:ltr;font-family:Inter, sans-serif;font-size:14px;font-weight:400;letter-spacing:0px;line-height:120%;text-align:right;mso-line-height-alt:16.8px;">
                                                                                    <p
                                                                                        style="margin: 0;">Copyright
                                                                                        ©
                                                                                        2024
                                                                                        Mukulima
                                                                                        App</p>
                                                                                </div>
                                                                            </td>
                                                                        </tr>
                                                                    </table>
                                                                </td>
                                                            </tr>
                                                        </tbody>
                                                    </table>
                                                </td>
                                            </tr>
                                        </tbody>
                                    </table>
                                    <table class="row row-15" align="center" width="100%"
                                        border="0" cellpadding="0" cellspacing="0"
                                        role="presentation"
                                        style="mso-table-lspace: 0pt; mso-table-rspace: 0pt; background-color: #ffffff;">
                                        <tbody>
                                            <tr>
                                                <td>
                                                    <table class="row-content stack"
                                                        align="center" border="0"
                                                        cellpadding="0" cellspacing="0"
                                                        role="presentation"
                                                        style="mso-table-lspace: 0pt; mso-table-rspace: 0pt; background-color: #ffffff; color: #000000; width: 700px; margin: 0 auto;"
                                                        width="700">
                                                        <tbody>
                                                            <tr>
                                                                <td class="column column-1"
                                                                    width="100%"
                                                                    style="mso-table-lspace: 0pt; mso-table-rspace: 0pt; font-weight: 400; text-align: left; padding-bottom: 5px; padding-top: 5px; vertical-align: top; border-top: 0px; border-right: 0px; border-bottom: 0px; border-left: 0px;">
                                                                    <table
                                                                        class="icons_block block-1"
                                                                        width="100%"
                                                                        border="0"
                                                                        cellpadding="0"
                                                                        cellspacing="0"
                                                                        role="presentation"
                                                                        style="mso-table-lspace: 0pt; mso-table-rspace: 0pt;">
                                                                        <tr>
                                                                            <td class="pad"
                                                                                style="vertical-align: middle; color: #1e0e4b; font-family: 'Inter', sans-serif; font-size: 15px; padding-bottom: 5px; padding-top: 5px; text-align: center;">
                                                                                <table
                                                                                    width="100%"
                                                                                    cellpadding="0"
                                                                                    cellspacing="0"
                                                                                    role="presentation"
                                                                                    style="mso-table-lspace: 0pt; mso-table-rspace: 0pt;">
                                                                                    <tr>
                                                                                        <td
                                                                                            class="alignment"
                                                                                            style="vertical-align: middle; text-align: center;"><!--[if vml]><table align="center" cellpadding="0" cellspacing="0" role="presentation" style="display:inline-block;padding-left:0px;padding-right:0px;mso-table-lspace: 0pt;mso-table-rspace: 0pt;"><![endif]-->
                                                                                            <!--[if !vml]><!-->
                                                                                            <table
                                                                                                class="icons-inner"
                                                                                                style="mso-table-lspace: 0pt; mso-table-rspace: 0pt; display: inline-block; margin-right: -4px; padding-left: 0px; padding-right: 0px;"
                                                                                                cellpadding="0"
                                                                                                cellspacing="0"
                                                                                                role="presentation"><!--<![endif]-->
                                                                                                <tr>
                                                                                                    <td
                                                                                                        style="vertical-align: middle; text-align: center; padding-top: 5px; padding-bottom: 5px; padding-left: 5px; padding-right: 6px;"><a
                                                                                                            href="https://mukulima.com/"
                                                                                                            target="_blank"
                                                                                                            style="text-decoration: none;"><img
                                                                                                                class="icon"
                                                                                                                alt="Mukulima Logo"
                                                                                                                src="https://backend.mukulima.com/assets/s/fgreen.png"
                                                                                                                height="32"
                                                                                                                width="34"
                                                                                                                align="center"
                                                                                                                style="display: block; height: auto; margin: 0 auto; border: 0;"></a></td>
                                                                                                    <td
                                                                                                        style="font-family: 'Inter', sans-serif; font-size: 15px; font-weight: undefined; color: #1e0e4b; vertical-align: middle; letter-spacing: undefined; text-align: center;"><a
                                                                                                            href="https://mukulima.com/"
                                                                                                            target="_blank"
                                                                                                            style="color: #1e0e4b; text-decoration: none;">Mukulima
                                                                                                            App</a></td>
                                                                                                </tr>
                                                                                            </table>
                                                                                        </td>
                                                                                    </tr>
                                                                                </table>
                                                                            </td>
                                                                        </tr>
                                                                    </table>
                                                                </td>
                                                            </tr>
                                                        </tbody>
                                                    </table>
                                                </td>
                                            </tr>
                                        </tbody>
                                    </table>
                                </td>
                            </tr>
                        </tbody>
                    </table><!-- End -->
                </body>
            
            </html>`
        };

        transporter.sendMail(mailOptions, (error, info) => {
            if (error) {
                console.log('====================================');
                console.log(error);
                console.log('====================================');
                return cb(undefined, { code: 500, message: "error", data: error })
            } else {
                return cb(undefined, { code: 200, message: "Email sent", data: info })
            }
        });
    },
    onSendMail: async ({
        cb,
        to,
        content: {
            fullname,
            confirmationlink
        }
    }: { cb: Function, to: string, content: { fullname: string, confirmationlink: string } }) => {
        cb = cb ? cb : () => { }
        fullname = capitalizeWords({ text: fullname })
        const transporter = nodemailer.createTransport({
            service: 'gmail',
            auth: {
                user: 'mukulima.app@gmail.com',
                pass: 'zusa tcto irad zvqb'
            }
        });

        const mailOptions = {
            from: 'Mukulima App, mukulima.app@gmail.com',
            to,
            subject: 'Configuration',
            html: `<!DOCTYPE html>
            <html xmlns:v="urn:schemas-microsoft-com:vml"
                xmlns:o="urn:schemas-microsoft-com:office:office" lang="en">
            
                <head>
                    <title></title>
                    <meta http-equiv="Content-Type" content="text/html; charset=utf-8">
                    <meta name="viewport"
                        content="width=device-width, initial-scale=1.0"><!--[if mso]><xml><o:OfficeDocumentSettings><o:PixelsPerInch>96</o:PixelsPerInch><o:AllowPNG/></o:OfficeDocumentSettings></xml><![endif]--><!--[if !mso]><!-->
                    <link href="https://fonts.googleapis.com/css?family=Noto+Serif"
                        rel="stylesheet" type="text/css">
                    <link
                        href="https://fonts.googleapis.com/css2?family=Inter&amp;family=Work+Sans:wght@700&amp;display=swap"
                        rel="stylesheet" type="text/css"><!--<![endif]-->
                    <style>
                    * {
                        box-sizing: border-box;
                    }
            
                    body {
                        margin: 0;
                        padding: 0;
                    }
            
                    a[x-apple-data-detectors] {
                        color: inherit !important;
                        text-decoration: inherit !important;
                    }
            
                    #MessageViewBody a {
                        color: inherit;
                        text-decoration: none;
                    }
            
                    p {
                        line-height: inherit
                    }
            
                    .desktop_hide,
                    .desktop_hide table {
                        mso-hide: all;
                        display: none;
                        max-height: 0px;
                        overflow: hidden;
                    }
            
                    .image_block img+div {
                        display: none;
                    }
            
                    @media (max-width:720px) {
                        .desktop_hide table.icons-inner {
                            display: inline-block !important;
                        }
            
                        .icons-inner {
                            text-align: center;
                        }
            
                        .icons-inner td {
                            margin: 0 auto;
                        }
            
                        .mobile_hide {
                            display: none;
                        }
            
                        .row-content {
                            width: 100% !important;
                        }
            
                        .stack .column {
                            width: 100%;
                            display: block;
                        }
            
                        .mobile_hide {
                            min-height: 0;
                            max-height: 0;
                            max-width: 0;
                            overflow: hidden;
                            font-size: 0px;
                        }
            
                        .desktop_hide,
                        .desktop_hide table {
                            display: table !important;
                            max-height: none !important;
                        }
            
                        .row-13 .column-1 .block-1.heading_block h1,
                        .row-13 .column-2 .block-1.paragraph_block td.pad>div,
                        .row-14 .column-2 .block-1.paragraph_block td.pad>div,
                        .row-2 .column-2 .block-1.paragraph_block td.pad>div,
                        .row-3 .column-1 .block-4.heading_block h1,
                        .row-6 .column-2 .block-1.heading_block h1,
                        .row-6 .column-2 .block-2.heading_block h1,
                        .row-6 .column-2 .block-3.paragraph_block td.pad>div,
                        .row-7 .column-2 .block-1.heading_block h1,
                        .row-7 .column-2 .block-2.heading_block h1,
                        .row-7 .column-2 .block-3.paragraph_block td.pad>div {
                            text-align: center !important;
                        }
            
                        .row-13 .column-2 .block-1.paragraph_block td.pad {
                            padding: 0 !important;
                        }
            
                        .row-14 .column-1,
                        .row-2 .column-1,
                        .row-4 .column-1,
                        .row-9 .column-1 {
                            padding: 20px 10px !important;
                        }
            
                        .row-2 .column-2 {
                            padding: 5px 25px 20px !important;
                        }
            
                        .row-6 .column-1,
                        .row-7 .column-1 {
                            padding: 15px 25px 0 !important;
                        }
            
                        .row-6 .column-2,
                        .row-7 .column-2 {
                            padding: 15px 20px 25px !important;
                        }
            
                        .row-10 .column-1 {
                            padding: 40px 20px !important;
                        }
            
                        .row-12 .column-1 {
                            padding: 0 20px 40px !important;
                        }
            
                        .row-13 .column-1 {
                            padding: 40px 25px 25px !important;
                        }
            
                        .row-13 .column-2 {
                            padding: 5px 25px 40px !important;
                        }
            
                        .row-14 .column-2 {
                            padding: 5px 30px 20px 25px !important;
                        }
                    }
                </style>
                </head>
            
                <body
                    style="background-color: #f7f7f7; margin: 0; padding: 0; -webkit-text-size-adjust: none; text-size-adjust: none;">
                    <table class="nl-container" width="100%" border="0" cellpadding="0"
                        cellspacing="0" role="presentation"
                        style="mso-table-lspace: 0pt; mso-table-rspace: 0pt; background-color: #f7f7f7;">
                        <tbody>
                            <tr>
                                <td>
                                    <table class="row row-1" align="center" width="100%"
                                        border="0" cellpadding="0" cellspacing="0"
                                        role="presentation"
                                        style="mso-table-lspace: 0pt; mso-table-rspace: 0pt;">
                                        <tbody>
                                            <tr>
                                                <td>
                                                    <table class="row-content stack"
                                                        align="center" border="0"
                                                        cellpadding="0" cellspacing="0"
                                                        role="presentation"
                                                        style="mso-table-lspace: 0pt; mso-table-rspace: 0pt; border-radius: 0; color: #000000; width: 700px; margin: 0 auto;"
                                                        width="700">
                                                        <tbody>
                                                            <tr>
                                                                <td class="column column-1"
                                                                    width="100%"
                                                                    style="mso-table-lspace: 0pt; mso-table-rspace: 0pt; font-weight: 400; text-align: left; padding-bottom: 5px; padding-top: 5px; vertical-align: top; border-top: 0px; border-right: 0px; border-bottom: 0px; border-left: 0px;">
                                                                    <div
                                                                        class="spacer_block block-1"
                                                                        style="height:15px;line-height:15px;font-size:1px;">&#8202;</div>
                                                                </td>
                                                            </tr>
                                                        </tbody>
                                                    </table>
                                                </td>
                                            </tr>
                                        </tbody>
                                    </table>
                                    <table class="row row-3" align="center" width="100%"
                                        border="0" cellpadding="0" cellspacing="0"
                                        role="presentation"
                                        style="mso-table-lspace: 0pt; mso-table-rspace: 0pt;">
                                        <tbody>
                                            <tr>
                                                <td>
                                                    <table class="row-content stack"
                                                        align="center" border="0"
                                                        cellpadding="0" cellspacing="0"
                                                        role="presentation"
                                                        style="mso-table-lspace: 0pt; mso-table-rspace: 0pt; background-color: #efeef4; border-bottom: 0 solid #EFEEF4; border-left: 0 solid #EFEEF4; border-right: 0px solid #EFEEF4; border-top: 0 solid #EFEEF4; color: #000000; width: 700px; margin: 0 auto;"
                                                        width="700">
                                                        <tbody>
                                                            <tr>
                                                                <td class="column column-1"
                                                                    width="100%"
                                                                    style="mso-table-lspace: 0pt; mso-table-rspace: 0pt; font-weight: 400; text-align: left; padding-bottom: 25px; padding-left: 25px; padding-right: 25px; padding-top: 35px; vertical-align: top; border-top: 0px; border-right: 0px; border-bottom: 0px; border-left: 0px;">
                                                                    <table
                                                                        class="icons_block block-1"
                                                                        width="100%"
                                                                        border="0"
                                                                        cellpadding="0"
                                                                        cellspacing="0"
                                                                        role="presentation"
                                                                        style="mso-table-lspace: 0pt; mso-table-rspace: 0pt;">
                                                                        <tr>
                                                                            <td class="pad"
                                                                                style="vertical-align: middle; color: #4f5aba; font-family: 'Noto Serif', Georgia, serif; font-size: 24px; letter-spacing: 0px; padding-bottom: 10px; padding-top: 10px; text-align: center;">
                                                                                <table
                                                                                    class="alignment"
                                                                                    cellpadding="0"
                                                                                    cellspacing="0"
                                                                                    role="presentation"
                                                                                    align="center"
                                                                                    style="mso-table-lspace: 0pt; mso-table-rspace: 0pt;">
                                                                                    <tr>
                                                                                        <td
                                                                                            style="vertical-align: middle; text-align: center; padding-top: 0px; padding-bottom: 0px; padding-left: 20px; padding-right: 20px;"><a
                                                                                                href="https://mukulima.com"
                                                                                                target="_self"
                                                                                                style="text-decoration: none;"><img
                                                                                                    class="icon"
                                                                                                    src="https://backend.mukulima.com/assets/s/fgreen.png"
                                                                                                    alt="new year celebration"
                                                                                                    height="128"
                                                                                                    width="109"
                                                                                                    align="center"
                                                                                                    style="display: block; height: auto; margin: 0 auto; border: 0;"></a></td>
                                                                                    </tr>
                                                                                </table>
                                                                            </td>
                                                                        </tr>
                                                                    </table>
                                                                    <table
                                                                        class="heading_block block-2"
                                                                        width="100%"
                                                                        border="0"
                                                                        cellpadding="0"
                                                                        cellspacing="0"
                                                                        role="presentation"
                                                                        style="mso-table-lspace: 0pt; mso-table-rspace: 0pt;">
                                                                        <tr>
                                                                            <td class="pad"
                                                                                style="padding-top:10px;text-align:center;width:100%;">
                                                                                <h1
                                                                                    style="margin: 0; color: #003300; direction: ltr; font-family: 'Noto Serif', Georgia, serif; font-size: 41px; font-weight: 700; letter-spacing: normal; line-height: 120%; text-align: center; margin-top: 0; margin-bottom: 0; mso-line-height-alt: 49.199999999999996px;"><span
                                                                                        class="tinyMce-placeholder">FELICITATION&nbsp;</span></h1>
                                                                            </td>
                                                                        </tr>
                                                                    </table>
                                                                    <table
                                                                        class="heading_block block-3"
                                                                        width="100%"
                                                                        border="0"
                                                                        cellpadding="0"
                                                                        cellspacing="0"
                                                                        role="presentation"
                                                                        style="mso-table-lspace: 0pt; mso-table-rspace: 0pt;">
                                                                        <tr>
                                                                            <td class="pad"
                                                                                style="padding-bottom:10px;padding-top:10px;text-align:center;width:100%;">
                                                                                <h2
                                                                                    style="margin: 0; color: #201f42; direction: ltr; font-family: 'Noto Serif', Georgia, serif; font-size: 24px; font-weight: 700; letter-spacing: normal; line-height: 120%; text-align: center; margin-top: 0; margin-bottom: 0; mso-line-height-alt: 28.799999999999997px;">${fullname}</h2>
                                                                            </td>
                                                                        </tr>
                                                                    </table>
                                                                    <table
                                                                        class="heading_block block-4"
                                                                        width="100%"
                                                                        border="0"
                                                                        cellpadding="10"
                                                                        cellspacing="0"
                                                                        role="presentation"
                                                                        style="mso-table-lspace: 0pt; mso-table-rspace: 0pt;">
                                                                        <!-- <tr>
                                                                            <td class="pad">
                                                                                <h1
                                                                                    style="margin: 0; color: #201f42; direction: ltr; font-family: Inter, sans-serif; font-size: 18px; font-weight: 400; letter-spacing: normal; line-height: 150%; text-align: center; margin-top: 0; margin-bottom: 0; mso-line-height-alt: 27px;"><span
                                                                                        class="tinyMce-placeholder">DECEMBER
                                                                                        18TH
                                                                                        2023<br>7:00
                                                                                        -
                                                                                        9:30
                                                                                        PM<br></span></h1>
                                                                            </td>
                                                                        </tr> -->
                                                                    </table>
                                                                    <table
                                                                        class="paragraph_block block-5"
                                                                        width="100%"
                                                                        border="0"
                                                                        cellpadding="0"
                                                                        cellspacing="0"
                                                                        role="presentation"
                                                                        style="mso-table-lspace: 0pt; mso-table-rspace: 0pt; word-break: break-word;">
                                                                        <tr>
                                                                            <td class="pad"
                                                                                style="padding-left:10px;padding-right:10px;">
                                                                                <div
                                                                                    style="color:#201f42;direction:ltr;font-family:Inter, sans-serif;font-size:16px;font-weight:400;letter-spacing:0px;line-height:180%;text-align:center;mso-line-height-alt:28.8px;">
                                                                                    <p
                                                                                        style="margin: 0;">Nous
                                                                                        sommes
                                                                                        ravis
                                                                                        de
                                                                                        vous
                                                                                        accueillir
                                                                                        chez
                                                                                        {APPNAME}
                                                                                        !
                                                                                        Merci
                                                                                        de
                                                                                        choisir
                                                                                        notre
                                                                                        service.
            
                                                                                        Pour
                                                                                        finaliser
                                                                                        votre
                                                                                        inscription,
                                                                                        veuillez
                                                                                        confirmer
                                                                                        votre
                                                                                        adresse
                                                                                        e-mail
                                                                                        en
                                                                                        cliquant
                                                                                        sur
                                                                                        le
                                                                                        lien
                                                                                        ci-dessous
                                                                                        :
            
                                                                                        [${confirmationlink}]
            
                                                                                        Cette
                                                                                        étape
                                                                                        est
                                                                                        cruciale
                                                                                        pour
                                                                                        garantir
                                                                                        la
                                                                                        sécurité
                                                                                        de
                                                                                        votre
                                                                                        compte
                                                                                        et
                                                                                        vous
                                                                                        tenir
                                                                                        informé(e)
                                                                                        de
                                                                                        toutes
                                                                                        les
                                                                                        mises
                                                                                        à
                                                                                        jour
                                                                                        importantes.
                                                                                        En
                                                                                        cas
                                                                                        de
                                                                                        problème,
                                                                                        n'hésitez
                                                                                        pas
                                                                                        à
                                                                                        nous
                                                                                        contacter
                                                                                        à
                                                                                        [{MAILAPP}].
            
                                                                                        Nous
                                                                                        sommes
                                                                                        impatients
                                                                                        de
                                                                                        vous
                                                                                        offrir
                                                                                        la
                                                                                        meilleure
                                                                                        expérience
                                                                                        possible.
            
                                                                                        Cordialement&nbsp;</p>
                                                                                </div>
                                                                            </td>
                                                                        </tr>
                                                                    </table>
                                                                    <table
                                                                        class="button_block block-6"
                                                                        width="100%"
                                                                        border="0"
                                                                        cellpadding="0"
                                                                        cellspacing="0"
                                                                        role="presentation"
                                                                        style="mso-table-lspace: 0pt; mso-table-rspace: 0pt;">
                                                                        <tr>
                                                                            <td class="pad"
                                                                                style="padding-bottom:15px;padding-top:20px;text-align:center;">
                                                                                <div
                                                                                    class="alignment"
                                                                                    align="center"><a
                                                                                        href
                                                                                        target="_blank"
                                                                                        style="text-decoration:none;display:inline-block;color:#ffffff;background-color:#003300;border-radius:0px;width:auto;border-top:1px solid #201F42;font-weight:400;border-right:1px solid #201F42;border-bottom:1px solid #201F42;border-left:1px solid #201F42;padding-top:5px;padding-bottom:5px;font-family:'Noto Serif', Georgia, serif;font-size:16px;text-align:center;mso-border-alt:none;word-break:keep-all;"><span
                                                                                            style="padding-left:30px;padding-right:30px;font-size:16px;display:inline-block;letter-spacing:normal;"><span
                                                                                                style="word-break: break-word; line-height: 32px;">CONFIRMER
                                                                                                LE
                                                                                                MAIL</span></span></a><!--[if mso]></center></v:textbox></v:roundrect><![endif]--></div>
                                                                            </td>
                                                                        </tr>
                                                                    </table>
                                                                </td>
                                                            </tr>
                                                        </tbody>
                                                    </table>
                                                </td>
                                            </tr>
                                        </tbody>
                                    </table>
                                    <table class="row row-4" align="center" width="100%"
                                        border="0" cellpadding="0" cellspacing="0"
                                        role="presentation"
                                        style="mso-table-lspace: 0pt; mso-table-rspace: 0pt;">
                                        <tbody>
                                            <tr>
                                                <td>
                                                    <table class="row-content stack"
                                                        align="center" border="0"
                                                        cellpadding="0" cellspacing="0"
                                                        role="presentation"
                                                        style="mso-table-lspace: 0pt; mso-table-rspace: 0pt; background-image: url('https://d1oco4z2z1fhwp.cloudfront.net/templates/default/7836/Header-bg.png'); background-repeat: no-repeat; background-size: cover; border-radius: 0; color: #000000; background-color: #efeef4; width: 700px; margin: 0 auto;"
                                                        width="700">
                                                        <tbody>
                                                            <tr>
                                                                <td class="column column-1"
                                                                    width="100%"
                                                                    style="mso-table-lspace: 0pt; mso-table-rspace: 0pt; font-weight: 400; text-align: left; padding-bottom: 25px; padding-left: 10px; padding-right: 10px; padding-top: 25px; vertical-align: middle; border-top: 0px; border-right: 0px; border-bottom: 0px; border-left: 0px;">
                                                                    <div
                                                                        class="spacer_block block-1"
                                                                        style="height:60px;line-height:60px;font-size:1px;">&#8202;</div>
                                                                </td>
                                                            </tr>
                                                        </tbody>
                                                    </table>
                                                </td>
                                            </tr>
                                        </tbody>
                                    </table>
                                    <table class="row row-13" align="center" width="100%"
                                        border="0" cellpadding="0" cellspacing="0"
                                        role="presentation"
                                        style="mso-table-lspace: 0pt; mso-table-rspace: 0pt;">
                                        <tbody>
                                            <tr>
                                                <td>
                                                    <table class="row-content stack"
                                                        align="center" border="0"
                                                        cellpadding="0" cellspacing="0"
                                                        role="presentation"
                                                        style="mso-table-lspace: 0pt; mso-table-rspace: 0pt;  background-repeat: no-repeat; background-size: cover; background-color: #003300; border-radius: 0; color: #000000; width: 700px; margin: 0 auto;"
                                                        width="700">
                                                        <tbody>
                                                            <tr>
                                                                <td class="column column-1"
                                                                    width="50%"
                                                                    style="mso-table-lspace: 0pt; mso-table-rspace: 0pt; font-weight: 400; text-align: left; padding-bottom: 40px; padding-left: 25px; padding-right: 25px; padding-top: 40px; vertical-align: middle; border-top: 0px; border-right: 0px; border-bottom: 0px; border-left: 0px;">
                                                                    <table
                                                                        class="heading_block block-1"
                                                                        width="100%"
                                                                        border="0"
                                                                        cellpadding="0"
                                                                        cellspacing="0"
                                                                        role="presentation"
                                                                        style="mso-table-lspace: 0pt; mso-table-rspace: 0pt;">
                                                                        <tr>
                                                                            <td class="pad"
                                                                                style="padding-bottom:5px;padding-left:10px;padding-top:5px;text-align:center;width:100%;">
                                                                                <h1
                                                                                    style="margin: 0; color: #ffffff; direction: ltr; font-family: 'Noto Serif', Georgia, serif; font-size: 40px; font-weight: 700; letter-spacing: normal; line-height: 120%; text-align: left; margin-top: 0; margin-bottom: 0; mso-line-height-alt: 48px;"><span
                                                                                        class="tinyMce-placeholder">Pour
                                                                                        plus
                                                                                        d'informations<br></span></h1>
                                                                            </td>
                                                                        </tr>
                                                                    </table>
                                                                </td>
                                                                <td class="column column-2"
                                                                    width="50%"
                                                                    style="mso-table-lspace: 0pt; mso-table-rspace: 0pt; font-weight: 400; text-align: left; padding-bottom: 40px; padding-left: 25px; padding-right: 25px; padding-top: 40px; vertical-align: middle; border-top: 0px; border-right: 0px; border-bottom: 0px; border-left: 0px;">
                                                                    <table
                                                                        class="paragraph_block block-1"
                                                                        width="100%"
                                                                        border="0"
                                                                        cellpadding="0"
                                                                        cellspacing="0"
                                                                        role="presentation"
                                                                        style="mso-table-lspace: 0pt; mso-table-rspace: 0pt; word-break: break-word;">
                                                                        <tr>
                                                                            <td class="pad"
                                                                                style="padding-right:10px;">
                                                                                <div
                                                                                    style="color:#ffffff;direction:ltr;font-family:Inter, sans-serif;font-size:16px;font-weight:400;letter-spacing:0px;line-height:120%;text-align:right;mso-line-height-alt:19.2px;">
                                                                                    <p
                                                                                        style="margin: 0;"><a
                                                                                            href="mailto:kivugreencorp@gmail.com"
                                                                                            target="_blank"
                                                                                            style="text-decoration: underline; color: #ffffff;"
                                                                                            rel="noopener"><u>Nous
                                                                                                contacter
                                                                                            </u>
                                                                                            -&gt;</a></p>
                                                                                </div>
                                                                            </td>
                                                                        </tr>
                                                                    </table>
                                                                </td>
                                                            </tr>
                                                        </tbody>
                                                    </table>
                                                </td>
                                            </tr>
                                        </tbody>
                                    </table>
                                    <table class="row row-14" align="center" width="100%"
                                        border="0" cellpadding="0" cellspacing="0"
                                        role="presentation"
                                        style="mso-table-lspace: 0pt; mso-table-rspace: 0pt; background-size: auto;">
                                        <tbody>
                                            <tr>
                                                <td>
                                                    <table class="row-content stack"
                                                        align="center" border="0"
                                                        cellpadding="0" cellspacing="0"
                                                        role="presentation"
                                                        style="mso-table-lspace: 0pt; mso-table-rspace: 0pt; border-radius: 0; color: #000000; background-size: auto; background-color: #201f42; width: 700px; margin: 0 auto;"
                                                        width="700">
                                                        <tbody>
                                                            <tr>
                                                                <td class="column column-1"
                                                                    width="33.333333333333336%"
                                                                    style="mso-table-lspace: 0pt; mso-table-rspace: 0pt; font-weight: 400; text-align: left; padding-bottom: 20px; padding-left: 30px; padding-right: 10px; padding-top: 20px; vertical-align: middle; border-top: 0px; border-right: 0px; border-bottom: 0px; border-left: 0px;">
                                                                    <table
                                                                        class="image_block block-1"
                                                                        width="100%"
                                                                        border="0"
                                                                        cellpadding="0"
                                                                        cellspacing="0"
                                                                        role="presentation"
                                                                        style="mso-table-lspace: 0pt; mso-table-rspace: 0pt;">
                                                                        <tr>
                                                                            <td class="pad"
                                                                                style="width:100%;padding-right:0px;padding-left:0px;">
                                                                                <div
                                                                                    class="alignment"
                                                                                    align="center"
                                                                                    style="line-height:10px">
                                                                                    <div
                                                                                        style="max-width: 60.66666666666663px;"><a
                                                                                            href="https://mukulima.com"
                                                                                            target="_blank"
                                                                                            style="outline:none"
                                                                                            tabindex="-1"><img
                                                                                                src="https://backend.mukulima.com/assets/s/fblanc.png"
                                                                                                style="display: block; height: auto; border: 0; width: 100%;"
                                                                                                width="154.66666666666663"
                                                                                                alt="Mukulima"
                                                                                                title="Mukulima"></a></div>
                                                                                </div>
                                                                            </td>
                                                                        </tr>
                                                                    </table>
                                                                </td>
                                                                <td class="column column-2"
                                                                    width="66.66666666666667%"
                                                                    style="mso-table-lspace: 0pt; mso-table-rspace: 0pt; font-weight: 400; text-align: left; padding-bottom: 5px; padding-left: 25px; padding-right: 30px; padding-top: 5px; vertical-align: middle; border-top: 0px; border-right: 0px; border-bottom: 0px; border-left: 0px;">
                                                                    <table
                                                                        class="paragraph_block block-1"
                                                                        width="100%"
                                                                        border="0"
                                                                        cellpadding="0"
                                                                        cellspacing="0"
                                                                        role="presentation"
                                                                        style="mso-table-lspace: 0pt; mso-table-rspace: 0pt; word-break: break-word;">
                                                                        <tr>
                                                                            <td class="pad">
                                                                                <div
                                                                                    style="color:#ffffff;direction:ltr;font-family:Inter, sans-serif;font-size:14px;font-weight:400;letter-spacing:0px;line-height:120%;text-align:right;mso-line-height-alt:16.8px;">
                                                                                    <p
                                                                                        style="margin: 0;">Copyright
                                                                                        ©
                                                                                        2024
                                                                                        Mukulima
                                                                                        App</p>
                                                                                </div>
                                                                            </td>
                                                                        </tr>
                                                                    </table>
                                                                </td>
                                                            </tr>
                                                        </tbody>
                                                    </table>
                                                </td>
                                            </tr>
                                        </tbody>
                                    </table>
                                    <table class="row row-15" align="center" width="100%"
                                        border="0" cellpadding="0" cellspacing="0"
                                        role="presentation"
                                        style="mso-table-lspace: 0pt; mso-table-rspace: 0pt; background-color: #ffffff;">
                                        <tbody>
                                            <tr>
                                                <td>
                                                    <table class="row-content stack"
                                                        align="center" border="0"
                                                        cellpadding="0" cellspacing="0"
                                                        role="presentation"
                                                        style="mso-table-lspace: 0pt; mso-table-rspace: 0pt; background-color: #ffffff; color: #000000; width: 700px; margin: 0 auto;"
                                                        width="700">
                                                        <tbody>
                                                            <tr>
                                                                <td class="column column-1"
                                                                    width="100%"
                                                                    style="mso-table-lspace: 0pt; mso-table-rspace: 0pt; font-weight: 400; text-align: left; padding-bottom: 5px; padding-top: 5px; vertical-align: top; border-top: 0px; border-right: 0px; border-bottom: 0px; border-left: 0px;">
                                                                    <table
                                                                        class="icons_block block-1"
                                                                        width="100%"
                                                                        border="0"
                                                                        cellpadding="0"
                                                                        cellspacing="0"
                                                                        role="presentation"
                                                                        style="mso-table-lspace: 0pt; mso-table-rspace: 0pt;">
                                                                        <tr>
                                                                            <td class="pad"
                                                                                style="vertical-align: middle; color: #1e0e4b; font-family: 'Inter', sans-serif; font-size: 15px; padding-bottom: 5px; padding-top: 5px; text-align: center;">
                                                                                <table
                                                                                    width="100%"
                                                                                    cellpadding="0"
                                                                                    cellspacing="0"
                                                                                    role="presentation"
                                                                                    style="mso-table-lspace: 0pt; mso-table-rspace: 0pt;">
                                                                                    <tr>
                                                                                        <td
                                                                                            class="alignment"
                                                                                            style="vertical-align: middle; text-align: center;"><!--[if vml]><table align="center" cellpadding="0" cellspacing="0" role="presentation" style="display:inline-block;padding-left:0px;padding-right:0px;mso-table-lspace: 0pt;mso-table-rspace: 0pt;"><![endif]-->
                                                                                            <!--[if !vml]><!-->
                                                                                            <table
                                                                                                class="icons-inner"
                                                                                                style="mso-table-lspace: 0pt; mso-table-rspace: 0pt; display: inline-block; margin-right: -4px; padding-left: 0px; padding-right: 0px;"
                                                                                                cellpadding="0"
                                                                                                cellspacing="0"
                                                                                                role="presentation"><!--<![endif]-->
                                                                                                <tr>
                                                                                                    <td
                                                                                                        style="vertical-align: middle; text-align: center; padding-top: 5px; padding-bottom: 5px; padding-left: 5px; padding-right: 6px;"><a
                                                                                                            href="https://mukulima.com/"
                                                                                                            target="_blank"
                                                                                                            style="text-decoration: none;"><img
                                                                                                                class="icon"
                                                                                                                alt="Mukulima Logo"
                                                                                                                src="https://backend.mukulima.com/assets/s/fgreen.png"
                                                                                                                height="32"
                                                                                                                width="34"
                                                                                                                align="center"
                                                                                                                style="display: block; height: auto; margin: 0 auto; border: 0;"></a></td>
                                                                                                    <td
                                                                                                        style="font-family: 'Inter', sans-serif; font-size: 15px; font-weight: undefined; color: #1e0e4b; vertical-align: middle; letter-spacing: undefined; text-align: center;"><a
                                                                                                            href="https://mukulima.com/"
                                                                                                            target="_blank"
                                                                                                            style="color: #1e0e4b; text-decoration: none;">Mukulima
                                                                                                            App</a></td>
                                                                                                </tr>
                                                                                            </table>
                                                                                        </td>
                                                                                    </tr>
                                                                                </table>
                                                                            </td>
                                                                        </tr>
                                                                    </table>
                                                                </td>
                                                            </tr>
                                                        </tbody>
                                                    </table>
                                                </td>
                                            </tr>
                                        </tbody>
                                    </table>
                                </td>
                            </tr>
                        </tbody>
                    </table><!-- End -->
                </body>
            
            </html>`
        };

        transporter.sendMail(mailOptions, (error: any, info: any) => {
            if (error) {
                return cb(undefined, { code: 500, message: "error", data: error })
            } else {
                return cb(undefined, { code: 200, message: "Email sent", data: info })
            }
        });
    },
    addRoleToUser: async ({ inputs: { iduser, idroles }, transaction, cb }: { inputs: { iduser: number, idroles: number[] }, transaction: any, cb: Function }) => {
        if (!iduser || !idroles || !Array.isArray(idroles)) return cb(undefined, { code: 401, message: "This request must have at least !", data: { idroles, iduser } });
        try {
            if (Array.isArray(idroles)) {
                const roles = [...idroles].map(role => (                {
                    id: parseInt(randomLongNumber({ length: 6 })),
                    TblEcomRoleId: role,
                    TblEcomUserId: iduser
                }))
                try {
                    await Hasroles.bulkCreate(roles, {transaction})
                    return cb(undefined, { code: 200, message: "Done", data: roles })
                } catch (error: any) {
                    return cb(undefined, { code: 500, message: "Error", data: error.toString() })
                }
            }else{
                return cb(undefined, { code: 500, message: "Error", data: idroles })
            }
        } catch (error: any) {
            return cb(undefined, { code: 500, message: "Error", data: error.toString() })
        }
    },
    removeRoleToUser: async ({ inputs: { iduser, idroles }, transaction, cb }: { inputs: { iduser?: number, idroles: number[] }, transaction: any, cb: Function }) => {
        if (!iduser || !idroles) return cb(undefined, { code: 401, message: "This request must have at least !", data: { idroles, iduser } });
        try {
            if (Array.isArray(idroles)) {
                const done: any[] = []
                for (let role of idroles) {
                    const r = await Hasroles.destroy({
                        where: {
                            TblEcomRoleId: role,
                            TblEcomUserId: iduser
                        }
                    })
                        .then(_ => {
                            done.push({
                                TblEcomRoleId: role,
                                TblEcomUserId: iduser
                            })
                        })
                        .catch(err => {
                            log(err, "On deleting role to user ==> ")
                            done.push({
                                TblEcomRoleId: role,
                                TblEcomUserId: iduser
                            })
                        })

                }
                return cb(undefined, { code: 200, message: "Done", data: done })
            }
        } catch (error: any) {
            return cb(undefined, { code: 500, message: "Error", data: error.toString() })
        }
    },
    onGenerateCardMember: async ({ id_user, id_cooperative }: { id_user: number, id_cooperative: number }): Promise<{ code: number, message: string, data: { card: string, expiresInString: string, expiresInUnix: number } }> => {
        return new Promise((resolve, reject) => {
            const expiresIn = addDaysThenReturnUnix({ days: 365 });
            const expiresInDate = unixToDate({ unix: expiresIn });
            let card = expiresIn.toString().concat(".").concat(id_user.toString()).concat(".").concat(id_cooperative.toString())
            let tr = card
            for (let index = 0; index < tries; index++) {
                tr = base64.encode(tr)
            }
            if (card) resolve({ code: 200, message: "Card created as expiresIn.id_user.id_cooperative", data: { card: tr, expiresInString: expiresInDate, expiresInUnix: expiresIn } })
            else reject({ code: 500, message: " --- can not encode card ", data: {} })
        })
    },
    addMembersToCoopec: async ({ inputs: { idmembers, idcooperative, expiresIn, expiresInUnix, card }, transaction, cb }: { inputs: { idmembers?: number[], idcooperative: number, card: string, expiresIn: string, expiresInUnix: string }, transaction: any, cb: Function }) => {
        if (!idmembers || !idcooperative) return cb(undefined, { code: 401, message: "This request must have at least !", data: { idmembers, idcooperative } });
        try {
            if (Array.isArray(idmembers)) {
                const done = []
                for (let member of idmembers) {
                    const r = await Hasmembers.create({
                        id: parseInt(randomLongNumber({ length: 6 })),
                        TblEcomCooperativeId: idcooperative,
                        TblEcomUserId: member,
                        carte: card,
                        date_expiration: expiresIn,
                        date_expiration_unix: expiresInUnix
                    }, { transaction })
                    done.push(r)
                }
                return cb(undefined, { code: 200, message: "Done", data: done })
            }
        } catch (error) {
            return cb(undefined, { code: 500, message: "Error", data: error })
        }
    },
    addMemberToCoopec: async ({ inputs, transaction, cb }: { inputs: { idmember?: number, idcooperative: number, card: string, expiresIn: string, expiresInUnix: string, est_principale?: boolean, date_adhesion?: Date, statut?: string }, transaction: any, cb: Function }) => {
        const { idmember, idcooperative, card, expiresIn, expiresInUnix, est_principale, date_adhesion, statut } = inputs;
        if (!idmember || !idcooperative) return cb(undefined, { code: 401, message: "This request must have at least !", data: { idmember, idcooperative } });
        try {
            if (idmember) {
                const member = await Hasmembers.create({
                    id: parseInt(randomLongNumber({ length: 6 })),
                    TblEcomCooperativeId: idcooperative,
                    TblEcomUserId: idmember,
                    carte: card,
                    date_expiration: expiresIn,
                    date_expiration_unix: expiresInUnix,
                    // Multi-appartenance (voir helper.multiappartenance.ts) : par
                    // défaut est_principale=true pour préserver le comportement
                    // historique des appelants qui n'ont encore qu'une seule
                    // adhésion (register() et addmemebers() cas normal).
                    est_principale: est_principale ?? true,
                    date_adhesion: date_adhesion || new Date(),
                    statut: statut || 'actif',
                }, {transaction})
                if (member instanceof Hasmembers) {
                    return cb(undefined, { code: 200, message: "Done", data: member })
                } else return cb(undefined, { code: 500, message: "Error", data: null })
            }
        } catch (error) {
            return cb(undefined, { code: 500, message: "Error", data: error })
        }
    },
    rawRolesAsTableOfIds: async () => {
        const { count, rows } = await Roles.findAndCountAll({ where: {}, raw: true, attributes: ['id'] });
        if (count <= 0) return [];
        else {
            return rows.map(r => r && r['id'])
        }
    },
    rawCategoriesCoopecAsTableOfIds: async () => {
        const { count, rows } = await Categoriescooperatives.findAndCountAll({ where: {}, raw: true, attributes: ['id'] });
        if (count <= 0) return [];
        else {
            return rows.map(r => r && r['id'])
        }
    },
    estInclus({ arr1, arr2 }: { arr1: number[], arr2: number[] }) {
        const nonInclus = arr1.filter(element => !arr2.includes(element));
        if (nonInclus.length === 0) {
            return { code: 200, message: true, roles: arr1 };
        } else {
            return { code: 400, message: false, roles: nonInclus };
        }
    },
    rawProvincesAsTableOfIds: async () => {
        const { count, rows } = await Provinces.findAndCountAll({ where: {}, raw: true, attributes: ['id'] });
        if (count <= 0) return [];
        else {
            return rows.map(r => r && r['id'])
        }
    },
    rawTerritoiresAsTableOfIds: async ({ idprovince }: { idprovince: number }) => {
        const { count, rows } = await Territoires.findAndCountAll({ where: { idprovince }, raw: true, attributes: ['id'] });
        if (count <= 0) return [];
        else {
            return rows.map(r => r && r['id'])
        }
    },
    rawUsersAsTableOfIds: async () => {
        const { count, rows } = await Users.findAndCountAll({ where: {}, raw: true, attributes: ['id'] });
        if (count <= 0) return [];
        else {
            return rows.map(r => r && r['id'])
        }
    },
    rawVillagesAsTableOfIds: async ({ idterritoire }: { idterritoire: number }) => {
        const { count, rows } = await Villages.findAndCountAll({ where: {}, raw: true, attributes: ['id'] });
        if (count <= 0) return [];
        else {
            return rows.map(r => r && r['id'])
        }
    },
    uploadfile: async ({ inputs: { file, type, saveas } }: { inputs: { file: any, type: string, saveas: string } }): Promise<{ code: number, message: string, data: any }> => {
        return new Promise((resolve, reject) => {
            if (!file || !type) return reject({ code: 401, message: "This request must have at least file, and type of file !", data: { file, type } });
            try {
                tempfolder = saveas || tempfolder;
                const __file = file['files'][type];
                const filename = generateFilename({ prefix: type, tempname: __file['name'] });
                const uploadPath = 'src/__assets/' + tempfolder + '/' + filename;

                __file.mv(uploadPath, function (err: any) {
                    if (err) return reject({ code: 500, message: "An error was occured when trying to upload file", data: err })
                    else {
                        const slink: string = String(uploadPath).substring(String(uploadPath).indexOf("/") + 1)
                        return resolve({ code: 200, message: "File uploaded done", data: { filename, fullpath: slink } })
                    }
                });

            } catch (error) {
                return reject({ code: 500, message: "An error was occured !", data: error })
            }
        })
    }
}