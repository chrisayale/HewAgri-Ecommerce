/**
 * Dépenses de production des agriculteurs membres (__tbl_ecom_depensesproduction),
 * telles que les saisit controller.depensesproduction.ts depuis l'espace
 * agriculteur ou le POS : une ligne par poste (helper.cashflowsaison.ts
 * POSTES_DEPENSE), par saison (campagne A/B/C + année) et par coopérative.
 *
 * Elles alimentent le cash flow par saison du membre, donc son dossier de
 * crédit dans l'espace banque (service.analysebanque.ts). Pour que ce cash flow
 * soit cohérent, les dépenses suivent les LIVRAISONS du membre :
 * - mêmes saisons que ses livraisons à la coopérative (saisonDeLivraison) ;
 * - montant total = 45 à 72 % de la valeur brute livrée dans la saison
 *   (une exploitation vivrière rentable mais à marge serrée), réparti par poste ;
 * - dates étalées dans la saison (semis au début, récolte à la fin), jamais
 *   dans le futur.
 * Un membre sans livraison valorisée n'a pas de dépense : sans revenu connu,
 * on n'invente pas de charges.
 *
 * À lancer APRÈS seedValorisationLivraisons. Idempotent : une dépense est
 * reconnue par (membre, coopérative, campagne, année, poste). Déterministe.
 */
import { Op } from 'sequelize';
import { DepensesProduction } from '../__models/model.depensesproduction';
import { Historiquesmembersstocks } from '../__models/model.histories';
import { Stocks } from '../__models/model.stocks';
import { Cooperatives } from '../__models/model.cooperatives';
import { PosteDepense, saisonDeLivraison } from '../__helpers/helper.cashflowsaison';

const TAUX_USD_CDF = 2800;
// Part de la valeur livrée consacrée aux charges de production dans la saison.
const RATIO_MIN = 0.45, RATIO_MAX = 0.72;

interface ModelePoste {
    poste: PosteDepense;
    poids: number;         // poids relatif dans les charges
    presence: number;      // probabilité que le membre engage ce poste dans la saison (0-1)
    moment: number;        // position dans la saison (0 = début, 1 = fin)
    libelles: string[];
}

const POSTES: ModelePoste[] = [
    { poste: 'semences_plants', poids: 22, presence: 1, moment: 0.05, libelles: ['Achat de semences certifiées', 'Achat de plants et boutures', 'Semences de la coopérative'] },
    { poste: 'preparation_sol', poids: 12, presence: 0.9, moment: 0, libelles: ['Labour et défrichage', 'Préparation des billons', 'Location de bœufs de labour'] },
    { poste: 'engrais_amendements', poids: 18, presence: 0.85, moment: 0.25, libelles: ['Engrais NPK 17-17-17', 'Urée et fumure organique', 'Chaux et compost'] },
    { poste: 'protection_phytosanitaire', poids: 8, presence: 0.7, moment: 0.45, libelles: ['Fongicide contre le mildiou', 'Insecticide et pulvérisation', 'Traitement des semences'] },
    { poste: 'main_oeuvre', poids: 25, presence: 1, moment: 0.5, libelles: ['Sarclage et buttage', 'Journaliers pour le semis', 'Main-d\'œuvre de désherbage'] },
    { poste: 'irrigation_eau', poids: 4, presence: 0.15, moment: 0.55, libelles: ['Arrosage en saison sèche', 'Location de motopompe'] },
    { poste: 'recolte_transport_conditionnement', poids: 9, presence: 0.95, moment: 0.95, libelles: ['Récolte, sacs et transport vers le dépôt', 'Sacs bande rouge et transport', 'Transport de la récolte'] },
    { poste: 'autres_charges', poids: 2, presence: 0.5, moment: 0.7, libelles: ['Petit outillage (houes, machettes)', 'Cotisation au groupement', 'Location de terrain'] },
];

// Bornes des saisons : A = sept. → janv. (année suivante), B = févr. → juin, C = juil. → août.
function bornesSaison(campagne: string, annee: number): [Date, Date] {
    if (campagne === 'A') return [new Date(annee, 8, 1), new Date(annee + 1, 0, 31)];
    if (campagne === 'B') return [new Date(annee, 1, 1), new Date(annee, 5, 30)];
    return [new Date(annee, 6, 1), new Date(annee, 7, 31)];
}

// Pseudo-aléa déterministe dans [0, 1).
function alea(...cles: Array<string | number>): number {
    let h = 2166136261;
    for (const c of cles.join('|')) { h ^= c.charCodeAt(0); h = Math.imul(h, 16777619); }
    h ^= h >>> 13; h = Math.imul(h, 0x5bd1e995); h ^= h >>> 15;
    return (h >>> 0) / 4294967296;
}

const arrondi = (montant: number, pas: number) => Math.max(pas, Math.round(montant / pas) * pas);

export async function seedDepensesMembres(log: (message: string) => void = console.log, maintenant: Date = new Date()): Promise<void> {
    const cooperatives = await Cooperatives.findAll({
        where: { statut: 'active', sigle: { [Op.ne]: 'KVG-PLAT' } } as any,
        attributes: ['id'],
    });
    if (!cooperatives.length) { log('ℹ️ Dépenses membres : aucune coopérative active.'); return; }

    const livraisons = await Historiquesmembersstocks.findAll({
        where: { TblEcomCooperativeId: cooperatives.map((c: any) => c.id), TblEcomUserId: { [Op.ne]: null }, montant_cdf: { [Op.gt]: 0 } } as any,
        attributes: ['TblEcomUserId', 'TblEcomCooperativeId', 'TblEcomStockId', 'date_production', 'createdAt', 'montant_cdf'],
    });
    // Saison du lot de stock, si elle est renseignée (pas d'association
    // Sequelize globale : les contrôleurs les déclarent à la demande).
    const idsLots = [...new Set(livraisons.map((l: any) => l.TblEcomStockId).filter(Boolean))];
    const lots = new Map((idsLots.length ? await Stocks.findAll({ where: { id: idsLots } as any, attributes: ['id', 'campagne', 'annee'] }) : [])
        .map((st: any) => [st.id, st]));

    // Valeur brute livrée par (membre, coopérative, saison).
    const saisons = new Map<string, { id_user: number, id_coop: number, campagne: string, annee: number, brut: number }>();
    for (const row of livraisons) {
        const l = row.toJSON() as any;
        const s = saisonDeLivraison({
            date_production: l.date_production, createdAt: l.createdAt,
            stock_campagne: lots.get(l.TblEcomStockId)?.campagne, stock_annee: lots.get(l.TblEcomStockId)?.annee,
        });
        if (!s) continue;
        const cle = `${l.TblEcomUserId}|${l.TblEcomCooperativeId}|${s.campagne}|${s.annee}`;
        const g = saisons.get(cle) || { id_user: l.TblEcomUserId, id_coop: l.TblEcomCooperativeId, campagne: s.campagne, annee: s.annee, brut: 0 };
        g.brut += Number(l.montant_cdf) || 0;
        saisons.set(cle, g);
    }
    if (!saisons.size) { log('ℹ️ Dépenses membres : aucune livraison valorisée, rien à générer.'); return; }

    let crees = 0, existantes = 0;
    const membres = new Set<number>();
    for (const { id_user, id_coop, campagne, annee, brut } of saisons.values()) {
        membres.add(id_user);
        // Une partie des membres achète l'engrais importé en dollars.
        const engraisEnUSD = alea('usd', id_user, id_coop) < 0.15;
        const ratio = RATIO_MIN + alea('ratio', id_user, id_coop, campagne, annee) * (RATIO_MAX - RATIO_MIN);
        const engages = POSTES.filter(p => alea('presence', p.poste, id_user, id_coop, campagne, annee) < p.presence);
        const poidsTotal = engages.reduce((t, p) => t + p.poids, 0);
        const [debut, fin] = bornesSaison(campagne, annee);

        for (const p of engages) {
            const date = new Date(debut.getTime() + (fin.getTime() - debut.getTime()) * p.moment);
            date.setHours(9 + Math.floor(alea('h', p.poste, id_user, annee) * 8), 0, 0, 0);
            if (date > maintenant) continue; // dépense pas encore engagée

            const montantCdf = brut * ratio * (p.poids / poidsTotal);
            const enUSD = engraisEnUSD && p.poste === 'engrais_amendements' && montantCdf >= 5 * TAUX_USD_CDF;
            const description = p.libelles[Math.floor(alea('lib', p.poste, id_user, campagne, annee) * p.libelles.length)];

            const [, cree] = await DepensesProduction.findOrCreate({
                where: { TblEcomUserId: id_user, TblEcomCooperativeId: id_coop, campagne, annee, poste: p.poste } as any,
                defaults: {
                    TblEcomUserId: id_user, TblEcomCooperativeId: id_coop, campagne, annee, poste: p.poste,
                    montant: enUSD ? arrondi(montantCdf / TAUX_USD_CDF, 1) : arrondi(montantCdf, 100),
                    currency: enUSD ? 'USD' : 'CDF',
                    description,
                    createdby: id_user,
                    createdAt: date,
                } as any,
            });
            if (cree) crees++; else existantes++;
        }
    }
    log(`✅ Dépenses des membres : ${crees} créée(s), ${existantes} déjà présente(s) (${membres.size} membres, ${saisons.size} saisons livrées).`);
}
