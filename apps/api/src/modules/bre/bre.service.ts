import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import {
  AccountAggregatorStatus,
  EmploymentStatus,
  OnboardingStepStatus,
  ProductType,
  evaluateBreDecision,
} from '@dada/contracts';
import { PrismaService } from '../../common/prisma.service';
import { PaginationQuery, parsePagination, formatPaginatedResult } from '../../common/pagination';

@Injectable()
export class BreService {
  constructor(private readonly prisma: PrismaService) {}

  async evaluateForEmployee(params: {
    employeeId: string;
    productType: ProductType;
    requestedAmountPaise?: number;
    creditBureauScore?: number;
    applicationId?: string;
  }) {
    const employee = await this.prisma.employee.findUnique({
      where: { id: params.employeeId },
      include: {
        organization: { include: { policies: { where: { isActive: true } } } },
        salaryRecords: { orderBy: { createdAt: 'desc' }, take: 1 },
        attendanceRecords: { orderBy: { createdAt: 'desc' }, take: 1 },
        onboardingSession: true,
        kycRecords: true,
        bankAccounts: true,
        loans: { where: { status: 'ACTIVE' } },
        aaSessions: {
          where: { status: AccountAggregatorStatus.ANALYZED },
          orderBy: { createdAt: 'desc' },
          take: 1,
        },
      },
    });

    if (!employee) throw new NotFoundException('Employee not found');
    const policy = employee.organization.policies[0];
    if (!policy) throw new BadRequestException('No active corporate lending policy configured');

    const activeNbfcs = await this.prisma.nBFCPartner.findMany({
      where: { isActive: true },
      orderBy: { createdAt: 'asc' },
    });

    const salary = employee.salaryRecords[0] || { monthlyNetPaise: 6000000 };
    const attendance = employee.attendanceRecords[0] || {
      totalPayableDays: 30,
      totalApprovedWorkedDays: 15,
    };

    const hasLegacyVerifiedKyc =
      employee.kycRecords.some((k) => k.documentType === 'PAN' && k.status === 'VERIFIED') &&
      employee.kycRecords.some((k) => k.documentType === 'AADHAAR' && k.status === 'VERIFIED') &&
      employee.bankAccounts.some((b) => b.isPennyDropVerified);

    const session = employee.onboardingSession;
    const onboardingStatus =
      session?.status ||
      (hasLegacyVerifiedKyc
        ? OnboardingStepStatus.KYC_VERIFIED
        : OnboardingStepStatus.CONSENT_PENDING);

    const serviceTenureMonths = Math.max(
      0,
      Math.floor(
        (Date.now() - new Date(employee.dateOfJoining).getTime()) / (1000 * 60 * 60 * 24 * 30),
      ),
    );

    const ewaLoans = employee.loans.filter((l) => l.productType === ProductType.EWA);
    const plLoans = employee.loans.filter((l) => l.productType === ProductType.PAYROLL_LOAN);
    const latestAa = employee.aaSessions[0];

    const breInput = {
      productType: params.productType,
      requestedAmountPaise: params.requestedAmountPaise,
      employmentStatus: employee.employmentStatus as EmploymentStatus,
      serviceTenureMonths,
      onboardingStatus,
      aadhaarPanLinked: session ? session.aadhaarPanLinked : hasLegacyVerifiedKyc,
      panNameMatchScore: session?.panNameMatchScore ?? (hasLegacyVerifiedKyc ? 100 : 0),
      aadhaarNameMatchScore: session?.aadhaarNameMatchScore ?? (hasLegacyVerifiedKyc ? 98 : 0),
      faceMatchScore: session?.faceMatchScore ?? (hasLegacyVerifiedKyc ? 94 : 0),
      livenessScore: session?.livenessScore ?? (hasLegacyVerifiedKyc ? 96 : 0),
      bankNameMatchScore: session?.bankNameMatchScore ?? (hasLegacyVerifiedKyc ? 98 : 0),
      isDuplicateIdentityHash: false,
      monthlyNetSalaryPaise: salary.monthlyNetPaise,
      totalPayableDaysInMonth: attendance.totalPayableDays,
      approvedDaysWorked: attendance.totalApprovedWorkedDays,
      alreadyWithdrawnEwaPaise: ewaLoans.reduce((s, l) => s + l.principalPaise, 0),
      ewaWithdrawalCountInCycle: ewaLoans.length,
      internalActiveEmisPaise: plLoans.reduce((s, l) => s + l.monthlyEmiPaise, 0),
      externalAaOrBureauEmisPaise: latestAa?.detectedExternalEmisPaise ?? 0,
      aaAvgSalaryCreditPaise: latestAa?.avgMonthlySalaryPaise ?? undefined,
      aaChequeBounceCount6m: latestAa?.chequeBounceCount6m ?? undefined,
      creditBureauScore: params.creditBureauScore ?? 765,
      bureauMaxDpdLast12m: 0,
      ewaPolicy: {
        maxEwaPercentage: policy.maxEwaPercentage,
        minWithdrawalPaise: policy.minEwaWithdrawalPaise,
        maxWithdrawalPaise: policy.maxEwaWithdrawalPaise,
        maxWithdrawalsPerCycle: policy.maxEwaWithdrawalsPerCycle,
        payrollCutoffDay: policy.payrollCutoffDay,
        payrollFreezeDaysBeforeCutoff: policy.payrollFreezeDaysBeforeCutoff ?? 0,
        flatConvenienceFeePaise: policy.ewaFeePaise,
      },
      payrollLoanPolicy: {
        salaryMultiplier: policy.salaryMultiplier,
        minTenureMonths: policy.minTenureMonths,
        maxTenureMonths: policy.maxTenureMonths,
        provisionalTenuresMonths: (() => {
          try {
            return JSON.parse(policy.provisionalTenuresJson || '[6,12,18,24,36]');
          } catch {
            return [6, 12, 18, 24, 36];
          }
        })(),
        annualInterestRatePercent: policy.annualInterestRatePercent,
        processingFeePercent: policy.processingFeePercent,
        maxFoirPercent: policy.maxFoirPercent,
        considerEwaInFoir: policy.considerEwaInFoir,
        maxCombinedDebtPaise: policy.maxCombinedDebtPaise ?? undefined,
      },
      availableNbfcCodes: activeNbfcs.map((n) => n.code),
    };

    const result = evaluateBreDecision(breInput);

    const log = await this.prisma.breDecisionLog.create({
      data: {
        employeeId: params.employeeId,
        applicationId: params.applicationId,
        productType: params.productType,
        outcome: result.outcome,
        riskTier: result.riskTier,
        maxEligibleAmountPaise: result.maxEligibleAmountPaise,
        assignedInterestRate: result.assignedInterestRatePercent,
        recommendedNbfcCode: result.recommendedNbfcCode,
        rulesTraceJson: JSON.stringify(result.rulesTrace),
        inputSnapshotJson: JSON.stringify({
          employmentStatus: breInput.employmentStatus,
          serviceTenureMonths: breInput.serviceTenureMonths,
          onboardingStatus: breInput.onboardingStatus,
          monthlyNetSalaryPaise: breInput.monthlyNetSalaryPaise,
          aaAnalyzed: !!latestAa,
          creditBureauScore: breInput.creditBureauScore,
        }),
      },
    });

    return {
      decisionLogId: log.id,
      ...result,
    };
  }

  async listDecisionLogs(
    options: { organizationId?: string; employeeId?: string } & PaginationQuery,
  ) {
    const where: any = {};
    if (options.employeeId) {
      where.employeeId = options.employeeId;
    } else if (options.organizationId) {
      where.employee = { organizationId: options.organizationId };
    }

    const parsed = parsePagination(options, {
      allowedSortFields: ['createdAt', 'outcome', 'riskTier', 'requestedAmountPaise'],
      defaultSortBy: 'createdAt',
      defaultSortOrder: 'desc',
      defaultLimit: 50,
    });

    const [rows, total] = await Promise.all([
      this.prisma.breDecisionLog.findMany({
        where,
        include: {
          employee: {
            select: {
              id: true,
              employeeCode: true,
              firstName: true,
              lastName: true,
              department: true,
            },
          },
        },
        orderBy: parsed.orderBy,
        skip: parsed.isPaginated ? parsed.skip : 0,
        take: parsed.isPaginated ? parsed.take : 50,
      }),
      parsed.isPaginated ? this.prisma.breDecisionLog.count({ where }) : Promise.resolve(0),
    ]);

    return formatPaginatedResult(rows, parsed.isPaginated ? total : rows.length, parsed);
  }
}
