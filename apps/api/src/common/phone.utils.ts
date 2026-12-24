export const PLACEHOLDER_MOBILE_DIGITS = new Set([
  '9000000000',
  '9800000000',
  '0000000000',
]);

export interface NormalizedIndianMobile {
  valid: boolean;
  digits10: string;
  e164: string;
  e164NoPlus: string;
  isPlaceholder: boolean;
  masked: string;
}

export type HrmsPhoneMatchStatus = 'MATCHED' | 'MISMATCH' | 'HRMS_MISSING';

export interface HrmsPhoneComparisonResult {
  status: HrmsPhoneMatchStatus;
  matched: boolean;
  verifiedE164: string;
  verifiedDigits10: string;
  verifiedMasked: string;
  hrmsE164: string | null;
  hrmsMasked: string | null;
}

/**
 * Normalizes an Indian mobile number from common formats (+91XXXXXXXXXX, 91XXXXXXXXXX,
 * 0XXXXXXXXXX, 0091XXXXXXXXXX, XXXXXXXXXX, with spaces/dashes) into a canonical representation.
 */
export function normalizeIndianMobile(raw?: string | null): NormalizedIndianMobile | null {
  if (!raw) return null;
  const digits = String(raw).replace(/[^0-9]/g, '');
  if (!digits) return null;

  let digits10: string;
  if (digits.length === 14 && digits.startsWith('0091')) {
    digits10 = digits.slice(4);
  } else if (digits.length === 12 && digits.startsWith('91')) {
    digits10 = digits.slice(2);
  } else if (digits.length === 11 && digits.startsWith('0')) {
    digits10 = digits.slice(1);
  } else if (digits.length === 10) {
    digits10 = digits;
  } else {
    return null;
  }

  const valid = /^[6-9]\d{9}$/.test(digits10);
  const e164 = `+91${digits10}`;
  const e164NoPlus = `91${digits10}`;
  const isPlaceholder = PLACEHOLDER_MOBILE_DIGITS.has(digits10);
  const masked = `+91${digits10.slice(0, 2)}****${digits10.slice(-2)}`;

  return {
    valid,
    digits10,
    e164,
    e164NoPlus,
    isPlaceholder,
    masked,
  };
}

/**
 * Compares an OTP-verified mobile number against the mobile number synced from Knit HRMS.
 */
export function compareWithHrmsMobile(
  verifiedMobileRaw: string,
  hrmsMobileRaw?: string | null,
): HrmsPhoneComparisonResult {
  const verified = normalizeIndianMobile(verifiedMobileRaw);
  const fallbackDigits = String(verifiedMobileRaw || '').replace(/[^0-9]/g, '');
  const verifiedDigits10 = verified?.digits10 || fallbackDigits.slice(-10);
  const verifiedE164 = verified?.e164 || (verifiedDigits10 ? `+91${verifiedDigits10}` : String(verifiedMobileRaw || ''));
  const verifiedMasked =
    verified?.masked ||
    (verifiedDigits10.length >= 4
      ? `+91${verifiedDigits10.slice(0, 2)}****${verifiedDigits10.slice(-2)}`
      : verifiedE164);

  const hrms = normalizeIndianMobile(hrmsMobileRaw);

  if (!hrms || !hrms.valid || hrms.isPlaceholder) {
    return {
      status: 'HRMS_MISSING',
      matched: false,
      verifiedE164,
      verifiedDigits10,
      verifiedMasked,
      hrmsE164: null,
      hrmsMasked: null,
    };
  }

  if (verifiedDigits10 && verifiedDigits10 === hrms.digits10) {
    return {
      status: 'MATCHED',
      matched: true,
      verifiedE164,
      verifiedDigits10,
      verifiedMasked,
      hrmsE164: hrms.e164,
      hrmsMasked: hrms.masked,
    };
  }

  return {
    status: 'MISMATCH',
    matched: false,
    verifiedE164,
    verifiedDigits10,
    verifiedMasked,
    hrmsE164: hrms.e164,
    hrmsMasked: hrms.masked,
  };
}
