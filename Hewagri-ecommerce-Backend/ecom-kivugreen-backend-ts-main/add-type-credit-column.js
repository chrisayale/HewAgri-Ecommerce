const { Sequelize } = require('sequelize');
require('dotenv').config();

const database = {
  dbName: 'kivugreen_dev',
  username: 'kgreen_dev_user',
  password: '[.UR7o]wgx)7/5[c',
  host: 'localhost',
  port: 3306,
  dialect: 'mysql',
  logging: false,
  timezone: '+02:00'
};

const sequelize = new Sequelize(
  database.dbName,
  database.username,
  database.password, {
  port: database.port,
  host: database.host,
  dialect: database.dialect,
  logging: console.log,
  timezone: '+02:00',
}
);

async function addTypeCreditColumn() {
  try {
    await sequelize.authenticate();
    console.log('✅ Connected to database');

    // Check if column exists
    const [results] = await sequelize.query("SHOW COLUMNS FROM __tbl_ecom_credits LIKE 'type_credit'");

    if (results.length === 0) {
      console.log('Adding type_credit column...');
      await sequelize.query("ALTER TABLE __tbl_ecom_credits ADD COLUMN type_credit ENUM('cooperative', 'member') NOT NULL DEFAULT 'member' AFTER id_user");
      console.log('✅ type_credit column added successfully');
    } else {
      console.log('✅ type_credit column already exists');
    }

    // Verify
    const [columns] = await sequelize.query("DESCRIBE __tbl_ecom_credits");
    console.log('\nCurrent table structure:');
    console.table(columns);

  } catch (error) {
    console.error('❌ Error:', error.message);
  } finally {
    await sequelize.close();
  }
}

addTypeCreditColumn();