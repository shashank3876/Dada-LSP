# MintBridge — Monthly Platform Costing & Operating Model (v2.0)

**Product:** MintBridge (A product of Dada Advisory Services LLP)  
**Scope:** 100 and 1,000 Monthly Active Employees (MAU) | EWA + Corporate Payroll Loans  
**Version:** 2.0 (Lean Production Edition — reconciled against live repository & `ap-south-1` compliance)  
**Date:** 05 December 2026 | **Currency:** INR (₹), excluding 18% GST unless noted  
**Excluded:** FinBox (replaced by in-house KYC orchestration, direct TSPs, direct RBI AA, and in-house BRE)

---

## 1. Executive Cost Summary (Lean Production vs. Enterprise Ceiling)

This model optimizes for the **lowest sustainable monthly operating cost** while **preserving enterprise engineering quality, automated CI/CD, 99.9% uptime, encryption at rest, and RBI India data localization (`ap-south-1` Mumbai)**.

| Active Employees (MAU) | Lean Monthly Min | **Lean Monthly Expected (Recommended)** | Lean Monthly Max | Lean Expected Annual | Cost / Active Employee (Expected) |
| :--- | :---: | :---: | :---: | :---: | :---: |
| **100 MAU** | ₹2,720 | **₹3,858** | ₹6,622 | ₹46,296 | **₹39 / employee** |
| **1,000 MAU** | ₹8,778 | **₹12,729** | ₹21,872 | ₹1,52,748 | **₹13 / employee** |

> **Comparison vs. v1.0 (Full Multi-Tier AWS + 30% Loan Uptake + LSP-Paid Bureau):**  
> v1.0 projected **₹15,996/mo** (100 MAU) and **₹49,808/mo** (1,000 MAU). By right-sizing infrastructure for actual transaction volume (~3–30 txns/day), using AWS Rekognition (`ap-south-1`) for liveness, defaulting to UPI Reverse Penny Drop, routing bureau pulls through the Partner NBFC, and switching email at scale to AWS SES (`ap-south-1`), **monthly burn drops by ~74% without sacrificing reliability or compliance**.

---

## 2. Model Assumptions (Reconciled with Live Stack)

- **User definition:** Monthly Active Employees (MAU), not cumulative registered accounts.
- **Products covered:** Earned Wage Access (EWA) and multi-month Corporate Payroll Loans.
- **New employee onboarding:** 10% of MAU/month (10 new users at 100 MAU; 100 at 1,000 MAU). Full KYC runs once per employee unless re-verification is triggered.
- **Payroll Loan applications (realistic rate):** **10% of MAU/month** (10 applications at 100 MAU; 100 at 1,000 MAU). *Note: v1.0 assumed 30%/month, which overstates multi-month loan frequency.*
- **Approval / execution conversion:** 70% of loan applicants proceed to Aadhaar eSign and e-NACH/UPI Autopay mandate registration (7 signed loans at 100 MAU; 70 at 1,000 MAU).
- **Account Aggregator (AA) usage:** 70% of Payroll Loan applicants require an AA statement fetch (7 at 100 MAU; 70 at 1,000 MAU). EWA uses first-party HRMS salary/attendance data (₹0 AA cost).
- **Credit Bureau soft pull:** Absorbed / supplied by the **Partner NBFC** under RBI Digital Lending Guidelines (LSP does not pay a duplicate bureau fee). *If Dada must pay pass-through bureau fees (₹20–₹30/app), add ₹200–₹300/mo at 100 MAU or ₹2,000–₹3,000/mo at 1,000 MAU.*
- **EWA activity:** 40% of active employees take 1.5 withdrawals/month on average (60 withdrawals at 100 MAU; 600 at 1,000 MAU).
- **SMS OTP & Alerts:** 2 OTPs/MAU + 2 SMS per EWA withdrawal = **320 SMS** (100 MAU) and **3,200 SMS** (1,000 MAU) at **₹0.18 (Min) / ₹0.22 (Expected) / ₹0.25 (Max)** per SMS. *(Fixes inverted Min/Max ordering in v1.0.)*
- **Transactional Email:** 4 emails/MAU/month (**400/mo** at 100 MAU → Resend Free ₹0; **4,000/mo** at 1,000 MAU → AWS SES `ap-south-1` at ~₹50/mo, with Resend Pro ₹1,750/mo budgeted only in Max).

---

## 3. Monthly Cost Breakdown — 100 Active Employees (Lean Production)

*Modelled activity: 10 new onboardings, 10 loan applications, 7 AA fetches, 7 signed loans, 60 EWA withdrawals, 320 SMS, 400 emails.*

| Cost Category | Minimum | Expected | Maximum | Engineering & Quality Notes |
| :--- | :---: | :---: | :---: | :--- |
| **App Hosting & Compute** *(Vercel + Railway / AWS EC2 `t4g.small` Mumbai)* | ₹1,000 | ₹1,500 | ₹2,500 | Global CDN for Next.js + containerized NestJS API, Worker & Redis; zero NAT/ALB waste. |
| **Managed PostgreSQL (`ap-south-1` Mumbai)** | ₹1,200 | ₹1,500 | ₹2,500 | AWS RDS `db.t4g.micro` (20 GB gp3, automated daily backups) for strict India data localization. |
| **Encrypted KYC Vault (AWS S3 + KMS `ap-south-1`)** | ₹150 | ₹250 | ₹500 | Already wired in `kyc-vault.service.ts` (`dada-kyc-new`); 1 CMK key (~₹86/mo) + S3 storage. |
| **Monitoring, Logs & Alerting** | ₹0 | ₹150 | ₹500 | Sentry Free + Better Stack / Grafana Cloud Free + essential CloudWatch billing/error alarms. |
| **New-User KYC + Bank Verification** *(10 users)* | ₹61 | ₹87 | ₹125 | PAN + DigiLocker + AWS Rekognition Liveness + UPI Reverse Penny Drop. |
| **Payroll Loan API Activity** *(10 apps / 7 signed)* | ₹251 | ₹301 | ₹417 | Conditional AA fetch + Aadhaar eSign + e-NACH/UPI mandate registration (NBFC bureau). |
| **SMS OTP & EWA Notifications** *(320 SMS)* | ₹58 | ₹70 | ₹80 | MSG91 India DLT route (₹0.18 / ₹0.22 / ₹0.25 per SMS). |
| **Transactional Email** *(400 emails)* | ₹0 | ₹0 | ₹0 | Resend Free Tier (up to 3,000 emails/mo on verified `dadaadvisoryservices.com`). |
| **TOTAL MONTHLY (excl. 18% GST)** | **₹2,720** | **₹3,858** | **₹6,622** | **~₹39 / active employee / month (Expected)** |

---

## 4. Monthly Cost Breakdown — 1,000 Active Employees (Lean Production)

*Modelled activity: 100 new onboardings, 100 loan applications, 70 AA fetches, 70 signed loans, 600 EWA withdrawals, 3,200 SMS, 4,000 emails.*

| Cost Category | Minimum | Expected | Maximum | Engineering & Quality Notes |
| :--- | :---: | :---: | :---: | :--- |
| **App Hosting & Compute** *(Vercel Pro + EC2 `t4g.medium` / Railway + Redis)* | ₹2,500 | ₹4,000 | ₹6,500 | Handles 1,000+ MAU with ample CPU/RAM headroom, zero-downtime deploys & Redis queues. |
| **Managed PostgreSQL (`ap-south-1` Mumbai)** | ₹2,000 | ₹3,000 | ₹5,000 | AWS RDS `db.t4g.small` (50 GB gp3, automated backups & point-in-time recovery). |
| **Encrypted KYC Vault (AWS S3 + KMS `ap-south-1`)** | ₹350 | ₹600 | ₹1,200 | KMS-encrypted signed e-Aadhaar XML & KYC dossiers with lifecycle archival. |
| **Monitoring, Logs & Alerting** | ₹200 | ₹500 | ₹1,200 | Structured error tracking, uptime checks, and log retention without CloudWatch bloat. |
| **New-User KYC + Bank Verification** *(100 users)* | ₹605 | ₹865 | ₹1,250 | PAN + DigiLocker + AWS Rekognition Liveness + UPI Reverse Penny Drop. |
| **Payroll Loan API Activity** *(100 apps / 70 signed)* | ₹2,512 | ₹3,010 | ₹4,172 | Conditional AA fetch + Aadhaar eSign + Mandate registration (NBFC bureau). |
| **SMS OTP & EWA Notifications** *(3,200 SMS)* | ₹576 | ₹704 | ₹800 | MSG91 India DLT route (₹0.18 / ₹0.22 / ₹0.25 per SMS). |
| **Transactional Email** *(4,000 emails)* | ₹35 | ₹50 | ₹1,750 | AWS SES `ap-south-1` (~₹8.60 / 1,000 emails) in Min/Exp; Resend Pro ($20/mo) in Max. |
| **TOTAL MONTHLY (excl. 18% GST)** | **₹8,778** | **₹12,729** | **₹21,872** | **~₹13 / active employee / month (Expected)** |

---

## 5. Third-Party API Unit Pricing & Lean Optimizations

| API / Service | Min | Expected | Max | Primary Vendor | Best Cost-Saving / Quality Optimization |
| :--- | :---: | :---: | :---: | :--- | :--- |
| **PAN Verification** | ₹1.20 | ₹1.80 | ₹2.50 | Setu *(Fallback: Karza)* | Cache blind-indexed verified PANs (`panBlindIndex`) so repeat checks cost ₹0. |
| **DigiLocker e-Aadhaar** | ₹2.00 | ₹3.50 | ₹5.00 | Setu *(Fallback: Karza)* | Single OAuth session per employee; never re-pull unless NBFC mandates re-KYC. |
| **Face Liveness + Match** | ₹1.35 | ₹1.35 | ₹2.00 | **AWS Rekognition (`ap-south-1`)** | **$0.015/check (~₹1.35)** vs ₹4–₹6 via bundled KYC TSPs; keeps biometrics in Mumbai. |
| **Bank Account Verification** | ₹1.50 | ₹2.00 | ₹3.00 | Setu / Cashfree | Default to **UPI Reverse Penny Drop (₹1.50–₹2.00)** over IMPS Penny Drop (₹2.50–₹4.00). |
| **RBI Account Aggregator (AA)** | ₹5.88 | ₹8.00 | ₹9.60 | Setu AA / Finvu | Trigger AA **only** for Payroll Loans (never EWA) and **only after** basic BRE knockouts pass. |
| **Credit Bureau Soft Pull** | ₹0* | ₹0* | ₹30.00 | Partner NBFC Contract | Use Partner NBFC's existing bureau contract under RBI LSP rules (*₹15–₹30 if pass-through*). |
| **Aadhaar eSign (KFS)** | ₹25.00 | ₹25.00 | ₹35.00 | Leegality / Digio | Leegality Basic has **₹0 license fee** and flat ₹25/signatory pay-as-you-go. |
| **e-NACH / UPI Autopay Mandate** | ₹5.00 | ₹10.00 | ₹15.00 | Digio / Razorpay / Cashfree | Prefer **UPI Autopay** where NBFC allows — faster activation and lower setup cost. |
| **SMS OTP (India DLT)** | ₹0.18 | ₹0.22 | ₹0.25 | MSG91 | Use Email OTP as primary for desktop web flows; SMS OTP for mobile & critical alerts. |
| **Transactional Email** | ₹0 | ₹0 / ₹50 | ₹1,750 | Resend → AWS SES (`ap-south-1`) | Resend Free up to 3,000/mo; switch to **AWS SES Mumbai (~₹35–₹50/mo)** beyond 3,000/mo. |

---

## 6. Lean Infrastructure Architecture (`ap-south-1` India Compliant)

| Layer | Recommended Stack (100–1,000 MAU) | Monthly Est. | Why Quality Is NOT Compromised |
| :--- | :--- | :---: | :--- |
| **Web Portal (`apps/web`)** | **Vercel** (`dadaadvisoryservices.com`) | ₹0 (Hobby) / ₹1,750 (Pro) | Edge CDN, instant rollbacks, automatic HTTPS, zero DevOps overhead. |
| **API + Worker + Redis** | **Railway Hobby** or **AWS EC2 `t4g.small` (`ap-south-1`)** | ₹1,000 – ₹2,500 | Containerized Docker deployment (`Dockerfile.api`, `Dockerfile.worker`), auto-restarts, healthchecks (`/health`). |
| **Database (PostgreSQL)** | **AWS RDS `db.t4g.micro` / `small` (`ap-south-1`)** | ₹1,400 – ₹3,000 | Managed Postgres in Mumbai (RBI compliant), automated daily snapshots, encrypted storage. *(Migrate current `us-east-2` Neon DB to Mumbai before real borrower go-live.)* |
| **KYC Vault** | **AWS S3 + AWS KMS (`ap-south-1`)** | ₹150 – ₹600 | Hardware-backed KMS envelope encryption, strict IAM policies, RBI data localization. |
| **Observability** | **Sentry Free + Better Stack / Grafana Free** | ₹0 – ₹500 | Real-time exception stack traces, uptime alerts, and API latency monitoring without heavy CloudWatch bills. |

> **Startup Credit Tip:** Apply for **AWS Activate** ($1,000–$5,000 free credits for startups). This covers your **RDS Mumbai + EC2 + S3 + KMS + AWS Rekognition + AWS SES** bill — effectively reducing your infrastructure spend to **₹0 for the first 12 months**.

---

## 7. One-Time, Annual & Excluded Commercial Costs (Budget Separately)

| Item | Estimated Cost | Frequency / Notes |
| :--- | :--- | :--- |
| **TRAI DLT Entity & Header Registration** | ~₹5,900 (incl. GST) | Annual; mandatory for Indian SMS OTP delivery via MSG91. |
| **Domain (`dadaadvisoryservices.com`)** | ~₹1,000 | Annual (Hostinger). |
| **GST (18%)** | +18% on all Indian vendor invoices | Claimable as Input Tax Credit (ITC) once GST-registered. |
| **Security Audit / VAPT** | ₹50,000 – ₹1,50,000 | One-time / annual; typically required by Partner NBFCs prior to live production launch. |
| **Excluded Commercial Rails** | Per NBFC contract | Loan principal, NBFC revenue share, payout/IMPS disbursement fees, mandate debit/bounce charges, and state stamp duty (confirm exact bearer in Partner NBFC agreement). |

---

## 8. Alternatives Reference

| Category | Current / Recommended | Top Alternatives |
| :--- | :--- | :--- |
| **PAN / DigiLocker KYC** | Setu *(Fallback: Karza)* | Cashfree Verification Suite, Signzy, Surepass, IDfy, API Setu (MeitY direct) |
| **Face Liveness & Match** | AWS Rekognition (`ap-south-1`) | HyperVerge, Setu/Karza bundled, Signzy, IDfy |
| **Bank Verification** | Setu / Cashfree (UPI RPD) | RazorpayX Verification, Decentro, Signzy |
| **Account Aggregator** | Setu AA | Finvu, OneMoney, Anumati (Perfios), Saafe, CAMSfinserv |
| **Aadhaar eSign & KFS** | Leegality / Digio | SignDesk, Zoop.one, eMudhra, Protean |
| **e-NACH / UPI Autopay** | Digio / Razorpay / Cashfree | Decentro, LotusPay, PayU |
| **Email & SMS** | Resend → AWS SES (`ap-south-1`); MSG91 | Zoho ZeptoMail, Postmark; 2Factor.in, Gupshup, Kaleyra |
| **HRMS Connectors** | Keka / Darwinbox / greytHR / CSV-SFTP | Knit (unified Indian HRMS API), Zoho People, Frappe HR |
