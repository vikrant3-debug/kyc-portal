// backend/database/seed.js
// Script to prepare the admin account and database compatibility updates.
// Run with: node database/seed.js (from the backend/ folder)

const bcrypt = require('bcrypt');
const pool = require('../config/db');
require('dotenv').config();

const adminUser = {
  username: 'admin',
  password: 'adminpassword',
  mobileNumber: '9876543210',
  role: 'SUPER_ADMIN'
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
      await pool.query(`ALTER TABLE admins ADD COLUMN full_name VARCHAR(100) NULL`);
    } catch (e) {}
    // Two-tier admin roles: SUPER_ADMIN manages logs + admin users, KYC_ADMIN
    // reviews applications. Existing admins default to KYC_ADMIN.
    try {
      await pool.query(`ALTER TABLE admins ADD COLUMN admin_role ENUM('SUPER_ADMIN', 'KYC_ADMIN') NOT NULL DEFAULT 'KYC_ADMIN'`);
    } catch (e) {}

    // Ensure users table allows null/empty pan_number_hash
    try {
      await pool.query(`ALTER TABLE users MODIFY COLUMN pan_number_hash VARCHAR(255) NULL`);
    } catch (e) {
      // ignore if already modified
    }

    // Allow the latest customer photograph as a stored document type
    try {
      await pool.query(`ALTER TABLE documents MODIFY COLUMN document_type ENUM('PAN_CARD', 'AADHAAR_FRONT', 'AADHAAR_BACK', 'CUSTOMER_PHOTO') NOT NULL`);
    } catch (e) {
      // ignore if already modified
    }

    // Store why a KYC request was rejected by the admin
    try {
      await pool.query(`ALTER TABLE kyc_requests ADD COLUMN rejection_reason VARCHAR(100) NULL`);
    } catch (e) {
      // ignore if column exists
    }

    // Ensure activity_logs has admin_id
    try {
      await pool.query(`ALTER TABLE activity_logs ADD COLUMN admin_id INT NULL`);
    } catch (e) {
      // ignore if column exists
    }
    try {
      await pool.query(`ALTER TABLE activity_logs ADD COLUMN actor_type ENUM('CUSTOMER', 'ADMIN') NOT NULL DEFAULT 'CUSTOMER'`);
    } catch (e) {}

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

    // Stores the provider request ID and its verified profile response separately
    // from local simulated OTP records.
    await pool.query(`
      CREATE TABLE IF NOT EXISTS aadhaar_verifications (
        id INT AUTO_INCREMENT PRIMARY KEY,
        user_id INT NOT NULL UNIQUE,
        aadhaar_hash CHAR(64) NOT NULL,
        request_id VARCHAR(255) NOT NULL,
        profile_data_enc LONGTEXT NULL,
        status ENUM('OTP_SENT', 'VERIFIED') NOT NULL DEFAULT 'OTP_SENT',
        expires_at DATETIME NOT NULL,
        verified_at DATETIME NULL,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
        CONSTRAINT fk_aadhaar_verifications_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
      )
    `);

    await pool.query(`
      CREATE TABLE IF NOT EXISTS pan_verifications (
        id INT AUTO_INCREMENT PRIMARY KEY,
        user_id INT NOT NULL UNIQUE,
        pan_hash CHAR(64) NOT NULL,
        pan_status VARCHAR(20) NOT NULL,
        aadhaar_seeding_status VARCHAR(20) NOT NULL,
        provider_data_enc LONGTEXT NULL,
        verified_at DATETIME NOT NULL,
        CONSTRAINT fk_pan_verifications_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
      )
    `);
    // Existing installs created before PAN-provider support need these columns.
    try { await pool.query(`ALTER TABLE pan_verifications ADD COLUMN pan_status VARCHAR(20) NOT NULL DEFAULT 'VALID'`); } catch (e) {}
    try { await pool.query(`ALTER TABLE pan_verifications ADD COLUMN aadhaar_seeding_status VARCHAR(20) NOT NULL DEFAULT 'UNKNOWN'`); } catch (e) {}
    try { await pool.query(`ALTER TABLE pan_verifications ADD COLUMN provider_data_enc LONGTEXT NULL`); } catch (e) {}
    await pool.query(`
      CREATE TABLE IF NOT EXISTS aadhaar_pan_linkage (
        id INT AUTO_INCREMENT PRIMARY KEY,
        user_id INT NOT NULL UNIQUE,
        is_linked BOOLEAN NOT NULL DEFAULT FALSE,
        confirmed_at DATETIME NULL,
        CONSTRAINT fk_aadhaar_pan_linkage_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
      )
    `);

    // Seed Admin
    const adminPasswordHash = await bcrypt.hash(adminUser.password, 10);
    await pool.query(
      `INSERT INTO admins (username, password_hash, mobile_number, full_name, admin_role)
       VALUES (?, ?, ?, 'System Admin', 'SUPER_ADMIN')
       ON DUPLICATE KEY UPDATE password_hash = VALUES(password_hash), mobile_number = VALUES(mobile_number), admin_role = 'SUPER_ADMIN'`,
      [adminUser.username, adminPasswordHash, adminUser.mobileNumber]
    );

    console.log('✅ Database bootstrap complete.');
    console.log('Customer records are created automatically at login.');
    console.log('\n--- Admin Account ---');
    console.log(`Username: ${adminUser.username} | Password: ${adminUser.password} | Mobile: ${adminUser.mobileNumber}\n`);
    process.exit(0);
  } catch (err) {
    console.error('Seed failed:', err);
    process.exit(1);
  }
}

seed();
