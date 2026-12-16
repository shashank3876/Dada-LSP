export interface RegistrationConsentItem {
  id: 'termsAndPrivacy' | 'employerAndNbfcDataSharing' | 'communicationAndOtp';
  purposeCode:
    | 'REGISTRATION_TERMS_PRIVACY'
    | 'REGISTRATION_DATA_SHARING'
    | 'REGISTRATION_COMMUNICATIONS';
  version: string;
  title: string;
  text: string;
  privacyLinkLabel?: string;
}

export const REGISTRATION_CONSENTS: readonly RegistrationConsentItem[] = [
  {
    id: 'termsAndPrivacy',
    purposeCode: 'REGISTRATION_TERMS_PRIVACY',
    version: 'v2.0-rbi-dld-2025',
    title: 'Terms of Use & Privacy Policy',
    text: 'I agree to the MintBridge (Dada Advisory Services LLP, acting strictly as a Lending Service Provider / Digital Lending App under the RBI Digital Lending Directions, 2025) Terms of Use and Privacy Policy, and consent to the collection and processing of my employment and KYC details solely for employee portal onboarding and loan facilitation.',
    privacyLinkLabel: 'Read Privacy Policy',
  },
  {
    id: 'employerAndNbfcDataSharing',
    purposeCode: 'REGISTRATION_DATA_SHARING',
    version: 'v2.0-rbi-dld-2025',
    title: 'Employer HRMS & Partner Lender (RE) Data Sharing',
    text: 'I authorize MintBridge to verify my employment, salary, and attendance records with my corporate employer and share required KYC and loan application data with its partnered RBI-regulated Lenders (including InCred Financial Services Ltd) so the Lender can independently pull credit bureau reports, make credit decisions, issue the Key Fact Statement (KFS), and disburse sanctioned loans directly to my verified bank account.',
  },
  {
    id: 'communicationAndOtp',
    purposeCode: 'REGISTRATION_COMMUNICATIONS',
    version: 'v2.0-rbi-dld-2025',
    title: 'Transactional Communications & Loan Updates',
    text: 'I consent to receive OTPs, application lifecycle alerts, Key Fact Statements (KFS), signed loan kits, and repayment reminders from MintBridge and partnered Regulated Entities via Email, SMS/WhatsApp, and in-app notifications.',
  },
] as const;
