Yes — here are the 7 key product, compliance, and go-live decisions I'd love your clarity on so we build the right things and don't keep dead/conflicting code:

1. OTP Channel (WhatsApp OTP vs. MSG91)
Earlier you wanted to drop MSG91 (to avoid DLT) and use WhatsApp OTP.
Question: Which provider do you want for WhatsApp OTP — Meta WhatsApp Cloud API (direct) or Gupshup / Interakt — and do you have a Meta Business Manager + approved Authentication template ready, or should we remove MSG91 now and run Email OTP (Resend) until WhatsApp is approved?
2. Final Customer KYC Provider Stack

You now have adapters for MeriPehchaan DigiLocker, Digio, Setu, and Karza in the repo. Which provider do you want live for each step?

PAN Verification: Digio, API Setu, or Setu.co?
Aadhaar e-KYC: Direct MeriPehchaan DigiLocker (already wired)
Selfie Liveness & Face Match: AWS Rekognition (reuses your existing AWS ap-south-1 keys — no new vendor) or Digio / Setu?
Salary Bank Penny Drop / eSign / eStamp: Digio (just added in .env.example) or RazorpayX?
3. EWA (Earned Wage Access) Go-Live Plan
Right now Corporate Payroll Loans integrate live with InCred PL_OMNI, while EWA (/ewa/apply) is still simulated.
Question: Will InCred (or another NBFC) underwrite EWA at launch, or should we hide/disable EWA for the initial pilot and launch with Payroll Loans only?
4. Account Aggregator (AA) Flow
Question: Should MintBridge run Setu AA inside /employee/kyc (needs Setu FIU credentials + real FI statement parsing in aa.service.ts), or let InCred's Web Journey (SSO) handle banking/AA verification as the regulated NBFC and simplify /employee/kyc?
5. Final Legal Copy for Registration Consents & Resend Email Domain
registration-consents.ts still has placeholder v1.0-draft text for the 3 registration checkboxes — do you have the final legal text ready?
EMAIL_FROM in .env is still Resend's sandbox onboarding@resend.dev (which only delivers to your own Resend account email). Have you verified dadaadvisoryservices.com in Resend so OTPs & loan step alerts can reach external employees?
6. India Hosting, Static IP & Separate Staging/Prod DB
Currently Railway (sin1 Singapore) gets blocked by InCred QA, and local + live share one us-east-2 Neon database.
Question: Are you moving the API + Postgres to an India region (e.g., AWS Mumbai ap-south-1 / GCP asia-south1) with a static outbound IP (solves InCred geo-block, API Setu IP whitelist, and RBI data localization), and splitting Staging vs. Production DBs?
7. Pilot / Production Lockdown Checklist

Before onboarding real corporate HR admins and employees:

Should we gate demo OTP (123456 in auth.service.ts) and 1-click Demo Login buttons on /login strictly behind NODE_ENV !== 'production'?
Should I also fix the minor UI bugs we noticed earlier:
payroll-loan/page.tsx showing ₹0 Sanctionable Loan Limit (maxEligibleAmountPaise vs maxLoanAmountPaise),
Rename the legacy ABC Finance Limited (NBFC-ICC) DB row in Neon Postgres to InCred Financial Services Ltd, and
Fix /employee/ewa/apply eligibility month mismatch (month = 11 default vs current month in eligibility.service.ts)?

Reply with whichever numbers you want to decide or tackle first and we'll knock them out cleanly!