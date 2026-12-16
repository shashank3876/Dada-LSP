import { BadGatewayException } from '@nestjs/common';
import { DigioKycAdapter } from './digio-kyc.adapter';
import { KycProviderRouterService } from './kyc-provider-router.service';
import { SandboxKycAdapter } from './sandbox-kyc.adapter';
import { SetuKycAdapter } from './setu-kyc.adapter';
import { KarzaKycAdapter } from './karza-kyc.adapter';
import { MeriPehchaanDigiLockerAdapter } from './meripehchaan-digilocker.adapter';

describe('DigioKycAdapter & Router BAV Routing', () => {
  const originalFetch = global.fetch;
  const originalEnv = { ...process.env };

  beforeEach(() => {
    process.env.DIGIO_MODE = 'live';
    process.env.DIGIO_BAV_ENABLED = 'true';
    process.env.DIGIO_BASE_URL = 'https://ext.digio.in:444';
    process.env.DIGIO_CLIENT_ID = 'digio_test_id';
    process.env.DIGIO_CLIENT_SECRET = 'digio_test_secret';
    process.env.KYC_PROVIDER_MODE = 'sandbox';
  });

  afterEach(() => {
    global.fetch = originalFetch;
    process.env = { ...originalEnv };
    jest.restoreAllMocks();
  });

  it('calls Digio Penny Drop with Basic Auth and maps active bank details', async () => {
    const fetchMock = jest.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        id: 'BAV12345',
        verified: true,
        account_status: 'ACTIVE',
        beneficiary_name_with_bank: 'RAJESH KUMAR',
        bank_name: 'HDFC Bank',
        branch_name: 'Mumbai Main',
        utr: 'DIGIO99887766',
      }),
    });
    global.fetch = fetchMock as any;

    const adapter = new DigioKycAdapter();
    const res = await adapter.verifyBankPennyDrop({
      accountNumber: '50100234984589',
      ifscCode: 'hdfc0000123',
      expectedHolderName: 'Rajesh Kumar',
    });

    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe('https://ext.digio.in:444/client/verify/bank_account');
    expect(init.method).toBe('POST');
    const expectedBasic = Buffer.from('digio_test_id:digio_test_secret').toString('base64');
    expect(init.headers.Authorization).toBe(`Basic ${expectedBasic}`);

    expect(res.isActive).toBe(true);
    expect(res.provider).toBe('DIGIO_DIRECT');
    expect(res.beneficiaryName).toBe('RAJESH KUMAR');
    expect(res.ifscCode).toBe('HDFC0000123');
    expect(res.maskedAccountNumber).toBe('XXXX-XXXX-4589');
    expect(res.utr).toBe('DIGIO99887766');
    expect(res.providerRef).toBe('BAV12345');
  });

  it('calls Digio Reverse Penny Drop and maps UPI intent + status', async () => {
    const fetchMock = jest.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        id: 'RPD_9911',
        status: 'SUCCESS',
        verified: true,
        intent_url: 'upi://pay?pa=digio@icici&am=1.00',
        beneficiary_name_with_bank: 'RAJESH KUMAR',
        beneficiary_ifsc: 'HDFC0000123',
        beneficiary_account_no: '50100234984589',
        utr: 'UPIRPD12345',
      }),
    });
    global.fetch = fetchMock as any;

    const adapter = new DigioKycAdapter();
    const res = await adapter.initiateOrVerifyReversePennyDrop({
      employeeId: 'emp-101',
      expectedHolderName: 'Rajesh Kumar',
      upiVpa: 'rajesh@okhdfcbank',
    });

    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(fetchMock.mock.calls[0][0]).toBe(
      'https://ext.digio.in:444/client/verify/bank_account/reverse_penny_drop',
    );
    expect(res.isActive).toBe(true);
    expect(res.intentUrl).toBe('upi://pay?pa=digio@icici&am=1.00');
    expect(res.maskedAccountNumber).toBe('XXXX-XXXX-4589');
    expect(res.provider).toBe('DIGIO_DIRECT');
  });

  it('routes IMPS_PENNY_DROP & REVERSE_PENNY_DROP to Digio when DIGIO_MODE=live and falls back on error', async () => {
    const digioAdapter = new DigioKycAdapter();
    const sandboxAdapter = new SandboxKycAdapter();
    const router = new KycProviderRouterService(
      sandboxAdapter,
      new SetuKycAdapter(),
      new KarzaKycAdapter(),
      new MeriPehchaanDigiLockerAdapter(),
      digioAdapter,
    );

    const pennySpy = jest.spyOn(digioAdapter, 'verifyBankPennyDrop').mockResolvedValue({
      isActive: true,
      beneficiaryName: 'RAJESH KUMAR',
      bankName: 'HDFC',
      ifscCode: 'HDFC0000123',
      maskedAccountNumber: 'XXXX-XXXX-4589',
      utr: 'DIGIO_UTR_1',
      provider: 'DIGIO_DIRECT',
      providerRef: 'REF_1',
    });

    const bavRes = await router.executeWithFailover('IMPS_PENNY_DROP', (p) =>
      p.verifyBankPennyDrop({ accountNumber: '50100234984589', ifscCode: 'HDFC0000123' }),
    );
    expect(pennySpy).toHaveBeenCalledTimes(1);
    expect(bavRes.provider).toBe('DIGIO_DIRECT');

    // Verify failover to Sandbox when Digio fails while KYC_PROVIDER_MODE=sandbox
    jest
      .spyOn(digioAdapter, 'initiateOrVerifyReversePennyDrop')
      .mockRejectedValue(new BadGatewayException('Digio timeout'));
    const rpdRes = await router.executeWithFailover('REVERSE_PENNY_DROP', (p) =>
      p.initiateOrVerifyReversePennyDrop({ employeeId: 'emp-101' }),
    );
    expect(rpdRes.provider).toBe('SANDBOX_DIRECT_TSP');
  });
});
