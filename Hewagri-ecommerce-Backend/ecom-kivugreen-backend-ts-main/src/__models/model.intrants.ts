import { DataTypes, Model } from 'sequelize'
import { connect } from '../__databases/connecte'

/**
 * Semences et produits phytosanitaires (controller.intrants.ts, migrate-intrants.js).
 * L'administration tient les catégories, les produits et leurs fiches ; les
 * semenciers y rattachent leurs offres (prix, lot, stock) ; une commande ne
 * concerne qu'un seul semencier. Colonnes JSON : à relire avec lireJSON.
 */
const id = { type: DataTypes.INTEGER, primaryKey: true, autoIncrement: true }
const options = { timestamps: true, freezeTableName: true }
const table = (nom: string, colonnes: any, plus: any = {}) => connect.define<Model<any, any>>(nom, { id, ...colonnes }, { ...options, ...plus })

export const CategoriesIntrants = table('__tbl_ecom_intrants_categories', {
    famille: { type: DataTypes.STRING(20), allowNull: false }, // semence | phyto
    nom: { type: DataTypes.STRING(80), allowNull: false },
    slug: { type: DataTypes.STRING(90), allowNull: false },
    description: DataTypes.STRING(400),
    ordre: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 0 },
    actif: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: true },
})

export const Intrants = table('__tbl_ecom_intrants', {
    famille: { type: DataTypes.STRING(20), allowNull: false },
    id_categorie: { type: DataTypes.INTEGER, allowNull: false },
    nom: { type: DataTypes.STRING(140), allowNull: false },
    code: DataTypes.STRING(80),
    slug: { type: DataTypes.STRING(160), allowNull: false },
    type_variete: DataTypes.STRING(120),
    resume: DataTypes.STRING(400),
    fiche: DataTypes.JSON, // [{ titre, lignes: [{ label, valeur }] }]
    images: DataTypes.JSON,
    source: DataTypes.STRING(200),
    matiere_active: DataTypes.STRING(200),
    classe_toxicite: DataTypes.STRING(4),
    numero_homologation: DataTypes.STRING(80),
    homologation_expire_le: DataTypes.DATEONLY,
    en_vente: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: false },
}, { paranoid: true })

export const Semenciers = table('__tbl_ecom_semenciers', {
    nom: { type: DataTypes.STRING(120), allowNull: false },
    structure: { type: DataTypes.STRING(30), allowNull: false },
    contact_nom: DataTypes.STRING(120),
    phone: { type: DataTypes.STRING(20), allowNull: false },
    email: DataTypes.STRING(160),
    id_province: DataTypes.INTEGER,
    id_territoire: DataTypes.INTEGER,
    adresse: DataTypes.STRING(200),
    presentation: DataTypes.STRING(600),
    numero_agrement: DataTypes.STRING(120),
    vend_semences: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: false },
    vend_phyto: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: false },
    taux_commission: { type: DataTypes.DECIMAL(5, 2), allowNull: false, defaultValue: 0 },
    statut: { type: DataTypes.STRING(20), allowNull: false, defaultValue: 'en_attente' }, // en_attente | active | rejetee | inactive
    motif_rejet: DataTypes.STRING(500),
    id_user: DataTypes.INTEGER,
    demande_par: DataTypes.INTEGER,
    traite_par: DataTypes.INTEGER,
    date_traitement: DataTypes.DATE,
})

export const OffresIntrants = table('__tbl_ecom_intrants_offres', {
    id_semencier: { type: DataTypes.INTEGER, allowNull: false },
    id_intrant: { type: DataTypes.INTEGER, allowNull: false },
    contenance: { type: DataTypes.DECIMAL(10, 3), allowNull: false },
    unite: { type: DataTypes.STRING(12), allowNull: false },
    prix: { type: DataTypes.DECIMAL(15, 2), allowNull: false },
    devise: { type: DataTypes.STRING(3), allowNull: false },
    stock: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 0 }, // en nombre d'emballages
    classe_semence: DataTypes.STRING(20),
    taux_germination: DataTypes.DECIMAL(5, 2),
    numero_certificat: DataTypes.STRING(80),
    numero_lot: { type: DataTypes.STRING(80), allowNull: false },
    date_production: DataTypes.DATEONLY,
    date_expiration: DataTypes.DATEONLY,
    en_ligne: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: true },
    suspendue: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: false },
    motif_suspension: DataTypes.STRING(500),
}, { paranoid: true })

export const CommandesIntrants = table('__tbl_ecom_intrants_commandes', {
    reference: { type: DataTypes.STRING(30), allowNull: false },
    id_semencier: { type: DataTypes.INTEGER, allowNull: false },
    id_user: DataTypes.INTEGER,
    acheteur_nom: { type: DataTypes.STRING(120), allowNull: false },
    acheteur_phone: { type: DataTypes.STRING(20), allowNull: false },
    remise: { type: DataTypes.STRING(12), allowNull: false }, // retrait | livraison
    adresse: DataTypes.STRING(300),
    total: { type: DataTypes.DECIMAL(15, 2), allowNull: false },
    devise: { type: DataTypes.STRING(3), allowNull: false },
    taux_commission: { type: DataTypes.DECIMAL(5, 2), allowNull: false, defaultValue: 0 },
    commission: { type: DataTypes.DECIMAL(15, 2), allowNull: false, defaultValue: 0 },
    statut: { type: DataTypes.STRING(20), allowNull: false, defaultValue: 'a_payer' }, // a_payer | payee | prete | expediee | livree | annulee
    stock_insuffisant: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: false },
    motif_annulation: DataTypes.STRING(500),
    date_paiement: DataTypes.DATE,
    date_livraison: DataTypes.DATE,
    verse_le: DataTypes.DATE,
    versement_reference: DataTypes.STRING(120),
})

/** Recopie du produit, du lot et du prix au moment de l'achat : une offre modifiée ne change pas une commande. */
export const LignesIntrants = table('__tbl_ecom_intrants_lignes', {
    id_commande: { type: DataTypes.INTEGER, allowNull: false },
    id_offre: { type: DataTypes.INTEGER, allowNull: false },
    id_intrant: { type: DataTypes.INTEGER, allowNull: false },
    nom: { type: DataTypes.STRING(140), allowNull: false },
    famille: { type: DataTypes.STRING(20), allowNull: false },
    conditionnement: { type: DataTypes.STRING(60), allowNull: false },
    numero_lot: DataTypes.STRING(80),
    qte: { type: DataTypes.INTEGER, allowNull: false },
    prix_unitaire: { type: DataTypes.DECIMAL(15, 2), allowNull: false },
    total: { type: DataTypes.DECIMAL(15, 2), allowNull: false },
})

/** Une ligne par demande envoyée au téléphone : une ancienne demande validée en retard reste reconnue. */
export const PaiementsIntrants = table('__tbl_ecom_intrants_paiements', {
    id_commande: { type: DataTypes.INTEGER, allowNull: false },
    reference: { type: DataTypes.STRING(30), allowNull: false },
    montant: { type: DataTypes.DECIMAL(15, 2), allowNull: false },
    devise: { type: DataTypes.STRING(3), allowNull: false },
    telephone: DataTypes.STRING(20),
    statut: { type: DataTypes.STRING(20), allowNull: false, defaultValue: 'en_attente' }, // en_attente | paye | echoue
    date_paiement: DataTypes.DATE,
})
