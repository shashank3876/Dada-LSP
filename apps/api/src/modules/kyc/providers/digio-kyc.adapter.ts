import { BadGatewayException, BadRequestException, Injectable } from '@nestjs/common';
import { maskAccountNumber } from '@dada/contracts';
import {
  DigiLockerAadhaarResult,
  DigiLockerInitResult,
  KycProviderPort,
  LivenessFaceMatchResult,
  PanVerificationResult,
  PennyDropResult,
  ReversePennyDropResult,
} from '../ports/kyc-provider.port';

/**
 * Direct Digio API Adapter for Bank Account Verification (IMPS Penny Drop &
 * UPI Reverse Penny Drop), plus optional PAN & Face Match failover.
 */
@Injectable()
export class DigioKycAdapter implements KycProviderPort {
  readonly providerName = 'DIGIO_DIRECT';

  private get baseUrl(): string {
    return (process.env.DIGIO_BASE_URL || 'https://ext.digio.in:444').replace(/\/+$/, '');
  }

  private get clientId(): string {
    return (process.env.DIGIO_CLIENT_ID || '').trim();
  }

  private get clientSecret(): string {
    return (process.env.DIGIO_CLIENT_SECRET || '').trim();
  }

  get isLiveMode(): boolean {
    return (
      (process.env.DIGIO_MODE || 'sandbox').toLowerCase() === 'live' &&
      Boolean(this.clientId) &&
      Boolean(this.clientSecret)
    );
  }

  private authHeaders(): Record<string, string> {
    const basicAuth = Buffer.from(`${this.clientId}:${this.clientSecret}`).toString('base64');
    return {
      'Content-Type': 'application/json',
      Authorization: `Basic ${basicAuth}`,
    };
  }

  async verifyPan(panNumber: string): Promise<PanVerificationResult> {
    const cleanPan = panNumber.trim().toUpperCase();
    const res = await fetch(`${this.baseUrl}/v3/client/kyc/fetch_id_data/PAN`, {
      method: 'POST',
      headers: this.authHeaders(),
      body: JSON.stringify({ id_no: cleanPan }),
    });

    if (!res.ok) {
      const errBody = await res.text().catch(() => '');
      throw new BadGatewayException(
        `Digio PAN API error: HTTP ${res.status}${errBody ? ` — ${errBody.slice(0, 200)}` : ''}`,
      );
    }

    const body: any = await res.json();
    const fullName = body.name || body.full_name || '';
    const statusStr = String(body.status || body.pan_status || '').toUpperCase();
    const isValid = body.verified === true || statusStr === 'VALID' || statusStr === 'E' || Boolean(fullName);

    return {
      isValid,
      fullName,
      dob: body.dob || body.date_of_birth,
      category: String(body.category || '').toUpperCase().includes('COMPANY') ? 'OTHER' : 'INDIVIDUAL',
      aadhaarLinked: body.aadhaar_seeding_status !== 'N' && body.aadhaar_linked !== false,
      provider: this.providerName,
      providerRef: String(body.id || body.request_id || `DIGIO_PAN_${Date.now()}`),
    };
  }

  async createDigiLockerAuthUrl(_params: {
    state: string;
    codeChallenge: string;
    redirectUri: string;
  }): Promise<DigiLockerInitResult> {
    throw new BadRequestException(
      'DigioKycAdapter delegates DigiLocker Aadhaar e-KYC to MeriPehchaanDigiLockerAdapter.',
    );
  }

  async exchangeDigiLockerCode(_params: {
    code: string;
    codeVerifier: string;
    providerRequestId?: string;
    redirectUri: string;
    expectedHolderName?: string;
    expectedDob?: string;
  }): Promise<DigiLockerAadhaarResult> {
    throw new BadRequestException(
      'DigioKycAdapter delegates DigiLocker Aadhaar e-KYC to MeriPehchaanDigiLockerAdapter.',
    );
  }

  async verifyLivenessAndFaceMatch(params: {
    selfieBase64: string;
    referencePhotoBase64: string;
  }): Promise<LivenessFaceMatchResult> {
    const res = await fetch(`${this.baseUrl}/v3/client/kyc/face_match`, {
      method: 'POST',
      headers: this.authHeaders(),
      body: JSON.stringify({
        image1: params.selfieBase64,
        image2: params.referencePhotoBase64,
      }),
    });

    if (!res.ok) {
      const errBody = await res.text().catch(() => '');
      throw new BadGatewayException(
        `Digio Face Match API error: HTTP ${res.status}${errBody ? ` — ${errBody.slice(0, 200)}` : ''}`,
      );
    }

    const body: any = await res.json();
    const confidence = Math.round(Number(body.confidence ?? body.match_score ?? (body.matched ? 92 : 0)));
    const livenessScore = Math.round(Number(body.liveness_score ?? (body.is_live !== false ? 95 : 0)));

    return {
      isLive: body.is_live !== false && livenessScore >= 80,
      livenessScore,
      faceMatchScore: confidence,
      provider: this.providerName,
      providerRef: String(body.id || body.request_id || `DIGIO_FACE_${Date.now()}`),
    };
  }

  async verifyBankPennyDrop(params: {
    accountNumber: string;
    ifscCode: string;
    expectedHolderName?: string;
  }): Promise<PennyDropResult> {
    const cleanAcc = params.accountNumber.trim();
    const cleanIfsc = params.ifscCode.trim().toUpperCase();

    const res = await fetch(`${this.baseUrl}/client/verify/bank_account`, {
      method: 'POST',
      headers: this.authHeaders(),
      body: JSON.stringify({
        beneficiary_account_no: cleanAcc,
        beneficiary_ifsc: cleanIfsc,
        ...(params.expectedHolderName ? { beneficiary_name: params.expectedHolderName } : {}),
        unique_request_id: `MB_BAV_${Date.now()}`,
      }),
    });

    if (!res.ok) {
      const errBody = await res.text().catch(() => '');
      throw new BadGatewayException(
        `Digio Penny Drop error: HTTP ${res.status}${errBody ? ` — ${errBody.slice(0, 200)}` : ''}`,
      );
    }

    const body: any = await res.json();
    const statusUpper = String(body.account_status || body.status || '').toUpperCase();
    const isActive =
      body.verified === true ||
      statusUpper === 'ACTIVE' ||
      statusUpper === 'COMPLETED' ||
      statusUpper === 'SUCCESS';

    return {
      isActive,
      beneficiaryName:
        body.beneficiary_name_with_bank || body.registered_name || body.beneficiary_name || '',
      bankName: body.bank_name || cleanIfsc.slice(0, 4),
      branchName: body.branch_name,
      ifscCode: cleanIfsc,
      maskedAccountNumber: maskAccountNumber(cleanAcc),
      utr: body.utr || body.bank_reference_number || `DIGIOBAV${Date.now()}`,
      provider: this.providerName,
      providerRef: String(body.id || body.reference_id || `DIGIO_BAV_${Date.now()}`),
    };
  }

  async initiateOrVerifyReversePennyDrop(params: {
    employeeId: string;
    expectedHolderName?: string;
    upiVpa?: string;
  }): Promise<ReversePennyDropResult> {
    const res = await fetch(`${this.baseUrl}/client/verify/bank_account/reverse_penny_drop`, {
      method: 'POST',
      headers: this.authHeaders(),
      body: JSON.stringify({
        unique_request_id: `MB_RPD_${Date.now()}`,
        customer_identifier: params.upiVpa || params.employeeId,
        ...(params.expectedHolderName ? { beneficiary_name: params.expectedHolderName } : {}),
      }),
    });

    if (!res.ok) {
      const errBody = await res.text().catch(() => '');
      throw new BadGatewayException(
        `Digio Reverse Penny Drop error: HTTP ${res.status}${errBody ? ` — ${errBody.slice(0, 200)}` : ''}`,
      );
    }

    const body: any = await res.json();
    const statusUpper = String(body.status || '').toUpperCase();
    const isActive =
      body.verified === true || statusUpper === 'SUCCESS' || statusUpper === 'COMPLETED';
    const rawAcc = body.beneficiary_account_no || body.account_number;

    return {
      intentUrl: body.intent_url || body.upi_link || body.short_url || '',
      qrPayload: body.qr_payload || body.upi_link || body.intent_url || '',
      sessionId: String(body.id || body.session_id || `DIGIO_RPD_${Date.now()}`),
      isActive,
      beneficiaryName: body.beneficiary_name_with_bank || body.beneficiary_name,
      ifscCode: body.beneficiary_ifsc || body.ifsc,
      maskedAccountNumber: rawAcc ? maskAccountNumber(String(rawAcc)) : undefined,
      utr: body.utr || body.bank_reference_number,
      provider: this.providerName,
    };
  }
}
