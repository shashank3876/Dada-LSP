/**
 * InCred Personal Loans (PL_OMNI) — Offer API Journey v3.2 Type Definitions
 * Reference: InCred Personal Loans Offer API Journey, Version 3.2 (1 November 2026)
 */

export type IncredEmploymentType = 'SALARIED' | 'SELFEMP';

export type IncredGender = 'M' | 'F';

export type IncredResidenceType =
  | 'RENTED_ACCOMMODATION_BY_EMPLOYER'
  | 'OWNED_BY_FAMILY_MEMBER'
  | 'OWNED_BY_PARENTS'
  | 'OWNED_SELF_SPOUSE'
  | 'RENTED_SELF_WITH_FAMILY'
  | 'RENTED_SELF_ALONE'
  | 'PAYING_GUEST_PL'
  | 'HOSTEL_PL'
  | 'RENTED_WITH_FRIENDS_PL';

export type IncredOfferStatus = 'PENDING' | 'COMPLETED' | 'REJECTED' | 'ERROR';

export type IncredOfferType = 'PREAPPROVED' | 'BANKING';

export interface IncredAuthTokenResponse {
  access_token: string;
  expires_in: number;
  refresh_expires_in?: number;
  token_type?: string;
  scope?: string;
}

export interface IncredDedupeInput {
  mobile: string;
  pan?: string;
  /** When true (default), hashes mobile & PAN with SHA-256 instead of sending raw PII */
  useHash?: boolean;
}

export interface IncredDedupeResult {
  isAllowed: boolean;
  message?: string;
  allowedAfterDays?: number;
}

export interface IncredInitApplicationInput {
  mobile: string;
  firstName: string;
  middleName?: string;
  lastName: string;
  pan: string;
  /** Accepts ISO YYYY-MM-DD or DD/MM/YYYY; converted to DD/MM/YYYY for InCred */
  dob: string;
  gender: IncredGender;
  /** MintBridge application reference; sanitized to alphanumeric <= 20 chars */
  partnerReference: string;
  employmentType?: IncredEmploymentType;
  /** Net monthly salary in INR (whole rupees) */
  netMonthlySalaryInr: number;
  pincode: string;
  residenceType?: IncredResidenceType;
  rmEmail?: string;
}

export interface IncredInitApplicationResult {
  customerId: string;
  applicationId: string;
  partnerReference: string;
}

export interface IncredOfferRequestInput {
  applicationId: string;
  bureauConsentGranted: boolean;
  /** ISO-8601 timestamp; must not be older than 30 days */
  bureauConsentAt: Date | string;
}

export interface IncredOfferRequestResult {
  applicationId: string;
  requestId: string;
}

export interface IncredLoanOffer {
  TYPE: IncredOfferType;
  LOAN_AMOUNT: number;
  LOAN_MAX_TENURE: number;
  LOAN_RATE: number;
  PROCESSING_FEE: number;
}

export interface IncredOfferStatusResult {
  applicationId: string;
  requestId: string;
  status: IncredOfferStatus;
  offers: IncredLoanOffer[];
  rejectReason?: string;
  errorMessage?: string;
}

export interface IncredLoginLinkResult {
  applicationId: string;
  url?: string;
  ttlSeconds?: number;
  status?: 'REJECTED' | string;
  rejectReason?: string;
}

export type IncredWebhookEventName =
  | 'applicationCreated'
  | 'firstLoginOnApp'
  | 'loanAmountSelected'
  | 'incomeVerificationCompleted'
  | 'allVerificationsCompleted'
  | 'loanAgreementCompleted'
  | 'disbursalCompleteConfirmation'
  | 'applicationRejected'
  | string;

export interface IncredWebhookPayload {
  STATUS: string;
  PARTNER_REFERENCE?: string;
  APPLICATION_ID: string;
  TIMESTAMP: number;
  EVENT: IncredWebhookEventName;
  OFFER_TYPE?: string;
  LOAN_AMOUNT?: string | number;
  WITHDRAWN_AMOUNT?: string | number;
  ROI?: string | number;
  TENURE?: string | number;
  REASON?: string;
}

export interface IncredSubmitAndPollResult {
  dedupe: IncredDedupeResult;
  init?: IncredInitApplicationResult;
  offerRequest?: IncredOfferRequestResult;
  offerStatus?: IncredOfferStatusResult;
  loginLink?: IncredLoginLinkResult;
}
