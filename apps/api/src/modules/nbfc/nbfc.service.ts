import {
  Injectable,
  Logger,
  BadRequestException,
  NotFoundException,
  UnauthorizedException,
  ForbiddenException,
  OnModuleInit,
  Optional,
} from '@nestjs/common';
import { PrismaService } from '../../common/prisma.service';
import { PaginationQuery, parsePagination, formatPaginatedResult } from '../../common/pagination';
import { ApplicationStatus, canTransitionApplication } from '@dada/contracts';
import * as crypto from 'crypto';
import { IncredNbfcAdapter } from './providers/incred-nbfc.adapter';
import {
  NotificationsService,
  NotificationType,
} from '../notifications/notifications.service';
import { OutboxQueueService } from '../queue/outbox-queue.service';
import { API_OUTBOX_TOPICS, OutboxStatus } from '../queue/queue.constants';
import {
  decryptTransientSecret,
  encryptTransientSecret,
} from '../../common/transient-crypto';
import {
  IncredGender,
  IncredResidenceType,
  IncredSubmitAndPollResult,
  IncredWebhookPayload,
} from './providers/incred.types';

const APPLICATION_STATE_RANKS: Record<string, number> = {
  DRAFT: 0,
  SUBMITTED: 1,
  ELIGIBILITY_CHECK_PENDING: 2,
  ELIGIBLE: 3,
  KYC_PENDING: 4,
  KYC_VERIFIED: 5,
  SENT_TO_NBFC: 6,
  NBFC_REVIEW_PENDING: 7,
  APPROVED: 8,
  OFFER_ACCEPTED: 9,
  ESIGN_PENDING: 10,
  MANDATE_PENDING: 11,
  READY_FOR_DISBURSEMENT: 12,
  DISBURSEMENT_PENDING: 13,
  DISBURSED: 14,
  REJECTED: 15,
  CANCELLED: 16,
  FAILED: 17,
};

@Injectable()
export class NbfcService implements OnModuleInit {
  private readonly logger = new Logger(NbfcService.name);

  constructor(
    private prisma: PrismaService,
    @Optional() private incredAdapter?: IncredNbfcAdapter,
    @Optional() private notificationsService?: NotificationsService,
    @Optional() private outboxQueue?: OutboxQueueService,
  ) {}

  onModuleInit() {
    if (!this.outboxQueue) return;

    this.outboxQueue.registerHandler(API_OUTBOX_TOPICS.NBFC_INCRED_SUBMIT, async (data) => {
      const unmaskedPan = data.encryptedPan
        ? decryptTransientSecret(String(data.encryptedPan))
        : String(data.unmaskedPan || '');

      const res = await this.submitToIncred(data.applicationId, {
        unmaskedPan,
        pincode: data.pincode,
        residenceType: data.residenceType,
        bureauConsentGranted: Boolean(data.bureauConsentGranted),
        bureauConsentAt: data.bureauConsentAt,
        skipDedupe: Boolean(data.skipDedupe),
      });

      // If InCred offer status is still PENDING after poll retries, throw only if we haven't timed out;
      // otherwise leave application in NBFC_REVIEW_PENDING awaiting webhook.
      if (res?.offerStatus?.status === 'ERROR') {
        throw new Error(res.offerStatus.errorMessage || 'InCred offer polling returned ERROR.');
      }
    });

    this.outboxQueue.registerHandler(API_OUTBOX_TOPICS.WEBHOOK_INCRED_PROCESS, async (data) => {
      await this.replayWebhookEvent(String(data.webhookEventId));
    });

    this.outboxQueue.registerHandler(API_OUTBOX_TOPICS.WEBHOOK_NBFC_PROCESS, async (data) => {
      await this.replayWebhookEvent(String(data.webhookEventId));
    });

    this.outboxQueue.registerWebhookReplayer(async (webhookEventId) => {
      await this.replayWebhookEvent(webhookEventId);
    });
  }

  async getPartners(query?: PaginationQuery) {
    const parsed = parsePagination(query, {
      allowedSortFields: ['createdAt', 'updatedAt', 'name', 'code', 'isActive'],
      defaultSortBy: 'createdAt',
      defaultSortOrder: 'desc',
    });

    const [rows, total] = await Promise.all([
      this.prisma.nBFCPartner.findMany({
        include: {
          _count: {
            select: { applications: true, loans: true },
          },
        },
        orderBy: parsed.orderBy,
        ...(parsed.isPaginated ? { skip: parsed.skip, take: parsed.take } : {}),
      }),
      parsed.isPaginated ? this.prisma.nBFCPartner.count() : Promise.resolve(0),
    ]);

    return formatPaginatedResult(rows, parsed.isPaginated ? total : rows.length, parsed);
  }

  /**
   * Helper to verify HMAC-SHA256 signature against webhook raw body and partner secret
   */
  verifyHmacSignature(rawPayload: string, signature: string, secret: string): boolean {
    try {
      const computed = crypto.createHmac('sha256', secret).update(rawPayload).digest('hex');
      const sigBuf = Buffer.from(signature.trim().toLowerCase(), 'hex');
      const compBuf = Buffer.from(computed.toLowerCase(), 'hex');

      if (sigBuf.length !== compBuf.length) {
        return false;
      }
      return crypto.timingSafeEqual(sigBuf, compBuf);
    } catch {
      return false;
    }
  }

  private validateAndVerifyStandardWebhook(
    payload: any,
    signature?: string,
    rawBodyString?: string,
  ): Promise<{ rawPayload: string; eventId: string }> {
    return (async () => {
      const isProductionOrStaging =
        process.env.NODE_ENV === 'production' || process.env.NODE_ENV === 'staging';

      if (!payload.isSimulated && isProductionOrStaging && !rawBodyString) {
        throw new UnauthorizedException(
          'Security Policy Violation: Raw request body string is strictly required for HMAC signature verification in production/staging. JSON stringification fallback is prohibited.',
        );
      }

      const rawPayload = rawBodyString || JSON.stringify(payload);
      const eventId = payload.eventId || `EVT_${Date.now()}`;

      // 1. Simulator Production Guard
      if (payload.isSimulated) {
        if (process.env.NODE_ENV === 'production' || process.env.NODE_ENV === 'staging') {
          throw new ForbiddenException(
            'NBFC Simulator is strictly disabled in production and staging environments.',
          );
        }
      } else {
        // 2. Strict HMAC Verification for External Partner Webhooks
        if (!signature) {
          throw new UnauthorizedException('Missing NBFC webhook signature header (x-nbfc-signature).');
        }

        // 3. Timestamp Replay-Window Validation (Strict ±5 minutes)
        if (!payload.timestamp) {
          throw new UnauthorizedException('Missing required timestamp in webhook payload.');
        }
        const eventTime = new Date(payload.timestamp).getTime();
        if (isNaN(eventTime)) {
          throw new UnauthorizedException('Invalid webhook timestamp format.');
        }
        const now = Date.now();
        const driftMs = Math.abs(now - eventTime);
        if (driftMs > 5 * 60 * 1000) {
          throw new UnauthorizedException('Webhook timestamp outside acceptable replay window (±5 minutes).');
        }

        // Lookup partner secret
        const partner = await this.prisma.nBFCPartner.findFirst({
          where: {
            OR: [
              { code: payload.source || '' },
              { name: payload.source || '' },
            ],
          },
        });

        const secret =
          partner?.webhookSecret ||
          process.env.INCRED_WEBHOOK_TOKEN ||
          'incred_webhook_secret_token_2026';

        const isValid = this.verifyHmacSignature(rawPayload, signature, secret);
        if (!isValid) {
          throw new UnauthorizedException('Invalid NBFC webhook HMAC signature.');
        }
      }

      return { rawPayload, eventId };
    })();
  }

  /**
   * Verified NBFC Webhook receiver with HMAC signature verification, Timestamp Replay-Window Validation,
   * Idempotency, Database-level Deduplication, and Out-of-Order Regression Protection.
   */
  async processWebhook(payload: any, signature?: string, rawBodyString?: string) {
    const { rawPayload, eventId } = await this.validateAndVerifyStandardWebhook(
      payload,
      signature,
      rawBodyString,
    );

    // 4. Idempotency & Database-Level Event ID Deduplication
    const existingIdempotency = await this.prisma.idempotencyRecord.findUnique({
      where: { key: eventId },
    });
    if (existingIdempotency) {
      return { status: 'IDEMPOTENT_IGNORED', message: 'Webhook already processed' };
    }

    const existingWebhookEvent = await this.prisma.webhookEvent.findUnique({
      where: { eventId },
    });
    if (existingWebhookEvent) {
      return { status: 'IDEMPOTENT_IGNORED', message: 'Webhook event ID already processed' };
    }

    // 5. Persist Webhook Event with unique eventId
    let webhookEvent: any;
    try {
      webhookEvent = await this.prisma.webhookEvent.create({
        data: {
          eventId,
          source: payload.source || 'INCRED_FINANCE',
          eventType: payload.eventType,
          payloadJson: rawPayload,
          signature,
          status: 'PENDING',
        },
      });
    } catch (err: any) {
      // Handle race condition on unique eventId
      if (err.code === 'P2002') {
        return { status: 'IDEMPOTENT_IGNORED', message: 'Duplicate webhook event ID caught by database constraint' };
      }
      throw err;
    }

    return this.executeStandardWebhookMutation(webhookEvent, payload, eventId);
  }

  async ingestWebhookAsync(payload: any, signature?: string, rawBodyString?: string) {
    const { rawPayload, eventId } = await this.validateAndVerifyStandardWebhook(
      payload,
      signature,
      rawBodyString,
    );

    const existingIdempotency = await this.prisma.idempotencyRecord.findUnique({
      where: { key: eventId },
    });
    if (existingIdempotency) {
      return { status: 'IDEMPOTENT_IGNORED', eventId };
    }

    const existingWebhookEvent = await this.prisma.webhookEvent.findUnique({
      where: { eventId },
    });
    if (existingWebhookEvent) {
      return { status: 'IDEMPOTENT_IGNORED', eventId };
    }

    let webhookEvent: any;
    try {
      webhookEvent = await this.prisma.webhookEvent.create({
        data: {
          eventId,
          source: payload.source || 'INCRED_FINANCE',
          eventType: payload.eventType,
          payloadJson: rawPayload,
          signature,
          status: 'PENDING',
        },
      });
    } catch (err: any) {
      if (err.code === 'P2002') {
        return { status: 'IDEMPOTENT_IGNORED', eventId };
      }
      throw err;
    }

    if (this.outboxQueue) {
      await this.outboxQueue.enqueue(
        API_OUTBOX_TOPICS.WEBHOOK_NBFC_PROCESS,
        { webhookEventId: webhookEvent.id },
        { idempotencyKey: `webhook:${webhookEvent.id}` },
      );
      return { status: 'ACCEPTED', eventId, webhookEventId: webhookEvent.id };
    }

    return this.executeStandardWebhookMutation(webhookEvent, payload, eventId);
  }

  private async executeStandardWebhookMutation(webhookEvent: any, payload: any, eventId: string) {

    try {
      const { applicationId, eventType, data } = payload;
      const app = await this.prisma.loanApplication.findUnique({
        where: { id: applicationId },
        include: { payrollLoanDetails: true, ewaDetails: true, loan: true },
      });

      if (!app) throw new NotFoundException(`Application ${applicationId} not found`);

      let targetStatus: ApplicationStatus;
      if (eventType === 'APPLICATION_APPROVED') {
        targetStatus = ApplicationStatus.APPROVED;
      } else if (eventType === 'APPLICATION_REJECTED') {
        targetStatus = ApplicationStatus.REJECTED;
      } else if (eventType === 'DISBURSEMENT_CONFIRMED') {
        targetStatus = ApplicationStatus.DISBURSED;
      } else {
        throw new BadRequestException(`Unrecognized webhook eventType: ${eventType}`);
      }

      const currentStatus = app.status as ApplicationStatus;
      const currentRank = (APPLICATION_STATE_RANKS as any)[currentStatus] ?? 0;
      const targetRank = (APPLICATION_STATE_RANKS as any)[targetStatus] ?? 0;

      // Duplicate check for terminal/disbursed state
      if (targetStatus === ApplicationStatus.DISBURSED && (currentStatus === ApplicationStatus.DISBURSED || app.loan)) {
        return { status: 'DUPLICATE_IGNORED', message: 'Application is already disbursed.' };
      }

      // Out-of-order check: if current state is already further in the lifecycle than incoming approval/event
      if (currentRank >= targetRank && targetStatus === ApplicationStatus.APPROVED && currentStatus !== targetStatus) {
        return {
          status: 'OUT_OF_ORDER_IGNORED',
          message: `Current application status ${currentStatus} supersedes incoming event ${eventType}. Status was not regressed.`,
        };
      }

      // Explicit finite state machine transition matrix validation
      if (!canTransitionApplication(currentStatus, targetStatus)) {
        return {
          status: 'INVALID_TRANSITION_IGNORED',
          message: `State transition rejected: State machine prohibits transitioning application ${applicationId} from current state ${currentStatus} to ${targetStatus}. Terminal states (REJECTED/CANCELLED/DISBURSED) and illegal forward skips are strictly preserved.`,
        };
      }

      if (eventType === 'APPLICATION_APPROVED') {
        const approvedPaise = data?.approvedAmountPaise || app.requestedAmountPaise;
        await this.prisma.loanApplication.update({
          where: { id: applicationId },
          data: {
            status: ApplicationStatus.APPROVED,
            approvedAmountPaise: approvedPaise,
            statusHistory: {
              create: {
                fromStatus: app.status,
                toStatus: ApplicationStatus.APPROVED,
                changedByRole: 'NBFC_WEBHOOK',
                remarks: `Approved by ${payload.source || 'Lending Partner'}. Terms accepted.`,
              },
            },
          },
        });
        if (this.notificationsService) {
          const amountInr = Math.round(approvedPaise / 100).toLocaleString('en-IN');
          await this.notificationsService.notifyEmployeeLoanStep({
            employeeId: app.employeeId,
            title: 'Loan Application Approved!',
            message: `Your ${app.productType === 'EWA' ? 'EWA withdrawal' : 'Payroll Loan'} (${app.applicationNumber}) for ₹${amountInr} has been approved by our Lending partner. Review your Key Fact Statement (KFS) to proceed.`,
            type: 'SUCCESS',
            linkUrl: '/employee/applications',
            applicationNumber: app.applicationNumber,
            productType: app.productType,
            stepLabel: 'Approved by Lender',
            amountPaise: approvedPaise,
            whatsappEvent: 'SANCTIONED',
          });
        }
      } else if (eventType === 'APPLICATION_REJECTED') {
        const reason = data?.rejectionReason || 'Underwriting criteria not met.';
        await this.prisma.loanApplication.update({
          where: { id: applicationId },
          data: {
            status: ApplicationStatus.REJECTED,
            rejectionReason: reason,
            statusHistory: {
              create: {
                fromStatus: app.status,
                toStatus: ApplicationStatus.REJECTED,
                changedByRole: 'NBFC_WEBHOOK',
                remarks: data?.rejectionReason || 'Rejected by Lending partner risk policy.',
              },
            },
          },
        });
        if (this.notificationsService) {
          await this.notificationsService.notifyEmployeeLoanStep({
            employeeId: app.employeeId,
            title: 'Loan Application Declined',
            message: `Your ${app.productType === 'EWA' ? 'EWA withdrawal' : 'Payroll Loan'} (${app.applicationNumber}) was not approved by the Lending partner. Reason: ${reason}`,
            type: 'ALERT',
            linkUrl: '/employee/applications',
            applicationNumber: app.applicationNumber,
            productType: app.productType,
            stepLabel: 'Declined',
            amountPaise: app.requestedAmountPaise,
          });
        }
      } else if (eventType === 'DISBURSEMENT_CONFIRMED') {
        const utr = data?.utrNumber || `CMS${Date.now()}`;
        const disbursedDate = new Date();

        // Transactional Execution: Loan + Schedules + App update + Webhook event + Idempotency
        await this.prisma.$transaction(async (tx) => {
          const loan = await tx.loan.create({
            data: {
              loanAccountNumber: `LN-${app.productType}-${Date.now().toString().slice(-6)}`,
              applicationId: app.id,
              employeeId: app.employeeId,
              nbfcPartnerId: app.nbfcPartnerId || 'incred-finance-id',
              productType: app.productType,
              principalPaise: app.approvedAmountPaise || app.requestedAmountPaise,
              interestRatePercent: app.interestRatePercent || 0,
              tenureMonths: app.tenureMonths || 1,
              monthlyEmiPaise: app.monthlyEmiPaise || app.requestedAmountPaise,
              totalRepayablePaise:
                app.productType === 'EWA'
                  ? app.requestedAmountPaise
                  : (app.payrollLoanDetails?.totalRepaymentPaise || app.requestedAmountPaise),
              totalPaidPaise: 0,
              outstandingPaise:
                app.productType === 'EWA'
                  ? app.requestedAmountPaise
                  : (app.payrollLoanDetails?.totalRepaymentPaise || app.requestedAmountPaise),
              disbursementUtr: utr,
              disbursedAt: disbursedDate,
              status: 'ACTIVE',
            },
          });

          // Generate Repayment Schedules
          const tenure = app.tenureMonths || 1;
          for (let i = 1; i <= tenure; i++) {
            await tx.repaymentSchedule.create({
              data: {
                loanId: loan.id,
                installmentNumber: i,
                dueDate: new Date(disbursedDate.getFullYear(), disbursedDate.getMonth() + i + 1, 0),
                principalPaise: Math.round(loan.principalPaise / tenure),
                interestPaise: Math.round((loan.totalRepayablePaise - loan.principalPaise) / tenure),
                totalDuePaise: loan.monthlyEmiPaise,
                paidPaise: 0,
                status: 'PENDING',
              },
            });
          }

          await tx.loanApplication.update({
            where: { id: applicationId },
            data: {
              status: ApplicationStatus.DISBURSED,
              disbursedAt: disbursedDate,
              statusHistory: {
                create: {
                  fromStatus: app.status,
                  toStatus: ApplicationStatus.DISBURSED,
                  changedByRole: 'NBFC_WEBHOOK',
                  remarks: `Disbursement confirmed by Lender. External Bank UTR: ${utr}. Funds credited directly to employee salary account.`,
                },
              },
            },
          });

          await tx.webhookEvent.update({
            where: { id: webhookEvent.id },
            data: { status: 'PROCESSED', processedAt: new Date() },
          });

          await tx.idempotencyRecord.create({
            data: {
              key: eventId,
              operationName: `WEBHOOK_${payload.eventType}`,
              responseJson: JSON.stringify({ status: 'SUCCESS', applicationId, loanId: loan.id }),
            },
          });
        });

        if (this.notificationsService) {
          const disbursedPaise = app.approvedAmountPaise || app.requestedAmountPaise;
          const amountInr = Math.round(disbursedPaise / 100).toLocaleString('en-IN');
          await this.notificationsService.notifyEmployeeLoanStep({
            employeeId: app.employeeId,
            title: 'Funds Disbursed to Your Bank Account!',
            message: `₹${amountInr} for application ${app.applicationNumber} has been credited directly to your salary bank account (UTR: ${utr}).`,
            type: 'SUCCESS',
            linkUrl: '/employee/loans',
            applicationNumber: app.applicationNumber,
            productType: app.productType,
            stepLabel: 'Disbursed',
            amountPaise: disbursedPaise,
            whatsappEvent: 'DISBURSED',
            disbursementUtr: utr,
          });
        }

        return { status: 'PROCESSED', eventId };
      }

      await this.prisma.webhookEvent.update({
        where: { id: webhookEvent.id },
        data: { status: 'PROCESSED', processedAt: new Date() },
      });

      const existingIdem = await this.prisma.idempotencyRecord.findUnique({
        where: { key: eventId },
      });
      if (!existingIdem) {
        await this.prisma.idempotencyRecord.create({
          data: {
            key: eventId,
            operationName: `WEBHOOK_${payload.eventType}`,
            responseJson: JSON.stringify({ status: 'SUCCESS', applicationId }),
          },
        });
      }

      return { status: 'PROCESSED', eventId };
    } catch (err: any) {
      if (webhookEvent?.id) {
        await this.prisma.webhookEvent.update({
          where: { id: webhookEvent.id },
          data: { status: 'FAILED', errorMessage: err.message },
        });
      }
      throw err;
    }
  }

  /**
   * Interactive Simulator for Dada Admin & Demos:
   * Blocked in production / staging.
   */
  async simulateAction(data: { applicationId: string; action: 'APPROVE' | 'REJECT' | 'DISBURSE'; remarks?: string }) {
    if (process.env.NODE_ENV === 'production' || process.env.NODE_ENV === 'staging') {
      throw new ForbiddenException(
        'NBFC Simulator is strictly disabled in production and staging environments.',
      );
    }

    const app = await this.prisma.loanApplication.findUnique({
      where: { id: data.applicationId },
      include: { nbfcPartner: true },
    });

    if (!app) throw new NotFoundException('Application not found');

    const eventMap = {
      APPROVE: 'APPLICATION_APPROVED',
      REJECT: 'APPLICATION_REJECTED',
      DISBURSE: 'DISBURSEMENT_CONFIRMED',
    };

    const webhookPayload = {
      eventId: `SIM_${Date.now()}`,
      source: app.nbfcPartner?.code || 'INCRED_FINANCE',
      eventType: eventMap[data.action],
      applicationId: app.id,
      timestamp: new Date().toISOString(),
      isSimulated: true,
      data: {
        utrNumber: `MOCK-CMS-${Date.now()}`,
        rejectionReason: data.remarks || 'Simulated rejection by policy rules',
      },
    };

    return this.processWebhook(webhookPayload);
  }

  // ===========================================================================
  // InCred Personal Loans (PL_OMNI) — Offer API Journey v3.2 Integration
  // ===========================================================================

  private getIncredAdapter(): IncredNbfcAdapter {
    if (!this.incredAdapter) {
      this.incredAdapter = new IncredNbfcAdapter();
    }
    return this.incredAdapter;
  }

  private assertApplicationAccess(app: { employeeId: string; organizationId: string }, user?: any) {
    if (!user) return;
    if (user.role === 'EMPLOYEE' && app.employeeId !== user.employeeId) {
      throw new ForbiddenException('Access denied: You can only manage your own applications.');
    }
    if (user.role?.startsWith('HR_') && app.organizationId !== user.organizationId) {
      throw new ForbiddenException('Access denied: Application belongs to another organization.');
    }
  }

  private async loadAndValidateIncredContext(
    applicationId: string,
    pincodeOverride?: string,
    user?: any,
  ) {
    const app = await this.prisma.loanApplication.findUnique({
      where: { id: applicationId },
      include: {
        employee: {
          include: {
            user: true,
            salaryRecords: { orderBy: [{ year: 'desc' }, { month: 'desc' }], take: 1 },
          },
        },
      },
    });

    if (!app) {
      throw new NotFoundException(`Application ${applicationId} not found.`);
    }
    this.assertApplicationAccess(app, user);
    if (app.productType !== 'PAYROLL_LOAN') {
      throw new BadRequestException(
        'InCred PL_OMNI only supports PAYROLL_LOAN products. EWA applications must route to an EWA-enabled NBFC.',
      );
    }

    const emp = app.employee;
    const pincode = pincodeOverride || emp.pincode;
    if (!pincode) {
      throw new BadRequestException(
        'Residential 6-digit pincode is required on the employee profile or request payload for InCred.',
      );
    }
    if (!emp.dateOfBirth) {
      throw new BadRequestException('Employee date of birth is required for InCred.');
    }

    const latestSalaryPaise = emp.salaryRecords?.[0]?.monthlyNetPaise || 0;
    const netMonthlySalaryInr = Math.round(latestSalaryPaise / 100);
    if (netMonthlySalaryInr <= 0) {
      throw new BadRequestException('Active net monthly salary record is required for InCred.');
    }

    const genderRaw = (emp.gender || 'M').trim().toUpperCase();
    const gender: IncredGender = genderRaw.startsWith('F') ? 'F' : 'M';

    return {
      app,
      emp,
      pincode,
      dateOfBirth: emp.dateOfBirth,
      netMonthlySalaryInr,
      gender,
    };
  }

  /**
   * Enqueues an InCred PL_OMNI Offer API Journey in the durable OutboxEvent queue.
   * Performs upfront validation synchronously and encrypts unmasked PAN before persistence.
   */
  async enqueueIncredSubmit(
    applicationId: string,
    input: {
      unmaskedPan: string;
      pincode?: string;
      residenceType?: IncredResidenceType;
      bureauConsentGranted: boolean;
      bureauConsentAt?: string;
      skipDedupe?: boolean;
    },
    user?: any,
  ) {
    if (!input?.unmaskedPan || !/^[A-Za-z]{5}[0-9]{4}[A-Za-z]$/.test(input.unmaskedPan.trim())) {
      throw new BadRequestException('Valid 10-character PAN is required.');
    }
    if (!input.bureauConsentGranted) {
      throw new BadRequestException('Explicit bureau pull consent is required.');
    }

    const { app } = await this.loadAndValidateIncredContext(applicationId, input.pincode, user);

    if (!this.outboxQueue) {
      const result = await this.submitToIncred(applicationId, input);
      return {
        queued: false,
        deduplicated: false,
        applicationId: app.id,
        applicationNumber: app.applicationNumber,
        status: app.status,
        result,
      };
    }

    const encryptedPan = encryptTransientSecret(input.unmaskedPan.trim().toUpperCase());
    const enqueued = await this.outboxQueue.enqueue(
      API_OUTBOX_TOPICS.NBFC_INCRED_SUBMIT,
      {
        applicationId: app.id,
        encryptedPan,
        pincode: input.pincode,
        residenceType: input.residenceType,
        bureauConsentGranted: input.bureauConsentGranted,
        bureauConsentAt: input.bureauConsentAt || new Date().toISOString(),
        skipDedupe: Boolean(input.skipDedupe),
      },
      {
        idempotencyKey: `incred-submit:${app.id}`,
        sanitizeOnCompleteFields: ['encryptedPan'],
      },
    );

    return {
      queued: true,
      jobId: enqueued.eventId,
      deduplicated: enqueued.deduplicated,
      applicationId: app.id,
      applicationNumber: app.applicationNumber,
      status: app.status,
    };
  }

  /**
   * Returns live application & queued InCred job status for frontend polling.
   */
  async getIncredSubmitStatus(applicationId: string, user?: any) {
    const app = await this.prisma.loanApplication.findUnique({
      where: { id: applicationId },
    });

    if (!app) {
      throw new NotFoundException(`Application ${applicationId} not found.`);
    }

    if (user) {
      if (user.role === 'EMPLOYEE' && app.employeeId !== user.employeeId) {
        throw new ForbiddenException('Access denied: You can only view your own applications.');
      }
      if (user.role?.startsWith('HR_') && app.organizationId !== user.organizationId) {
        throw new ForbiddenException('Access denied: Application belongs to another organization.');
      }
    }

    let offers: any[] = [];
    if (app.nbfcOfferJson) {
      try {
        offers = JSON.parse(app.nbfcOfferJson);
      } catch {
        offers = [];
      }
    }

    const job = this.outboxQueue
      ? await this.outboxQueue.findLatestJobByIdempotencyKey(
          API_OUTBOX_TOPICS.NBFC_INCRED_SUBMIT,
          `incred-submit:${applicationId}`,
        )
      : null;

    return {
      applicationId: app.id,
      applicationNumber: app.applicationNumber,
      status: app.status,
      nbfcApplicationRef: app.nbfcApplicationRef,
      nbfcCustomerId: app.nbfcCustomerId,
      nbfcOfferRequestId: app.nbfcOfferRequestId,
      offers,
      rejectionReason: app.rejectionReason,
      jobStatus: job?.status || null,
      jobError: job?.lastError || null,
      retryCount: job?.retryCount ?? 0,
    };
  }

  /**
   * Submits a MintBridge PAYROLL_LOAN application through InCred's Offer API Journey:
   *  1. Optional hashed Dedupe check (SHA-256 mobile + PAN)
   *  2. Initiate Application (API 2) -> stores APPLICATION_ID & CUSTOMER_ID
   *  3. Pull Bureau & Request Offer (API 3) -> stores REQUEST_ID & ConsentRecord
   *  4. Poll Offer Status (API 4: 5s, 10s, 15s) -> updates LoanApplication & generates Login Link
   *
   * Step-resumable and idempotent: safe to retry after partial crashes without creating duplicate InCred applications.
   */
  async submitToIncred(
    applicationId: string,
    input: {
      unmaskedPan: string;
      pincode?: string;
      residenceType?: IncredResidenceType;
      bureauConsentGranted: boolean;
      bureauConsentAt?: string;
      skipDedupe?: boolean;
    },
    user?: any,
  ): Promise<IncredSubmitAndPollResult> {
    const adapter = this.getIncredAdapter();
    const { app, emp, pincode, dateOfBirth, netMonthlySalaryInr, gender } =
      await this.loadAndValidateIncredContext(applicationId, input.pincode, user);

    // Settled state guard: already APPROVED with offers
    if (
      app.status === ApplicationStatus.APPROVED &&
      app.nbfcOfferJson &&
      app.nbfcCustomerId &&
      app.nbfcApplicationRef
    ) {
      let parsedOffers: any[] = [];
      try {
        parsedOffers = JSON.parse(app.nbfcOfferJson);
      } catch {
        parsedOffers = [];
      }
      const loginLink = await adapter.generateLoginLink(app.nbfcApplicationRef);
      return {
        dedupe: { isAllowed: true },
        init: {
          applicationId: app.nbfcApplicationRef,
          customerId: app.nbfcCustomerId,
          partnerReference: app.applicationNumber,
        },
        ...(app.nbfcOfferRequestId
          ? {
              offerRequest: {
                applicationId: app.nbfcApplicationRef,
                requestId: app.nbfcOfferRequestId,
              },
            }
          : {}),
        offerStatus: {
          applicationId: app.nbfcApplicationRef,
          requestId: app.nbfcOfferRequestId || '',
          status: 'COMPLETED',
          offers: parsedOffers,
        },
        loginLink,
      };
    }

    // Settled state guard: already REJECTED
    if (
      app.status === ApplicationStatus.REJECTED &&
      (app.nbfcCustomerId || app.rejectionReason)
    ) {
      if (!app.nbfcCustomerId) {
        return {
          dedupe: {
            isAllowed: false,
            message: app.rejectionReason || 'Rejected at InCred Dedupe check.',
          },
        };
      }
      return {
        dedupe: { isAllowed: true },
        init: {
          applicationId: app.nbfcApplicationRef || '',
          customerId: app.nbfcCustomerId,
          partnerReference: app.applicationNumber,
        },
        ...(app.nbfcOfferRequestId
          ? {
              offerRequest: {
                applicationId: app.nbfcApplicationRef || '',
                requestId: app.nbfcOfferRequestId,
              },
            }
          : {}),
        offerStatus: {
          applicationId: app.nbfcApplicationRef || '',
          requestId: app.nbfcOfferRequestId || '',
          status: 'REJECTED',
          offers: [],
          rejectReason: app.rejectionReason || 'InCred Policy Reject',
        },
      };
    }

    // Step 1: Privacy-preserving SHA-256 Dedupe pre-check (skip if already initiated)
    const alreadyInitiated = Boolean(app.nbfcCustomerId && app.nbfcApplicationRef);
    const dedupe =
      alreadyInitiated || input.skipDedupe
        ? { isAllowed: true }
        : await adapter.checkDedupe({
            mobile: emp.mobileNumber,
            pan: input.unmaskedPan,
            useHash: true,
          });

    if (!dedupe.isAllowed) {
      const dedupeReason =
        dedupe.message ||
        `InCred dedupe rejected${dedupe.allowedAfterDays ? ` (retry after ${dedupe.allowedAfterDays} days)` : ''}.`;
      await this.prisma.loanApplication.update({
        where: { id: app.id },
        data: {
          status: ApplicationStatus.REJECTED,
          rejectionReason: dedupeReason,
          statusHistory: {
            create: {
              fromStatus: app.status,
              toStatus: ApplicationStatus.REJECTED,
              changedByRole: 'INCRED_API',
              remarks: dedupe.message || 'Rejected at InCred Dedupe check.',
            },
          },
        },
      });
      if (this.notificationsService) {
        await this.notificationsService.notifyEmployeeLoanStep({
          employeeId: app.employeeId,
          title: 'Loan Application Not Eligible',
          message: `Your application (${app.applicationNumber}) could not proceed after partner eligibility check: ${dedupeReason}`,
          type: 'ALERT',
          linkUrl: '/employee/applications',
          applicationNumber: app.applicationNumber,
          productType: app.productType,
          stepLabel: 'Eligibility Check',
          amountPaise: app.requestedAmountPaise,
        });
      }
      return { dedupe };
    }

    const consentAt = input.bureauConsentAt ? new Date(input.bureauConsentAt) : new Date();

    // Step 2: Initiate Application (skip if nbfcCustomerId + nbfcApplicationRef already persisted)
    let init: { customerId: string; applicationId: string; partnerReference: string };
    if (alreadyInitiated) {
      init = {
        applicationId: app.nbfcApplicationRef!,
        customerId: app.nbfcCustomerId!,
        partnerReference: app.applicationNumber,
      };
    } else {
      init = await adapter.initiateApplication({
        mobile: emp.mobileNumber,
        firstName: emp.firstName,
        lastName: emp.lastName,
        pan: input.unmaskedPan,
        dob: dateOfBirth,
        gender,
        partnerReference: app.applicationNumber,
        employmentType: 'SALARIED',
        netMonthlySalaryInr,
        pincode,
        residenceType: (input.residenceType || emp.residenceType) as IncredResidenceType | undefined,
      });

      // Persist InCred IDs + explicit bureau pull consent record
      const txOps: any[] = [
        this.prisma.loanApplication.update({
          where: { id: app.id },
          data: {
            nbfcApplicationRef: init.applicationId,
            nbfcCustomerId: init.customerId,
            status: ApplicationStatus.NBFC_REVIEW_PENDING,
          },
        }),
      ];

      if (emp.user?.id) {
        txOps.push(
          this.prisma.consentRecord.create({
            data: {
              userId: emp.user.id,
              purpose: 'BUREAU_FETCH',
              consentVersion: 'incred-bureau-v3.2',
              timestamp: consentAt,
            },
          }),
        );
      }

      await this.prisma.$transaction(txOps);
    }

    // Step 3: Trigger Offer API (skip if nbfcOfferRequestId already persisted)
    let offerRequest: { applicationId: string; requestId: string };
    if (app.nbfcOfferRequestId) {
      offerRequest = {
        applicationId: init.applicationId,
        requestId: app.nbfcOfferRequestId,
      };
    } else {
      offerRequest = await adapter.requestOffer({
        applicationId: init.applicationId,
        bureauConsentGranted: input.bureauConsentGranted,
        bureauConsentAt: consentAt,
      });

      await this.prisma.loanApplication.update({
        where: { id: app.id },
        data: { nbfcOfferRequestId: offerRequest.requestId },
      });

      if (this.notificationsService) {
        await this.notificationsService.notifyEmployeeLoanStep({
          employeeId: app.employeeId,
          title: 'Credit Assessment Initiated',
          message: `Your application (${app.applicationNumber}) has been registered with InCred Financial Services and your bureau pull check is now underway.`,
          type: 'INFO',
          linkUrl: '/employee/applications',
          applicationNumber: app.applicationNumber,
          productType: app.productType,
          stepLabel: 'Bureau Check Underway',
          amountPaise: app.requestedAmountPaise,
        });
      }
    }

    // Step 4: Poll Offer Status (5s, 10s, 15s)
    const offerStatus = await adapter.pollOfferUntilSettled(
      init.applicationId,
      offerRequest.requestId,
      {
        sandboxHints: { pan: input.unmaskedPan, netMonthlySalaryInr },
      },
    );

    let loginLink;
    if (offerStatus.status === 'COMPLETED' && offerStatus.offers.length > 0) {
      const primaryOffer =
        offerStatus.offers.find((o) => o.TYPE === 'PREAPPROVED') || offerStatus.offers[0];
      const approvedAmountPaise = Math.round(primaryOffer.LOAN_AMOUNT * 100);
      const processingFeePaise = Math.round(
        (approvedAmountPaise * (primaryOffer.PROCESSING_FEE || 0)) / 100,
      );

      await this.prisma.loanApplication.update({
        where: { id: app.id },
        data: {
          status: ApplicationStatus.APPROVED,
          approvedAmountPaise,
          interestRatePercent: primaryOffer.LOAN_RATE,
          tenureMonths: primaryOffer.LOAN_MAX_TENURE,
          processingFeePaise,
          nbfcOfferJson: JSON.stringify(offerStatus.offers),
          statusHistory: {
            create: {
              fromStatus: ApplicationStatus.NBFC_REVIEW_PENDING,
              toStatus: ApplicationStatus.APPROVED,
              changedByRole: 'INCRED_API',
              remarks: `InCred ${primaryOffer.TYPE} offer generated: ₹${primaryOffer.LOAN_AMOUNT} @ ${primaryOffer.LOAN_RATE}% up to ${primaryOffer.LOAN_MAX_TENURE}m.`,
            },
          },
        },
      });

      loginLink = await adapter.generateLoginLink(init.applicationId);

      if (this.notificationsService) {
        const offerAmtInr = Math.round(primaryOffer.LOAN_AMOUNT).toLocaleString('en-IN');
        await this.notificationsService.notifyEmployeeLoanStep({
          employeeId: app.employeeId,
          title: 'InCred Loan Offer Approved!',
          message: `Great news! InCred has approved an offer of ₹${offerAmtInr} at ${primaryOffer.LOAN_RATE}% p.a. for up to ${primaryOffer.LOAN_MAX_TENURE} months on application ${app.applicationNumber}. Continue to complete KYC, e-Sign & disbursement.`,
          type: 'SUCCESS',
          linkUrl: '/employee/applications',
          applicationNumber: app.applicationNumber,
          productType: app.productType,
          stepLabel: 'Offer Approved',
          amountPaise: approvedAmountPaise,
          whatsappEvent: 'SANCTIONED',
        });
      }
    } else if (offerStatus.status === 'REJECTED') {
      const rejectReason = offerStatus.rejectReason || 'InCred Policy Reject';
      await this.prisma.loanApplication.update({
        where: { id: app.id },
        data: {
          status: ApplicationStatus.REJECTED,
          rejectionReason: rejectReason,
          statusHistory: {
            create: {
              fromStatus: ApplicationStatus.NBFC_REVIEW_PENDING,
              toStatus: ApplicationStatus.REJECTED,
              changedByRole: 'INCRED_API',
              remarks: offerStatus.rejectReason || 'Rejected by InCred Offer API.',
            },
          },
        },
      });
      if (this.notificationsService) {
        await this.notificationsService.notifyEmployeeLoanStep({
          employeeId: app.employeeId,
          title: 'Loan Application Declined by InCred',
          message: `Your loan application (${app.applicationNumber}) was not approved during credit underwriting: ${rejectReason}`,
          type: 'ALERT',
          linkUrl: '/employee/applications',
          applicationNumber: app.applicationNumber,
          productType: app.productType,
          stepLabel: 'Declined',
          amountPaise: app.requestedAmountPaise,
        });
      }
    }

    return { dedupe, init, offerRequest, offerStatus, loginLink };
  }

  /**
   * Generates a fresh 180-second InCred Web Journey SSO Login Link for an initiated application.
   */
  async getIncredLoginLink(applicationId: string, user?: any) {
    const app = await this.prisma.loanApplication.findUnique({
      where: { id: applicationId },
    });
    if (!app) {
      throw new NotFoundException(`Application ${applicationId} not found.`);
    }
    this.assertApplicationAccess(app, user);
    if (!app.nbfcApplicationRef) {
      throw new BadRequestException(
        'Application has not been initiated with InCred yet (missing nbfcApplicationRef).',
      );
    }

    return this.getIncredAdapter().generateLoginLink(app.nbfcApplicationRef);
  }

  private static readonly DEFAULT_INCRED_ALLOWED_IPS = [
    // InCred UAT webhook egress IPs
    '15.207.200.115',
    '15.207.227.252',
    // InCred PROD webhook egress IPs
    '13.235.39.209',
    '3.7.124.167',
    '15.207.82.103',
    '3.7.234.152',
    '3.108.128.212',
    '35.154.99.0',
  ];

  private normalizeIp(ip?: string): string {
    if (!ip) return '';
    return ip
      .trim()
      .replace(/^::ffff:/i, '')
      .replace(/\/32$/, '');
  }

  private getAllowedIncredWebhookIps(): Set<string> {
    const rawEnv = process.env.INCRED_WEBHOOK_ALLOWED_IPS;
    const entries = rawEnv
      ? rawEnv.split(',').map((entry) => this.normalizeIp(entry)).filter(Boolean)
      : NbfcService.DEFAULT_INCRED_ALLOWED_IPS;
    return new Set(entries);
  }

  private validateAndVerifyIncredWebhook(
    payload: IncredWebhookPayload,
    webhookToken?: string,
    rawBodyString?: string,
    clientIp?: string,
  ): { eventId: string; rawPayload: string } {
    const isProductionOrStaging =
      process.env.NODE_ENV === 'production' || process.env.NODE_ENV === 'staging';
    const configuredToken = process.env.INCRED_WEBHOOK_TOKEN;
    const normalizedIp = this.normalizeIp(clientIp);
    const allowedIps = this.getAllowedIncredWebhookIps();
    const isAllowedIp = Boolean(normalizedIp) && allowedIps.has(normalizedIp);

    const normalizedIncomingToken = (webhookToken || '').replace(/^Bearer\s+/i, '').trim();
    const hasValidToken = Boolean(
      configuredToken && normalizedIncomingToken && normalizedIncomingToken === configuredToken,
    );

    if (!isAllowedIp && !hasValidToken) {
      if (isProductionOrStaging || (configuredToken && Boolean(webhookToken))) {
        this.logger.warn(
          `Rejected InCred webhook from unauthorized IP "${normalizedIp || 'unknown'}" (tokenProvided=${Boolean(webhookToken)})`,
        );
        throw new UnauthorizedException(
          'Unauthorized InCred webhook source IP or invalid authentication token.',
        );
      }
    }

    if (!payload?.APPLICATION_ID || !payload?.EVENT) {
      throw new BadRequestException('Missing required APPLICATION_ID or EVENT in InCred webhook.');
    }

    const eventId = `INCRED_${payload.APPLICATION_ID}_${payload.EVENT}_${payload.TIMESTAMP || Date.now()}`;
    const rawPayload = rawBodyString || JSON.stringify(payload);
    return { eventId, rawPayload };
  }

  /**
   * Processes InCred Application Events Webhook Callbacks (v3.2).
   * Maps InCred uppercase payloads (`EVENT`, `STATUS`, `APPLICATION_ID`, `PARTNER_REFERENCE`)
   * into MintBridge's LoanApplication lifecycle with idempotency and graceful unknown-event handling.
   *
   * Authentication:
   *  - Primary (InCred UAT/PROD): Source IP whitelisting against `INCRED_WEBHOOK_ALLOWED_IPS`
   *    (defaults to InCred's official UAT & PROD egress IPs).
   *  - Fallback (manual / smoke testing): `x-incred-webhook-token` matching `INCRED_WEBHOOK_TOKEN`.
   */
  async processIncredWebhook(
    payload: IncredWebhookPayload,
    webhookToken?: string,
    rawBodyString?: string,
    clientIp?: string,
  ): Promise<{
    status: string;
    eventId: string;
    mappedStatus?: ApplicationStatus;
    event?: string;
  }> {
    const { eventId, rawPayload } = this.validateAndVerifyIncredWebhook(
      payload,
      webhookToken,
      rawBodyString,
      clientIp,
    );

    // Idempotency deduplication
    const existingIdempotency = await this.prisma.idempotencyRecord.findUnique({
      where: { key: eventId },
    });
    if (existingIdempotency) {
      return { status: 'IDEMPOTENT_IGNORED', eventId };
    }

    const existingWebhook = await this.prisma.webhookEvent.findUnique({
      where: { eventId },
    });
    if (existingWebhook) {
      return { status: 'IDEMPOTENT_IGNORED', eventId };
    }

    let webhookEvent: any;
    try {
      webhookEvent = await this.prisma.webhookEvent.create({
        data: {
          eventId,
          source: 'INCRED',
          eventType: payload.EVENT,
          payloadJson: rawPayload,
          status: 'PENDING',
        },
      });
    } catch (err: any) {
      if (err.code === 'P2002') {
        return { status: 'IDEMPOTENT_IGNORED', eventId };
      }
      throw err;
    }

    return this.executeIncredWebhookMutation(webhookEvent, payload, eventId);
  }

  async ingestIncredWebhookAsync(
    payload: IncredWebhookPayload,
    webhookToken?: string,
    rawBodyString?: string,
    clientIp?: string,
  ) {
    const { eventId, rawPayload } = this.validateAndVerifyIncredWebhook(
      payload,
      webhookToken,
      rawBodyString,
      clientIp,
    );

    const existingIdempotency = await this.prisma.idempotencyRecord.findUnique({
      where: { key: eventId },
    });
    if (existingIdempotency) {
      return { status: 'IDEMPOTENT_IGNORED', eventId };
    }

    const existingWebhook = await this.prisma.webhookEvent.findUnique({
      where: { eventId },
    });
    if (existingWebhook) {
      return { status: 'IDEMPOTENT_IGNORED', eventId };
    }

    let webhookEvent: any;
    try {
      webhookEvent = await this.prisma.webhookEvent.create({
        data: {
          eventId,
          source: 'INCRED',
          eventType: payload.EVENT,
          payloadJson: rawPayload,
          status: 'PENDING',
        },
      });
    } catch (err: any) {
      if (err.code === 'P2002') {
        return { status: 'IDEMPOTENT_IGNORED', eventId };
      }
      throw err;
    }

    if (this.outboxQueue) {
      await this.outboxQueue.enqueue(
        API_OUTBOX_TOPICS.WEBHOOK_INCRED_PROCESS,
        { webhookEventId: webhookEvent.id },
        { idempotencyKey: `webhook:${webhookEvent.id}` },
      );
      return { status: 'ACCEPTED', eventId, webhookEventId: webhookEvent.id };
    }

    return this.executeIncredWebhookMutation(webhookEvent, payload, eventId);
  }

  /**
   * Replays a persisted WebhookEvent row (used by automatic background retry and admin replay).
   */
  async replayWebhookEvent(webhookEventId: string) {
    const webhookEvent = await this.prisma.webhookEvent.findUnique({
      where: { id: webhookEventId },
    });

    if (!webhookEvent) {
      throw new NotFoundException(`WebhookEvent ${webhookEventId} not found.`);
    }

    if (webhookEvent.status === 'PROCESSED') {
      return { status: 'ALREADY_PROCESSED', eventId: webhookEvent.eventId };
    }

    await this.prisma.webhookEvent.update({
      where: { id: webhookEvent.id },
      data: {
        retryCount: (webhookEvent.retryCount || 0) + 1,
        status: 'RETRYING',
      },
    });

    const payload = JSON.parse(webhookEvent.payloadJson);
    const eventId = webhookEvent.eventId || webhookEvent.id;

    if (webhookEvent.source === 'INCRED') {
      return this.executeIncredWebhookMutation(webhookEvent, payload, eventId);
    }

    return this.executeStandardWebhookMutation(webhookEvent, payload, eventId);
  }

  private async executeIncredWebhookMutation(
    webhookEvent: any,
    payload: IncredWebhookPayload,
    eventId: string,
  ): Promise<{
    status: string;
    eventId: string;
    mappedStatus?: ApplicationStatus;
    event?: string;
  }> {

    try {
      const app = await this.prisma.loanApplication.findFirst({
        where: {
          OR: [
            { nbfcApplicationRef: payload.APPLICATION_ID },
            ...(payload.PARTNER_REFERENCE
              ? [{ applicationNumber: payload.PARTNER_REFERENCE }]
              : []),
          ],
        },
        include: { payrollLoanDetails: true, loan: true },
      });

      if (!app) {
        throw new NotFoundException(
          `No MintBridge application matched InCred APPLICATION_ID ${payload.APPLICATION_ID}.`,
        );
      }

      const event = payload.EVENT;
      const inrToPaise = (v?: string | number) =>
        v !== undefined && v !== null && !isNaN(Number(v)) ? Math.round(Number(v) * 100) : undefined;

      if (event === 'disbursalCompleteConfirmation') {
        if (app.status === ApplicationStatus.DISBURSED || app.loan) {
          return { status: 'DUPLICATE_IGNORED', eventId };
        }

        const principalPaise =
          inrToPaise(payload.WITHDRAWN_AMOUNT) || app.approvedAmountPaise || app.requestedAmountPaise;
        const roi = payload.ROI !== undefined ? Number(payload.ROI) : app.interestRatePercent || 0;
        const tenure =
          payload.TENURE !== undefined ? Number(payload.TENURE) : app.tenureMonths || 12;
        const disbursedAt = payload.TIMESTAMP ? new Date(payload.TIMESTAMP) : new Date();
        const monthlyEmiPaise =
          app.monthlyEmiPaise || Math.round(principalPaise / Math.max(tenure, 1));
        const totalRepayablePaise =
          app.payrollLoanDetails?.totalRepaymentPaise || monthlyEmiPaise * tenure;
        const utrNumber =
          (payload as any).UTR_NUMBER ||
          (payload as any).UTR ||
          `INCRED-${payload.APPLICATION_ID}`;

        await this.prisma.$transaction(async (tx) => {
          const loan = await tx.loan.create({
            data: {
              loanAccountNumber: `LN-INCRED-${Date.now().toString().slice(-6)}`,
              applicationId: app.id,
              employeeId: app.employeeId,
              nbfcPartnerId: app.nbfcPartnerId || 'incred-finance-id',
              productType: app.productType,
              principalPaise,
              interestRatePercent: roi,
              tenureMonths: tenure,
              monthlyEmiPaise,
              totalRepayablePaise,
              totalPaidPaise: 0,
              outstandingPaise: totalRepayablePaise,
              disbursementUtr: utrNumber,
              disbursedAt,
              status: 'ACTIVE',
            },
          });

          const totalInterestPaise = Math.max(0, totalRepayablePaise - principalPaise);
          for (let i = 1; i <= tenure; i++) {
            await tx.repaymentSchedule.create({
              data: {
                loanId: loan.id,
                installmentNumber: i,
                dueDate: new Date(disbursedAt.getFullYear(), disbursedAt.getMonth() + i + 1, 0),
                principalPaise: Math.round(principalPaise / tenure),
                interestPaise: Math.round(totalInterestPaise / tenure),
                totalDuePaise: monthlyEmiPaise,
                paidPaise: 0,
                status: 'PENDING',
              },
            });
          }

          await tx.loanApplication.update({
            where: { id: app.id },
            data: {
              status: ApplicationStatus.DISBURSED,
              approvedAmountPaise: principalPaise,
              interestRatePercent: roi,
              tenureMonths: tenure,
              disbursedAt,
              statusHistory: {
                create: {
                  fromStatus: app.status,
                  toStatus: ApplicationStatus.DISBURSED,
                  changedByRole: 'INCRED_WEBHOOK',
                  remarks: `InCred disbursal confirmed (₹${principalPaise / 100} @ ${roi}% for ${tenure}m).`,
                },
              },
            },
          });

          await tx.webhookEvent.update({
            where: { id: webhookEvent.id },
            data: { status: 'PROCESSED', processedAt: new Date() },
          });

          await tx.idempotencyRecord.create({
            data: {
              key: eventId,
              operationName: `INCRED_WEBHOOK_${event}`,
              responseJson: JSON.stringify({ status: 'PROCESSED', loanId: loan.id }),
            },
          });
        });

        if (this.notificationsService) {
          const amountInr = Math.round(principalPaise / 100).toLocaleString('en-IN');
          await this.notificationsService.notifyEmployeeLoanStep({
            employeeId: app.employeeId,
            title: 'Loan Disbursed by InCred!',
            message: `₹${amountInr} (${roi}% p.a. for ${tenure} months) for application ${app.applicationNumber} has been disbursed to your bank account by InCred Financial Services.`,
            type: 'SUCCESS',
            linkUrl: '/employee/loans',
            applicationNumber: app.applicationNumber,
            productType: app.productType,
            stepLabel: 'Disbursed',
            amountPaise: principalPaise,
            whatsappEvent: 'DISBURSED',
            disbursementUtr: utrNumber,
          });
        }

        return { status: 'PROCESSED', eventId, mappedStatus: ApplicationStatus.DISBURSED };
      }

      const eventStatusMap: Record<string, ApplicationStatus> = {
        applicationCreated: ApplicationStatus.NBFC_REVIEW_PENDING,
        firstLoginOnApp: ApplicationStatus.NBFC_REVIEW_PENDING,
        loanAmountSelected: ApplicationStatus.OFFER_ACCEPTED,
        incomeVerificationCompleted: ApplicationStatus.OFFER_ACCEPTED,
        allVerificationsCompleted: ApplicationStatus.OFFER_ACCEPTED,
        loanAgreementCompleted: ApplicationStatus.READY_FOR_DISBURSEMENT,
        applicationRejected: ApplicationStatus.REJECTED,
      };

      const targetStatus = eventStatusMap[event];
      if (!targetStatus) {
        // Per InCred v3.2 Page 46: safely ignore unrecognized/revamped events
        await this.prisma.webhookEvent.update({
          where: { id: webhookEvent.id },
          data: { status: 'PROCESSED', processedAt: new Date() },
        });
        return { status: 'IGNORED_UNKNOWN_EVENT', eventId, event };
      }

      const currentRank = (APPLICATION_STATE_RANKS as any)[app.status] ?? 0;
      const targetRank = (APPLICATION_STATE_RANKS as any)[targetStatus] ?? 0;
      const shouldUpdateStatus =
        targetStatus === ApplicationStatus.REJECTED
          ? app.status !== ApplicationStatus.DISBURSED
          : targetRank > currentRank;

      const updatedAmount = inrToPaise(payload.LOAN_AMOUNT);
      const updatedRoi = payload.ROI !== undefined ? Number(payload.ROI) : undefined;

      await this.prisma.loanApplication.update({
        where: { id: app.id },
        data: {
          ...(shouldUpdateStatus ? { status: targetStatus } : {}),
          ...(updatedAmount ? { approvedAmountPaise: updatedAmount } : {}),
          ...(updatedRoi !== undefined && !isNaN(updatedRoi)
            ? { interestRatePercent: updatedRoi }
            : {}),
          ...(targetStatus === ApplicationStatus.REJECTED
            ? { rejectionReason: payload.REASON || 'Rejected by InCred credit policy.' }
            : {}),
          statusHistory: {
            create: {
              fromStatus: app.status,
              toStatus: shouldUpdateStatus ? targetStatus : app.status,
              changedByRole: 'INCRED_WEBHOOK',
              remarks: `InCred event "${event}" received${payload.REASON ? ` (${payload.REASON})` : ''}.`,
            },
          },
        },
      });

      await this.prisma.webhookEvent.update({
        where: { id: webhookEvent.id },
        data: { status: 'PROCESSED', processedAt: new Date() },
      });

      const existingIdem = await this.prisma.idempotencyRecord.findUnique({
        where: { key: eventId },
      });
      if (!existingIdem) {
        await this.prisma.idempotencyRecord.create({
          data: {
            key: eventId,
            operationName: `INCRED_WEBHOOK_${event}`,
            responseJson: JSON.stringify({ status: 'PROCESSED', applicationId: app.id }),
          },
        });
      }

      if (this.notificationsService) {
        const effectivePaise = updatedAmount || app.approvedAmountPaise || app.requestedAmountPaise;
        const amountInr = Math.round(effectivePaise / 100).toLocaleString('en-IN');
        const incredEventNotifications: Record<
          string,
          { title: string; message: string; type: NotificationType; stepLabel: string }
        > = {
          applicationCreated: {
            title: 'InCred Application Registered',
            message: `Your application (${app.applicationNumber}) has been registered with InCred Financial Services.`,
            type: 'INFO',
            stepLabel: 'Registered',
          },
          firstLoginOnApp: {
            title: 'InCred Portal Journey Started',
            message: `You have started your digital KYC and loan journey on InCred for application ${app.applicationNumber}.`,
            type: 'INFO',
            stepLabel: 'Journey Started',
          },
          loanAmountSelected: {
            title: 'Loan Offer & Amount Selected',
            message: `You have selected ₹${amountInr} on InCred for application ${app.applicationNumber}. Complete remaining verifications to proceed.`,
            type: 'INFO',
            stepLabel: 'Amount Selected',
          },
          incomeVerificationCompleted: {
            title: 'Income Verification Completed',
            message: `Your income verification for application ${app.applicationNumber} has been completed successfully.`,
            type: 'SUCCESS',
            stepLabel: 'Income Verified',
          },
          allVerificationsCompleted: {
            title: 'All KYC & Verifications Completed',
            message: `All KYC and background verifications for application ${app.applicationNumber} are complete. Proceed to sign your loan agreement.`,
            type: 'SUCCESS',
            stepLabel: 'KYC Verified',
          },
          loanAgreementCompleted: {
            title: 'Loan Agreement Signed — Ready for Disbursement',
            message: `Your loan agreement for ${app.applicationNumber} (₹${amountInr}) is signed and ready for disbursement!`,
            type: 'SUCCESS',
            stepLabel: 'Agreement Signed',
          },
          applicationRejected: {
            title: 'Loan Application Declined by InCred',
            message: `Your loan application (${app.applicationNumber}) was declined by InCred.${payload.REASON ? ` Reason: ${payload.REASON}` : ''}`,
            type: 'ALERT',
            stepLabel: 'Declined',
          },
        };

        const notif = incredEventNotifications[event];
        if (notif) {
          await this.notificationsService.notifyEmployeeLoanStep({
            employeeId: app.employeeId,
            title: notif.title,
            message: notif.message,
            type: notif.type,
            linkUrl: '/employee/applications',
            applicationNumber: app.applicationNumber,
            productType: app.productType,
            stepLabel: notif.stepLabel,
            amountPaise: effectivePaise,
          });
        }
      }

      return { status: 'PROCESSED', eventId, mappedStatus: targetStatus };
    } catch (err: any) {
      if (webhookEvent?.id) {
        await this.prisma.webhookEvent.update({
          where: { id: webhookEvent.id },
          data: { status: 'FAILED', errorMessage: err.message },
        });
      }
      throw err;
    }
  }
}
