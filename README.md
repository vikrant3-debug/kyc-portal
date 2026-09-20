# KAIJS Bank - KYC Update Portal & Admin Audit System

A full-stack KYC (Know Your Customer) update portal and Admin Management Audit system built for **KAIJS Bank**.

**Tech Stack**: React (Vite) frontend + Node.js/Express backend + MySQL database, JWT authentication, AES-256 encryption for customer PII, Multer document uploads, Admin OTP verification, interactive document zoom viewer, and strict client IP security audit logging.

---

## Complete KYC Workflow (7 Steps)

```
Login & Captcha ➔ Login OTP ➔ [1] Aadhaar Verification ➔ [2] Address Verification ➔ [3] PAN Verification ➔ [4] Aadhaar–PAN Linkage ➔ [5] Upload Documents ➔ [6] Review & Confirm ➔ [7] Final Submit ➔ Success Page
```

### 1. Customer Authentication
- **Step 1: Login** &mdash; Enter Customer Number (`CUST1001`, `CUST1002`, `CUST1003`, `CUST1004`) + 10-digit Registered Mobile Number + Terms & Conditions consent checkbox + dynamic server captcha challenge.
- **Step 2: Login OTP Verification** &mdash; Enter 6-digit OTP sent to the registered mobile number (2-minute countdown timer + resend OTP support).

### 2. KYC Submission Steps
1. **Aadhaar Verification** (`/verify-aadhaar`)
   - Enter 12-digit Aadhaar Card number.
   - Click **Send OTP** and verify the 6-digit Aadhaar authentication OTP in modal.
   - Displays a persistent green `✓ Verified` badge upon successful authentication.
2. **Address Verification** (`/address-verification`)
   - Question: *"Is your current address the same as your Aadhaar address?"*
   - If **Yes**: Saves selection and proceeds directly to PAN verification.
   - If **No**: Dynamically opens current address form with dependent **State ➔ City** dropdowns (**Maharashtra** [32 cities] & **Karnataka** [8 cities]), House/Flat No, Street/Landmark, 6-digit PIN code, and District.
3. **PAN Verification** (`/verify-pan`)
   - Enter 10-character alphanumeric PAN Card number (auto-uppercase).
   - Click **Send OTP** and verify the 6-digit PAN authentication OTP in modal.
   - Displays a persistent green `✓ Verified` badge upon successful verification.
4. **Aadhaar–PAN Linkage Status** (`/aadhaar-pan-link`)
   - Question: *"Is your Aadhaar linked with your PAN?"*
   - If **No**: Progression is strictly blocked, the Continue button is disabled, and an alert is displayed prompting the customer to complete linking.
   - If **Yes**: Enables progression to Document Upload.
5. **Upload Documents** (`/upload-documents`)
   - Mandatory personal fields: **Occupation** and **Annual Income**.
   - Mandatory document uploads (JPG/JPEG/PNG, max 5 MB):
     - PAN Card copy
     - Aadhaar Front copy
     - Aadhaar Back copy
   - Real-time client-side image preview for each uploaded document.
6. **Review & Confirm** (`/review-confirm`)
   - Comprehensive summary displaying all entered information prior to submission:
     - **Address Details**: Shows confirmation of Aadhaar address or full itemized current address.
     - **Personal / KYC Details**: Displays entered Occupation and Annual Income.
     - **Uploaded Documents**: Displays document thumbnails with filename and file size.
   - **Interactive Zoom Viewer**: Tap/click on any document thumbnail to open a full-screen image preview.
7. **Final Submit** (`/final-submit`)
   - Review confirmation declaration checkbox.
   - Click **Submit KYC** &mdash; Automatically upserts profile in MySQL `customer_details` with AES-256 encryption, generates a unique Request ID (e.g. `KYC-2026-XXXXXX`), and logs security activity.
8. **Success Page** (`/success`)
   - Clean, centered banking card displaying success badge and the generated **Request Reference ID**.

---

## Admin Portal & Security IP Audit System

- **Admin Login** (`/admin/login`): Secure sign-in with Admin Username + Password, followed by 6-digit Admin mobile OTP verification.
- **KYC Applications Dashboard** (`/admin/dashboard`):
  - List and search all submitted customer applications.
  - Filter applications by status: `SUBMITTED`, `IN_REVIEW`, `APPROVED`, `REJECTED`.
  - Update application status in real-time.
  - Review decrypted customer profile data.
  - View full document images with built-in modal zoom.
  - Dedicated **Download Document File** feature.
- **Security Audit Logs (IP Tracking)**:
  - Tracks and records actor, action, timestamp, and client IP address for all audit events.
  - **Clean IP Display**: Automatically normalizes loopback addresses (`127.0.0.1 (Localhost / Office LAN)`).
  - **Dedicated Action Badges**:
    - `VIEW DOCUMENT`
    - `DOWNLOAD DOC`
    - `REVIEW APP`
    - `UPDATE STATUS`
    - `ADMIN AUTH`
  - **Filter Action**: Filter audit trail by Views, Downloads, Application Reviews, Status Updates, or Authentication.
  - **Instant Refresh**: Instant logs refresh button without full page reload.

---

## Project Structure

```
kyc-portal/
├── backend/
│   ├── config/            # MySQL connection pool
│   ├── controllers/       # Business logic (auth, customer, document, kyc, admin)
│   ├── middleware/        # JWT auth guard, Admin guard, Multer upload config
│   ├── routes/            # Express route definitions (auth, customer, docs, kyc, admin)
│   ├── utils/             # AES-256 encryption, OTP generator, IP activity logger
│   ├── database/          # schema.sql + seed.js
│   ├── uploads/           # Uploaded KYC document images (gitignored)
│   ├── .env.example       # Example environment configuration
│   ├── package.json
│   └── server.js
├── frontend/
│   ├── src/
│   │   ├── pages/         # Customer pages (Login, OTP, Aadhaar, Address, PAN, Linkage, Upload, Review, FinalSubmit, Success) + Admin pages
│   │   ├── components/    # Navbar, Stepper, OtpModal, Captcha
│   │   ├── services/      # api.js (Axios wrapper with JWT interceptors)
│   │   ├── css/theme.css  # KAIJS Bank design tokens & styling
│   │   ├── App.jsx        # Routing & protected routes
│   │   └── main.jsx
│   ├── index.html
│   ├── package.json
│   └── vite.config.js
└── README.md
```

---

## How to Setup & Run

### 1. Database Setup & Seeding

Ensure MySQL is running on your system, then create and seed the database:

```bash
cd backend
npm install
node database/seed.js
```

This automatically sets up all required tables and seeds **4 Test Customers** and **1 Admin Account**:

| Role | Customer ID / Username | Mobile / Password |
| :--- | :--- | :--- |
| **Customer 1** | `CUST1001` | Mobile: `9999999999` |
| **Customer 2** | `CUST1002` | Mobile: `8888888888` |
| **Customer 3** | `CUST1003` | Mobile: `7777777777` |
| **Customer 4** | `CUST1004` | Mobile: `6666666666` |
| **Admin** | Username: `admin` | Password: `adminpassword` \| Mobile: `9876543210` |

### 2. Start Backend Server

```bash
cd backend
npm run dev
```
> Backend runs at: `http://localhost:5000`

### 3. Start Frontend App

```bash
cd frontend
npm run dev
```
> Frontend runs at: `http://localhost:5173`

- **Customer KYC Portal**: `http://localhost:5173/login`
- **Admin Auditor Portal**: `http://localhost:5173/admin/login`

---

## Testing & Development Notes

- **OTP in Development**: OTP codes are printed directly in the backend console terminal (and in the browser developer console `F12` when `OTP_DEBUG_MODE=true` in `backend/.env`).
- **Data Privacy & Security**: All personal data (Aadhaar, PAN, Address, Contact Info, Income) is encrypted using AES-256 before storage in MySQL.
- **Git Protection**: `.env` and all files inside `backend/uploads/` are strictly ignored by `.gitignore` to prevent any personal documents or credentials from being committed.

