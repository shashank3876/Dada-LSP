# ADR / Architecture: In-House KYC, Onboarding, BRE & Infrastructure (Eliminating FinBox)

## Context
To remove external middleware lock-in and per-loan platform fees from FinBox (KYC SDK, BankConnect, DeviceConnect, and BRE), Dada Advisory owns the onboarding orchestration, identity verification, cashflow analysis, and Business Rules Engine (BRE) directly while strictly adhering to **RBI Digital Lending Guidelines (LSP statutory boundaries)** and **UIDAI / DPDP Act** regulations.

---

## 1. Capability Replacement Matrix

| Eliminated FinBox Component | In-House Dada Replacement | Direct India Rails / TSPs |
| :--- | :--- | :--- |
| **KYC Journey SDK** | Next.js resumable stepper (`/employee/kyc`) + `OnboardingSession` state machine | In-house (`apps/web` + `apps/api`) |
| **PAN Verification** | Direct NSDL / Protean PAN API + Aadhaar seeding check + HRMS fuzzy name match | Setu / Karza / Signzy / Cashfree |
| **Aadhaar Verification** | **MeitY DigiLocker OAuth 2.0** (`EAadhaar` UIDAI-signed XML) — zero raw Aadhaar input/storage | API Setu / Setu / Digio / Karza |
| **Liveness & Face Match** | Browser WebRTC live capture + passive liveness + face match vs. DigiLocker Aadhaar photo | HyperVerge / AWS Rekognition (`ap-south-1`) |
| **Bank Verification** | UPI Reverse Penny Drop (₹1 intent) or IMPS Penny Drop locked to corporate salary account | Setu / Cashfree / RazorpayX |
| **BankConnect (Statements)** | **EWA:** First-party HRMS Salary + Attendance ledger; **Payroll Loan:** Direct **RBI Account Aggregator (AA)** | Setu AA / Finvu / OneMoney |
| **BRE (Credit Engine)** | Deterministic 4-stage `BreEngineModule` (`packages/contracts` + `apps/api`) + NBFC Bureau soft pull | In-house BRE + CIBIL/Experian (via NBFC) |
| **KFS, e-Sign & Mandate** | RBI KFS generator + Aadhaar e-Sign + UPI Autopay / NPCI e-NACH in favor of Partner NBFC | Digio / Leegality |

---

## 2. Statutory Compliance Guardrails
1. **Zero Raw Aadhaar Storage:** Dada never collects or stores plaintext 12-digit Aadhaar numbers or UIDAI OTPs. Users authenticate directly on `digilocker.gov.in` via OAuth 2.0 PKCE; Dada verifies the UIDAI XML signature, stores the encrypted signed XML in an isolated KMS-encrypted S3 Vault for Partner NBFC transmission, and stores only `XXXX-XXXX-9012` in PostgreSQL.
2. **PAN Blind Indexing:** Plaintext PAN is never stored in PostgreSQL. Only `ABXXXXX4F` (`panNumberMasked`) and a salted `HMAC-SHA256` blind index (`panBlindIndex`) are persisted in RDS for deduplication.
3. **Purpose-Bound Consent:** Every onboarding session starts with an immutable `ConsentRecord` capturing consent version, IP address, user agent, and timestamp before calling any TSP, AA, or Bureau API.
4. **India Data Localization:** All compute, databases, queues, logs, face-match inference, and backups run exclusively in `ap-south-1` (AWS Mumbai).

---

## 3. Onboarding State Machine
`CONSENT_PENDING` → `PAN_PENDING` → `PAN_VERIFIED` → `AADHAAR_DIGILOCKER_PENDING` → `AADHAAR_VERIFIED` → `LIVENESS_PENDING` → `LIVENESS_VERIFIED` → `BANK_VERIFICATION_PENDING` → `KYC_VERIFIED` *(with `MANUAL_REVIEW` and `KYC_REJECTED` branches)*.

---

## 4. Core Monorepo Modules to Implement
- `apps/api/src/modules/kyc/ports/` & `providers/`: Vendor-agnostic `KycProviderPort` with primary TSP adapter, automatic circuit-breaker fallback TSP adapter, and `MockSandboxKycAdapter` for local development.
- `apps/api/src/modules/bre/`: 4-stage deterministic BRE (`Knockouts` → `Identity & Fraud Cross-Match` → `FOIR / Earned Wage Math` → `Pricing & Multi-NBFC Router`) persisting immutable `BreDecisionLog` traces.
- `apps/api/src/modules/aa/`: RBI Account Aggregator consent & FIP statement analyzer (for multi-month Corporate Payroll Loans).
- `apps/worker/`: BullMQ processors for AA statement parsing, NBFC encrypted KYC dossier transmission, and CKYC/e-Sign webhook reconciliation.
