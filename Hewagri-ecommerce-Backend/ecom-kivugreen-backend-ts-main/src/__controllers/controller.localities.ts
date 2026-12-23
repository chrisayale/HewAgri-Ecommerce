import { Request, Response } from 'express';
import * as XLSX from 'xlsx';
import { connect } from '../__databases/connecte';
import { QueryTypes, Transaction } from 'sequelize';
import { Pays } from '../__models/model.pays';
import { Provinces } from '../__models/model.provinces';
import { Territoires } from '../__models/model.territoires';
import { Chefferies } from '../__models/model.chefferies';
import { Groupements } from '../__models/model.groupements';
import { Villages } from '../__models/model.villages';

// Use type assertion for multer file
interface MulterFile {
    fieldname: string;
    originalname: string;
    encoding: string;
    mimetype: string;
    buffer: Buffer;
    size: number;
}

interface LocalityRow {
    pays_code?: string;
    pays_nom?: string;
    province_code?: string;
    province_nom?: string;
    territoire_nom?: string;
    chefferie_secteur?: string;
    chefferie_type?: 'chefferie' | 'secteur';
    groupement_nom?: string;
    village_nom?: string;
    type_localite?: 'village' | 'ville' | 'quartier';
    zone_de_sante?: string;
    aire_de_sante?: string;
    latitude?: number;
    longitude?: number;
}

interface ImportStats {
    pays: { created: number; updated: number; errors: number };
    provinces: { created: number; updated: number; errors: number };
    territoires: { created: number; updated: number; errors: number };
    chefferies: { created: number; updated: number; errors: number };
    groupements: { created: number; updated: number; errors: number };
    villages: { created: number; updated: number; errors: number };
    totalRows: number;
    processedRows: number;
    skippedRows: number;
}

// Optimized batch size for large imports - increased for better throughput
const BATCH_SIZE = 1000;

// In-memory caches for parent entities to avoid repeated DB lookups
interface CacheEntry {
    id: number;
    data: any;
}

// Helper to safely parse coordinates
const parseCoordinate = (value: any): number | undefined => {
    if (value === undefined || value === null || value === '') return undefined;
    const parsed = parseFloat(String(value));
    return isNaN(parsed) ? undefined : parsed;
};

// Helper to safely parse string
const parseString = (value: any): string | undefined => {
    if (value === undefined || value === null || value === '') return undefined;
    return String(value).trim();
};

// Build cache key for different entity types
const makeCacheKey = (...parts: (string | number)[]): string => parts.join('|');

// Initialize in-memory caches
function initializeCaches() {
    return {
        pays: new Map<string, CacheEntry>(),
        province: new Map<string, CacheEntry>(),
        territoire: new Map<string, CacheEntry>(),
        chefferie: new Map<string, CacheEntry>(),
        groupement: new Map<string, CacheEntry>(),
    };
}

// Pre-load existing entities from database into caches
async function preloadCaches(transaction: Transaction, caches: ReturnType<typeof initializeCaches>) {
    const startTime = Date.now();
    console.log('📦 Pre-loading existing entities into memory cache...');

    // Load Pays
    const t1 = Date.now();
    const paysList = await Pays.findAll({ attributes: ['id', 'code', 'nom'], transaction });
    paysList.forEach(p => caches.pays.set(p.code, { id: p.id as number, data: p }));
    console.log(`  ✅ Loaded ${paysList.length} pays into cache (${Date.now() - t1}ms)`);

    // Load Provinces
    const t2 = Date.now();
    const provincesList = await Provinces.findAll({ attributes: ['id', 'idpays', 'code', 'province'], transaction });
    provincesList.forEach(p => {
        const key = makeCacheKey(p.idpays ?? 0, p.code ?? '');
        caches.province.set(key, { id: p.id as number, data: p });
    });
    console.log(`  ✅ Loaded ${provincesList.length} provinces into cache (${Date.now() - t2}ms)`);

    // Load Territoires
    const t3 = Date.now();
    const territoiresList = await Territoires.findAll({ attributes: ['id', 'idprovince', 'territoire'], transaction });
    territoiresList.forEach(t => {
        const key = makeCacheKey(t.idprovince, t.territoire);
        caches.territoire.set(key, { id: t.id as number, data: t });
    });
    console.log(`  ✅ Loaded ${territoiresList.length} territoires into cache (${Date.now() - t3}ms)`);

    // Load Chefferies
    const t4 = Date.now();
    const chefferiesList = await Chefferies.findAll({ attributes: ['id', 'idterritoire', 'chefferie_secteur', 'type'], transaction });
    chefferiesList.forEach(c => {
        const key = makeCacheKey(c.idterritoire, c.chefferie_secteur, c.type);
        caches.chefferie.set(key, { id: c.id as number, data: c });
    });
    console.log(`  ✅ Loaded ${chefferiesList.length} chefferies/secteurs into cache (${Date.now() - t4}ms)`);

    // Load Groupements
    const t5 = Date.now();
    const groupementsList = await Groupements.findAll({ attributes: ['id', 'idchefferie', 'groupement'], transaction });
    groupementsList.forEach(g => {
        const key = makeCacheKey(g.idchefferie, g.groupement);
        caches.groupement.set(key, { id: g.id as number, data: g });
    });
    console.log(`  ✅ Loaded ${groupementsList.length} groupements into cache (${Date.now() - t5}ms)`);

    console.log(`✅ All caches pre-loaded successfully in ${Date.now() - startTime}ms`);
}

// Get or create Pays with caching
async function getOrCreatePays(
    transaction: Transaction,
    caches: ReturnType<typeof initializeCaches>,
    code: string,
    nom: string,
    stats: ImportStats['pays']
): Promise<number> {
    const cacheKey = code;
    let cached = caches.pays.get(cacheKey);

    if (cached) {
        stats.updated++;
        return cached.id;
    }

    const [pays, created] = await Pays.findOrCreate({
        where: { code },
        defaults: { code, nom, code_iso2: 'CD', code_iso3: 'COD' },
        transaction
    });

    const paysId = pays.id as number;
    caches.pays.set(cacheKey, { id: paysId, data: pays });

    if (created) stats.created++; else stats.updated++;
    return paysId;
}

// Get or create Province with caching
async function getOrCreateProvince(
    transaction: Transaction,
    caches: ReturnType<typeof initializeCaches>,
    paysId: number,
    code: string,
    nom: string,
    stats: ImportStats['provinces'],
    latitude?: number,
    longitude?: number
): Promise<number> {
    const cacheKey = makeCacheKey(paysId, code);
    let cached = caches.province.get(cacheKey);

    if (cached) {
        // Update coordinates if changed
        const province = cached.data;
        if (latitude !== undefined && longitude !== undefined &&
            (province.latitude !== latitude || province.longitude !== longitude)) {
            await province.update({ latitude, longitude }, { transaction });
        }
        stats.updated++;
        return cached.id;
    }

    const [province, created] = await Provinces.findOrCreate({
        where: { idpays: paysId, code },
        defaults: { idpays: paysId, code, province: nom, latitude, longitude, status: 1 },
        transaction
    });

    const provinceId = province.id as number;
    caches.province.set(cacheKey, { id: provinceId, data: province });

    if (created) stats.created++; else stats.updated++;
    return provinceId;
}

// Get or create Territoire with caching
async function getOrCreateTerritoire(
    transaction: Transaction,
    caches: ReturnType<typeof initializeCaches>,
    provinceId: number,
    nom: string,
    stats: ImportStats['territoires'],
    latitude?: number,
    longitude?: number
): Promise<number> {
    const cacheKey = makeCacheKey(provinceId, nom);
    let cached = caches.territoire.get(cacheKey);

    if (cached) {
        const territoire = cached.data;
        if (latitude !== undefined && longitude !== undefined &&
            (territoire.latitude !== latitude || territoire.longitude !== longitude)) {
            await territoire.update({ latitude, longitude }, { transaction });
        }
        stats.updated++;
        return cached.id;
    }

    const [territoire, created] = await Territoires.findOrCreate({
        where: { idprovince: provinceId, territoire: nom },
        defaults: { idprovince: provinceId, territoire: nom, latitude, longitude },
        transaction
    });

    const territoireId = territoire.id as number;
    caches.territoire.set(cacheKey, { id: territoireId, data: territoire });

    if (created) stats.created++; else stats.updated++;
    return territoireId;
}

// Get or create Chefferie/Secteur with caching
async function getOrCreateChefferie(
    transaction: Transaction,
    caches: ReturnType<typeof initializeCaches>,
    territoireId: number,
    nom: string,
    type: 'chefferie' | 'secteur',
    stats: ImportStats['chefferies'],
    latitude?: number,
    longitude?: number
): Promise<number | undefined> {
    if (!nom) return undefined;

    const cacheKey = makeCacheKey(territoireId, nom, type);
    let cached = caches.chefferie.get(cacheKey);

    if (cached) {
        const chefferie = cached.data;
        if (latitude !== undefined && longitude !== undefined &&
            (chefferie.latitude !== latitude || chefferie.longitude !== longitude)) {
            await chefferie.update({ latitude, longitude }, { transaction });
        }
        stats.updated++;
        return cached.id;
    }

    const [chefferie, created] = await Chefferies.findOrCreate({
        where: { idterritoire: territoireId, chefferie_secteur: nom },
        defaults: { idterritoire: territoireId, chefferie_secteur: nom, type, latitude, longitude },
        transaction
    });

    const chefferieId = chefferie.id as number;
    caches.chefferie.set(cacheKey, { id: chefferieId, data: chefferie });

    if (created) stats.created++; else stats.updated++;
    return chefferieId;
}

// Get or create Groupement with caching
async function getOrCreateGroupement(
    transaction: Transaction,
    caches: ReturnType<typeof initializeCaches>,
    chefferieId: number,
    nom: string,
    stats: ImportStats['groupements'],
    latitude?: number,
    longitude?: number
): Promise<number | undefined> {
    if (!nom || !chefferieId) return undefined;

    const cacheKey = makeCacheKey(chefferieId, nom);
    let cached = caches.groupement.get(cacheKey);

    if (cached) {
        const groupement = cached.data;
        if (latitude !== undefined && longitude !== undefined &&
            (groupement.latitude !== latitude || groupement.longitude !== longitude)) {
            await groupement.update({ latitude, longitude }, { transaction });
        }
        stats.updated++;
        return cached.id;
    }

    const [groupement, created] = await Groupements.findOrCreate({
        where: { idchefferie: chefferieId, groupement: nom },
        defaults: { idchefferie: chefferieId, groupement: nom, latitude, longitude },
        transaction
    });

    const groupementId = groupement.id as number;
    caches.groupement.set(cacheKey, { id: groupementId, data: groupement });

    if (created) stats.created++; else stats.updated++;
    return groupementId;
}

// Build village where clause
function buildVillageWhereClause(data: {
    idgroupement?: number;
    idterritoire?: number;
    idprovince?: number;
    village: string;
}): any {
    const whereClause: any = { village: data.village };
    if (data.idgroupement) whereClause.idgroupement = data.idgroupement;
    else if (data.idterritoire) whereClause.idterritoire = data.idterritoire;
    else if (data.idprovince) whereClause.idprovince = data.idprovince;
    return whereClause;
}

// Upsert Village with batch optimization
async function upsertVillage(
    transaction: Transaction,
    data: {
        idgroupement?: number;
        idterritoire?: number;
        idprovince?: number;
        village: string;
        type_localite: 'village' | 'ville' | 'quartier';
        zone_de_sante?: string;
        aire_de_sante?: string;
        latitude?: number;
        longitude?: number;
        groupement?: string;
        provincecode?: string;
    }
): Promise<{ village: any; created: boolean }> {
    const whereClause = buildVillageWhereClause(data);

    const [village, created] = await Villages.findOrCreate({
        where: whereClause,
        defaults: data,
        transaction
    });

    // Update coordinates if changed
    if (data.latitude !== undefined && data.longitude !== undefined &&
        (village.latitude !== data.latitude || village.longitude !== data.longitude)) {
        await village.update({ latitude: data.latitude, longitude: data.longitude }, { transaction });
    }

    // Update other fields if provided
    const updates: any = {};
    if (data.zone_de_sante !== undefined) updates.zone_de_sante = data.zone_de_sante;
    if (data.aire_de_sante !== undefined) updates.aire_de_sante = data.aire_de_sante;
    if (data.type_localite !== undefined) updates.type_localite = data.type_localite;
    if (data.groupement !== undefined) updates.groupement = data.groupement;
    if (data.provincecode !== undefined) updates.provincecode = data.provincecode;

    if (Object.keys(updates).length > 0) {
        await village.update(updates, { transaction });
    }

    return { village, created };
}

// Main import function - optimized for large files (90k+ rows)
// Supports both synchronous (legacy) and asynchronous (batch) modes
export async function importLocalitiesFromExcel(req: Request, res: Response) {
    const startTime = Date.now();

    try {
        console.log('🔍 [DEBUG] importLocalitiesFromExcel called');
        console.log('🔍 [DEBUG] req.file:', (req as any).file);
        console.log('🔍 [DEBUG] req.files:', (req as any).files);
        console.log('🔍 [DEBUG] req.body:', req.body);
        console.log('🔍 [DEBUG] Content-Type:', req.headers['content-type']);

        // Increase Express timeout for this long-running request (30 minutes)
        req.setTimeout(30 * 60 * 1000);
        res.setTimeout(30 * 60 * 1000);

        const file = (req as any).file as MulterFile | undefined;
        if (!file) {
            console.error('❌ [DEBUG] No file received!');
            return res.status(400).json({
                success: false,
                message: 'Aucun fichier Excel fourni'
            });
        }

        const stats: ImportStats = {
            pays: { created: 0, updated: 0, errors: 0 },
            provinces: { created: 0, updated: 0, errors: 0 },
            territoires: { created: 0, updated: 0, errors: 0 },
            chefferies: { created: 0, updated: 0, errors: 0 },
            groupements: { created: 0, updated: 0, errors: 0 },
            villages: { created: 0, updated: 0, errors: 0 },
            totalRows: 0,
            processedRows: 0,
            skippedRows: 0
        };

        // Read file
        console.log('📖 Reading Excel/CSV file...');
        const workbook = XLSX.read(file.buffer, {
            type: 'buffer',
            codepage: 65001, // UTF-8
            cellDates: true
        });
        const sheetName = workbook.SheetNames[0];
        const worksheet = workbook.Sheets[sheetName];

        const jsonData = XLSX.utils.sheet_to_json<LocalityRow>(worksheet, {
            raw: false,
            defval: '',
            blankrows: false
        });

        stats.totalRows = jsonData.length;
        console.log(`📊 Importing ${stats.totalRows} rows from Excel`);

        // Initialize caches
        const caches = initializeCaches();
        let batchErrors = 0;
        const totalBatches = Math.ceil(jsonData.length / BATCH_SIZE);

        console.log(`🚀 Starting import with ${totalBatches} batches of ${BATCH_SIZE} rows...`);

        // Process in batches with individual transactions per batch
        for (let batchIndex = 0; batchIndex < totalBatches; batchIndex++) {
            const startIdx = batchIndex * BATCH_SIZE;
            const endIdx = Math.min(startIdx + BATCH_SIZE, jsonData.length);
            const batch = jsonData.slice(startIdx, endIdx);
            const batchStartTime = Date.now();

            try {
                await connect.transaction(async (transaction: Transaction) => {
                    // Pre-load caches on first batch only
                    if (batchIndex === 0) {
                        await preloadCaches(transaction, caches);
                    }

                    for (const row of batch) {
                        try {
                            // Skip completely empty rows
                            if (!row.province_nom && !row.territoire_nom && !row.village_nom) {
                                stats.skippedRows++;
                                continue;
                            }

                            // 1. Get or create Pays (RDC)
                            const paysCode = parseString(row.pays_code) || 'CD';
                            const paysNom = parseString(row.pays_nom) || 'République Démocratique du Congo';
                            const paysId = await getOrCreatePays(transaction, caches, paysCode, paysNom, stats.pays);

                            // 2. Get or create Province
                            const provinceCode = parseString(row.province_code);
                            const provinceNom = parseString(row.province_nom);

                            if (!provinceNom) {
                                stats.skippedRows++;
                                continue;
                            }

                            const provinceLat = parseCoordinate(row.latitude);
                            const provinceLon = parseCoordinate(row.longitude);

                            const provinceId = await getOrCreateProvince(
                                transaction, caches, paysId,
                                provinceCode || provinceNom.substring(0, 3).toUpperCase(),
                                provinceNom,
                                stats.provinces,
                                provinceLat as number | undefined,
                                provinceLon as number | undefined
                            );

                            // 3. Get or create Territoire
                            const territoireNom = parseString(row.territoire_nom);
                            if (!territoireNom) {
                                stats.skippedRows++;
                                continue;
                            }

                            const territoireLat = parseCoordinate(row.latitude);
                            const territoireLon = parseCoordinate(row.longitude);

                            const territoireId = await getOrCreateTerritoire(
                                transaction, caches, provinceId,
                                territoireNom,
                                stats.territoires,
                                territoireLat as number | undefined,
                                territoireLon as number | undefined
                            );

                            // 4. Get or create Chefferie/Secteur
                            const chefferieNom = parseString(row.chefferie_secteur);
                            const chefferieType = (row.chefferie_type as 'chefferie' | 'secteur') || 'chefferie';

                            const chefferieId = await getOrCreateChefferie(
                                transaction, caches, territoireId,
                                chefferieNom || '',
                                chefferieType,
                                stats.chefferies,
                                parseCoordinate(row.latitude) as number | undefined,
                                parseCoordinate(row.longitude) as number | undefined
                            );

                            // 5. Get or create Groupement
                            const groupementNom = parseString(row.groupement_nom);
                            const groupementId = await getOrCreateGroupement(
                                transaction, caches, chefferieId!,
                                groupementNom || '',
                                stats.groupements,
                                parseCoordinate(row.latitude) as number | undefined,
                                parseCoordinate(row.longitude) as number | undefined
                            );

                            // 6. Upsert Village/Ville/Quartier
                            const villageNom = parseString(row.village_nom);
                            if (!villageNom) {
                                stats.skippedRows++;
                                continue;
                            }

                            const villageLat = parseCoordinate(row.latitude);
                            const villageLon = parseCoordinate(row.longitude);
                            const typeLocalite = (row.type_localite as 'village' | 'ville' | 'quartier') || 'village';
                            const zoneDeSante = parseString(row.zone_de_sante);
                            const aireDeSante = parseString(row.aire_de_sante);

                            const { created: villageCreated } = await upsertVillage(transaction, {
                                idgroupement: groupementId,
                                idterritoire: territoireId,
                                idprovince: provinceId,
                                village: villageNom,
                                type_localite: typeLocalite,
                                zone_de_sante: zoneDeSante,
                                aire_de_sante: aireDeSante,
                                latitude: villageLat as number | undefined,
                                longitude: villageLon as number | undefined,
                                groupement: groupementNom,
                                provincecode: provinceCode
                            });

                            if (villageCreated) stats.villages.created++; else stats.villages.updated++;
                            stats.processedRows++;

                        } catch (rowError) {
                            console.error('Row processing error:', rowError);
                            stats.villages.errors++;
                            stats.skippedRows++;
                        }
                    }
                });

                const batchDuration = Date.now() - batchStartTime;
                const rowsPerSec = Math.round(batch.length / (batchDuration / 1000));
                console.log(`✅ Batch ${batchIndex + 1}/${totalBatches} completed in ${batchDuration}ms (${rowsPerSec} rows/sec) - rows ${startIdx + 1}-${endIdx}`);

                // Log progress every 10 batches
                if ((batchIndex + 1) % 10 === 0 || batchIndex === totalBatches - 1) {
                    const elapsedTotal = Date.now() - startTime;
                    const progressPct = Math.round(((batchIndex + 1) / totalBatches) * 100);
                    console.log(`📈 Progress: ${progressPct}% (${batchIndex + 1}/${totalBatches} batches) - Elapsed: ${(elapsedTotal / 1000).toFixed(1)}s`);
                }

            } catch (batchError) {
                batchErrors++;
                console.error(`❌ Batch ${batchIndex + 1} failed:`, batchError);
                stats.villages.errors += batch.length;
            }
        }

        const totalDuration = Date.now() - startTime;
        const totalRowsPerSec = Math.round(stats.processedRows / (totalDuration / 1000));

        console.log('\n📊 ===== IMPORT SUMMARY =====');
        console.log(`⏱️  Total duration: ${(totalDuration / 1000).toFixed(1)}s (${totalRowsPerSec} rows/sec)`);
        console.log(`📝 Total rows: ${stats.totalRows}`);
        console.log(`✅ Processed: ${stats.processedRows}`);
        console.log(`⏭️  Skipped: ${stats.skippedRows}`);
        console.log(`❌ Errors: ${stats.villages.errors}`);
        console.log(`📦 Pays: ${stats.pays.created} created, ${stats.pays.updated} updated`);
        console.log(`📦 Provinces: ${stats.provinces.created} created, ${stats.provinces.updated} updated`);
        console.log(`📦 Territoires: ${stats.territoires.created} created, ${stats.territoires.updated} updated`);
        console.log(`📦 Chefferies: ${stats.chefferies.created} created, ${stats.chefferies.updated} updated`);
        console.log(`📦 Groupements: ${stats.groupements.created} created, ${stats.groupements.updated} updated`);
        console.log(`📦 Villages: ${stats.villages.created} created, ${stats.villages.updated} updated`);
        console.log('==============================\n');

        // Return partial success if some batches failed
        if (batchErrors > 0 && stats.processedRows > 0) {
            return res.status(207).json({ // 207 Multi-Status
                success: true,
                message: `Import partiellement terminé - ${batchErrors} lot(s) en erreur sur ${totalBatches}`,
                stats,
                warnings: [
                    `${batchErrors} lot(s) ont échoué mais l'import a continué`,
                    'Vérifiez les logs serveur pour les détails'
                ]
            });
        } else if (batchErrors > 0 && stats.processedRows === 0) {
            return res.status(500).json({
                success: false,
                message: 'Tous les lots ont échoué lors de l\'importation',
                stats,
                error: 'Aucune ligne n\'a pu être traitée'
            });
        }

        return res.json({
            success: true,
            message: 'Import terminé avec succès',
            stats
        });

    } catch (error) {
        console.error('Import error:', error);
        return res.status(500).json({
            success: false,
            message: 'Erreur lors de l\'importation',
            error: error instanceof Error ? error.message : 'Erreur inconnue'
        });
    }
}

// Get import progress/status
export async function getImportStatus(req: Request, res: Response) {
    try {
        const counts = await Promise.all([
            Pays.count(),
            Provinces.count(),
            Territoires.count(),
            Chefferies.count(),
            Groupements.count(),
            Villages.count()
        ]);

        // Couverture GPS par niveau, détail par province, dernière mise à jour.
        const gpsDe = async (table: string) => {
            const [r]: any[] = await connect.query(
                `SELECT SUM(latitude IS NOT NULL AND longitude IS NOT NULL AND NOT (latitude = 0 AND longitude = 0)) AS n, MAX(updatedAt) AS maj FROM ${table} WHERE deletedAt IS NULL`,
                { type: QueryTypes.SELECT });
            return { n: Number(r?.n ?? 0), maj: r?.maj ?? null };
        };
        const tables = ['provinces', 'territoires', 'chefferies', 'groupements', 'villages'];
        const gpsBruts = await Promise.all(tables.map((t) => gpsDe(`__tbl_ecom_${t}`)));
        const gps: Record<string, number> = {};
        tables.forEach((t, i) => { gps[t] = gpsBruts[i].n; });
        const dates = gpsBruts.map((g) => g.maj).filter(Boolean).map((d) => new Date(d).getTime());
        const parProvince = await connect.query(
            `SELECT p.id, p.province, p.code,
                (SELECT COUNT(*) FROM __tbl_ecom_territoires t WHERE t.idprovince = p.id AND t.deletedAt IS NULL) AS territoires,
                (SELECT COUNT(*) FROM __tbl_ecom_villages v WHERE v.idprovince = p.id AND v.deletedAt IS NULL) AS villages,
                (SELECT COUNT(*) FROM __tbl_ecom_villages v WHERE v.idprovince = p.id AND v.deletedAt IS NULL
                    AND v.latitude IS NOT NULL AND v.longitude IS NOT NULL AND NOT (v.latitude = 0 AND v.longitude = 0)) AS villages_gps
             FROM __tbl_ecom_provinces p WHERE p.deletedAt IS NULL ORDER BY p.province ASC`,
            { type: QueryTypes.SELECT }) as any[];

        return res.json({
            success: true,
            data: {
                pays: counts[0],
                provinces: counts[1],
                territoires: counts[2],
                chefferies: counts[3],
                groupements: counts[4],
                villages: counts[5],
                gps,
                derniere_maj: dates.length ? new Date(Math.max(...dates)).toISOString() : null,
                par_province: parProvince.map((p) => ({
                    id: p.id, province: p.province, code: p.code,
                    territoires: Number(p.territoires), villages: Number(p.villages), villages_gps: Number(p.villages_gps),
                })),
            }
        });
    } catch (error) {
        return res.status(500).json({
            success: false,
            message: 'Erreur lors de la récupération du statut',
            error: error instanceof Error ? error.message : 'Erreur inconnue'
        });
    }
}

// Get hierarchy for selectors (Provinces -> Territoires -> Chefferies -> Groupements -> Villages)
export async function getHierarchy(req: Request, res: Response) {
    try {
        const { idpays, idprovince, idterritoire, idchefferie, idgroupement } = req.query;

        let result: any = {};

        if (!idpays && !idprovince && !idterritoire && !idchefferie && !idgroupement) {
            // Return all countries (should be just RDC)
            result.pays = await Pays.findAll({
                where: { code: 'CD' },
                attributes: ['id', 'code', 'nom']
            });
        }

        if (idpays) {
            result.provinces = await Provinces.findAll({
                where: { idpays: Number(idpays), status: 1 },
                attributes: ['id', 'code', 'province', 'latitude', 'longitude'],
                order: [['province', 'ASC']]
            });
        }

        if (idprovince) {
            result.territoires = await Territoires.findAll({
                where: { idprovince: Number(idprovince) },
                attributes: ['id', 'territoire', 'latitude', 'longitude'],
                order: [['territoire', 'ASC']]
            });
        }

        if (idterritoire) {
            result.chefferies = await Chefferies.findAll({
                where: { idterritoire: Number(idterritoire) },
                attributes: ['id', 'chefferie_secteur', 'type', 'latitude', 'longitude'],
                order: [['chefferie_secteur', 'ASC']]
            });
        }

        if (idchefferie) {
            result.groupements = await Groupements.findAll({
                where: { idchefferie: Number(idchefferie) },
                attributes: ['id', 'groupement', 'latitude', 'longitude'],
                order: [['groupement', 'ASC']]
            });
        }

        if (idgroupement) {
            result.villages = await Villages.findAll({
                where: { idgroupement: Number(idgroupement) },
                attributes: ['id', 'village', 'type_localite', 'zone_de_sante', 'aire_de_sante', 'latitude', 'longitude'],
                order: [['village', 'ASC']]
            });
        }

        // ?sans_villages=1 : l'explorateur de l'admin ne veut que le niveau suivant.
        const sansVillages = String(req.query.sans_villages ?? '') === '1';

        // Also support direct territoire -> villages
        if (!sansVillages && idterritoire && !idchefferie && !idgroupement) {
            result.villagesDirect = await Villages.findAll({
                where: { idterritoire: Number(idterritoire) },
                attributes: ['id', 'village', 'type_localite', 'zone_de_sante', 'aire_de_sante', 'latitude', 'longitude'],
                order: [['village', 'ASC']]
            });
        }

        // And province -> villages direct
        if (!sansVillages && idprovince && !idterritoire && !idchefferie && !idgroupement) {
            result.villagesDirect = await Villages.findAll({
                where: { idprovince: Number(idprovince) },
                attributes: ['id', 'village', 'type_localite', 'zone_de_sante', 'aire_de_sante', 'latitude', 'longitude'],
                order: [['village', 'ASC']]
            });
        }

        return res.json({ success: true, data: result });
    } catch (error) {
        return res.status(500).json({
            success: false,
            message: 'Erreur lors de la récupération de la hiérarchie',
            error: error instanceof Error ? error.message : 'Erreur inconnue'
        });
    }
}

// In-memory storage for async import jobs (in production, use Redis or database)
interface ImportJob {
    id: string;
    status: 'pending' | 'processing' | 'completed' | 'failed';
    stats: ImportStats;
    totalBatches: number;
    currentBatch: number;
    startTime: number;
    endTime?: number;
    error?: string;
    jsonData: LocalityRow[];
    caches: ReturnType<typeof initializeCaches>;
}

const importJobs = new Map<string, ImportJob>();

// Async import - start job and return job ID immediately
export async function startAsyncImport(req: Request, res: Response) {
    try {
        const file = (req as any).file as MulterFile | undefined;
        if (!file) {
            return res.status(400).json({
                success: false,
                message: 'Aucun fichier Excel fourni'
            });
        }

        // Read file
        console.log('📖 Reading Excel/CSV file for async import...');
        const workbook = XLSX.read(file.buffer, {
            type: 'buffer',
            codepage: 65001,
            cellDates: true
        });
        const sheetName = workbook.SheetNames[0];
        const worksheet = workbook.Sheets[sheetName];

        const jsonData = XLSX.utils.sheet_to_json<LocalityRow>(worksheet, {
            raw: false,
            defval: '',
            blankrows: false
        });

        const totalRows = jsonData.length;
        const totalBatches = Math.ceil(totalRows / BATCH_SIZE);

        // Create job
        const jobId = `import_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
        const job: ImportJob = {
            id: jobId,
            status: 'pending',
            stats: {
                pays: { created: 0, updated: 0, errors: 0 },
                provinces: { created: 0, updated: 0, errors: 0 },
                territoires: { created: 0, updated: 0, errors: 0 },
                chefferies: { created: 0, updated: 0, errors: 0 },
                groupements: { created: 0, updated: 0, errors: 0 },
                villages: { created: 0, updated: 0, errors: 0 },
                totalRows,
                processedRows: 0,
                skippedRows: 0
            },
            totalBatches,
            currentBatch: 0,
            startTime: Date.now(),
            jsonData,
            caches: initializeCaches()
        };

        importJobs.set(jobId, job);

        // Start processing in background (non-blocking)
        processAsyncImport(jobId).catch(err => {
            console.error(`Async import job ${jobId} failed:`, err);
            const j = importJobs.get(jobId);
            if (j) {
                j.status = 'failed';
                j.error = err instanceof Error ? err.message : 'Erreur inconnue';
                j.endTime = Date.now();
            }
        });

        return res.json({
            success: true,
            message: 'Import asynchrone démarré',
            jobId,
            totalRows,
            totalBatches
        });

    } catch (error) {
        console.error('Start async import error:', error);
        return res.status(500).json({
            success: false,
            message: 'Erreur lors du démarrage de l\'import asynchrone',
            error: error instanceof Error ? error.message : 'Erreur inconnue'
        });
    }
}

// Background processing function
async function processAsyncImport(jobId: string) {
    const job = importJobs.get(jobId);
    if (!job) return;

    job.status = 'processing';
    const { jsonData, caches, stats, totalBatches } = job;

    console.log(`🚀 [${jobId}] Starting async import with ${totalBatches} batches of ${BATCH_SIZE} rows...`);

    try {
        for (let batchIndex = 0; batchIndex < totalBatches; batchIndex++) {
            const startIdx = batchIndex * BATCH_SIZE;
            const endIdx = Math.min(startIdx + BATCH_SIZE, jsonData.length);
            const batch = jsonData.slice(startIdx, endIdx);
            const batchStartTime = Date.now();

            try {
                await connect.transaction(async (transaction: Transaction) => {
                    // Pre-load caches on first batch only
                    if (batchIndex === 0) {
                        await preloadCaches(transaction, caches);
                    }

                    for (const row of batch) {
                        try {
                            if (!row.province_nom && !row.territoire_nom && !row.village_nom) {
                                stats.skippedRows++;
                                continue;
                            }

                            const paysCode = parseString(row.pays_code) || 'CD';
                            const paysNom = parseString(row.pays_nom) || 'République Démocratique du Congo';
                            const paysId = await getOrCreatePays(transaction, caches, paysCode, paysNom, stats.pays);

                            const provinceCode = parseString(row.province_code);
                            const provinceNom = parseString(row.province_nom);

                            if (!provinceNom) {
                                stats.skippedRows++;
                                continue;
                            }

                            const provinceLat = parseCoordinate(row.latitude);
                            const provinceLon = parseCoordinate(row.longitude);

                            const provinceId = await getOrCreateProvince(
                                transaction, caches, paysId,
                                provinceCode || provinceNom.substring(0, 3).toUpperCase(),
                                provinceNom,
                                stats.provinces,
                                provinceLat as number | undefined,
                                provinceLon as number | undefined
                            );

                            const territoireNom = parseString(row.territoire_nom);
                            if (!territoireNom) {
                                stats.skippedRows++;
                                continue;
                            }

                            const territoireLat = parseCoordinate(row.latitude);
                            const territoireLon = parseCoordinate(row.longitude);

                            const territoireId = await getOrCreateTerritoire(
                                transaction, caches, provinceId,
                                territoireNom,
                                stats.territoires,
                                territoireLat as number | undefined,
                                territoireLon as number | undefined
                            );

                            const chefferieNom = parseString(row.chefferie_secteur);
                            const chefferieType = (row.chefferie_type as 'chefferie' | 'secteur') || 'chefferie';

                            const chefferieId = await getOrCreateChefferie(
                                transaction, caches, territoireId,
                                chefferieNom || '',
                                chefferieType,
                                stats.chefferies,
                                parseCoordinate(row.latitude) as number | undefined,
                                parseCoordinate(row.longitude) as number | undefined
                            );

                            const groupementNom = parseString(row.groupement_nom);
                            const groupementId = await getOrCreateGroupement(
                                transaction, caches, chefferieId!,
                                groupementNom || '',
                                stats.groupements,
                                parseCoordinate(row.latitude) as number | undefined,
                                parseCoordinate(row.longitude) as number | undefined
                            );

                            const villageNom = parseString(row.village_nom);
                            if (!villageNom) {
                                stats.skippedRows++;
                                continue;
                            }

                            const villageLat = parseCoordinate(row.latitude);
                            const villageLon = parseCoordinate(row.longitude);
                            const typeLocalite = (row.type_localite as 'village' | 'ville' | 'quartier') || 'village';
                            const zoneDeSante = parseString(row.zone_de_sante);
                            const aireDeSante = parseString(row.aire_de_sante);

                            const { created: villageCreated } = await upsertVillage(transaction, {
                                idgroupement: groupementId,
                                idterritoire: territoireId,
                                idprovince: provinceId,
                                village: villageNom,
                                type_localite: typeLocalite,
                                zone_de_sante: zoneDeSante,
                                aire_de_sante: aireDeSante,
                                latitude: villageLat as number | undefined,
                                longitude: villageLon as number | undefined,
                                groupement: groupementNom,
                                provincecode: provinceCode
                            });

                            if (villageCreated) stats.villages.created++; else stats.villages.updated++;
                            stats.processedRows++;

                        } catch (rowError) {
                            console.error('Row processing error:', rowError);
                            stats.villages.errors++;
                            stats.skippedRows++;
                        }
                    }
                });

                job.currentBatch = batchIndex + 1;
                const batchDuration = Date.now() - batchStartTime;
                const rowsPerSec = Math.round(batch.length / (batchDuration / 1000));
                console.log(`✅ [${jobId}] Batch ${batchIndex + 1}/${totalBatches} completed in ${batchDuration}ms (${rowsPerSec} rows/sec)`);

                if ((batchIndex + 1) % 10 === 0 || batchIndex === totalBatches - 1) {
                    const elapsedTotal = Date.now() - job.startTime;
                    const progressPct = Math.round(((batchIndex + 1) / totalBatches) * 100);
                    console.log(`📈 [${jobId}] Progress: ${progressPct}% - Elapsed: ${(elapsedTotal / 1000).toFixed(1)}s`);
                }

            } catch (batchError) {
                console.error(`❌ [${jobId}] Batch ${batchIndex + 1} failed:`, batchError);
                stats.villages.errors += batch.length;
            }
        }

        job.status = 'completed';
        job.endTime = Date.now();

        const totalDuration = job.endTime - job.startTime;
        const totalRowsPerSec = Math.round(stats.processedRows / (totalDuration / 1000));

        console.log(`\n📊 [${jobId}] ===== ASYNC IMPORT SUMMARY =====`);
        console.log(`⏱️  Total duration: ${(totalDuration / 1000).toFixed(1)}s (${totalRowsPerSec} rows/sec)`);
        console.log(`📝 Total rows: ${stats.totalRows}`);
        console.log(`✅ Processed: ${stats.processedRows}`);
        console.log(`⏭️  Skipped: ${stats.skippedRows}`);
        console.log(`❌ Errors: ${stats.villages.errors}`);
        console.log(`========================================\n`);

        // Clean up old jobs (keep last 50)
        if (importJobs.size > 50) {
            const sortedJobs = Array.from(importJobs.entries()).sort((a, b) => a[1].startTime - b[1].startTime);
            for (let i = 0; i < sortedJobs.length - 50; i++) {
                importJobs.delete(sortedJobs[i][0]);
            }
        }

    } catch (error) {
        job.status = 'failed';
        job.error = error instanceof Error ? error.message : 'Erreur inconnue';
        job.endTime = Date.now();
        console.error(`❌ [${jobId}] Async import failed:`, error);
    } finally {
        // Seuls le statut et les compteurs restent consultables : les lignes
        // et les caches d'un import terminé ne doivent pas rester en mémoire
        // (le processus est redémarré au-delà de 500 Mo).
        job.jsonData = [];
        job.caches = initializeCaches();
    }
}

// Get async import job status
export async function getAsyncImportStatus(req: Request, res: Response) {
    try {
        const { jobId } = req.params;
        const job = importJobs.get(jobId);

        if (!job) {
            return res.status(404).json({
                success: false,
                message: 'Job d\'import non trouvé'
            });
        }

        const elapsed = Date.now() - job.startTime;
        const progressPct = job.totalBatches > 0 ? Math.round((job.currentBatch / job.totalBatches) * 100) : 0;

        return res.json({
            success: true,
            jobId: job.id,
            status: job.status,
            progress: progressPct,
            currentBatch: job.currentBatch,
            totalBatches: job.totalBatches,
            stats: job.stats,
            elapsedMs: elapsed,
            elapsedSec: Math.round(elapsed / 1000),
            error: job.error
        });

    } catch (error) {
        return res.status(500).json({
            success: false,
            message: 'Erreur lors de la récupération du statut',
            error: error instanceof Error ? error.message : 'Erreur inconnue'
        });
    }
}

// Download template Excel file
export async function downloadTemplate(req: Request, res: Response) {
    try {
        const templateData = [
            {
                pays_code: 'CD',
                pays_nom: 'République Démocratique du Congo',
                province_code: 'KN',
                province_nom: 'Kinshasa',
                territoire_nom: 'Kinshasa',
                chefferie_secteur: 'Kinshasa',
                chefferie_type: 'secteur',
                groupement_nom: 'Kinshasa',
                village_nom: 'Gombe',
                type_localite: 'ville',
                zone_de_sante: 'Gombe',
                aire_de_sante: 'Gombe Centre',
                latitude: -4.3224,
                longitude: 15.3124
            },
            {
                pays_code: 'CD',
                pays_nom: 'République Démocratique du Congo',
                province_code: 'KN',
                province_nom: 'Kinshasa',
                territoire_nom: 'Kinshasa',
                chefferie_secteur: 'Kinshasa',
                chefferie_type: 'secteur',
                groupement_nom: 'Kinshasa',
                village_nom: 'Kalamu',
                type_localite: 'ville',
                zone_de_sante: 'Kalamu',
                aire_de_sante: 'Kalamu Centre',
                latitude: -4.3524,
                longitude: 15.3024
            },
            {
                pays_code: 'CD',
                pays_nom: 'République Démocratique du Congo',
                province_code: 'SU',
                province_nom: 'Sud-Kivu',
                territoire_nom: 'Bukavu',
                chefferie_secteur: 'Bukavu',
                chefferie_type: 'chefferie',
                groupement_nom: 'Bagira',
                village_nom: 'Bagira',
                type_localite: 'ville',
                zone_de_sante: 'Bagira',
                aire_de_sante: 'Bagira Centre',
                latitude: -2.5123,
                longitude: 28.8487
            }
        ];

        const worksheet = XLSX.utils.json_to_sheet(templateData);
        const workbook = XLSX.utils.book_new();
        XLSX.utils.book_append_sheet(workbook, worksheet, 'Localites');

        const buffer = XLSX.write(workbook, { type: 'buffer', bookType: 'xlsx' });

        res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
        res.setHeader('Content-Disposition', 'attachment; filename=template_localites_rdc.xlsx');
        res.send(buffer);
    } catch (error) {
        return res.status(500).json({
            success: false,
            message: 'Erreur lors de la génération du template',
            error: error instanceof Error ? error.message : 'Erreur inconnue'
        });
    }
}
