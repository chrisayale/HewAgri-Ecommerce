/**
 * Livraisons récentes des membres (saisons 2025 et 2026) : lot de stock
 * (__tbl_ecom_stocks, campagne/année renseignées) + ligne de livraison du
 * membre (__tbl_ecom_historiquesstocks), valorisée EXACTEMENT comme le POS le
 * fait (controller.stocks.ts + calculerDeductionsApprovisionnement).
 *
 * Les données de démonstration d'origine s'arrêtent en 2024 et ne couvrent
 * qu'une partie des membres : sans livraison récente, le cash flow vu par la
 * banque est daté et la plupart des membres n'ont aucun historique.
 *
 * - Membres : toutes les adhésions aux coopératives actives, hors plateforme
 *   (KVG-PLAT) ; chaque membre cultive 1 ou 2 produits de sa coopérative.
 * - Saisons : B 2025 → A 2026 (saison en cours : seules les livraisons déjà
 *   faites à ce jour). Récoltes datées dans la fenêtre de récolte de chaque
 *   saison (B : mai-juin, C : août, A : déc.-janv.) ; la saison C n'est
 *   cultivée que par une partie des membres.
 * - Quantités : 300 à 1 500 kg par livraison selon le membre (exploitation
 *   familiale de 0,5 à 3 ha), 2 à 3 livraisons par saison principale.
 * - Prix : prix d'approvisionnement de la coopérative pour le produit, +8 %
 *   par an, ±6 % selon la livraison.
 * - Produits : ceux de la coopérative ; à défaut de fiche produit, ceux du
 *   réseau au prix d'approvisionnement moyen des autres coopératives.
 * - Lots considérés comme écoulés (qte_restante = 0) : le stock en ligne des
 *   coopératives (Hasproducts) n'est pas modifié. Livraisons payées par
 *   HewAgri, sauf celles des 10 derniers jours (en contrôle ou validées).
 *
 * Idempotent : un lot est reconnu par sa référence de transaction
 * déterministe (membre, produit, date). Déterministe.
 */
import { Op } from 'sequelize';
import { Historiquesmembersstocks } from '../__models/model.histories';
import { Stocks } from '../__models/model.stocks';
import { Hasmembers } from '../__models/model.hasmembers';
import { Hasproducts } from '../__models/model.hasproducts';
import { Cooperatives } from '../__models/model.cooperatives';
import { Produits } from '../__models/model.produits';
import { Unites } from '../__models/model.unitemesures';
import { Configs } from '../__models/model.configs';
import { calculerDeductionsApprovisionnement } from '../__helpers/helper.deductionsapprovisionnement';

const TAUX_PAR_DEFAUT = 2800;
const ANNEE_PRIX_REFERENCE = 2024;
const INFLATION_ANNUELLE = 0.08;
const JOUR = 24 * 60 * 60 * 1000;

// Saisons couvertes et fenêtre de récolte [début, fin] de chacune.
const SAISONS: Array<{ campagne: 'A' | 'B' | 'C', annee: number, recolte: [Date, Date], livraisons: [number, number] }> = [
    { campagne: 'B', annee: 2025, recolte: [new Date(2025, 4, 2), new Date(2025, 5, 28)], livraisons: [2, 3] },
    { campagne: 'C', annee: 2025, recolte: [new Date(2025, 7, 1), new Date(2025, 7, 29)], livraisons: [1, 2] },
    { campagne: 'A', annee: 2025, recolte: [new Date(2025, 11, 1), new Date(2026, 0, 28)], livraisons: [2, 3] },
    { campagne: 'B', annee: 2026, recolte: [new Date(2026, 4, 2), new Date(2026, 5, 28)], livraisons: [2, 3] },
    { campagne: 'C', annee: 2026, recolte: [new Date(2026, 7, 1), new Date(2026, 7, 29)], livraisons: [1, 2] },
    { campagne: 'A', annee: 2026, recolte: [new Date(2026, 11, 1), new Date(2027, 0, 28)], livraisons: [2, 3] },
];

// Pseudo-aléa déterministe dans [0, 1).
function alea(...cles: Array<string | number>): number {
    let h = 2166136261;
    for (const c of cles.join('|')) { h ^= c.charCodeAt(0); h = Math.imul(h, 16777619); }
    h ^= h >>> 13; h = Math.imul(h, 0x5bd1e995); h ^= h >>> 15;
    return (h >>> 0) / 4294967296;
}

const jourISO = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const reference = (sigle: string, id_user: number, id_produit: number, d: Date) =>
    `TRX-${sigle}-L${id_user}-P${id_produit}-${jourISO(d).replace(/-/g, '')}`;

export async function seedLivraisonsRecentes(log: (message: string) => void = console.log, maintenant: Date = new Date()): Promise<void> {
    const cooperatives = await Cooperatives.findAll({
        where: { statut: 'active', sigle: { [Op.ne]: 'KVG-PLAT' } } as any,
        attributes: ['id', 'sigle', 'taux_commission_vente'],
    });
    if (!cooperatives.length) { log('ℹ️ Livraisons récentes : aucune coopérative active.'); return; }
    const coopParId = new Map(cooperatives.map((c: any) => [c.id, c]));

    const [adhesions, fichesRows, config] = await Promise.all([
        Hasmembers.findAll({ where: { TblEcomCooperativeId: [...coopParId.keys()] } as any, attributes: ['TblEcomUserId', 'TblEcomCooperativeId'] }),
        Hasproducts.findAll({
            where: { TblEcomCooperativeId: [...coopParId.keys()] } as any,
            attributes: ['TblEcomCooperativeId', 'TblEcomProduitId', 'TblEcomUnitesmesureId', 'TblEcomCategoryId', 'prix_unitaire', 'cout_approvisionnement', 'currency'],
            order: [['TblEcomProduitId', 'ASC']],
        }),
        Configs.findOne({ order: [['id', 'DESC']] }),
    ]);
    const { taux_change, commission_price } = (config?.toJSON() as any) || {};
    const taux = Number(taux_change) || TAUX_PAR_DEFAUT;

    const fichesParCoop = new Map<number, any[]>();
    for (const f of fichesRows.map((r: any) => r.toJSON())) {
        if (!(Number(f.cout_approvisionnement) || Number(f.prix_unitaire))) continue;
        fichesParCoop.set(f.TblEcomCooperativeId, [...(fichesParCoop.get(f.TblEcomCooperativeId) || []), f]);
    }
    // Coopérative sans fiche produit (ex. UPR) : produits du réseau au prix
    // d'approvisionnement moyen des autres coopératives.
    const reseau = new Map<number, any>();
    for (const liste of fichesParCoop.values()) for (const f of liste) {
        const r = reseau.get(f.TblEcomProduitId) || { ...f, somme: 0, n: 0 };
        r.somme += Number(f.cout_approvisionnement) || Number(f.prix_unitaire); r.n++;
        reseau.set(f.TblEcomProduitId, r);
    }
    const fichesReseau = [...reseau.values()].map(r => ({ ...r, TblEcomCooperativeId: null, cout_approvisionnement: Math.round(r.somme / r.n) }));
    const idsProduits = [...new Set(fichesRows.map((f: any) => f.TblEcomProduitId))];
    const produits = new Map((await Produits.findAll({ where: { id: idsProduits } as any, attributes: ['id', 'produit', 'id_unity', 'id_category'] })).map((p: any) => [p.id, p]));
    const unites = new Map((await Unites.findAll({ attributes: ['id', 'equival_kgs'] })).map((u: any) => [u.id, Number(u.equival_kgs) || 1]));

    let lotsCrees = 0, livraisonsCreees = 0, existantes = 0;
    const membresServis = new Set<number>();
    for (const a of adhesions as any[]) {
        const id_user = a.TblEcomUserId, id_coop = a.TblEcomCooperativeId;
        const coop: any = coopParId.get(id_coop);
        const fiches = fichesParCoop.get(id_coop) || fichesReseau;
        if (!id_user || !coop || !fiches.length) continue;

        // 1 produit, 2 pour un tiers des membres ; taille d'exploitation propre au membre.
        const nbProduits = Math.min(fiches.length, alea('nbp', id_user, id_coop) < 0.33 ? 2 : 1);
        const premier = Math.floor(alea('prod', id_user, id_coop) * fiches.length);
        const cultures = Array.from({ length: nbProduits }, (_, i) => fiches[(premier + i * 2) % fiches.length]);
        const kgParLivraison = 300 + alea('taille', id_user, id_coop) * 1200;
        const cultiveSaisonC = alea('saisonC', id_user, id_coop) < 0.45;

        for (const s of SAISONS) {
            if (s.campagne === 'C' && !cultiveSaisonC) continue;
            for (const f of cultures) {
                const produit: any = produits.get(f.TblEcomProduitId);
                const equival = unites.get(f.TblEcomUnitesmesureId || produit?.id_unity) || 1;
                const prixBase = Number(f.cout_approvisionnement) || Number(f.prix_unitaire);
                const [mini, maxi] = s.livraisons;
                const nb = mini + Math.floor(alea('nb', id_user, f.TblEcomProduitId, s.campagne, s.annee) * (maxi - mini + 1));
                const duree = s.recolte[1].getTime() - s.recolte[0].getTime();

                for (let k = 0; k < nb; k++) {
                    const date = new Date(s.recolte[0].getTime() + duree * ((k + alea('jour', id_user, f.TblEcomProduitId, s.annee, s.campagne, k)) / nb));
                    date.setHours(8 + Math.floor(alea('h', id_user, k, s.annee) * 9), 0, 0, 0);
                    if (date > maintenant) continue; // récolte pas encore livrée

                    const qte = Math.max(1, Math.round(kgParLivraison * (0.8 + alea('qte', id_user, f.TblEcomProduitId, s.annee, s.campagne, k) * 0.4) / equival));
                    const prix_unitaire = Math.round(prixBase * Math.pow(1 + INFLATION_ANNUELLE, s.annee - ANNEE_PRIX_REFERENCE) * (0.94 + alea('prix', id_user, f.TblEcomProduitId, s.annee, s.campagne, k) * 0.12));
                    const currency = f.currency || 'CDF';
                    const montant_brut = qte * prix_unitaire;
                    const deductions = calculerDeductionsApprovisionnement({ montant_brut, commission_price, taux_commission_vente: coop.taux_commission_vente });

                    const age = (maintenant.getTime() - date.getTime()) / JOUR;
                    const statut = age > 10 ? 'payee' : age > 3 ? 'validee' : 'en_attente';
                    const plus = (j: number) => jourISO(new Date(date.getTime() + j * JOUR));

                    const [lot, lotCree] = await Stocks.findOrCreate({
                        where: { transaction: reference(coop.sigle, id_user, f.TblEcomProduitId, date) },
                        defaults: {
                            transaction: reference(coop.sigle, id_user, f.TblEcomProduitId, date),
                            id_cooperative: id_coop,
                            description: `Approvisionnement ${produit?.produit || 'produit'} - ${coop.sigle} - Membre ${id_user}`,
                            date_production: jourISO(date),
                            date_expiration: plus(180),
                            campagne: s.campagne,
                            annee: s.annee,
                            createdby: id_user,
                            createdAt: date,
                        } as any,
                    });
                    if (lotCree) lotsCrees++;

                    const [, cree] = await Historiquesmembersstocks.findOrCreate({
                        where: { TblEcomStockId: (lot as any).id, TblEcomUserId: id_user, TblEcomProduitId: f.TblEcomProduitId } as any,
                        defaults: {
                            TblEcomStockId: (lot as any).id,
                            TblEcomUserId: id_user,
                            TblEcomCooperativeId: id_coop,
                            TblEcomProduitId: f.TblEcomProduitId,
                            TblEcomCategoryId: f.TblEcomCategoryId || produit?.id_category || 0,
                            TblEcomUnitesmesureId: f.TblEcomUnitesmesureId || produit?.id_unity || 0,
                            qte,
                            qte_restante: 0, // lot écoulé : le stock en ligne de la coopérative n'est pas modifié
                            date_production: jourISO(date),
                            prix_unitaire,
                            currency,
                            montant_cdf: currency === 'USD' ? montant_brut * taux : montant_brut,
                            montant_commission_kivugreen: deductions.montant_commission_kivugreen,
                            montant_commission_cooperative: deductions.montant_commission_cooperative,
                            montant_net_producteur: deductions.montant_net,
                            statut_validation_kivugreen: statut,
                            date_validation_qualite: statut === 'en_attente' ? null : plus(2),
                            date_paiement_kivugreen: statut === 'payee' ? plus(6) : null,
                            createdAt: date,
                        } as any,
                    });
                    if (cree) { livraisonsCreees++; membresServis.add(id_user); } else existantes++;
                }
            }
        }
    }
    log(`✅ Livraisons récentes : ${livraisonsCreees} livraison(s) et ${lotsCrees} lot(s) créés, ${existantes} déjà présente(s) (${membresServis.size} membres, saisons ${SAISONS.map(s => s.campagne + s.annee).join(', ')}).`);
}
