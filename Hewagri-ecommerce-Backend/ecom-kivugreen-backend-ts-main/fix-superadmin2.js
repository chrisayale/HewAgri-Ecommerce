const connect = require('./dist/__databases/connecte').connect;
const Users = require('./dist/__models/model.users').Users;

async function fixSuperAdmin2() {
    try {
        console.log("🔄 Connexion à la base de données...");
        await connect.authenticate();
        console.log("✅ Connecté");

        const phone = "0830000001"; // +243830000001
        const user = await Users.findOne({ where: { phone } });

        if (user) {
            console.log("✅ Found user:", user.phone, "(ID:", user.id, ")");

            // Set isvalidated to 1
            await user.update({ isvalidated: 1 });
            console.log("✅ Set isvalidated to 1");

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

fixSuperAdmin2();