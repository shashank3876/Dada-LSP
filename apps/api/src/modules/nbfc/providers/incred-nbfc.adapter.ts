import {
  Injectable,
  Logger,
  BadRequestException,
  ServiceUnavailableException,
} from '@nestjs/common';
import * as crypto from 'crypto';
import {
  IncredAuthTokenResponse,
  IncredDedupeInput,
  IncredDedupeResult,
  IncredInitApplicationInput,
  IncredInitApplicationResult,
  IncredLoanOffer,
  IncredLoginLinkResult,
  IncredOfferRequestInput,
  IncredOfferRequestResult,
  IncredOfferStatusResult,
} from './incred.types';

interface CachedToken {
  accessToken: string;
  expiresAtMs: number;
}

const INCRED_ERROR_MESSAGES: Record<string, string> = {
  E0002: 'Customer already has an active, recent, or delinquent application with InCred.',
  E0003: 'Invalid PAN provided for InCred application.',
  E0005: 'Unable to validate residential pincode with InCred.',
  E0017: 'Mobile number is already registered with a different PAN in InCred.',
};

/**
 * InCred Personal Loans (PL_OMNI) NBFC Partner Adapter — Offer API Journey v3.2
 *
 * Supports:
 *  - `INCRED_MODE=sandbox` (default when credentials are not configured): deterministic UAT mock
 *    mirroring InCred FAQ #15 test PAN scenarios (`DSHPK5987H`, `DSHPK5664H`, `NET_MONTHLY < 15000`).
 *  - `INCRED_MODE=live`: real HTTP calls against InCred UAT/PROD endpoints with automatic JWT
 *    token caching & 403 refresh-retry.
 */
@Injectable()
export class IncredNbfcAdapter {
  private readonly logger = new Logger(IncredNbfcAdapter.name);
  private cachedToken: CachedToken | null = null;

  get isLiveMode(): boolean {
    const mode = (process.env.INCRED_MODE || 'sandbox').toLowerCase();
    return (
      mode === 'live' &&
      Boolean(process.env.INCRED_CLIENT_ID) &&
      Boolean(process.env.INCRED_CLIENT_SECRET)
    );
  }

  private get baseUrl(): string {
    return (process.env.INCRED_BASE_URL || 'https://api-qa.nprod.incred.com').replace(/\/+$/, '');
  }

  private get loginLinkBaseUrl(): string {
    return (
      process.env.INCRED_LOGIN_LINK_BASE_URL ||
      process.env.INCRED_BASE_URL ||
      'https://api-qa.nprod.incred.com'
    ).replace(/\/+$/, '');
  }

  /**
   * Sanitizes a MintBridge reference into InCred's PARTNER_REFERENCE format
   * (alphanumeric only, max 20 characters).
   */
  static formatPartnerReference(ref: string): string {
    const cleaned = (ref || '').replace(/[^a-zA-Z0-9]/g, '').toUpperCase();
    if (!cleaned) {
      return `MB${Date.now().toString().slice(-12)}`;
    }
    return cleaned.slice(0, 20);
  }

  /**
   * Normalizes DOB into InCred's required DD/MM/YYYY format.
   */
  static formatDobForIncred(dob: string): string {
    const trimmed = (dob || '').trim();
    if (/^\d{2}\/\d{2}\/\d{4}$/.test(trimmed)) {
      return trimmed;
    }
    const isoMatch = trimmed.match(/^(\d{4})-(\d{2})-(\d{2})/);
    if (isoMatch) {
      return `${isoMatch[3]}/${isoMatch[2]}/${isoMatch[1]}`;
    }
    throw new BadRequestException('Invalid DOB format. Expected YYYY-MM-DD or DD/MM/YYYY.');
  }

  /**
   * Computes lowercase SHA-256 hex digest for InCred's hashed Dedupe API.
   */
  static sha256(value: string): string {
    return crypto.createHash('sha256').update(value.trim()).digest('hex');
  }

  /**
   * API 1: Auth Token API
   * POST /v3/auth/incred/protocol/openid-connect/token
   */
  async getAccessToken(forceRefresh = false): Promise<string> {
    if (!this.isLiveMode) {
      return 'incred_sandbox_jwt_token';
    }

    const now = Date.now();
    if (!forceRefresh && this.cachedToken && this.cachedToken.expiresAtMs > now + 60_000) {
      return this.cachedToken.accessToken;
    }

    const body = new URLSearchParams({
      grant_type: 'client_credentials',
      client_id: process.env.INCRED_CLIENT_ID || '',
      client_secret: process.env.INCRED_CLIENT_SECRET || '',
    });

    const response = await fetch(
      `${this.baseUrl}/v3/auth/incred/protocol/openid-connect/token`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: body.toString(),
      },
    );

    if (!response.ok) {
      const errText = await response.text().catch(() => '');
      this.logger.error(`InCred Auth Token API failed (${response.status}): ${errText}`);
      throw new ServiceUnavailableException('Failed to authenticate with InCred API.');
    }

    const data = (await response.json()) as IncredAuthTokenResponse;
    if (!data?.access_token) {
      throw new ServiceUnavailableException('InCred Auth API did not return an access_token.');
    }

    const expiresInSec = Number(data.expires_in) || 1800;
    this.cachedToken = {
      accessToken: data.access_token,
      expiresAtMs: now + expiresInSec * 1000,
    };

    return data.access_token;
  }

  /**
   * Authenticated request helper with automatic single retry on 403 expired token.
   */
  private async requestJson<T>(
    url: string,
    options: { method: 'GET' | 'POST'; body?: unknown; contentType?: string },
    retried = false,
  ): Promise<T> {
    const token = await this.getAccessToken(retried);
    const headers: Record<string, string> = {
      jwt_token: token,
      'Content-Type': options.contentType || 'application/json',
    };

    const response = await fetch(url, {
      method: options.method,
      headers,
      body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
    });

    if (response.status === 403 && !retried) {
      this.logger.warn('InCred JWT expired (403); refreshing token and retrying once.');
      this.cachedToken = null;
      return this.requestJson<T>(url, options, true);
    }

    const parsed = (await response.json().catch(() => ({}))) as any;
    if (!response.ok && response.status >= 500) {
      this.logger.error(`InCred API 5xx (${response.status}) at ${url}: ${JSON.stringify(parsed)}`);
      throw new ServiceUnavailableException(
        parsed?.message || 'InCred upstream service temporarily unavailable.',
      );
    }

    return parsed as T;
  }

  /**
   * API: Dedupe Match API (supports SHA-256 mobile_hash & pan_hash)
   * POST /v3/digital-partner/dedupe-match
   */
  async checkDedupe(input: IncredDedupeInput): Promise<IncredDedupeResult> {
    const cleanMobile = (input.mobile || '').replace(/\D/g, '').slice(-10);
    if (cleanMobile.length !== 10) {
      throw new BadRequestException('Valid 10-digit mobile number is required for InCred dedupe.');
    }

    if (!this.isLiveMode) {
      if (cleanMobile.endsWith('0000')) {
        return {
          isAllowed: false,
          message: 'Customer has a recently rejected loan application with InCred.',
          allowedAfterDays: 11,
        };
      }
      return { isAllowed: true };
    }

    const useHash = input.useHash !== false;
    const payload = useHash
      ? {
          mobile_hash: IncredNbfcAdapter.sha256(cleanMobile),
          ...(input.pan ? { pan_hash: IncredNbfcAdapter.sha256(input.pan.toUpperCase()) } : {}),
        }
      : {
          mobile: cleanMobile,
          ...(input.pan ? { pan: input.pan.toUpperCase() } : {}),
        };

    const data = await this.requestJson<any>(`${this.baseUrl}/v3/digital-partner/dedupe-match`, {
      method: 'POST',
      body: payload,
    });

    if (data?.status === false || data?.status === 'false') {
      throw new BadRequestException(data?.message || 'InCred dedupe request failed.');
    }

    return {
      isAllowed: Boolean(data?.response?.isAllowed),
      message: data?.response?.message,
      allowedAfterDays: data?.response?.allowedAfterDays,
    };
  }

  /**
   * API 2: Initiate Application API
   * POST /v3/digital-partner/application/init
   */
  async initiateApplication(
    input: IncredInitApplicationInput,
  ): Promise<IncredInitApplicationResult> {
    const cleanMobile = (input.mobile || '').replace(/\D/g, '').slice(-10);
    const cleanPan = (input.pan || '').trim().toUpperCase();
    const cleanPincode = (input.pincode || '').replace(/\D/g, '');
    const partnerReference = IncredNbfcAdapter.formatPartnerReference(input.partnerReference);
    const formattedDob = IncredNbfcAdapter.formatDobForIncred(input.dob);

    if (cleanMobile.length !== 10) {
      throw new BadRequestException('Valid 10-digit mobile number is required for InCred init.');
    }
    if (!/^[A-Z]{5}[0-9]{4}[A-Z]$/.test(cleanPan)) {
      throw new BadRequestException('Valid 10-character unmasked PAN is required for InCred init.');
    }
    if (!/^\d{6}$/.test(cleanPincode)) {
      throw new BadRequestException('Valid 6-digit residential pincode is required for InCred init.');
    }
    if (!input.netMonthlySalaryInr || input.netMonthlySalaryInr <= 0) {
      throw new BadRequestException('Valid net monthly salary is required for InCred init.');
    }

    if (!this.isLiveMode) {
      const seed = crypto
        .createHash('sha1')
        .update(`${cleanPan}:${partnerReference}`)
        .digest('hex')
        .slice(0, 12)
        .toUpperCase();
      return {
        customerId: `SBX${seed}C`,
        applicationId: `SBX${seed}A`,
        partnerReference,
      };
    }

    const requestBody: Record<string, any> = {
      MOBILE: cleanMobile,
      FNAME: input.firstName.trim().slice(0, 100),
      ...(input.middleName ? { MNAME: input.middleName.trim().slice(0, 35) } : {}),
      LNAME: input.lastName.trim().slice(0, 100),
      PAN: cleanPan,
      DOB: formattedDob,
      GENDER: input.gender,
      PARTNER_REFERENCE: partnerReference,
      EMPLOYMENT_TYPE: input.employmentType || 'SALARIED',
      EMPLOYMENT: [
        {
          SALARY: {
            NET_MONTHLY: Math.round(input.netMonthlySalaryInr),
          },
        },
      ],
      ADDRESS: [
        {
          PINCODE: Number(cleanPincode),
          ...(input.residenceType ? { RESIDENCE_TYPE: input.residenceType } : {}),
        },
      ],
    };

    const rmEmail = input.rmEmail || process.env.INCRED_RM_EMAIL;
    if (rmEmail) {
      requestBody.PARTNER_DATA = { RM_EMAIL: rmEmail };
    }

    const data = await this.requestJson<any>(`${this.baseUrl}/v3/digital-partner/application/init`, {
      method: 'POST',
      body: requestBody,
    });

    if (!data?.status || !data?.response?.APPLICATION_ID) {
      const mapped = data?.errorCode ? INCRED_ERROR_MESSAGES[data.errorCode] : undefined;
      throw new BadRequestException(
        mapped || data?.message || 'InCred application initiation failed.',
      );
    }

    return {
      customerId: data.response.CUSTOMER_ID,
      applicationId: data.response.APPLICATION_ID,
      partnerReference,
    };
  }

  /**
   * API 3: Offer API (triggers Equifax bureau pull at InCred)
   * POST /v3/digital-partner/offer/request
   */
  async requestOffer(input: IncredOfferRequestInput): Promise<IncredOfferRequestResult> {
    if (!input.applicationId) {
      throw new BadRequestException('InCred APPLICATION_ID is required.');
    }
    if (!input.bureauConsentGranted) {
      throw new BadRequestException('Explicit borrower bureau consent (Y) is required.');
    }

    const consentDate =
      input.bureauConsentAt instanceof Date
        ? input.bureauConsentAt
        : new Date(input.bureauConsentAt);

    if (isNaN(consentDate.getTime())) {
      throw new BadRequestException('Valid ISO-8601 bureau consent timestamp is required.');
    }

    const ageDays = (Date.now() - consentDate.getTime()) / (1000 * 60 * 60 * 24);
    if (ageDays > 30) {
      throw new BadRequestException(
        'Bureau consent cannot be older than 30 days (InCred policy). Please recapture consent.',
      );
    }

    if (!this.isLiveMode) {
      return {
        applicationId: input.applicationId,
        requestId: `REQ${Date.now().toString().slice(-10)}DC`,
      };
    }

    const data = await this.requestJson<any>(`${this.baseUrl}/v3/digital-partner/offer/request`, {
      method: 'POST',
      body: {
        APPLICATION_ID: input.applicationId,
        BUREAU_CONSENT: {
          status: 'Y',
          date: consentDate.toISOString(),
        },
      },
    });

    if (!data?.status || !data?.response?.REQUEST_ID) {
      throw new BadRequestException(data?.message || 'InCred offer request failed.');
    }

    return {
      applicationId: data.response.APPLICATION_ID || input.applicationId,
      requestId: data.response.REQUEST_ID,
    };
  }

  /**
   * API 4: Offer Status Polling API (single check)
   * POST /v3/digital-partner/offer/status
   */
  async getOfferStatus(
    applicationId: string,
    requestId: string,
    sandboxHints?: { pan?: string; netMonthlySalaryInr?: number },
  ): Promise<IncredOfferStatusResult> {
    if (!this.isLiveMode) {
      const salary = sandboxHints?.netMonthlySalaryInr ?? 50000;
      const pan = (sandboxHints?.pan || '').toUpperCase();

      if (salary < 15000) {
        return {
          applicationId,
          requestId,
          status: 'REJECTED',
          offers: [],
          rejectReason: 'Incred Policy Reject',
        };
      }

      const offers: IncredLoanOffer[] =
        pan === 'DSHPK5987H'
          ? [
              {
                TYPE: 'PREAPPROVED',
                LOAN_AMOUNT: Math.min(Math.round(salary * 6), 500000),
                LOAN_MAX_TENURE: 36,
                LOAN_RATE: 16.5,
                PROCESSING_FEE: 2,
              },
              {
                TYPE: 'BANKING',
                LOAN_AMOUNT: Math.min(Math.round(salary * 10), 1000000),
                LOAN_MAX_TENURE: 48,
                LOAN_RATE: 18,
                PROCESSING_FEE: 2.5,
              },
            ]
          : [
              {
                TYPE: 'BANKING',
                LOAN_AMOUNT: Math.min(Math.round(salary * 8), 600000),
                LOAN_MAX_TENURE: 48,
                LOAN_RATE: 18,
                PROCESSING_FEE: 2.5,
              },
            ];

      return {
        applicationId,
        requestId,
        status: 'COMPLETED',
        offers,
      };
    }

    const data = await this.requestJson<any>(`${this.baseUrl}/v3/digital-partner/offer/status`, {
      method: 'POST',
      body: {
        APPLICATION_ID: applicationId,
        REQUEST_ID: requestId,
      },
    });

    if (!data?.status || !data?.response) {
      throw new BadRequestException(data?.message || 'InCred offer status lookup failed.');
    }

    const res = data.response;
    const rawOffers: IncredLoanOffer[] = Array.isArray(res.LOAN_OFFERS)
      ? res.LOAN_OFFERS
      : res.LOAN_OFFER
        ? [res.LOAN_OFFER]
        : [];

    return {
      applicationId: res.APPLICATION_ID || applicationId,
      requestId: res.REQUEST_ID || requestId,
      status: res.STATUS || 'PENDING',
      offers: rawOffers,
      rejectReason: res.REJECT_REASON,
      errorMessage: res.ERROR,
    };
  }

  /**
   * Polls Offer Status up to `maxAttempts` (default 6) at `intervalMs` (default 5000ms),
   * covering up to 30 seconds for live bureau/offer generation before falling back to webhooks.
   */
  async pollOfferUntilSettled(
    applicationId: string,
    requestId: string,
    options?: {
      maxAttempts?: number;
      intervalMs?: number;
      sandboxHints?: { pan?: string; netMonthlySalaryInr?: number };
    },
  ): Promise<IncredOfferStatusResult> {
    const maxAttempts = options?.maxAttempts ?? 6;
    const intervalMs = options?.intervalMs ?? (this.isLiveMode ? 5000 : 0);

    let lastResult: IncredOfferStatusResult = {
      applicationId,
      requestId,
      status: 'PENDING',
      offers: [],
    };

    for (let attempt = 1; attempt <= maxAttempts; attempt++) {
      if (intervalMs > 0) {
        await new Promise((resolve) => setTimeout(resolve, intervalMs));
      }

      lastResult = await this.getOfferStatus(applicationId, requestId, options?.sandboxHints);
      if (lastResult.status !== 'PENDING') {
        return lastResult;
      }
    }

    return lastResult;
  }

  /**
   * API: Login Link Generation (180-second SSO handoff to InCred Web Journey)
   * GET /v3/digital-partner/application/login-link/<applicationId>
   */
  async generateLoginLink(applicationId: string): Promise<IncredLoginLinkResult> {
    if (!applicationId) {
      throw new BadRequestException('InCred APPLICATION_ID is required to generate a login link.');
    }

    if (!this.isLiveMode) {
      return {
        applicationId,
        url: `https://1.nprod.incred.com/INCRED/sandbox-${applicationId.slice(-6)}`,
        ttlSeconds: 180,
      };
    }

    const data = await this.requestJson<any>(
      `${this.loginLinkBaseUrl}/v3/digital-partner/application/login-link/${encodeURIComponent(applicationId)}`,
      {
        method: 'GET',
        contentType: 'application/x-www-form-urlencoded',
      },
    );

    if (!data?.status || !data?.response) {
      throw new BadRequestException(data?.message || 'Unable to generate InCred login link.');
    }

    return {
      applicationId: data.response.APPLICATION_ID || applicationId,
      url: data.response.URL,
      ttlSeconds: data.response.TTL,
      status: data.response.STATUS,
      rejectReason: data.response.REJECT_REASON,
    };
  }
}
