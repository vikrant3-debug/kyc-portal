-- ================================================================
-- KAIJS Bank KYC Update Portal - MySQL Schema
-- ================================================================

CREATE DATABASE IF NOT EXISTS kyc_portal
  CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

USE kyc_portal;

-- ----------------------------------------------------------------
-- users : bank customer login credentials
-- ----------------------------------------------------------------
CREATE TABLE IF NOT EXISTS users (
  id                INT AUTO_INCREMENT PRIMARY KEY,
  customer_number   VARCHAR(50)  NOT NULL UNIQUE,
  pan_number_hash   VARCHAR(255) NULL,          -- reserved/optional hash of PAN
  password_hash     VARCHAR(255) NULL,          -- reserved, in case password login is added later
  registered_mobile VARCHAR(20)  NOT NULL,      -- needed to verify mobile and route OTP
  is_active         BOOLEAN      DEFAULT TRUE,
  created_at        TIMESTAMP    DEFAULT CURRENT_TIMESTAMP,
  updated_at        TIMESTAMP    DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
);

-- ----------------------------------------------------------------
-- admins : bank administration users
-- ----------------------------------------------------------------
CREATE TABLE IF NOT EXISTS admins (
  id                INT AUTO_INCREMENT PRIMARY KEY,
  username          VARCHAR(50)  NOT NULL UNIQUE,
  full_name         VARCHAR(100) NULL,
  password_hash     VARCHAR(255) NOT NULL,
  mobile_number     VARCHAR(20)  NOT NULL,
  admin_role        ENUM('SUPER_ADMIN', 'KYC_ADMIN') NOT NULL DEFAULT 'KYC_ADMIN',
  is_active         BOOLEAN      DEFAULT TRUE,
  created_at        TIMESTAMP    DEFAULT CURRENT_TIMESTAMP,
  updated_at        TIMESTAMP    DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
);

-- ----------------------------------------------------------------
-- customer_details : KYC data entered by the customer.
-- Sensitive fields are stored AES-256 encrypted (as "iv:ciphertext" strings)
-- ----------------------------------------------------------------
CREATE TABLE IF NOT EXISTS customer_details (
  id                  INT AUTO_INCREMENT PRIMARY KEY,
  user_id             INT NOT NULL,
  customer_name_enc   TEXT NOT NULL,
  permanent_address_enc TEXT NOT NULL,
  mailing_address_enc TEXT NOT NULL,
  gender              VARCHAR(20) NOT NULL,
  pan_number_enc      TEXT NOT NULL,
  aadhaar_number_enc  TEXT NOT NULL,
  mobile_number_enc   TEXT NOT NULL,
  email_enc           TEXT NOT NULL,
  occupation_enc      TEXT NOT NULL,
  annual_income_enc   TEXT NOT NULL,
  pan_verified        BOOLEAN DEFAULT FALSE,
  aadhaar_verified    BOOLEAN DEFAULT FALSE,
  created_at          TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at          TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  CONSTRAINT fk_customer_details_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);

-- ----------------------------------------------------------------
-- documents : uploaded KYC documents
-- ----------------------------------------------------------------
CREATE TABLE IF NOT EXISTS documents (
  id            INT AUTO_INCREMENT PRIMARY KEY,
  user_id       INT NOT NULL,
  document_type ENUM('PAN_CARD', 'AADHAAR_FRONT', 'AADHAAR_BACK', 'CUSTOMER_PHOTO') NOT NULL,
  file_path     VARCHAR(500) NOT NULL,
  file_size     INT NOT NULL,
  mime_type     VARCHAR(50) NOT NULL,
  uploaded_at   TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_documents_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);

-- ----------------------------------------------------------------
-- otp : one-time passwords for login and PAN/Aadhaar verification
-- ----------------------------------------------------------------
CREATE TABLE IF NOT EXISTS otp (
  id           INT AUTO_INCREMENT PRIMARY KEY,
  user_id      INT NULL,
  admin_id     INT NULL,
  purpose      ENUM('LOGIN', 'PAN_VERIFICATION', 'AADHAAR_VERIFICATION', 'ADMIN_LOGIN') NOT NULL,
  otp_code     VARCHAR(10) NOT NULL,
  is_used      BOOLEAN DEFAULT FALSE,
  expires_at   DATETIME NOT NULL,
  created_at   TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_otp_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
  CONSTRAINT fk_otp_admin FOREIGN KEY (admin_id) REFERENCES admins(id) ON DELETE CASCADE
);

-- ----------------------------------------------------------------
-- aadhaar_verifications : provider OTP requests and verified profile data.
-- The Aadhaar number and provider response are encrypted at rest.
-- ----------------------------------------------------------------
CREATE TABLE IF NOT EXISTS aadhaar_verifications (
  id                INT AUTO_INCREMENT PRIMARY KEY,
  user_id           INT NOT NULL UNIQUE,
  aadhaar_hash      CHAR(64) NOT NULL,
  request_id        VARCHAR(255) NOT NULL,
  profile_data_enc  LONGTEXT NULL,
  status            ENUM('OTP_SENT', 'VERIFIED') NOT NULL DEFAULT 'OTP_SENT',
  expires_at        DATETIME NOT NULL,
  verified_at       DATETIME NULL,
  created_at        TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at        TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  CONSTRAINT fk_aadhaar_verifications_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);

-- PAN verification is kept separately so submission can prove that the
-- verified PAN is the same PAN supplied at final submission.
CREATE TABLE IF NOT EXISTS pan_verifications (
  id                INT AUTO_INCREMENT PRIMARY KEY,
  user_id           INT NOT NULL UNIQUE,
  pan_hash          CHAR(64) NOT NULL,
  pan_status        VARCHAR(20) NOT NULL,
  aadhaar_seeding_status VARCHAR(20) NOT NULL,
  provider_data_enc LONGTEXT NULL,
  verified_at       DATETIME NOT NULL,
  CONSTRAINT fk_pan_verifications_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);

-- Customer declaration is persisted server-side; the browser cannot grant
-- itself permission to skip this KYC gate.
CREATE TABLE IF NOT EXISTS aadhaar_pan_linkage (
  id                INT AUTO_INCREMENT PRIMARY KEY,
  user_id           INT NOT NULL UNIQUE,
  is_linked         BOOLEAN NOT NULL DEFAULT FALSE,
  confirmed_at      DATETIME NULL,
  CONSTRAINT fk_aadhaar_pan_linkage_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);

-- ----------------------------------------------------------------
-- activity_logs : audit trail for security compliance
-- ----------------------------------------------------------------
CREATE TABLE IF NOT EXISTS activity_logs (
  id           INT AUTO_INCREMENT PRIMARY KEY,
  customer_id  INT NULL,
  admin_id     INT NULL,
  actor_type   ENUM('CUSTOMER', 'ADMIN') NOT NULL DEFAULT 'CUSTOMER',
  action       VARCHAR(100) NOT NULL,
  description  VARCHAR(255) NULL,
  ip_address   VARCHAR(50) NULL,
  created_at   TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_activity_logs_user FOREIGN KEY (customer_id) REFERENCES users(id) ON DELETE SET NULL,
  CONSTRAINT fk_activity_logs_admin FOREIGN KEY (admin_id) REFERENCES admins(id) ON DELETE SET NULL
);

-- ----------------------------------------------------------------
-- kyc_requests : final submitted KYC request record
-- ----------------------------------------------------------------
CREATE TABLE IF NOT EXISTS kyc_requests (
  id            INT AUTO_INCREMENT PRIMARY KEY,
  user_id       INT NOT NULL,
  request_id    VARCHAR(50) NOT NULL UNIQUE,   -- e.g. KYC-2026-000123
  status        ENUM('SUBMITTED', 'IN_REVIEW', 'APPROVED', 'REJECTED') DEFAULT 'SUBMITTED',
  rejection_reason VARCHAR(100) NULL,
  declaration_accepted BOOLEAN DEFAULT FALSE,
  submitted_at  TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_kyc_requests_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);
