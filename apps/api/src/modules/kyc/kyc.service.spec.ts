import * as fs from 'fs';
import * as path from 'path';
import { ForbiddenException } from '@nestjs/common';
import { KycController } from './kyc.controller';
import { BankVerificationMode, OnboardingStepStatus } from '@dada/contracts';
import { KycService } from './kyc.service';
import { KycVaultService } from './vault/kyc-vault.service';
import { SandboxKycAdapter } from './providers/sandbox-kyc.adapter';
import { SetuKycAdapter } from './providers/setu-kyc.adapter';
import { KarzaKycAdapter } from './providers/karza-kyc.adapter';
import { KycProviderRouterService } from './providers/kyc-provider-router.service';

describe('KycService — FinBox-Free Direct KYC & Encrypted Vault', () => {
  let service: KycService;
  let vault: KycVaultService;
  let mockPrisma: any;
  let mockNotifications: any;
  const testVaultDir = path.join(process.cwd(), '.kyc-vault-test');

  beforeEach(() => {
    process.env.KYC_PROVIDER_MODE = 'sandbox';
    process.env.KYC_VAULT_DRIVER = 'LOCAL_ENCRYPTED';
    process.env.KYC_VAULT_LOCAL_PATH = '.kyc-vault-test';

    let storedSession: any = null;
    const storedArtifacts: any[] = [];
    const identityHashes = new Map<string, string>();

    mockPrisma = {
      employee: {
        findUnique: jest.fn().mockImplementation(async () => ({
          id: 'emp-101',
          organizationId: 'org-1',
          firstName: 'Rajesh',
          lastName: 'Kumar',
          dateOfBirth: '1994-06-15',
          kycRecords: [],
          bankAccounts: [],
          onboardingSession: storedSession,
        })),
        update: jest.fn().mockResolvedValue({}),
      },
      employeeIdentityHash: {
        findUnique: jest.fn().mockImplementation(async ({ where }) => {
          const owner = identityHashes.get(where.panBlindIndex);
          return owner ? { employeeId: owner, panBlindIndex: where.panBlindIndex } : null;
        }),
        upsert: jest.fn().mockImplementation(async ({ where, create, update }) => {
          const panHash = update.panBlindIndex || create.panBlindIndex;
          if (panHash) identityHashes.set(panHash, where.employeeId);
          return {};
        }),
      },
      kycVaultArtifact: {
        create: jest.fn().mockImplementation(async ({ data }) => {
          const rec = { id: `art-${storedArtifacts.length + 1}`, createdAt: new Date(), ...data };
          storedArtifacts.push(rec);
          return rec;
        }),
        findFirst: jest.fn().mockImplementation(async ({ where }) => {
          return (
            [...storedArtifacts]
              .reverse()
              .find(
                (a) =>
                  a.employeeId === where.employeeId && a.artifactType === where.artifactType,
              ) || null
          );
        }),
        count: jest.fn().mockImplementation(async () => storedArtifacts.length),
      },
      kYCRecord: {
        create: jest.fn().mockResolvedValue({ id: 'kyc-rec-1', status: 'VERIFIED' }),
      },
      bankAccount: {
        create: jest.fn().mockImplementation(async ({ data }) => ({ id: 'bank-1', ...data })),
      },
      onboardingSession: {
        findUnique: jest.fn().mockImplementation(async () => storedSession),
        upsert: jest.fn().mockImplementation(async ({ create, update }) => {
          storedSession = storedSession
            ? { ...storedSession, ...update }
            : { id: 'sess-1', ...create };
          return storedSession;
        }),
        update: jest.fn().mockImplementation(async ({ data }) => {
          storedSession = { ...storedSession, ...data };
          return storedSession;
        }),
      },
      consentRecord: {
        create: jest.fn().mockResolvedValue({ id: 'consent-1' }),
      },
      auditEvent: {
        create: jest.fn().mockResolvedValue({ id: 'aud-1' }),
      },
    };

    vault = new KycVaultService(mockPrisma);
    const router = new KycProviderRouterService(
      new SandboxKycAdapter(),
      new SetuKycAdapter(),
      new KarzaKycAdapter(),
    );
    mockNotifications = {
      notifyEmployeeLoanStep: jest.fn().mockResolvedValue(undefined),
    };
    service = new KycService(mockPrisma, vault, router, mockNotifications);
  });

  afterAll(() => {
    fs.rmSync(testVaultDir, { recursive: true, force: true });
  });

  it('completes full 4-step PAN + DigiLocker OAuth + Selfie Liveness + Penny Drop flow and encrypts artifacts', async () => {
    // Step 0: Consent
    const consentRes = await service.captureConsent({
      userId: 'user-1',
      employeeId: 'emp-101',
      accepted: true,
      ipAddress: '127.0.0.1',
    });
    expect(consentRes.onboardingStatus).toBe(OnboardingStepStatus.PAN_PENDING);

    // Step 1: PAN Verification
    const panRes = await service.verifyPan('emp-101', 'ABCDE1234F');
    expect(panRes.maskedPan).toBe('ABXXXXX4F');
    expect(panRes.nameMatchScore).toBe(100);
    expect(panRes.onboardingStatus).toBe(OnboardingStepStatus.PAN_VERIFIED);

    // Unseal vaulted PAN token to confirm AES-256-GCM round-trip integrity
    const unsealedPan = JSON.parse(
      (await vault.unsealLatestArtifact('emp-101', 'PAN_TOKEN')).toString('utf8'),
    );
    expect(unsealedPan.pan).toBe('ABCDE1234F');

    // Step 2: DigiLocker OAuth 2.0 PKCE Init + Callback
    const dlInit = await service.initDigiLockerAadhaar('emp-101');
    expect(dlInit.state).toMatch(/^dl_/);
    expect(dlInit.sandboxSimulatedCode).toBeTruthy();

    const dlCallback = await service.exchangeDigiLockerCallback({
      employeeId: 'emp-101',
      code: dlInit.sandboxSimulatedCode!,
      state: dlInit.state,
    });
    expect(dlCallback.maskedAadhaar).toBe('XXXX-XXXX-9012');
    expect(dlCallback.xmlSignatureValid).toBe(true);
    expect(dlCallback.onboardingStatus).toBe(OnboardingStepStatus.AADHAAR_VERIFIED);

    // Step 3: Live Selfie Liveness & Biometric Match against Vaulted DigiLocker Photo
    const selfieRes = await service.verifySelfieLiveness(
      'emp-101',
      Buffer.from('LIVE_CAMERA_JPEG').toString('base64'),
    );
    expect(selfieRes.isLive).toBe(true);
    expect(selfieRes.onboardingStatus).toBe(OnboardingStepStatus.LIVENESS_VERIFIED);

    // Step 4: Salary Bank IMPS Penny Drop
    const bankRes = await service.verifyBankAccount(
      'emp-101',
      '50100234984589',
      'HDFC0000123',
      BankVerificationMode.IMPS_PENNY_DROP,
    );
    expect(bankRes.onboardingStatus).toBe(OnboardingStepStatus.KYC_VERIFIED);
    expect(bankRes.verifiedAccount?.accountNumber).toBe('XXXX-XXXX-4589');

    // Verify all vaulted artifacts enforce bounded TTL (expiresAt set)
    const createCalls = mockPrisma.kycVaultArtifact.create.mock.calls;
    expect(createCalls.length).toBeGreaterThanOrEqual(4);
    for (const call of createCalls) {
      expect(call[0].data.expiresAt).toBeInstanceOf(Date);
    }

    // Verify KYC_VERIFIED WhatsApp milestone notification fires once on transition
    expect(mockNotifications.notifyEmployeeLoanStep).toHaveBeenCalledTimes(1);
    expect(mockNotifications.notifyEmployeeLoanStep).toHaveBeenCalledWith(
      expect.objectContaining({
        employeeId: 'emp-101',
        stepLabel: 'KYC Verified',
        whatsappEvent: 'KYC_VERIFIED',
      }),
    );

    // Re-running bank verification when already KYC_VERIFIED should not duplicate WhatsApp notification
    mockNotifications.notifyEmployeeLoanStep.mockClear();
    await service.verifyBankAccount(
      'emp-101',
      '50100234984589',
      'HDFC0000123',
      BankVerificationMode.IMPS_PENNY_DROP,
    );
    expect(mockNotifications.notifyEmployeeLoanStep).not.toHaveBeenCalled();
  });

  it('blocks legacy simulated Aadhaar OTP endpoints in production and staging', async () => {
    const origEnv = process.env.NODE_ENV;
    process.env.NODE_ENV = 'production';
    try {
      await expect(service.sendAadhaarOtp('emp-101', '123456789012')).rejects.toThrow(
        ForbiddenException,
      );
      await expect(service.verifyAadhaarOtp('emp-101', '123456789012', '123456')).rejects.toThrow(
        ForbiddenException,
      );
    } finally {
      process.env.NODE_ENV = origEnv;
    }
  });

  it('prevents EMPLOYEE users from querying or modifying another employee KYC via KycController', async () => {
    const controller = new KycController(service);
    const empUser = { id: 'u-1', role: 'EMPLOYEE', employeeId: 'emp-101' };
    expect(() => controller.getSession(empUser, 'emp-999')).toThrow(ForbiddenException);
  });
});
