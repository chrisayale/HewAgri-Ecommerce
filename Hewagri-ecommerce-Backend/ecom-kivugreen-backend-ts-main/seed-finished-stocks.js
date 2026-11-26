const connect = require('./dist/__databases/connecte').connect;
const Stocks = require('./dist/__models/model.stocks').Stocks;
const Hasproducts = require('./dist/__models/model.hasproducts').Hasproducts;
const Produits = require('./dist/__models/model.produits').Produits;
const Cooperatives = require('./dist/__models/model.cooperatives').Cooperatives;
const Unites = require('./dist/__models/model.unitemesures').Unites;
const Categories = require('./dist/__models/model.categories').Categories;
const Users = require('./dist/__models/model.users').Users;
const Historiquesmembersstocks = require('./dist/__models/model.histories').Historiquesmembersstocks;
const { randomLongNumber } = require('./dist/__helpers/helper.random');

async function seedFinishedStocks() {
    try {
        console.log("🔄 Connexion à la base de données...");
        await connect.authenticate();
        console.log("✅ Connecté");

        // Get all cooperatives
        const cooperatives = await Cooperatives.findAll({
            attributes: ['id', 'sigle', 'cooperative'],
            order: [['id', 'ASC']]
        });
        console.log(`\n📋 ${cooperatives.length} coopératives trouvées`);

        // Get all products
        const products = await Produits.findAll({
            attributes: ['id', 'produit', 'id_category', 'id_unity'],
            order: [['id', 'ASC']]
        });
        console.log(`📦 ${products.length} produits disponibles`);

        // Get units for display
        const units = await Unites.findAll({
            attributes: ['id', 'unity'],
        });
        const unitMap = new Map(units.map(u => [u.id, u.unity]));

        // Get platform admin for createdby
        const platformAdmin = await Users.findOne({
            where: { email: 'platform-admin@kivugreen.cd' },
            attributes: ['id'],
        });
        const createdById = platformAdmin?.id || 1;

        let totalFinishedCreated = 0;
        let totalFinishedExisting = 0;

        // For each cooperative, create finished stocks
        for (const coop of cooperatives) {
            console.log(`\n🔄 Traitement: ${coop.sigle} (${coop.cooperative})`);

            // Get existing hasproducts for this cooperative
            const existingHasProducts = await Hasproducts.findAll({
                where: { TblEcomCooperativeId: coop.id },
                attributes: ['id', 'qte', 'qte_critique', 'TblEcomProduitId', 'TblEcomStockId', 'prix_unitaire', 'prix_plus_commission', 'currency', 'TblEcomCategoryId', 'TblEcomUnitesmesureId', 'date_production'],
                order: [['id', 'ASC']]
            });

            console.log(`   📊 ${existingHasProducts.length} produits en stock actuellement`);

            // Select products to make finished (up to 3 per cooperative)
            const productsToFinish = existingHasProducts.slice(0, 3);

            for (const hp of productsToFinish) {
                const product = products.find(p => p.id === hp.TblEcomProduitId);
                if (!product) continue;

                // Deterministic reference for idempotency
                const finishRef = `FIN-${coop.sigle}-${product.produit.replace(/\s+/g, '-').toUpperCase()}`;
                const transactionRef = `TRX-FIN-${coop.sigle}-${product.id.toString().padStart(4, '0')}`;

                // Set qte_critique if not set (e.g., 5-10 units)
                const qteCritique = hp.qte_critique || (5 + (product.id % 6));

                // 1. Create a Stock transaction for the finished stock (idempotent on transaction)
                const [stock, stockCreated] = await Stocks.findOrCreate({
                    where: { transaction: transactionRef },
                    defaults: {
                        transaction: transactionRef,
                        id_cooperative: coop.id,
                        date_production: hp.date_production || new Date().toISOString().split('T')[0],
                        date_expiration: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString().split('T')[0], // 30 days from now
                        description: `Stock écoulé - ${product.produit} - ${coop.sigle}`,
                        createdby: createdById,
                    },
                });

                if (stockCreated) console.log(`   ✅ Stock transaction créé: ${transactionRef}`);
                else console.log(`   ℹ️ Stock transaction existe déjà: ${transactionRef}`);

                // 2. Update or create Hasproducts with qte = 0 (finished)
                // Use findOrCreate with the unique index (TblEcomCooperativeId, TblEcomProduitId)
                const [hasProduct, hpCreated] = await Hasproducts.findOrCreate({
                    where: {
                        TblEcomCooperativeId: coop.id,
                        TblEcomProduitId: product.id,
                    },
                    defaults: {
                        TblEcomCooperativeId: coop.id,
                        TblEcomProduitId: product.id,
                        TblEcomStockId: stock.id,
                        TblEcomCategoryId: hp.TblEcomCategoryId || product.id_category,
                        TblEcomUnitesmesureId: hp.TblEcomUnitesmesureId || product.id_unity,
                        qte: 0, // FINISHED - quantity is 0
                        qte_critique: qteCritique,
                        prix_unitaire: hp.prix_unitaire || 1000,
                        prix_plus_commission: hp.prix_plus_commission || 1100,
                        currency: hp.currency || 'CDF',
                        date_production: hp.date_production || new Date().toISOString().split('T')[0],
                    },
                });

                if (!hpCreated) {
                    // Update existing to set qte = 0 and qte_critique
                    await hasProduct.update({
                        qte: 0,
                        qte_critique: qteCritique,
                        TblEcomStockId: stock.id,
                    });
                    console.log(`   🔄 Hasproducts mis à jour (qte=0): ${product.produit} - Critique: ${qteCritique}`);
                    totalFinishedExisting++;
                } else {
                    console.log(`   ✅ Hasproducts créé (qte=0): ${product.produit} - Critique: ${qteCritique}`);
                    totalFinishedCreated++;
                }

                // 3. Create Historiquesmembersstocks entry for tracking (idempotent)
                const historyKey = {
                    TblEcomCooperativeId: coop.id,
                    TblEcomProduitId: product.id,
                    TblEcomCategoryId: hp.TblEcomCategoryId || product.id_category,
                    TblEcomUnitesmesureId: hp.TblEcomUnitesmesureId || product.id_unity,
                    TblEcomStockId: stock.id,
                    date_production: hp.date_production || new Date().toISOString().split('T')[0],
                };

                const [history] = await Historiquesmembersstocks.findOrCreate({
                    where: historyKey,
                    defaults: {
                        ...historyKey,
                        qte: 0,
                    },
                });

                const unitName = unitMap.get(product.id_unity) || 'kg';
                console.log(`      📦 ${product.produit} - Qté: 0 ${unitName} | Critique: ${qteCritique} ${unitName} | StockID: ${stock.id}`);
            }

            // Ensure at least 2 products remain in stock (qte > 0) for "Stock disponible" screen
            const productsInStock = existingHasProducts.filter(hp => hp.qte > 0);
            console.log(`   ✅ ${productsInStock.length} produits restent en stock (qte > 0)`);
        }

        console.log("\n===========================================");
        console.log("🎉 SEED STOCKS ÉCOULÉS TERMINÉ !");
        console.log("===========================================");
        console.log(`Nouveaux produits écoulés créés: ${totalFinishedCreated}`);
        console.log(`Produits écoulés mis à jour (existants): ${totalFinishedExisting}`);
        console.log(`Total produits écoulés: ${totalFinishedCreated + totalFinishedExisting}`);
        console.log("\n💡 L'écran 'Stock écoulé' (StocklistStockItemsFinished.jsx) filtre sur:");
        console.log("   - qte <= 0 (écoulé)");
        console.log("   - qte <= qte_critique (quantité critique)");
        console.log("\n🔍 Pour vérifier sur le POS web:");
        console.log("   1. Démarrez le backend: cd backend && npm start");
        console.log("   2. Démarrez le POS: cd pos && npx expo start --web");
        console.log("   3. Connectez-vous et allez sur 'Stock écoulé'");
        console.log("===========================================\n");

    } catch (error) {
        console.error("❌ Erreur:", error);
    } finally {
        await connect.close();
        process.exit(0);
    }
}

seedFinishedStocks();