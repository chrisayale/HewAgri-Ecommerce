export interface globalInterface {
    id?: number;
    createdAt?: Date | string;
    updatedAt?: Date | string;
    deletedAt?: Date | string;
    createdBy?: number | string;
}

export interface IPays extends globalInterface {
    code: string;
    nom: string;
    code_iso2?: string;
    code_iso3?: string;
}

export interface IChefferie extends globalInterface {
    idterritoire: number;
    chefferie_secteur: string;
    type: 'chefferie' | 'secteur';
    latitude?: number;
    longitude?: number;
}

export interface IGroupement extends globalInterface {
    idchefferie: number;
    groupement: string;
    latitude?: number;
    longitude?: number;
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
    idpays?: number;
    idchefferie?: number;
    idgroupement?: number;
    // Adresse précise / lieu-dit saisie à l'enrôlement (POS)
    adresse_lieu_dit?: string;
    pin_hash?: string | null;
    hectare_cultive?: string | number;
    culturesPhares?: string[] | any;
    typeAgriculture?: string[] | any;
    isvalidated?: number;
    uuid?: string,
    password?: string
    __tbl_ecom_roles?: any;
    // Coopérative principale, fixée une seule fois à la première inscription
    // (voir controller.users.ts register()) - jamais réécrite par un
    // rattachement secondaire (controller.members.ts attacher()).
    cooperative_principale_id?: number;
    a_telephone?: boolean;
    lien_proche?: string | null;
    lien_proche_autre?: string | null;
    nom_proche?: string | null;
    telephone_proche?: string | null;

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
    image2?: string | null,
    image3?: string | null,
    id_category?: number,
    id_souscategory?: number,
    createdby?: number,
    actif_marketplace?: boolean,
    actif_production?: boolean,
    methode_gestion_stock?: 'FIFO' | 'FEFO',
    unite_mesure?: string,
    equivalence_kg?: number,
    id_emballage?: number | null,
    qte_min_commande?: number,
    caracteristiques?: {
        variete?: string,
        origine?: string,
        qualite?: string,
        conditionnement?: string,
        conservation?: string,
        libres?: { cle: string, valeur: string }[]
    }
}

export interface IHasmember extends globalInterface {
    TblEcomUserId: number,
    TblEcomCooperativeId: number,
    carte: string,
    date_expiration: string,
    date_expiration_unix: string,
    is_payed?: number
    // Multi-appartenance (voir helper.multiappartenance.ts) : une seule
    // adhésion par membre a est_principale=true (sa coopérative
    // principale, fixée à la première inscription) ; toutes les autres
    // sont des rattachements secondaires (est_principale=false).
    est_principale?: boolean
    date_adhesion?: Date | string
    statut?: string
    // Carte PVC physique (voir helper.cartemembre.ts)
    date_achat_carte?: Date | string
    date_expiration_carte?: Date | string
    statut_paiement_carte?: string
    reference_paiement_carte?: string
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
    est_en_ligne?: boolean
    qte_en_ligne?: number
    cout_approvisionnement?: number | null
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
    qte_restante?: number | null,
    montant_commission_kivugreen?: number | null,
    montant_commission_cooperative?: number | null,
    montant_net_producteur?: number | null,
    statut_validation_kivugreen?: 'en_attente' | 'validee' | 'payee',
    date_validation_qualite?: string | null,
    date_paiement_kivugreen?: string | null
}
export interface IMembershasrechargedstock extends globalInterface {
    TblEcomUserId: number,
    qte: number,
}

export interface IProvinces {
    id?: number,
    idpays?: number,
    province: string,
    code?: string,
    latitude?: number,
    longitude?: number,
    createdon?: string,
    status?: number,
    createdAt?: Date | string,
    updatedAt?: Date | string,
}

export interface IConfigs extends globalInterface {
    taux_change?: number,
    commission_price?: number,
    prix_carte_membre?: number,
    prix_carte_cooperative?: number,
    penalite_refus_commande?: number,
    reversement_api_actif?: boolean,
    // Numéro WhatsApp communiqué à l'acheteur dans le SMS de validation
    // qualité/quantité (voir controller.controlequalite.ts programmerPaiement()).
    whatsapp_contact?: string,
    // Prix de livraison par défaut (CDF) - PAR mode, "configuré" ici mais
    // peut être "saisi"/surchargé au passage de commande (voir
    // Services.placecommande, helper.livraison.ts).
    prix_livraison_entrepot?: number,
    prix_livraison_proximite?: number,
    prix_livraison_domicile?: number,
    // Canal des codes de vérification / des notifications : 'whatsapp'
    // (défaut, SMS en secours), 'sms' ou 'les_deux' - helper.canauxmessagerie.ts.
    canal_otp?: string,
    canal_notifications?: string,
    // Mode maintenance du site public - voir controller.configs.ts maintenance().
    maintenance_active?: boolean,
    maintenance_titre?: string | null,
    maintenance_message?: string | null,
    maintenance_fin?: Date | null,
    maintenance_depuis?: Date | null,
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
    campagne?: string | null,
    annee?: number | null,
    // Historique de remboursement (distinct du statut d'approbation `status`
    // ci-dessus) : alimente credits_anterieurs côté kivugreen_rapport_credit.
    statut_remboursement?: 'en_cours' | 'solde' | 'defaut' | null,
    date_validation?: string | null,
    date_echeance?: string | null,
    date_remboursement_effectif?: string | null,
    retard_max_jours?: number
    // Ciblage bancaire de l'alerte (voir helper.creditrequest.ts
    // estVisiblePourBanque()) : null/tableau vide = toutes les banques
    // partenaires ; sinon uniquement les banques dont l'id figure ici.
    banques_cibles?: number[] | null,
    // Instantané cash flow/DSCR à la demande (voir helper.cashflowengine.ts) -
    // JSON.stringify(CashFlowResultat), jamais recalculé après coup.
    cashflow_snapshot?: string | null,
    dscr_snapshot?: number | null,
    // Motifs et garanties (voir helper.creditmotifs.ts)
    motifs?: string[] | null,
    motif_autre?: string | null,
    a_garantie?: boolean | null,
    garanties?: { code: string, libelle: string, valeur_cdf: number | null }[] | null,
}

export interface ITerritoires extends globalInterface {
    idprovince: number,
    territoire: string,
    latitude?: number,
    longitude?: number,
}

export interface IVillages extends globalInterface {
    village: string,
    type_localite?: 'village' | 'ville' | 'quartier',
    zone_de_sante?: string,
    aire_de_sante?: string,
    latitude?: number,
    longitude?: number,
    groupement?: string,
    provincecode?: string,
    idterritoire?: number,
    idprovince?: number,
    idgroupement?: number,
}

export interface ICooperative extends globalInterface {
    centre_collecte_ville?: string | null,
    centre_collecte_adresse?: string | null,
    id_centre_collecte?: number | null,
    demandes_vues_le?: Date | null,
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
    parcelles_communautaires?: { code_parcelle: string, superficie_ha: number, adresse?: string, culture?: string, culture_libre?: string }[],
    // Frais d'adhésion configurables (voir controller.cooperatives.ts
    // validerConfigFinanciere()) et suivi des paiements (PaiementsAdhesion).
    frais_adhesion_montant?: number,
    frais_adhesion_periodicite?: 'unique' | 'mensuelle' | 'saisonniere' | 'annuelle' | 'datee',
    frais_adhesion_periode_actuelle?: string,
    frais_adhesion_periode_debut?: string,
    frais_adhesion_periode_fin?: string,
    // Taux (%) prélevé par la coopérative sur chaque vente - snapshoté sur
    // chaque Commandes à la vente (voir ICommande taux_commission_applique).
    taux_commission_vente?: number,
    // Statut formel/informel (forme juridique, documents, voir
    // helper.formalisation.ts - CATEGORIES_DOCUMENTS/calculerIndiceFormalisation).
    forme_juridique?: 'scoops' | 'scoop_ca' | 'faitiere' | 'societe' | 'gie' | 'asbl_ong' | null,
    documents?: { categorie: string, type?: 'obligatoire' | 'additionnel' | 'import_export' | 'bancaire', libelle?: string, fichier: string, date_ajout?: string }[],
    compte_mobile_money_business?: boolean
    // Carte coopérative PVC (achat payant, 1 an de validité) - même
    // convention que Hasmembers (voir helper.cartemembre.ts), mais portée
    // par la coopérative elle-même ; le QR réutilise num_enregistrement
    // (déjà unique, généré à la création), pas de nouvelle colonne "carte".
    date_achat_carte?: Date | null,
    date_expiration_carte?: Date | null,
    statut_paiement_carte?: 'non_commandee' | 'en_attente' | 'payee' | 'echouee',
    reference_paiement_carte?: string | null,
}

export interface IReversement extends globalInterface {
    id_cooperative: number,
    montant: number,
    currency: 'CDF' | 'USD',
    // automatique_api : déclenché via Services.payements (même rail FlexPay,
    // utilisé ici en mode "décaissement" vers le compte Mobile Money
    // business de la coopérative) - manuel : saisi par un admin après un
    // paiement effectué hors-plateforme, preuve obligatoire (capture_ecran_url).
    mode: 'automatique_api' | 'manuel',
    operateur: 'M-Pesa' | 'Airtel Money' | 'Orange Money' | 'Afrimoney' | 'Banque',
    numero_transaction: string,
    capture_ecran_url?: string | null,
    statut: 'en_attente' | 'reussi' | 'echoue',
    motif_echec?: string | null,
    createdby?: number,
}

/**
 * Caisse de rétribution membre : Coopérative -> Producteur/Agriculteur (voir
 * controller.retributions.ts, helper.retributionmembre.ts) - distinct de
 * IReversement (KivuGreen -> Coopérative). Règle le `montant_net_producteur`
 * déjà snapshoté sur Historiquesmembersstocks à chaque livraison.
 */
export interface IRetribution extends globalInterface {
    id_membre: number,
    id_cooperative: number,
    reference: string,
    montant: number,
    currency: 'CDF' | 'USD',
    mode: 'cash' | 'mobile_money',
    statut: 'en_attente' | 'reussi' | 'echoue',
    // Mobile Money uniquement
    telephone_destinataire?: string | null,
    numero_transaction?: string | null,
    capture_ecran_url?: string | null,
    // Facultatif dans les deux modes : photo du reçu papier signé par l'agriculteur.
    piece_jointe_recu_url?: string | null,
    // Retrait cash par procuration (un tiers récupère l'argent à la place du membre)
    est_retrait_tiers?: boolean,
    nom_mandataire?: string | null,
    photo_mandataire_url?: string | null,
    image_procuration_url?: string | null,
    motif_echec?: string | null,
    createdby?: number,
}

/**
 * Contrôle qualité/quantité à l'arrivée à l'entrepôt KivuGreen (voir
 * controller.controlequalite.ts, helper.controlequalite.ts) - une ligne par
 * expédition (PreparationsCommande), après l'étape 'en_route'. Conditionne
 * le reversement à la coopérative (model.reversements.ts) et déclenche les
 * notifications POS/SMS coopérative + SMS acheteur.
 */
export interface IControleQualite extends globalInterface {
    id_preparation: number,
    transaction: string,
    id_cooperative: number,
    quantite_attendue: number,
    quantite_recue?: number | null,
    statut_conformite: 'en_attente' | 'conforme' | 'non_conforme',
    // JSON.stringify(Anomalie[]) - voir helper.controlequalite.ts.
    anomalies?: string | null,
    penalite_montant?: number | null,
    statut_paiement: 'bloque' | 'autorise' | 'programme',
    date_paiement_prevue?: string | Date | null,
    id_validateur?: number,
    createdby?: number,
}

export interface IPaiementAdhesion extends globalInterface {
    montant: number,
    periode: string,
    date_paiement?: string,
    TblEcomUserId: number,
    TblEcomCooperativeId: number,
    createdby?: number
}

export interface ITransporteur extends globalInterface {
    nom: string,
    email?: string,
    phone?: string,
    description?: string,
    createdby?: number,
    id_responsable?: number | null,
    statut?: 'en_attente' | 'active' | 'rejetee' | 'inactive',
    motif_rejet?: string | null,
    demande_par?: number | null,
    contact_nom?: string | null,
    trajets?: any,
}

export interface IPreparationCommande extends globalInterface {
    transaction: string,
    id_cooperative: number,
    etape?: 'nouvelle' | 'acceptee' | 'refusee' | 'prete_transfert' | 'transfert_prepare' | 'en_route',
    motif_refus?: string | null,
    penalite_appliquee?: number | null,
    date_fin_preparation_proposee?: Date | null,
    statut_validation_preparation?: 'en_attente' | 'validee' | 'refusee' | null,
    motif_refus_preparation?: string | null,
    dernier_rappel_le?: Date | null,
    chauffeur_nom?: string | null,
    vehicule_plaque?: string | null,
    id_transporteur?: number | null,
    date_depart?: Date | null,
    createdby?: number,
}

export interface IDepenseProduction extends globalInterface {
    poste: string,
    montant: number,
    currency?: string,
    campagne?: string | null,
    annee: number,
    description?: string | null,
    TblEcomUserId: number,
    TblEcomCooperativeId: number,
    createdby?: number
}

export interface ICategorie extends globalInterface {
    category?: string,
    description?: string
}
export interface IPayement extends globalInterface {
    realref?: string,
    customer_phone: string,
    reference?: string,
    // Référence opérateur (Mobile Money) renvoyée par le callback FlexPay -
    // utile pour les litiges, distincte de `reference` (orderNumber FlexPay)
    // et `realref` (notre référence marchande).
    provider_reference?: string,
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
    unite_tarif?: string | null,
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
    updatedby?: number,
    // Snapshot du taux de commission coopérative au moment de LA VENTE (voir
    // Services.placecommande, serives.all.ts) - jamais recalculé après coup
    // même si Cooperatives.taux_commission_vente change ensuite.
    taux_commission_applique?: number,
    montant_commission_cooperative?: number,
    montant_net_producteur?: number,
    // Ventilation du paiement client confirmé (voir helper.commissioncooperative.ts
    // calculerCommissionKivugreen()) - part KivuGreen-HewAgri et net dû à la
    // coopérative, distinct du partage interne coopérative/producteur ci-dessus.
    taux_commission_kivugreen_applique?: number,
    montant_commission_kivugreen?: number,
    montant_net_cooperative?: number,
    // Frais de transfert coopérative -> entrepôt KivuGreen, snapshotés À LA
    // VENTE (voir model.fraistransferts.ts, helper.fraistransfert.ts) - déjà
    // inclus dans prix_total (prix_total = prix coopérative + frais de
    // transfert), jamais recalculés après coup même si le tarif change.
    frais_transfert_unitaire?: number,
    frais_transfert_total?: number,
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
    id_responsable?: number | null
    // Cycle demande -> validation (même convention que ICooperative) : une
    // demande de partenariat crée une ligne 'en_attente' ; seul le
    // super_admin peut créer le compte (PIN + SMS, voir
    // controller.banks.ts creerCompte()), ce qui fait passer la banque à
    // 'active'. 'inactive' : banque déjà active, suspendue, réactivable.
    statut?: 'en_attente' | 'active' | 'rejetee' | 'inactive',
    motif_rejet?: string | null,
    demande_par?: number | null,
}

export interface IPartenaire extends globalInterface {
    nom: string,
    type?: string,
    email?: string,
    phone?: string,
    description?: string,
    createdby?: number,
    id_responsable?: number | null,
    statut?: 'en_attente' | 'active' | 'rejetee' | 'inactive',
    motif_rejet?: string | null,
    demande_par?: number | null,
}

export interface ISCategorie extends globalInterface {
    souscategory?: string,
    id_category?: number,
    description?: string
}

export interface IParcelles extends globalInterface {
    code_parcelle: string;
    superficie_ha: number;
    superficie_declaree_ha?: number | null;
    mode_mesure?: 'polygone' | 'declaratif' | string;
    gps_polygone?: string | null;
    perimetre_m?: number | null;
    gps_nb_points?: number | null;
    gps_precision_moy?: number | null;
    adresse?: string;
    culture?: string;
    culture_libre?: string;
    gps_latitude?: number | null;
    gps_longitude?: number | null;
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

/**
 * Journal d'audit (traçabilité/antifraude) - voir helper.auditlog.ts et
 * Services.enregistrerAudit(). Écrit une fois, jamais modifié/supprimé par
 * l'application (aucun endpoint update/delete n'existe).
 */
export interface IAuditLog extends globalInterface {
    entite: string,
    id_entite?: number | null,
    action: string,
    acteur_id?: number | null,
    role_acteur?: string | null,
    valeurs_avant?: string | null,
    valeurs_apres?: string | null,
    justification?: string | null,
    contexte?: string | null,
}

/** Journalisation centralisée de tout envoi/tentative SMS - voir Services.onSendSMS(). */
export interface ISmsLog extends globalInterface {
    telephone: string,
    contenu: string,
    contexte?: string | null,
    statut_envoi: 'succes' | 'echec',
    code_erreur?: string | null,
    reference_liee?: string | null,
    // Canal de la tentative : 'sms' ou 'whatsapp' (voir Services.onSendSMS).
    canal?: string | null,
}

/**
 * Livraison finale au client (entrepôt/proximité/domicile) - distincte de
 * PreparationsCommande (transfert coopérative -> entrepôt KivuGreen). Voir
 * helper.livraison.ts et controller.livraisons.ts.
 */
export interface ILivraison extends globalInterface {
    transaction: string,
    mode: 'entrepot' | 'proximite' | 'domicile',
    prix_livraison: number,
    currency: string,
    code_remise: string,
    statut: 'en_attente' | 'remise' | 'ouverture_confirmee',
    date_remise?: string | Date | null,
    date_ouverture?: string | Date | null,
    anomalie_ouverture?: string | null,
    adresse_livraison?: string | null,
    id_transporteur?: number | null,
    id_zone?: number | null,
    zone_ville?: string | null,
    service_livraison?: string | null,
    poids_kg?: number | null,
    detail_frais?: any,
    createdby?: number | null,
}

/**
 * Frais de transfert coopérative -> entrepôt KivuGreen, PAR produit (selon
 * son unité de mesure principale, Produits.unite_mesure) - configuré par le
 * super_admin après création de la coopérative (voir
 * controller.fraistransfert.ts, helper.fraistransfert.ts). Toujours en CDF
 * (devise principale), converti en USD via le taux global au moment de
 * l'affichage/de la vente - jamais stocké en USD directement.
 */
export interface IFraisTransfert extends globalInterface {
    id_cooperative: number,
    id_produit: number,
    montant_cdf: number,
    createdby?: number | null,
}