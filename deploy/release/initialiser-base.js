#!/usr/bin/env node
/*
 * Initialise une base de production VIDE avec le schéma de cette version.
 *
 * À lancer depuis un dossier backend de la version (dist/, node_modules/,
 * config/, .env) — la base visée est celle de config/ (la même que l'API).
 *
 *   node initialiser-base.js --schema       crée/complète toutes les tables (sync des modèles,
 *                                           comme le mode dev). REFUSE si une table contient
 *                                           la moindre ligne.
 *   node initialiser-base.js --roles        insère les 8 rôles (mêmes identifiants qu'en dev).
 *   node initialiser-base.js --super-admin  crée le compte super-admin à partir de
 *                                           SUPERADMIN_NOM, SUPERADMIN_PRENOM, SUPERADMIN_EMAIL,
 *                                           SUPERADMIN_PHONE ; le mot de passe est généré et écrit
 *                                           dans SUPERADMIN_FICHIER (chmod 600), jamais affiché.
 *
 * Les comptes de démonstration du seed de dev (mots de passe connus) ne sont
 * JAMAIS créés par ce script.
 */
'use strict';
const path = require('path');
const fs = require('fs');
const crypto = require('crypto');

const racine = process.cwd();
const charger = (p) => require(path.join(racine, 'dist', p));

const ROLES = [
    { id: 1, role: 'super_admin', description: 'Platform super administrator' },
    { id: 2, role: 'admin', description: 'Administrator' },
    { id: 3, role: 'manager', description: 'Manager' },
    { id: 4, role: 'agent', description: 'Agent / Livreur' },
    { id: 5, role: 'client', description: 'E-commerce client' },
    { id: 6, role: 'banque_partenaire', description: 'Responsable banque partenaire' },
    { id: 7, role: 'partenaire', description: 'Responsable autre partenaire (ONG, fournisseur, etc.)' },
    { id: 8, role: 'transporteur_partenaire', description: 'Responsable transporteur partenaire' },
];

async function main() {
    const mode = process.argv[2];
    if (!['--schema', '--roles', '--super-admin'].includes(mode)) {
        console.error('Usage : node initialiser-base.js --schema | --roles | --super-admin');
        process.exit(2);
    }

    const { connect } = charger('__databases/connecte');
    // Même ordre de chargement qu'au démarrage de l'API : modèles, puis
    // contrôleurs (qui déclarent aussi des associations), puis associations.
    charger('__models/index');
    charger('__routes/index');
    charger('__models/associations').initAssociations();

    await connect.authenticate();
    const [[{ base }]] = await connect.query('SELECT DATABASE() AS base');
    console.log(`Base : ${base}`);

    if (mode === '--schema') {
        const [tables] = await connect.query(
            'SELECT TABLE_NAME AS t FROM information_schema.tables WHERE table_schema = DATABASE()');
        for (const { t } of tables) {
            const [[{ n }]] = await connect.query(`SELECT COUNT(*) AS n FROM \`${t}\``);
            if (Number(n) > 0) throw new Error(`la table ${t} contient ${n} ligne(s) : refus (base non vide)`);
        }
        console.log(`${tables.length} table(s) existante(s), toutes vides.`);
        await connect.sync({ alter: true });
        const [[{ total }]] = await connect.query(
            'SELECT COUNT(*) AS total FROM information_schema.tables WHERE table_schema = DATABASE()');
        console.log(`Schéma synchronisé : ${total} tables.`);
    }

    if (mode === '--roles') {
        const { Roles } = charger('__models/model.roles');
        for (const r of ROLES) {
            const [role, cree] = await Roles.findOrCreate({ where: { id: r.id }, defaults: r });
            console.log(`${cree ? 'créé ' : 'existe'}  ${role.id} ${role.role}`);
        }
    }

    if (mode === '--super-admin') {
        const { SUPERADMIN_NOM, SUPERADMIN_PRENOM, SUPERADMIN_EMAIL, SUPERADMIN_PHONE, SUPERADMIN_FICHIER } = process.env;
        if (!SUPERADMIN_NOM || !SUPERADMIN_EMAIL || !SUPERADMIN_PHONE || !SUPERADMIN_FICHIER) {
            throw new Error('SUPERADMIN_NOM, SUPERADMIN_EMAIL, SUPERADMIN_PHONE et SUPERADMIN_FICHIER sont obligatoires');
        }
        const { Users } = charger('__models/model.users');
        const { Hasroles } = charger('__models/model.hasroles');
        const { Extras } = charger('__models/model.extras');
        const { hashPWD } = charger('__helpers/helper.passwords');
        const { fillphone } = charger('__helpers/helper.fillphone');

        const phone = fillphone({ phone: SUPERADMIN_PHONE });
        const deja = await Users.findOne({ where: { email: SUPERADMIN_EMAIL } }) || await Users.findOne({ where: { phone } });
        if (deja) throw new Error(`un compte existe déjà avec cet e-mail ou ce téléphone (id ${deja.id}) : rien n'est modifié`);

        const motDePasse = crypto.randomBytes(12).toString('base64url');
        const t = await connect.transaction();
        try {
            const user = await Users.create({
                nom: SUPERADMIN_NOM,
                postnom: '',
                prenom: SUPERADMIN_PRENOM || '',
                email: SUPERADMIN_EMAIL,
                phone,
                password: await hashPWD({ plaintext: motDePasse }),
                isvalidated: 1,
                uuid: crypto.randomUUID(),
            }, { transaction: t });
            await Hasroles.create({ TblEcomUserId: user.id, TblEcomRoleId: 1 }, { transaction: t });
            await Extras.findOrCreate({
                where: { id_user: user.id },
                defaults: { id_user: user.id, verification: String(crypto.randomInt(100000, 1000000)) },
                transaction: t,
            });
            fs.writeFileSync(SUPERADMIN_FICHIER,
                `Super-admin Kivugreen\ntéléphone : ${phone}\ne-mail : ${SUPERADMIN_EMAIL}\nmot de passe : ${motDePasse}\n` +
                `À changer à la première connexion, puis supprimer ce fichier.\n`, { mode: 0o600, flag: 'wx' });
            await t.commit();
            console.log(`Super-admin créé (id ${user.id}, téléphone ${phone}). Mot de passe dans ${SUPERADMIN_FICHIER}.`);
        } catch (e) {
            await t.rollback();
            throw e;
        }
    }

    await connect.close();
}

main().then(() => process.exit(0)).catch((e) => {
    console.error(`ÉCHEC : ${e && e.message ? e.message : e}`);
    process.exit(1);
});
