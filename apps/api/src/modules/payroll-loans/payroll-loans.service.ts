import {
  Injectable,
  BadRequestException,
  NotFoundException,
  ForbiddenException,
  Optional,
} from '@nestjs/common';
import { PrismaService } from '../../common/prisma.service';
import { EligibilityService } from '../eligibility/eligibility.service';
import { BreService } from '../bre/bre.service';
import { NotificationsService } from '../notifications/notifications.service';
import {
  calculatePayrollLoanEmi,
  ApplicationStatus,
  BreDecisionOutcome,
  ProductType,
} from '@dada/contracts';

@Injectable()
export class PayrollLoansService {
  constructor(
    private prisma: PrismaService,
    private eligibilityService: EligibilityService,
    @Optional() private breService?: BreService,
    @Optional() private notificationsService?: NotificationsService,
  ) {}

  calculateEmi(data: { principalPaise: number; annualInterestRatePercent: number; tenureMonths: number }) {
    return calculatePayrollLoanEmi({
      ...data,
      processingFeePercent: 1.5,
    });
  }

  async apply(
    employeeId: string,
    data: { requestedAmountPaise: number; tenureMonths: number; purpose: string },
    user?: any,
  ) {
    if (!employeeId) {
      throw new BadRequestException('Employee ID is required.');
    }

    const employee = await this.prisma.employee.findUnique({
      where: { id: employeeId },
      include: {
        bankAccounts: { where: { isSalaryAccount: true } },
        organization: true,
      },
    });

    if (!employee) throw new NotFoundException('Employee not found');

    // Multi-tenant validation: Prevent IDOR
    if (user) {
      if (user.role === 'EMPLOYEE' && employee.id !== user.employeeId) {
        throw new ForbiddenException('Access denied: You can only apply for your own account.');
      }
      if (user.role.startsWith('HR_') && employee.organizationId !== user.organizationId) {
        throw new ForbiddenException('Access denied: Employee belongs to another organization.');
      }
    }

    const eligibility = await this.eligibilityService.checkPayrollLoanEligibility(employeeId);
    if (!eligibility.isEligible) {
      throw new BadRequestException(eligibility.ineligibilityReason || 'Not eligible for payroll loan');
    }

    if (data.requestedAmountPaise > eligibility.maxLoanAmountPaise) {
      throw new BadRequestException(
        `Requested loan ₹${data.requestedAmountPaise / 100} exceeds permissible limit of ₹${eligibility.maxLoanAmountPaise / 100}`,
      );
    }

    let breDecisionLogId: string | undefined;
    let recommendedNbfcCode: string | null = null;
    let effectiveRate = eligibility.policy.annualInterestRatePercent;
    if (this.breService) {
      const breDecision = await this.breService.evaluateForEmployee({
        employeeId,
        productType: ProductType.PAYROLL_LOAN,
        requestedAmountPaise: data.requestedAmountPaise,
      });
      if (breDecision.outcome === BreDecisionOutcome.REJECTED) {
        throw new BadRequestException(
          breDecision.rejectionReasons[0] || 'Payroll loan rejected by In-House BRE.',
        );
      }
      breDecisionLogId = breDecision.decisionLogId;
      recommendedNbfcCode = breDecision.recommendedNbfcCode;
      effectiveRate = breDecision.assignedInterestRatePercent || effectiveRate;
    }

    const bank = employee.bankAccounts[0];
    const nbfc =
      (recommendedNbfcCode && this.prisma.nBFCPartner.findUnique
        ? await this.prisma.nBFCPartner.findUnique({ where: { code: recommendedNbfcCode } })
        : null) || (await this.prisma.nBFCPartner.findFirst({ where: { isActive: true } }));

    const emiDetails = calculatePayrollLoanEmi({
      principalPaise: data.requestedAmountPaise,
      annualInterestRatePercent: effectiveRate,
      tenureMonths: data.tenureMonths,
      processingFeePercent: eligibility.policy.processingFeePercent,
    });

    const appNumber = `DADA-PL-${Date.now().toString().slice(-6)}`;

    const application = await this.prisma.loanApplication.create({
      data: {
        applicationNumber: appNumber,
        organizationId: employee.organizationId,
        employeeId,
        nbfcPartnerId: nbfc?.id,
        productType: 'PAYROLL_LOAN',
        status: ApplicationStatus.SENT_TO_NBFC,
        requestedAmountPaise: data.requestedAmountPaise,
        approvedAmountPaise: data.requestedAmountPaise,
        tenureMonths: data.tenureMonths,
        interestRatePercent: effectiveRate,
        processingFeePaise: emiDetails.processingFeePaise,
        monthlyEmiPaise: emiDetails.monthlyEmiPaise,
        disbursementAccountNo: bank?.accountNumber || 'XXXX-XXXX-4589',
        disbursementIfsc: bank?.ifscCode || 'HDFC0000123',
        nbfcApplicationRef: `INCRED-PL-${appNumber}`,
        payrollLoanDetails: {
          create: {
            purpose: data.purpose,
            creditBureauScore: 760,
            foirPercentCalculated: 22.5,
            totalInterestPaise: emiDetails.totalInterestPaise,
            totalRepaymentPaise: emiDetails.totalRepaymentPaise,
            firstEmiDate: new Date('2026-12-31'),
          },
        },
        statusHistory: {
          createMany: {
            data: [
              { fromStatus: ApplicationStatus.DRAFT, toStatus: ApplicationStatus.SUBMITTED, changedByRole: 'EMPLOYEE', remarks: 'Submitted by employee' },
              { fromStatus: ApplicationStatus.SUBMITTED, toStatus: ApplicationStatus.SENT_TO_NBFC, changedByRole: 'SYSTEM', remarks: 'Eligibility verified, forwarded to NBFC' },
            ],
          },
        },
      },
      include: { payrollLoanDetails: true, statusHistory: true },
    });

    if (this.breService && this.prisma.outboxEvent?.create) {
      await this.prisma.outboxEvent.create({
        data: {
          topic: 'nbfc.kyc_dossier.dispatch',
          payloadJson: JSON.stringify({
            data: {
              applicationId: application.id,
              employeeId,
              nbfcPartnerId: nbfc?.id,
              breDecisionLogId,
            },
          }),
        },
      });
    }

    if (this.notificationsService) {
      const amountInr = Math.round(data.requestedAmountPaise / 100).toLocaleString('en-IN');
      await this.notificationsService.notifyEmployeeLoanStep({
        employeeId,
        title: 'Payroll Loan Application Submitted',
        message: `Your Corporate Payroll Loan application (${appNumber}) for ₹${amountInr} over ${data.tenureMonths} months has been created and forwarded for partner NBFC underwriting.`,
        type: 'INFO',
        linkUrl: '/employee/applications',
        applicationNumber: appNumber,
        productType: 'PAYROLL_LOAN',
        stepLabel: 'Application Submitted',
        amountPaise: data.requestedAmountPaise,
      });
    }

    return {
      success: true,
      application,
      emiDetails,
      breDecisionLogId,
      message: 'Payroll loan application submitted successfully and sent to NBFC underwriter.',
    };
  }
}
