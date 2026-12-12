import {
  Injectable,
  Logger,
  BadRequestException,
  NotFoundException,
  UnauthorizedException,
  ForbiddenException,
  Optional,
} from '@nestjs/common';
import { PrismaService } from '../../common/prisma.service';
import { ApplicationStatus, canTransitionApplication } from '@dada/contracts';
import * as crypto from 'crypto';
import { IncredNbfcAdapter } from './providers/incred-nbfc.adapter';
import {
  NotificationsService,
  NotificationType,
} from '../notifications/notifications.service';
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
export class NbfcService {
  private readonly logger = new Logger(NbfcService.name);

  constructor(
    private prisma: PrismaService,
    @Optional() private incredAdapter?: IncredNbfcAdapter,
    @Optional() private notificationsService?: NotificationsService,
  ) {}

  async getPartners() {
    return this.prisma.nBFCPartner.findMany({
      include: {
        _count: {
          select: { applications: true, loans: true },
        },
      },
    });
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

  /**
   * Verified NBFC Webhook receiver with HMAC signature verification, Timestamp Replay-Window Validation,
   * Idempotency, Database-level Deduplication, and Out-of-Order Regression Protection.
   */
  async processWebhook(payload: any, signature?: string, rawBodyString?: string) {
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
                remarks: `Approved by ${payload.source || 'NBFC Partner'}. Terms accepted.`,
              },
            },
          },
        });
        if (this.notificationsService) {
          const amountInr = Math.round(approvedPaise / 100).toLocaleString('en-IN');
          await this.notificationsService.notifyEmployeeLoanStep({
            employeeId: app.employeeId,
            title: 'Loan Application Approved!',
            message: `Your ${app.productType === 'EWA' ? 'EWA withdrawal' : 'Payroll Loan'} (${app.applicationNumber}) for ₹${amountInr} has been approved by our NBFC partner. Review your Key Fact Statement (KFS) to proceed.`,
            type: 'SUCCESS',
            linkUrl: '/employee/applications',
            applicationNumber: app.applicationNumber,
            productType: app.productType,
            stepLabel: 'Approved by NBFC',
            amountPaise: approvedPaise,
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
                remarks: data?.rejectionReason || 'Rejected by NBFC partner risk policy.',
              },
            },
          },
        });
        if (this.notificationsService) {
          await this.notificationsService.notifyEmployeeLoanStep({
            employeeId: app.employeeId,
            title: 'Loan Application Declined',
            message: `Your ${app.productType === 'EWA' ? 'EWA withdrawal' : 'Payroll Loan'} (${app.applicationNumber}) was not approved by the NBFC partner. Reason: ${reason}`,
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
                dueDate: new Date(2026, 10 + i, 30),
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
                  remarks: `Disbursement confirmed by NBFC. External Bank UTR: ${utr}. Funds credited directly to employee salary account.`,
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
          });
        }

        return { status: 'PROCESSED', eventId };
      }

      await this.prisma.webhookEvent.update({
        where: { id: webhookEvent.id },
        data: { status: 'PROCESSED', processedAt: new Date() },
      });

      await this.prisma.idempotencyRecord.create({
        data: {
          key: eventId,
          operationName: `WEBHOOK_${payload.eventType}`,
          responseJson: JSON.stringify({ status: 'SUCCESS', applicationId }),
        },
      });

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

  /**
   * Submits a MintBridge PAYROLL_LOAN application through InCred's Offer API Journey:
   *  1. Optional hashed Dedupe check (SHA-256 mobile + PAN)
   *  2. Initiate Application (API 2) -> stores APPLICATION_ID & CUSTOMER_ID
   *  3. Request Equifax Bureau Offer (API 3) -> stores REQUEST_ID & ConsentRecord
   *  4. Poll Offer Status (API 4: 5s, 10s, 15s) -> updates LoanApplication & generates Login Link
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
  ): Promise<IncredSubmitAndPollResult> {
    const adapter = this.getIncredAdapter();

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
    if (app.productType !== 'PAYROLL_LOAN') {
      throw new BadRequestException(
        'InCred PL_OMNI only supports PAYROLL_LOAN products. EWA applications must route to an EWA-enabled NBFC.',
      );
    }

    const emp = app.employee;
    const pincode = input.pincode || emp.pincode;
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

    // Step 1: Privacy-preserving SHA-256 Dedupe pre-check
    const dedupe = input.skipDedupe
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

    // Step 2: Initiate Application
    const init = await adapter.initiateApplication({
      mobile: emp.mobileNumber,
      firstName: emp.firstName,
      lastName: emp.lastName,
      pan: input.unmaskedPan,
      dob: emp.dateOfBirth,
      gender,
      partnerReference: app.applicationNumber,
      employmentType: 'SALARIED',
      netMonthlySalaryInr,
      pincode,
      residenceType: (input.residenceType || emp.residenceType) as IncredResidenceType | undefined,
    });

    const consentAt = input.bureauConsentAt ? new Date(input.bureauConsentAt) : new Date();

    // Persist InCred IDs + explicit Equifax bureau consent record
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
            consentVersion: 'incred-equifax-v3.2',
            timestamp: consentAt,
          },
        }),
      );
    }

    await this.prisma.$transaction(txOps);

    // Step 3: Trigger Offer API (Equifax bureau pull at InCred)
    const offerRequest = await adapter.requestOffer({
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
        message: `Your application (${app.applicationNumber}) has been registered with InCred Financial Services and your Equifax credit bureau check is now underway.`,
        type: 'INFO',
        linkUrl: '/employee/applications',
        applicationNumber: app.applicationNumber,
        productType: app.productType,
        stepLabel: 'Bureau Check Underway',
        amountPaise: app.requestedAmountPaise,
      });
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
  async getIncredLoginLink(applicationId: string) {
    const app = await this.prisma.loanApplication.findUnique({
      where: { id: applicationId },
    });
    if (!app) {
      throw new NotFoundException(`Application ${applicationId} not found.`);
    }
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
  ) {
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
              disbursementUtr: `INCRED-${payload.APPLICATION_ID}`,
              disbursedAt,
              status: 'ACTIVE',
            },
          });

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

      await this.prisma.idempotencyRecord.create({
        data: {
          key: eventId,
          operationName: `INCRED_WEBHOOK_${event}`,
          responseJson: JSON.stringify({ status: 'PROCESSED', applicationId: app.id }),
        },
      });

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
