import * as crypto from 'crypto';
import { MeriPehchaanDigiLockerAdapter } from './meripehchaan-digilocker.adapter';
import { KycProviderRouterService } from './kyc-provider-router.service';
import { SandboxKycAdapter } from './sandbox-kyc.adapter';
import { SetuKycAdapter } from './setu-kyc.adapter';
import { KarzaKycAdapter } from './karza-kyc.adapter';

const SAMPLE_EAADHAAR_XML = `<?xml version="1.0" encoding="UTF-8"?>
<Certificate language="99">
  <CertificateData>
    <KycRes code="123" ts="2026-12-16T01:00:00+05:30">
      <UidData uid="xxxxxxxx9012">
        <Poi dob="15-06-1994" gender="M" name="Rajesh &amp; Kumar" />
        <Poa co="S/O Suresh Kumar" country="India" dist="Mumbai" house="402" lm="Near Metro" loc="Andheri West" pc="400053" state="Maharashtra" street="Link Road" vtc="Mumbai" />
        <Pht>/9j/4AAQSkZJRgABAQEASABI
AAD/2wBD</Pht>
      </UidData>
    </KycRes>
  </CertificateData>
  <Signature>
    <SignedInfo />
    <SignatureValue>MOCK_UIDAI_SIG</SignatureValue>
  </Signature>
</Certificate>`;

describe('MeriPehchaanDigiLockerAdapter', () => {
  let adapter: MeriPehchaanDigiLockerAdapter;
  const originalEnv = { ...process.env };
  const originalFetch = global.fetch;

  beforeEach(() => {
    process.env = {
      ...originalEnv,
      DIGILOCKER_MODE: 'live',
      DIGILOCKER_BASE_URL: 'https://digilocker.meripehchaan.gov.in',
      DIGILOCKER_CLIENT_ID: 'LJ468434A4',
      DIGILOCKER_CLIENT_SECRET: 'test_secret_12345',
      DIGILOCKER_SCOPE: 'openid files.issueddocs profile email address picture',
      API_SETU_API_KEY: 'test_api_setu_key',
    };
    adapter = new MeriPehchaanDigiLockerAdapter();
  });

  afterEach(() => {
    process.env = { ...originalEnv };
    global.fetch = originalFetch;
    jest.restoreAllMocks();
  });

  it('builds valid MeriPehchaan OAuth 2.0 + PKCE authorization URL', async () => {
    const res = await adapter.createDigiLockerAuthUrl({
      state: 'dl_state_123',
      codeChallenge: 'challenge_abc',
      redirectUri: 'https://www.dadaadvisoryservices.com/employee/kyc',
    });

    expect(res.provider).toBe('MERIPEHCHAAN_DIGILOCKER');
    expect(res.isSandboxSimulated).toBe(false);
    expect(res.providerRequestId).toBe('dl_state_123');

    const url = new URL(res.authorizationUrl);
    expect(`${url.origin}${url.pathname}`).toBe(
      'https://digilocker.meripehchaan.gov.in/public/oauth2/2/authorize',
    );
    expect(url.searchParams.get('response_type')).toBe('code');
    expect(url.searchParams.get('client_id')).toBe('LJ468434A4');
    expect(url.searchParams.get('redirect_uri')).toBe(
      'https://www.dadaadvisoryservices.com/employee/kyc',
    );
    expect(url.searchParams.get('state')).toBe('dl_state_123');
    expect(url.searchParams.get('code_challenge')).toBe('challenge_abc');
    expect(url.searchParams.get('code_challenge_method')).toBe('S256');
    expect(url.searchParams.get('acr')).toBe('aadhaar');
    expect(url.searchParams.get('scope')).toBe(
      'openid files.issueddocs profile email address picture',
    );
  });

  it('exchanges PKCE code, verifies HMAC header, and parses UIDAI signed e-Aadhaar XML', async () => {
    const validHmac = crypto
      .createHmac('sha256', 'test_secret_12345')
      .update(SAMPLE_EAADHAAR_XML, 'utf8')
      .digest('base64');

    const fetchMock = jest.fn(async (input: string | URL) => {
      const url = String(input);
      if (url.endsWith('/public/oauth2/2/token')) {
        return new Response(
          JSON.stringify({
            access_token: 'dl_access_tok_1',
            token_type: 'Bearer',
            expires_in: 3600,
            digilockerid: 'dl_user_999',
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        );
      }
      if (url.endsWith('/public/oauth2/3/xml/eaadhaar')) {
        return new Response(SAMPLE_EAADHAAR_XML, {
          status: 200,
          headers: { 'Content-Type': 'application/xml', hmac: validHmac },
        });
      }
      return new Response('Not found', { status: 404 });
    });
    global.fetch = fetchMock as any;

    const result = await adapter.exchangeDigiLockerCode({
      code: 'auth_code_xyz',
      codeVerifier: 'verifier_xyz',
      providerRequestId: 'dl_state_123',
      redirectUri: 'https://www.dadaadvisoryservices.com/employee/kyc',
    });

    expect(result.provider).toBe('MERIPEHCHAAN_DIGILOCKER');
    expect(result.maskedAadhaar).toBe('XXXX-XXXX-9012');
    expect(result.fullName).toBe('Rajesh & Kumar');
    expect(result.dob).toBe('15-06-1994');
    expect(result.gender).toBe('M');
    expect(result.photoBase64).toBe('/9j/4AAQSkZJRgABAQEASABIAAD/2wBD');
    expect(result.addressJson).toMatchObject({
      dist: 'Mumbai',
      state: 'Maharashtra',
      pc: '400053',
      country: 'India',
    });
    expect(result.xmlSignatureValid).toBe(true);
    expect(result.signedXmlBuffer.toString('utf8')).toContain('<UidData');

    expect(fetchMock).toHaveBeenCalledTimes(2);
    const [, tokenInit] = fetchMock.mock.calls[0] as any;
    expect(tokenInit.headers['X-APISETU-APIKEY']).toBe('test_api_setu_key');
    expect(String(tokenInit.body)).toContain('code_verifier=verifier_xyz');
  });

  it('marks xmlSignatureValid false when HMAC response header mismatches', async () => {
    const fetchMock = jest.fn(async (input: string | URL) => {
      const url = String(input);
      if (url.endsWith('/public/oauth2/2/token')) {
        return new Response(JSON.stringify({ access_token: 'dl_access_tok_2' }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      }
      return new Response(SAMPLE_EAADHAAR_XML, {
        status: 200,
        headers: { 'Content-Type': 'application/xml', hmac: 'tampered_hmac_value==' },
      });
    });
    global.fetch = fetchMock as any;

    const result = await adapter.exchangeDigiLockerCode({
      code: 'auth_code_xyz',
      codeVerifier: 'verifier_xyz',
      redirectUri: 'https://www.dadaadvisoryservices.com/employee/kyc',
    });

    expect(result.xmlSignatureValid).toBe(false);
  });

  it('falls back to /public/oauth2/1/token when /public/oauth2/2/token returns 404', async () => {
    const fetchMock = jest.fn(async (input: string | URL) => {
      const url = String(input);
      if (url.endsWith('/public/oauth2/2/token')) {
        return new Response('Not found', { status: 404 });
      }
      if (url.endsWith('/public/oauth2/1/token')) {
        return new Response(JSON.stringify({ access_token: 'dl_v1_token' }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      }
      return new Response(SAMPLE_EAADHAAR_XML, {
        status: 200,
        headers: { 'Content-Type': 'application/xml' },
      });
    });
    global.fetch = fetchMock as any;

    const result = await adapter.exchangeDigiLockerCode({
      code: 'auth_code_v1',
      codeVerifier: 'verifier_v1',
      redirectUri: 'https://www.dadaadvisoryservices.com/employee/kyc',
    });

    expect(result.fullName).toBe('Rajesh & Kumar');
    expect(result.xmlSignatureValid).toBe(true);
    expect(fetchMock.mock.calls.map((c) => String(c[0]))).toEqual([
      'https://digilocker.meripehchaan.gov.in/public/oauth2/2/token',
      'https://digilocker.meripehchaan.gov.in/public/oauth2/1/token',
      'https://digilocker.meripehchaan.gov.in/public/oauth2/3/xml/eaadhaar',
    ]);
  });

  it('routes DIGILOCKER_INIT to MeriPehchaan while keeping PAN_VERIFY in sandbox mode', async () => {
    process.env.KYC_PROVIDER_MODE = 'sandbox';
    process.env.DIGILOCKER_MODE = 'live';

    const router = new KycProviderRouterService(
      new SandboxKycAdapter(),
      new SetuKycAdapter(),
      new KarzaKycAdapter(),
      adapter,
    );

    const dlInit = await router.executeWithFailover('DIGILOCKER_INIT', (p) =>
      p.createDigiLockerAuthUrl({
        state: 'dl_router_1',
        codeChallenge: 'chal_1',
        redirectUri: 'https://www.dadaadvisoryservices.com/employee/kyc',
      }),
    );
    expect(dlInit.provider).toBe('MERIPEHCHAAN_DIGILOCKER');
    expect(dlInit.isSandboxSimulated).toBe(false);

    const panRes = await router.executeWithFailover('PAN_VERIFY', (p) =>
      p.verifyPan('ABCDE1234F', 'Rajesh Kumar'),
    );
    expect(panRes.provider).toBe('SANDBOX_DIRECT_TSP');
  });

  it('falls back to Issued Documents XML when /public/oauth2/3/xml/eaadhaar returns 403 insufficient_scope', async () => {
    const validHmac = crypto
      .createHmac('sha256', 'test_secret_12345')
      .update(SAMPLE_EAADHAAR_XML, 'utf8')
      .digest('base64');

    const fetchMock = jest.fn(async (input: string | URL) => {
      const url = String(input);
      if (url.endsWith('/public/oauth2/2/token')) {
        return new Response(
          JSON.stringify({
            access_token: 'dl_access_tok_issued',
            scope: 'openid files.issueddocs',
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        );
      }
      if (url.endsWith('/public/oauth2/3/xml/eaadhaar')) {
        return new Response(
          JSON.stringify({
            error: 'insufficient_scope',
            error_description: 'The request requires higher privileges than provided by the access token',
          }),
          { status: 403, headers: { 'Content-Type': 'application/json' } },
        );
      }
      if (url.endsWith('/public/oauth2/2/files/issued')) {
        return new Response(
          JSON.stringify({
            items: [
              { name: 'PAN Verification Record', doctype: 'PANCR', uri: 'in.gov.pan-PANCR-1' },
              { name: 'Aadhaar Card', doctype: 'ADHAR', uri: 'in.gov.uidai-ADHAR-999' },
            ],
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        );
      }
      if (url.endsWith('/public/oauth2/1/xml/in.gov.uidai-ADHAR-999')) {
        return new Response(SAMPLE_EAADHAAR_XML, {
          status: 200,
          headers: { 'Content-Type': 'application/xml', hmac: validHmac },
        });
      }
      return new Response('Not found', { status: 404 });
    });
    global.fetch = fetchMock as any;

    const result = await adapter.exchangeDigiLockerCode({
      code: 'auth_code_issued',
      codeVerifier: 'verifier_issued',
      redirectUri: 'https://www.dadaadvisoryservices.com/employee/kyc',
    });

    expect(result.maskedAadhaar).toBe('XXXX-XXXX-9012');
    expect(result.fullName).toBe('Rajesh & Kumar');
    expect(result.xmlSignatureValid).toBe(true);
    expect(fetchMock.mock.calls.map((c) => String(c[0]))).toEqual([
      'https://digilocker.meripehchaan.gov.in/public/oauth2/2/token',
      'https://digilocker.meripehchaan.gov.in/public/oauth2/3/xml/eaadhaar',
      'https://digilocker.meripehchaan.gov.in/public/oauth2/2/files/issued',
      'https://digilocker.meripehchaan.gov.in/public/oauth2/1/xml/in.gov.uidai-ADHAR-999',
    ]);
  });

  it('falls back to MeriPehchaan NSSO OIDC claims when /xml/eaadhaar returns 403 and Issued Documents has only PAN/DL', async () => {
    const idPayload = Buffer.from(
      JSON.stringify({
        sub: 'dl-sub-123',
        name: 'Shashank Gusain',
        dob: '15-06-1994',
        gender: 'M',
        acr: 'aadhaar',
        address: {
          house: '402',
          dist: 'Mumbai',
          state: 'Maharashtra',
          pc: '400053',
        },
      }),
    ).toString('base64url');
    const mockIdToken = `eyJhbGciOiJSUzI1NiJ9.${idPayload}.sig`;

    const fetchMock = jest.fn(async (input: string | URL) => {
      const url = String(input);
      if (url.endsWith('/public/oauth2/2/token')) {
        return new Response(
          JSON.stringify({
            access_token: 'dl_access_tok_oidc',
            id_token: mockIdToken,
            digilockerid: 'dl-user-oidc-1',
            scope: 'openid files.issueddocs profile email address picture',
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        );
      }
      if (url.endsWith('/public/oauth2/3/xml/eaadhaar')) {
        return new Response(
          JSON.stringify({
            error: 'insufficient_scope',
            error_description: 'The request requires higher privileges than provided by the access token',
          }),
          { status: 403, headers: { 'Content-Type': 'application/json' } },
        );
      }
      if (url.endsWith('/public/oauth2/2/files/issued')) {
        return new Response(
          JSON.stringify({
            items: [{ name: 'PAN Verification Record', doctype: 'PANCR', uri: 'in.gov.pan-PANCR-1' }],
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        );
      }
      if (url.endsWith('/public/oauth2/1/user')) {
        return new Response(
          JSON.stringify({
            digilockerid: 'dl-user-oidc-1',
            name: 'Shashank Gusain',
            dob: '15061994',
            gender: 'M',
            picture: 'data:image/jpeg;base64,/9j/4AAQSkZJRg==',
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        );
      }
      return new Response('Not found', { status: 404 });
    });
    global.fetch = fetchMock as any;

    const result = await adapter.exchangeDigiLockerCode({
      code: 'auth_code_oidc',
      codeVerifier: 'verifier_oidc',
      redirectUri: 'https://www.dadaadvisoryservices.com/employee/kyc',
    });

    expect(result.fullName).toBe('Shashank Gusain');
    expect(result.dob).toBe('15061994');
    expect(result.gender).toBe('M');
    expect(result.maskedAadhaar).toBe('DIGILOCKER-OIDC-VERIFIED');
    expect(result.photoBase64).toBe('/9j/4AAQSkZJRg==');
    expect(result.addressJson).toEqual({
      house: '402',
      dist: 'Mumbai',
      state: 'Maharashtra',
      pc: '400053',
    });
    expect(result.xmlSignatureValid).toBe(true);
    expect(result.signedXmlBuffer.toString('utf8')).toContain('<MeriPehchaanOidcAssertion>');
  });

  it('throws BadGatewayException on 403 insufficient_scope when DIGILOCKER_ALLOW_OIDC_FALLBACK=false', async () => {
    process.env.DIGILOCKER_ALLOW_OIDC_FALLBACK = 'false';

    const fetchMock = jest.fn(async (input: string | URL) => {
      const url = String(input);
      if (url.endsWith('/public/oauth2/2/token')) {
        return new Response(JSON.stringify({ access_token: 'dl_access_tok_strict' }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      }
      if (url.endsWith('/public/oauth2/3/xml/eaadhaar')) {
        return new Response(
          JSON.stringify({
            error: 'insufficient_scope',
            error_description: 'The request requires higher privileges than provided by the access token',
          }),
          { status: 403, headers: { 'Content-Type': 'application/json' } },
        );
      }
      return new Response('Not found', { status: 404 });
    });
    global.fetch = fetchMock as any;

    await expect(
      adapter.exchangeDigiLockerCode({
        code: 'auth_code_strict',
        codeVerifier: 'verifier_strict',
        redirectUri: 'https://www.dadaadvisoryservices.com/employee/kyc',
      }),
    ).rejects.toThrow('DigiLocker e-Aadhaar fetch failed: HTTP 403');
  });
});
