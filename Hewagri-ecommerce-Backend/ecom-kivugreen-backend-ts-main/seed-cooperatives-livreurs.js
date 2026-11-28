const connect = require('./dist/__databases/connecte').connect;
const Users = require('./dist/__models/model.users').Users;
const Roles = require('./dist/__models/model.roles').Roles;
const Hasroles = require('./dist/__models/model.hasroles').Hasroles;
const Extras = require('./dist/__models/model.extras').Extras;
const Cooperatives = require('./dist/__models/model.cooperatives').Cooperatives;
const Hasmembers = require('./dist/__models/model.hasmembers').Hasmembers;
const bcrypt = require('bcrypt');

async function seedCooperativesLivreurs() {
    try {
        console.log("🔄 Connexion à la base de données...");
        await connect.authenticate();
        console.log("✅ Connecté");

        // Hash password helper
        const hashPWD = async (plaintext) => {
            return await bcrypt.hash(plaintext, 10);
        };

        // fillphone function equivalent
        const fillphone = ({ phone }) => {
            switch (phone.charAt(0)) {
                case '0': return String(phone);
                case '+': return String(`0${phone.substring(4)}`);
                case '2': return String(`0${phone.substring(3)}`);
                default: return String(`0${phone}`);
            }
        };

        // Generate unique carte number
        const generateCarte = () => {
            return Math.floor(100000000000 + Math.random() * 900000000000).toString();
        };

        // ============================================
        // COOPÉRATIVES
        // ============================================

        // Cooperative 1: Coopérative KivuGreen Goma
        console.log("\n🔄 Création de la Coopérative KivuGreen Goma...");
        const [coop1, coop1Created] = await Cooperatives.findOrCreate({
            where: { sigle: "KG-GOMA" },
            defaults: {
                cooperative: "Coopérative KivuGreen Goma",
                sigle: "KG-GOMA",
                phone: "+243811111111",
                email: "goma@kivugreen.cd",
                adresse: "Quartier Himbi, Commune de Goma, Nord-Kivu, RDC",
                num_enregistrement: "RG-2024-KG-001",
                isformel: 1,
                description: "Coopérative agricole KivuGreen basée à Goma",
                id_category: 1,
                coordonnees_gps: "-1.6746,29.2285",
            }
        });
        console.log("✅ Coopérative 1:", coop1.cooperative, "(ID:", coop1.id, ")");

        // Cooperative 2: Coopérative KivuGreen Bukavu
        console.log("\n🔄 Création de la Coopérative KivuGreen Bukavu...");
        const [coop2, coop2Created] = await Cooperatives.findOrCreate({
            where: { sigle: "KG-BKV" },
            defaults: {
                cooperative: "Coopérative KivuGreen Bukavu",
                sigle: "KG-BKV",
                phone: "+243822222222",
                email: "bukavu@kivugreen.cd",
                adresse: "Quartier Nyawera, Commune d'Ibanda, Sud-Kivu, RDC",
                num_enregistrement: "RG-2024-KG-002",
                isformel: 1,
                description: "Coopérative agricole KivuGreen basée à Bukavu",
                id_category: 1,
                coordonnees_gps: "-2.5123,28.8481",
            }
        });
        console.log("✅ Coopérative 2:", coop2.cooperative, "(ID:", coop2.id, ")");

        // Cooperative 3: Coopérative KivuGreen Beni
        console.log("\n🔄 Création de la Coopérative KivuGreen Beni...");
        const [coop3, coop3Created] = await Cooperatives.findOrCreate({
            where: { sigle: "KG-BENI" },
            defaults: {
                cooperative: "Coopérative KivuGreen Beni",
                sigle: "KG-BENI",
                phone: "+243833333333",
                email: "beni@kivugreen.cd",
                adresse: "Quartier Matonge, Commune de Beni, Nord-Kivu, RDC",
                num_enregistrement: "RG-2024-KG-003",
                isformel: 1,
                description: "Coopérative agricole KivuGreen basée à Beni",
                id_category: 1,
                coordonnees_gps: "0.4931,29.4731",
            }
        });
        console.log("✅ Coopérative 3:", coop3.cooperative, "(ID:", coop3.id, ")");

        // ============================================
        // ADMINS DE COOPÉRATIVES (role 2 = admin)
        // ============================================

        // Admin Coop 1
        console.log("\n🔄 Création Admin Coopérative Goma...");
        const pwdAdmin1 = await hashPWD("admin123");
        const phoneAdmin1 = fillphone({ phone: "+243811111112" });
        const [admin1, admin1Created] = await Users.findOrCreate({
            where: { phone: phoneAdmin1 },
            defaults: {
                uuid: "uuid-admin-coop-goma",
                nom: "Admin",
                postnom: "Coop",
                prenom: "Goma",
                email: "admin.goma@kivugreen.cd",
                phone: phoneAdmin1,
                password: pwdAdmin1,
                isvalidated: 1,
                typeaccount: 2,
                sexe: "M"
            }
        });
        console.log("✅ Admin Coop 1:", admin1.phone, "(ID:", admin1.id, "), Created:", admin1Created);
        await Hasroles.findOrCreate({ where: { TblEcomUserId: admin1.id, TblEcomRoleId: 2 } });
        console.log("✅ Rôle 2 (admin) assigné à Admin Coop 1");
        await Extras.findOrCreate({ where: { id_user: admin1.id }, defaults: { id_user: admin1.id, verification: "123456" } });
        // Link admin to cooperative via Hasmembers
        await Hasmembers.findOrCreate({
            where: { TblEcomUserId: admin1.id, TblEcomCooperativeId: coop1.id },
            defaults: { TblEcomUserId: admin1.id, TblEcomCooperativeId: coop1.id, is_payed: 1, carte: generateCarte() }
        });
        console.log("✅ Admin Coop 1 lié à la coopérative via Hasmembers");

        // Admin Coop 2
        console.log("\n🔄 Création Admin Coopérative Bukavu...");
        const pwdAdmin2 = await hashPWD("admin123");
        const phoneAdmin2 = fillphone({ phone: "+243822222223" });
        const [admin2, admin2Created] = await Users.findOrCreate({
            where: { phone: phoneAdmin2 },
            defaults: {
                uuid: "uuid-admin-coop-bukavu",
                nom: "Admin",
                postnom: "Coop",
                prenom: "Bukavu",
                email: "admin.bukavu@kivugreen.cd",
                phone: phoneAdmin2,
                password: pwdAdmin2,
                isvalidated: 1,
                typeaccount: 2,
                sexe: "M"
            }
        });
        console.log("✅ Admin Coop 2:", admin2.phone, "(ID:", admin2.id, "), Created:", admin2Created);
        await Hasroles.findOrCreate({ where: { TblEcomUserId: admin2.id, TblEcomRoleId: 2 } });
        console.log("✅ Rôle 2 (admin) assigné à Admin Coop 2");
        await Extras.findOrCreate({ where: { id_user: admin2.id }, defaults: { id_user: admin2.id, verification: "123456" } });
        // Link admin to cooperative via Hasmembers
        await Hasmembers.findOrCreate({
            where: { TblEcomUserId: admin2.id, TblEcomCooperativeId: coop2.id },
            defaults: { TblEcomUserId: admin2.id, TblEcomCooperativeId: coop2.id, is_payed: 1, carte: generateCarte() }
        });
        console.log("✅ Admin Coop 2 lié à la coopérative via Hasmembers");

        // Admin Coop 3
        console.log("\n🔄 Création Admin Coopérative Beni...");
        const pwdAdmin3 = await hashPWD("admin123");
        const phoneAdmin3 = fillphone({ phone: "+243833333334" });
        const [admin3, admin3Created] = await Users.findOrCreate({
            where: { phone: phoneAdmin3 },
            defaults: {
                uuid: "uuid-admin-coop-beni",
                nom: "Admin",
                postnom: "Coop",
                prenom: "Beni",
                email: "admin.beni@kivugreen.cd",
                phone: phoneAdmin3,
                password: pwdAdmin3,
                isvalidated: 1,
                typeaccount: 2,
                sexe: "M"
            }
        });
        console.log("✅ Admin Coop 3:", admin3.phone, "(ID:", admin3.id, "), Created:", admin3Created);
        await Hasroles.findOrCreate({ where: { TblEcomUserId: admin3.id, TblEcomRoleId: 2 } });
        console.log("✅ Rôle 2 (admin) assigné à Admin Coop 3");
        await Extras.findOrCreate({ where: { id_user: admin3.id }, defaults: { id_user: admin3.id, verification: "123456" } });
        // Link admin to cooperative via Hasmembers
        await Hasmembers.findOrCreate({
            where: { TblEcomUserId: admin3.id, TblEcomCooperativeId: coop3.id },
            defaults: { TblEcomUserId: admin3.id, TblEcomCooperativeId: coop3.id, is_payed: 1, carte: generateCarte() }
        });
        console.log("✅ Admin Coop 3 lié à la coopérative via Hasmembers");

        // Link admins as responsables of their cooperatives
        await coop1.update({ id_responsable: admin1.id });
        await coop2.update({ id_responsable: admin2.id });
        await coop3.update({ id_responsable: admin3.id });
        console.log("✅ Admins liés comme responsables de leurs coopératives");

        // ============================================
        // LIVREURS (role 3 = manager/livreur)
        // ============================================

        // Helper function to create livreur and link to cooperative
        async function createLivreur({ phone, nom, postnom, prenom, email, coop, coopId, index }) {
            console.log(`\n🔄 Création Livreur ${index} Coop ${coop}...`);
            const pwd = await hashPWD("livreur123");
            const phoneNorm = fillphone({ phone });
            const [livreur, created] = await Users.findOrCreate({
                where: { phone: phoneNorm },
                defaults: {
                    uuid: `uuid-livreur-${coop.toLowerCase()}-${index}`,
                    nom,
                    postnom,
                    prenom,
                    email,
                    phone: phoneNorm,
                    password: pwd,
                    isvalidated: 1,
                    typeaccount: 1,
                    sexe: "M"
                }
            });
            console.log(`✅ Livreur ${index} Coop ${coop}:`, livreur.phone, "(ID:", livreur.id, "), Created:", created);
            await Hasroles.findOrCreate({ where: { TblEcomUserId: livreur.id, TblEcomRoleId: 3 } });
            console.log(`✅ Rôle 3 (manager/livreur) assigné à Livreur ${index} Coop ${coop}`);
            await Extras.findOrCreate({ where: { id_user: livreur.id }, defaults: { id_user: livreur.id, verification: "123456" } });
            // Link livreur to cooperative via Hasmembers
            await Hasmembers.findOrCreate({
                where: { TblEcomUserId: livreur.id, TblEcomCooperativeId: coopId },
                defaults: { TblEcomUserId: livreur.id, TblEcomCooperativeId: coopId, is_payed: 1, carte: generateCarte() }
            });
            console.log(`✅ Livreur ${index} Coop ${coop} lié à la coopérative via Hasmembers`);
        }

        // Livreurs for Coop 1 (Goma) - 3 livreurs
        const livreursCoop1 = [
            { phone: "+243811111120", nom: "Livreur", postnom: "Goma", prenom: "Jean", email: "livreur1.goma@kivugreen.cd" },
            { phone: "+243811111121", nom: "Livreur", postnom: "Goma", prenom: "Pierre", email: "livreur2.goma@kivugreen.cd" },
            { phone: "+243811111122", nom: "Livreur", postnom: "Goma", prenom: "Paul", email: "livreur3.goma@kivugreen.cd" },
        ];

        for (let i = 0; i < livreursCoop1.length; i++) {
            const l = livreursCoop1[i];
            await createLivreur({ ...l, coop: "Goma", coopId: coop1.id, index: i+1 });
        }

        // Livreurs for Coop 2 (Bukavu) - 2 livreurs
        const livreursCoop2 = [
            { phone: "+243822222230", nom: "Livreur", postnom: "Bukavu", prenom: "Jacques", email: "livreur1.bukavu@kivugreen.cd" },
            { phone: "+243822222231", nom: "Livreur", postnom: "Bukavu", prenom: "André", email: "livreur2.bukavu@kivugreen.cd" },
        ];

        for (let i = 0; i < livreursCoop2.length; i++) {
            const l = livreursCoop2[i];
            await createLivreur({ ...l, coop: "Bukavu", coopId: coop2.id, index: i+1 });
        }

        // Livreurs for Coop 3 (Beni) - 2 livreurs
        const livreursCoop3 = [
            { phone: "+243833333340", nom: "Livreur", postnom: "Beni", prenom: "Michel", email: "livreur1.beni@kivugreen.cd" },
            { phone: "+243833333341", nom: "Livreur", postnom: "Beni", prenom: "David", email: "livreur2.beni@kivugreen.cd" },
        ];

        for (let i = 0; i < livreursCoop3.length; i++) {
            const l = livreursCoop3[i];
            await createLivreur({ ...l, coop: "Beni", coopId: coop3.id, index: i+1 });
        }

        // ============================================
        // SUMMARY
        // ============================================
        console.log("\n🎉 Seed Coopératives et Livreurs terminé !");
        console.log("\n📋 RÉCAPITULATIF :");
        console.log("\n🏢 COOPÉRATIVES (3) :");
        console.log(`   1. ${coop1.cooperative} (ID: ${coop1.id}) - Sigle: ${coop1.sigle}`);
        console.log(`      Admin: ${admin1.phone} / Password: admin123`);
        console.log(`      Livreurs: 3 comptes (livreur1.goma, livreur2.goma, livreur3.goma) / Password: livreur123`);
        console.log(`   2. ${coop2.cooperative} (ID: ${coop2.id}) - Sigle: ${coop2.sigle}`);
        console.log(`      Admin: ${admin2.phone} / Password: admin123`);
        console.log(`      Livreurs: 2 comptes (livreur1.bukavu, livreur2.bukavu) / Password: livreur123`);
        console.log(`   3. ${coop3.cooperative} (ID: ${coop3.id}) - Sigle: ${coop3.sigle}`);
        console.log(`      Admin: ${admin3.phone} / Password: admin123`);
        console.log(`      Livreurs: 2 comptes (livreur1.beni, livreur2.beni) / Password: livreur123`);

        console.log("\n👥 TOTAL UTILISATEURS CRÉÉS :");
        console.log("   - 3 Admins de coopérative (rôle 2)");
        console.log("   - 7 Livreurs (rôle 3)");
        console.log("   = 10 utilisateurs au total");

        console.log("\n✅ Tous les comptes peuvent se connecter via /api/users/user/auth");

    } catch (error) {
        console.error("❌ Erreur:", error);
    } finally {
        await connect.close();
        process.exit(0);
    }
}

seedCooperativesLivreurs();