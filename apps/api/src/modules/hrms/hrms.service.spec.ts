import * as crypto from 'crypto';
import { UnauthorizedException } from '@nestjs/common';
import { KnitHrmsAdapter } from './providers/knit-hrms.adapter';
import { HrmsService } from './hrms.service';
import { PrismaService } from '../../common/prisma.service';

describe('KnitHrmsAdapter & HrmsService', () => {
  let adapter: KnitHrmsAdapter;
  let service: HrmsService;
  let mockPrisma: any;

  beforeEach(() => {
    delete process.env.KNIT_MODE;
    delete process.env.KNIT_API_KEY;
    delete process.env.KNIT_WEBHOOK_SECRET;

    adapter = new KnitHrmsAdapter();
    mockPrisma = {
      organization: {
        findUnique: jest.fn().mockResolvedValue({ id: 'org-1', name: 'TechCorp', code: 'TECHCORP' }),
      },
      hRMSIntegration: {
        findFirst: jest.fn(),
        create: jest.fn(),
        update: jest.fn(),
      },
      employee: {
        count: jest.fn().mockResolvedValue(5),
        upsert: jest.fn().mockResolvedValue({ id: 'emp-1' }),
        updateMany: jest.fn().mockResolvedValue({ count: 1 }),
        findFirst: jest.fn().mockResolvedValue({ id: 'emp-1' }),
      },
      idempotencyRecord: {
        findUnique: jest.fn().mockResolvedValue(null),
        create: jest.fn().mockResolvedValue({ id: 'idem-1' }),
      },
      salaryRecord: {
        upsert: jest.fn().mockResolvedValue({ id: 'sal-1' }),
      },
      attendanceRecord: {
        upsert: jest.fn().mockResolvedValue({ id: 'att-1' }),
      },
      bankAccount: {
        findFirst: jest.fn().mockResolvedValue(null),
        create: jest.fn().mockResolvedValue({ id: 'bank-1' }),
      },
      auditEvent: {
        create: jest.fn().mockResolvedValue({ id: 'aud-1' }),
      },
    };
    service = new HrmsService(mockPrisma as PrismaService, adapter);
  });

  it('creates a sandbox Knit auth session token when KNIT_MODE is sandbox', async () => {
    const res = await service.createKnitAuthSession('org-1', {
      id: 'u-1',
      role: 'HR_ADMIN',
      email: 'hr.admin@techcorp.in',
      fullName: 'Rohini Sen',
    });

    expect(res.success).toBe(true);
    expect(res.mode).toBe('sandbox');
    expect(res.token).toMatch(/^knit_sbx_/);
  });

  it('verifies Base64URL HMAC-SHA256 X-Knit-Signature accurately', () => {
    process.env.KNIT_WEBHOOK_SECRET = 'knit_test_secret_123';
    const rawBody = JSON.stringify({ event: { type: 'sync.events.all', integrationId: 'int-1' } });
    const validSig = crypto
      .createHmac('sha256', 'knit_test_secret_123')
      .update(rawBody)
      .digest('base64')
      .replace(/\+/g, '-')
      .replace(/\//g, '_')
      .replace(/=+$/, '');

    expect(adapter.verifyWebhookSignature(rawBody, validSig)).toBe(true);
    expect(adapter.verifyWebhookSignature(rawBody, 'invalid-signature')).toBe(false);
  });

  it('normalizes Knit employee, notice period, salary, attendance, and bank details', () => {
    const normalized = adapter.normalizeEmployeeRecord({
      profile: {
        employeeId: 'TC-9001',
        firstName: 'Meera',
        lastName: 'Nair',
        workEmail: 'meera.n@techcorp.in',
        resignationDate: '2026-12-31',
        dateOfJoining: '2023-05-01',
        pincode: '400001',
      },
      contactInfo: { mobileNumber: '+919820099999' },
      compensation: { monthlyGross: 90000, monthlyNet: 76000, year: 2026, month: 12 },
      attendance: { totalPayableDays: 30, daysPresent: 12, paidLeaveDays: 1, lossOfPayDays: 0 },
      bankDetails: { accountNumber: '123456789012', ifscCode: 'hdfc0000123', bankName: 'HDFC Bank' },
    });

    expect(normalized).not.toBeNull();
    expect(normalized!.employmentStatus).toBe('NOTICE_PERIOD');
    expect(normalized!.salary?.monthlyNetPaise).toBe(7600000);
    expect(normalized!.attendance?.totalApprovedWorkedDays).toBe(13);
    expect(normalized!.bankAccount?.ifscCode).toBe('HDFC0000123');
  });

  it('rejects Knit webhook in live mode when X-Knit-Signature is invalid', async () => {
    process.env.KNIT_MODE = 'live';
    process.env.KNIT_API_KEY = 'knit_live_key_xyz';

    await expect(
      service.processKnitWebhook(
        { integrationId: 'int-123', data: [] },
        'bad-signature',
        '{"integrationId":"int-123","data":[]}',
      ),
    ).rejects.toThrow(UnauthorizedException);
  });

  it('processes valid Knit webhook and upserts employee, salary, attendance, and bank account', async () => {
    process.env.KNIT_WEBHOOK_SECRET = 'knit_wh_secret';
    mockPrisma.hRMSIntegration.findFirst.mockResolvedValue({
      id: 'hrms-1',
      organizationId: 'org-1',
      apiUrl: 'knit://int-live-001',
    });
    mockPrisma.hRMSIntegration.update.mockResolvedValue({ id: 'hrms-1', status: 'CONNECTED' });

    const payload = {
      event: {
        type: 'sync.events.all',
        integrationId: 'int-live-001',
        data: [
          {
            profile: {
              employeeId: 'TC-9002',
              firstName: 'Siddharth',
              lastName: 'Rao',
              workEmail: 'sid.r@techcorp.in',
              dateOfJoining: '2024-01-10',
            },
            contactInfo: { mobileNumber: '+919820088888' },
            compensation: { monthlyGross: 80000, monthlyNet: 68000, year: 2026, month: 12 },
            attendance: { totalPayableDays: 30, daysPresent: 14, paidLeaveDays: 0, lossOfPayDays: 0 },
            bankDetails: { accountNumber: '987654321000', ifscCode: 'ICIC0000101', bankName: 'ICICI Bank' },
          },
        ],
      },
    };
    const rawBody = JSON.stringify(payload);
    const sig = crypto
      .createHmac('sha256', 'knit_wh_secret')
      .update(rawBody)
      .digest('base64')
      .replace(/\+/g, '-')
      .replace(/\//g, '_')
      .replace(/=+$/, '');

    const res = await service.processKnitWebhook(payload, sig, rawBody);
    expect(res.status).toBe('PROCESSED');
    expect(res.upsertedEmployees).toBe(1);
    expect(mockPrisma.employee.upsert).toHaveBeenCalledTimes(1);
    expect(mockPrisma.salaryRecord.upsert).toHaveBeenCalledTimes(1);
    expect(mockPrisma.attendanceRecord.upsert).toHaveBeenCalledTimes(1);
    expect(mockPrisma.bankAccount.create).toHaveBeenCalledTimes(1);
  });

  it('handles Knit record.new webhook using eventData, bankAccounts array, birthDate, and eventId idempotency', async () => {
    process.env.KNIT_WEBHOOK_SECRET = 'knit_wh_secret';
    mockPrisma.hRMSIntegration.findFirst.mockResolvedValue({
      id: 'hrms-1',
      organizationId: 'org-1',
      apiUrl: 'knit://int-live-002',
    });
    mockPrisma.hRMSIntegration.update.mockResolvedValue({ id: 'hrms-1', status: 'CONNECTED' });

    const payload = {
      eventId: 'e_abc123',
      eventType: 'record.new',
      syncDataType: 'employee',
      recordId: 'TC-9100',
      eventData: {
        profile: {
          firstName: 'Ananya',
          lastName: 'Sharma',
          workEmail: 'ananya.s@techcorp.in',
          birthDate: '1993-08-12',
          hireDate: '2024-02-01',
        },
        contactInfo: { mobileNumber: '+919820077777' },
        compensation: { monthlyGross: 95000, monthlyNet: 80000, year: 2026, month: 12 },
        bankAccounts: [
          { accountNumber: '112233445566', ifscCode: 'SBIN0001234', bankName: 'SBI' },
        ],
      },
    };
    const rawBody = JSON.stringify(payload);
    const sig = crypto
      .createHmac('sha256', 'knit_wh_secret')
      .update(rawBody)
      .digest('base64')
      .replace(/\+/g, '-')
      .replace(/\//g, '_')
      .replace(/=+$/, '');

    const res = await service.processKnitWebhook(payload, sig, rawBody, 'int-live-002');
    expect(res.status).toBe('PROCESSED');
    expect(res.upsertedEmployees).toBe(1);
    expect(mockPrisma.employee.upsert).toHaveBeenCalledWith(
      expect.objectContaining({
        create: expect.objectContaining({
          employeeCode: 'TC-9100',
          dateOfBirth: '1993-08-12',
        }),
      }),
    );
    expect(mockPrisma.bankAccount.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          ifscCode: 'SBIN0001234',
        }),
      }),
    );
  });

  it('handles Knit record.deleted webhook by marking employee TERMINATED', async () => {
    process.env.KNIT_WEBHOOK_SECRET = 'knit_wh_secret';
    mockPrisma.hRMSIntegration.findFirst.mockResolvedValue({
      id: 'hrms-1',
      organizationId: 'org-1',
      apiUrl: 'knit://int-live-003',
    });

    const payload = {
      eventId: 'e_del_001',
      eventType: 'record.deleted',
      recordId: 'TC-9100',
      eventData: { profile: { workEmail: 'ananya.s@techcorp.in' } },
    };
    const rawBody = JSON.stringify(payload);
    const sig = crypto
      .createHmac('sha256', 'knit_wh_secret')
      .update(rawBody)
      .digest('base64')
      .replace(/\+/g, '-')
      .replace(/\//g, '_')
      .replace(/=+$/, '');

    const res = await service.processKnitWebhook(payload, sig, rawBody, 'int-live-003');
    expect(res.status).toBe('PROCESSED');
    expect((res as any).terminatedCount).toBe(1);
    expect(mockPrisma.employee.updateMany).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ employmentStatus: 'TERMINATED' }),
      }),
    );
  });

  it('normalizes Knit contactInfo.phoneNumbers array and re-matches verified WhatsApp KYCRecord', async () => {
    process.env.KNIT_WEBHOOK_SECRET = 'knit_wh_secret';
    mockPrisma.hRMSIntegration.findFirst.mockResolvedValue({
      id: 'hrms-1',
      organizationId: 'org-1',
      provider: 'KNIT_KEKA',
      apiUrl: 'knit://int-live-004',
    });
    mockPrisma.hRMSIntegration.update.mockResolvedValue({ id: 'hrms-1', status: 'CONNECTED' });
    mockPrisma.kYCRecord = {
      findFirst: jest.fn().mockResolvedValue({
        id: 'kyc-wa-99',
        documentType: 'MOBILE_WHATSAPP_OTP',
        status: 'VERIFIED',
        rawResponse: JSON.stringify({
          verified: true,
          phoneE164: '+919820077889',
          hrmsMatchStatus: 'HRMS_MISSING',
        }),
      }),
      update: jest.fn().mockResolvedValue({ id: 'kyc-wa-99' }),
    };

    const payload = {
      eventId: 'e_phone_match_1',
      eventType: 'record.modified',
      recordId: 'TC-9200',
      eventData: {
        profile: {
          firstName: 'Karan',
          lastName: 'Patel',
          workEmail: 'karan.p@techcorp.in',
        },
        contactInfo: {
          phoneNumbers: [{ phoneNumber: '9820077889' }],
        },
      },
    };
    const rawBody = JSON.stringify(payload);
    const sig = crypto
      .createHmac('sha256', 'knit_wh_secret')
      .update(rawBody)
      .digest('base64')
      .replace(/\+/g, '-')
      .replace(/\//g, '_')
      .replace(/=+$/, '');

    const res = await service.processKnitWebhook(payload, sig, rawBody, 'int-live-004');
    expect(res.status).toBe('PROCESSED');
    expect(mockPrisma.employee.upsert).toHaveBeenCalledWith(
      expect.objectContaining({
        update: expect.objectContaining({
          mobileNumber: '9820077889',
        }),
      }),
    );
    expect(mockPrisma.kYCRecord.update).toHaveBeenCalledWith({
      where: { id: 'kyc-wa-99' },
      data: {
        rawResponse: expect.stringContaining('"hrmsMatchStatus":"MATCHED"'),
      },
    });
    expect(mockPrisma.auditEvent.create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        action: 'KNIT_HRMS_PHONE_MATCHED',
        resourceType: 'EMPLOYEE_PHONE',
      }),
    });
  });
});
