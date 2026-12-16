/**
 * Demandes de crédit agricole déposées PAR LES COOPÉRATIVES (type_credit =
 * 'cooperative', id_user = NULL), telles que les crée controller.credits.ts
 * add() : motifs codifiés (helper.creditmotifs.ts), garanties déclarées,
 * campagne/année, banques ciblées, instantané cash flow/DSCR, puis - pour les
 * dossiers validés - suivi de remboursement (en cours, soldé, défaut).
 *
 * Idempotent : une demande est reconnue par (coopérative, campagne, année,
 * motif). Déterministe : mêmes données à chaque exécution.
 */
import { Op } from 'sequelize';
import { Credits } from '../__models/model.credits';
import { Cooperatives } from '../__models/model.cooperatives';
import { Banks } from '../__models/model.banks';
import { MOTIFS_CREDIT, GARANTIES_CREDIT } from '../__helpers/helper.creditmotifs';
import { calculerDSCRBancable } from '../__helpers/helper.cashflowbancable';

const TAUX_USD_CDF = 2800;
const JOUR = 24 * 60 * 60 * 1000;

type Statut = 0 | 1 | 2 | 3; // 0 en attente, 1 validée, 2 en examen, 3 rejetée
type Remboursement = 'en_cours' | 'solde' | 'defaut';

interface ModeleDemande {
    motifs: string[];
    garanties: Array<[code: string, part: number]>; // part = valeur / montant demandé
    mois: number;                                    // période de remboursement
    usd?: boolean;
}

// Projets types d'une coopérative agricole du Kivu, du plus courant au plus lourd.
const MODELES: ModeleDemande[] = [
    { motifs: ['semences', 'engrais'], garanties: [['recolte_future', 1.3], ['domiciliation_ventes', 0.5]], mois: 9 },
    { motifs: ['fonds_roulement', 'transport'], garanties: [['domiciliation_ventes', 0.8], ['warrantage', 0.6]], mois: 6 },
    { motifs: ['post_recolte'], garanties: [['materiel', 0.9], ['caution_solidaire', 0.4]], mois: 18 },
    { motifs: ['transformation'], garanties: [['materiel', 1.1], ['titre_foncier', 0.8]], mois: 36, usd: true },
    { motifs: ['preparation_sol', 'main_oeuvre'], garanties: [['recolte_future', 1.2]], mois: 8 },
    { motifs: ['irrigation', 'materiel'], garanties: [['materiel', 1.0], ['epargne_bloquee', 0.2]], mois: 24, usd: true },
    { motifs: ['certification', 'phytosanitaires'], garanties: [['epargne_bloquee', 0.3], ['foncier_coutumier', 0.7]], mois: 12 },
    { motifs: ['elevage'], garanties: [['betail', 1.2], ['caution_solidaire', 0.3]], mois: 15 },
];

// Montant de base (CDF) selon la taille de la coopérative (id de catégorie du seed).
const ECHELLE_CDF: Record<string, [number, number]> = {
    petite: [3_000_000, 18_000_000],
    moyenne: [15_000_000, 75_000_000],
    grande: [60_000_000, 280_000_000],
};

// Statut selon l'ancienneté : le dossier le plus récent est en attente, le
// suivant en examen... les plus anciens ont été décidés et remboursés (ou non).
const PARCOURS_PAR_RECENCE: Array<{ statut: Statut; remboursement?: Remboursement }> = [
    { statut: 0 },
    { statut: 2 },
    { statut: 1, remboursement: 'en_cours' },
    { statut: 3 },
    { statut: 1, remboursement: 'solde' },
    { statut: 1, remboursement: 'defaut' },
];

const hachage = (s: string): number => {
    let h = 2166136261;
    for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
    return Math.abs(h);
};

/** Saison agricole de l'Est de la RDC : A = sept.–janv., B = févr.–juin, C = juil.–août. */
const campagneDe = (d: Date): { campagne: string; annee: number } => {
    const m = d.getMonth() + 1;
    if (m >= 9) return { campagne: 'A', annee: d.getFullYear() + 1 };
    if (m === 1) return { campagne: 'A', annee: d.getFullYear() };
    if (m <= 6) return { campagne: 'B', annee: d.getFullYear() };
    return { campagne: 'C', annee: d.getFullYear() };
};

const ajouterMois = (d: Date, mois: number): Date => {
    const r = new Date(d.getTime());
    r.setMonth(r.getMonth() + Math.round(mois));
    return r;
};

const arrondir = (v: number, pas: number) => Math.max(pas, Math.round(v / pas) * pas);

const tailleCoop = (categorie: string | undefined): keyof typeof ECHELLE_CDF => {
    const c = String(categorie || '').toLowerCase();
    if (c.includes('grande')) return 'grande';
    if (c.includes('moyenne')) return 'moyenne';
    return 'petite';
};

export async function seedCreditsCooperatives(
    log: (m: string) => void = console.log,
    maintenant: Date = new Date(),
): Promise<{ crees: number; existants: number }> {
    const { Categoriescooperatives } = await import('../__models/model.categscooperatives');
    const categories = new Map((await Categoriescooperatives.findAll({ attributes: ['id', 'category'] }))
        .map((c: any) => [c.id, c.category]));

    // Coopératives réelles (hors coopérative technique de la plateforme).
    const coops = (await Cooperatives.findAll({
        where: { statut: 'active', sigle: { [Op.ne]: 'KVG-PLAT' } },
        attributes: ['id', 'sigle', 'id_category', 'isformel'],
        order: [['id', 'ASC']],
    })) as any[];
    if (coops.length === 0) { log('[Crédits coop] Aucune coopérative active : rien à créer.'); return { crees: 0, existants: 0 }; }

    // Banques réellement actives : un dossier ne peut cibler qu'elles.
    const banques = ((await Banks.findAll({ where: { statut: 'active' }, attributes: ['id'], order: [['id', 'ASC']] })) as any[])
        .map((b) => b.id as number);

    let Services: any = null;
    try { ({ Services } = await import('../__services/serives.all')); } catch { /* snapshot facultatif */ }

    const libelleMotif = new Map(MOTIFS_CREDIT.map((m) => [m.code, m.libelle]));
    const libelleGarantie = new Map(GARANTIES_CREDIT.map((g) => [g.code, g.libelle]));

    let crees = 0, existants = 0;
    for (const [rang, coop] of coops.entries()) {
        const taille = tailleCoop(categories.get(coop.id_category));
        const [min, max] = ECHELLE_CDF[taille];
        // Les coopératives formelles ont un historique plus long.
        const nbDossiers = coop.isformel ? 4 + (rang % 3) : 2 + (rang % 2);

        // Cash flow bancable actuel de la coopérative (même calcul qu'à la demande).
        let cashflow: any = null;
        if (Services?.calculerCashFlowBancableActuelCooperative) {
            try { cashflow = await Services.calculerCashFlowBancableActuelCooperative({ id_cooperative: coop.id }); } catch { cashflow = null; }
        }

        for (let i = 0; i < nbDossiers; i++) {
            const cle = hachage(`${coop.sigle}-${i}`);
            const modele = MODELES[(rang * 3 + i) % MODELES.length];
            const parcours = PARCOURS_PAR_RECENCE[(nbDossiers - 1 - i) % PARCOURS_PAR_RECENCE.length];

            // Le plus ancien il y a ~20 mois, le plus récent il y a quelques jours.
            const ancienneteJours = Math.round(((nbDossiers - 1 - i) / Math.max(1, nbDossiers - 1)) * 590) + 3 + (cle % 9);
            const dateDemande = new Date(maintenant.getTime() - ancienneteJours * JOUR);
            dateDemande.setHours(8 + (cle % 9), (cle >> 3) % 60, 0, 0);
            const { campagne, annee } = campagneDe(dateDemande);

            const montantCdf = arrondir(min + (cle % 1000) / 1000 * (max - min), 50_000);
            const currency = modele.usd ? 'USD' : 'CDF';
            const montant = modele.usd ? arrondir(montantCdf / TAUX_USD_CDF, 100) : montantCdf;
            const motifTexte = modele.motifs.map((c) => libelleMotif.get(c) || c).join(', ');

            // Ciblage : toutes les banques, une seule, ou plusieurs (seulement des banques actives).
            let banques_cibles: number[] | null = null;
            if (banques.length > 0 && cle % 3 !== 0) {
                banques_cibles = cle % 3 === 1 ? [banques[cle % banques.length]] : banques.slice(0, Math.min(2, banques.length));
            }

            const garanties = modele.garanties.map(([code, part]) => ({
                code, libelle: libelleGarantie.get(code) || code, valeur_cdf: arrondir(montantCdf * part, 100_000),
            }));

            const champs: any = {
                id_cooperative: coop.id,
                id_user: null,
                type_credit: 'cooperative',
                montant,
                currency,
                motif: motifTexte,
                motifs: modele.motifs,
                motif_autre: null,
                a_garantie: true,
                garanties,
                periode_remboursement: modele.mois,
                campagne,
                annee,
                banques_cibles,
                status: parcours.statut,
                validated_by_bank: 0,
                createdat: dateDemande,
                created_at: dateDemande,
            };

            if (cashflow) {
                champs.cashflow_snapshot = JSON.stringify(cashflow);
                try {
                    champs.dscr_snapshot = calculerDSCRBancable({
                        cash_flow_net_moyen_par_saison: cashflow.cash_flow_net_moyen_par_saison_cdf,
                        montant_credit_demande: montantCdf,
                        periode_remboursement_mois: modele.mois,
                    }).dscr;
                } catch { /* DSCR facultatif */ }
            }

            // Décision de la banque et suivi du remboursement.
            if (parcours.statut === 1 || parcours.statut === 3) {
                const banque = banques_cibles?.[0] ?? banques[cle % Math.max(1, banques.length)] ?? 0;
                champs.validated_by_bank = banque;
            }
            if (parcours.statut === 1) {
                const dateValidation = new Date(dateDemande.getTime() + (8 + (cle % 15)) * JOUR);
                const echeance = ajouterMois(dateValidation, modele.mois);
                champs.date_validation = dateValidation;
                champs.date_echeance = echeance;
                let rbt = parcours.remboursement || 'en_cours';
                // Un dossier « soldé » ne peut pas l'être avant d'exister : sinon il reste en cours.
                const dateSolde = new Date(Math.min(echeance.getTime() - (cle % 20) * JOUR, maintenant.getTime() - 2 * JOUR));
                if (rbt === 'solde' && dateSolde.getTime() <= dateValidation.getTime() + 30 * JOUR) rbt = 'en_cours';
                champs.statut_remboursement = rbt;
                champs.retard_max_jours = rbt === 'defaut' ? 75 + (cle % 60) : rbt === 'solde' ? cle % 12 : cle % 5;
                if (rbt === 'solde') champs.date_remboursement_effectif = dateSolde;
            }

            const [, cree] = await Credits.findOrCreate({
                where: { id_cooperative: coop.id, type_credit: 'cooperative', campagne, annee, motif: motifTexte },
                defaults: champs,
            });
            if (cree) {
                crees++;
                log(`  ✓ ${coop.sigle} — ${montant.toLocaleString('fr-FR')} ${currency} — ${motifTexte} (${campagne}${annee}, statut ${parcours.statut})`);
            } else existants++;
        }
    }
    log(`[Crédits coop] ${crees} demande(s) de coopérative créée(s), ${existants} déjà présente(s).`);
    return { crees, existants };
}
