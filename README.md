# RxGuard — Intelligent Prescription Safety & Medicine Verification Platform

RxGuard is an end-to-end healthcare safety prototype uniting **P13 (Prescription Safety & Error-Free Digital Prescriptions)**, **P5 (Smart Pharmacy Inventory & Distribution)**, and **P15 (Medicine Authenticity & Expiry Verification)** into a single connected workflow from prescription creation to verified dispensing.

> **Medical Safety Disclaimer:** This prototype is for demonstration purposes and does not replace professional medical advice.

---

## Core Feature Priority

- **P13 — Prescription Safety & Digital Prescriptions (~70%)**: Manual entry, prescription image/PDF upload with browser OCR & manual correction, medicine name normalization, drug-drug interaction detection, duplicate active ingredient detection, patient allergy conflict checking, dosage/frequency/duration/missing-detail validation, Red/Amber/Green risk summary, explicit doctor review & approval, **HMAC-SHA256 signed QR digital prescriptions**, PDF download, and full audit timeline.
- **P5 — Pharmacy Inventory & Distribution (~15%)**: Real-time pharmacy & medicine stock search across multiple locations, `Available` / `Low stock` / `Out of stock` / `Reserved` / `Expired` / `Verification required` status tracking, stock reservation linked to approved prescriptions, and **Smart Nearest-Pharmacy Routing & 1-click Stock Transfer** when a local pharmacy is out of stock.
- **P15 — Medicine Authenticity & Expiry Verification (~15%)**: QR/camera/image scan + manual batch number fallback, **HMAC-SHA256 signed batch QR verification**, **Serialized Unit Duplicate-Scan Counterfeit Detection** across pharmacy locations, medicine & manufacturer matching, expiry enforcement, verification logs, and hard dispensing blocks for expired, mismatched, tampered, duplicated, unknown, or unapproved prescriptions.

---

## Technology Stack

- **Framework:** Next.js (App Router, JavaScript)
- **Styling & Icons:** Tailwind CSS v4, Lucide React
- **API & Persistence:** Next.js Route Handlers + Prisma Schema (`prisma/schema.prisma`) & seed script (`prisma/seed.js`) for PostgreSQL provisioning, paired with a unified local JSON/in-memory demonstration repository (`src/lib/store.js`) so the full application works immediately with zero database configuration
- **QR & OCR:** `qrcode`, `jsqr`, `tesseract.js`, and lightweight PDF/text extraction
- **Testing:** Node.js built-in test runner (`node --test`)

---

## Setup Instructions

1. **Install dependencies**
   ```bash
   npm install
   ```

2. **Optional PostgreSQL + Prisma setup**
   By default, RxGuard runs immediately out of the box with zero database configuration using the built-in demonstration dataset. If you want to connect PostgreSQL:
   ```bash
   cp .env.example .env
   # Set DATABASE_URL in .env
   npx prisma db push
   npm run prisma:seed
   ```

3. **Run the development server**
   ```bash
   npm run dev
   ```
   Open [http://localhost:3000](http://localhost:3000).

4. **Run automated tests, lint, and production build**
   ```bash
   npm test
   npm run lint
   npm run build
   ```

---

## Demo Credentials

All demonstration accounts share password **`RxDemo123!`** (and 1-click role switching is also available in the top bar and `/login`):

| Role | Name | Email | Password |
| :--- | :--- | :--- | :--- |
| **Doctor** | Dr. Aarav Mehta | `doctor@rxguard.demo` | `RxDemo123!` |
| **Patient** | Rohan Verma | `patient@rxguard.demo` | `RxDemo123!` |
| **Pharmacy** | Priya Nair | `pharmacy@rxguard.demo` | `RxDemo123!` |
| **Admin** | Dr. Kavita Rao | `admin@rxguard.demo` | `RxDemo123!` |

---

## Main Demo Workflow (17-Step Walkthrough)

1. Open `/login` and enter as **Doctor** (`Dr. Aarav Mehta`).
2. On `/doctor`, inspect **Rohan Verma** (`Penicillin` allergy, Atrial Fibrillation) and click **Demo Case** (or **Create Rx**).
3. On `/prescriptions/new`, load **"Demo Scenario: Polypharmacy Interaction + Duplicate Ingredient"** (or download & upload the Sample Rx PNG for OCR extraction).
4. Review the normalized medicines (`Coumadin → Warfarin`, `Brufen → Ibuprofen`, `Dolo 650 → Paracetamol`, `Combiflam → Ibuprofen + Paracetamol`, `Pantocid → Pantoprazole`) and click **Run Clinical Safety Analysis**.
5. On `/prescriptions/[id]/analysis`, observe the **Red High-Risk Drug-Drug Interaction** (`Warfarin + Ibuprofen`) and **Duplicate Active Ingredient** (`Paracetamol` and `Ibuprofen`).
6. Edit prescription items (e.g., remove `Brufen` and `Combiflam`, or acknowledge alerts with a clinical note) and re-run safety validation.
7. Click **Approve Safety-Validated Prescription & Generate QR**.
8. Inspect the QR digital prescription at `/prescriptions/[id]/digital`.
9. Switch role to **Pharmacy** (`/pharmacy`) and select the newly approved prescription (logs `Viewed by pharmacy`).
10. Check real-time stock: see **MedCare Central** has `Warfarin` (`WAR-2026-881`) and `Paracetamol` (`PCM-2026-410`) available, `Pantoprazole` (`PAN-2026-205`) low stock, and `Ibuprofen` out of stock at MedCare (available at Apollo Wellness Hub).
11. Reserve medicines against the approved prescription ID (`RX-2026-...`).
12. Open **Verify Batch** (`/pharmacy/verify`).
13. Enter/click expired batch **`WAR-2024-102`** → system displays **Expired** and **blocks dispensing**.
14. Enter/click valid batch **`WAR-2026-881`** (and `PCM-2026-410` / `PAN-2026-205`) → **Verified**.
15. Proceed to **Dispensing Confirmation** (`/pharmacy/dispense`), confirm, and mark as **Dispensed**.
16. Inspect the complete 6-stage lifecycle (`Created → Analysed → Reviewed → Approved → Viewed by pharmacy → Dispensed`) on `/prescriptions/[id]` or `/admin/audit`.

---

## Medical Safety Rules & Known Prototype Limitations

- **Demonstration Clinical Rules Only:** Drug-drug interaction rules, formulary ceilings, and batch ledgers are synthetic demonstration records with explicit `sourceNote` labels. They are not exhaustive clinical references.
- **Human-in-the-Loop Requirement:** RxGuard never autonomously prescribes or substitutes medications; every prescription requires explicit doctor approval and pharmacist verification prior to dispensing.
- **OCR & PDF Extraction:** Client-side image OCR uses `tesseract.js` (requires network fetch of English traineddata on first use unless cached; offline environments fall back gracefully to editable manual entry). PDF text extraction parses standard text-layer PDFs directly; scanned image-only PDFs require manual verification or image upload.
- **Local Repository Runtime:** While `prisma/schema.prisma` and `prisma/seed.js` define and seed the PostgreSQL schema, runtime API reads/writes operate through the unified local demonstration repository (`src/lib/store.js`, persisted to `.data/rxguard-state.json`) so the entire prototype runs reliably without external DB dependencies. Use the **Reset** button in the header to restore the clean seeded demo state anytime.
