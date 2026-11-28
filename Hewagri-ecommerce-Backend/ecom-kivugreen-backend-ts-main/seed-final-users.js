const connect = require('./dist/__databases/connecte').connect;
const Users = require('./dist/__models/model.users').Users;
const Roles = require('./dist/__models/model.roles').Roles;
const Hasroles = require('./dist/__models/model.hasroles').Hasroles;
const Extras = require('./dist/__models/model.extras').Extras;
const Cooperatives = require('./dist/__models/model.cooperatives').Cooperatives;
const bcrypt = require('bcrypt');

async function seedFinalUsers() {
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

        // 1. Livreur (+243810000002) - should have role 3 (manager) and cooperative 1
        console.log("\n🔄 Creating Livreur (+243810000002)...");
        const pwd1 = await hashPWD("password123");
        const phone1 = fillphone({ phone: "+243810000002" }); // becomes "0810000002"
        const [user1, user1Created] = await Users.findOrCreate({
            where: { phone: phone1 },
            defaults: {
                uuid: "uuid-livreur-task",
                nom: "Livreur",
                postnom: "Test",
                prenom: "Pierre",
                email: "livreur.task@kivugreen.cd",  // Different email
                phone: phone1,
                password: pwd1,
                isvalidated: 1,
                idcooperative: 1,
                typeaccount: 1,
                sexe: "M"
            }
        });
        console.log("✅ Livreur:", user1.phone, "(ID:", user1.id, "), Created:", user1Created);

        // Assign role: MANAGER (3) = Livreur
        await Hasroles.findOrCreate({ where: { TblEcomUserId: user1.id, TblEcomRoleId: 3 } });
        console.log("✅ Rôle 3 (manager/Livreur) assigné au Livreur");

        // Extras for user1
        await Extras.findOrCreate({
            where: { id_user: user1.id },
            defaults: { id_user: user1.id, verification: "123456" }
        });

        // 2. Client user (role 5 only) - for rejection test
        console.log("\n🔄 Creating Client user (role 5 only)...");
        const pwd2 = await hashPWD("password123");
        const phone2 = fillphone({ phone: "+243820000005" }); // becomes "0820000005"
        const [user2, user2Created] = await Users.findOrCreate({
            where: { phone: phone2 },
            defaults: {
                uuid: "uuid-client-test",
                nom: "Client",
                postnom: "Test",
                prenom: "Jean",
                email: "client.test@test.com",
                phone: phone2,
                password: pwd2,
                isvalidated: 1,
                idcooperative: 1,
                typeaccount: 1,
                sexe: "M"
            }
        });
        console.log("✅ Client user:", user2.phone, "(ID:", user2.id, "), Created:", user2Created);

        // Assign role: CLIENT (5) only
        await Hasroles.findOrCreate({ where: { TblEcomUserId: user2.id, TblEcomRoleId: 5 } });
        console.log("✅ Rôle 5 (client) assigné au Client user");

        // Extras for user2
        await Extras.findOrCreate({
            where: { id_user: user2.id },
            defaults: { id_user: user2.id, verification: "123456" }
        });

        // 3. Super admin without cooperative - for rejection test
        console.log("\n🔄 Creating Super admin without cooperative...");
        const pwd3 = await hashPWD("password123");
        const phone3 = fillphone({ phone: "+243830000001" }); // becomes "0830000001"
        const [user3, user3Created] = await Users.findOrCreate({
            where: { phone: phone3 },
            defaults: {
                uuid: "uuid-superadmin-nocoop",
                nom: "SuperAdmin",
                postnom: "NoCoop",
                prenom: "Test",
                email: "superadmin.test@test.com",
                phone: phone3,
                password: pwd3,
                isvalidated: 1,
                idcooperative: null, // No cooperative
                typeaccount: 2,
                sexe: "M"
            }
        });
        console.log("✅ Super admin without cooperative:", user3.phone, "(ID:", user3.id, "), Created:", user3Created);

        // Assign role: SUPER_ADMIN (1) only
        await Hasroles.findOrCreate({ where: { TblEcomUserId: user3.id, TblEcomRoleId: 1 } });
        console.log("✅ Rôle 1 (super_admin) assigné au Super admin");

        // Extras for user3
        await Extras.findOrCreate({
            where: { id_user: user3.id },
            defaults: { id_user: user3.id, verification: "123456" }
        });

        console.log("\n🎉 Seed Final Users terminé !");

    } catch (error) {
        console.error("❌ Erreur:", error);
    } finally {
        await connect.close();
        process.exit(0);
    }
}

seedFinalUsers();