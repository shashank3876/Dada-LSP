import {
  Injectable,
  Logger,
  ServiceUnavailableException,
  BadRequestException,
} from '@nestjs/common';
import * as crypto from 'crypto';

export interface KnitAuthSessionInput {
  originOrgId: string;
  originOrgName: string;
  originUserEmail: string;
  originUserName: string;
  category?: 'HRIS' | 'PAYROLL' | 'ACCOUNTING';
}

export interface KnitAuthSessionResult {
  token: string;
  mode: 'live' | 'sandbox';
  expiresInSeconds?: number;
}

export interface KnitSyncStartResult {
  syncJobId: string;
  status: string;
  mode: 'live' | 'sandbox';
}

export interface NormalizedKnitEmployee {
  employeeCode: string;
  firstName: string;
  lastName: string;
  officialEmail: string;
  personalEmail?: string;
  mobileNumber: string;
  dateOfBirth?: string;
  gender?: string;
  pincode?: string;
  department?: string;
  designation?: string;
  dateOfJoining: Date;
  employmentStatus: 'PROBATION' | 'CONFIRMED' | 'NOTICE_PERIOD' | 'SUSPENDED' | 'TERMINATED';
  resignationDate?: Date | null;
  salary?: {
    year: number;
    month: number;
    monthlyGrossPaise: number;
    monthlyNetPaise: number;
    basicPayPaise: number;
    hraPaise: number;
    allowancesPaise: number;
    pfDeductionPaise: number;
    taxDeductionPaise: number;
    otherDeductionsPaise: number;
  };
  attendance?: {
    year: number;
    month: number;
    totalPayableDays: number;
    daysPresent: number;
    paidLeaveDays: number;
    lossOfPayDays: number;
    totalApprovedWorkedDays: number;
  };
  bankAccount?: {
    accountNumber: string;
    ifscCode: string;
    bankName: string;
    beneficiaryName: string;
  };
}

/**
 * Knit Unified HRIS & Payroll API Adapter (https://getknit.dev)
 *
 * Supports:
 *  - `KNIT_MODE=sandbox` (default when `KNIT_API_KEY` is not set): local/demo simulation
 *  - `KNIT_MODE=live`: real HTTP calls to `https://api.getknit.dev/v1.0/*` with
 *    `Authorization: Bearer <KNIT_API_KEY>`, `X-Knit-Integration-Id`, and
 *    Base64URL HMAC-SHA256 `X-Knit-Signature` webhook verification.
 */
@Injectable()
export class KnitHrmsAdapter {
  private readonly logger = new Logger(KnitHrmsAdapter.name);

  get isLiveMode(): boolean {
    const mode = (process.env.KNIT_MODE || 'sandbox').toLowerCase();
    return mode === 'live' && Boolean(process.env.KNIT_API_KEY);
  }

  private get baseUrl(): string {
    return (process.env.KNIT_BASE_URL || 'https://api.getknit.dev/v1.0').replace(/\/+$/, '');
  }

  private get apiKey(): string {
    return (process.env.KNIT_API_KEY || '').trim();
  }

  /**
   * Generates a short-lived Knit Auth Session Token for the embedded `<knit-auth>` UI component.
   * POST https://api.getknit.dev/v1.0/auth.createSession
   */
  async createAuthSession(input: KnitAuthSessionInput): Promise<KnitAuthSessionResult> {
    if (!input.originOrgId || !input.originUserEmail) {
      throw new BadRequestException('Organization ID and user email are required to create a Knit session.');
    }

    if (!this.isLiveMode) {
      const mockToken = `knit_sbx_${crypto
        .createHash('sha256')
        .update(`${input.originOrgId}:${Date.now()}`)
        .digest('hex')
        .slice(0, 24)}`;
      return {
        token: mockToken,
        mode: 'sandbox',
        expiresInSeconds: 1800,
      };
    }

    const response = await fetch(`${this.baseUrl}/auth.createSession`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${this.apiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        originOrgId: input.originOrgId,
        originOrgName: input.originOrgName,
        originUserEmail: input.originUserEmail,
        originUserName: input.originUserName,
        filters: [{ category: input.category || 'HRIS' }],
        showScopeControl: false,
      }),
    });

    const data = (await response.json().catch(() => ({}))) as any;
    const token = data?.msg?.token || data?.data?.token || data?.token;

    if (!response.ok || !token) {
      this.logger.error(
        `Knit auth.createSession failed (${response.status}): ${JSON.stringify(data)}`,
      );
      throw new ServiceUnavailableException(
        data?.error?.msg || data?.message || 'Failed to create Knit HRIS auth session.',
      );
    }

    return {
      token,
      mode: 'live',
      expiresInSeconds: 1800,
    };
  }

  /**
   * Triggers an on-demand HRIS/Payroll sync job for a connected Knit integration.
   * POST https://api.getknit.dev/v1.0/sync.start
   */
  async startSync(integrationId: string): Promise<KnitSyncStartResult> {
    if (!integrationId) {
      throw new BadRequestException('Knit integrationId is required to start synchronization.');
    }

    if (!this.isLiveMode) {
      return {
        syncJobId: `knit_sync_sbx_${Date.now()}`,
        status: 'SYNC_QUEUED',
        mode: 'sandbox',
      };
    }

    const response = await fetch(`${this.baseUrl}/sync.start`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${this.apiKey}`,
        'X-Knit-Integration-Id': integrationId,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({}),
    });

    const data = (await response.json().catch(() => ({}))) as any;
    if (!response.ok || data?.success === false) {
      this.logger.error(`Knit sync.start failed (${response.status}): ${JSON.stringify(data)}`);
      throw new ServiceUnavailableException(
        data?.error?.msg || data?.message || 'Failed to trigger Knit HRIS sync.',
      );
    }

    return {
      syncJobId: data?.msg?.syncJobId || data?.msg?.id || `knit_sync_${Date.now()}`,
      status: 'SYNC_QUEUED',
      mode: 'live',
    };
  }

  /**
   * Verifies Knit's `X-Knit-Signature` header:
   * Base64URL-encoded (no padding) HMAC-SHA256 digest of the raw body using Knit API key / webhook secret.
   */
  verifyWebhookSignature(rawBody: string, incomingSignature?: string): boolean {
    const secret = (process.env.KNIT_WEBHOOK_SECRET || this.apiKey || '').trim();
    if (!secret) {
      return !this.isLiveMode;
    }
    if (!incomingSignature) {
      return false;
    }

    const expected = crypto
      .createHmac('sha256', secret)
      .update(rawBody)
      .digest('base64')
      .replace(/\+/g, '-')
      .replace(/\//g, '_')
      .replace(/=+$/, '');

    const cleanIncoming = incomingSignature.trim().replace(/=+$/, '');
    const expectedBuf = Buffer.from(expected, 'utf8');
    const incomingBuf = Buffer.from(cleanIncoming, 'utf8');

    if (expectedBuf.length !== incomingBuf.length) {
      return false;
    }
    return crypto.timingSafeEqual(expectedBuf, incomingBuf);
  }

  /**
   * Normalizes a Knit HRIS employee/payroll/attendance webhook record into MintBridge's schema.
   */
  normalizeEmployeeRecord(raw: any): NormalizedKnitEmployee | null {
    if (!raw || typeof raw !== 'object') return null;

    const profile = raw.profile || raw.employee_profile || raw;
    const contact = raw.contactInfo || raw.employee_contactInfo || raw;
    const orgStruct = raw.orgStructure || raw.employee_orgStructure || raw;
    const comp = raw.compensation || raw.payroll || raw.employee_compensation || null;
    const bank = raw.bankDetails || raw.bankAccount || raw.employee_bankDetails || null;
    const att = raw.attendance || raw.employee_attendance || null;

    const officialEmail = String(
      profile.workEmail || profile.officialEmail || contact.workEmail || contact.email || '',
    )
      .trim()
      .toLowerCase();
    const employeeCode = String(
      profile.employeeId || profile.employeeNumber || raw.employeeId || raw.id || '',
    ).trim();

    if (!officialEmail || !employeeCode) {
      return null;
    }

    const fullName = String(profile.fullName || profile.name || '').trim();
    const nameParts = fullName ? fullName.split(/\s+/) : [];
    const firstName = String(profile.firstName || nameParts[0] || 'Employee').trim();
    const lastName = String(profile.lastName || nameParts.slice(1).join(' ') || '-').trim();

    const mobileNumber = String(
      contact.mobileNumber || contact.phoneNumber || profile.phone || '+919000000000',
    ).trim();

    const rawStatus = String(profile.employmentStatus || profile.status || 'CONFIRMED')
      .trim()
      .toUpperCase();
    const resignationRaw = profile.resignationDate || profile.terminationDate || profile.exitDate;
    const resignationDate = resignationRaw ? new Date(resignationRaw) : null;

    let employmentStatus: NormalizedKnitEmployee['employmentStatus'] = 'CONFIRMED';
    if (rawStatus.includes('NOTICE') || (resignationDate && !isNaN(resignationDate.getTime()))) {
      employmentStatus = 'NOTICE_PERIOD';
    } else if (rawStatus.includes('TERMINAT') || rawStatus.includes('INACTIVE') || rawStatus.includes('EXIT')) {
      employmentStatus = 'TERMINATED';
    } else if (rawStatus.includes('SUSPEND')) {
      employmentStatus = 'SUSPENDED';
    } else if (rawStatus.includes('PROBAT')) {
      employmentStatus = 'PROBATION';
    }

    const dojRaw = profile.dateOfJoining || profile.hireDate || profile.startDate;
    const dateOfJoining = dojRaw && !isNaN(new Date(dojRaw).getTime()) ? new Date(dojRaw) : new Date();

    const now = new Date();
    const result: NormalizedKnitEmployee = {
      employeeCode,
      firstName,
      lastName,
      officialEmail,
      personalEmail: contact.personalEmail ? String(contact.personalEmail).trim() : undefined,
      mobileNumber,
      dateOfBirth: profile.dateOfBirth || profile.dob || undefined,
      gender: profile.gender ? String(profile.gender).trim().toUpperCase() : undefined,
      pincode:
        raw.location?.postalCode ||
        raw.address?.pincode ||
        raw.address?.postalCode ||
        profile.pincode ||
        undefined,
      department: orgStruct.departmentName || orgStruct.department || profile.department || undefined,
      designation: orgStruct.designation || orgStruct.jobTitle || profile.designation || undefined,
      dateOfJoining,
      employmentStatus,
      resignationDate: resignationDate && !isNaN(resignationDate.getTime()) ? resignationDate : null,
    };

    if (comp && (comp.monthlyNet || comp.netPay || comp.monthlyGross || comp.grossPay)) {
      const netInr = Number(comp.monthlyNet || comp.netPay || 0);
      const grossInr = Number(comp.monthlyGross || comp.grossPay || Math.round(netInr * 1.18));
      const grossPaise = Math.round(grossInr * 100);
      const netPaise = Math.round((netInr || grossInr * 0.85) * 100);
      const basicPaise = Math.round(Number(comp.basicPay || grossInr * 0.5) * 100);
      const hraPaise = Math.round(Number(comp.hra || grossInr * 0.25) * 100);
      const allowancesPaise = Math.max(0, grossPaise - basicPaise - hraPaise);
      const pfPaise = Math.round(Number(comp.pfDeduction || Math.min(1800, (basicPaise / 100) * 0.12)) * 100);
      const taxPaise = Math.round(Number(comp.taxDeduction || Math.max(0, (grossPaise - netPaise - pfPaise) / 100)) * 100);
      const otherPaise = Math.round(Number(comp.otherDeductions || 0) * 100);

      result.salary = {
        year: Number(comp.year) || now.getFullYear(),
        month: Number(comp.month) || now.getMonth() + 1,
        monthlyGrossPaise: grossPaise,
        monthlyNetPaise: netPaise,
        basicPayPaise: basicPaise,
        hraPaise,
        allowancesPaise,
        pfDeductionPaise: pfPaise,
        taxDeductionPaise: taxPaise,
        otherDeductionsPaise: otherPaise,
      };
    }

    if (att && (att.daysPresent !== undefined || att.totalPayableDays !== undefined)) {
      const daysPresent = Number(att.daysPresent || 0);
      const paidLeaveDays = Number(att.paidLeaveDays || 0);
      const lossOfPayDays = Number(att.lossOfPayDays || 0);
      result.attendance = {
        year: Number(att.year) || now.getFullYear(),
        month: Number(att.month) || now.getMonth() + 1,
        totalPayableDays: Number(att.totalPayableDays) || 30,
        daysPresent,
        paidLeaveDays,
        lossOfPayDays,
        totalApprovedWorkedDays: Number(att.totalApprovedWorkedDays ?? daysPresent + paidLeaveDays),
      };
    }

    if (bank && bank.accountNumber && bank.ifscCode) {
      result.bankAccount = {
        accountNumber: String(bank.accountNumber).trim(),
        ifscCode: String(bank.ifscCode).trim().toUpperCase(),
        bankName: String(bank.bankName || 'Salary Bank').trim(),
        beneficiaryName: String(bank.beneficiaryName || `${firstName} ${lastName}`).trim(),
      };
    }

    return result;
  }
}
