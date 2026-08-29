// backend/database/seed.js
// Script to insert 4 sample customers and 1 admin account for testing.
// Run with: node database/seed.js (from the backend/ folder)

const bcrypt = require('bcrypt');
const pool = require('../config/db');
require('dotenv').config();

const sampleUsers = [
  { customerNumber: 'CUST1001', registeredMobile: '9999999999' },
  { customerNumber: 'CUST1002', registeredMobile: '8888888888' },
  { customerNumber: 'CUST1003', registeredMobile: '7777777777' },
  { customerNumber: 'CUST1004', registeredMobile: '6666666666' }
];

const adminUser = {
  username: 'admin',
  password: 'adminpassword',
  mobileNumber: '9876543210'
};

async function seed() {
  try {
    // Ensure admins table exists and has mobile_number column
    await pool.query(`
      CREATE TABLE IF NOT EXISTS admins (
        id INT AUTO_INCREMENT PRIMARY KEY,
        username VARCHAR(50) NOT NULL UNIQUE,
        password_hash VARCHAR(255) NOT NULL,
        mobile_number VARCHAR(20) NOT NULL,
        is_active BOOLEAN DEFAULT TRUE,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
      )
    `);

    try {
      await pool.query(`ALTER TABLE admins ADD COLUMN mobile_number VARCHAR(20) NOT NULL DEFAULT ''`);
    } catch (e) {}
    try {
      await pool.query(`ALTER TABLE admins MODIFY COLUMN full_name VARCHAR(100) NULL`);
    } catch (e) {}

    // Ensure users table allows null/empty pan_number_hash
    try {
      await pool.query(`ALTER TABLE users MODIFY COLUMN pan_number_hash VARCHAR(255) NULL`);
    } catch (e) {
      // ignore if already modified
    }

    // Ensure activity_logs has admin_id
    try {
      await pool.query(`ALTER TABLE activity_logs ADD COLUMN admin_id INT NULL`);
    } catch (e) {
      // ignore if column exists
    }

    // Ensure otp has admin_id, nullable user_id, and ADMIN_LOGIN purpose
    try {
      await pool.query(`ALTER TABLE otp MODIFY COLUMN user_id INT NULL`);
    } catch (e) {}
    try {
      await pool.query(`ALTER TABLE otp ADD COLUMN admin_id INT NULL`);
    } catch (e) {}
    try {
      await pool.query(`ALTER TABLE otp MODIFY COLUMN purpose ENUM('LOGIN', 'PAN_VERIFICATION', 'AADHAAR_VERIFICATION', 'ADMIN_LOGIN') NOT NULL`);
    } catch (e) {}

    // Seed Customers
    for (const u of sampleUsers) {
      await pool.query(
        `INSERT INTO users (customer_number, registered_mobile, pan_number_hash)
         VALUES (?, ?, '')
         ON DUPLICATE KEY UPDATE registered_mobile = VALUES(registered_mobile)`,
        [u.customerNumber, u.registeredMobile]
      );
    }

    // Seed Admin
    const adminPasswordHash = await bcrypt.hash(adminUser.password, 10);
    await pool.query(
      `INSERT INTO admins (username, password_hash, mobile_number, full_name)
       VALUES (?, ?, ?, 'System Admin')
       ON DUPLICATE KEY UPDATE password_hash = VALUES(password_hash), mobile_number = VALUES(mobile_number)`,
      [adminUser.username, adminPasswordHash, adminUser.mobileNumber]
    );

    console.log('✅ Seed Complete!');
    console.log('\n--- Test Customers ---');
    sampleUsers.forEach((u) => console.log(`Cust No: ${u.customerNumber} | Mobile: ${u.registeredMobile}`));
    console.log('\n--- Admin Account ---');
    console.log(`Username: ${adminUser.username} | Password: ${adminUser.password} | Mobile: ${adminUser.mobileNumber}\n`);
    process.exit(0);
  } catch (err) {
    console.error('Seed failed:', err);
    process.exit(1);
  }
}

seed();

