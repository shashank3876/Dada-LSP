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
    version: 'v1.0-draft',
    title: 'Terms of Use & Privacy Policy',
    text: 'I agree to the MintBridge (Dada Advisory Services LLP, acting as an RBI-compliant Lending Service Provider) Terms of Use and Privacy Policy, and consent to the collection and processing of my employment and KYC details solely for employee portal onboarding and loan facilitation.',
    privacyLinkLabel: 'Read Privacy Policy',
  },
  {
    id: 'employerAndNbfcDataSharing',
    purposeCode: 'REGISTRATION_DATA_SHARING',
    version: 'v1.0-draft',
    title: 'Employer HRMS & Partner NBFC Data Sharing',
    text: 'I authorize MintBridge to verify my employment, salary, and attendance records with my corporate employer and share required KYC and loan application data with its RBI-regulated partner NBFC (InCred Financial Services Ltd) and authorized verification/credit bureau partners.',
  },
  {
    id: 'communicationAndOtp',
    purposeCode: 'REGISTRATION_COMMUNICATIONS',
    version: 'v1.0-draft',
    title: 'Transactional Communications & Loan Updates',
    text: 'I consent to receive OTPs, application lifecycle alerts, Key Fact Statements (KFS), and repayment reminders from MintBridge via Email, WhatsApp, and in-app notifications.',
  },
] as const;
