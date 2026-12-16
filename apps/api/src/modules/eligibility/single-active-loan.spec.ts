import { BadRequestException } from '@nestjs/common';
import {
  EligibilityService,
  TERMINAL_APPLICATION_STATUSES,
} from './eligibility.service';
import { EwaService } from '../ewa/ewa.service';
import { PayrollLoansService } from '../payroll-loans/payroll-loans.service';

describe('Single Active Loan Enforcement', () => {
  const employeeId = 'emp-123';
  const organizationId = 'org-123';

  const makeMockEmployee = () => ({
    id: employeeId,
    organizationId,
    userId: 'user-123',
    firstName: 'Test',
    lastName: 'Employee',
    employeeCode: 'EMP001',
    employmentStatus: 'ACTIVE',
    doj: new Date('2024-01-01'),
    bankAccounts: [{ id: 'bank-1', isSalaryAccount: true }],
    organization: { id: organizationId, name: 'Test Org' },
  });

  describe('EligibilityService.findActiveInProgressApplication', () => {
    it('queries non-terminal statuses excluding DISBURSED, REJECTED, and CANCELLED', async () => {
      const findFirst = jest.fn().mockResolvedValue(null);
      const mockPrisma: any = {
        loanApplication: { findFirst },
      };

      const service = new EligibilityService(mockPrisma);
      const res = await service.findActiveInProgressApplication(employeeId);

      expect(res).toBeNull();
      expect(findFirst).toHaveBeenCalledWith(
        expect.objectContaining({
          where: {
            employeeId,
            status: { notIn: TERMINAL_APPLICATION_STATUSES },
          },
        }),
      );
      expect(TERMINAL_APPLICATION_STATUSES).toEqual(
        expect.arrayContaining([
          'DISBURSED',
          'REJECTED',
          'REJECTED_BY_BORROWER',
          'CANCELLED',
          'FAILED',
          'CLOSED',
          'EXPIRED',
        ]),
      );
    });

    it('overrides isEligible to false and sets ineligibilityReason when an active application exists', async () => {
      const inProgressApp = {
        id: 'app-1',
        applicationNumber: 'DADA-PL-100001',
        productType: 'PAYROLL_LOAN',
        status: 'NBFC_REVIEW_PENDING',
        requestedAmountPaise: 15000000,
        createdAt: new Date(),
      };

      const mockPrisma: any = {
        employee: {
          findUnique: jest.fn().mockResolvedValue({
            ...makeMockEmployee(),
            salaryRecords: [{ monthlyNetPaise: 8500000 }],
            attendanceRecords: [{ totalPayableDays: 30, totalApprovedWorkedDays: 18 }],
            loans: [],
            organization: {
              policies: [
                {
                  maxEwaPercentage: 50,
                  minEwaWithdrawalPaise: 100000,
                  maxEwaWithdrawalPaise: 5000000,
                  maxEwaWithdrawalsPerCycle: 2,
                  ewaFeePaise: 4900,
                  payrollCutoffDay: 28,
                  payrollFreezeDaysBeforeCutoff: 0,
                  annualInterestRatePercent: 14.5,
                  processingFeePercent: 1.5,
                  salaryMultiplier: 3,
                  maxFoirPercent: 50,
                  considerEwaInFoir: false,
                  provisionalTenuresJson: '[6,12,18,24]',
                },
              ],
            },
          }),
        },
        loanApplication: {
          findFirst: jest.fn().mockResolvedValue(inProgressApp),
          findMany: jest.fn().mockResolvedValue([]),
        },
      };

      const eligibilityService = new EligibilityService(mockPrisma);
      const ewaRes = await eligibilityService.checkEwaEligibility(employeeId);
      const plRes = await eligibilityService.checkPayrollLoanEligibility(employeeId);

      expect(ewaRes.isEligible).toBe(false);
      expect(ewaRes.activeInProgressApplication).toEqual(inProgressApp);
      expect(ewaRes.ineligibilityReason).toContain('DADA-PL-100001');

      expect(plRes.isEligible).toBe(false);
      expect(plRes.activeInProgressApplication).toEqual(inProgressApp);
      expect(plRes.ineligibilityReason).toContain('DADA-PL-100001');
    });
  });

  describe('EwaService.apply & PayrollLoansService.apply mutual blocking', () => {
    it('blocks EWA apply when employee already has an in-progress Payroll Loan', async () => {
      const mockPrisma: any = {
        employee: { findUnique: jest.fn().mockResolvedValue(makeMockEmployee()) },
        loanApplication: {
          findFirst: jest.fn().mockResolvedValue({
            id: 'app-pl-1',
            applicationNumber: 'DADA-PL-999111',
            productType: 'PAYROLL_LOAN',
            status: 'SUBMITTED',
            requestedAmountPaise: 10000000,
            createdAt: new Date(),
          }),
          create: jest.fn(),
        },
      };

      const eligibilityService = new EligibilityService(mockPrisma);
      const ewaService = new EwaService(mockPrisma, eligibilityService);

      await expect(ewaService.apply(employeeId, 500000)).rejects.toThrow(BadRequestException);
      expect(mockPrisma.loanApplication.create).not.toHaveBeenCalled();
    });

    it('blocks EWA apply when employee already has an in-progress EWA application', async () => {
      const mockPrisma: any = {
        employee: { findUnique: jest.fn().mockResolvedValue(makeMockEmployee()) },
        loanApplication: {
          findFirst: jest.fn().mockResolvedValue({
            id: 'app-ewa-1',
            applicationNumber: 'DADA-EWA-111222',
            productType: 'EWA',
            status: 'KYC_PENDING',
            requestedAmountPaise: 500000,
            createdAt: new Date(),
          }),
          create: jest.fn(),
        },
      };

      const eligibilityService = new EligibilityService(mockPrisma);
      const ewaService = new EwaService(mockPrisma, eligibilityService);

      await expect(ewaService.apply(employeeId, 500000)).rejects.toThrow(BadRequestException);
      expect(mockPrisma.loanApplication.create).not.toHaveBeenCalled();
    });

    it('blocks Payroll Loan apply when employee already has an in-progress EWA application', async () => {
      const mockPrisma: any = {
        employee: { findUnique: jest.fn().mockResolvedValue(makeMockEmployee()) },
        loanApplication: {
          findFirst: jest.fn().mockResolvedValue({
            id: 'app-ewa-2',
            applicationNumber: 'DADA-EWA-333444',
            productType: 'EWA',
            status: 'APPROVED',
            requestedAmountPaise: 500000,
            createdAt: new Date(),
          }),
          create: jest.fn(),
        },
      };

      const eligibilityService = new EligibilityService(mockPrisma);
      const plService = new PayrollLoansService(mockPrisma, eligibilityService);

      await expect(
        plService.apply(employeeId, {
          requestedAmountPaise: 10000000,
          tenureMonths: 12,
          purpose: 'Medical',
        }),
      ).rejects.toThrow(BadRequestException);
      expect(mockPrisma.loanApplication.create).not.toHaveBeenCalled();
    });

    it('blocks Payroll Loan apply when employee already has an in-progress Payroll Loan', async () => {
      const mockPrisma: any = {
        employee: { findUnique: jest.fn().mockResolvedValue(makeMockEmployee()) },
        loanApplication: {
          findFirst: jest.fn().mockResolvedValue({
            id: 'app-pl-2',
            applicationNumber: 'DADA-PL-555666',
            productType: 'PAYROLL_LOAN',
            status: 'ESIGN_PENDING',
            requestedAmountPaise: 12000000,
            createdAt: new Date(),
          }),
          create: jest.fn(),
        },
      };

      const eligibilityService = new EligibilityService(mockPrisma);
      const plService = new PayrollLoansService(mockPrisma, eligibilityService);

      await expect(
        plService.apply(employeeId, {
          requestedAmountPaise: 10000000,
          tenureMonths: 12,
          purpose: 'Education',
        }),
      ).rejects.toThrow(BadRequestException);
      expect(mockPrisma.loanApplication.create).not.toHaveBeenCalled();
    });

    it('unblocks application once prior loan reaches terminal status (findFirst returns null)', async () => {
      const eligibilityMock: any = {
        findActiveInProgressApplication: jest.fn().mockResolvedValue(null),
        checkEwaEligibility: jest.fn().mockResolvedValue({
          isEligible: true,
          availableEwaPaise: 2000000,
          minWithdrawalAllowedPaise: 100000,
          grossEarnedWagePaise: 4000000,
          policy: { convenienceFeePaise: 4900 },
          attendance: { totalApprovedWorkedDays: 18 },
          activeInProgressApplication: null,
        }),
      };

      const mockPrisma: any = {
        employee: {
          findUnique: jest.fn().mockResolvedValue({
            ...makeMockEmployee(),
            bankAccounts: [
              {
                id: 'bank-1',
                isSalaryAccount: true,
                accountNumber: '1234567890',
                ifscCode: 'HDFC0000001',
              },
            ],
          }),
        },
        nBFCPartner: {
          findFirst: jest.fn().mockResolvedValue({ id: 'nbfc-1', code: 'INCRED' }),
        },
        loanApplication: {
          create: jest.fn().mockResolvedValue({
            id: 'app-new-1',
            applicationNumber: 'DADA-EWA-777888',
            status: 'SENT_TO_NBFC',
          }),
        },
      };

      const ewaService = new EwaService(mockPrisma, eligibilityMock);
      const created = await ewaService.apply(employeeId, 500000);

      expect(created.success).toBe(true);
      expect(created.application.id).toBe('app-new-1');
      expect(mockPrisma.loanApplication.create).toHaveBeenCalledTimes(1);
    });
  });
});
