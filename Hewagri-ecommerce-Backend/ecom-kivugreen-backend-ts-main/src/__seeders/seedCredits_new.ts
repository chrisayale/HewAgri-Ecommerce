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
    const { Credits } = await import('../__models/model.credits');

    // Fetch all required data
    const cooperatives = await Cooperatives.findAll({
        attributes: ['id', 'sigle', 'cooperative', 'isformel', 'id_category'],
        include: [
            {
                model: Categoriescooperatives,
                attributes: ['category'],
                required: false,
            },
        ],
        limit: 11, // Platform + 10 seeded cooperatives
    });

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
        const coopCategory = (coop as any).Categoriecooperative?.category || 'Inconnue';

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

            const creditDateStr = creditDate.toISOString().slice(0, 19).replace('T', ' '); // YYYY-MM-DD HH:MM:SS

            // Create credit request - idempotent on unique motif code
            const [credit, creditCreated] = await Credits.findOrCreate({
                where: {
                    id_cooperative: coopId,
                    id_user: createdById,
                    motif: motif, // Unique motif with embedded code ensures idempotency
                },
                defaults: {
                    id_cooperative: coopId,
                    id_user: createdById,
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
                console.log(`  ✓ Created coop credit: ${coop.sigle} - ${montant} ${currency} - ${statusLabels[status]} - ${motif.substring(0, 50)}...`);
            } else {
                totalCreditsExisting++;
                console.log(`  ⊙ Existing coop credit: ${coop.sigle} - ${motif.substring(0, 50)}...`);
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

            const creditDateStr = creditDate.toISOString().slice(0, 19).replace('T', ' '); // YYYY-MM-DD HH:MM:SS

            // Create credit request - idempotent on unique motif code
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
                console.log(`  ✓ Created member credit: ${coop.sigle} - Membre ${memberId} - ${montant} ${currency} - ${statusLabels[status]} - ${motif.substring(0, 50)}...`);
            } else {
                totalCreditsExisting++;
                console.log(`  ⊙ Existing member credit: ${coop.sigle} - Membre ${memberId} - ${motif.substring(0, 50)}...`);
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