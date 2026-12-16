/**
 * Valorisation des livraisons de démonstration des membres
 * (__tbl_ecom_historiquesstocks) : montant_cdf, commissions et net producteur,
 * calculés EXACTEMENT comme le POS le fait à la livraison
 * (controller.stocks.ts + calculerDeductionsApprovisionnement) :
 *   montant_cdf = qte × prix_unitaire (× taux de change si USD),
 *   commission HewAgri = brut × Configs.commission_price,
 *   commission coopérative = brut × Cooperatives.taux_commission_vente / 100.
 *
 * Prix : celui de la livraison s'il existe, sinon le prix d'approvisionnement
 * de la coopérative pour ce produit (Hasproducts.cout_approvisionnement, puis
 * prix_unitaire).
 *
 * Ne touche QUE les livraisons créées par le seed (lot de stock décrit
 * « Approvisionnement … - Membre … ») et pas encore valorisées : une vraie
 * livraison POS porte toujours son propre prix, qu'on ne rétrofabrique jamais.
 * Idempotent : une livraison valorisée n'est plus modifiée.
 */
import { Op } from 'sequelize';
import { Historiquesmembersstocks } from '../__models/model.histories';
import { Stocks } from '../__models/model.stocks';
import { Hasproducts } from '../__models/model.hasproducts';
import { Cooperatives } from '../__models/model.cooperatives';
import { Configs } from '../__models/model.configs';
import { calculerDeductionsApprovisionnement } from '../__helpers/helper.deductionsapprovisionnement';

const TAUX_PAR_DEFAUT = 2800;

export async function seedValorisationLivraisons(log: (message: string) => void = console.log): Promise<void> {
    const lotsSeed = await Stocks.findAll({
        where: { description: { [Op.like]: 'Approvisionnement % - Membre %' } } as any,
        attributes: ['id'],
    });
    if (!lotsSeed.length) { log('ℹ️ Valorisation des livraisons : aucun lot de démonstration.'); return; }

    const livraisons = await Historiquesmembersstocks.findAll({
        where: { TblEcomStockId: lotsSeed.map((s: any) => s.id), montant_cdf: { [Op.is]: null } } as any,
    });
    if (!livraisons.length) { log('ℹ️ Valorisation des livraisons : toutes les livraisons de démonstration sont déjà valorisées.'); return; }

    const config = (await Configs.findOne({ order: [['id', 'DESC']] }))?.toJSON() as any || {};
    const taux_change = Number(config.taux_change) || TAUX_PAR_DEFAUT;
    const commission_price = Number(config.commission_price) || 0;

    const idsCoop = [...new Set(livraisons.map((l: any) => l.TblEcomCooperativeId))];
    const coops = await Cooperatives.findAll({ where: { id: idsCoop } as any, attributes: ['id', 'taux_commission_vente'] });
    const tauxCoop = new Map(coops.map((c: any) => [c.id, Number(c.taux_commission_vente) || 0]));
    const fiches = await Hasproducts.findAll({
        where: { TblEcomCooperativeId: idsCoop } as any,
        attributes: ['TblEcomCooperativeId', 'TblEcomProduitId', 'prix_unitaire', 'cout_approvisionnement', 'currency'],
    });
    const fiche = new Map(fiches.map((f: any) => [`${f.TblEcomCooperativeId}-${f.TblEcomProduitId}`, f]));

    let valorisees = 0, sansPrix = 0;
    for (const l of livraisons as any[]) {
        const f = fiche.get(`${l.TblEcomCooperativeId}-${l.TblEcomProduitId}`);
        const prix_unitaire = Number(l.prix_unitaire) || Number(f?.cout_approvisionnement) || Number(f?.prix_unitaire) || 0;
        const qte = Number(l.qte) || 0;
        if (!prix_unitaire || !qte) { sansPrix++; continue; }
        const currency = l.currency || f?.currency || 'CDF';

        const montant_brut = qte * prix_unitaire;
        const deductions = calculerDeductionsApprovisionnement({
            montant_brut,
            commission_price,
            taux_commission_vente: tauxCoop.get(l.TblEcomCooperativeId),
        });
        await l.update({
            prix_unitaire,
            currency,
            montant_cdf: currency === 'USD' ? montant_brut * taux_change : montant_brut,
            montant_commission_kivugreen: deductions.montant_commission_kivugreen,
            montant_commission_cooperative: deductions.montant_commission_cooperative,
            montant_net_producteur: deductions.montant_net,
        });
        valorisees++;
    }
    log(`✅ Valorisation des livraisons : ${valorisees} livraison(s) valorisée(s)${sansPrix ? `, ${sansPrix} sans prix connu` : ''}.`);
}
