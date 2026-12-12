export interface globalInterface {
    id?: number;
    createdAt?: Date | string;
    updatedAt?: Date | string;
    deletedAt?: Date | string;
    createdBy?: number | string;
}

export interface IUsers extends globalInterface {
    nom?: string;
    postnom?: string;
    prenom?: string;
    phone?: string;
    email?: string;
    date_naiss?: string;
    sexe?: string;
    avatar?: string;
    idprovince?: number;
    idterritoire?: number;
    idvillage?: number;
    hectare_cultive?: string | number;
    culturesPhares?: string[] | any;
    typeAgriculture?: string[] | any;
    isvalidated?: number;
    uuid?: string,
    password?: string
    __tbl_ecom_roles?: any;

    // === KYC Extended Fields ===
    // Civil status: celibataire, marie, divorce, veuf
    etat_civil?: string;
    // Household size
    taille_menage?: number;
    // ID Document type: CNI, Passeport, Permis, Autre
    type_piece_identite?: string;
    // ID Document number
    numero_piece_identite?: string;
    // Zone de délivrance de la pièce
    zone_delivrance_piece?: string;
    // Mobile Money phone number
    telephone_mobile_money?: string;
    // Mobile Money operator: M-Pesa, Airtel Money, Orange Money, Afrimoney
    operateur_mobile_money?: string;
    // Cooperative seniority in years
    anciennete_cooperative?: number;
    // Total contributions to cooperative
    cotisations_cooperative?: number;
    // Année d'adhésion à la coopérative
    annee_adhesion?: number;
    // Verification status: en_attente, verifie, rejete
    statut_verification?: string;
    // Verification date
    date_verification?: Date | string;
    // Verified by (admin user id)
    verifie_par?: number;
    // KYC completion percentage
    kyc_completion?: number;
    // Consentement KYC
    consent_kyc?: boolean;
    // Consentement accepté (explicit)
    consent_accepted?: boolean;
    // Date/heure du consentement
    consent_at?: Date | string;
    // Agent collecteur (ID de l'utilisateur qui a collecté les données)
    collecteur_agent_id?: number;
    // Timestamp du consentement
    consent_timestamp?: Date | string;
    // Client UUID for offline idempotence
    client_uuid?: string;
    // KYC Photos
    photo_kyc?: string;
    photo_carte_identite?: string;
}

export interface ICarousel extends globalInterface {
    carousel: string,
    title: string,
    status: number,
    sub_title?: string,
    description: string,
    createdBy: number
}

export interface IRoles extends globalInterface {
    role: string,
    description: string
}

export interface IStocks extends globalInterface {
    transaction: string,
    description?: string,
    // items: number[],
    date_production: string,
    date_expiration: string,
    id_cooperative: number,
    createdby: number,
    campagne?: string,
    annee?: number
}

export interface IHasrole extends globalInterface {
    TblEcomUserId: number,
    TblEcomRoleId: number
}

export interface IUnite extends globalInterface {
    unity: string,
    description?: string,
    equival_kgs?: number
}

export interface IProduit extends globalInterface {
    produit: string,
    tva: number,
    description?: string,
    id_unity?: number,
    image: string,
    id_category?: number,
    id_souscategory?: number,
    createdby?: number,
    actif_marketplace?: boolean,
    actif_production?: boolean,
    methode_gestion_stock?: 'FIFO' | 'FEFO'
}

export interface IHasmember extends globalInterface {
    TblEcomUserId: number,
    TblEcomCooperativeId: number,
    carte: string,
    date_expiration: string,
    date_expiration_unix: string,
    is_payed?: number
}

export interface IHasproducts extends globalInterface {
    id_membre?: number[],
    qte_critique?: number,
    prix_unitaire: number,
    prix_plus_commission: number,
    currency: string,
    date_production: string,
    qte: number,
    tva: number,
    TblEcomProduitId: number,
    TblEcomCategoryId: number,
    TblEcomUnitesmesureId: number,
    // TblEcomUserId: number,
    TblEcomCooperativeId: number
    TblEcomStockId: number
}

export interface IHistoriesstock extends globalInterface {
    // id_membres: number[],
    // qte_critique?: number,
    // prix_plus_commission: number,
    // tva: number,
    date_production: string,
    qte: number,
    TblEcomProduitId: number,
    TblEcomCategoryId: number,
    TblEcomUnitesmesureId: number,
    TblEcomUserId: number,
    TblEcomStockId: number,
    TblEcomCooperativeId: number,
    // Prix réel à la date de CETTE livraison (jamais rétrofabriqué pour les
    // lignes créées avant ce champ - elles restent null, pas approximées).
    prix_unitaire?: number | null,
    currency?: string | null,
    montant_cdf?: number | null,
    qte_restante?: number | null
}
export interface IMembershasrechargedstock extends globalInterface {
    TblEcomUserId: number,
    qte: number,
}

export interface IProvinces {
    id?: number,
    province: number,
    createdon?: string,
    status?: number
}

export interface IConfigs extends globalInterface {
    taux_change?: number,
    commission_price?: number,
}

export interface ICredits extends globalInterface {
    id_cooperative: number,
    id_user?: number | null,
    type_credit?: 'cooperative' | 'member',
    validated_by_bank?: number,
    montant: number,
    currency: string,
    motif: string,
    periode_remboursement: number,
    status: number,
    createdat: string,
    created_at: string,
    // Historique de remboursement (distinct du statut d'approbation `status`
    // ci-dessus) : alimente credits_anterieurs côté kivugreen_rapport_credit.
    statut_remboursement?: 'en_cours' | 'solde' | 'defaut' | null,
    date_validation?: string | null,
    date_echeance?: string | null,
    date_remboursement_effectif?: string | null,
    retard_max_jours?: number
}

export interface ITerritoires extends globalInterface {
    idprovince: number,
    territoire: string
}

export interface IVillages extends globalInterface {
    village: string,
    latitude: string,
    longitude: string,
    groupement: string,
    provincecode: string,
    idterritoire: number
}

export interface ICooperative extends globalInterface {
    sigle?: string,
    logo?: string,
    cooperative?: string,
    id_province?: number,
    id_territoire?: number,
    id_responsable?: number,
    id_adjoint?: number,
    description: string,
    coordonnees_gps?: string,
    adresse: string,
    phone: string,
    email: string,
    num_enregistrement: string,
    file: string,
    isformel?: number,
    id_category?: number,
    statut?: 'en_attente' | 'active' | 'rejetee' | 'inactive',
    demande_par?: number,
    motif_rejet?: string,
    date_creation?: string,
    nombre_membres_declares?: number,
    pin_hash?: string,
    mobile_money?: { operateur: string, numero: string, nom_compte: string }[],
    comptes_bancaires?: { nom_compte: string, numero_compte: string, banque: string }[],
    comite_gestion?: { nom: string, role: string, autre_role?: string }[],
    cultures_cultivees?: string[],
    a_parcelles_communautaires?: boolean,
    parcelles_communautaires?: { code_parcelle: string, superficie_ha: number, adresse?: string, culture?: string, culture_libre?: string }[]
}

export interface ICategorie extends globalInterface {
    category?: string,
    description?: string
}
export interface IPayement extends globalInterface {
    realref?: string,
    customer_phone: string,
    reference?: string,
    phone: string,
    amount: number,
    currency: string,
    category: number,
    description: string,
    createdby: number,
    status?: number
}

export interface ITypelivraison extends globalInterface {
    type: string,
    description?: string,
    frais_livraison: number,
    quantite: number,
    lieux?: number[]
}

export interface INewsletter extends globalInterface {
    email: string,
    description?: string,
}

export interface IValidatorcodeondelivery extends globalInterface {
    id_transaction: string,
    description?: string,
    id_customer?: number,
    id_livreur?: number,
    code_livraison: string
}

export interface ICommande extends globalInterface {
    transaction: string,
    id_produit: number,
    id_unity: number,
    real_transaction?: string,
    qte: number,
    id_cooperative: number,
    type_livraison: number,
    description?: string,
    prix_total: number,
    prix_unit: number,
    currency: string,
    payament_phone: string,
    is_pending: number,
    state: number,
    createdby: number,
    shipped_to: string,
    updatedby?: number
}

export interface IExtras extends globalInterface {
    verification?: string,
    id_user?: number,
    lastlogin?: number,
    carte?: string,
    date_expiration?: string,
    date_expiration_unix?: string

    // === KYC Document Fields ===
    // Photo/avatar path (can be different from user avatar - this is KYC photo)
    photo_kyc?: string;
    // Identity document scan (recto)
    piece_identite_recto?: string;
    // Identity document scan (verso)
    piece_identite_verso?: string;
    // Identity card photo (optional - separate from recto/verso scans)
    photo_carte_identite?: string;
    // Selfie with ID document
    selfie_avec_piece?: string;
    // Proof of address
    justificatif_domicile?: string;
    // Document verification status
    documents_verifies?: boolean;
    // Document verification date
    date_verification_documents?: Date | string;
    // Document verified by
    verifie_documents_par?: number;
    // Notes on KYC
    notes_kyc?: string;
}

export interface ICategscoopecs extends globalInterface {
    category: string,
    description?: string
}

export interface IBank extends globalInterface {
    bank: string,
    email: string,
    phone: string,
    createdby?: number,
    description: string,
    id_responsable: number
}

export interface ISCategorie extends globalInterface {
    souscategory?: string,
    id_category?: number,
    description?: string
}

export interface IParcelles extends globalInterface {
    code_parcelle: string;
    superficie_ha: number;
    adresse?: string;
    culture?: string;
    culture_libre?: string;
    gps_latitude?: number;
    gps_longitude?: number;
    gps_accuracy?: number;
    gps_captured_at?: Date | string;
    type_agriculture?: string;
    rendement_observe?: number;
    unite_rendement?: string;
    tenure_fonciere?: string;
    campagne?: string;
    annee?: number;
    statut?: string;
    id_user: number;
    id_cooperative?: number;
    idprovince?: number;
    idterritoire?: number;
    idvillage?: number;
    observations?: string;
    client_uuid?: string;
}