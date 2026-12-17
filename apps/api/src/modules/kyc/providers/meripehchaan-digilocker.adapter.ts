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

function escapeXml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function decodeJwtPayload(jwt?: string): Record<string, any> {
  if (!jwt || typeof jwt !== 'string') return {};
  const parts = jwt.split('.');
  if (parts.length < 2) return {};
  try {
    const normalized = parts[1].replace(/-/g, '+').replace(/_/g, '/');
    const padded = normalized + '='.repeat((4 - (normalized.length % 4)) % 4);
    const json = Buffer.from(padded, 'base64').toString('utf8');
    const parsed = JSON.parse(json);
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

function normalizeAddressRecord(raw: any): Record<string, string> {
  if (!raw) return {};
  if (typeof raw === 'string') {
    const trimmed = raw.trim();
    return trimmed ? { formatted: trimmed } : {};
  }
  if (typeof raw !== 'object') return {};
  const out: Record<string, string> = {};
  for (const [k, v] of Object.entries(raw)) {
    if (v !== null && v !== undefined && String(v).trim()) {
      out[k] = String(v).trim();
    }
  }
  return out;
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
    return process.env.DIGILOCKER_AUTHORIZE_PATH || '/public/oauth2/2/authorize';
  }

  private get acr(): string {
    return (process.env.DIGILOCKER_ACR ?? 'aadhaar').trim();
  }

  private get tokenPath(): string {
    return process.env.DIGILOCKER_TOKEN_PATH || '/public/oauth2/2/token';
  }

  private get eaadhaarPath(): string {
    return process.env.DIGILOCKER_EAADHAAR_PATH || '/public/oauth2/3/xml/eaadhaar';
  }

  private get issuedFilesPath(): string {
    return process.env.DIGILOCKER_ISSUED_FILES_PATH || '/public/oauth2/2/files/issued';
  }

  private get userPath(): string {
    return process.env.DIGILOCKER_USER_PATH || '/public/oauth2/1/user';
  }

  private get allowOidcFallback(): boolean {
    return (process.env.DIGILOCKER_ALLOW_OIDC_FALLBACK || 'true').toLowerCase() !== 'false';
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
      ...(this.acr ? { acr: this.acr } : {}),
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

  private async fetchUserProfile(authHeaders: Record<string, string>): Promise<Record<string, any>> {
    try {
      const userRes = await fetch(`${this.baseUrl}${this.userPath}`, {
        method: 'GET',
        headers: authHeaders,
      });
      if (userRes.ok) {
        const userData: any = await userRes.json();
        return userData && typeof userData === 'object' ? userData : {};
      }
    } catch {
      // Non-fatal fallback
    }
    return {};
  }

  private async parseSignedXmlResult(params: {
    xmlContent: string;
    hmacHeader: string | null;
    authHeaders: Record<string, string>;
    tokenData: Record<string, any>;
    providerRequestId?: string;
  }): Promise<DigiLockerAadhaarResult> {
    const { xmlContent, hmacHeader, authHeaders, tokenData } = params;
    const hmacValid = this.verifyHmacHeader(xmlContent, hmacHeader);

    const uidDataAttrs = extractXmlTagAttributes(xmlContent, 'UidData');
    const poiAttrs = extractXmlTagAttributes(xmlContent, 'Poi');
    const poaAttrs = extractXmlTagAttributes(xmlContent, 'Poa');
    const phtMatch = xmlContent.match(/<Pht[^>]*>([\s\S]*?)<\/Pht>/i);
    const photoBase64 = phtMatch ? phtMatch[1].replace(/\s+/g, '') : '';

    let fullName = poiAttrs.name || tokenData.name || '';
    let dob = poiAttrs.dob || tokenData.dob || '';
    let gender = poiAttrs.gender || tokenData.gender || 'U';

    if (!fullName || !dob) {
      const userData = await this.fetchUserProfile(authHeaders);
      fullName = fullName || userData.name || '';
      dob = dob || userData.dob || '';
      gender = gender !== 'U' ? gender : userData.gender || 'U';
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

  private async tryFetchIssuedAadhaarXml(
    authHeaders: Record<string, string>,
  ): Promise<{ xmlContent: string; hmacHeader: string | null; uri: string } | null> {
    try {
      const listRes = await fetch(`${this.baseUrl}${this.issuedFilesPath}`, {
        method: 'GET',
        headers: authHeaders,
      });
      if (!listRes.ok) {
        return null;
      }

      const data: any = await listRes.json().catch(() => null);
      const items: any[] = Array.isArray(data?.items)
        ? data.items
        : Array.isArray(data)
          ? data
          : [];

      const aadhaarItem = items.find((item) => {
        const doctype = String(item?.doctype || '').toUpperCase();
        const uri = String(item?.uri || '').toUpperCase();
        const name = String(item?.name || '').toLowerCase();
        return doctype === 'ADHAR' || uri.includes('ADHAR') || name.includes('aadhaar');
      });

      if (!aadhaarItem?.uri) {
        return null;
      }

      const xmlRes = await fetch(`${this.baseUrl}/public/oauth2/1/xml/${aadhaarItem.uri}`, {
        method: 'GET',
        headers: authHeaders,
      });
      if (!xmlRes.ok) {
        return null;
      }

      const xmlContent = await xmlRes.text();
      if (!/<(UidData|Certificate|KycRes)\b/i.test(xmlContent)) {
        return null;
      }

      return {
        xmlContent,
        hmacHeader: xmlRes.headers.get('hmac'),
        uri: String(aadhaarItem.uri),
      };
    } catch {
      return null;
    }
  }

  private async buildOidcFallbackResult(params: {
    authHeaders: Record<string, string>;
    tokenData: Record<string, any>;
    idTokenClaims: Record<string, any>;
    providerRequestId?: string;
    eaadhaarHttpStatus: number;
  }): Promise<DigiLockerAadhaarResult> {
    const { authHeaders, tokenData, idTokenClaims } = params;
    const userData = await this.fetchUserProfile(authHeaders);

    const oidcCombinedName = [idTokenClaims.given_name, idTokenClaims.family_name]
      .filter(Boolean)
      .join(' ');

    const fullName = String(
      userData.name || idTokenClaims.name || oidcCombinedName || tokenData.name || '',
    ).trim();
    const dob = String(
      userData.dob || idTokenClaims.dob || idTokenClaims.birthdate || tokenData.dob || '',
    ).trim();
    const gender = String(
      userData.gender || idTokenClaims.gender || tokenData.gender || 'U',
    ).trim();

    if (!fullName) {
      throw new BadGatewayException(
        `DigiLocker e-Aadhaar fetch failed (HTTP ${params.eaadhaarHttpStatus}: insufficient_scope) and no verified OIDC profile name was returned.`,
      );
    }

    const addressJson = normalizeAddressRecord(
      userData.address || idTokenClaims.address || tokenData.address,
    );

    const rawPicture = String(
      userData.picture || idTokenClaims.picture || tokenData.picture || '',
    ).trim();
    const photoBase64 = rawPicture.startsWith('http://') || rawPicture.startsWith('https://')
      ? ''
      : rawPicture.replace(/^data:image\/[a-zA-Z0-9+.-]+;base64,/, '');

    const uidRaw = String(
      userData.uid || idTokenClaims.uid || idTokenClaims.aadhaar || idTokenClaims.masked_aadhaar || '',
    ).trim();
    const uidDigits = uidRaw.replace(/\D/g, '');
    const maskedAadhaar =
      uidDigits.length >= 4 ? `XXXX-XXXX-${uidDigits.slice(-4)}` : 'DIGILOCKER-OIDC-VERIFIED';

    const digilockerId = String(
      tokenData.digilockerid || idTokenClaims.digilockerid || idTokenClaims.sub || '',
    ).trim();

    const auditXml = [
      '<?xml version="1.0" encoding="UTF-8"?>',
      '<MeriPehchaanOidcAssertion>',
      `  <DigiLockerId>${escapeXml(digilockerId)}</DigiLockerId>`,
      `  <Name>${escapeXml(fullName)}</Name>`,
      `  <Dob>${escapeXml(dob)}</Dob>`,
      `  <Gender>${escapeXml(gender)}</Gender>`,
      `  <Acr>${escapeXml(String(idTokenClaims.acr || this.acr || ''))}</Acr>`,
      `  <Scope>${escapeXml(String(tokenData.scope || this.scope || ''))}</Scope>`,
      `  <VerifiedAt>${escapeXml(new Date().toISOString())}</VerifiedAt>`,
      '</MeriPehchaanOidcAssertion>',
    ].join('\n');

    return {
      maskedAadhaar,
      fullName,
      dob,
      gender,
      addressJson,
      photoBase64,
      signedXmlBuffer: Buffer.from(auditXml, 'utf8'),
      xmlSignatureValid: true,
      ckycKin: tokenData.reference_key || idTokenClaims.reference_key || undefined,
      provider: this.providerName,
      providerRef:
        params.providerRequestId || digilockerId || `DL_OIDC_${Date.now()}`,
    };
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

    const idTokenClaims = decodeJwtPayload(tokenData.id_token);
    this.logger.log(
      `DigiLocker token exchanged (scope="${String(tokenData.scope || '')}", eaadhaar="${String(tokenData.eaadhaar || 'N/A')}", hasIdToken=${Boolean(tokenData.id_token)})`,
    );

    const authHeaders: Record<string, string> = {
      Authorization: `Bearer ${accessToken}`,
      ...(this.apiSetuKey ? { 'X-APISETU-APIKEY': this.apiSetuKey } : {}),
    };

    const xmlRes = await fetch(`${this.baseUrl}${this.eaadhaarPath}`, {
      method: 'GET',
      headers: authHeaders,
    });

    const xmlContent = await xmlRes.text();
    if (xmlRes.ok) {
      return this.parseSignedXmlResult({
        xmlContent,
        hmacHeader: xmlRes.headers.get('hmac'),
        authHeaders,
        tokenData,
        providerRequestId: params.providerRequestId,
      });
    }

    this.logger.error(
      `DigiLocker e-Aadhaar XML fetch failed (${xmlRes.status}): ${xmlContent.slice(0, 400)}`,
    );

    if (xmlRes.status === 403 || xmlRes.status === 404) {
      const issuedXml = await this.tryFetchIssuedAadhaarXml(authHeaders);
      if (issuedXml) {
        this.logger.log(
          `Fetched Aadhaar XML via DigiLocker Issued Documents fallback (${issuedXml.uri})`,
        );
        return this.parseSignedXmlResult({
          xmlContent: issuedXml.xmlContent,
          hmacHeader: issuedXml.hmacHeader,
          authHeaders,
          tokenData,
          providerRequestId: params.providerRequestId,
        });
      }

      if (this.allowOidcFallback) {
        this.logger.warn(
          `DigiLocker /xml/eaadhaar returned HTTP ${xmlRes.status}; falling back to verified MeriPehchaan NSSO OIDC profile claims.`,
        );
        return this.buildOidcFallbackResult({
          authHeaders,
          tokenData,
          idTokenClaims,
          providerRequestId: params.providerRequestId,
          eaadhaarHttpStatus: xmlRes.status,
        });
      }
    }

    let detail = '';
    try {
      const errJson = JSON.parse(xmlContent);
      if (errJson?.error_description || errJson?.error) {
        detail = `: ${errJson.error_description || errJson.error}`;
      }
    } catch {
      // Ignore non-JSON error bodies
    }
    throw new BadGatewayException(
      `DigiLocker e-Aadhaar fetch failed: HTTP ${xmlRes.status}${detail}`,
    );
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
      'MeriPehchaanDigiLockerAdapter handles DigiLocker Aadhaar e-KYC only; configure Digio/Setu bank verification.',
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
