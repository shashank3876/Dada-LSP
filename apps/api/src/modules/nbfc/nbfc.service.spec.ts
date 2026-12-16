import { NbfcService } from './nbfc.service';
import { PrismaService } from '../../common/prisma.service';
import { ApplicationStatus } from '@dada/contracts';
import { UnauthorizedException, ForbiddenException } from '@nestjs/common';
import * as crypto from 'crypto';

describe('NbfcService - Webhook Security, Replay Windows & Idempotency', () => {
  let service: NbfcService;
  let mockPrisma: any;
  const mockSecret = 'test_webhook_secret_key_12345';

  beforeEach(() => {
    mockPrisma = {
      $transaction: jest.fn().mockImplementation((cb) => cb(mockPrisma)),
      idempotencyRecord: {
        findUnique: jest.fn(),
        create: jest.fn(),
      },
      webhookEvent: {
        findUnique: jest.fn(),
        create: jest.fn(),
        update: jest.fn(),
      },
      loanApplication: {
        findUnique: jest.fn(),
        update: jest.fn(),
      },
      loan: {
        create: jest.fn(),
      },
      repaymentSchedule: {
        create: jest.fn(),
      },
      nBFCPartner: {
        findFirst: jest.fn().mockResolvedValue({
          id: 'nbfc-1',
          code: 'INCRED_FINANCE',
          webhookSecret: mockSecret,
        }),
      },
    };

    service = new NbfcService(mockPrisma as PrismaService);
  });

  it('rejects external webhook when signature is missing', async () => {
    const payload = {
      eventId: 'EVT_NO_SIG',
      source: 'INCRED_FINANCE',
      eventType: 'APPLICATION_APPROVED',
      applicationId: 'app-1',
      timestamp: new Date().toISOString(),
    };

    await expect(service.processWebhook(payload)).rejects.toThrow(UnauthorizedException);
    await expect(service.processWebhook(payload)).rejects.toThrow('Missing NBFC webhook signature header');
  });

  it('rejects external webhook when timestamp is missing', async () => {
    const payload = {
      eventId: 'EVT_NO_TS',
      source: 'INCRED_FINANCE',
      eventType: 'APPLICATION_APPROVED',
      applicationId: 'app-1',
    };

    await expect(service.processWebhook(payload, 'some-sig')).rejects.toThrow(UnauthorizedException);
    await expect(service.processWebhook(payload, 'some-sig')).rejects.toThrow('Missing required timestamp');
  });

  it('rejects external webhook when timestamp is outside replay window (> 5 minutes old)', async () => {
    const tenMinutesAgo = new Date(Date.now() - 10 * 60 * 1000).toISOString();
    const payload = {
      eventId: 'EVT_OLD_TS',
      source: 'INCRED_FINANCE',
      eventType: 'APPLICATION_APPROVED',
      applicationId: 'app-1',
      timestamp: tenMinutesAgo,
    };

    await expect(service.processWebhook(payload, 'some-sig')).rejects.toThrow(UnauthorizedException);
    await expect(service.processWebhook(payload, 'some-sig')).rejects.toThrow(
      'Webhook timestamp outside acceptable replay window (±5 minutes)',
    );
  });

  it('rejects external webhook when HMAC signature is invalid or tampered', async () => {
    const payload = {
      eventId: 'EVT_BAD_SIG',
      source: 'INCRED_FINANCE',
      eventType: 'APPLICATION_APPROVED',
      applicationId: 'app-1',
      timestamp: new Date().toISOString(),
    };

    const invalidSignature = 'deadbeef1234567890abcdef1234567890abcdef1234567890abcdef12345678';
    await expect(service.processWebhook(payload, invalidSignature)).rejects.toThrow(UnauthorizedException);
    await expect(service.processWebhook(payload, invalidSignature)).rejects.toThrow('Invalid NBFC webhook HMAC signature');
  });

  it('accepts external webhook with valid HMAC-SHA256 signature and timestamp', async () => {
    mockPrisma.idempotencyRecord.findUnique.mockResolvedValue(null);
    mockPrisma.webhookEvent.findUnique.mockResolvedValue(null);
    mockPrisma.webhookEvent.create.mockResolvedValue({ id: 'wh-1' });
    mockPrisma.loanApplication.findUnique.mockResolvedValue({
      id: 'app-1',
      status: ApplicationStatus.SENT_TO_NBFC,
      requestedAmountPaise: 5000000,
    });

    const payload = {
      eventId: 'EVT_VALID_SIG',
      source: 'INCRED_FINANCE',
      eventType: 'APPLICATION_APPROVED',
      applicationId: 'app-1',
      timestamp: new Date().toISOString(),
    };

    const rawPayload = JSON.stringify(payload);
    const validSignature = crypto
      .createHmac('sha256', mockSecret)
      .update(rawPayload)
      .digest('hex');

    const result = await service.processWebhook(payload, validSignature, rawPayload);
    expect(result.status).toBe('PROCESSED');
    expect(mockPrisma.loanApplication.update).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: 'app-1' },
        data: expect.objectContaining({
          status: ApplicationStatus.APPROVED,
        }),
      }),
    );
  });

  it('safely ignores out-of-order event and does not regress advanced loan state', async () => {
    mockPrisma.idempotencyRecord.findUnique.mockResolvedValue(null);
    mockPrisma.webhookEvent.findUnique.mockResolvedValue(null);
    mockPrisma.webhookEvent.create.mockResolvedValue({ id: 'wh-late' });

    // Application has already progressed to ESIGN_PENDING
    mockPrisma.loanApplication.findUnique.mockResolvedValue({
      id: 'app-advanced',
      status: ApplicationStatus.ESIGN_PENDING,
      requestedAmountPaise: 5000000,
    });

    const payload = {
      eventId: 'EVT_LATE_APPROVED',
      source: 'INCRED_FINANCE',
      eventType: 'APPLICATION_APPROVED',
      applicationId: 'app-advanced',
      timestamp: new Date().toISOString(),
    };

    const validSignature = crypto
      .createHmac('sha256', mockSecret)
      .update(JSON.stringify(payload))
      .digest('hex');

    const result = await service.processWebhook(payload, validSignature);
    expect(result.status).toBe('OUT_OF_ORDER_IGNORED');
    expect(result.message).toContain('supersedes incoming event APPLICATION_APPROVED');
    // Ensure application status was NOT regressed to APPROVED!
    expect(mockPrisma.loanApplication.update).not.toHaveBeenCalled();
  });

  it('skips duplicate webhook events based on idempotency key', async () => {
    mockPrisma.idempotencyRecord.findUnique.mockResolvedValue({
      id: 'idem-1',
      key: 'EVT_ALREADY_PROCESSED',
    });

    const payload = {
      eventId: 'EVT_ALREADY_PROCESSED',
      source: 'INCRED_FINANCE',
      eventType: 'APPLICATION_APPROVED',
      applicationId: 'app-1',
      isSimulated: true,
    };

    const result = await service.processWebhook(payload);
    expect(result.status).toBe('IDEMPOTENT_IGNORED');
    expect(mockPrisma.webhookEvent.create).not.toHaveBeenCalled();
    expect(mockPrisma.loanApplication.update).not.toHaveBeenCalled();
  });

  it('prevents duplicate disbursement when loan already exists', async () => {
    mockPrisma.idempotencyRecord.findUnique.mockResolvedValue(null);
    mockPrisma.webhookEvent.findUnique.mockResolvedValue(null);
    mockPrisma.webhookEvent.create.mockResolvedValue({ id: 'wh-dup' });
    mockPrisma.loanApplication.findUnique.mockResolvedValue({
      id: 'app-already-disbursed',
      status: ApplicationStatus.DISBURSED,
      loan: { id: 'existing-loan-1' },
    });

    const payload = {
      eventId: 'EVT_DUP_DISBURSE',
      source: 'INCRED_FINANCE',
      eventType: 'DISBURSEMENT_CONFIRMED',
      applicationId: 'app-already-disbursed',
      isSimulated: true,
    };

    const result = await service.processWebhook(payload);
    expect(result.status).toBe('DUPLICATE_IGNORED');
    expect(mockPrisma.loan.create).not.toHaveBeenCalled();
  });

  it('blocks NBFC simulator in production environment', async () => {
    const originalEnv = process.env.NODE_ENV;
    process.env.NODE_ENV = 'production';

    try {
      await expect(
        service.simulateAction({
          applicationId: 'app-1',
          action: 'APPROVE',
        }),
      ).rejects.toThrow(ForbiddenException);
    } finally {
      process.env.NODE_ENV = originalEnv;
    }
  });

  describe('InCred Webhook IP Allowlisting & Token Fallback', () => {
    const sampleIncredPayload = {
      APPLICATION_ID: 'INCRED-APP-1001',
      PARTNER_REFERENCE: 'MBAPP1001',
      EVENT: 'STATUS_UPDATE',
      STATUS: 'IN_PROGRESS',
      TIMESTAMP: 1765281600000,
    };

    beforeEach(() => {
      mockPrisma.idempotencyRecord.findUnique.mockResolvedValue(null);
      mockPrisma.webhookEvent.findUnique.mockResolvedValue(null);
      mockPrisma.webhookEvent.create.mockResolvedValue({ id: 'wh-incred-1' });
      mockPrisma.loanApplication.findFirst = jest.fn().mockResolvedValue({
        id: 'app-incred-1',
        applicationNumber: 'MBAPP1001',
        status: ApplicationStatus.SENT_TO_NBFC,
        requestedAmountPaise: 5000000,
        payrollLoanDetails: null,
        loan: null,
      });
      mockPrisma.applicationStatusHistory = { create: jest.fn() };
    });

    it('accepts InCred webhook from whitelisted UAT IP in production without token header', async () => {
      const originalEnv = process.env.NODE_ENV;
      const originalToken = process.env.INCRED_WEBHOOK_TOKEN;
      process.env.NODE_ENV = 'production';
      process.env.INCRED_WEBHOOK_TOKEN = 'secret-token';

      try {
        const result = await service.processIncredWebhook(
          sampleIncredPayload,
          undefined,
          undefined,
          '::ffff:15.207.200.115',
        );
        expect(result.status).toBe('IGNORED_UNKNOWN_EVENT');
      } finally {
        process.env.NODE_ENV = originalEnv;
        process.env.INCRED_WEBHOOK_TOKEN = originalToken;
      }
    });

    it('rejects InCred webhook from unauthorized IP in production when no valid token is sent', async () => {
      const originalEnv = process.env.NODE_ENV;
      const originalToken = process.env.INCRED_WEBHOOK_TOKEN;
      process.env.NODE_ENV = 'production';
      process.env.INCRED_WEBHOOK_TOKEN = 'secret-token';

      try {
        await expect(
          service.processIncredWebhook(
            sampleIncredPayload,
            undefined,
            undefined,
            '203.0.113.50',
          ),
        ).rejects.toThrow(UnauthorizedException);
      } finally {
        process.env.NODE_ENV = originalEnv;
        process.env.INCRED_WEBHOOK_TOKEN = originalToken;
      }
    });

    it('accepts InCred webhook from non-whitelisted IP when valid fallback token is provided', async () => {
      const originalEnv = process.env.NODE_ENV;
      const originalToken = process.env.INCRED_WEBHOOK_TOKEN;
      process.env.NODE_ENV = 'production';
      process.env.INCRED_WEBHOOK_TOKEN = 'secret-token';

      try {
        const result = await service.processIncredWebhook(
          sampleIncredPayload,
          'secret-token',
          undefined,
          '203.0.113.50',
        );
        expect(result.status).toBe('IGNORED_UNKNOWN_EVENT');
      } finally {
        process.env.NODE_ENV = originalEnv;
        process.env.INCRED_WEBHOOK_TOKEN = originalToken;
      }
    });
  });

  describe('Step-Resumable InCred Submit & Async Enqueue', () => {
    it('skips dedupe and initiateApplication when nbfcCustomerId & nbfcApplicationRef already exist', async () => {
      const mockAdapter: any = {
        checkDedupe: jest.fn(),
        initiateApplication: jest.fn(),
        requestOffer: jest.fn().mockResolvedValue({
          applicationId: 'INCRED-APP-77',
          requestId: 'REQ-88',
        }),
        pollOfferUntilSettled: jest.fn().mockResolvedValue({
          applicationId: 'INCRED-APP-77',
          requestId: 'REQ-88',
          status: 'COMPLETED',
          offers: [
            {
              TYPE: 'PREAPPROVED',
              LOAN_AMOUNT: 150000,
              LOAN_MAX_TENURE: 18,
              LOAN_RATE: 14.5,
              PROCESSING_FEE: 1.5,
            },
          ],
        }),
        generateLoginLink: jest.fn().mockResolvedValue({
          applicationId: 'INCRED-APP-77',
          url: 'https://incred.example/sso',
          ttlSeconds: 180,
        }),
      };

      mockPrisma.loanApplication.findUnique.mockResolvedValueOnce({
        id: 'app-resume-1',
        applicationNumber: 'DADA-PL-777',
        productType: 'PAYROLL_LOAN',
        status: ApplicationStatus.NBFC_REVIEW_PENDING,
        nbfcApplicationRef: 'INCRED-APP-77',
        nbfcCustomerId: 'INCRED-CUST-77',
        nbfcOfferRequestId: null,
        requestedAmountPaise: 15000000,
        employeeId: 'emp-1',
        employee: {
          firstName: 'Vikram',
          lastName: 'Joshi',
          mobileNumber: '+919820011001',
          dateOfBirth: '1992-05-15',
          pincode: '400079',
          gender: 'M',
          user: { id: 'user-1' },
          salaryRecords: [{ monthlyNetPaise: 8500000 }],
        },
      });
      mockPrisma.loanApplication.update.mockResolvedValue({});

      const resumableService = new NbfcService(mockPrisma, mockAdapter);
      const res = await resumableService.submitToIncred('app-resume-1', {
        unmaskedPan: 'ABCDE1234F',
        bureauConsentGranted: true,
      });

      expect(mockAdapter.checkDedupe).not.toHaveBeenCalled();
      expect(mockAdapter.initiateApplication).not.toHaveBeenCalled();
      expect(mockAdapter.requestOffer).toHaveBeenCalledTimes(1);
      expect(res.offerStatus?.status).toBe('COMPLETED');
      expect(res.loginLink?.url).toBe('https://incred.example/sso');
    });

    it('skips requestOffer too when nbfcOfferRequestId is already persisted', async () => {
      const mockAdapter: any = {
        checkDedupe: jest.fn(),
        initiateApplication: jest.fn(),
        requestOffer: jest.fn(),
        pollOfferUntilSettled: jest.fn().mockResolvedValue({
          applicationId: 'INCRED-APP-99',
          requestId: 'REQ-EXISTING-99',
          status: 'PENDING',
          offers: [],
        }),
      };

      mockPrisma.loanApplication.findUnique.mockResolvedValueOnce({
        id: 'app-resume-2',
        applicationNumber: 'DADA-PL-999',
        productType: 'PAYROLL_LOAN',
        status: ApplicationStatus.NBFC_REVIEW_PENDING,
        nbfcApplicationRef: 'INCRED-APP-99',
        nbfcCustomerId: 'INCRED-CUST-99',
        nbfcOfferRequestId: 'REQ-EXISTING-99',
        requestedAmountPaise: 10000000,
        employeeId: 'emp-1',
        employee: {
          firstName: 'Vikram',
          lastName: 'Joshi',
          mobileNumber: '+919820011001',
          dateOfBirth: '1992-05-15',
          pincode: '400079',
          gender: 'M',
          user: { id: 'user-1' },
          salaryRecords: [{ monthlyNetPaise: 8500000 }],
        },
      });

      const resumableService = new NbfcService(mockPrisma, mockAdapter);
      const res = await resumableService.submitToIncred('app-resume-2', {
        unmaskedPan: 'ABCDE1234F',
        bureauConsentGranted: true,
      });

      expect(mockAdapter.checkDedupe).not.toHaveBeenCalled();
      expect(mockAdapter.initiateApplication).not.toHaveBeenCalled();
      expect(mockAdapter.requestOffer).not.toHaveBeenCalled();
      expect(mockAdapter.pollOfferUntilSettled).toHaveBeenCalledWith(
        'INCRED-APP-99',
        'REQ-EXISTING-99',
        expect.any(Object),
      );
      expect(res.offerStatus?.status).toBe('PENDING');
    });

    it('returns cached offers immediately when application is already APPROVED', async () => {
      const mockAdapter: any = {
        checkDedupe: jest.fn(),
        initiateApplication: jest.fn(),
        requestOffer: jest.fn(),
        pollOfferUntilSettled: jest.fn(),
        generateLoginLink: jest.fn().mockResolvedValue({
          applicationId: 'INCRED-APP-DONE',
          url: 'https://incred.example/sso-fresh',
          ttlSeconds: 180,
        }),
      };

      mockPrisma.loanApplication.findUnique.mockResolvedValueOnce({
        id: 'app-approved-1',
        applicationNumber: 'DADA-PL-555',
        productType: 'PAYROLL_LOAN',
        status: ApplicationStatus.APPROVED,
        nbfcApplicationRef: 'INCRED-APP-DONE',
        nbfcCustomerId: 'INCRED-CUST-DONE',
        nbfcOfferRequestId: 'REQ-DONE',
        nbfcOfferJson: JSON.stringify([
          { TYPE: 'PREAPPROVED', LOAN_AMOUNT: 200000, LOAN_MAX_TENURE: 24, LOAN_RATE: 13.5, PROCESSING_FEE: 1 },
        ]),
        requestedAmountPaise: 20000000,
        employeeId: 'emp-1',
        employee: {
          pincode: '400079',
          dateOfBirth: '1992-05-15',
          salaryRecords: [{ monthlyNetPaise: 9000000 }],
        },
      });

      const resumableService = new NbfcService(mockPrisma, mockAdapter);
      const res = await resumableService.submitToIncred('app-approved-1', {
        unmaskedPan: 'ABCDE1234F',
        bureauConsentGranted: true,
      });

      expect(mockAdapter.pollOfferUntilSettled).not.toHaveBeenCalled();
      expect(res.offerStatus?.offers).toHaveLength(1);
      expect(res.loginLink?.url).toBe('https://incred.example/sso-fresh');
    });

    it('generates RepaymentSchedule installments when InCred disbursalCompleteConfirmation fires', async () => {
      mockPrisma.idempotencyRecord.findUnique.mockResolvedValue(null);
      mockPrisma.webhookEvent.findUnique.mockResolvedValue(null);
      mockPrisma.webhookEvent.create.mockResolvedValue({ id: 'wh-incred-disb' });
      mockPrisma.loanApplication.findFirst = jest.fn().mockResolvedValue({
        id: 'app-disb-1',
        applicationNumber: 'DADA-PL-888',
        employeeId: 'emp-1',
        nbfcPartnerId: 'incred-id',
        productType: 'PAYROLL_LOAN',
        status: ApplicationStatus.READY_FOR_DISBURSEMENT,
        requestedAmountPaise: 12000000,
        approvedAmountPaise: 12000000,
        interestRatePercent: 14.5,
        tenureMonths: 3,
        monthlyEmiPaise: 4100000,
        payrollLoanDetails: { totalRepaymentPaise: 12300000 },
        loan: null,
      });
      mockPrisma.loan.create.mockResolvedValue({ id: 'loan-incred-1' });

      const result = await service.processIncredWebhook(
        {
          APPLICATION_ID: 'INCRED-APP-888',
          EVENT: 'disbursalCompleteConfirmation',
          WITHDRAWN_AMOUNT: 120000,
          ROI: 14.5,
          TENURE: 3,
          UTR_NUMBER: 'HDFCN26123456789',
        } as any,
        'incred_webhook_secret_token_2026',
        undefined,
        '15.207.200.115',
      );

      expect(result.status).toBe('PROCESSED');
      expect(mockPrisma.loan.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            disbursementUtr: 'HDFCN26123456789',
          }),
        }),
      );
      expect(mockPrisma.repaymentSchedule.create).toHaveBeenCalledTimes(3);
    });

    it('blocks EMPLOYEE from accessing another borrower InCred login link', async () => {
      mockPrisma.loanApplication.findUnique.mockResolvedValue({
        id: 'app-other',
        employeeId: 'emp-other',
        organizationId: 'org-1',
        nbfcApplicationRef: 'INCRED-OTHER',
      });

      await expect(
        service.getIncredLoginLink('app-other', {
          id: 'u-1',
          role: 'EMPLOYEE',
          employeeId: 'emp-1',
          organizationId: 'org-1',
        }),
      ).rejects.toThrow(ForbiddenException);
    });
  });
});
