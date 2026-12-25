import { connect } from '../__databases/connecte';
import { Users } from '../__models/model.users';
import { Roles } from '../__models/model.roles';
import { Hasroles } from '../__models/model.hasroles';
import { Cooperatives } from '../__models/model.cooperatives';
import { Extras } from '../__models/model.extras';
import { Hasmembers } from '../__models/model.hasmembers';
import { Categoriescooperatives } from '../__models/model.categscooperatives';
import { Banks } from '../__models/model.banks';
import { Categories } from '../__models/model.categories';
import { Souscategories } from '../__models/model.souscategories';
import { Produits } from '../__models/model.produits';
import { Unites } from '../__models/model.unitemesures';
import { Stocks } from '../__models/model.stocks';
import { Hasproducts } from '../__models/model.hasproducts';
import { Historiquesmembersstocks } from '../__models/model.histories';
import { Typelivraisons } from '../__models/model.typelivraison';
import { Credits } from '../__models/model.credits';
import { Configs } from '../__models/model.configs';
import { Pays } from '../__models/model.pays';
import { Emballages } from '../__models/model.emballages';
import { ZonesLivraison } from '../__models/model.zoneslivraison';
import { CATALOGUE, SAC_BANDE_ROUGE, caracteristiquesCatalogue, prixOffre } from './seed.catalogue';
import { seedCreditsCooperatives } from './seed.creditscooperatives';
import { seedDepensesMembres } from './seed.depensesmembres';
import { seedValorisationLivraisons } from './seed.valorisationlivraisons';
import { seedLivraisonsRecentes } from './seed.livraisonsrecentes';
import { hashPWD } from '../__helpers/helper.passwords';
import { fillphone } from '../__helpers/helper.fillphone';
import { randomLongNumber } from '../__helpers/helper.random';
import dotenv from 'dotenv';
import { ICooperative } from '../__enums/enum.interfacemodels';
import { Op } from 'sequelize';

// Helper to ensure phone numbers have +243 prefix (for display/env config)
const ensurePlus243 = (phone: string): string => {
    let formatted = phone.trim();
    formatted = formatted.replace(/[\s\-\(\)]/g, '');
    if (!formatted.startsWith('+243')) {
        if (formatted.startsWith('0')) {
            formatted = '+243' + formatted.substring(1);
        } else if (formatted.startsWith('243')) {
            formatted = '+' + formatted;
        } else {
            formatted = '+243' + formatted;
        }
    }
    return formatted;
};

// Helper to format phone for database storage (uses existing fillphone logic)
const formatPhoneForStorage = (phone: string): string => fillphone({ phone: ensurePlus243(phone) });

dotenv.config();

// Type for seed configuration
interface SeedUserConfig {
    nom: string;
    postnom: string;
    prenom: string;
    email: string;
    phone: string;
    password: string;
    roleIds: number[];
    isvalidated: number;
    sexe: 'M' | 'F';
    isCoopResponsable?: boolean;
}

interface SeedCoopConfig {
    cooperative: string;
    sigle: string;
    phone: string;
    email: string;
    adresse: string;
    num_enregistrement: string;
    description: string;
    isformel: number;
    id_responsable?: number;
    logo?: string;
    file: string;
    id_territoire?: number;
    id_province?: number;
    coordonnees_gps?: string;
    id_adjoint?: number;
    id_category?: number;
}

interface SeedCoopCategoryConfig {
    category: string;
    description: string;
}

interface SeedBankConfig {
    bank: string;
    email: string;
    phone: string;
    description: string;
    id_responsable: number;
    createdby?: number;
}

interface SeedUnityConfig {
    unity: string;
    description: string;
    equival_kgs: number;
}

interface SeedCategoryConfig {
    category: string;
    description: string;
}

interface SeedSousCategoryConfig {
    souscategory: string;
    id_category: number;
    description: string;
}

interface SeedProductConfig {
    produit: string;
    image: string;
    id_unity: number;
    id_category: number;
    id_souscategory?: number;
    description: string;
    tva: number;
    createdby?: number;
}

interface SeedMemberConfig {
    nom: string;
    postnom: string;
    prenom: string;
    email: string;
    phone: string;
    password: string;
    sexe: 'M' | 'F';
    date_naiss?: string;
    isvalidated: number;
    cooperativeId: number;
    // Member-specific fields
    marital_status?: string; // célibataire, marié, veuf, divorcé
    children_count?: number;
    main_crops?: string; // cultures principales
    farming_types?: string; // types de culture: Pluviale, Irrigation, etc.
}

interface SeedSupplyConfig {
    reference: string; // deterministic unique reference for idempotency
    cooperativeId: number;
    memberId: number;
    productId: number;
    unitId: number;
    categoryId: number;
    quantity: number;
    unitPrice: number;
    currency: string;
    dateProduction: string; // YYYY-MM-DD
    dateExpiration?: string;
    description: string;
    status: 'validated' | 'pending' | 'delivered'; // validation status
}

interface SeedDeliveryTypeConfig {
    type: string;
    description: string;
    lieux: string[]; // locations/areas - stored as JSON
    quantite: number;
    frais_livraison: number;
}

interface SeedSaleConfig {
    transaction: string; // deterministic unique reference for idempotency (VNT- or CMD-)
    cooperativeId: number;
    clientId: number; // customer user ID
    driverId: number; // delivery driver user ID
    productId: number;
    unitId: number;
    categoryId: number;
    quantity: number;
    unitPrice: number;
    totalPrice: number;
    currency: string;
    deliveryTypeId: number;
    paymentPhone: string;
    state: 0 | 1 | 2 | 3 | 4; // 0=non payé, 1=Annulé, 2=En cours, 3=Possibilité, 4=Livrée
    paymentStatus: 0 | 1 | 2; // 0=initiated, 1=success, 2=failed
    description: string;
    deliveryCode?: string; // 6-digit code for delivery validation
    createdAt: string; // YYYY-MM-DD HH:MM:SS
}

interface SeedCreditConfig {
    reference: string; // deterministic unique reference for idempotency (CRD- prefix)
    cooperativeId: number;
    memberId?: number; // optional - if null, it's a cooperative-level request
    userId: number; // creator user ID (member or coop admin)
    montant: number;
    currency: string; // CDF or USD
    motif: string; // purpose of credit
    periode_remboursement: number; // in months
    status: 0 | 1 | 2 | 3; // 0=en attente, 1=validée, 2=en examen, 3=rejetée
    createdAt: string; // YYYY-MM-DD HH:MM:SS
}

// Helper to ensure phone numbers have +243 prefix
const formatPhone = (phone: string): string => {
    let formatted = phone.trim();
    // Remove any spaces, dashes, or special characters
    formatted = formatted.replace(/[\s\-\(\)]/g, '');
    // If it doesn't start with +243, add it
    if (!formatted.startsWith('+243')) {
        // If it starts with 0, replace with +243
        if (formatted.startsWith('0')) {
            formatted = '+243' + formatted.substring(1);
        } else if (formatted.startsWith('243')) {
            formatted = '+' + formatted;
        } else {
            formatted = '+243' + formatted;
        }
    }
    return formatted;
};

// Helper to check if we're in development
const isDevelopment = process.env.NODE_ENV !== 'production';

// Logging helper
const logSeed = (message: string, data?: any) => {
    if (isDevelopment) {
        console.log(`[Startup Seed] ${message}`, data ? JSON.stringify(data, null, 2) : '');
    }
};

const logSeedError = (message: string, error: any) => {
    console.error(`[Startup Seed ERROR] ${message}`, error?.message || error);
    if (error?.errors) {
        console.error('[Startup Seed ERROR] Validation errors:', JSON.stringify(error.errors, null, 2));
    }
    if (error?.stack) {
        console.error('[Startup Seed ERROR] Stack:', error.stack);
    }
};

/**
 * Seed system configurations (idempotent)
 * Creates the Configs record with id=1 required for stock operations and price calculations
 */
async function seedConfigs(): Promise<void> {
    logSeed('Seeding system configurations...');

    const [config, created] = await Configs.findOrCreate({
        where: { id: 1 },
        defaults: {
            id: 1,
            taux_change: 2800, // USD to CDF exchange rate (approximate)
            commission_price: 0.05, // 5% commission
        },
    });

    if (created) {
        logSeed('✅ Created default system configuration', {
            taux_change: config.taux_change,
            commission_price: config.commission_price
        });
    } else {
        logSeed('✅ System configuration already exists', {
            taux_change: config.taux_change,
            commission_price: config.commission_price
        });
    }
}

/**
 * Seed Pays - République Démocratique du Congo (idempotent)
 * Ensures the RDC country exists for the geographical hierarchy
 */
async function seedPays(): Promise<void> {
    logSeed('Seeding Pays (RDC)...');

    const [pays, created] = await Pays.findOrCreate({
        where: { code: 'CD' },
        defaults: {
            code: 'CD',
            nom: 'République Démocratique du Congo',
            code_iso2: 'CD',
            code_iso3: 'COD',
        },
    });

    if (created) {
        logSeed('✅ Created Pays: République Démocratique du Congo (CD)');
    } else {
        logSeed('✅ Pays already exists: République Démocratique du Congo (CD)');
    }
}

/**
 * Idempotent startup seed routine
 * Runs after DB connection is established
 * Uses findOrCreate / upsert patterns to avoid duplicates
 */
export async function runStartupSeed(): Promise<void> {
    if (!isDevelopment) {
        logSeed('Skipping startup seed in production environment');
        return;
    }

    logSeed('Starting idempotent startup seed routine...');

    try {
        // Ensure DB connection
        await connect.authenticate();
        logSeed('Database connection verified');

        // 0. Seed System Configs (idempotent) - Must be first for stock/price calculations
        await seedConfigs();

        // 1. Seed Pays - République Démocratique du Congo (idempotent)
        await seedPays();

        // 2. Seed Cooperative Categories (idempotent)
        await seedCoopCategories();

        // 3. Seed Roles (idempotent)
        await seedRoles();

        // 3. Seed Cooperative (idempotent)
        const cooperative = await seedCooperative();

        // 4. Seed Users (idempotent)
        const users = await seedUsers(cooperative);

        // 5. Link cooperative to responsible user
        if (cooperative && users.coopAdmin) {
            await linkCooperativeToAdmin(cooperative.id, users.coopAdmin.id);
        }

        // 6. Create Hasmembers for coop admin
        if (cooperative && users.coopAdmin) {
            await seedHasmember(users.coopAdmin.id, cooperative.id);
        }

        // 7. Seed 10 Cooperatives across categories & formalization statuses
        await seedCooperatives();

        // 8. Seed 10 E-commerce Customer Accounts
        await seedEcommerceCustomers();

        // 9. Seed 10 Delivery Driver Accounts
        await seedDeliveryDrivers();

        // 10. Seed 10 Bank Accounts
        await seedBankAccounts();

        // 11. Seed Delivery Types (Typelivraisons)
        await seedDeliveryTypes();

        // 12. Seed Units of Measure (Unites)
        await seedUnites();

        // 13. Seed Agricultural Product Categories
        await seedProductCategories();

        // 13. Seed Agricultural Product Subcategories
        await seedProductSousCategories();

        // 14. Seed Agricultural Products with Images
        await seedEmballages();
        await seedProducts();
        await seedZonesLivraison();

        // 15. Seed 10 Members per Cooperative (110 members total for 11 cooperatives)
        await seedCooperativeMembers();

        // 16. Phase 5: Seed Agricultural Supplies / Productions (Approvisionnements / Productions agricoles)
        await seedSuppliesProductions();

        // 17. Phase 6: Seed Cooperative Sales (Ventes réalisées par plusieurs coopératives)
        await seedSales();

        // 17 bis. Livraisons récentes (2025-2026), valeur des livraisons de
        // démonstration, puis dépenses de production des membres calées sur
        // ces livraisons (cash flow par saison).
        await seedLivraisonsRecentes(logSeed);
        await seedValorisationLivraisons(logSeed);
        await seedDepensesMembres(logSeed);

        // 18. Phase 7: Seed Credit Requests (Demandes de crédit de plusieurs coopératives et de plusieurs membres)
        await seedCredits();

        // 18 bis. Demandes de crédit agricole des coopératives (dossier complet).
        await seedCreditsCooperatives(logSeed);

        // 19. Offres publiées sur le marché au prix du catalogue (idempotent).
        await seedPublicationCatalogue();

        logSeed('✅ Startup seed routine completed successfully');
    } catch (error) {
        logSeedError('Startup seed routine failed', error);
        // Don't throw - allow app to continue even if seed fails
        // This prevents crashes in existing valid setups
    }
}

/**
 * Seed cooperative categories (idempotent)
 */
async function seedCoopCategories(): Promise<void> {
    const categories: SeedCoopCategoryConfig[] = [
        {
            category: 'Petite coopérative (OP 2-100 membres)',
            description: 'Coopérative de petite taille avec 2 à 100 membres (OP)'
        },
        {
            category: 'Moyenne coopérative (UOP 101-1000 membres)',
            description: 'Coopérative de taille moyenne avec 101 à 1000 membres (UOP)'
        },
        {
            category: 'Grande coopérative (UOP 1001 et plus)',
            description: 'Grande coopérative avec 1001 membres et plus (UOP)'
        },
    ];

    for (const catData of categories) {
        const [category, created] = await Categoriescooperatives.findOrCreate({
            where: { category: catData.category },
            defaults: catData,
        });

        if (created) {
            logSeed(`Created cooperative category: ${category.category} (id: ${category.id})`);
        } else if (isDevelopment) {
            logSeed(`Cooperative category already exists: ${category.category} (id: ${category.id})`);
        }
    }
}

/**
 * Seed default roles (idempotent)
 */
async function seedRoles(): Promise<void> {
    const defaultRoles = [
        { id: 1, role: 'super_admin', description: 'Platform super administrator' },
        { id: 2, role: 'admin', description: 'Administrator' },
        { id: 3, role: 'manager', description: 'Manager' },
        { id: 4, role: 'agent', description: 'Agent / Livreur' },
        { id: 5, role: 'client', description: 'E-commerce client' },
        { id: 6, role: 'banque_partenaire', description: 'Responsable banque partenaire' },
        { id: 7, role: 'partenaire', description: 'Responsable autre partenaire (ONG, fournisseur, etc.)' },
        { id: 8, role: 'transporteur_partenaire', description: 'Responsable transporteur partenaire' },
        { id: 9, role: 'guichet_unique', description: 'Agent du Guichet unique (formalisation des coopératives)' },
        { id: 10, role: 'annonceur', description: 'Annonceur (parcelles et matériel agricole à vendre ou à louer)' },
        { id: 11, role: 'semencier', description: 'Semencier (semences et produits phytosanitaires)' },
    ];

    for (const roleData of defaultRoles) {
        const [role, created] = await Roles.findOrCreate({
            where: { id: roleData.id },
            defaults: roleData,
        });

        if (created) {
            logSeed(`Created role: ${role.role} (id: ${role.id})`);
        } else if (isDevelopment) {
            logSeed(`Role already exists: ${role.role} (id: ${role.id})`);
        }
    }
}

/**
 * Seed platform cooperative (idempotent)
 */
async function seedCooperative(): Promise<any> {
    // Get category IDs for linking
    const smallCat = await Categoriescooperatives.findOne({ where: { category: 'Petite coopérative (OP 2-100 membres)' } });
    const defaultCategoryId = smallCat?.id;

    const coopPhone = formatPhoneForStorage(process.env.SEED_COOP_PHONE || '+243810000105');

    const [coop, created] = await Cooperatives.findOrCreate({
        where: { sigle: process.env.SEED_COOP_SIGLE || 'KVG-PLAT' },
        defaults: {
            cooperative: process.env.SEED_COOP_NAME || 'Coopérative KivuGreen Platform',
            sigle: process.env.SEED_COOP_SIGLE || 'KVG-PLAT',
            phone: coopPhone,
            email: process.env.SEED_COOP_EMAIL || 'platform@kivugreen.cd',
            adresse: process.env.SEED_COOP_ADRESSE || 'Plateforme KivuGreen, Kinshasa',
            num_enregistrement: process.env.SEED_COOP_NUM_ENREG || 'RG-2024-PLAT-001',
            description: process.env.SEED_COOP_DESCRIPTION || 'Coopérative de la plateforme KivuGreen',
            isformel: 1,
            logo: "",
            file: "",
            id_territoire: undefined,
            id_province: undefined,
            coordonnees_gps: undefined,
            id_adjoint: undefined,
            id_responsable: undefined,
            id_category: defaultCategoryId,
        },
    });

    if (created) {
        logSeed(`Created cooperative: ${coop.cooperative} (id: ${coop.id}) with phone: ${coopPhone}`);
    } else if (isDevelopment) {
        logSeed(`Cooperative already exists: ${coop.cooperative} (id: ${coop.id})`);
    }

    return coop;
}

// Default seed configuration (configurable via env) - all phones with +243 prefix
const DEFAULT_SEED_USERS: SeedUserConfig[] = [
    {
        nom: process.env.SEED_PLATFORM_ADMIN_NOM || 'Platform',
        postnom: process.env.SEED_PLATFORM_ADMIN_POSTNOM || 'Admin',
        prenom: process.env.SEED_PLATFORM_ADMIN_PRENOM || 'Super',
        email: process.env.SEED_PLATFORM_ADMIN_EMAIL || 'platform-admin@kivugreen.cd',
        phone: ensurePlus243(process.env.SEED_PLATFORM_ADMIN_PHONE || '+243810000101'),
        password: process.env.SEED_PLATFORM_ADMIN_PASSWORD || 'PlatformAdmin2024!',
        roleIds: [1], // super_admin
        isvalidated: 1,
        sexe: 'M',
    },
    {
        nom: process.env.SEED_ECOMMERCE_CLIENT_NOM || 'Client',
        postnom: process.env.SEED_ECOMMERCE_CLIENT_POSTNOM || 'Ecommerce',
        prenom: process.env.SEED_ECOMMERCE_CLIENT_PRENOM || 'Test',
        email: process.env.SEED_ECOMMERCE_CLIENT_EMAIL || 'client@kivugreen.cd',
        phone: ensurePlus243(process.env.SEED_ECOMMERCE_CLIENT_PHONE || '+243810000102'),
        password: process.env.SEED_ECOMMERCE_CLIENT_PASSWORD || 'ClientEcom2024!',
        roleIds: [5], // client
        isvalidated: 1,
        sexe: 'M',
    },
    {
        nom: process.env.SEED_COOP_ADMIN_NOM || 'Coop',
        postnom: process.env.SEED_COOP_ADMIN_POSTNOM || 'Admin',
        prenom: process.env.SEED_COOP_ADMIN_PRENOM || 'Marie',
        email: process.env.SEED_COOP_ADMIN_EMAIL || 'coop-admin@kivugreen.cd',
        phone: ensurePlus243(process.env.SEED_COOP_ADMIN_PHONE || '+243810000103'),
        password: process.env.SEED_COOP_ADMIN_PASSWORD || 'CoopAdmin2024!',
        roleIds: [1, 3], // super_admin + manager
        isvalidated: 1,
        sexe: 'F',
    },
    {
        nom: process.env.SEED_LIVREUR_NOM || 'Livreur',
        postnom: process.env.SEED_LIVREUR_POSTNOM || 'Test',
        prenom: process.env.SEED_LIVREUR_PRENOM || 'Pierre',
        email: process.env.SEED_LIVREUR_EMAIL || 'livreur@kivugreen.cd',
        phone: ensurePlus243(process.env.SEED_LIVREUR_PHONE || '+243810000104'),
        password: process.env.SEED_LIVREUR_PASSWORD || 'Livreur2024!',
        roleIds: [4], // agent (livreur role)
        isvalidated: 1,
        sexe: 'M',
    },
];

/**
 * Seed default users (idempotent)
 */
async function seedUsers(cooperative: any): Promise<{
    platformAdmin: any;
    ecommerceClient: any;
    coopAdmin: any;
    livreur: any;
}> {
    const coopId: number | null = cooperative?.id ?? null;
    const results: any = {};

    for (const userConfig of DEFAULT_SEED_USERS) {
        // Use fillphone for storage format (matches login controller)
        const storagePhone = formatPhoneForStorage(userConfig.phone);
        const hashedPassword = await hashPWD({ plaintext: userConfig.password });

        // Prepare user data (no idcooperative - cooperative membership is via Hasmembers)
        const userData = {
            nom: userConfig.nom,
            postnom: userConfig.postnom,
            prenom: userConfig.prenom,
            email: userConfig.email,
            phone: storagePhone,
            password: hashedPassword,
            isvalidated: userConfig.isvalidated,
            uuid: `seed-${userConfig.roleIds[0]}-${Date.now()}`,
            sexe: userConfig.sexe,
        };

        // Find user by email first (since email is also unique), then by phone
        let user = await Users.findOne({ where: { email: userConfig.email } });
        let created = false;

        if (!user) {
            user = await Users.findOne({ where: { phone: storagePhone } });
        }

        if (!user) {
            // Create new user
            user = await Users.create(userData);
            created = true;
            logSeed(`Created user: ${userConfig.email} (${storagePhone})`);
        } else {
            logSeed(`User already exists: ${userConfig.email} (${storagePhone})`);
            // Update password and phone if needed (for dev convenience)
            if (isDevelopment) {
                const updates: any = {};
                if (user.password !== hashedPassword) {
                    updates.password = hashedPassword;
                }
                if (user.phone !== storagePhone) {
                    updates.phone = storagePhone;
                }
                if (Object.keys(updates).length > 0) {
                    try {
                        await user.update(updates);
                        logSeed(`Updated user: ${userConfig.email}`);
                    } catch (updateError: any) {
                        // If phone update fails due to unique constraint, just update password
                        if (updateError.name === 'SequelizeUniqueConstraintError' && updates.phone) {
                            delete updates.phone;
                            await user.update(updates);
                            logSeed(`Updated user password only (phone conflict): ${userConfig.email}`);
                        } else {
                            throw updateError;
                        }
                    }
                }
            }
        }

        const userId: number = user.id!;

        // Assign roles (idempotent)
        for (let i = 0; i < userConfig.roleIds.length; i++) {
            const rid: number = userConfig.roleIds[i]!;
            const whereClause = { TblEcomUserId: userId, TblEcomRoleId: rid };
            const defaultsClause = { TblEcomUserId: userId, TblEcomRoleId: rid };
            await Hasroles.findOrCreate({
                where: whereClause,
                defaults: defaultsClause,
            });
        }

        // Create Extras record (idempotent)
        await Extras.findOrCreate({
            where: { id_user: user.id },
            defaults: {
                id_user: user.id,
                verification: '123456',
                lastlogin: undefined,
            },
        });

        // Store references for later linking
        if (userConfig.roleIds.includes(1) && userConfig.email === DEFAULT_SEED_USERS[0].email) {
            results.platformAdmin = user;
        } else if (userConfig.roleIds.includes(5) && userConfig.email === DEFAULT_SEED_USERS[1].email) {
            results.ecommerceClient = user;
        } else if (userConfig.roleIds.includes(1) && userConfig.email === DEFAULT_SEED_USERS[2].email) {
            results.coopAdmin = user;
        } else if (userConfig.roleIds.includes(4) && userConfig.email === DEFAULT_SEED_USERS[3].email) {
            results.livreur = user;
        }
    }

    // Log credentials in development mode for easy testing
    if (isDevelopment) {
        console.log('\n===========================================');
        console.log('🔐 SEEDED ACCOUNT CREDENTIALS (DEV MODE)');
        console.log('===========================================');
        DEFAULT_SEED_USERS.forEach((user, index) => {
            const roles = user.roleIds.map(r => {
                const roleNames: Record<number, string> = { 1: 'super_admin', 2: 'admin', 3: 'manager', 4: 'agent', 5: 'client' };
                return roleNames[r] || `role_${r}`;
            }).join(', ');
            console.log(`\n${index + 1}. ${user.prenom} ${user.nom} (${roles})`);
            console.log(`   Email: ${user.email}`);
            console.log(`   Phone: ${formatPhone(user.phone)}`);
            console.log(`   Password: ${user.password}`);
        });
        // Log cooperative credentials
        console.log(`\n5. Cooperative Account`);
        console.log(`   Name: ${process.env.SEED_COOP_NAME || 'Coopérative KivuGreen Platform'}`);
        console.log(`   Sigle: ${process.env.SEED_COOP_SIGLE || 'KVG-PLAT'}`);
        console.log(`   Email: ${process.env.SEED_COOP_EMAIL || 'platform@kivugreen.cd'}`);
        console.log(`   Phone: ${formatPhone(process.env.SEED_COOP_PHONE || '+243810000105')}`);
        console.log('\n===========================================\n');
    }

    return results;
}

/**
 * Seed 10 cooperatives across all 3 categories and formalization statuses
 */
async function seedCooperatives(): Promise<void> {
    logSeed('Seeding 10 cooperatives across categories and formalization statuses...');

    // Get all categories
    const categories = await Categoriescooperatives.findAll();
    const categoryMap = new Map(categories.map(c => [c.category, c.id]));

    const smallCatId = categoryMap.get('Petite coopérative (OP 2-100 membres)');
    const mediumCatId = categoryMap.get('Moyenne coopérative (UOP 101-1000 membres)');
    const largeCatId = categoryMap.get('Grande coopérative (UOP 1001 et plus)');

    // 5 Formelle (isformel=1), 5 Informelle (isformel=0)
    // Distributed across 3 categories
    const cooperatives: SeedCoopConfig[] = [
        // Petite - Formelle (2)
        {
            cooperative: 'Coopérative Agricole Kivu Nord',
            sigle: 'CAKN',
            phone: formatPhoneForStorage('+243810000201'),
            email: 'cakn@kivugreen.cd',
            adresse: 'Beni, Nord-Kivu',
            num_enregistrement: 'RG-2024-CAKN-001',
            description: 'Coopérative agricole de Beni - café et cacao',
            isformel: 1,
            id_category: smallCatId,
            file: '',
            logo: '',
        },
        {
            cooperative: 'Union Paysanne de Rutshuru',
            sigle: 'UPR',
            phone: formatPhoneForStorage('+243810000202'),
            email: 'upr@kivugreen.cd',
            adresse: 'Rutshuru, Nord-Kivu',
            num_enregistrement: 'RG-2024-UPR-002',
            description: 'Union paysanne produisant maïs et haricots',
            isformel: 1,
            id_category: smallCatId,
            file: '',
            logo: '',
        },
        // Moyenne - Formelle (2)
        {
            cooperative: 'Coopérative Café Kivu Central',
            sigle: 'CCKC',
            phone: formatPhoneForStorage('+243810000203'),
            email: 'cckc@kivugreen.cd',
            adresse: 'Goma, Nord-Kivu',
            num_enregistrement: 'RG-2024-CCKC-003',
            description: 'Coopérative caféière exportatrice',
            isformel: 1,
            id_category: mediumCatId,
            file: '',
            logo: '',
        },
        {
            cooperative: 'Fédération des Producteurs de l\'Est',
            sigle: 'FPE',
            phone: formatPhoneForStorage('+243810000204'),
            email: 'fpe@kivugreen.cd',
            adresse: 'Butembo, Nord-Kivu',
            num_enregistrement: 'RG-2024-FPE-004',
            description: 'Fédération regroupant plusieurs UOP',
            isformel: 1,
            id_category: mediumCatId,
            file: '',
            logo: '',
        },
        // Grande - Formelle (1)
        {
            cooperative: 'Coopérative Géante KivuGreen Export',
            sigle: 'CGKE',
            phone: formatPhoneForStorage('+243810000205'),
            email: 'cgke@kivugreen.cd',
            adresse: 'Kinshasa, Gombe',
            num_enregistrement: 'RG-2024-CGKE-005',
            description: 'Grande coopérative d\'exportation multi-produits',
            isformel: 1,
            id_category: largeCatId,
            file: '',
            logo: '',
        },
        // Petite - Informelle (2)
        {
            cooperative: 'Groupement Paysan de Masisi',
            sigle: 'GPM',
            phone: formatPhoneForStorage('+243810000206'),
            email: 'gpm@kivugreen.cd',
            adresse: 'Masisi, Nord-Kivu',
            num_enregistrement: 'INF-2024-GPM-001',
            description: 'Groupement informel de petits producteurs',
            isformel: 0,
            id_category: smallCatId,
            file: '',
            logo: '',
        },
        {
            cooperative: 'Association des Cultivateurs de Walikale',
            sigle: 'ACW',
            phone: formatPhoneForStorage('+243810000207'),
            email: 'acw@kivugreen.cd',
            adresse: 'Walikale, Nord-Kivu',
            num_enregistrement: 'INF-2024-ACW-002',
            description: 'Association informelle pour l\'entraide agricole',
            isformel: 0,
            id_category: smallCatId,
            file: '',
            logo: '',
        },
        // Moyenne - Informelle (2)
        {
            cooperative: 'Collectif Agricole du Sud-Kivu',
            sigle: 'CAS',
            phone: formatPhoneForStorage('+243810000208'),
            email: 'cas@kivugreen.cd',
            adresse: 'Bukavu, Sud-Kivu',
            num_enregistrement: 'INF-2024-CAS-003',
            description: 'Collectif informel de producteurs du Sud-Kivu',
            isformel: 0,
            id_category: mediumCatId,
            file: '',
            logo: '',
        },
        {
            cooperative: 'Réseau Producteurs Maniema',
            sigle: 'RPM',
            phone: formatPhoneForStorage('+243810000209'),
            email: 'rpm@kivugreen.cd',
            adresse: 'Kindu, Maniema',
            num_enregistrement: 'INF-2024-RPM-004',
            description: 'Réseau informel de producteurs de Maniema',
            isformel: 0,
            id_category: mediumCatId,
            file: '',
            logo: '',
        },
        // Grande - Informelle (1)
        {
            cooperative: 'Grande Alliance Paysanne Informelle',
            sigle: 'GAPI',
            phone: formatPhoneForStorage('+243810000210'),
            email: 'gapi@kivugreen.cd',
            adresse: 'Kisangani, Tshopo',
            num_enregistrement: 'INF-2024-GAPI-005',
            description: 'Grande alliance informelle inter-provinciale',
            isformel: 0,
            id_category: largeCatId,
            file: '',
            logo: '',
        },
    ];

    for (const coopData of cooperatives) {
        // Use sigle + cooperative as unique constraint (per model indexes)
        const [coop, created] = await Cooperatives.findOrCreate({
            where: {
                sigle: coopData.sigle,
                cooperative: coopData.cooperative
            },
            defaults: coopData,
        });

        if (created) {
            logSeed(`Created cooperative: ${coop.cooperative} (${coop.sigle}) - ${coop.isformel ? 'Formelle' : 'Informelle'} - Cat: ${coop.id_category}`);
        } else if (isDevelopment) {
            logSeed(`Cooperative already exists: ${coop.cooperative} (${coop.sigle})`);
        }
    }
}

/**
 * Seed 10 E-commerce Customer Accounts with various validation states
 */
async function seedEcommerceCustomers(): Promise<void> {
    logSeed('Seeding 10 e-commerce customer accounts...');

    const clientPassword = process.env.SEED_CLIENTS_PASSWORD || 'ClientEcom2024!';
    const hashedPassword = await hashPWD({ plaintext: clientPassword });

    // isvalidated states: 0=unverified/pending, 1=verified/active, 2=suspended, 3=blocked
    const customers = [
        // Active/Verified (isvalidated=1)
        { nom: 'Client', postnom: 'Actif', prenom: 'Un', email: 'client1@kivugreen.cd', phone: ensurePlus243('+243810000301'), isvalidated: 1, sexe: 'M' as const },
        { nom: 'Client', postnom: 'Actif', prenom: 'Deux', email: 'client2@kivugreen.cd', phone: ensurePlus243('+243810000302'), isvalidated: 1, sexe: 'F' as const },
        { nom: 'Client', postnom: 'Actif', prenom: 'Trois', email: 'client3@kivugreen.cd', phone: ensurePlus243('+243810000303'), isvalidated: 1, sexe: 'M' as const },
        // Pending/Unverified (isvalidated=0)
        { nom: 'Client', postnom: 'EnAttente', prenom: 'Quatre', email: 'client4@kivugreen.cd', phone: ensurePlus243('+243810000304'), isvalidated: 0, sexe: 'F' as const },
        { nom: 'Client', postnom: 'EnAttente', prenom: 'Cinq', email: 'client5@kivugreen.cd', phone: ensurePlus243('+243810000305'), isvalidated: 0, sexe: 'M' as const },
        // Verified but different state indicator
        { nom: 'Client', postnom: 'Verifie', prenom: 'Six', email: 'client6@kivugreen.cd', phone: ensurePlus243('+243810000306'), isvalidated: 1, sexe: 'F' as const },
        { nom: 'Client', postnom: 'Verifie', prenom: 'Sept', email: 'client7@kivugreen.cd', phone: ensurePlus243('+243810000307'), isvalidated: 1, sexe: 'M' as const },
        // Suspended (isvalidated=2)
        { nom: 'Client', postnom: 'Suspendu', prenom: 'Huit', email: 'client8@kivugreen.cd', phone: ensurePlus243('+243810000308'), isvalidated: 2, sexe: 'F' as const },
        // Blocked (isvalidated=3)
        { nom: 'Client', postnom: 'Bloque', prenom: 'Neuf', email: 'client9@kivugreen.cd', phone: ensurePlus243('+243810000309'), isvalidated: 3, sexe: 'M' as const },
        // Another active
        { nom: 'Client', postnom: 'Actif', prenom: 'Dix', email: 'client10@kivugreen.cd', phone: ensurePlus243('+243810000310'), isvalidated: 1, sexe: 'F' as const },
    ];

    for (let i = 0; i < customers.length; i++) {
        const cust = customers[i];
        const storagePhone = formatPhoneForStorage(cust.phone);

        let user = await Users.findOne({ where: { email: cust.email } });
        let created = false;

        if (!user) {
            user = await Users.findOne({ where: { phone: storagePhone } });
        }

        if (!user) {
            user = await Users.create({
                nom: cust.nom,
                postnom: cust.postnom,
                prenom: cust.prenom,
                email: cust.email,
                phone: storagePhone,
                password: hashedPassword,
                isvalidated: cust.isvalidated,
                uuid: `seed-client-${i + 1}-${Date.now()}`,
                sexe: cust.sexe,
            });
            created = true;
            logSeed(`Created e-commerce client: ${cust.email} (${cust.isvalidated === 1 ? 'Active' : cust.isvalidated === 0 ? 'Pending' : cust.isvalidated === 2 ? 'Suspended' : 'Blocked'})`);
        } else {
            logSeed(`E-commerce client already exists: ${cust.email}`);
            if (isDevelopment) {
                const updates: any = {};
                if (user.password !== hashedPassword) updates.password = hashedPassword;
                if (user.phone !== storagePhone) updates.phone = storagePhone;
                if (Object.keys(updates).length > 0) {
                    try {
                        await user.update(updates);
                    } catch (updateError: any) {
                        if (updateError.name === 'SequelizeUniqueConstraintError' && updates.phone) {
                            delete updates.phone;
                            await user.update(updates);
                        }
                    }
                }
            }
        }

        const userId: number = user.id!;

        // Assign client role (idempotent)
        await Hasroles.findOrCreate({
            where: { TblEcomUserId: userId, TblEcomRoleId: 5 },
            defaults: { TblEcomUserId: userId, TblEcomRoleId: 5 },
        });

        // Create Extras record
        await Extras.findOrCreate({
            where: { id_user: user.id },
            defaults: { id_user: user.id, verification: '123456', lastlogin: undefined },
        });
    }

    if (isDevelopment) {
        console.log('\n===========================================');
        console.log('🛒 E-COMMERCE CLIENT CREDENTIALS (DEV MODE)');
        console.log('===========================================');
        customers.forEach((cust, index) => {
            const state = cust.isvalidated === 1 ? 'Active' : cust.isvalidated === 0 ? 'Pending/Unverified' : cust.isvalidated === 2 ? 'Suspended' : 'Blocked';
            console.log(`${index + 1}. ${cust.prenom} ${cust.nom} [${state}]`);
            console.log(`   Email: ${cust.email}`);
            console.log(`   Phone: ${formatPhone(cust.phone)}`);
            console.log(`   Password: ${clientPassword}`);
        });
        console.log('===========================================\n');
    }
}

/**
 * Seed 10 Delivery Driver (Agent/Livreur) Accounts with various states
 */
async function seedDeliveryDrivers(): Promise<void> {
    logSeed('Seeding 10 delivery driver (livreur) accounts...');

    const driverPassword = process.env.SEED_LIVREURS_PASSWORD || 'Livreur2024!';
    const hashedPassword = await hashPWD({ plaintext: driverPassword });

    // isvalidated states for drivers: 0=pending, 1=active/available, 2=busy/on-delivery, 3=suspended, 4=inactive/offline
    const drivers = [
        // Active/Available (isvalidated=1)
        { nom: 'Livreur', postnom: 'Dispo', prenom: 'Un', email: 'livreur1@kivugreen.cd', phone: ensurePlus243('+243810000401'), isvalidated: 1, sexe: 'M' as const },
        { nom: 'Livreur', postnom: 'Dispo', prenom: 'Deux', email: 'livreur2@kivugreen.cd', phone: ensurePlus243('+243810000402'), isvalidated: 1, sexe: 'M' as const },
        { nom: 'Livreur', postnom: 'Dispo', prenom: 'Trois', email: 'livreur3@kivugreen.cd', phone: ensurePlus243('+243810000403'), isvalidated: 1, sexe: 'F' as const },
        // Pending approval (isvalidated=0)
        { nom: 'Livreur', postnom: 'EnAttente', prenom: 'Quatre', email: 'livreur4@kivugreen.cd', phone: ensurePlus243('+243810000404'), isvalidated: 0, sexe: 'M' as const },
        { nom: 'Livreur', postnom: 'EnAttente', prenom: 'Cinq', email: 'livreur5@kivugreen.cd', phone: ensurePlus243('+243810000405'), isvalidated: 0, sexe: 'F' as const },
        // On delivery/busy (isvalidated=2)
        { nom: 'Livreur', postnom: 'EnCours', prenom: 'Six', email: 'livreur6@kivugreen.cd', phone: ensurePlus243('+243810000406'), isvalidated: 2, sexe: 'M' as const },
        { nom: 'Livreur', postnom: 'EnCours', prenom: 'Sept', email: 'livreur7@kivugreen.cd', phone: ensurePlus243('+243810000407'), isvalidated: 2, sexe: 'F' as const },
        // Suspended (isvalidated=3)
        { nom: 'Livreur', postnom: 'Suspendu', prenom: 'Huit', email: 'livreur8@kivugreen.cd', phone: ensurePlus243('+243810000408'), isvalidated: 3, sexe: 'M' as const },
        // Inactive/Offline (isvalidated=4)
        { nom: 'Livreur', postnom: 'Inactif', prenom: 'Neuf', email: 'livreur9@kivugreen.cd', phone: ensurePlus243('+243810000409'), isvalidated: 4, sexe: 'F' as const },
        // Another active
        { nom: 'Livreur', postnom: 'Dispo', prenom: 'Dix', email: 'livreur10@kivugreen.cd', phone: ensurePlus243('+243810000410'), isvalidated: 1, sexe: 'M' as const },
    ];

    for (let i = 0; i < drivers.length; i++) {
        const drv = drivers[i];
        const storagePhone = formatPhoneForStorage(drv.phone);

        let user = await Users.findOne({ where: { email: drv.email } });
        let created = false;

        if (!user) {
            user = await Users.findOne({ where: { phone: storagePhone } });
        }

        if (!user) {
            user = await Users.create({
                nom: drv.nom,
                postnom: drv.postnom,
                prenom: drv.prenom,
                email: drv.email,
                phone: storagePhone,
                password: hashedPassword,
                isvalidated: drv.isvalidated,
                uuid: `seed-driver-${i + 1}-${Date.now()}`,
                sexe: drv.sexe,
            });
            created = true;
            const stateLabel = drv.isvalidated === 1 ? 'Active/Available' : drv.isvalidated === 0 ? 'Pending' : drv.isvalidated === 2 ? 'On Delivery' : drv.isvalidated === 3 ? 'Suspended' : 'Inactive';
            logSeed(`Created delivery driver: ${drv.email} (${stateLabel})`);
        } else {
            logSeed(`Delivery driver already exists: ${drv.email}`);
            if (isDevelopment) {
                const updates: any = {};
                if (user.password !== hashedPassword) updates.password = hashedPassword;
                if (user.phone !== storagePhone) updates.phone = storagePhone;
                if (Object.keys(updates).length > 0) {
                    try {
                        await user.update(updates);
                    } catch (updateError: any) {
                        if (updateError.name === 'SequelizeUniqueConstraintError' && updates.phone) {
                            delete updates.phone;
                            await user.update(updates);
                        }
                    }
                }
            }
        }

        const userId: number = user.id!;

        // Assign agent role (idempotent)
        await Hasroles.findOrCreate({
            where: { TblEcomUserId: userId, TblEcomRoleId: 4 },
            defaults: { TblEcomUserId: userId, TblEcomRoleId: 4 },
        });

        // Create Extras record
        await Extras.findOrCreate({
            where: { id_user: user.id },
            defaults: { id_user: user.id, verification: '123456', lastlogin: undefined },
        });
    }

    if (isDevelopment) {
        console.log('\n===========================================');
        console.log('🚚 DELIVERY DRIVER CREDENTIALS (DEV MODE)');
        console.log('===========================================');
        drivers.forEach((drv, index) => {
            const state = drv.isvalidated === 1 ? 'Active/Available' : drv.isvalidated === 0 ? 'Pending' : drv.isvalidated === 2 ? 'On Delivery' : drv.isvalidated === 3 ? 'Suspended' : 'Inactive/Offline';
            console.log(`${index + 1}. ${drv.prenom} ${drv.nom} [${state}]`);
            console.log(`   Email: ${drv.email}`);
            console.log(`   Phone: ${formatPhone(drv.phone)}`);
            console.log(`   Password: ${driverPassword}`);
        });
        console.log('===========================================\n');
    }
}

/**
 * Seed 10 Bank Accounts across various states
 * Banks model has unique constraints on: email, phone, bank name
 * id_responsable references Users table (foreign key)
 */
async function seedBankAccounts(): Promise<void> {
    logSeed('Seeding 10 bank accounts...');

    // Get some users to link as responsables (must be valid user IDs)
    const users = await Users.findAll({ limit: 5 });

    const banks: SeedBankConfig[] = [
        // Active/Verified banks (normal operation)
        {
            bank: 'Rawbank',
            email: 'rawbank@kivugreen.cd',
            phone: formatPhoneForStorage('+243810000501'),
            description: 'Rawbank - Banque principale RDC',
            id_responsable: users[0]?.id ?? 1,
            createdby: users[0]?.id,
        },
        {
            bank: 'Banque Commerciale du Congo (BCDC)',
            email: 'bcdc@kivugreen.cd',
            phone: formatPhoneForStorage('+243810000502'),
            description: 'BCDC - Grande banque commerciale',
            id_responsable: users[1]?.id ?? 1,
            createdby: users[1]?.id,
        },
        {
            bank: 'Equity Bank Congo',
            email: 'equity@kivugreen.cd',
            phone: formatPhoneForStorage('+243810000503'),
            description: 'Equity Bank - Services bancaires inclusifs',
            id_responsable: users[2]?.id ?? 1,
            createdby: users[2]?.id,
        },
        {
            bank: 'Standard Bank RDC',
            email: 'standard@kivugreen.cd',
            phone: formatPhoneForStorage('+243810000504'),
            description: 'Standard Bank - Banque internationale',
            id_responsable: users[3]?.id ?? 1,
            createdby: users[3]?.id,
        },
        {
            bank: 'Banque Postale du Congo',
            email: 'postale@kivugreen.cd',
            phone: formatPhoneForStorage('+243810000505'),
            description: 'Banque Postale - Services postaux et bancaires',
            id_responsable: users[4]?.id ?? 1,
            createdby: users[4]?.id,
        },
        // Pending verification banks
        {
            bank: 'AfriLand First Bank',
            email: 'afriland@kivugreen.cd',
            phone: formatPhoneForStorage('+243810000506'),
            description: 'AfriLand First Bank - En attente validation',
            id_responsable: users[0]?.id ?? 1,
            createdby: users[0]?.id,
        },
        {
            bank: 'Banque de l\'Habitat du Congo (BHC)',
            email: 'bhc@kivugreen.cd',
            phone: formatPhoneForStorage('+243810000507'),
            description: 'BHC - Banque habitat, pending',
            id_responsable: users[1]?.id ?? 1,
            createdby: users[1]?.id,
        },
        // Suspended/Inactive banks
        {
            bank: 'Banque Centrale du Congo (BCC) - Test',
            email: 'bcc-test@kivugreen.cd',
            phone: formatPhoneForStorage('+243810000508'),
            description: 'BCC Test - Suspendu pour tests',
            id_responsable: users[2]?.id ?? 1,
            createdby: users[2]?.id,
        },
        {
            bank: 'Citibank RDC - Legacy',
            email: 'citi-legacy@kivugreen.cd',
            phone: formatPhoneForStorage('+243810000509'),
            description: 'Citibank Legacy - Compte inactif',
            id_responsable: users[3]?.id ?? 1,
            createdby: users[3]?.id,
        },
        // Another active bank
        {
            bank: 'Société Générale Congo',
            email: 'sogec@kivugreen.cd',
            phone: formatPhoneForStorage('+243810000510'),
            description: 'Société Générale - Banque active',
            id_responsable: users[4]?.id ?? 1,
            createdby: users[4]?.id,
        },
    ];

    for (let i = 0; i < banks.length; i++) {
        const bankData = banks[i];

        // Banks has unique constraints on email, phone, AND bank name
        // So we need to check all three
        let bank = await Banks.findOne({ where: { email: bankData.email } });
        if (!bank) bank = await Banks.findOne({ where: { phone: bankData.phone } });
        if (!bank) bank = await Banks.findOne({ where: { bank: bankData.bank } });

        let created = false;
        if (!bank) {
            // Only include id_responsable and createdby if they have valid values
            const createData: any = {
                bank: bankData.bank,
                email: bankData.email,
                phone: bankData.phone,
                description: bankData.description,
            };
            if (bankData.id_responsable) {
                createData.id_responsable = bankData.id_responsable;
            }
            if (bankData.createdby) {
                createData.createdby = bankData.createdby;
            }

            bank = await Banks.create(createData);
            created = true;
            logSeed(`Created bank: ${bankData.bank} (${bankData.email})`);
        } else {
            logSeed(`Bank already exists: ${bankData.bank} (${bankData.email})`);
        }
    }

    if (isDevelopment) {
        console.log('\n===========================================');
        console.log('🏦 BANK ACCOUNTS (DEV MODE)');
        console.log('===========================================');
        banks.forEach((bank, index) => {
            console.log(`${index + 1}. ${bank.bank}`);
            console.log(`   Email: ${bank.email}`);
            console.log(`   Phone: ${formatPhone(bank.phone)}`);
            console.log(`   Responsable ID: ${bank.id_responsable}`);
        });
        console.log('===========================================\n');
    }
}

/**
 * Seed Delivery Types (Typelivraisons)
 */
async function seedDeliveryTypes(): Promise<void> {
    logSeed('Seeding delivery types...');

    const deliveryTypes: SeedDeliveryTypeConfig[] = [
        {
            type: 'Livraison Standard',
            description: 'Livraison standard à domicile ou point de retrait',
            lieux: ['Goma', 'Bukavu', 'Beni', 'Butembo', 'Kinshasa', 'Lubumbashi', 'Kisangani'],
            quantite: 1,
            frais_livraison: 5000,
        },
        {
            type: 'Livraison Express',
            description: 'Livraison express sous 24h dans les grandes villes',
            lieux: ['Goma', 'Bukavu', 'Kinshasa', 'Lubumbashi'],
            quantite: 1,
            frais_livraison: 15000,
        },
        {
            type: 'Livraison Groupe',
            description: 'Livraison groupée pour plusieurs clients même zone',
            lieux: ['Goma', 'Bukavu', 'Beni', 'Butembo', 'Kinshasa', 'Lubumbashi', 'Kisangani', 'Kindu', 'Kisangani'],
            quantite: 5,
            frais_livraison: 3000,
        },
        {
            type: 'Livraison Coopérative',
            description: 'Livraison directe depuis la coopérative productrice',
            lieux: ['Beni', 'Rutshuru', 'Goma', 'Butembo', 'Walikale', 'Masisi', 'Bukavu', 'Kindu', 'Kisangani'],
            quantite: 10,
            frais_livraison: 8000,
        },
        {
            type: 'Retrait Magasin',
            description: 'Retrait gratuit au point de vente ou entrepôt',
            lieux: ['Goma - Entrepôt Central', 'Bukavu - Dépôt', 'Beni - Siège', 'Kinshasa - Showroom'],
            quantite: 1,
            frais_livraison: 0,
        },
        {
            type: 'Livraison Poids Lourd',
            description: 'Livraison gros volumes par camion (sacs, tonnes)',
            lieux: ['Kinshasa', 'Lubumbashi', 'Matadi', 'Kisangani', 'Goma', 'Bukavu'],
            quantite: 100,
            frais_livraison: 25000,
        },
    ];

    for (const dtData of deliveryTypes) {
        // Use type + description as unique identifier for idempotency
        const [deliveryType, created] = await Typelivraisons.findOrCreate({
            where: { type: dtData.type, description: dtData.description },
            defaults: {
                type: dtData.type,
                description: dtData.description,
                lieux: dtData.lieux as any,
                quantite: dtData.quantite,
                frais_livraison: dtData.frais_livraison,
            },
        });

        if (created) {
            logSeed(`Created delivery type: ${deliveryType.type} (${deliveryType.frais_livraison} CDF)`);
        } else if (isDevelopment) {
            logSeed(`Delivery type already exists: ${deliveryType.type}`);
        }
    }
}

/**
 * Seed Units of Measure (Unites)
 */
async function seedUnites(): Promise<void> {
    logSeed('Seeding units of measure...');

    const unites: SeedUnityConfig[] = [
        { unity: 'kg', description: 'Kilogramme', equival_kgs: 1 },
        { unity: 'g', description: 'Gramme', equival_kgs: 0.001 },
        { unity: 't', description: 'Tonne', equival_kgs: 1000 },
        { unity: 'sac', description: 'Sac (50kg)', equival_kgs: 50 },
        { unity: 'sac_100', description: 'Sac (100kg)', equival_kgs: 100 },
        { unity: 'litre', description: 'Litre', equival_kgs: 1 },
        { unity: 'ml', description: 'Millilitre', equival_kgs: 0.001 },
        { unity: 'piece', description: 'Pièce', equival_kgs: 1 },
        { unity: 'dizaine', description: 'Dizaine (10 pièces)', equival_kgs: 10 },
        { unity: 'centaine', description: 'Centaine (100 pièces)', equival_kgs: 100 },
    ];

    for (const unityData of unites) {
        const [unity, created] = await Unites.findOrCreate({
            where: { unity: unityData.unity },
            defaults: unityData,
        });

        if (created) {
            logSeed(`Created unit: ${unity.unity} (${unity.equival_kgs} kg equiv)`);
        } else if (isDevelopment) {
            logSeed(`Unit already exists: ${unity.unity}`);
        }
    }
}

/**
 * Seed Agricultural Product Categories (Categories)
 */
async function seedProductCategories(): Promise<void> {
    logSeed('Seeding agricultural product categories...');

    const categories: SeedCategoryConfig[] = [
        {
            category: 'Céréales',
            description: 'Maïs, Riz, Sorgho, Blé, Mil, Fonio'
        },
        {
            category: 'Légumineuses & Oléagineux',
            description: 'Haricot, Soja, Arachide, Niébé, Lentille, Pois chiche'
        },
        {
            category: 'Tubercules & Racines',
            description: 'Manioc, Pomme de terre, Patate douce, Igname, Taro, Carotte'
        },
        {
            category: 'Fruits',
            description: 'Banane, Ananas, Mangue, Avocat, Papaye, Agrumes, Fruit de la passion'
        },
        {
            category: 'Légumes & Maraîchage',
            description: 'Tomate, Chou, Oignon, Amarante (Lengalenga), Courge, Poivron, Aubergine, Concombre'
        },
        {
            category: 'Cultures de rente & Café/Cacao',
            description: 'Café Arabica, Café Robusta, Cacao, Thé, Vanille, Quinquina, Coton'
        },
        {
            category: 'Épices & Condiments',
            description: 'Gingembre, Piment, Ail, Curcuma, Cannelle, Clou de girofle, Poivre'
        },
        {
            category: 'Produits transformés & Farines',
            description: 'Farine de manioc, Farine de maïs, Huile de palme, Miel, Confitures, Jus de fruits'
        },
    ];

    for (const catData of categories) {
        const [category, created] = await Categories.findOrCreate({
            where: { category: catData.category },
            defaults: catData,
        });

        if (created) {
            logSeed(`Created product category: ${category.category} (id: ${category.id})`);
        } else if (isDevelopment) {
            logSeed(`Product category already exists: ${category.category} (id: ${category.id})`);
        }
    }
}

/**
 * Seed Agricultural Product Subcategories (Souscategories)
 */
async function seedProductSousCategories(): Promise<void> {
    logSeed('Seeding agricultural product subcategories...');

    // Get category IDs
    const categories = await Categories.findAll();
    const categoryMap = new Map(categories.map(c => [c.category, c.id]));

    const cerealesId = categoryMap.get('Céréales');
    const legumineusesId = categoryMap.get('Légumineuses & Oléagineux');
    const tuberculesId = categoryMap.get('Tubercules & Racines');
    const fruitsId = categoryMap.get('Fruits');
    const legumesId = categoryMap.get('Légumes & Maraîchage');
    const culturesRenteId = categoryMap.get('Cultures de rente & Café/Cacao');
    const epicesId = categoryMap.get('Épices & Condiments');
    const transformesId = categoryMap.get('Produits transformés & Farines');

    const sousCategories: SeedSousCategoryConfig[] = [
        // Céréales
        { souscategory: 'Maïs', id_category: cerealesId!, description: 'Maïs grain, maïs blanc, maïs jaune' },
        { souscategory: 'Riz', id_category: cerealesId!, description: 'Riz paddy, riz blanc, riz parfumé' },
        { souscategory: 'Sorgho', id_category: cerealesId!, description: 'Sorgho blanc, sorgho rouge' },
        { souscategory: 'Blé', id_category: cerealesId!, description: 'Blé tendre, blé dur' },
        { souscategory: 'Mil', id_category: cerealesId!, description: 'Mil perle, mil rouge' },
        { souscategory: 'Fonio', id_category: cerealesId!, description: 'Fonio blanc, fonio noir' },

        // Légumineuses & Oléagineux
        { souscategory: 'Haricot', id_category: legumineusesId!, description: 'Haricot rouge, haricot blanc, haricot noir' },
        { souscategory: 'Soja', id_category: legumineusesId!, description: 'Graines de soja, soja jaune' },
        { souscategory: 'Arachide', id_category: legumineusesId!, description: 'Arachide décortiquée, arachide en coque' },
        { souscategory: 'Niébé', id_category: legumineusesId!, description: 'Niébé (haricot à œil noir)' },
        { souscategory: 'Lentille', id_category: legumineusesId!, description: 'Lentille verte, lentille corail' },
        { souscategory: 'Pois chiche', id_category: legumineusesId!, description: 'Pois chiche (chiche)' },

        // Tubercules & Racines
        { souscategory: 'Manioc', id_category: tuberculesId!, description: 'Manioc doux, manioc amer, racines fraîches' },
        { souscategory: 'Pomme de terre', id_category: tuberculesId!, description: 'Pomme de terre de table, pomme de terre de semence' },
        { souscategory: 'Patate douce', id_category: tuberculesId!, description: 'Patate douce à chair blanche, orange, pourpre' },
        { souscategory: 'Igname', id_category: tuberculesId!, description: 'Igname blanche, igname jaune, igname d\'eau' },
        { souscategory: 'Taro', id_category: tuberculesId!, description: 'Taro (macabo), taro blanc' },
        { souscategory: 'Carotte', id_category: tuberculesId!, description: 'Carotte orange, carotte violette' },

        // Fruits
        { souscategory: 'Banane', id_category: fruitsId!, description: 'Banane plantain, banane douce, banane dessert' },
        { souscategory: 'Ananas', id_category: fruitsId!, description: 'Ananas Cayenne, ananas Victoria, ananas Sugarloaf' },
        { souscategory: 'Mangue', id_category: fruitsId!, description: 'Mangue Kent, mangue Keitt, mangue Tommy Atkins' },
        { souscategory: 'Avocat', id_category: fruitsId!, description: 'Avocat Hass, avocat Fuerte, avocat Bacon' },
        { souscategory: 'Papaye', id_category: fruitsId!, description: 'Papaye solo, papaye géante' },
        { souscategory: 'Agrumes', id_category: fruitsId!, description: 'Orange, citron, mandarine, pamplemousse, lime' },
        { souscategory: 'Fruit de la passion', id_category: fruitsId!, description: 'Fruit de la passion jaune, pourpre' },

        // Légumes & Maraîchage
        { souscategory: 'Tomate', id_category: legumesId!, description: 'Tomate ronde, tomate cerise, tomate Roma' },
        { souscategory: 'Chou', id_category: legumesId!, description: 'Chou pommé, chou de Milan, chou chinois' },
        { souscategory: 'Oignon', id_category: legumesId!, description: 'Oignon jaune, oignon rouge, oignon blanc, échalote' },
        { souscategory: 'Amarante (Lengalenga)', id_category: legumesId!, description: 'Amarante verte, amarante rouge' },
        { souscategory: 'Courge', id_category: legumesId!, description: 'Courge butternut, courge musquée, potiron' },
        { souscategory: 'Poivron', id_category: legumesId!, description: 'Poivron vert, rouge, jaune, orange' },
        { souscategory: 'Aubergine', id_category: legumesId!, description: 'Aubergine violette, aubergine blanche, aubergine longue' },
        { souscategory: 'Concombre', id_category: legumesId!, description: 'Concombre hollandais, concombre à cornichons' },

        // Cultures de rente & Café/Cacao
        { souscategory: 'Café Arabica', id_category: culturesRenteId!, description: 'Café Arabica lavé, café Arabica naturel' },
        { souscategory: 'Café Robusta', id_category: culturesRenteId!, description: 'Café Robusta lavé, café Robusta naturel' },
        { souscategory: 'Cacao', id_category: culturesRenteId!, description: 'Fèves de cacao fermentées, cacao séché' },
        { souscategory: 'Thé', id_category: culturesRenteId!, description: 'Thé noir, thé vert, thé blanc' },
        { souscategory: 'Vanille', id_category: culturesRenteId!, description: 'Gousses de vanille noire, vanille rouge' },
        { souscategory: 'Quinquina', id_category: culturesRenteId!, description: 'Écorce de quinquina' },
        { souscategory: 'Coton', id_category: culturesRenteId!, description: 'Coton graine, coton fibre' },

        // Épices & Condiments
        { souscategory: 'Gingembre', id_category: epicesId!, description: 'Gingembre frais, gingembre séché, gingembre en poudre' },
        { souscategory: 'Piment', id_category: epicesId!, description: 'Piment fort, piment doux, piment oiseau' },
        { souscategory: 'Ail', id_category: epicesId!, description: 'Ail blanc, ail violet, ail rose' },
        { souscategory: 'Curcuma', id_category: epicesId!, description: 'Curcuma frais, curcuma en poudre' },
        { souscategory: 'Cannelle', id_category: epicesId!, description: 'Écorce de cannelle, cannelle en poudre' },
        { souscategory: 'Clou de girofle', id_category: epicesId!, description: 'Clous de girofle entiers, moulus' },
        { souscategory: 'Poivre', id_category: epicesId!, description: 'Poivre noir, poivre blanc, poivre vert, poivre rouge' },

        // Produits transformés & Farines
        { souscategory: 'Farine de manioc', id_category: transformesId!, description: 'Farine de manioc (fufu, chikwangue), farine de tapioca' },
        { souscategory: 'Farine de maïs', id_category: transformesId!, description: 'Farine de maïs blanche, farine de maïs jaune' },
        { souscategory: 'Huile de palme', id_category: transformesId!, description: 'Huile de palme rouge, huile de palmiste' },
        { souscategory: 'Miel', id_category: transformesId!, description: 'Miel pur, miel de fleurs, miel de forêt' },
        { souscategory: 'Confitures', id_category: transformesId!, description: 'Confiture de mangue, ananas, fruit de la passion, goyave' },
        { souscategory: 'Jus de fruits', id_category: transformesId!, description: 'Jus de mangue, ananas, fruit de la passion, orange, citron' },
    ];

    for (const scData of sousCategories) {
        const [sousCat, created] = await Souscategories.findOrCreate({
            where: {
                souscategory: scData.souscategory,
                id_category: scData.id_category
            },
            defaults: scData,
        });

        if (created) {
            logSeed(`Created subcategory: ${sousCat.souscategory} (cat: ${sousCat.id_category})`);
        } else if (isDevelopment) {
            logSeed(`Subcategory already exists: ${sousCat.souscategory}`);
        }
    }
}

/**
 * Seed Agricultural Products (Produits) with valid HTTPS image URLs
 */
async function seedProducts(): Promise<void> {
    logSeed('Seeding agricultural products with images...');

    // Get IDs for foreign keys
    const categories = await Categories.findAll();
    const categoryMap = new Map(categories.map(c => [c.category, c.id]));

    const sousCategories = await Souscategories.findAll();
    const sousCatMap = new Map(sousCategories.map(sc => [sc.souscategory, sc.id]));

    const unites = await Unites.findAll();
    const uniteMap = new Map(unites.map(u => [u.unity, u.id]));

    // Get a user to use as creator (platform admin)
    const adminUser = await Users.findOne({ where: { email: 'platform-admin@kivugreen.cd' } });
    const createdById = adminUser?.id || 1;

    // Reliable Unsplash image URLs with proper parameters for hotlinking
    const imageBaseUrl = 'https://images.unsplash.com/photo-';

    const products: SeedProductConfig[] = [
        // CÉRÉALES
        {
            produit: 'Maïs grain blanc',
            image: `${imageBaseUrl}1574323347407-f5e1ad6d020b?auto=format&fit=crop&w=800&q=80`,
            id_unity: uniteMap.get('kg')!,
            id_category: categoryMap.get('Céréales')!,
            id_souscategory: sousCatMap.get('Maïs'),
            description: 'Maïs grain blanc de qualité supérieure, idéal pour la farine et l\'alimentation animale',
            tva: 0.16,
            createdby: createdById,
        },
        {
            produit: 'Maïs grain jaune',
            image: `${imageBaseUrl}1551754655-cd27e38d2076?auto=format&fit=crop&w=800&q=80`,
            id_unity: uniteMap.get('kg')!,
            id_category: categoryMap.get('Céréales')!,
            id_souscategory: sousCatMap.get('Maïs'),
            description: 'Maïs grain jaune riche en caroténoïdes, parfait pour l\'alimentation humaine et animale',
            tva: 0.16,
            createdby: createdById,
        },
        {
            produit: 'Riz paddy long grain',
            image: `${imageBaseUrl}1586201375761-83865011e358?auto=format&fit=crop&w=800&q=80`,
            id_unity: uniteMap.get('kg')!,
            id_category: categoryMap.get('Céréales')!,
            id_souscategory: sousCatMap.get('Riz'),
            description: 'Riz paddy à long grain, non décortiqué, pour transformation locale',
            tva: 0.16,
            createdby: createdById,
        },
        {
            produit: 'Riz blanc parfumé',
            image: `${imageBaseUrl}1604908176997-12d92a9b85b5?auto=format&fit=crop&w=800&q=80`,
            id_unity: uniteMap.get('kg')!,
            id_category: categoryMap.get('Céréales')!,
            id_souscategory: sousCatMap.get('Riz'),
            description: 'Riz blanc parfumé de qualité premium, prêt à cuisiner',
            tva: 0.16,
            createdby: createdById,
        },
        {
            produit: 'Sorgho blanc',
            image: `${imageBaseUrl}1574323347407-f5e1ad6d020b?auto=format&fit=crop&w=800&q=80`,
            id_unity: uniteMap.get('kg')!,
            id_category: categoryMap.get('Céréales')!,
            id_souscategory: sousCatMap.get('Sorgho'),
            description: 'Sorgho blanc décortiqué, sans gluten, riche en fibres',
            tva: 0.16,
            createdby: createdById,
        },
        {
            produit: 'Mil perle',
            image: `${imageBaseUrl}1574323347407-f5e1ad6d020b?auto=format&fit=crop&w=800&q=80`,
            id_unity: uniteMap.get('kg')!,
            id_category: categoryMap.get('Céréales')!,
            id_souscategory: sousCatMap.get('Mil'),
            description: 'Mil perle (petit mil), céréale ancestrale très nutritive',
            tva: 0.16,
            createdby: createdById,
        },

        // LÉGUMINEUSES & OLÉAGINEUX
        {
            produit: 'Haricot rouge sec',
            image: `${imageBaseUrl}1547592180-85f173990554?auto=format&fit=crop&w=800&q=80`,
            id_unity: uniteMap.get('kg')!,
            id_category: categoryMap.get('Légumineuses & Oléagineux')!,
            id_souscategory: sousCatMap.get('Haricot'),
            description: 'Haricots rouges secs, riches en protéines et fer',
            tva: 0.16,
            createdby: createdById,
        },
        {
            produit: 'Haricot blanc sec',
            image: `${imageBaseUrl}1547592180-85f173990554?auto=format&fit=crop&w=800&q=80`,
            id_unity: uniteMap.get('kg')!,
            id_category: categoryMap.get('Légumineuses & Oléagineux')!,
            id_souscategory: sousCatMap.get('Haricot'),
            description: 'Haricots blancs secs (haricots cannellini), tendres à la cuisson',
            tva: 0.16,
            createdby: createdById,
        },
        {
            produit: 'Graines de soja',
            image: `${imageBaseUrl}1474979266404-7eaacbcd87c5?auto=format&fit=crop&w=800&q=80`,
            id_unity: uniteMap.get('kg')!,
            id_category: categoryMap.get('Légumineuses & Oléagineux')!,
            id_souscategory: sousCatMap.get('Soja'),
            description: 'Graines de soja jaune non-OGM, riches en protéines complètes',
            tva: 0.16,
            createdby: createdById,
        },
        {
            produit: 'Arachide décortiquée',
            image: `${imageBaseUrl}1559181568651-295d0a28b74c?auto=format&fit=crop&w=800&q=80`,
            id_unity: uniteMap.get('kg')!,
            id_category: categoryMap.get('Légumineuses & Oléagineux')!,
            id_souscategory: sousCatMap.get('Arachide'),
            description: 'Arachides décortiquées, idéales pour huile, pâte ou grillées',
            tva: 0.16,
            createdby: createdById,
        },
        {
            produit: 'Arachide en coque',
            image: `${imageBaseUrl}1559181568651-295d0a28b74c?auto=format&fit=crop&w=800&q=80`,
            id_unity: uniteMap.get('kg')!,
            id_category: categoryMap.get('Légumineuses & Oléagineux')!,
            id_souscategory: sousCatMap.get('Arachide'),
            description: 'Arachides en coque, fraîchement récoltées',
            tva: 0.16,
            createdby: createdById,
        },
        {
            produit: 'Niébé (haricot à œil noir)',
            image: `${imageBaseUrl}1547592180-85f173990554?auto=format&fit=crop&w=800&q=80`,
            id_unity: uniteMap.get('kg')!,
            id_category: categoryMap.get('Légumineuses & Oléagineux')!,
            id_souscategory: sousCatMap.get('Niébé'),
            description: 'Niébé (black-eyed peas), cuisson rapide, très nutritif',
            tva: 0.16,
            createdby: createdById,
        },

        // TUBERCULES & RACINES
        {
            produit: 'Manioc frais',
            image: `${imageBaseUrl}1588464041395-2ef5a7e3e3b8?auto=format&fit=crop&w=800&q=80`,
            id_unity: uniteMap.get('kg')!,
            id_category: categoryMap.get('Tubercules & Racines')!,
            id_souscategory: sousCatMap.get('Manioc'),
            description: 'Racines de manioc fraîches, variété douce, pour fufu et chikwangue',
            tva: 0.16,
            createdby: createdById,
        },
        {
            produit: 'Pomme de terre de table',
            image: `${imageBaseUrl}1518977676601-b53f82aba655?auto=format&fit=crop&w=800&q=80`,
            id_unity: uniteMap.get('kg')!,
            id_category: categoryMap.get('Tubercules & Racines')!,
            id_souscategory: sousCatMap.get('Pomme de terre'),
            description: 'Pommes de terre de table à chair ferme, idéales frites, vapeur, purée',
            tva: 0.16,
            createdby: createdById,
        },
        {
            produit: 'Patate douce chair orange',
            image: `${imageBaseUrl}1597797817-5b4c1b7b7a1f?auto=format&fit=crop&w=800&q=80`,
            id_unity: uniteMap.get('kg')!,
            id_category: categoryMap.get('Tubercules & Racines')!,
            id_souscategory: sousCatMap.get('Patate douce'),
            description: 'Patates douces à chair orange, riches en bêta-carotène',
            tva: 0.16,
            createdby: createdById,
        },
        {
            produit: 'Igname blanche',
            image: `${imageBaseUrl}1588464041395-2ef5a7e3e3b8?auto=format&fit=crop&w=800&q=80`,
            id_unity: uniteMap.get('kg')!,
            id_category: categoryMap.get('Tubercules & Racines')!,
            id_souscategory: sousCatMap.get('Igname'),
            description: 'Igname blanche fraîche, texture ferme, saveur douce',
            tva: 0.16,
            createdby: createdById,
        },
        {
            produit: 'Carottes fraîches',
            image: `${imageBaseUrl}1447175008436-054170c2e979?auto=format&fit=crop&w=800&q=80`,
            id_unity: uniteMap.get('kg')!,
            id_category: categoryMap.get('Tubercules & Racines')!,
            id_souscategory: sousCatMap.get('Carotte'),
            description: 'Carottes orange fraîches, croquantes et sucrées',
            tva: 0.16,
            createdby: createdById,
        },

        // FRUITS
        {
            produit: 'Banane plantain verte',
            image: `${imageBaseUrl}1603833665858-211e4518d6eb?auto=format&fit=crop&w=800&q=80`,
            id_unity: uniteMap.get('kg')!,
            id_category: categoryMap.get('Fruits')!,
            id_souscategory: sousCatMap.get('Banane'),
            description: 'Bananes plantain vertes, pour cuisson (frites, bouillies, vapeur)',
            tva: 0.16,
            createdby: createdById,
        },
        {
            produit: 'Banane douce (dessert)',
            image: `${imageBaseUrl}1603833665858-211e4518d6eb?auto=format&fit=crop&w=800&q=80`,
            id_unity: uniteMap.get('kg')!,
            id_category: categoryMap.get('Fruits')!,
            id_souscategory: sousCatMap.get('Banane'),
            description: 'Bananes douces mûres, prêtes à manger, très sucrées',
            tva: 0.16,
            createdby: createdById,
        },
        {
            produit: 'Ananas Cayenne',
            image: `${imageBaseUrl}1550258987189-1c5b6e8e4c1d?auto=format&fit=crop&w=800&q=80`,
            id_unity: uniteMap.get('piece')!,
            id_category: categoryMap.get('Fruits')!,
            id_souscategory: sousCatMap.get('Ananas'),
            description: 'Ananas variété Cayenne, juteux et parfumé, chair jaune doré',
            tva: 0.16,
            createdby: createdById,
        },
        {
            produit: 'Mangue Kent',
            image: `${imageBaseUrl}1601070956603-7f5e2e2b3b3f?auto=format&fit=crop&w=800&q=80`,
            id_unity: uniteMap.get('kg')!,
            id_category: categoryMap.get('Fruits')!,
            id_souscategory: sousCatMap.get('Mangue'),
            description: 'Mangues Kent, chair sans fibres, très sucrée et parfumée',
            tva: 0.16,
            createdby: createdById,
        },
        {
            produit: 'Avocat Hass',
            image: `${imageBaseUrl}1523049673857-eb18f1d7b578?auto=format&fit=crop&w=800&q=80`,
            id_unity: uniteMap.get('kg')!,
            id_category: categoryMap.get('Fruits')!,
            id_souscategory: sousCatMap.get('Avocat'),
            description: 'Avocats Hass mûrs à point, chair crémeuse et beurrée',
            tva: 0.16,
            createdby: createdById,
        },
        {
            produit: 'Papaye solo',
            image: `${imageBaseUrl}1615485290382-441e4d049cb5?auto=format&fit=crop&w=800&q=80`,
            id_unity: uniteMap.get('kg')!,
            id_category: categoryMap.get('Fruits')!,
            id_souscategory: sousCatMap.get('Papaye'),
            description: 'Papayes solo, chair orange foncé, très sucrée',
            tva: 0.16,
            createdby: createdById,
        },
        {
            produit: 'Oranges douces',
            image: `${imageBaseUrl}1611080626919-7cf5a093b5f0?auto=format&fit=crop&w=800&q=80`,
            id_unity: uniteMap.get('kg')!,
            id_category: categoryMap.get('Fruits')!,
            id_souscategory: sousCatMap.get('Agrumes'),
            description: 'Oranges douces à jus, peau fine, très juteuses',
            tva: 0.16,
            createdby: createdById,
        },

        // LÉGUMES & MARAÎCHAGE
        {
            produit: 'Tomates rondes',
            image: `${imageBaseUrl}1546094096087-6c1b8c1e5b3c?auto=format&fit=crop&w=800&q=80`,
            id_unity: uniteMap.get('kg')!,
            id_category: categoryMap.get('Légumes & Maraîchage')!,
            id_souscategory: sousCatMap.get('Tomate'),
            description: 'Tomates rondes fermes, idéales salades et cuisson',
            tva: 0.16,
            createdby: createdById,
        },
        {
            produit: 'Tomates cerises',
            image: `${imageBaseUrl}1592841200221-7a2b5c3d8e9f?auto=format&fit=crop&w=800&q=80`,
            id_unity: uniteMap.get('kg')!,
            id_category: categoryMap.get('Légumes & Maraîchage')!,
            id_souscategory: sousCatMap.get('Tomate'),
            description: 'Tomates cerises sucrées, parfaites pour apéritif et salades',
            tva: 0.16,
            createdby: createdById,
        },
        {
            produit: 'Chou pommé blanc',
            image: `${imageBaseUrl}1571101410793-73f8c8b8c8c8?auto=format&fit=crop&w=800&q=80`,
            id_unity: uniteMap.get('kg')!,
            id_category: categoryMap.get('Légumes & Maraîchage')!,
            id_souscategory: sousCatMap.get('Chou'),
            description: 'Chou pommé blanc compact, idéal choucroute et salades',
            tva: 0.16,
            createdby: createdById,
        },
        {
            produit: 'Oignons jaunes',
            image: `${imageBaseUrl}1518977722-2c1b5c3d8e9f?auto=format&fit=crop&w=800&q=80`,
            id_unity: uniteMap.get('kg')!,
            id_category: categoryMap.get('Légumes & Maraîchage')!,
            id_souscategory: sousCatMap.get('Oignon'),
            description: 'Oignons jaunes de conservation, forts et parfumés',
            tva: 0.16,
            createdby: createdById,
        },
        {
            produit: 'Amarante (Lengalenga) fraîche',
            image: `${imageBaseUrl}1576045057995-568f588f82fb?auto=format&fit=crop&w=800&q=80`,
            id_unity: uniteMap.get('kg')!,
            id_category: categoryMap.get('Légumes & Maraîchage')!,
            id_souscategory: sousCatMap.get('Amarante (Lengalenga)'),
            description: 'Feuilles d\'amarante fraîches (lengalenga), très nutritives',
            tva: 0.16,
            createdby: createdById,
        },
        {
            produit: 'Poivrons rouges',
            image: `${imageBaseUrl}1563565795-5d8e5c3d8e9f?auto=format&fit=crop&w=800&q=80`,
            id_unity: uniteMap.get('kg')!,
            id_category: categoryMap.get('Légumes & Maraîchage')!,
            id_souscategory: sousCatMap.get('Poivron'),
            description: 'Poivrons rouges mûrs, charnus et sucrés',
            tva: 0.16,
            createdby: createdById,
        },

        // CULTURES DE RENTE & CAFÉ/CACAO
        {
            produit: 'Café Arabica lavé (grains verts)',
            image: `${imageBaseUrl}1495474472287-4d71bcdd2085?auto=format&fit=crop&w=800&q=80`,
            id_unity: uniteMap.get('kg')!,
            id_category: categoryMap.get('Cultures de rente & Café/Cacao')!,
            id_souscategory: sousCatMap.get('Café Arabica'),
            description: 'Grains de café Arabica lavés, qualité specialty, pour torréfaction',
            tva: 0.16,
            createdby: createdById,
        },
        {
            produit: 'Café Robusta lavé (grains verts)',
            image: `${imageBaseUrl}1495474472287-4d71bcdd2085?auto=format&fit=crop&w=800&q=80`,
            id_unity: uniteMap.get('kg')!,
            id_category: categoryMap.get('Cultures de rente & Café/Cacao')!,
            id_souscategory: sousCatMap.get('Café Robusta'),
            description: 'Grains de café Robusta lavés, corsé, pour mélanges expresso',
            tva: 0.16,
            createdby: createdById,
        },
        {
            produit: 'Fèves de cacao fermentées',
            image: `${imageBaseUrl}1541783245831-57d628c6b5e1?auto=format&fit=crop&w=800&q=80`,
            id_unity: uniteMap.get('kg')!,
            id_category: categoryMap.get('Cultures de rente & Café/Cacao')!,
            id_souscategory: sousCatMap.get('Cacao'),
            description: 'Fèves de cacao fermentées et séchées, qualité export',
            tva: 0.16,
            createdby: createdById,
        },
        {
            produit: 'Thé noir en vrac',
            image: `${imageBaseUrl}1556881286-8c6e8f4a5c6b?auto=format&fit=crop&w=800&q=80`,
            id_unity: uniteMap.get('kg')!,
            id_category: categoryMap.get('Cultures de rente & Café/Cacao')!,
            id_souscategory: sousCatMap.get('Thé'),
            description: 'Thé noir orthodoxe, feuilles entières, arôme malté',
            tva: 0.16,
            createdby: createdById,
        },
        {
            produit: 'Gousses de vanille noire',
            image: `${imageBaseUrl}1608198644332-8c6e8f4a5c6b?auto=format&fit=crop&w=800&q=80`,
            id_unity: uniteMap.get('piece')!,
            id_category: categoryMap.get('Cultures de rente & Café/Cacao')!,
            id_souscategory: sousCatMap.get('Vanille'),
            description: 'Gousses de vanille noire de Madagascar, grade A, très parfumées',
            tva: 0.16,
            createdby: createdById,
        },

        // ÉPICES & CONDIMENTS
        {
            produit: 'Gingembre frais',
            image: `${imageBaseUrl}1615485290382-441e4d049cb5?auto=format&fit=crop&w=800&q=80`,
            id_unity: uniteMap.get('kg')!,
            id_category: categoryMap.get('Épices & Condiments')!,
            id_souscategory: sousCatMap.get('Gingembre'),
            description: 'Rhizomes de gingembre frais, fermes et parfumés',
            tva: 0.16,
            createdby: createdById,
        },
        {
            produit: 'Piment fort (oiseau)',
            image: `${imageBaseUrl}1563565795-5d8e5c3d8e9f?auto=format&fit=crop&w=800&q=80`,
            id_unity: uniteMap.get('kg')!,
            id_category: categoryMap.get('Épices & Condiments')!,
            id_souscategory: sousCatMap.get('Piment'),
            description: 'Piments oiseau frais, très forts, pour sauces pimentées',
            tva: 0.16,
            createdby: createdById,
        },
        {
            produit: 'Ail violet',
            image: `${imageBaseUrl}1474979266404-7eaacbcd87c5?auto=format&fit=crop&w=800&q=80`,
            id_unity: uniteMap.get('kg')!,
            id_category: categoryMap.get('Épices & Condiments')!,
            id_souscategory: sousCatMap.get('Ail'),
            description: 'Têtes d\'ail violet, gros calibre, conservation longue',
            tva: 0.16,
            createdby: createdById,
        },
        {
            produit: 'Curcuma en poudre',
            image: `${imageBaseUrl}1615485290382-441e4d049cb5?auto=format&fit=crop&w=800&q=80`,
            id_unity: uniteMap.get('kg')!,
            id_category: categoryMap.get('Épices & Condiments')!,
            id_souscategory: sousCatMap.get('Curcuma'),
            description: 'Poudre de curcuma pure, couleur jaune intense, curcumine élevée',
            tva: 0.16,
            createdby: createdById,
        },

        // PRODUITS TRANSFORMÉS & FARINES
        {
            produit: 'Farine de manioc (fufu)',
            image: `${imageBaseUrl}1588464041395-2ef5a7e3e3b8?auto=format&fit=crop&w=800&q=80`,
            id_unity: uniteMap.get('kg')!,
            id_category: categoryMap.get('Produits transformés & Farines')!,
            id_souscategory: sousCatMap.get('Farine de manioc'),
            description: 'Farine de manioc fermentée pour fufu, texture lisse, sans grumeaux',
            tva: 0.16,
            createdby: createdById,
        },
        {
            produit: 'Farine de maïs blanc',
            image: `${imageBaseUrl}1574323347407-f5e1ad6d020b?auto=format&fit=crop&w=800&q=80`,
            id_unity: uniteMap.get('kg')!,
            id_category: categoryMap.get('Produits transformés & Farines')!,
            id_souscategory: sousCatMap.get('Farine de maïs'),
            description: 'Farine de maïs blanc fin, pour ugali, bouillie, pâtisserie',
            tva: 0.16,
            createdby: createdById,
        },
        {
            produit: 'Huile de palme rouge',
            image: `${imageBaseUrl}1474979266404-7eaacbcd87c5?auto=format&fit=crop&w=800&q=80`,
            id_unity: uniteMap.get('litre')!,
            id_category: categoryMap.get('Produits transformés & Farines')!,
            id_souscategory: sousCatMap.get('Huile de palme'),
            description: 'Huile de palme rouge artisanale, riche en vitamine A et E',
            tva: 0.16,
            createdby: createdById,
        },
        {
            produit: 'Miel pur de fleurs',
            image: `${imageBaseUrl}1558642452-9d2a7e7b5c6d?auto=format&fit=crop&w=800&q=80`,
            id_unity: uniteMap.get('kg')!,
            id_category: categoryMap.get('Produits transformés & Farines')!,
            id_souscategory: sousCatMap.get('Miel'),
            description: 'Miel pur multifloral, non chauffé, cristallisation naturelle',
            tva: 0.16,
            createdby: createdById,
        },
        {
            produit: 'Confiture de mangue artisanale',
            image: `${imageBaseUrl}1601070956603-7f5e2e2b3b3f?auto=format&fit=crop&w=800&q=80`,
            id_unity: uniteMap.get('kg')!,
            id_category: categoryMap.get('Produits transformés & Farines')!,
            id_souscategory: sousCatMap.get('Confitures'),
            description: 'Confiture de mangue artisanale, fruits entiers, peu sucrée',
            tva: 0.16,
            createdby: createdById,
        },
        {
            produit: 'Jus de mangue 100% pur',
            image: `${imageBaseUrl}1601070956603-7f5e2e2b3b3f?auto=format&fit=crop&w=800&q=80`,
            id_unity: uniteMap.get('litre')!,
            id_category: categoryMap.get('Produits transformés & Farines')!,
            id_souscategory: sousCatMap.get('Jus de fruits'),
            description: 'Jus de mangue 100% pur, sans sucre ajouté, sans conservateur',
            tva: 0.16,
            createdby: createdById,
        },
    ];

    const sacRouge = await Emballages.findOne({ where: { nom: SAC_BANDE_ROUGE.nom } });
    const conditionnement = (fiche: any) => fiche?.sac_kg && sacRouge
        ? { id_emballage: sacRouge.id, unite_mesure: sacRouge.nom, equivalence_kg: fiche.sac_kg, qte_min_commande: fiche.qte_min_commande || 1 }
        : {};
    // Le changement d'unité d'un produit DÉJÀ en stock change le sens des quantités
    // (règle de controller.produits.ts) : on ne le force que sur demande explicite.
    const forcerConditionnement = process.env.SEED_FORCER_CONDITIONNEMENT === 'true';

    for (const base of products) {
        const fiche = CATALOGUE[base.produit];
        const prodData: any = {
            ...base,
            ...(fiche?.image ? { image: fiche.image } : {}),
            ...(fiche ? { caracteristiques: caracteristiquesCatalogue(fiche) } : {}),
            ...conditionnement(fiche),
            actif_marketplace: true,
        };
        const [product, created] = await Produits.findOrCreate({
            where: { produit: prodData.produit },
            defaults: prodData,
        });

        if (!created && fiche) {
            const maj: any = {};
            // Anciennes URL Unsplash du seed (souvent inexistantes) -> photo du catalogue.
            if (fiche.image && (!product.image || String(product.image).startsWith(imageBaseUrl))) maj.image = fiche.image;
            if (!(product as any).caracteristiques) maj.caracteristiques = prodData.caracteristiques;
            else if (fiche.credit_image && maj.image) maj.caracteristiques = { ...(product as any).caracteristiques, ...caracteristiquesCatalogue(fiche) };
            if (fiche.sac_kg && sacRouge && !(product as any).id_emballage) {
                const enStock = Number(await Hasproducts.sum('qte', { where: { TblEcomProduitId: product.id } })) || 0;
                if (enStock === 0 || forcerConditionnement) Object.assign(maj, conditionnement(fiche));
            }
            if (Object.keys(maj).length) {
                await product.update(maj);
                logSeed(`Catalogue appliqué : ${product.produit} (${Object.keys(maj).join(', ')})`);
            }
        }

        if (created) {
            logSeed(`Created product: ${product.produit} (cat: ${product.id_category}, unit: ${product.id_unity})`);
        } else if (isDevelopment) {
            logSeed(`Product already exists: ${product.produit}`);
            // Update image URL if it's empty or placeholder
            if (!product.image || product.image === '' || product.image.includes('placeholder')) {
                await product.update({ image: prodData.image });
                logSeed(`Updated product image: ${product.produit}`);
            }
        }
    }

    if (isDevelopment) {
        console.log('\n===========================================');
        console.log('🌾 AGRICULTURAL PRODUCTS WITH IMAGES (DEV MODE)');
        console.log('===========================================');
        products.forEach((prod, index) => {
            const catName = Array.from(categoryMap.entries()).find(([_, v]) => v === prod.id_category)?.[0] || 'N/A';
            const unitName = Array.from(uniteMap.entries()).find(([k, v]) => v === prod.id_unity)?.[0] || 'N/A';
            console.log(`${index + 1}. ${prod.produit} [${catName}] - ${unitName}`);
            console.log(`   Image: ${prod.image}`);
        });
        console.log('===========================================\n');
    }
}

export default runStartupSeed;

/**
 * Link cooperative to admin user
 */
async function linkCooperativeToAdmin(coopId: number, adminId: number): Promise<void> {
    await Cooperatives.update(
        { id_responsable: adminId },
        { where: { id: coopId } }
    );
    logSeed(`Linked cooperative ${coopId} to admin ${adminId}`);
}

/**
 * Seed Hasmember for coop admin
 */
async function seedHasmember(userId: number, cooperativeId: number): Promise<void> {
    const [hasmember, created] = await Hasmembers.findOrCreate({
        where: { TblEcomUserId: userId, TblEcomCooperativeId: cooperativeId },
        defaults: {
            TblEcomUserId: userId,
            TblEcomCooperativeId: cooperativeId,
            is_payed: 1,
            carte: randomLongNumber({ length: 12 }),
            date_expiration: new Date(Date.now() + 365 * 24 * 60 * 60 * 1000).toISOString(),
            date_expiration_unix: String(Math.floor(Date.now() / 1000) + 365 * 24 * 60 * 60),
        },
    });

    if (created) {
        logSeed(`Created hasmember for user ${userId} in cooperative ${cooperativeId}`);
    } else if (isDevelopment) {
        logSeed(`Hasmember already exists for user ${userId} in cooperative ${cooperativeId}`);
    }
}

/**
 * Seed 10 Members per Cooperative (idempotent)
 * Creates 10 distinct members for each of the 11 cooperatives (10 seeded + 1 platform)
 */
async function seedCooperativeMembers(): Promise<void> {
    logSeed('Seeding 10 members per cooperative...');

    // Get all cooperatives
    const cooperatives = await Cooperatives.findAll();
    if (cooperatives.length === 0) {
        logSeed('No cooperatives found, skipping member seeding');
        return;
    }

    // Member password (same for all seeded members)
    const memberPassword = process.env.SEED_MEMBRES_PASSWORD || 'Membre2024!';
    const hashedPassword = await hashPWD({ plaintext: memberPassword });

    // Congolese names pool for generating varied members
    const congoleseNames = {
        male: [
            { nom: 'Mukendi', postnom: 'Kabongo', prenom: 'Jean' },
            { nom: 'Ngoma', postnom: 'Lumbu', prenom: 'Pierre' },
            { nom: 'Kasongo', postnom: 'Mbuyu', prenom: 'André' },
            { nom: 'Tshisekedi', postnom: 'Mukendi', prenom: 'François' },
            { nom: 'Ilunga', postnom: 'Kalala', prenom: 'Michel' },
            { nom: 'Mbuyi', postnom: 'Kabeya', prenom: 'Paul' },
            { nom: 'Kalonji', postnom: 'Mukendi', prenom: 'Jacques' },
            { nom: 'Mwanza', postnom: 'Nkulu', prenom: 'Robert' },
            { nom: 'Nzuzi', postnom: 'Lubaki', prenom: 'David' },
            { nom: 'Banza', postnom: 'Kasongo', prenom: 'Joseph' },
            { nom: 'Lubamba', postnom: 'Mwanza', prenom: 'Thomas' },
            { nom: 'Kabeya', postnom: 'Ilunga', prenom: 'Simon' },
            { nom: 'Mukuna', postnom: 'Ngoma', prenom: 'Philippe' },
            { nom: 'Lumbu', postnom: 'Kalonji', prenom: 'Antoine' },
            { nom: 'Nkulu', postnom: 'Tshisekedi', prenom: 'Gabriel' },
        ],
        female: [
            { nom: 'Mukendi', postnom: 'Kabongo', prenom: 'Marie' },
            { nom: 'Ngoma', postnom: 'Lumbu', prenom: 'Jeanne' },
            { nom: 'Kasongo', postnom: 'Mbuyu', prenom: 'Grace' },
            { nom: 'Tshisekedi', postnom: 'Mukendi', prenom: 'Catherine' },
            { nom: 'Ilunga', postnom: 'Kalala', prenom: 'Rose' },
            { nom: 'Mbuyi', postnom: 'Kabeya', prenom: 'Anne' },
            { nom: 'Kalonji', postnom: 'Mukendi', prenom: 'Therese' },
            { nom: 'Mwanza', postnom: 'Nkulu', prenom: 'Elizabeth' },
            { nom: 'Nzuzi', postnom: 'Lubaki', prenom: 'Sophie' },
            { nom: 'Banza', postnom: 'Kasongo', prenom: 'Julienne' },
            { nom: 'Lubamba', postnom: 'Mwanza', prenom: 'Beatrice' },
            { nom: 'Kabeya', postnom: 'Ilunga', prenom: 'Martine' },
            { nom: 'Mukuna', postnom: 'Ngoma', prenom: 'Lucie' },
            { nom: 'Lumbu', postnom: 'Kalonji', prenom: 'Chantal' },
            { nom: 'Nkulu', postnom: 'Tshisekedi', prenom: 'Veronique' },
        ],
    };

    const maritalStatuses = ['célibataire', 'marié', 'veuf', 'divorcé'];
    const farmingTypes = ['Pluviale', 'Irrigation', 'Pluviale+Irrigation', 'Hydroponie'];
    const cropsByCategory: Record<number, string[]> = {
        1: ['Maïs', 'Riz', 'Sorgho', 'Mil', 'Fonio'], // Céréales
        2: ['Haricot', 'Soja', 'Arachide', 'Niébé'], // Légumineuses
        3: ['Manioc', 'Pomme de terre', 'Patate douce', 'Igname'], // Tubercules
        4: ['Banane', 'Ananas', 'Mangue', 'Avocat'], // Fruits
        5: ['Tomate', 'Chou', 'Oignon', 'Amarante'], // Légumes
        6: ['Café', 'Cacao', 'Thé', 'Vanille'], // Cultures de rente
        7: ['Gingembre', 'Piment', 'Ail', 'Curcuma'], // Épices
        8: ['Farine de manioc', 'Huile de palme', 'Miel', 'Confiture'], // Transformés
    };

    let totalMembersCreated = 0;
    let totalMembersExisting = 0;

    for (const coop of cooperatives) {
        const coopId = coop.id!;
        const catId = coop.id_category || 1;
        const availableCrops = cropsByCategory[catId] || ['Maïs', 'Haricot', 'Manioc'];
        const coopSigle = coop.sigle || `COOP${coopId}`;

        // Create 10 members for this cooperative
        for (let i = 1; i <= 10; i++) {
            const isMale = i % 2 === 1; // Alternate genders
            const names = isMale ? congoleseNames.male : congoleseNames.female;
            const nameIndex = ((coopId - 1) * 10 + i - 1) % names.length;
            const { nom, postnom, prenom } = names[nameIndex];

            // Generate unique email and phone per member
            const memberNumber = (coopId - 1) * 10 + i;
            const email = `membre${memberNumber}.${coopSigle.toLowerCase()}@kivugreen.cd`;
            const phone = ensurePlus243(`+243810${String(700000 + memberNumber).padStart(6, '0')}`);
            const storagePhone = formatPhoneForStorage(phone);

            // Member attributes
            const maritalStatus = maritalStatuses[Math.floor(Math.random() * maritalStatuses.length)];
            const childrenCount = maritalStatus === 'marié' ? Math.floor(Math.random() * 6) + 1 : 0;
            const farmingType = farmingTypes[Math.floor(Math.random() * farmingTypes.length)];
            const mainCrop = availableCrops[Math.floor(Math.random() * availableCrops.length)];
            const isvalidated = Math.random() > 0.2 ? 1 : 0; // 80% validated

            // Check if user already exists (by email or phone)
            let user = await Users.findOne({ where: { email } });
            if (!user) {
                user = await Users.findOne({ where: { phone: storagePhone } });
            }

            let userCreated = false;
            if (!user) {
                user = await Users.create({
                    nom,
                    postnom,
                    prenom,
                    email,
                    phone: storagePhone,
                    password: hashedPassword,
                    isvalidated,
                    uuid: `seed-member-${memberNumber}-${Date.now()}`,
                    sexe: isMale ? 'M' : 'F',
                    date_naiss: new Date(1960 + Math.floor(Math.random() * 40), Math.floor(Math.random() * 12), Math.floor(Math.random() * 28) + 1).toISOString().split('T')[0],
                    hectare_cultive: String(Math.floor(Math.random() * 50) + 1),
                });
                userCreated = true;
                logSeed(`Created member: ${email} (${nom} ${prenom}) for coop ${coopSigle}`);
            } else {
                if (isDevelopment) {
                    logSeed(`Member already exists: ${email} for coop ${coopSigle}`);
                }
                // Update password/phone in dev if needed
                if (isDevelopment) {
                    const updates: any = {};
                    if (user.password !== hashedPassword) updates.password = hashedPassword;
                    if (user.phone !== storagePhone) updates.phone = storagePhone;
                    if (Object.keys(updates).length > 0) {
                        try {
                            await user.update(updates);
                        } catch (updateError: any) {
                            if (updateError.name === 'SequelizeUniqueConstraintError' && updates.phone) {
                                delete updates.phone;
                                await user.update(updates);
                            }
                        }
                    }
                }
            }

            // Assign client role (member role) - idempotent
            await Hasroles.findOrCreate({
                where: { TblEcomUserId: user.id!, TblEcomRoleId: 5 }, // client role
                defaults: { TblEcomUserId: user.id!, TblEcomRoleId: 5 },
            });

            // Create Extras record - idempotent
            await Extras.findOrCreate({
                where: { id_user: user.id },
                defaults: { id_user: user.id!, verification: '123456', lastlogin: undefined },
            });

            // Create Hasmember link - idempotent (unique index on TblEcomCooperativeId, TblEcomUserId)
            const [hasmember, hmCreated] = await Hasmembers.findOrCreate({
                where: { TblEcomUserId: user.id!, TblEcomCooperativeId: coopId },
                defaults: {
                    TblEcomUserId: user.id!,
                    TblEcomCooperativeId: coopId,
                    is_payed: isvalidated === 1 ? 1 : 0,
                    carte: randomLongNumber({ length: 12 }),
                    date_expiration: new Date(Date.now() + 365 * 24 * 60 * 60 * 1000).toISOString(),
                    date_expiration_unix: String(Math.floor(Date.now() / 1000) + 365 * 24 * 60 * 60),
                },
            });

            if (hmCreated) {
                totalMembersCreated++;
            } else {
                totalMembersExisting++;
            }
        }
    }

    if (isDevelopment) {
        console.log('\n===========================================');
        console.log('👥 COOPERATIVE MEMBERS (DEV MODE)');
        console.log('===========================================');
        console.log(`Total cooperatives: ${cooperatives.length}`);
        console.log(`Members created this run: ${totalMembersCreated}`);
        console.log(`Members already existed: ${totalMembersExisting}`);
        console.log(`Expected total: ${cooperatives.length * 10}`);
        console.log(`All members password: ${memberPassword}`);
        console.log('===========================================\n');
    }
}

/**
 * Phase 5: Seed Agricultural Supplies / Productions (Approvisionnements / Productions agricoles)
 * Creates idempotent supply records across cooperatives, members, and products
 * Generates Stocks (transactions), Hasproducts (stock updates), and Historiquesmembersstocks (member history)
 */
async function seedSuppliesProductions(isDevelopment: boolean = false): Promise<void> {
    console.log('\n===========================================');
    console.log('🌾 PHASE 5: AGRICULTURAL SUPPLIES / PRODUCTIONS');
    console.log('===========================================');

    // Fetch all required data
    const cooperatives = await Cooperatives.findAll({
        attributes: ['id', 'sigle', 'cooperative'],
    });

    const members = await Users.findAll({
        include: [
            {
                model: Roles,
                where: { id: 5 }, // Role 5 = client/member
                through: { attributes: [] },
                required: true,
            },
            {
                model: Hasmembers,
                as: 'memberships',
                attributes: ['TblEcomCooperativeId'],
                required: true,
            },
        ],
        attributes: ['id', 'email', 'phone'],
    });

    const products = await Produits.findAll({
        attributes: ['id', 'produit', 'id_category', 'id_unity'],
    });

    const units = await Unites.findAll({
        attributes: ['id', 'unity'],
    });

    const categories = await Categories.findAll({
        attributes: ['id', 'category'],
    });

    if (cooperatives.length === 0 || members.length === 0 || products.length === 0) {
        console.log('[Supply Seed] Missing required data (cooperatives, members, or products). Skipping Phase 5.');
        return;
    }

    // Build maps for quick lookup
    const memberCoopMap = new Map<number, number>();
    for (const member of members) {
        const hasmember = (member as any).memberships?.[0];
        if (hasmember && member.id !== undefined) {
            memberCoopMap.set(member.id, hasmember.TblEcomCooperativeId);
        }
    }

    // Filter members that belong to cooperatives
    const validMembers = members.filter(m => m.id !== undefined && memberCoopMap.has(m.id));

    // Helper: deterministic reference for idempotency
    const makeRef = (coopSigle: string, productName: string, memberId: number, date: Date): string => {
        const dateStr = date.toISOString().split('T')[0].replace(/-/g, '');
        const base = `${coopSigle}-${productName}-${memberId}-${dateStr}`;
        // Create a deterministic hash-like suffix
        let hash = 0;
        for (let i = 0; i < base.length; i++) {
            hash = ((hash << 5) - hash) + base.charCodeAt(i);
            hash |= 0;
        }
        return `SUP-${coopSigle}-${Math.abs(hash).toString(36).toUpperCase().padStart(8, '0')}`;
    };

    // Helper: deterministic transaction code for Stocks
    const makeTransaction = (coopSigle: string, productName: string, date: Date): string => {
        const dateStr = date.toISOString().split('T')[0].replace(/-/g, '');
        const base = `${coopSigle}-${productName}-${dateStr}-IN`;
        let hash = 0;
        for (let i = 0; i < base.length; i++) {
            hash = ((hash << 5) - hash) + base.charCodeAt(i);
            hash |= 0;
        }
        return `TRX-${coopSigle}-${Math.abs(hash).toString(36).toUpperCase().padStart(8, '0')}`;
    };

    // Configuration for supply generation
    const supplyConfigs: Array<{
        cooperativeIndex: number;
        memberCount: number;
        productCount: number;
        suppliesPerMember: number;
        statuses: Array<'pending' | 'validated' | 'delivered' | 'rejected'>;
        dateRange: { start: Date; end: Date };
    }> = [
        { cooperativeIndex: 0, memberCount: 4, productCount: 6, suppliesPerMember: 2, statuses: ['validated', 'delivered', 'pending'], dateRange: { start: new Date('2024-01-15'), end: new Date('2024-12-15') } },
        { cooperativeIndex: 1, memberCount: 5, productCount: 5, suppliesPerMember: 2, statuses: ['validated', 'delivered'], dateRange: { start: new Date('2024-02-01'), end: new Date('2024-11-30') } },
        { cooperativeIndex: 2, memberCount: 4, productCount: 4, suppliesPerMember: 3, statuses: ['validated', 'pending', 'rejected'], dateRange: { start: new Date('2024-03-01'), end: new Date('2024-10-31') } },
        { cooperativeIndex: 3, memberCount: 6, productCount: 7, suppliesPerMember: 1, statuses: ['validated', 'delivered', 'validated'], dateRange: { start: new Date('2024-01-20'), end: new Date('2024-12-20') } },
        { cooperativeIndex: 4, memberCount: 5, productCount: 6, suppliesPerMember: 2, statuses: ['validated', 'delivered'], dateRange: { start: new Date('2024-02-15'), end: new Date('2024-11-15') } },
        { cooperativeIndex: 5, memberCount: 4, productCount: 5, suppliesPerMember: 2, statuses: ['pending', 'validated'], dateRange: { start: new Date('2024-03-15'), end: new Date('2024-10-15') } },
        { cooperativeIndex: 6, memberCount: 5, productCount: 4, suppliesPerMember: 2, statuses: ['validated', 'delivered', 'rejected'], dateRange: { start: new Date('2024-01-10'), end: new Date('2024-12-10') } },
        { cooperativeIndex: 7, memberCount: 4, productCount: 5, suppliesPerMember: 3, statuses: ['validated', 'pending'], dateRange: { start: new Date('2024-02-20'), end: new Date('2024-11-20') } },
        { cooperativeIndex: 8, memberCount: 5, productCount: 6, suppliesPerMember: 1, statuses: ['validated', 'delivered'], dateRange: { start: new Date('2024-03-20'), end: new Date('2024-10-20') } },
        { cooperativeIndex: 9, memberCount: 6, productCount: 5, suppliesPerMember: 2, statuses: ['validated', 'rejected', 'pending'], dateRange: { start: new Date('2024-01-25'), end: new Date('2024-12-25') } },
    ];

    let totalStocksCreated = 0;
    let totalStocksExisting = 0;
    let totalHasProductsCreated = 0;
    let totalHasProductsExisting = 0;
    let totalHistoriesCreated = 0;
    let totalHistoriesExisting = 0;

    // Get the platform cooperative (id: 8) for createdby
    const platformCoop = cooperatives.find(c => c.sigle === 'KVG-PLAT') || cooperatives[0];
    const platformAdmin = await Users.findOne({
        where: { email: 'platform-admin@kivugreen.cd' },
        attributes: ['id'],
    });

    const createdById = platformAdmin?.id ?? 1;

    for (const config of supplyConfigs) {
        if (config.cooperativeIndex >= cooperatives.length) continue;

        const coop = cooperatives[config.cooperativeIndex];
        const coopId = coop.id;
        const coopSigle = coop.sigle;
        if (coopId === undefined || coopSigle === undefined) continue;

        const coopMembers = validMembers.filter(m => m.id !== undefined && memberCoopMap.get(m.id) === coopId).slice(0, config.memberCount);
        const coopProducts = products.slice(0, config.productCount);

        if (coopMembers.length === 0 || coopProducts.length === 0) continue;

        for (let memberIdx = 0; memberIdx < coopMembers.length; memberIdx++) {
            const member = coopMembers[memberIdx];
            const memberId = member.id;
            if (memberId === undefined) continue;

            for (let prodIdx = 0; prodIdx < coopProducts.length; prodIdx++) {
                const product = coopProducts[prodIdx];

                // Determine how many supply records for this member-product combo
                const supplyCount = config.suppliesPerMember;

                for (let supplyIdx = 0; supplyIdx < supplyCount; supplyIdx++) {
                    // Deterministic date based on indices
                    const daysRange = Math.floor((config.dateRange.end.getTime() - config.dateRange.start.getTime()) / (1000 * 60 * 60 * 24));
                    const dayOffset = (memberIdx * config.productCount * supplyCount + prodIdx * supplyCount + supplyIdx) * 7;
                    const supplyDate = new Date(config.dateRange.start.getTime() + (dayOffset % daysRange) * 24 * 60 * 60 * 1000);

                    // Format dates as YYYY-MM-DD strings for database
                    const supplyDateStr = supplyDate.toISOString().split('T')[0];

                    // Deterministic status
                    const status = config.statuses[(memberIdx + prodIdx + supplyIdx) % config.statuses.length];

                    // Quantité déterministe dans l'unité de vente du produit :
                    // 5 à 44 sacs pour un produit vendu au sac, sinon 50 à 499 kg/unités.
                    const fiche = CATALOGUE[product.produit];
                    const auSac = Boolean((product as any).id_emballage);
                    const baseQty = auSac
                        ? 5 + ((memberIdx * 37 + prodIdx * 13 + supplyIdx * 7) % 40)
                        : 50 + ((memberIdx * 37 + prodIdx * 13 + supplyIdx * 7) % 450);
                    const quantity = baseQty;

                    // Prix producteur du catalogue (par sac ou par kg), ±10 %.
                    const unitPrice = fiche
                        ? prixOffre({ ...fiche, sac_kg: auSac ? Number((product as any).equivalence_kg) || fiche.sac_kg : undefined }, memberIdx * 11 + prodIdx * 17 + supplyIdx * 5)
                        : Math.round(1000 * (0.8 + ((memberIdx * 11 + prodIdx * 17 + supplyIdx * 5) % 40) / 100));

                    // Commission (5-15%)
                    const commissionRate = 0.05 + ((memberIdx * 7 + prodIdx * 3 + supplyIdx * 2) % 10) / 100;
                    const priceWithCommission = Math.round(unitPrice * (1 + commissionRate));

                    // Deterministic expiration date (3-12 months from supply date)
                    const expMonths = 3 + ((memberIdx + prodIdx + supplyIdx) % 10);
                    const expirationDate = new Date(supplyDate);
                    expirationDate.setMonth(expirationDate.getMonth() + expMonths);
                    const expirationDateStr = expirationDate.toISOString().split('T')[0];

                    // Reference codes for idempotency
                    const transactionRef = makeTransaction(coopSigle, product.produit, supplyDate);
                    const supplyRef = makeRef(coopSigle, product.produit, memberId, supplyDate);

                    // Description
                    const description = `Approvisionnement ${product.produit} - ${coopSigle} - Membre ${memberId}`;

                    // Currency
                    const currency = 'CDF';

                    // Unit
                    const unit = units.find(u => u.id === product.id_unity) || units[0];

                    // Category
                    const category = categories.find(c => c.id === product.id_category) || categories[0];

                    // 1. Create Stocks entry (transaction record) - idempotent on transaction
                    const [stock, stockCreated] = await Stocks.findOrCreate({
                        where: { transaction: transactionRef },
                        defaults: {
                            transaction: transactionRef,
                            id_cooperative: coopId,
                            date_production: supplyDateStr,
                            date_expiration: expirationDateStr,
                            description,
                            createdby: createdById,
                        },
                    });

                    if (stockCreated) totalStocksCreated++;
                    else totalStocksExisting++;

                    const stockId = stock.id;
                    if (stockId === undefined) continue;

                    // 2. Create Hasproducts entry (stock update) - idempotent on unique combination (TblEcomCooperativeId, TblEcomProduitId)
                    // Note: Hasproducts uses id_membre (JSON) not TblEcomUserId
                    const productIdForKey = product.id;
                    if (productIdForKey === undefined) continue;

                    const hasProductKey = {
                        TblEcomCooperativeId: coopId,
                        TblEcomProduitId: productIdForKey,
                    };

                    const [hasProduct, hpCreated] = await Hasproducts.findOrCreate({
                        where: hasProductKey,
                        defaults: {
                            ...hasProductKey,
                            TblEcomStockId: stockId,
                            id_membre: [memberId], // JSON array of member IDs
                            TblEcomCategoryId: product.id_category ?? 0,
                            TblEcomUnitesmesureId: product.id_unity ?? 0,
                            qte: quantity,
                            prix_unitaire: unitPrice,
                            prix_plus_commission: priceWithCommission,
                            cout_approvisionnement: unitPrice,
                            est_en_ligne: true,
                            qte_en_ligne: quantity,
                            currency,
                            date_production: supplyDateStr,
                            tva: product.tva ?? 0.16,
                        },
                    });

                    if (hpCreated) totalHasProductsCreated++;
                    else totalHasProductsExisting++;

                    // 3. Create Historiquesmembersstocks entry (member history) - idempotent on available fields
                    // Using available fields: TblEcomCooperativeId, TblEcomUserId, TblEcomProduitId, qte, date_production, TblEcomCategoryId, TblEcomUnitesmesureId, TblEcomStockId

                    const productId = product.id;
                    if (productId === undefined) continue;

                    const historyKey = {
                        TblEcomCooperativeId: coopId,
                        TblEcomUserId: memberId,
                        TblEcomProduitId: productId,
                        TblEcomCategoryId: product.id_category ?? 0,
                        TblEcomUnitesmesureId: product.id_unity ?? 0,
                        TblEcomStockId: stockId,
                        date_production: supplyDateStr,
                    };

                    const [history, histCreated] = await Historiquesmembersstocks.findOrCreate({
                        where: historyKey,
                        defaults: {
                            ...historyKey,
                            qte: quantity,
                            qte_restante: quantity,
                            prix_unitaire: unitPrice,
                            currency,
                        },
                    });

                    if (histCreated) totalHistoriesCreated++;
                    else totalHistoriesExisting++;
                }
            }
        }
    }

    if (isDevelopment) {
        console.log('\n===========================================');
        console.log('🌾 AGRICULTURAL SUPPLIES / PRODUCTIONS (DEV MODE)');
        console.log('===========================================');
        console.log(`Stocks (transactions) created: ${totalStocksCreated}`);
        console.log(`Stocks already existed: ${totalStocksExisting}`);
        console.log(`Hasproducts (stock updates) created: ${totalHasProductsCreated}`);
        console.log(`Hasproducts already existed: ${totalHasProductsExisting}`);
        console.log(`Historiquesmembersstocks (member history) created: ${totalHistoriesCreated}`);
        console.log(`Historiquesmembersstocks already existed: ${totalHistoriesExisting}`);
        console.log('===========================================\n');
    }

    console.log('[Supply Seed] Phase 5 completed successfully');
}

/**
 * Phase 6: Seed Cooperative Sales (Ventes réalisées par plusieurs coopératives)
 * Creates idempotent sales records across 10+ cooperatives with proper associations:
 * - Commandes (orders) with transaction references
 * - Paiements (payments) linked to orders
 * - Codelivraisons (delivery codes) for validation
 * - Links to Hasproducts inventory for realistic product availability
 * - Varied states, dates, clients, drivers, payment records
 */
async function seedSales(): Promise<void> {
    console.log('\n===========================================');
    console.log('🛒 PHASE 6: COOPERATIVE SALES (VENTES COOPÉRATIVES)');
    console.log('===========================================');

    // Import models needed
    const { Commandes } = await import('../__models/model.commandes');
    const { Paiements } = await import('../__models/model.payements');
    const { Codelivraisons } = await import('../__models/model.codelivraison');
    const { Typelivraisons } = await import('../__models/model.typelivraison');
    const { Hasproducts } = await import('../__models/model.hasproducts');
    const { Users } = await import('../__models/model.users');
    const { Roles } = await import('../__models/model.roles');
    const { Hasmembers } = await import('../__models/model.hasmembers');
    const { Cooperatives } = await import('../__models/model.cooperatives');
    const { Produits } = await import('../__models/model.produits');
    const { Unites } = await import('../__models/model.unitemesures');
    const { Categories } = await import('../__models/model.categories');

    // Fetch all required data
    const cooperatives = await Cooperatives.findAll({
        attributes: ['id', 'sigle', 'cooperative'],
        limit: 11, // Platform + 10 seeded cooperatives
    });

    // Get customers (role 5 = client) - e-commerce clients
    const clients = await Users.findAll({
        include: [
            {
                model: Roles,
                where: { id: 5 }, // Role 5 = client
                through: { attributes: [] },
                required: true,
            },
        ],
        attributes: ['id', 'email', 'phone', 'nom', 'postnom', 'prenom'],
        limit: 20,
    });

    // Get delivery drivers (role 4 = agent/livreur)
    const drivers = await Users.findAll({
        include: [
            {
                model: Roles,
                where: { id: 4 }, // Role 4 = agent
                through: { attributes: [] },
                required: true,
            },
        ],
        attributes: ['id', 'email', 'phone', 'nom', 'postnom', 'prenom', 'isvalidated'],
        limit: 20,
    });

    // Get products that have inventory in Hasproducts
    // Fetch Hasproducts first, then separately fetch related data to avoid association issues
    const hasProductsRaw = await Hasproducts.findAll({
        attributes: ['id', 'qte', 'prix_unitaire', 'prix_plus_commission', 'currency', 'TblEcomCooperativeId', 'TblEcomProduitId', 'TblEcomUnitesmesureId', 'TblEcomCategoryId'],
    });

    // Fetch related data separately
    const products = await Produits.findAll({
        attributes: ['id', 'produit', 'id_category', 'id_unity', 'id_emballage', 'equivalence_kg'],
    });
    const units = await Unites.findAll({
        attributes: ['id', 'unity'],
    });
    const categories = await Categories.findAll({
        attributes: ['id', 'category'],
    });

    // Build maps for quick lookup
    const productMap = new Map(products.map(p => [p.id, p]));
    const unitMap = new Map(units.map(u => [u.id, u]));
    const categoryMap = new Map(categories.map(c => [c.id, c]));

    // Build enhanced hasProducts with related data
    const hasProducts = hasProductsRaw.map(hp => ({
        ...hp.toJSON(),
        Produit: productMap.get(hp.TblEcomProduitId),
        Unite: unitMap.get(hp.TblEcomUnitesmesureId),
        Category: categoryMap.get(hp.TblEcomCategoryId),
    })).filter(hp => hp.Produit); // Filter out any without product

    // Get delivery types
    const deliveryTypes = await Typelivraisons.findAll({
        attributes: ['id', 'type', 'description', 'frais_livraison'],
    });

    // Get platform admin for createdby
    const platformAdmin = await Users.findOne({
        where: { email: 'platform-admin@kivugreen.cd' },
        attributes: ['id'],
    });
    const createdById = platformAdmin?.id ?? 1;

    // Debug: log counts
    console.log(`[Sales Seed] Debug: cooperatives=${cooperatives.length}, clients=${clients.length}, drivers=${drivers.length}, hasProducts=${hasProducts.length}, deliveryTypes=${deliveryTypes.length}`);
    console.log(`[Sales Seed] Debug: cooperatives:`, cooperatives.map(c => `${c.sigle}(id:${c.id})`).join(', '));
    if (hasProducts.length > 0) {
        console.log(`[Sales Seed] Debug: hasProducts sample:`, hasProducts.slice(0,3).map(hp => `${hp.TblEcomCooperativeId}-${hp.TblEcomProduitId}-qte:${hp.qte}`).join(', '));
    }

    if (cooperatives.length === 0 || clients.length === 0 || drivers.length === 0 || hasProducts.length === 0 || deliveryTypes.length === 0) {
        console.log('[Sales Seed] Missing required data. Skipping Phase 6.');
        return;
    }

    // Filter to active drivers (isvalidated = 1)
    const activeDrivers = drivers.filter(d => d.isvalidated === 1);
    const availableDrivers = activeDrivers.length > 0 ? activeDrivers : drivers;

    // Build product availability map by cooperative
    const productByCoop = new Map<number, typeof hasProducts>();
    for (const hp of hasProducts) {
        const coopId = hp.TblEcomCooperativeId;
        if (!productByCoop.has(coopId)) {
            productByCoop.set(coopId, []);
        }
        productByCoop.get(coopId)!.push(hp);
    }

    // Helper: deterministic transaction reference for sales (VNT- prefix for ventes)
    const makeTransactionRef = (coopSigle: string, productName: string, clientId: number, date: Date): string => {
        const dateStr = date.toISOString().split('T')[0].replace(/-/g, '');
        const base = `${coopSigle}-${productName}-${clientId}-${dateStr}-SALE`;
        let hash = 0;
        for (let i = 0; i < base.length; i++) {
            hash = ((hash << 5) - hash) + base.charCodeAt(i);
            hash |= 0;
        }
        return `VNT-${coopSigle}-${Math.abs(hash).toString(36).toUpperCase().padStart(8, '0')}`;
    };

    // Helper: deterministic payment reference
    const makePaymentRef = (transactionRef: string): string => {
        const base = `PAY-${transactionRef}`;
        let hash = 0;
        for (let i = 0; i < base.length; i++) {
            hash = ((hash << 5) - hash) + base.charCodeAt(i);
            hash |= 0;
        }
        return `PAY-${Math.abs(hash).toString(36).toUpperCase().padStart(10, '0')}`;
    };

    // Helper: deterministic delivery code (6 digits)
    const makeDeliveryCode = (transactionRef: string): string => {
        let hash = 0;
        for (let i = 0; i < transactionRef.length; i++) {
            hash = ((hash << 5) - hash) + transactionRef.charCodeAt(i);
            hash |= 0;
        }
        return Math.abs(hash).toString().padStart(6, '0').slice(0, 6);
    };

    // Configuration for sales generation across 10+ cooperatives
    // Target: 40-60 sales total
    const saleConfigs: Array<{
        cooperativeIndex: number;
        salesCount: number;
        states: Array<0 | 1 | 2 | 3 | 4>;
        paymentStatuses: Array<0 | 1 | 2>;
        dateRange: { start: Date; end: Date };
    }> = [
        { cooperativeIndex: 0, salesCount: 5, states: [4, 4, 2, 3, 1], paymentStatuses: [1, 1, 0, 1, 2], dateRange: { start: new Date('2024-01-15'), end: new Date('2024-12-15') } },      // CAKN
        { cooperativeIndex: 1, salesCount: 5, states: [4, 2, 4, 0, 4], paymentStatuses: [1, 1, 1, 0, 1], dateRange: { start: new Date('2024-02-01'), end: new Date('2024-11-30') } },      // UPR
        { cooperativeIndex: 2, salesCount: 6, states: [4, 4, 2, 4, 3, 4], paymentStatuses: [1, 1, 0, 1, 1, 1], dateRange: { start: new Date('2024-03-01'), end: new Date('2024-10-31') } },      // CCKC
        { cooperativeIndex: 3, salesCount: 5, states: [4, 2, 4, 4, 2], paymentStatuses: [1, 0, 1, 1, 1], dateRange: { start: new Date('2024-01-20'), end: new Date('2024-12-20') } },      // FPE
        { cooperativeIndex: 4, salesCount: 4, states: [4, 4, 4, 1], paymentStatuses: [1, 1, 1, 2], dateRange: { start: new Date('2024-02-15'), end: new Date('2024-11-15') } },      // CGKE
        { cooperativeIndex: 5, salesCount: 4, states: [4, 2, 0, 3], paymentStatuses: [1, 1, 0, 1], dateRange: { start: new Date('2024-03-15'), end: new Date('2024-10-15') } },      // GPM
        { cooperativeIndex: 6, salesCount: 4, states: [4, 4, 2, 4], paymentStatuses: [1, 1, 0, 1], dateRange: { start: new Date('2024-01-10'), end: new Date('2024-12-10') } },      // ACW
        { cooperativeIndex: 7, salesCount: 5, states: [4, 2, 4, 4, 3], paymentStatuses: [1, 0, 1, 1, 1], dateRange: { start: new Date('2024-02-20'), end: new Date('2024-11-20') } },      // CAS
        { cooperativeIndex: 8, salesCount: 5, states: [4, 4, 2, 4, 4], paymentStatuses: [1, 1, 0, 1, 1], dateRange: { start: new Date('2024-03-20'), end: new Date('2024-10-20') } },      // RPM
        { cooperativeIndex: 9, salesCount: 4, states: [4, 4, 1, 2], paymentStatuses: [1, 1, 2, 0], dateRange: { start: new Date('2024-01-25'), end: new Date('2024-12-25') } },      // GAPI
        { cooperativeIndex: 10, salesCount: 3, states: [4, 2, 4], paymentStatuses: [1, 0, 1], dateRange: { start: new Date('2024-02-10'), end: new Date('2024-11-10') } },     // KVG-PLAT (platform)
    ];

    // Total expected sales: 50 (within 40-60 range)
    const totalExpectedSales = saleConfigs.reduce((sum, c) => sum + c.salesCount, 0);

    let totalSalesCreated = 0;
    let totalSalesExisting = 0;
    let totalPaymentsCreated = 0;
    let totalPaymentsExisting = 0;
    let totalDeliveryCodesCreated = 0;
    let totalDeliveryCodesExisting = 0;

    for (const config of saleConfigs) {
        if (config.cooperativeIndex >= cooperatives.length) continue;

        const coop = cooperatives[config.cooperativeIndex];
        const coopId = coop.id;
        const coopSigle = coop.sigle;
        if (coopId === undefined || coopSigle === undefined) continue;

        const coopProducts = productByCoop.get(coopId) || [];

        if (coopProducts.length === 0) {
            // Fallback: use any products if this cooperative has no Hasproducts entries
            console.log(`[Sales Seed] Cooperative ${coopSigle} has no Hasproducts, using fallback products`);
            continue;
        }

        for (let saleIdx = 0; saleIdx < config.salesCount; saleIdx++) {
            // Pick a product (cycle through available products)
            const productIndex = saleIdx % coopProducts.length;
            const hp = coopProducts[productIndex];
            const produit = hp.Produit;
            const unite = hp.Unite;
            const category = hp.Category;

            if (!produit) continue; // Skip if no product found

            // Pick client (cycle through clients)
            const clientIndex = (config.cooperativeIndex * config.salesCount + saleIdx) % clients.length;
            const client = clients[clientIndex];

            // Pick driver (cycle through active drivers)
            const driverIndex = (config.cooperativeIndex * config.salesCount + saleIdx) % availableDrivers.length;
            const driver = availableDrivers[driverIndex];

            // Pick delivery type
            const deliveryType = deliveryTypes[saleIdx % deliveryTypes.length];

            // Deterministic date
            const daysRange = Math.floor((config.dateRange.end.getTime() - config.dateRange.start.getTime()) / (1000 * 60 * 60 * 24));
            const dayOffset = (saleIdx * 3 + config.cooperativeIndex * 7) % Math.max(1, daysRange);
            const saleDate = new Date(config.dateRange.start.getTime() + dayOffset * 24 * 60 * 60 * 1000);
            const createdAtStr = saleDate.toISOString().slice(0, 19).replace('T', ' '); // YYYY-MM-DD HH:MM:SS

            // Deterministic state and payment status
            const state = config.states[saleIdx % config.states.length];
            const paymentStatus = config.paymentStatuses[saleIdx % config.paymentStatuses.length];

            // Quantity: 1-10 units (respecting available stock)
            const availableQty = hp.qte || 100;
            const maxQty = Math.min(10, Math.max(1, Math.floor(availableQty * 0.1))); // Max 10% of stock, min 1
            const quantity = 1 + ((saleIdx * 7 + config.cooperativeIndex * 3) % maxQty);

            // Unit price from Hasproducts (prix_plus_commission or prix_unitaire)
            const unitPrice = hp.prix_plus_commission || hp.prix_unitaire || 1000;
            const totalPrice = Math.round(unitPrice * quantity);

            // Delivery fee
            const deliveryFee = deliveryType.frais_livraison || 0;
            const finalTotalPrice = totalPrice + deliveryFee;

            // Currency
            const currency = hp.currency || 'CDF';

            // Client phone (for payment)
            const paymentPhone = client.phone || '';
            const clientId = client.id;
            if (clientId === undefined) continue;

            // Description
            const description = `Vente ${produit.produit} - ${coopSigle} - Client ${clientId}`;

            // Deterministic references
            const transactionRef = makeTransactionRef(coopSigle, produit.produit, clientId, saleDate);
            const paymentRef = makePaymentRef(transactionRef);
            const deliveryCode = makeDeliveryCode(transactionRef);

            const productId = produit.id;
            const productUnityId = produit.id_unity;
            const deliveryTypeId = deliveryType.id;
            const driverId = driver.id;
            if (productId === undefined || productUnityId === undefined || deliveryTypeId === undefined || driverId === undefined) continue;

            // 1. Create Commande (order) - idempotent on transaction
            const [commande, cmdCreated] = await Commandes.findOrCreate({
                where: { transaction: transactionRef },
                defaults: {
                    transaction: transactionRef,
                    real_transaction: transactionRef,
                    id_produit: productId,
                    qte: quantity,
                    prix_total: finalTotalPrice,
                    prix_unit: unitPrice,
                    currency,
                    payament_phone: paymentPhone || '',
                    type_livraison: deliveryTypeId,
                    id_unity: productUnityId,
                    id_cooperative: coopId,
                    state,
                    createdby: createdById,
                    updatedby: state === 4 ? driverId : 0,
                    description,
                    is_pending: state === 0 ? 1 : 0,
                    shipped_to: coop.adresse || 'Adresse non spécifiée',
                },
            });

            if (cmdCreated) totalSalesCreated++;
            else totalSalesExisting++;

            // 2. Create Paiement (payment) - idempotent on reference
            const [payment, payCreated] = await Paiements.findOrCreate({
                where: { reference: paymentRef },
                defaults: {
                    reference: paymentRef,
                    realref: transactionRef,
                    customer_phone: paymentPhone || '',
                    phone: paymentPhone || '',
                    amount: finalTotalPrice,
                    currency,
                    category: 1, // vente category
                    description: `Paiement pour commande ${transactionRef}`,
                    status: paymentStatus,
                    createdby: createdById,
                },
            });

            if (payCreated) totalPaymentsCreated++;
            else totalPaymentsExisting++;

            // 3. Create Codelivraison (delivery code) for orders that are in delivery states (2, 3, 4)
            // Only create if state allows delivery validation
            if ([2, 3, 4].includes(state)) {
                const [codeLivraison, cdCreated] = await Codelivraisons.findOrCreate({
                    where: { id_transaction: transactionRef },
                    defaults: {
                        id_transaction: transactionRef,
                        id_livreur: driver.id,
                        id_customer: client.id,
                        code_livraison: deliveryCode,
                        description: JSON.stringify({
                            transaction: transactionRef,
                            driver_id: driver.id,
                            customer_id: client.id,
                            cooperative_id: coop.id,
                        }),
                    },
                });

                if (cdCreated) totalDeliveryCodesCreated++;
                else totalDeliveryCodesExisting++;
            }
        }
    }

    if (isDevelopment) {
        console.log('\n===========================================');
        console.log('🛒 COOPERATIVE SALES (VENTES COOPÉRATIVES) - DEV MODE');
        console.log('===========================================');
        console.log(`Target cooperatives: ${saleConfigs.length}`);
        console.log(`Expected total sales: ${totalExpectedSales}`);
        console.log(`Commandes (orders) created: ${totalSalesCreated}`);
        console.log(`Commandes already existed: ${totalSalesExisting}`);
        console.log(`Paiements (payments) created: ${totalPaymentsCreated}`);
        console.log(`Paiements already existed: ${totalPaymentsExisting}`);
        console.log(`Codelivraisons (delivery codes) created: ${totalDeliveryCodesCreated}`);
        console.log(`Codelivraisons already existed: ${totalDeliveryCodesExisting}`);
        console.log('===========================================\n');
    }

    console.log('[Sales Seed] Phase 6 completed successfully');
}

/**
 * Phase 7: Seed Credit Requests (Demandes de crédit de plusieurs coopératives et de plusieurs membres)
 * Creates idempotent credit requests across multiple cooperatives (formelle/informelle) and members
 * Supports both cooperative-level requests (memberId = null) and member-level requests
 * Statuses: 0=en attente, 1=validée, 2=en examen, 3=rejetée
 */
/**
 * Phase 7: Seed Credit Requests (Demandes de crédit de plusieurs coopératives et de plusieurs membres)
 * Creates idempotent credit requests across multiple cooperatives (formelle/informelle) and members
 * Supports both cooperative-level requests (id_user = coop admin) and member-level requests (id_user = member)
 * Statuses: 0=en attente, 1=validée, 2=en examen, 3=rejetée
 * Idempotency: Uses deterministic unique codes embedded in the motif field (e.g., "CRD-CAKN-COOP-20240115-A1B2C3D4 | Achat intrants...")
 */
async function seedCredits(): Promise<void> {
    console.log('\n===========================================');
    console.log('💰 PHASE 7: CREDIT REQUESTS (DEMANDES DE CRÉDIT)');
    console.log('===========================================');

    // Import models needed
    const { Users } = await import('../__models/model.users');
    const { Roles } = await import('../__models/model.roles');
    const { Hasmembers } = await import('../__models/model.hasmembers');
    const { Cooperatives } = await import('../__models/model.cooperatives');
    const { Categoriescooperatives } = await import('../__models/model.categscooperatives');

    // Fetch all required data
    const cooperatives = await Cooperatives.findAll({
        attributes: ['id', 'sigle', 'cooperative', 'isformel', 'id_category'],
        limit: 11, // Platform + 10 seeded cooperatives
    });

    // Fetch categories separately (no association defined)
    const categories = await Categoriescooperatives.findAll({
        attributes: ['id', 'category'],
    });
    const categoryMap = new Map(categories.map(c => [c.id, c.category]));

    // Get members (role 5 = client) who have Hasmembers entries
    const members = await Users.findAll({
        include: [
            {
                model: Roles,
                where: { id: 5 }, // Role 5 = client/member
                through: { attributes: [] },
                required: true,
            },
            {
                model: Hasmembers,
                as: 'memberships',
                attributes: ['TblEcomCooperativeId'],
                required: true,
            },
        ],
        attributes: ['id', 'email', 'phone', 'nom', 'postnom', 'prenom'],
        limit: 150, // Up to 10 members per cooperative * 11 cooperatives
    });

    // Get platform admin for cooperative-level requests
    const platformAdmin = await Users.findOne({
        where: { email: 'platform-admin@kivugreen.cd' },
        attributes: ['id'],
    });

    // Debug: log counts
    console.log(`[Credit Seed] Debug: cooperatives=${cooperatives.length}, members=${members.length}`);

    if (cooperatives.length === 0 || members.length === 0) {
        console.log('[Credit Seed] Missing required data (cooperatives or members). Skipping Phase 7.');
        return;
    }

    // Build member-to-cooperative map
    const memberCoopMap = new Map<number, number>();
    for (const member of members) {
        const hasmember = (member as any).memberships?.[0];
        if (hasmember && member.id !== undefined) {
            memberCoopMap.set(member.id, hasmember.TblEcomCooperativeId);
        }
    }

    // Filter members that belong to cooperatives
    const validMembers = members.filter(m => m.id !== undefined && memberCoopMap.has(m.id));

    // Group members by cooperative
    const membersByCoop = new Map<number, typeof validMembers>();
    for (const member of validMembers) {
        if (member.id === undefined) continue;
        const coopId = memberCoopMap.get(member.id)!;
        if (!membersByCoop.has(coopId)) {
            membersByCoop.set(coopId, []);
        }
        membersByCoop.get(coopId)!.push(member);
    }

    // Helper: deterministic unique code for idempotency (embedded in motif)
    const makeCreditCode = (coopSigle: string, memberId: number | null, date: Date, isCoopLevel: boolean, index: number): string => {
        const dateStr = date.toISOString().split('T')[0].replace(/-/g, '');
        const base = `${coopSigle}-${isCoopLevel ? 'COOP' : `MEM${memberId}`}-${dateStr}-${index}-CREDIT`;
        let hash = 0;
        for (let i = 0; i < base.length; i++) {
            hash = ((hash << 5) - hash) + base.charCodeAt(i);
            hash |= 0;
        }
        return `CRD-${Math.abs(hash).toString(36).toUpperCase().padStart(8, '0')}`;
    };

    // Credit purposes (motifs) by category
    const creditMotifs = {
        cooperative: [
            'Achat intrants agricoles (semences, engrais) pour la campagne',
            'Préparation des terres et irrigation',
            'Construction/réhabilitation entrepôts de stockage',
            'Achat matériel agricole (tracteur, motoculteur, pulvérisateur)',
            'Fonds de roulement pour collecte et commercialisation',
            'Transformation et conditionnement produits agricoles',
            'Formation et appui technique aux membres',
            'Certification bio / commerce équitable',
        ],
        member: [
            'Achat semences et engrais pour ma parcelle',
            'Préparation du sol et labour de mon champ',
            'Achat petit matériel (houe, pulvérisateur, arrosoir)',
            'Irrigation et système d\'arrosage',
            'Stockage post-récolte (sacs, silo, séchoir)',
            'Transformation artisanale (farine, huile, jus)',
            'Frais de transport vers le marché',
            'Diversification cultures (nouvelles variétés)',
        ],
    };

    // Configuration for credit generation
    // Target: ~12 cooperative-level credits + ~24 member-level credits = ~36 total
    const creditConfigs: Array<{
        cooperativeIndex: number;
        coopLevelCredits: number;
        memberLevelCredits: number;
        membersPerCoop: number;
        statuses: Array<0 | 1 | 2 | 3>;
        currencies: Array<'CDF' | 'USD'>;
        dateRange: { start: Date; end: Date };
        montantRangeCoop: { min: number; max: number };
        montantRangeMember: { min: number; max: number };
    }> = [
        { cooperativeIndex: 0, coopLevelCredits: 2, memberLevelCredits: 3, membersPerCoop: 2, statuses: [0, 1, 2], currencies: ['CDF', 'USD'], dateRange: { start: new Date('2024-01-15'), end: new Date('2024-12-15') }, montantRangeCoop: { min: 500000, max: 5000000 }, montantRangeMember: { min: 100000, max: 1000000 } },      // CAKN - Formelle, Petite
        { cooperativeIndex: 1, coopLevelCredits: 1, memberLevelCredits: 2, membersPerCoop: 2, statuses: [1, 0], currencies: ['CDF'], dateRange: { start: new Date('2024-02-01'), end: new Date('2024-11-30') }, montantRangeCoop: { min: 300000, max: 3000000 }, montantRangeMember: { min: 50000, max: 500000 } },      // UPR - Formelle, Petite
        { cooperativeIndex: 2, coopLevelCredits: 2, memberLevelCredits: 3, membersPerCoop: 3, statuses: [2, 1, 0], currencies: ['CDF', 'USD'], dateRange: { start: new Date('2024-03-01'), end: new Date('2024-10-31') }, montantRangeCoop: { min: 1000000, max: 10000000 }, montantRangeMember: { min: 200000, max: 2000000 } },     // CCKC - Formelle, Moyenne
        { cooperativeIndex: 3, coopLevelCredits: 2, memberLevelCredits: 3, membersPerCoop: 3, statuses: [1, 1, 2], currencies: ['CDF', 'USD'], dateRange: { start: new Date('2024-01-20'), end: new Date('2024-12-20') }, montantRangeCoop: { min: 1000000, max: 10000000 }, montantRangeMember: { min: 200000, max: 2000000 } },     // FPE - Formelle, Moyenne
        { cooperativeIndex: 4, coopLevelCredits: 2, memberLevelCredits: 2, membersPerCoop: 2, statuses: [1, 0], currencies: ['USD'], dateRange: { start: new Date('2024-02-15'), end: new Date('2024-11-15') }, montantRangeCoop: { min: 5000000, max: 50000000 }, montantRangeMember: { min: 500000, max: 5000000 } },    // CGKE - Formelle, Grande
        { cooperativeIndex: 5, coopLevelCredits: 1, memberLevelCredits: 2, membersPerCoop: 2, statuses: [0, 3], currencies: ['CDF'], dateRange: { start: new Date('2024-03-15'), end: new Date('2024-10-15') }, montantRangeCoop: { min: 200000, max: 2000000 }, montantRangeMember: { min: 50000, max: 500000 } },      // GPM - Informelle, Petite
        { cooperativeIndex: 6, coopLevelCredits: 1, memberLevelCredits: 2, membersPerCoop: 2, statuses: [2, 1], currencies: ['CDF'], dateRange: { start: new Date('2024-01-10'), end: new Date('2024-12-10') }, montantRangeCoop: { min: 200000, max: 2000000 }, montantRangeMember: { min: 50000, max: 500000 } },      // ACW - Informelle, Petite
        { cooperativeIndex: 7, coopLevelCredits: 1, memberLevelCredits: 3, membersPerCoop: 3, statuses: [0, 1, 2], currencies: ['CDF', 'USD'], dateRange: { start: new Date('2024-02-20'), end: new Date('2024-11-20') }, montantRangeCoop: { min: 500000, max: 5000000 }, montantRangeMember: { min: 100000, max: 1000000 } },      // CAS - Informelle, Moyenne
        { cooperativeIndex: 8, coopLevelCredits: 1, memberLevelCredits: 2, membersPerCoop: 2, statuses: [1, 0], currencies: ['CDF', 'USD'], dateRange: { start: new Date('2024-03-20'), end: new Date('2024-10-20') }, montantRangeCoop: { min: 500000, max: 5000000 }, montantRangeMember: { min: 100000, max: 1000000 } },      // RPM - Informelle, Moyenne
        { cooperativeIndex: 9, coopLevelCredits: 1, memberLevelCredits: 2, membersPerCoop: 2, statuses: [0, 3, 1], currencies: ['CDF'], dateRange: { start: new Date('2024-01-25'), end: new Date('2024-12-25') }, montantRangeCoop: { min: 1000000, max: 10000000 }, montantRangeMember: { min: 200000, max: 2000000 } },     // GAPI - Informelle, Grande
        { cooperativeIndex: 10, coopLevelCredits: 0, memberLevelCredits: 1, membersPerCoop: 1, statuses: [1], currencies: ['CDF'], dateRange: { start: new Date('2024-02-10'), end: new Date('2024-11-10') }, montantRangeCoop: { min: 100000, max: 1000000 }, montantRangeMember: { min: 50000, max: 500000 } },       // KVG-PLAT - Platform
    ];

    let totalCreditsCreated = 0;
    let totalCreditsExisting = 0;
    let totalCoopCredits = 0;
    let totalMemberCredits = 0;

    const createdById = platformAdmin?.id ?? 1;

    // Status labels for logging
    const statusLabels = ['en attente', 'validée', 'en examen', 'rejetée'];

    for (const config of creditConfigs) {
        if (config.cooperativeIndex >= cooperatives.length) continue;

        const coop = cooperatives[config.cooperativeIndex];
        const coopId = coop.id;
        const coopSigle = coop.sigle;
        if (coopId === undefined || coopSigle === undefined) continue;

        const coopMembers = (membersByCoop.get(coopId) || []).slice(0, config.membersPerCoop);
        const isFormelle = coop.isformel === 1;
        const coopCategory = categoryMap.get(coop.id_category) || 'Inconnue';

        console.log(`[Credit Seed] Processing ${coopSigle} (${isFormelle ? 'Formelle' : 'Informelle'}, ${coopCategory}) - ${config.coopLevelCredits} coop + ${config.memberLevelCredits} member credits`);

        // --- Cooperative-level credits ---
        for (let i = 0; i < config.coopLevelCredits; i++) {
            // Deterministic date
            const daysRange = Math.floor((config.dateRange.end.getTime() - config.dateRange.start.getTime()) / (1000 * 60 * 60 * 24));
            const dayOffset = (i * 17 + config.cooperativeIndex * 13) % Math.max(1, daysRange);
            const creditDate = new Date(config.dateRange.start.getTime() + dayOffset * 24 * 60 * 60 * 1000);

            // Deterministic status
            const status = config.statuses[i % config.statuses.length];

            // Deterministic currency
            const currency = config.currencies[i % config.currencies.length];

            // Deterministic montant
            const baseMontant = config.montantRangeCoop.min + ((i * 23 + config.cooperativeIndex * 19) % (config.montantRangeCoop.max - config.montantRangeCoop.min));
            const montant = currency === 'USD' ? Math.round(baseMontant / 2800) : baseMontant; // ~2800 CDF/USD

            // Deterministic motif with unique code for idempotency
            const motifIndex = (i + config.cooperativeIndex * 3) % creditMotifs.cooperative.length;
            const baseMotif = creditMotifs.cooperative[motifIndex];
            const uniqueCode = makeCreditCode(coopSigle, null, creditDate, true, i);
            const motif = `${uniqueCode} | ${baseMotif}`;

            // Deterministic repayment period (6-36 months for cooperatives)
            const periode_remboursement = 6 + ((i * 7 + config.cooperativeIndex * 5) % 30);

            // Create credit request - idempotent on unique motif code
            const creditDateStr = creditDate.toISOString().slice(0, 19).replace('T', ' '); // YYYY-MM-DD HH:MM:SS

            // Demande DE LA COOPÉRATIVE : type_credit='cooperative', sans membre
            // (comme controller.credits.ts add()). Les lignes créées par
            // d'anciennes versions de ce seed (id_user = admin, type 'member')
            // sont reclassées ici, puis retrouvées par leur motif unique.
            await Credits.update(
                { type_credit: 'cooperative', id_user: null as any },
                { where: { id_cooperative: coopId, motif, type_credit: 'member' } },
            );
            const [credit, creditCreated] = await Credits.findOrCreate({
                where: {
                    id_cooperative: coopId,
                    motif: motif, // Unique motif with embedded code ensures idempotency
                },
                defaults: {
                    id_cooperative: coopId,
                    id_user: null as any,
                    type_credit: 'cooperative',
                    montant,
                    currency,
                    motif,
                    status,
                    periode_remboursement,
                    createdat: creditDateStr,
                    created_at: creditDateStr,
                },
            });

            if (creditCreated) {
                totalCreditsCreated++;
                totalCoopCredits++;
                console.log(`  ✓ Created coop credit: ${coopSigle} - ${montant} ${currency} - ${statusLabels[status]} - ${motif.substring(0, 50)}...`);
            } else {
                totalCreditsExisting++;
                console.log(`  ⊙ Existing coop credit: ${coopSigle} - ${motif.substring(0, 50)}...`);
            }
        }

        // --- Member-level credits ---
        for (let i = 0; i < config.memberLevelCredits; i++) {
            if (coopMembers.length === 0) break;

            // Pick member (cycle through available members)
            const member = coopMembers[i % coopMembers.length];
            const memberId = member.id;
            if (memberId === undefined) continue;

            // Deterministic date
            const daysRange = Math.floor((config.dateRange.end.getTime() - config.dateRange.start.getTime()) / (1000 * 60 * 60 * 24));
            const dayOffset = ((i + 5) * 17 + config.cooperativeIndex * 13) % Math.max(1, daysRange);
            const creditDate = new Date(config.dateRange.start.getTime() + dayOffset * 24 * 60 * 60 * 1000);

            // Deterministic status
            const status = config.statuses[i % config.statuses.length];

            // Deterministic currency
            const currency = config.currencies[i % config.currencies.length];

            // Deterministic montant (smaller for members)
            const baseMontant = config.montantRangeMember.min + ((i * 29 + config.cooperativeIndex * 23) % (config.montantRangeMember.max - config.montantRangeMember.min));
            const montant = currency === 'USD' ? Math.round(baseMontant / 2800) : baseMontant; // ~2800 CDF/USD

            // Deterministic motif with unique code for idempotency
            const motifIndex = (i + config.cooperativeIndex * 5 + 7) % creditMotifs.member.length;
            const baseMotif = creditMotifs.member[motifIndex];
            const uniqueCode = makeCreditCode(coopSigle, memberId, creditDate, false, i);
            const motif = `${uniqueCode} | ${baseMotif}`;

            // Deterministic repayment period (3-24 months for members)
            const periode_remboursement = 3 + ((i * 11 + config.cooperativeIndex * 7) % 21);

            // Create credit request - idempotent on unique motif code
            const creditDateStr = creditDate.toISOString().slice(0, 19).replace('T', ' '); // YYYY-MM-DD HH:MM:SS

            const [credit, creditCreated] = await Credits.findOrCreate({
                where: {
                    id_cooperative: coopId,
                    id_user: memberId, // Member creates the request
                    motif: motif, // Unique motif with embedded code ensures idempotency
                },
                defaults: {
                    id_cooperative: coopId,
                    id_user: memberId,
                    montant,
                    currency,
                    motif,
                    status,
                    periode_remboursement,
                    createdat: creditDateStr,
                    created_at: creditDateStr,
                },
            });

            if (creditCreated) {
                totalCreditsCreated++;
                totalMemberCredits++;
                console.log(`  ✓ Created member credit: ${coopSigle} - Membre ${memberId} - ${montant} ${currency} - ${statusLabels[status]} - ${motif.substring(0, 50)}...`);
            } else {
                totalCreditsExisting++;
                console.log(`  ⊙ Existing member credit: ${coopSigle} - Membre ${memberId} - ${motif.substring(0, 50)}...`);
            }
        }
    }

    // Summary
    console.log('\n===========================================');
    console.log('💰 CREDIT REQUESTS (DEMANDES DE CRÉDIT) - DEV MODE');
    console.log('===========================================');
    console.log(`Target cooperatives: ${creditConfigs.length}`);
    console.log(`Total cooperative-level credits: ${totalCoopCredits}`);
    console.log(`Total member-level credits: ${totalMemberCredits}`);
    console.log(`Total credits created: ${totalCreditsCreated}`);
    console.log(`Total credits already existed: ${totalCreditsExisting}`);
    console.log(`Status breakdown: 0=en attente, 1=validée, 2=en examen, 3=rejetée`);
    console.log('===========================================\n');

    console.log('[Credit Seed] Phase 7 completed successfully');
}

export { seedCredits };

/**
 * Catalogue des emballages : seul le sac bande rouge a une contenance de
 * référence connue (170 kg de pommes de terre) ; les autres sacs se créent
 * dans l'admin avec leurs vraies mesures.
 */
async function seedEmballages(): Promise<void> {
    const [sac, cree] = await Emballages.findOrCreate({ where: { nom: SAC_BANDE_ROUGE.nom }, defaults: SAC_BANDE_ROUGE as any });
    logSeed(`${cree ? 'Created' : 'Exists'} emballage: ${sac.nom} (${sac.capacite_kg} kg)`);
}

/**
 * Zones de livraison de DÉMONSTRATION (tarifs fictifs, entrepôts marqués TEST).
 * Créées seulement si aucune zone n'existe : on ne touche jamais aux vraies zones.
 */
async function seedZonesLivraison(): Promise<void> {
    if (await ZonesLivraison.count() > 0) { logSeed('Zones de livraison déjà présentes : ignoré'); return; }
    const sac = await Emballages.findOne({ where: { nom: SAC_BANDE_ROUGE.nom } });
    const tarifs = (cdf: number) => (sac ? { [String(sac.id)]: cdf } : null);
    const zones: any[] = [
        { ville: 'Goma', province: 'Nord-Kivu', est_entrepot: true, nom_entrepot: 'Entrepôt Goma (TEST)', prix_kg: 150, forfait_entrepot: 0, forfait_proximite: 5000, forfait_domicile: 10000, delai_min_jours: 1, delai_max_jours: 2, tarifs_emballage: tarifs(25000), ordre: 1, actif: true },
        { ville: 'Bukavu', province: 'Sud-Kivu', est_entrepot: true, nom_entrepot: 'Entrepôt Bukavu (TEST)', prix_kg: 250, forfait_entrepot: 0, forfait_proximite: 7000, forfait_domicile: 12000, delai_min_jours: 2, delai_max_jours: 4, tarifs_emballage: tarifs(40000), ordre: 2, actif: true },
        { ville: 'Beni', province: 'Nord-Kivu', est_entrepot: false, prix_kg: 400, forfait_proximite: 10000, forfait_domicile: 15000, delai_min_jours: 3, delai_max_jours: 6, tarifs_emballage: tarifs(65000), ordre: 3, actif: true },
    ];
    for (const z of zones) await ZonesLivraison.create(z);
    logSeed(`Created ${zones.length} zones de livraison de démonstration`);
}

/**
 * Met en ligne les offres jamais publiées, au prix du catalogue, et active les
 * produits correspondants sur le marché. Les offres déjà publiées (prix fixés
 * dans l'admin) ne sont pas touchées, sauf SEED_RECALCULER_PRIX=true (offres
 * uniquement : les livraisons gardent le prix auquel elles ont été payées).
 */
async function seedPublicationCatalogue(): Promise<void> {
    const recalculer = process.env.SEED_RECALCULER_PRIX === 'true';
    const produits = new Map((await Produits.findAll({ attributes: ['id', 'produit', 'id_emballage', 'equivalence_kg'] })).map((p: any) => [p.id, p]));
    const offres = await Hasproducts.findAll({ where: recalculer ? {} : { est_en_ligne: false } });
    let publiees = 0;
    for (const hp of offres as any[]) {
        const p: any = produits.get(hp.TblEcomProduitId);
        const fiche = p ? CATALOGUE[p.produit] : undefined;
        if (!fiche || !(Number(hp.qte) > 0)) continue;
        const prix = prixOffre({ ...fiche, sac_kg: p.id_emballage ? Number(p.equivalence_kg) || fiche.sac_kg : undefined }, hp.id);
        await hp.update({
            prix_unitaire: prix,
            cout_approvisionnement: prix,
            prix_plus_commission: Math.round((prix * 1.1) / 10) * 10,
            est_en_ligne: true,
            qte_en_ligne: hp.qte,
        });
        // Jamais de réécriture du prix des livraisons déjà enregistrées : leur
        // montant (montant_cdf, commissions) a été calculé avec ce prix.
        publiees++;
    }
    const ids = [...new Set((await Hasproducts.findAll({ attributes: ['TblEcomProduitId'], where: { est_en_ligne: true } })).map((h: any) => h.TblEcomProduitId))];
    if (ids.length) await Produits.update({ actif_marketplace: true } as any, { where: { id: ids, actif_marketplace: false } as any });
    logSeed(`Offres publiées/recalculées au prix du catalogue : ${publiees}`);
}
