import {
  Injectable,
  NotFoundException,
  BadRequestException,
  ForbiddenException,
  Optional,
} from '@nestjs/common';
import { PrismaService } from '../../common/prisma.service';
import { PaginationQuery, parsePagination, formatPaginatedResult } from '../../common/pagination';
import {
  NotificationsService,
  NotificationType,
} from '../notifications/notifications.service';
import {
  ApplicationStatus,
  canTransitionApplication,
} from '@dada/contracts';

@Injectable()
export class LoanApplicationsService {
  constructor(
    private prisma: PrismaService,
    @Optional() private notificationsService?: NotificationsService,
  ) {}

  async findAll(
    options: {
      productType?: string;
      status?: string;
      employeeId?: string;
      organizationId?: string;
    } & PaginationQuery,
    user: any,
  ) {
    const where: any = {};

    // Multi-tenant isolation: Never trust client-supplied tenant identifiers
    if (user.role === 'EMPLOYEE') {
      where.employeeId = user.employeeId;
      if (user.organizationId) {
        where.organizationId = user.organizationId;
      }
    } else if (user.role.startsWith('HR_')) {
      where.organizationId = user.organizationId;
      if (options.employeeId) {
        // Verify employee belongs to this HR's organization
        const emp = await this.prisma.employee.findUnique({
          where: { id: options.employeeId },
          select: { organizationId: true },
        });
        if (emp && emp.organizationId === user.organizationId) {
          where.employeeId = options.employeeId;
        } else {
          where.employeeId = 'NOT_FOUND_FOR_ORG';
        }
      }
    } else if (user.role.startsWith('DADA_')) {
      // Dada Admin has cross-organization visibility
      if (options.organizationId) where.organizationId = options.organizationId;
      if (options.employeeId) where.employeeId = options.employeeId;
    }

    if (options.productType) where.productType = options.productType;
    if (options.status) where.status = options.status;

    const parsed = parsePagination(options, {
      allowedSortFields: [
        'createdAt',
        'updatedAt',
        'requestedAmountPaise',
        'approvedAmountPaise',
        'status',
        'applicationNumber',
        'disbursedAt',
      ],
      defaultSortBy: 'createdAt',
      defaultSortOrder: 'desc',
    });

    const [rows, total] = await Promise.all([
      this.prisma.loanApplication.findMany({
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
          ewaDetails: true,
          payrollLoanDetails: true,
          statusHistory: { orderBy: { createdAt: 'desc' } },
          loan: {
            include: {
              repaymentSchedules: { orderBy: { installmentNumber: 'asc' } },
              nbfcPartner: true,
            },
          },
          nbfcPartner: true,
        },
        orderBy: parsed.orderBy,
        ...(parsed.isPaginated ? { skip: parsed.skip, take: parsed.take } : {}),
      }),
      parsed.isPaginated ? this.prisma.loanApplication.count({ where }) : Promise.resolve(0),
    ]);

    return formatPaginatedResult(rows, parsed.isPaginated ? total : rows.length, parsed);
  }

  async findEmployeeLoans(user: any, query?: PaginationQuery) {
    const parsed = parsePagination(query, {
      allowedSortFields: ['createdAt', 'disbursedAt', 'principalPaise', 'outstandingPaise', 'status'],
      defaultSortBy: 'createdAt',
      defaultSortOrder: 'desc',
    });

    if (!user.employeeId) {
      return formatPaginatedResult([], 0, parsed);
    }

    const where = { employeeId: user.employeeId };
    const [rows, total] = await Promise.all([
      this.prisma.loan.findMany({
        where,
        include: {
          application: true,
          repaymentSchedules: { orderBy: { installmentNumber: 'asc' } },
          repayments: { orderBy: { paymentDate: 'desc' } },
          nbfcPartner: true,
        },
        orderBy: parsed.orderBy,
        ...(parsed.isPaginated ? { skip: parsed.skip, take: parsed.take } : {}),
      }),
      parsed.isPaginated ? this.prisma.loan.count({ where }) : Promise.resolve(0),
    ]);

    return formatPaginatedResult(rows, parsed.isPaginated ? total : rows.length, parsed);
  }

  async findOne(id: string, user: any) {
    const app = await this.prisma.loanApplication.findUnique({
      where: { id },
      include: {
        employee: {
          include: {
            organization: true,
            bankAccounts: true,
            kycRecords: true,
          },
        },
        nbfcPartner: true,
        ewaDetails: true,
        payrollLoanDetails: true,
        statusHistory: { orderBy: { createdAt: 'asc' } },
        loan: {
          include: {
            repaymentSchedules: { orderBy: { installmentNumber: 'asc' } },
          },
        },
      },
    });

    if (!app) throw new NotFoundException('Application not found');

    // Multi-tenant check: Prevent IDOR
    if (user.role === 'EMPLOYEE' && app.employeeId !== user.employeeId) {
      throw new ForbiddenException('Access denied: You can only view your own applications.');
    }
    if (user.role.startsWith('HR_') && app.organizationId !== user.organizationId) {
      throw new ForbiddenException('Access denied: Application belongs to another organization.');
    }

    return app;
  }

  async transitionStatus(
    id: string,
    toStatus: ApplicationStatus,
    user: any,
    remarks?: string,
  ) {
    const app = await this.prisma.loanApplication.findUnique({
      where: { id },
      include: { loan: true },
    });
    if (!app) throw new NotFoundException('Application not found');

    // 1. Multi-tenant verification
    if (user.role === 'EMPLOYEE' && app.employeeId !== user.employeeId) {
      throw new ForbiddenException('Access denied: You can only manage your own applications.');
    }
    if (user.role.startsWith('HR_') && app.organizationId !== user.organizationId) {
      throw new ForbiddenException('Access denied: Application belongs to another organization.');
    }

    const currentStatus = app.status as ApplicationStatus;

    // 2. Terminal state check
    if (currentStatus === ApplicationStatus.DISBURSED) {
      throw new BadRequestException('Cannot transition application: Already disbursed (terminal state).');
    }
    if (currentStatus === ApplicationStatus.REJECTED || currentStatus === ApplicationStatus.CANCELLED) {
      throw new BadRequestException(`Cannot transition application: Terminal state ${currentStatus}.`);
    }

    // 3. Centralized state machine transition validation
    if (!canTransitionApplication(currentStatus, toStatus)) {
      throw new BadRequestException(
        `Invalid loan state transition: Cannot move application from ${currentStatus} to ${toStatus}.`,
      );
    }

    // 4. Role-based transition authorization
    if (user.role === 'EMPLOYEE') {
      const allowedEmployeeTransitions = [
        ApplicationStatus.SUBMITTED,
        ApplicationStatus.OFFER_ACCEPTED,
        ApplicationStatus.ESIGN_PENDING,
        ApplicationStatus.MANDATE_PENDING,
        ApplicationStatus.CANCELLED,
      ];
      if (!allowedEmployeeTransitions.includes(toStatus)) {
        throw new ForbiddenException(`Employees are not permitted to transition application to ${toStatus}.`);
      }
    }

    let isManualOverride = false;
    let effectiveRole = user.role;

    // 5. NBFC Approval & Disbursement Authority
    if (toStatus === ApplicationStatus.APPROVED || toStatus === ApplicationStatus.DISBURSED) {
      if (user.role !== 'NBFC_WEBHOOK') {
        if (user.role !== 'DADA_ADMIN' && user.role !== 'DADA_SUPER_ADMIN') {
          throw new ForbiddenException(
            `Final lending approval and disbursement authority rests exclusively with partner NBFCs. Role ${user.role} is not permitted to approve or disburse loans.`,
          );
        }

        // DADA_ADMIN manual override requires rigorous audit reason
        if (!remarks || remarks.trim().length < 15) {
          throw new BadRequestException(
            'Manual NBFC approval/disbursement override requires an explicit audit reason of at least 15 characters.',
          );
        }

        isManualOverride = true;
        effectiveRole = 'DADA_ADMIN_OVERRIDE';
      }
    }

    // 6. Duplicate disbursement protection
    if (toStatus === ApplicationStatus.DISBURSED) {
      if (app.loan) {
        throw new BadRequestException('Duplicate disbursement rejected: A loan record already exists for this application.');
      }
      if (currentStatus !== ApplicationStatus.DISBURSEMENT_PENDING) {
        throw new BadRequestException('Disbursement can only occur when status is DISBURSEMENT_PENDING.');
      }
    }

    const updated = await this.prisma.$transaction(async (tx) => {
      if (isManualOverride) {
        await tx.auditEvent.create({
          data: {
            organizationId: app.organizationId,
            userId: user.id,
            action: 'DADA_ADMIN_MANUAL_OVERRIDE_EXCEPTION',
            resourceType: 'LOAN_APPLICATION',
            resourceId: app.id,
            metadataJson: JSON.stringify({
              fromStatus: currentStatus,
              toStatus,
              remarks,
              actorUserId: user.id,
              actorRole: user.role,
              timestamp: new Date().toISOString(),
            }),
          },
        });
      }

      if (toStatus === ApplicationStatus.OFFER_ACCEPTED) {
        if (!app.approvedAmountPaise || app.approvedAmountPaise <= 0) {
          throw new BadRequestException(
            'Cannot accept KFS offer: No NBFC-sanctioned credit terms recorded on this application.',
          );
        }

        // Create immutable statutory borrower consent record capturing exact NBFC terms
        await tx.consentRecord.create({
          data: {
            userId: user.id,
            purpose: 'KFS_ACCEPTANCE',
            consentVersion: app.kfsDocumentId || `KFS-${app.applicationNumber}-v1.0`,
            ipAddress: user.ip || '127.0.0.1',
            userAgent: user.userAgent || 'DADA_PORTAL_WEB',
          },
        });

        // Record immutable audit event capturing full sanctioned KFS financial parameters
        await tx.auditEvent.create({
          data: {
            organizationId: app.organizationId,
            userId: user.id,
            action: 'BORROWER_KFS_STATUTORY_ACCEPTANCE',
            resourceType: 'LOAN_APPLICATION',
            resourceId: app.id,
            metadataJson: JSON.stringify({
              applicationNumber: app.applicationNumber,
              productType: app.productType,
              sanctionedPrincipalPaise: app.approvedAmountPaise,
              interestRatePercent: app.interestRatePercent || 0,
              processingFeePaise: app.processingFeePaise || 0,
              monthlyEmiPaise: app.monthlyEmiPaise || app.approvedAmountPaise,
              tenureMonths: app.tenureMonths || 1,
              nbfcPartnerId: app.nbfcPartnerId,
              kfsDocumentId: app.kfsDocumentId || `KFS-${app.applicationNumber}-v1.0`,
              acceptedTimestamp: new Date().toISOString(),
              legalDeclaration:
                'Borrower confirms statutory review and acceptance of Key Fact Statement (KFS) terms underwritten directly by partner NBFC.',
            }),
          },
        });
      }

      return tx.loanApplication.update({
        where: { id },
        data: {
          status: toStatus,
          kfsAcceptedAt: toStatus === ApplicationStatus.OFFER_ACCEPTED ? new Date() : undefined,
          statusHistory: {
            create: {
              fromStatus: currentStatus,
              toStatus,
              changedByRole: effectiveRole,
              remarks: remarks || `Transitioned to ${toStatus} by ${effectiveRole}`,
            },
          },
        },
        include: { statusHistory: { orderBy: { createdAt: 'asc' } } },
      });
    });

    if (this.notificationsService) {
      const amountPaise = app.approvedAmountPaise || app.requestedAmountPaise;
      const amountInr = Math.round(amountPaise / 100).toLocaleString('en-IN');
      const productLabel = app.productType === 'EWA' ? 'EWA withdrawal' : 'Payroll Loan';

      const stepMap: Partial<
        Record<
          ApplicationStatus,
          { title: string; message: string; type: NotificationType; stepLabel: string; linkUrl?: string }
        >
      > = {
        [ApplicationStatus.SUBMITTED]: {
          title: 'Application Submitted',
          message: `Your ${productLabel} application (${app.applicationNumber}) for ₹${amountInr} has been submitted.`,
          type: 'INFO',
          stepLabel: 'Submitted',
        },
        [ApplicationStatus.APPROVED]: {
          title: 'Loan Application Approved!',
          message: `Great news! Your ${productLabel} application (${app.applicationNumber}) for ₹${amountInr} has been approved. Please review and accept your Key Fact Statement (KFS).`,
          type: 'SUCCESS',
          stepLabel: 'Approved',
        },
        [ApplicationStatus.OFFER_ACCEPTED]: {
          title: 'Key Fact Statement (KFS) Accepted',
          message: `You have accepted the KFS & loan offer for ${app.applicationNumber} (₹${amountInr}). Proceed to e-Sign and mandate setup.`,
          type: 'SUCCESS',
          stepLabel: 'Offer Accepted',
        },
        [ApplicationStatus.ESIGN_PENDING]: {
          title: 'Action Required: e-Sign Agreement',
          message: `Your loan agreement for ${app.applicationNumber} is ready. Please complete digital e-Sign to move closer to disbursement.`,
          type: 'WARNING',
          stepLabel: 'e-Sign Pending',
        },
        [ApplicationStatus.MANDATE_PENDING]: {
          title: 'Action Required: e-NACH Mandate Setup',
          message: `Please complete the e-NACH repayment mandate for ${app.applicationNumber} so funds can be released to your salary account.`,
          type: 'WARNING',
          stepLabel: 'Mandate Pending',
        },
        [ApplicationStatus.READY_FOR_DISBURSEMENT]: {
          title: 'Ready for Disbursement',
          message: `All verifications and documents for ${app.applicationNumber} are complete. Your loan is queued for disbursement.`,
          type: 'SUCCESS',
          stepLabel: 'Ready for Disbursement',
        },
        [ApplicationStatus.DISBURSEMENT_PENDING]: {
          title: 'Disbursement Initiated',
          message: `Disbursement of ₹${amountInr} for ${app.applicationNumber} has been initiated to your verified salary bank account.`,
          type: 'INFO',
          stepLabel: 'Disbursement Pending',
        },
        [ApplicationStatus.DISBURSED]: {
          title: 'Loan Disbursed!',
          message: `₹${amountInr} for application ${app.applicationNumber} has been disbursed directly to your salary bank account.`,
          type: 'SUCCESS',
          stepLabel: 'Disbursed',
          linkUrl: '/employee/loans',
        },
        [ApplicationStatus.REJECTED]: {
          title: 'Loan Application Declined',
          message: `Your ${productLabel} application (${app.applicationNumber}) could not be approved.${remarks ? ` Reason: ${remarks}` : ''}`,
          type: 'ALERT',
          stepLabel: 'Declined',
        },
        [ApplicationStatus.CANCELLED]: {
          title: 'Loan Application Cancelled',
          message: `Your ${productLabel} application (${app.applicationNumber}) has been cancelled.`,
          type: 'WARNING',
          stepLabel: 'Cancelled',
        },
      };

      const cfg = stepMap[toStatus];
      if (cfg) {
        await this.notificationsService.notifyEmployeeLoanStep({
          employeeId: app.employeeId,
          title: cfg.title,
          message: cfg.message,
          type: cfg.type,
          linkUrl: cfg.linkUrl || '/employee/applications',
          applicationNumber: app.applicationNumber,
          productType: app.productType,
          stepLabel: cfg.stepLabel,
          amountPaise,
        });
      }
    }

    return updated;
  }
}
