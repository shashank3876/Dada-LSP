import { Injectable, Logger, OnModuleInit, Optional } from '@nestjs/common';
import { PrismaService } from '../../common/prisma.service';
import { PaginationQuery, parsePagination } from '../../common/pagination';
import { OutboxQueueService } from '../queue/outbox-queue.service';
import { API_OUTBOX_TOPICS } from '../queue/queue.constants';
import {
  ALLOWED_GUPSHUP_MILESTONE_EVENTS,
  GupshupMilestoneEvent,
  GupshupMilestoneUpdateParams,
  GupshupWhatsappAdapter,
} from './providers/gupshup-whatsapp.adapter';
import { normalizeIndianMobile } from '../../common/phone.utils';

export type NotificationType = 'INFO' | 'SUCCESS' | 'WARNING' | 'ALERT';

export interface LoanStepNotificationParams {
  employeeId: string;
  title: string;
  message: string;
  type?: NotificationType;
  linkUrl?: string;
  applicationNumber?: string;
  productType?: string;
  stepLabel?: string;
  amountPaise?: number;
  whatsappEvent?: GupshupMilestoneEvent;
  disbursementUtr?: string;
}

export interface OtpDeliveryResult {
  success: boolean;
  channel: 'WHATSAPP' | 'WHATSAPP_SIMULATED' | 'EMAIL' | 'EMAIL_SIMULATED';
  messageId?: string;
  recipient: string;
  simulated: boolean;
  error?: string;
}

export interface DualOtpDeliveryResult {
  whatsappResult?: OtpDeliveryResult;
  emailResult: OtpDeliveryResult;
}

@Injectable()
export class NotificationsService implements OnModuleInit {
  private readonly logger = new Logger(NotificationsService.name);
  private fallbackGupshup?: GupshupWhatsappAdapter;

  constructor(
    @Optional() private readonly prisma?: PrismaService,
    @Optional() private readonly outboxQueue?: OutboxQueueService,
    @Optional() private readonly gupshupAdapter?: GupshupWhatsappAdapter,
  ) {}

  private get gupshup(): GupshupWhatsappAdapter {
    if (this.gupshupAdapter) return this.gupshupAdapter;
    if (!this.fallbackGupshup) {
      this.fallbackGupshup = new GupshupWhatsappAdapter();
    }
    return this.fallbackGupshup;
  }

  get isWhatsappLiveMode(): boolean {
    return this.gupshup.isLiveMode;
  }

  onModuleInit() {
    if (!this.outboxQueue) return;

    this.outboxQueue.registerHandler(API_OUTBOX_TOPICS.NOTIFICATION_LOAN_STEP, async (data) => {
      const res = await this.sendLoanStepEmail({
        email: String(data.email),
        recipientName: String(data.recipientName || 'Valued Employee'),
        organizationName: data.organizationName,
        title: String(data.title),
        message: String(data.message),
        type: data.type,
        applicationNumber: data.applicationNumber,
        productType: data.productType,
        stepLabel: data.stepLabel,
        amountPaise: data.amountPaise,
      });

      if (!res.success) {
        throw new Error(res.error || 'Loan step email delivery failed');
      }
    });

    this.outboxQueue.registerHandler(API_OUTBOX_TOPICS.NOTIFICATION_WHATSAPP_UPDATE, async (data) => {
      const event = data.event as GupshupMilestoneEvent;
      if (!ALLOWED_GUPSHUP_MILESTONE_EVENTS.has(event)) {
        this.logger.warn(`Ignoring disallowed WhatsApp outbox event: ${String(event)}`);
        return;
      }

      const res = await this.sendWhatsappMilestoneUpdate({
        mobileNumber: String(data.mobileNumber),
        event,
        recipientName: data.recipientName,
        organizationName: data.organizationName,
        applicationNumber: data.applicationNumber,
        amountPaise: data.amountPaise,
        reference: data.reference,
      });

      if (!res.success) {
        throw new Error(res.error || 'Gupshup WhatsApp milestone update delivery failed');
      }
    });
  }

  // Resend Configuration
  private readonly resendApiKey = process.env.RESEND_API_KEY;
  private readonly emailFrom = process.env.EMAIL_FROM || 'Dada Advisory <onboarding@resend.dev>';

  /**
   * Dispatches a WhatsApp OTP via Gupshup Business API (or simulated fallback)
   */
  async sendWhatsappOtp(
    mobileNumber: string,
    otp: string,
    context?: { organizationName?: string; purpose?: string; recipientName?: string },
  ): Promise<OtpDeliveryResult> {
    return this.gupshup.sendOtp({
      mobileNumber,
      otp,
      organizationName: context?.organizationName,
      purpose: context?.purpose,
      recipientName: context?.recipientName,
    });
  }

  /**
   * Backwards-compatible alias that dispatches phone OTP via Gupshup WhatsApp API.
   */
  async sendPhoneOtp(
    mobileNumber: string,
    otp: string,
    context?: { organizationName?: string; purpose?: string; recipientName?: string },
  ): Promise<OtpDeliveryResult> {
    return this.sendWhatsappOtp(mobileNumber, otp, context);
  }

  /**
   * Dispatches a Gupshup WhatsApp milestone update strictly for KYC_VERIFIED, SANCTIONED, or DISBURSED.
   */
  async sendWhatsappMilestoneUpdate(
    params: GupshupMilestoneUpdateParams,
  ): Promise<OtpDeliveryResult> {
    return this.gupshup.sendMilestoneUpdate(params);
  }

  /**
   * Dispatches an Email OTP via Resend (or simulated fallback)
   */
  async sendEmailOtp(
    email: string,
    otp: string,
    context?: { recipientName?: string; organizationName?: string; purpose?: string },
  ): Promise<OtpDeliveryResult> {
    const orgName = context?.organizationName || 'TechCorp Solutions';
    const recipientName = context?.recipientName || 'Valued Employee';
    const purpose = context?.purpose || 'Portal Access Verification';

    if (this.resendApiKey) {
      try {
        // Resend Sandbox Routing:
        // Free onboarding@resend.dev domain only delivers to the account owner email (shashank3876gusain@gmail.com).
        // Route sandbox test emails directly to this address so all 5 demo employee accounts receive real live OTP emails.
        const sandboxOwnerEmail = 'shashank3876gusain@gmail.com';
        const isSandbox = this.emailFrom.includes('resend.dev');
        const targetEmail = isSandbox ? sandboxOwnerEmail : email;

        this.logger.log(`Dispatching live Email OTP via Resend to ${targetEmail} (intended for: ${email})...`);

        const htmlBody = `
          <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; max-width: 560px; margin: 0 auto; padding: 32px 24px; background-color: #f8fafc; border-radius: 16px; border: 1px solid #e2e8f0;">
            <div style="text-align: center; margin-bottom: 24px;">
              <h2 style="color: #0f172a; margin: 0 0 6px 0; font-size: 22px; font-weight: 800;">Dada Advisory</h2>
              <p style="color: #64748b; font-size: 13px; margin: 0;">Lending Service Provider for ${orgName}</p>
            </div>
            <div style="background-color: #ffffff; padding: 28px 24px; border-radius: 12px; box-shadow: 0 4px 6px -1px rgba(0, 0, 0, 0.05); border: 1px solid #e2e8f0;">
              <p style="color: #334155; font-size: 14px; margin-top: 0; line-height: 1.5;">Hello <strong>${recipientName}</strong> (${email}),</p>
              <p style="color: #334155; font-size: 14px; line-height: 1.5;">Use the following one-time verification code (OTP) to complete your <strong>${purpose}</strong>:</p>
              <div style="text-align: center; margin: 28px 0;">
                <span style="font-family: 'SF Mono', Consolas, Monaco, monospace; font-size: 32px; font-weight: 800; letter-spacing: 6px; color: #059669; background-color: #ecfdf5; padding: 12px 28px; border-radius: 8px; border: 1px solid #a7f3d0; display: inline-block;">${otp}</span>
              </div>
              <p style="color: #64748b; font-size: 12px; line-height: 1.5; margin-bottom: 0;">This code will expire in <strong>10 minutes</strong>. Do not share this OTP with anyone, including Dada Advisory or TechCorp support staff.</p>
            </div>
            <div style="text-align: center; margin-top: 24px;">
              <p style="color: #94a3b8; font-size: 11px; margin: 0;">© 2026 Dada Advisory LSP. Regulated RBI Digital Lending Compliant Platform.</p>
            </div>
          </div>
        `;

        const subject =
          isSandbox && email !== sandboxOwnerEmail
            ? `[${otp}] Your Dada Advisory Verification Code for ${recipientName} (${email})`
            : `[${otp}] Your Dada Advisory Verification Code`;

        const response = await fetch('https://api.resend.com/emails', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${this.resendApiKey}`,
          },
          body: JSON.stringify({
            from: this.emailFrom,
            to: [targetEmail],
            subject,
            html: htmlBody,
          }),
        });

        const data = (await response.json().catch(() => ({}))) as any;

        if (!response.ok) {
          const errMsg = data?.message || `HTTP ${response.status} from Resend`;
          this.logger.error(`Resend dispatch failed: ${errMsg}`);
          return {
            success: false,
            channel: 'EMAIL',
            recipient: email,
            simulated: false,
            error: errMsg,
          };
        }

        this.logger.log(`Live Email OTP delivered successfully via Resend to ${email} (MessageId: ${data?.id})`);
        return {
          success: true,
          channel: 'EMAIL',
          messageId: data?.id,
          recipient: email,
          simulated: false,
        };
      } catch (err: any) {
        this.logger.error(`Error connecting to Resend API: ${err.message}`);
        return {
          success: false,
          channel: 'EMAIL',
          recipient: email,
          simulated: false,
          error: err.message,
        };
      }
    } else {
      // Plug-and-Play Simulation Mode (active until RESEND_API_KEY is provided)
      this.logger.log(
        `✉️ [RESEND SIMULATION] Email OTP Dispatched to ${email} | Code: [${otp}] | Recipient: ${recipientName} (${orgName})`,
      );
      return {
        success: true,
        channel: 'EMAIL_SIMULATED',
        messageId: `resend_sim_${Date.now()}`,
        recipient: email,
        simulated: true,
      };
    }
  }

  /**
   * Dispatches Dual OTP across WhatsApp (Gupshup) and Email (Resend) simultaneously
   */
  async sendDualOtp(params: {
    mobile?: string;
    email: string;
    otp: string;
    organizationName?: string;
    recipientName?: string;
    purpose?: string;
  }): Promise<DualOtpDeliveryResult> {
    const { mobile, email, otp, organizationName, recipientName, purpose } = params;

    const emailPromise = this.sendEmailOtp(email, otp, {
      recipientName,
      organizationName,
      purpose,
    });

    const whatsappPromise = mobile
      ? this.sendWhatsappOtp(mobile, otp, { organizationName, purpose, recipientName })
      : Promise.resolve(undefined);

    const [emailResult, whatsappResult] = await Promise.all([emailPromise, whatsappPromise]);

    return {
      emailResult,
      whatsappResult,
    };
  }

  /**
   * Sends a branded Loan Lifecycle Update email via Resend (or simulated fallback)
   */
  async sendLoanStepEmail(params: {
    email: string;
    recipientName: string;
    organizationName?: string;
    title: string;
    message: string;
    type?: NotificationType;
    applicationNumber?: string;
    productType?: string;
    stepLabel?: string;
    amountPaise?: number;
  }): Promise<OtpDeliveryResult> {
    const {
      email,
      recipientName,
      organizationName = 'MintBridge Corporate Partner',
      title,
      message,
      type = 'INFO',
      applicationNumber,
      productType,
      stepLabel,
      amountPaise,
    } = params;

    const badgeColors: Record<NotificationType, { bg: string; border: string; text: string }> = {
      SUCCESS: { bg: '#ecfdf5', border: '#a7f3d0', text: '#047857' },
      WARNING: { bg: '#fffbeb', border: '#fde68a', text: '#b45309' },
      ALERT: { bg: '#fef2f2', border: '#fecaca', text: '#b91c1c' },
      INFO: { bg: '#eff6ff', border: '#bfdbfe', text: '#1d4ed8' },
    };
    const badge = badgeColors[type] || badgeColors.INFO;
    const formattedAmount =
      amountPaise && amountPaise > 0
        ? `₹${Math.round(amountPaise / 100).toLocaleString('en-IN')}`
        : null;
    const productLabel =
      productType === 'EWA'
        ? 'Earned Wage Access (EWA)'
        : productType === 'PAYROLL_LOAN'
        ? 'Corporate Payroll Loan'
        : 'Loan Facility';

    if (this.resendApiKey) {
      try {
        const sandboxOwnerEmail = 'shashank3876gusain@gmail.com';
        const isSandbox = this.emailFrom.includes('resend.dev');
        const targetEmail = isSandbox ? sandboxOwnerEmail : email;

        const htmlBody = `
          <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; max-width: 560px; margin: 0 auto; padding: 32px 24px; background-color: #f8fafc; border-radius: 16px; border: 1px solid #e2e8f0;">
            <div style="text-align: center; margin-bottom: 24px;">
              <h2 style="color: #0f172a; margin: 0 0 6px 0; font-size: 22px; font-weight: 800;">MintBridge by Dada Advisory</h2>
              <p style="color: #64748b; font-size: 13px; margin: 0;">Employee Financial Wellness Portal • ${organizationName}</p>
            </div>
            <div style="background-color: #ffffff; padding: 28px 24px; border-radius: 12px; box-shadow: 0 4px 6px -1px rgba(0, 0, 0, 0.05); border: 1px solid #e2e8f0;">
              <div style="margin-bottom: 16px;">
                <span style="display: inline-block; font-size: 11px; font-weight: 700; text-transform: uppercase; letter-spacing: 0.5px; padding: 4px 10px; border-radius: 9999px; background-color: ${badge.bg}; border: 1px solid ${badge.border}; color: ${badge.text};">
                  ${stepLabel || productLabel}
                </span>
              </div>
              <h3 style="color: #0f172a; font-size: 18px; font-weight: 800; margin: 0 0 12px 0;">${title}</h3>
              <p style="color: #334155; font-size: 14px; margin: 0 0 14px 0; line-height: 1.6;">Hello <strong>${recipientName}</strong>,</p>
              <p style="color: #334155; font-size: 14px; margin: 0 0 20px 0; line-height: 1.6;">${message}</p>
              ${
                applicationNumber || formattedAmount
                  ? `<div style="background-color: #f8fafc; border: 1px solid #e2e8f0; border-radius: 10px; padding: 14px 16px; margin-bottom: 20px; font-size: 13px; color: #334155;">
                      ${applicationNumber ? `<div style="margin-bottom: 4px;"><strong>Application Ref:</strong> ${applicationNumber}</div>` : ''}
                      <div style="margin-bottom: 4px;"><strong>Product:</strong> ${productLabel}</div>
                      ${formattedAmount ? `<div><strong>Amount:</strong> ${formattedAmount}</div>` : ''}
                    </div>`
                  : ''
              }
              <p style="color: #64748b; font-size: 12px; line-height: 1.5; margin: 0;">Log in to your MintBridge Employee Portal to view full status details and next steps.</p>
            </div>
            <div style="text-align: center; margin-top: 24px;">
              <p style="color: #94a3b8; font-size: 11px; margin: 0;">© 2026 Dada Advisory Services LLP • RBI Digital Lending Compliant LSP</p>
            </div>
          </div>
        `;

        const subject =
          isSandbox && email !== sandboxOwnerEmail
            ? `${title}${applicationNumber ? ` (${applicationNumber})` : ''} — for ${recipientName} (${email})`
            : `${title}${applicationNumber ? ` (${applicationNumber})` : ''} — MintBridge`;

        const response = await fetch('https://api.resend.com/emails', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${this.resendApiKey}`,
          },
          body: JSON.stringify({
            from: this.emailFrom,
            to: [targetEmail],
            subject,
            html: htmlBody,
          }),
        });

        const data = (await response.json().catch(() => ({}))) as any;

        if (!response.ok) {
          const errMsg = data?.message || `HTTP ${response.status} from Resend`;
          this.logger.error(`Loan step email failed for ${email}: ${errMsg}`);
          return {
            success: false,
            channel: 'EMAIL',
            recipient: email,
            simulated: false,
            error: errMsg,
          };
        }

        this.logger.log(`Loan step email sent via Resend to ${targetEmail} (${title})`);
        return {
          success: true,
          channel: 'EMAIL',
          messageId: data?.id,
          recipient: email,
          simulated: false,
        };
      } catch (err: any) {
        this.logger.error(`Error sending loan step email: ${err.message}`);
        return {
          success: false,
          channel: 'EMAIL',
          recipient: email,
          simulated: false,
          error: err.message,
        };
      }
    } else {
      this.logger.log(
        `✉️ [LOAN EMAIL SIMULATION] To: ${email} | Title: ${title} | App: ${applicationNumber || 'N/A'} | ${message}`,
      );
      return {
        success: true,
        channel: 'EMAIL_SIMULATED',
        messageId: `loan_email_sim_${Date.now()}`,
        recipient: email,
        simulated: true,
      };
    }
  }

  /**
   * Persists an in-app Notification for the employee AND dispatches a step Email.
   * Never throws — safe to invoke from any loan lifecycle transition or NBFC webhook.
   */
  async notifyEmployeeLoanStep(params: LoanStepNotificationParams): Promise<void> {
    if (!this.prisma) return;

    try {
      const employee = await this.prisma.employee.findUnique({
        where: { id: params.employeeId },
        include: {
          user: { select: { id: true, email: true, fullName: true, phoneNumber: true } },
          organization: { select: { name: true } },
        },
      });

      if (!employee) {
        this.logger.warn(`Skipping loan notification: employee ${params.employeeId} not found.`);
        return;
      }

      const recipientEmail = employee.user?.email || employee.officialEmail;
      const recipientName =
        employee.user?.fullName || `${employee.firstName} ${employee.lastName}`.trim();

      // 1. In-app Notification (if employee has a portal User account)
      if (employee.user?.id && this.prisma.notification?.create) {
        await this.prisma.notification.create({
          data: {
            userId: employee.user.id,
            title: params.title,
            message: params.message,
            type: params.type || 'INFO',
            linkUrl: params.linkUrl || '/employee/applications',
          },
        });
      }

      // 2. Email Notification via durable Outbox Queue (fallback to direct Resend in unit tests)
      if (recipientEmail) {
        const emailPayload = {
          email: recipientEmail,
          recipientName,
          organizationName: employee.organization?.name,
          title: params.title,
          message: params.message,
          type: params.type,
          applicationNumber: params.applicationNumber,
          productType: params.productType,
          stepLabel: params.stepLabel,
          amountPaise: params.amountPaise,
        };

        if (this.outboxQueue && this.prisma?.outboxEvent) {
          await this.outboxQueue.enqueue(
            API_OUTBOX_TOPICS.NOTIFICATION_LOAN_STEP,
            emailPayload,
          );
        } else if (this.prisma?.outboxEvent?.create) {
          await this.prisma.outboxEvent.create({
            data: {
              topic: API_OUTBOX_TOPICS.NOTIFICATION_LOAN_STEP,
              payloadJson: JSON.stringify({ data: emailPayload }),
              status: 'PENDING',
              retryCount: 0,
            },
          });
        } else {
          await this.sendLoanStepEmail(emailPayload);
        }
      }

      // 3. Gupshup WhatsApp Update — STRICTLY ONLY for KYC_VERIFIED, SANCTIONED, and DISBURSED
      if (
        params.whatsappEvent &&
        ALLOWED_GUPSHUP_MILESTONE_EVENTS.has(params.whatsappEvent)
      ) {
        const rawMobile = employee.user?.phoneNumber || employee.mobileNumber;
        const normalized = normalizeIndianMobile(rawMobile);
        if (normalized && normalized.valid && !normalized.isPlaceholder) {
          const waPayload: GupshupMilestoneUpdateParams = {
            mobileNumber: normalized.e164,
            event: params.whatsappEvent,
            recipientName,
            organizationName: employee.organization?.name,
            applicationNumber: params.applicationNumber,
            amountPaise: params.amountPaise,
            reference: params.disbursementUtr,
          };
          const waIdempotencyKey = `wa-update:${params.whatsappEvent}:${params.applicationNumber || params.employeeId}`;

          if (this.outboxQueue && this.prisma?.outboxEvent) {
            await this.outboxQueue.enqueue(
              API_OUTBOX_TOPICS.NOTIFICATION_WHATSAPP_UPDATE,
              waPayload,
              { idempotencyKey: waIdempotencyKey },
            );
          } else if (this.prisma?.outboxEvent?.create) {
            await this.prisma.outboxEvent.create({
              data: {
                topic: API_OUTBOX_TOPICS.NOTIFICATION_WHATSAPP_UPDATE,
                payloadJson: JSON.stringify({
                  data: waPayload,
                  idempotencyKey: waIdempotencyKey,
                }),
                status: 'PENDING',
                retryCount: 0,
              },
            });
          } else {
            await this.sendWhatsappMilestoneUpdate(waPayload);
          }
        }
      }
    } catch (err: any) {
      this.logger.error(
        `Failed to dispatch loan step notification for employee ${params.employeeId}: ${err.message}`,
      );
    }
  }

  /**
   * Fetches recent in-app notifications + unread count + pagination metadata for the logged-in user
   */
  async getForUser(userId: string, limitOrQuery: number | PaginationQuery = 30) {
    const query: PaginationQuery =
      typeof limitOrQuery === 'number' ? { limit: limitOrQuery } : limitOrQuery || {};
    const parsed = parsePagination(query, {
      allowedSortFields: ['createdAt', 'isRead', 'type'],
      defaultSortBy: 'createdAt',
      defaultSortOrder: 'desc',
      defaultLimit: 30,
    });

    if (!this.prisma) {
      return {
        notifications: [],
        unreadCount: 0,
        pagination: {
          total: 0,
          page: parsed.page,
          limit: parsed.limit,
          totalPages: 1,
          hasNext: false,
          hasPrev: false,
          sortBy: parsed.sortBy,
          sortOrder: parsed.sortOrder,
        },
      };
    }

    const [notifications, unreadCount, total] = await Promise.all([
      this.prisma.notification.findMany({
        where: { userId },
        orderBy: parsed.orderBy,
        skip: parsed.skip,
        take: parsed.take,
      }),
      this.prisma.notification.count({
        where: { userId, isRead: false },
      }),
      this.prisma.notification.count({
        where: { userId },
      }),
    ]);

    const totalPages = Math.max(1, Math.ceil(total / parsed.limit));
    return {
      notifications,
      unreadCount,
      pagination: {
        total,
        page: parsed.page,
        limit: parsed.limit,
        totalPages,
        hasNext: parsed.page < totalPages,
        hasPrev: parsed.page > 1,
        sortBy: parsed.sortBy,
        sortOrder: parsed.sortOrder,
      },
    };
  }

  async markAsRead(userId: string, notificationId: string) {
    if (!this.prisma) return { updated: 0 };

    const result = await this.prisma.notification.updateMany({
      where: { id: notificationId, userId },
      data: { isRead: true },
    });

    return { updated: result.count };
  }

  async markAllAsRead(userId: string) {
    if (!this.prisma) return { updated: 0 };

    const result = await this.prisma.notification.updateMany({
      where: { userId, isRead: false },
      data: { isRead: true },
    });

    return { updated: result.count };
  }
}
