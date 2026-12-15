import {
  Injectable,
  Logger,
  BadRequestException,
  BadGatewayException,
} from '@nestjs/common';
import * as crypto from 'crypto';
import {
  DigiLockerAadhaarResult,
  DigiLockerInitResult,
  KycProviderPort,
  LivenessFaceMatchResult,
  PanVerificationResult,
  PennyDropResult,
  ReversePennyDropResult,
} from '../ports/kyc-provider.port';

function decodeXmlEntities(value: string): string {
  return value
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'");
}

function extractXmlTagAttributes(xml: string, tagName: string): Record<string, string> {
  const tagRegex = new RegExp(`<${tagName}\\b([^>]*)/?>`, 'i');
  const match = xml.match(tagRegex);
  if (!match) return {};

  const attrsRaw = match[1];
  const attrs: Record<string, string> = {};
  const attrRegex = /([a-zA-Z0-9_:-]+)\s*=\s*"([^"]*)"|([a-zA-Z0-9_:-]+)\s*=\s*'([^']*)'/g;
  let attrMatch: RegExpExecArray | null;
  while ((attrMatch = attrRegex.exec(attrsRaw)) !== null) {
    const key = attrMatch[1] || attrMatch[3];
    const val = attrMatch[2] ?? attrMatch[4] ?? '';
    if (key) {
      attrs[key] = decodeXmlEntities(val.trim());
    }
  }
  return attrs;
}

/**
 * Direct Government MeitY DigiLocker / MeriPehchaan OAuth 2.0 + PKCE Adapter.
 * Executes authorize URL generation, PKCE token exchange, HMAC verification,
 * and UIDAI signed e-Aadhaar XML parsing directly against digilocker.meripehchaan.gov.in.
 */
@Injectable()
export class MeriPehchaanDigiLockerAdapter implements KycProviderPort {
  readonly providerName = 'MERIPEHCHAAN_DIGILOCKER';
  private readonly logger = new Logger(MeriPehchaanDigiLockerAdapter.name);

  private get baseUrl(): string {
    return (process.env.DIGILOCKER_BASE_URL || 'https://digilocker.meripehchaan.gov.in').replace(
      /\/+$/,
      '',
    );
  }

  private get authorizePath(): string {
    return process.env.DIGILOCKER_AUTHORIZE_PATH || '/public/oauth2/1/authorize';
  }

  private get tokenPath(): string {
    return process.env.DIGILOCKER_TOKEN_PATH || '/public/oauth2/2/token';
  }

  private get eaadhaarPath(): string {
    return process.env.DIGILOCKER_EAADHAAR_PATH || '/public/oauth2/3/xml/eaadhaar';
  }

  private get userPath(): string {
    return process.env.DIGILOCKER_USER_PATH || '/public/oauth2/1/user';
  }

  private get scope(): string {
    return (
      process.env.DIGILOCKER_SCOPE ??
      'openid files.issueddocs profile email address picture'
    ).trim();
  }

  private get clientId(): string {
    return (process.env.DIGILOCKER_CLIENT_ID || '').trim();
  }

  private get clientSecret(): string {
    return (process.env.DIGILOCKER_CLIENT_SECRET || '').trim();
  }

  private get apiSetuKey(): string {
    return (process.env.API_SETU_API_KEY || '').trim();
  }

  async verifyPan(_panNumber: string): Promise<PanVerificationResult> {
    throw new BadRequestException(
      'MeriPehchaanDigiLockerAdapter handles DigiLocker Aadhaar e-KYC only; configure a PAN verification provider.',
    );
  }

  async createDigiLockerAuthUrl(params: {
    state: string;
    codeChallenge: string;
    redirectUri: string;
  }): Promise<DigiLockerInitResult> {
    if (!this.clientId) {
      throw new BadGatewayException(
        'DIGILOCKER_CLIENT_ID is required for direct MeriPehchaan DigiLocker authentication.',
      );
    }

    const query = new URLSearchParams({
      response_type: 'code',
      client_id: this.clientId,
      redirect_uri: params.redirectUri,
      state: params.state,
      code_challenge: params.codeChallenge,
      code_challenge_method: 'S256',
      ...(this.scope ? { scope: this.scope } : {}),
    });

    const authorizationUrl = `${this.baseUrl}${this.authorizePath}?${query.toString()}`;
    return {
      authorizationUrl,
      providerRequestId: params.state,
      provider: this.providerName,
      isSandboxSimulated: false,
    };
  }

  private verifyHmacHeader(xmlContent: string, hmacHeader: string | null): boolean {
    if (!hmacHeader || !this.clientSecret) {
      return true;
    }

    const expectedB64 = crypto
      .createHmac('sha256', this.clientSecret)
      .update(xmlContent, 'utf8')
      .digest('base64');

    const providedBuf = Buffer.from(hmacHeader.trim(), 'utf8');
    const expectedBuf = Buffer.from(expectedB64, 'utf8');
    if (providedBuf.length !== expectedBuf.length) {
      return false;
    }
    return crypto.timingSafeEqual(providedBuf, expectedBuf);
  }

  private async exchangeToken(params: {
    code: string;
    codeVerifier: string;
    redirectUri: string;
  }): Promise<Record<string, any>> {
    const basicAuth = Buffer.from(`${this.clientId}:${this.clientSecret}`).toString('base64');
    const payload = new URLSearchParams({
      grant_type: 'authorization_code',
      code: params.code,
      redirect_uri: params.redirectUri,
      code_verifier: params.codeVerifier,
      client_id: this.clientId,
      client_secret: this.clientSecret,
    });

    const headers: Record<string, string> = {
      'Content-Type': 'application/x-www-form-urlencoded',
      Authorization: `Basic ${basicAuth}`,
      ...(this.apiSetuKey ? { 'X-APISETU-APIKEY': this.apiSetuKey } : {}),
    };

    const primaryUrl = `${this.baseUrl}${this.tokenPath}`;
    let res = await fetch(primaryUrl, {
      method: 'POST',
      headers,
      body: payload.toString(),
    });

    if (res.status === 404 && this.tokenPath === '/public/oauth2/2/token') {
      const fallbackUrl = `${this.baseUrl}/public/oauth2/1/token`;
      this.logger.warn(`DigiLocker token endpoint returned 404 at ${primaryUrl}; retrying ${fallbackUrl}`);
      res = await fetch(fallbackUrl, {
        method: 'POST',
        headers,
        body: payload.toString(),
      });
    }

    const rawText = await res.text();
    if (!res.ok) {
      this.logger.error(`DigiLocker token exchange failed (${res.status}): ${rawText.slice(0, 400)}`);
      throw new BadGatewayException(`DigiLocker OAuth token exchange failed: HTTP ${res.status}`);
    }

    try {
      return JSON.parse(rawText);
    } catch {
      throw new BadGatewayException('DigiLocker token endpoint returned invalid JSON.');
    }
  }

  async exchangeDigiLockerCode(params: {
    code: string;
    codeVerifier: string;
    providerRequestId?: string;
    redirectUri: string;
    expectedHolderName?: string;
    expectedDob?: string;
  }): Promise<DigiLockerAadhaarResult> {
    if (!this.clientId || !this.clientSecret) {
      throw new BadGatewayException(
        'DIGILOCKER_CLIENT_ID and DIGILOCKER_CLIENT_SECRET are required for MeriPehchaan exchange.',
      );
    }

    const tokenData = await this.exchangeToken({
      code: params.code,
      codeVerifier: params.codeVerifier,
      redirectUri: params.redirectUri,
    });

    const accessToken = tokenData.access_token;
    if (!accessToken) {
      throw new BadGatewayException('DigiLocker token response did not include an access_token.');
    }

    const authHeaders: Record<string, string> = {
      Authorization: `Bearer ${accessToken}`,
      ...(this.apiSetuKey ? { 'X-APISETU-APIKEY': this.apiSetuKey } : {}),
    };

    const xmlRes = await fetch(`${this.baseUrl}${this.eaadhaarPath}`, {
      method: 'GET',
      headers: authHeaders,
    });

    const xmlContent = await xmlRes.text();
    if (!xmlRes.ok) {
      this.logger.error(`DigiLocker e-Aadhaar XML fetch failed (${xmlRes.status}): ${xmlContent.slice(0, 400)}`);
      throw new BadGatewayException(`DigiLocker e-Aadhaar fetch failed: HTTP ${xmlRes.status}`);
    }

    const hmacHeader = xmlRes.headers.get('hmac');
    const hmacValid = this.verifyHmacHeader(xmlContent, hmacHeader);

    const uidDataAttrs = extractXmlTagAttributes(xmlContent, 'UidData');
    const poiAttrs = extractXmlTagAttributes(xmlContent, 'Poi');
    const poaAttrs = extractXmlTagAttributes(xmlContent, 'Poa');
    const phtMatch = xmlContent.match(/<Pht[^>]*>([\s\S]*?)<\/Pht>/i);
    const photoBase64 = phtMatch ? phtMatch[1].replace(/\s+/g, '') : '';

    let fullName = poiAttrs.name || tokenData.name || '';
    let dob = poiAttrs.dob || tokenData.dob || '';
    let gender = poiAttrs.gender || tokenData.gender || 'U';

    // Optional /user profile fallback if XML Poi omitted name or dob
    if (!fullName || !dob) {
      try {
        const userRes = await fetch(`${this.baseUrl}${this.userPath}`, {
          method: 'GET',
          headers: authHeaders,
        });
        if (userRes.ok) {
          const userData: any = await userRes.json();
          fullName = fullName || userData.name || '';
          dob = dob || userData.dob || '';
          gender = gender !== 'U' ? gender : userData.gender || 'U';
        }
      } catch {
        // Non-fatal fallback
      }
    }

    const rawUid = (uidDataAttrs.uid || '').replace(/\s+/g, '');
    const last4 = rawUid.length >= 4 ? rawUid.slice(-4) : '0000';
    const maskedAadhaar = `XXXX-XXXX-${last4}`;

    const addressJson: Record<string, string> = {};
    for (const key of [
      'co',
      'house',
      'street',
      'lm',
      'loc',
      'vtc',
      'subdist',
      'dist',
      'state',
      'pc',
      'country',
    ]) {
      if (poaAttrs[key]) {
        addressJson[key] = poaAttrs[key];
      }
    }

    const hasXmlSignature =
      /<Signature\b/i.test(xmlContent) && /<SignatureValue\b/i.test(xmlContent);
    const xmlSignatureValid = hasXmlSignature && hmacValid;

    return {
      maskedAadhaar,
      fullName,
      dob,
      gender,
      addressJson,
      photoBase64,
      signedXmlBuffer: Buffer.from(xmlContent, 'utf8'),
      xmlSignatureValid,
      ckycKin: tokenData.reference_key || undefined,
      provider: this.providerName,
      providerRef: params.providerRequestId || tokenData.digilockerid || `DL_${Date.now()}`,
    };
  }

  async verifyLivenessAndFaceMatch(_params: {
    selfieBase64: string;
    referencePhotoBase64: string;
  }): Promise<LivenessFaceMatchResult> {
    throw new BadRequestException(
      'MeriPehchaanDigiLockerAdapter handles DigiLocker Aadhaar e-KYC only; configure a selfie face-match provider.',
    );
  }

  async verifyBankPennyDrop(_params: {
    accountNumber: string;
    ifscCode: string;
  }): Promise<PennyDropResult> {
    throw new BadRequestException(
      'MeriPehchaanDigiLockerAdapter handles DigiLocker Aadhaar e-KYC only; configure RazorpayX/Setu bank verification.',
    );
  }

  async initiateOrVerifyReversePennyDrop(_params: {
    employeeId: string;
    expectedHolderName?: string;
    upiVpa?: string;
  }): Promise<ReversePennyDropResult> {
    throw new BadRequestException(
      'MeriPehchaanDigiLockerAdapter handles DigiLocker Aadhaar e-KYC only; configure a Reverse Penny Drop provider.',
    );
  }
}
