# KAIJS Bank - KYC Update Portal & Admin Audit System

A full-stack KYC (Know Your Customer) update portal and Admin Management Audit system.
React (Vite) frontend + Node.js/Express backend + MySQL database, with JWT auth, AES-256 encryption of sensitive customer data, Multer document uploads, Admin OTP authentication, document image viewer, and strict client IP security audit logging.

## Folder Structure

```
kyc-portal/
├── backend/
│   ├── config/            # MySQL connection pool
│   ├── controllers/       # Business logic (auth, customer, document, kyc, admin)
│   ├── middleware/        # JWT auth guard, Admin guard, Multer upload config
│   ├── routes/            # Express route definitions (auth, customer, docs, kyc, admin)
│   ├── utils/             # AES-256 encryption, OTP generator, IP activity logger
│   ├── database/          # schema.sql + seed.js
│   ├── uploads/           # uploaded KYC document images land here
│   ├── .env.example
│   ├── package.json
│   └── server.js
├── frontend/
│   ├── src/
│   │   ├── pages/         # Customer pages (Login, OTP, CustomerInfo, ChangeDetails, Upload, FinalSubmit, Success) + Admin pages (AdminLogin, AdminDashboard)
│   │   ├── components/    # Navbar, Stepper, OtpModal, Captcha
│   │   ├── services/      # api.js (Axios wrapper with JWT interceptor)
│   │   ├── css/theme.css  # KAIJS Bank mobile-first design system
│   │   ├── App.jsx
│   │   └── main.jsx
│   ├── index.html
│   ├── package.json
│   └── vite.config.js
└── README.md
```

## Customer Application Flow

1. **Customer Login** - Enter Customer Number + Registered Mobile Number + T&C Consent Checkbox + Server Captcha.
2. **OTP Verification** - 6-digit OTP sent to registered mobile, expires in 2 minutes.
3. **Customer Information Entry** - Customer enters personal & contact details, then verifies PAN & Aadhaar via OTP (each locks with a green "✓ Verified" badge after verification).
4. **Review / Change Details** - Review all entered details. Non-sensitive fields remain editable; PAN & Aadhaar remain locked.
5. **Upload Documents** - Upload PAN card image, Aadhaar front image, and Aadhaar back image (JPG/PNG, max 5MB) with instant live preview.
6. **Final Submission** - Confirm declaration checkbox -> Generate unique Request ID (e.g. `KYC-2026-XXXXXX`).

## Admin Portal & Security Compliance

1. **Admin Authentication** - Access `/admin/login`. Sign in using Admin Username + Password, then verify 6-digit OTP sent to the admin's mobile number.
2. **KYC Application Management** - Access `/admin/dashboard` to view all customer submissions, filter by status (`SUBMITTED`, `IN_REVIEW`, `APPROVED`, `REJECTED`), and review decrypted profile data.
3. **Document Image Viewer** - Admin can view rendered PAN Card, Aadhaar Front, and Aadhaar Back document images directly on the portal with full-screen zoom preview.
4. **Security IP Audit Logging** - Every single admin action (viewing customer details, opening/downloading document images, logging in, updating status) automatically captures the client's exact IP address (`req.ip`) in `activity_logs`. The Admin Security Audit Log tab prominently displays the actor, action, description, timestamp, and IP address to ensure access compliance.

---

## How to Test

### 1. Database Setup & Seeding

Import schema (optional, seed script auto-creates missing tables):

```bash
mysql -u root -p < backend/database/schema.sql
```

Run the multi-user seed script:

```bash
cd backend
npm install
node database/seed.js
```

This creates **4 Test Customers** and **1 Admin Account**:

| Role | Identifier / Username | Registered Mobile / Password |
| :--- | :--- | :--- |
| **Customer 1** | `CUST1001` | Mobile: `9999999999` |
| **Customer 2** | `CUST1002` | Mobile: `8888888888` |
| **Customer 3** | `CUST1003` | Mobile: `7777777777` |
| **Customer 4** | `CUST1004` | Mobile: `6666666666` |
| **Admin** | Username: `admin` | Password: `adminpassword` \| Mobile: `9876543210` |

### 2. Start Backend

```bash
cd backend
npm run dev
```

Backend runs on `http://localhost:5000`.

### 3. Start Frontend

```bash
cd frontend
npm run dev
```

Frontend runs on `http://localhost:5173`.

- **Customer Flow**: Open `http://localhost:5173/login`
- **Admin Portal**: Open `http://localhost:5173/admin/login`

---

## Note on OTP Delivery in Development

OTPs are generated and stored in the MySQL `otp` table with a 2-minute expiry. `sendOtp()` logs OTPs to the backend terminal console. When `OTP_DEBUG_MODE=true` in `backend/.env`, OTPs are also printed in the browser developer console (`F12`) for convenience.

---

## API Endpoints Overview

### Customer APIs
| Method | Endpoint | Purpose |
| :--- | :--- | :--- |
| GET | `/api/captcha` | Fetch captcha image challenge |
| POST | `/api/login` | Step 1 login (Cust No + Mobile + T&C) |
| POST | `/api/verify-login-otp` | Step 2 OTP verification |
| POST | `/api/resend-login-otp` | Resend login OTP |
| POST | `/api/verify-pan` | Send PAN verification OTP |
| POST | `/api/verify-pan/confirm` | Confirm PAN OTP & lock field |
| POST | `/api/verify-aadhaar` | Send Aadhaar verification OTP |
| POST | `/api/verify-aadhaar/confirm` | Confirm Aadhaar OTP & lock field |
| POST | `/api/customer-details` | Save Step 3 details |
| PUT | `/api/customer-details` | Update Step 4 details |
| GET | `/api/customer-details` | Fetch decrypted customer details |
| POST | `/api/upload-documents` | Step 5 upload PAN, Aadhaar front & back |
| POST | `/api/submit-kyc` | Step 6 submit KYC request |
| GET | `/api/activity-logs` | Fetch customer's own activity log |

### Admin APIs
| Method | Endpoint | Purpose |
| :--- | :--- | :--- |
| POST | `/api/admin/login` | Admin login (Username + Password) |
| POST | `/api/admin/verify-otp` | Admin OTP verification |
| POST | `/api/admin/resend-otp` | Resend admin OTP |
| GET | `/api/admin/kyc-requests` | List all customer KYC applications (Logs IP) |
| GET | `/api/admin/documents/:filename` | View document image file (Logs IP) |
| PUT | `/api/admin/kyc-requests/:id/status` | Update KYC request status (Logs IP) |
| GET | `/api/admin/activity-logs` | Fetch security audit trail with IP addresses |
