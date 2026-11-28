const connect = require('./dist/__databases/connecte').connect;
const { Users } = require('./dist/__models/model.users');
const { Roles } = require('./dist/__models/model.roles');
const { Hasroles } = require('./dist/__models/model.hasroles');
const { Cooperatives } = require('./dist/__models/model.cooperatives');
const { Hasmembers } = require('./dist/__models/model.hasmembers');
const { Extras } = require('./dist/__models/model.extras');
const { initAssociations } = require('./dist/__models/associations');
const { hashPWD } = require('./dist/__helpers/helper.passwords');
const { fillphone } = require('./dist/__helpers/helper.fillphone');

async function addCoopAdmins() {
  await connect.authenticate();
  initAssociations();

  const password = 'CoopAdmin2024!';
  const hashedPassword = await hashPWD({ plaintext: password });

  // Get all cooperatives
  const cooperatives = await Cooperatives.findAll({
    attributes: ['id', 'sigle', 'cooperative', 'phone', 'email'],
    order: [['id', 'ASC']]
  });

  console.log(`Found ${cooperatives.length} cooperatives`);

  for (const coop of cooperatives) {
    const coopId = coop.id;
    const sigle = coop.sigle;
    const phone = coop.phone || `+243810000${200 + coopId}`;
    const email = coop.email || `admin.${sigle.toLowerCase()}@kivugreen.cd`;

    // Check if admin already exists
    let user = await Users.findOne({ where: { email } });
    if (!user) {
      user = await Users.findOne({ where: { phone: fillphone({ phone }) } });
    }

    if (!user) {
      user = await Users.create({
        nom: 'Admin',
        postnom: sigle,
        prenom: 'Coop',
        email,
        phone: fillphone({ phone }),
        password: hashedPassword,
        isvalidated: 1,
        uuid: `seed-coop-admin-${coopId}-${Date.now()}`,
        sexe: 'M',
      });
      console.log(`Created admin for ${sigle}: ${email} / ${phone}`);
    } else {
      console.log(`Admin already exists for ${sigle}: ${email}`);
    }

    // Assign admin role (role 2)
    await Hasroles.findOrCreate({
      where: { TblEcomUserId: user.id, TblEcomRoleId: 2 },
      defaults: { TblEcomUserId: user.id, TblEcomRoleId: 2 },
    });

    // Create Hasmember link
    await Hasmembers.findOrCreate({
      where: { TblEcomUserId: user.id, TblEcomCooperativeId: coopId },
      defaults: {
        TblEcomUserId: user.id,
        TblEcomCooperativeId: coopId,
        is_payed: 1,
        carte: `ADMIN${coopId}${Date.now()}`,
        date_expiration: new Date(Date.now() + 365 * 24 * 60 * 60 * 1000).toISOString(),
        date_expiration_unix: String(Math.floor(Date.now() / 1000) + 365 * 24 * 60 * 60),
      },
    });

    // Create Extras record
    await Extras.findOrCreate({
      where: { id_user: user.id },
      defaults: { id_user: user.id, verification: '123456', lastlogin: undefined },
    });
  }

  console.log('\n✅ Done! Test credentials:');
  for (const coop of cooperatives) {
    const sigle = coop.sigle;
    const phone = coop.phone || `+243810000${200 + coop.id}`;
    console.log(`  ${sigle}: phone=${phone} password=${password}`);
  }

  await connect.close();
  process.exit(0);
}

addCoopAdmins().catch(e => { console.error(e); process.exit(1); });
