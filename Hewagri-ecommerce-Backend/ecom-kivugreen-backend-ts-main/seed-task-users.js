const connect = require('./dist/__databases/connecte').connect;
const Users = require('./dist/__models/model.users').Users;
const Roles = require('./dist/__models/model.roles').Roles;
const Hasroles = require('./dist/__models/model.hasroles').Hasroles;
const Extras = require('./dist/__models/model.extras').Extras;
const Cooperatives = require('./dist/__models/model.cooperatives').Cooperatives;
const bcrypt = require('bcrypt');

async function seedTaskUsers() {
    try {
        console.log("🔄 Connexion à la base de données...");
        await connect.authenticate();
        console.log("✅ Connecté");

        // Hash password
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

        // 1. Coop Admin 1 (+243970000000) - should have roles 1,2 and cooperative 1
        console.log("\n🔄 Creating Coop Admin 1 (+243970000000)...");
        const pwd1 = await hashPWD("password123");
        const phone1 = fillphone({ phone: "+243970000000" }); // becomes "0970000000"
        const [user1, user1Created] = await Users.findOrCreate({
            where: { phone: phone1 },
            defaults: {
                uuid: "uuid-coop-admin-1-task",
                nom: "CoopAdmin1",
                postnom: "Kivu",
                prenom: "Admin",
                email: "coopadmin1@kivugreen.cd",
                phone: phone1,
                password: pwd1,
                isvalidated: 1,
                idcooperative: 1,
                typeaccount: 2,
                sexe: "M"
            }
        });
        console.log("✅ Coop Admin 1:", user1.phone, "(ID:", user1.id, ")");

        // Assign roles: COOP_ADMIN (1) and ADMIN (2)
        await Hasroles.findOrCreate({ where: { TblEcomUserId: user1.id, TblEcomRoleId: 1 } });
        await Hasroles.findOrCreate({ where: { TblEcomUserId: user1.id, TblEcomRoleId: 2 } });
        console.log("✅ Rôles 1,2 assignés à Coop Admin 1");

        // Link as responsable of cooperative 1
        await Cooperatives.update({ id_responsable: user1.id }, { where: { id: 1 } });
        console.log("✅ Coop Admin 1 lié à la coopérative 1");

        // Extras for user1
        await Extras.findOrCreate({
            where: { id_user: user1.id },
            defaults: { id_user: user1.id, verification: "123456" }
        });

        // 2. Coop Admin 2 (+243970000001) - already exists as seeded Admin Coop 1
        // But the task says +243970000001 should be Coop Admin 2
        // Let's check if we need to update or create another
        console.log("\n🔄 Checking Coop Admin 2 (+243970000001)...");
        const phone2 = fillphone({ phone: "+243970000001" }); // becomes "0970000001"
        const existingUser2 = await Users.findOne({ where: { phone: phone2 } });
        if (existingUser2) {
            console.log("✅ Coop Admin 2 already exists:", existingUser2.phone, "(ID:", existingUser2.id, ")");
            // Update to have cooperative 2 and role 2
            await existingUser2.update({ idcooperative: 2 });
            await Hasroles.findOrCreate({ where: { TblEcomUserId: existingUser2.id, TblEcomRoleId: 2 } });
            await Cooperatives.update({ id_responsable: existingUser2.id }, { where: { id: 2 } });
            console.log("✅ Updated Coop Admin 2 to cooperative 2 with role 2");
        }

        // 3. Livreur (+243810000002) - should have role 3 (manager) and cooperative 1
        console.log("\n🔄 Creating Livreur (+243810000002)...");
        const pwd3 = await hashPWD("password123");
        const phone3 = fillphone({ phone: "+243810000002" }); // becomes "0810000002"
        const [user3, user3Created] = await Users.findOrCreate({
            where: { phone: phone3 },
            defaults: {
                uuid: "uuid-livreur-task",
                nom: "Livreur",
                postnom: "Test",
                prenom: "Pierre",
                email: "livreur@kivugreen.cd",
                phone: phone3,
                password: pwd3,
                isvalidated: 1,
                idcooperative: 1,
                typeaccount: 1,
                sexe: "M"
            }
        });
        console.log("✅ Livreur:", user3.phone, "(ID:", user3.id, ")");

        // Assign role: MANAGER (3) = Livreur
        await Hasroles.findOrCreate({ where: { TblEcomUserId: user3.id, TblEcomRoleId: 3 } });
        console.log("✅ Rôle 3 (manager/Livreur) assigné au Livreur");

        // Extras for user3
        await Extras.findOrCreate({
            where: { id_user: user3.id },
            defaults: { id_user: user3.id, verification: "123456" }
        });

        // 4. Client user (role 5 only) - for rejection test
        console.log("\n🔄 Creating Client user (role 5 only)...");
        const pwd4 = await hashPWD("password123");
        const phone4 = fillphone({ phone: "+243820000005" }); // becomes "0820000005"
        const [user4, user4Created] = await Users.findOrCreate({
            where: { phone: phone4 },
            defaults: {
                uuid: "uuid-client-test",
                nom: "Client",
                postnom: "Test",
                prenom: "Jean",
                email: "client@test.com",
                phone: phone4,
                password: pwd4,
                isvalidated: 1,
                idcooperative: 1,
                typeaccount: 1,
                sexe: "M"
            }
        });
        console.log("✅ Client user:", user4.phone, "(ID:", user4.id, ")");

        // Assign role: CLIENT (5) only
        await Hasroles.findOrCreate({ where: { TblEcomUserId: user4.id, TblEcomRoleId: 5 } });
        console.log("✅ Rôle 5 (client) assigné au Client user");

        // Extras for user4
        await Extras.findOrCreate({
            where: { id_user: user4.id },
            defaults: { id_user: user4.id, verification: "123456" }
        });

        // 5. Super admin without cooperative - for rejection test
        console.log("\n🔄 Creating Super admin without cooperative...");
        const pwd5 = await hashPWD("password123");
        const phone5 = fillphone({ phone: "+243830000001" }); // becomes "0830000001"
        const [user5, user5Created] = await Users.findOrCreate({
            where: { phone: phone5 },
            defaults: {
                uuid: "uuid-superadmin-nocoop",
                nom: "SuperAdmin",
                postnom: "NoCoop",
                prenom: "Test",
                email: "superadmin@test.com",
                phone: phone5,
                password: pwd5,
                isvalidated: 1,
                idcooperative: null, // No cooperative
                typeaccount: 2,
                sexe: "M"
            }
        });
        console.log("✅ Super admin without cooperative:", user5.phone, "(ID:", user5.id, ")");

        // Assign role: SUPER_ADMIN (1) only
        await Hasroles.findOrCreate({ where: { TblEcomUserId: user5.id, TblEcomRoleId: 1 } });
        console.log("✅ Rôle 1 (super_admin) assigné au Super admin");

        // Extras for user5
        await Extras.findOrCreate({
            where: { id_user: user5.id },
            defaults: { id_user: user5.id, verification: "123456" }
        });

        console.log("\n🎉 Seed Task Users terminé !");
        console.log("\n📋 Comptes de test créés :");
        console.log("   👤 Coop Admin 1: +243970000000 (stored as 0970000000) / password123 (rôles: 1=super_admin, 2=admin) - coop 1");
        console.log("   👤 Coop Admin 2: +243970000001 (stored as 0970000001) / password123 (rôles: 1=super_admin, 2=admin, 3=manager) - coop 2");
        console.log("   👤 Livreur:      +243810000002 (stored as 0810000002) / password123 (rôle: 3=manager) - coop 1");
        console.log("   👤 Client:       +243820000005 (stored as 0820000005) / password123 (rôle: 5=client) - coop 1");
        console.log("   👤 SuperAdmin:   +243830000001 (stored as 0830000001) / password123 (rôle: 1=super_admin) - NO cooperative");

    } catch (error) {
        console.error("❌ Erreur:", error);
    } finally {
        await connect.close();
        process.exit(0);
    }
}

seedTaskUsers();