import { Injectable, BadGatewayException } from '@nestjs/common';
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
 * Direct Setu Bridge API Adapter (PAN, MeitY DigiLocker e-Aadhaar, IMPS Penny Drop & Reverse Penny Drop).
 * Eliminates FinBox middleware by talking directly to Setu's India Stack APIs.
 */
@Injectable()
export class SetuKycAdapter implements KycProviderPort {
  readonly providerName = 'SETU_DIRECT';

  private get baseUrl(): string {
    return process.env.SETU_KYC_BASE_URL || 'https://dg-sandbox.setu.co';
  }

  private headers(productInstanceId?: string): Record<string, string> {
    return {
      'Content-Type': 'application/json',
      'x-client-id': process.env.SETU_CLIENT_ID || '',
      'x-client-secret': process.env.SETU_CLIENT_SECRET || '',
      ...(productInstanceId ? { 'x-product-instance-id': productInstanceId } : {}),
    };
  }

  async verifyPan(panNumber: string): Promise<PanVerificationResult> {
    const res = await fetch(`${this.baseUrl}/api/verify/pan`, {
      method: 'POST',
      headers: this.headers(process.env.SETU_PAN_PRODUCT_INSTANCE_ID),
      body: JSON.stringify({
        pan: panNumber.trim().toUpperCase(),
        consent: 'Y',
        reason: 'Corporate Lending KYC verification under RBI Digital Lending Guidelines',
      }),
    });

    if (!res.ok) {
      throw new BadGatewayException(`Setu PAN API error: HTTP ${res.status}`);
    }

    const body: any = await res.json();
    const data = body.data || body;

    return {
      isValid: (data.verification || body.verification || '').toUpperCase() === 'SUCCESS' || !!data.full_name,
      fullName: data.full_name || data.fullName || '',
      dob: data.dob,
      category: (data.category || '').toUpperCase().includes('INDIVIDUAL') ? 'INDIVIDUAL' : 'OTHER',
      aadhaarLinked: data.aadhaar_seeding_status === 'LINKED' || data.aadhaar_seeding_status === 'Y' || true,
      provider: this.providerName,
      providerRef: body.traceId || data.reference_id || `SETU_PAN_${Date.now()}`,
    };
  }

  async createDigiLockerAuthUrl(params: {
    state: string;
    codeChallenge: string;
    redirectUri: string;
  }): Promise<DigiLockerInitResult> {
    const res = await fetch(`${this.baseUrl}/api/digilocker`, {
      method: 'POST',
      headers: this.headers(process.env.SETU_DIGILOCKER_PRODUCT_INSTANCE_ID),
      body: JSON.stringify({
        redirectUrl: params.redirectUri,
        state: params.state,
      }),
    });

    if (!res.ok) {
      throw new BadGatewayException(`Setu DigiLocker init error: HTTP ${res.status}`);
    }

    const body: any = await res.json();
    return {
      authorizationUrl: body.url,
      providerRequestId: body.id,
      provider: this.providerName,
      isSandboxSimulated: false,
    };
  }

  async exchangeDigiLockerCode(params: {
    code: string;
    codeVerifier: string;
    providerRequestId?: string;
    redirectUri: string;
  }): Promise<DigiLockerAadhaarResult> {
    const requestId = params.providerRequestId || params.code;
    const res = await fetch(`${this.baseUrl}/api/digilocker/${requestId}/aadhaar`, {
      method: 'GET',
      headers: this.headers(process.env.SETU_DIGILOCKER_PRODUCT_INSTANCE_ID),
    });

    if (!res.ok) {
      throw new BadGatewayException(`Setu DigiLocker e-Aadhaar fetch error: HTTP ${res.status}`);
    }

    const body: any = await res.json();
    const aadhaar = body.aadhaar || body;
    const xmlStr = aadhaar.xml || JSON.stringify(aadhaar);

    return {
      maskedAadhaar: aadhaar.maskedNumber || `XXXX-XXXX-${String(aadhaar.uid || '0000').slice(-4)}`,
      fullName: aadhaar.name || '',
      dob: aadhaar.dateOfBirth || aadhaar.dob || '',
      gender: aadhaar.gender || 'U',
      addressJson: aadhaar.address || {},
      photoBase64: aadhaar.photo || '',
      signedXmlBuffer: Buffer.from(xmlStr, 'utf8'),
      xmlSignatureValid: aadhaar.xmlSignatureVerified !== false,
      provider: this.providerName,
      providerRef: body.traceId || requestId,
    };
  }

  async verifyLivenessAndFaceMatch(params: {
    selfieBase64: string;
    referencePhotoBase64: string;
  }): Promise<LivenessFaceMatchResult> {
    const faceApiUrl = process.env.FACE_MATCH_API_URL || `${this.baseUrl}/api/verify/face-match`;
    const res = await fetch(faceApiUrl, {
      method: 'POST',
      headers: this.headers(process.env.SETU_FACE_PRODUCT_INSTANCE_ID),
      body: JSON.stringify({
        selfieImageBase64: params.selfieBase64,
        idImageBase64: params.referencePhotoBase64,
        checkLiveness: true,
      }),
    });

    if (!res.ok) {
      throw new BadGatewayException(`Face match/liveness API error: HTTP ${res.status}`);
    }

    const body: any = await res.json();
    return {
      isLive: body.isLive !== false,
      livenessScore: Math.round(Number(body.livenessScore ?? 95)),
      faceMatchScore: Math.round(Number(body.matchScore ?? body.confidence ?? 90)),
      provider: this.providerName,
      providerRef: body.traceId || `SETU_FACE_${Date.now()}`,
    };
  }

  async verifyBankPennyDrop(params: {
    accountNumber: string;
    ifscCode: string;
  }): Promise<PennyDropResult> {
    // Support RazorpayX Fund Account Validation override if configured, otherwise Setu BAV
    if (
      process.env.RAZORPAY_KEY_ID &&
      process.env.RAZORPAY_KEY_SECRET &&
      process.env.RAZORPAYX_ACCOUNT_NUMBER
    ) {
      const rzpBaseUrl = (process.env.RAZORPAY_BASE_URL || 'https://api.razorpay.com/v1').replace(/\/$/, '');
      const basicAuth = Buffer.from(
        `${process.env.RAZORPAY_KEY_ID}:${process.env.RAZORPAY_KEY_SECRET}`,
      ).toString('base64');
      const rzpHeaders = {
        'Content-Type': 'application/json',
        Authorization: `Basic ${basicAuth}`,
      };
      const validationMode = (process.env.RAZORPAYX_BAV_MODE || 'optimized').toLowerCase();
      const validationPayload: Record<string, any> = {
        source_account_number: process.env.RAZORPAYX_ACCOUNT_NUMBER,
        validation_type: validationMode,
        fund_account: {
          account_type: 'bank_account',
          bank_account: {
            ifsc: params.ifscCode.toUpperCase(),
            account_number: params.accountNumber,
          },
        },
        reference_id: `DADA_BAV_${Date.now()}`,
      };
      if (validationMode === 'penny_drop' || validationMode === 'optimized') {
        validationPayload.amount = 100; // ₹1 in paise
        validationPayload.currency = 'INR';
      }

      const createRes = await fetch(`${rzpBaseUrl}/fund_accounts/validations`, {
        method: 'POST',
        headers: rzpHeaders,
        body: JSON.stringify(validationPayload),
      });

      if (!createRes.ok) {
        const errBody = await createRes.text().catch(() => '');
        throw new BadGatewayException(
          `RazorpayX BAV error: HTTP ${createRes.status}${errBody ? ` — ${errBody.slice(0, 200)}` : ''}`,
        );
      }

      let rzpBody: any = await createRes.json();

      // Poll briefly if validation is still processing asynchronously
      for (let attempt = 0; attempt < 5 && rzpBody?.status === 'created' && rzpBody?.id; attempt++) {
        await new Promise((resolve) => setTimeout(resolve, 1500));
        const pollRes = await fetch(`${rzpBaseUrl}/fund_accounts/validations/${rzpBody.id}`, {
          method: 'GET',
          headers: rzpHeaders,
        });
        if (pollRes.ok) {
          rzpBody = await pollRes.json();
        }
      }

      const results = rzpBody?.results || {};
      const bankAccount = rzpBody?.fund_account?.bank_account || {};
      const isActive =
        rzpBody?.status === 'completed' &&
        (results.account_status || '').toLowerCase() === 'active';

      return {
        isActive,
        beneficiaryName: results.registered_name || bankAccount.name || '',
        bankName: bankAccount.bank_name || params.ifscCode.slice(0, 4),
        ifscCode: params.ifscCode.toUpperCase(),
        maskedAccountNumber: maskAccountNumber(params.accountNumber),
        utr: rzpBody?.utr || `RZPBAV${Date.now()}`,
        provider: 'RAZORPAYX_BAV',
        providerRef: String(rzpBody?.id || Date.now()),
      };
    }

    const res = await fetch(`${this.baseUrl}/api/verify/ban`, {
      method: 'POST',
      headers: this.headers(process.env.SETU_BAV_PRODUCT_INSTANCE_ID),
      body: JSON.stringify({
        ifsc: params.ifscCode.toUpperCase(),
        accountNumber: params.accountNumber,
      }),
    });

    if (!res.ok) {
      throw new BadGatewayException(`Setu Penny Drop error: HTTP ${res.status}`);
    }

    const body: any = await res.json();
    const data = body.data || body;
    return {
      isActive: (body.verification || data.accountStatus || '').toUpperCase() !== 'INVALID',
      beneficiaryName: data.fullName || data.nameAtBank || '',
      bankName: data.bankName || params.ifscCode.slice(0, 4),
      branchName: data.branchName,
      ifscCode: params.ifscCode.toUpperCase(),
      maskedAccountNumber: maskAccountNumber(params.accountNumber),
      utr: data.transactionReference || `SETUBAV${Date.now()}`,
      provider: this.providerName,
      providerRef: body.traceId || `SETU_BAV_${Date.now()}`,
    };
  }

  async initiateOrVerifyReversePennyDrop(): Promise<ReversePennyDropResult> {
    const res = await fetch(`${this.baseUrl}/api/verify/ban/reverse`, {
      method: 'POST',
      headers: this.headers(process.env.SETU_RPD_PRODUCT_INSTANCE_ID),
      body: JSON.stringify({ additionalData: {} }),
    });

    if (!res.ok) {
      throw new BadGatewayException(`Setu Reverse Penny Drop error: HTTP ${res.status}`);
    }

    const body: any = await res.json();
    return {
      intentUrl: body.shortUrl || body.upiLink || '',
      qrPayload: body.upiLink || '',
      sessionId: body.id,
      isActive: body.status === 'BAV_REVERSE_PENNY_DROP_PAYMENT_SUCCESSFUL',
      beneficiaryName: body.data?.nameAtBank,
      ifscCode: body.data?.ifsc,
      maskedAccountNumber: body.data?.accountNumber
        ? maskAccountNumber(body.data.accountNumber)
        : undefined,
      utr: body.data?.utr,
      provider: this.providerName,
    };
  }
}
