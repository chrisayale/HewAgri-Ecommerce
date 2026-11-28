const connect = require('./dist/__databases/connecte').connect;
const Users = require('./dist/__models/model.users').Users;
const Hasroles = require('./dist/__models/model.hasroles').Hasroles;

async function fixSuperAdmin() {
    try {
        console.log("🔄 Connexion à la base de données...");
        await connect.authenticate();
        console.log("✅ Connecté");

        const phone = "0830000001"; // +243830000001
        const user = await Users.findOne({ where: { phone } });

        if (user) {
            console.log("✅ Found user:", user.phone, "(ID:", user.id, ")");

            // Remove any existing roles
            await Hasroles.destroy({ where: { TblEcomUserId: user.id } });
            console.log("✅ Removed existing roles");

            // Assign role: SUPER_ADMIN (1) only
            await Hasroles.findOrCreate({ where: { TblEcomUserId: user.id, TblEcomRoleId: 1 } });
            console.log("✅ Rôle 1 (super_admin) assigné");

            // Ensure no cooperative
            await user.update({ idcooperative: null });
            console.log("✅ Removed cooperative");

        } else {
            console.log("❌ User not found");
        }

    } catch (error) {
        console.error("❌ Erreur:", error);
    } finally {
        await connect.close();
        process.exit(0);
    }
}

fixSuperAdmin();