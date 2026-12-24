import {
  Injectable,
  Logger,
  ForbiddenException,
  BadRequestException,
  UnauthorizedException,
  Optional,
} from '@nestjs/common';
import { PrismaService } from '../../common/prisma.service';
import { compareWithHrmsMobile } from '../../common/phone.utils';
import { KnitHrmsAdapter } from './providers/knit-hrms.adapter';

const MOBILE_WHATSAPP_OTP_KYC_TYPE = 'MOBILE_WHATSAPP_OTP';

const KNIT_SUPPORTED_PROVIDERS = [
  'KEKA',
  'DARWINBOX',
  'GREYTHR',
  'HRONE',
  'ZOHO_PEOPLE',
  'SAP_SUCCESSFACTORS',
  'WORKDAY',
];

@Injectable()
export class HrmsService {
  private readonly logger = new Logger(HrmsService.name);

  constructor(
    private prisma: PrismaService,
    @Optional() private knitAdapter?: KnitHrmsAdapter,
  ) { }

  private get adapter(): KnitHrmsAdapter {
    if (!this.knitAdapter) {
      this.knitAdapter = new KnitHrmsAdapter();
    }
    return this.knitAdapter;
  }

  private extractKnitIntegrationId(apiUrl?: string | null): string | null {
    if (!apiUrl) return null;
    if (apiUrl.startsWith('knit://')) {
      return apiUrl.slice('knit://'.length).trim() || null;
    }
    return null;
  }

  async getStatus(organizationId: string) {
    let integration = await this.prisma.hRMSIntegration.findFirst({
      where: { organizationId },
      include: { organization: { select: { name: true, code: true } } },
    });

    const isLive = this.adapter.isLiveMode;

    if (!integration) {
      integration = await this.prisma.hRMSIntegration.create({
        data: {
          organizationId,
          provider: 'KNIT_UNIFIED',
          apiUrl: null,
          status: 'NOT_CONNECTED',
          lastSyncStatus: 'PENDING_AUTH',
          autoSyncDaily: true,
        },
        include: { organization: { select: { name: true, code: true } } },
      });
    }

    const knitIntegrationId = this.extractKnitIntegrationId(integration.apiUrl);

    return {
      ...integration,
      sdkProvider: 'KNIT',
      knitIntegrationId,
      isConnected: Boolean(knitIntegrationId) || integration.status === 'CONNECTED',
      isSimulated: !isLive,
      environment: isLive ? 'KNIT_LIVE' : 'KNIT_SANDBOX',
      supportedProviders: KNIT_SUPPORTED_PROVIDERS,
      disclaimer: isLive
        ? 'Connected via Knit Unified HRIS SDK (live mode). Employee roster, salary, attendance, and exit events sync via real-time webhooks.'
        : 'Knit SDK is running in Sandbox mode (set KNIT_MODE=live and KNIT_API_KEY in API env for live corporate HRMS OAuth connections).',
      syncStateOptions: [
        'NOT_CONNECTED',
        'CONNECTED',
        'SYNC_QUEUED',
        'SYNCING',
        'SYNC_SUCCESS',
        'SYNC_FAILED',
      ],
    };
  }

  /**
   * Generates a Knit Auth Session Token for the embedded `<knit-auth>` component in the HR Portal.
   */
  async createKnitAuthSession(organizationId: string, user: any) {
    if (!user.role.startsWith('HR_') && !user.role.startsWith('DADA_')) {
      throw new ForbiddenException('Only HR or Dada administrators can connect an HRMS.');
    }

    const org = await this.prisma.organization.findUnique({
      where: { id: organizationId },
      select: { id: true, name: true, code: true },
    });

    if (!org) {
      throw new BadRequestException('Organization not found for HRMS auth session.');
    }

    const session = await this.adapter.createAuthSession({
      originOrgId: org.id,
      originOrgName: org.name,
      originUserEmail: user.email,
      originUserName: user.fullName || user.email,
      category: 'HRIS',
    });

    return {
      success: true,
      ...session,
      organizationId: org.id,
      organizationName: org.name,
    };
  }

  /**
   * Completes the Knit Embedded Auth (`onFinish`) handshake: saves Knit's `integrationId`
   * and connected HRMS app name on `HRMSIntegration`, and triggers an initial sync.
   */
  async completeKnitConnection(
    organizationId: string,
    user: any,
    payload: { integrationId: string; appName?: string; category?: string },
  ) {
    if (!user.role.startsWith('HR_') && !user.role.startsWith('DADA_')) {
      throw new ForbiddenException('Only HR or Dada administrators can connect an HRMS.');
    }
    if (!payload?.integrationId) {
      throw new BadRequestException('Knit integrationId is required.');
    }

    const normalizedProvider = (payload.appName || 'KNIT_HRIS')
      .trim()
      .toUpperCase()
      .replace(/[^A-Z0-9]+/g, '_');

    const existing = await this.prisma.hRMSIntegration.findFirst({
      where: { organizationId },
    });

    const integration = existing
      ? await this.prisma.hRMSIntegration.update({
        where: { id: existing.id },
        data: {
          provider: normalizedProvider,
          apiUrl: `knit://${payload.integrationId.trim()}`,
          status: 'CONNECTED',
          lastSyncStatus: 'SYNC_QUEUED',
          syncErrorLog: null,
          autoSyncDaily: true,
        },
      })
      : await this.prisma.hRMSIntegration.create({
        data: {
          organizationId,
          provider: normalizedProvider,
          apiUrl: `knit://${payload.integrationId.trim()}`,
          status: 'CONNECTED',
          lastSyncStatus: 'SYNC_QUEUED',
          autoSyncDaily: true,
        },
      });

    const syncJob = await this.adapter.startSync(payload.integrationId.trim());

    await this.prisma.auditEvent.create({
      data: {
        organizationId,
        userId: user.id,
        action: 'HRMS_KNIT_CONNECTED',
        resourceType: 'HRMS_INTEGRATION',
        resourceId: integration.id,
        metadataJson: JSON.stringify({
          sdk: 'KNIT',
          provider: normalizedProvider,
          knitIntegrationId: payload.integrationId.trim(),
          syncJobId: syncJob.syncJobId,
          mode: syncJob.mode,
          connectedBy: user.email,
        }),
      },
    });

    return {
      success: true,
      integration,
      knitIntegrationId: payload.integrationId.trim(),
      syncJob,
      message: `${normalizedProvider} connected via Knit SDK and initial synchronization queued.`,
    };
  }

  /**
   * Triggers an on-demand sync via Knit (`POST /v1.0/sync.start`) or sandbox simulation.
   */
  async triggerSync(organizationId: string, user: any) {
    if (!user.role.startsWith('HR_') && !user.role.startsWith('DADA_')) {
      throw new ForbiddenException(
        'Access denied: Only HR and Dada administrators can trigger HRMS synchronization.',
      );
    }

    let integration = await this.prisma.hRMSIntegration.findFirst({
      where: { organizationId },
    });

    if (!integration) {
      integration = await this.prisma.hRMSIntegration.create({
        data: {
          organizationId,
          provider: 'KNIT_UNIFIED',
          apiUrl: null,
          status: 'NOT_CONNECTED',
          autoSyncDaily: true,
        },
      });
    }

    const knitIntegrationId = this.extractKnitIntegrationId(integration.apiUrl);

    if (this.adapter.isLiveMode && !knitIntegrationId) {
      throw new BadRequestException(
        'No Knit HRMS integration connected yet. Click "Connect HRMS via Knit" first.',
      );
    }

    await this.prisma.hRMSIntegration.update({
      where: { id: integration.id },
      data: {
        status: 'SYNCING',
        lastSyncStatus: 'SYNCING',
      },
    });

    const syncJob = await this.adapter.startSync(
      knitIntegrationId || `sbx_${organizationId.slice(0, 8)}`,
    );

    // Also pull current-month attendance via Knit Attendance API when live
    let syncedAttendanceCount = 0;
    if (this.adapter.isLiveMode && knitIntegrationId) {
      const now = new Date();
      const monthStart = new Date(now.getFullYear(), now.getMonth(), 1).toISOString().slice(0, 10);
      const today = now.toISOString().slice(0, 10);
      const summaries = await this.adapter.fetchAttendance(knitIntegrationId, monthStart, today);

      for (const summary of summaries) {
        const emp = await this.prisma.employee.findFirst({
          where: {
            organizationId,
            OR: [
              ...(summary.officialEmail ? [{ officialEmail: summary.officialEmail }] : []),
              ...(summary.employeeCode ? [{ employeeCode: summary.employeeCode }] : []),
            ],
          },
          select: { id: true },
        });
        if (!emp) continue;

        await this.prisma.attendanceRecord.upsert({
          where: {
            employeeId_year_month: {
              employeeId: emp.id,
              year: summary.year,
              month: summary.month,
            },
          },
          update: {
            totalPayableDays: summary.totalPayableDays,
            daysPresent: summary.daysPresent,
            paidLeaveDays: summary.paidLeaveDays,
            lossOfPayDays: summary.lossOfPayDays,
            totalApprovedWorkedDays: summary.totalApprovedWorkedDays,
          },
          create: {
            employeeId: emp.id,
            year: summary.year,
            month: summary.month,
            totalPayableDays: summary.totalPayableDays,
            daysPresent: summary.daysPresent,
            paidLeaveDays: summary.paidLeaveDays,
            lossOfPayDays: summary.lossOfPayDays,
            totalApprovedWorkedDays: summary.totalApprovedWorkedDays,
          },
        });
        syncedAttendanceCount++;
      }
    }

    const updated = await this.prisma.hRMSIntegration.update({
      where: { id: integration.id },
      data: {
        status: 'CONNECTED',
        lastSyncAt: new Date(),
        lastSyncStatus: this.adapter.isLiveMode ? 'SYNC_QUEUED' : 'SYNC_SUCCESS',
        syncErrorLog: null,
      },
    });

    await this.prisma.auditEvent.create({
      data: {
        organizationId,
        userId: user.id,
        action: 'HRMS_KNIT_MANUAL_SYNC',
        resourceType: 'HRMS_INTEGRATION',
        resourceId: integration.id,
        metadataJson: JSON.stringify({
          sdk: 'KNIT',
          provider: integration.provider,
          knitIntegrationId,
          syncJobId: syncJob.syncJobId,
          triggeredBy: user.email,
          mode: syncJob.mode,
          timestamp: new Date().toISOString(),
        }),
      },
    });

    const employeeCount = await this.prisma.employee.count({ where: { organizationId } });

    return {
      success: true,
      isSimulated: !this.adapter.isLiveMode,
      syncJob,
      message: this.adapter.isLiveMode
        ? `Knit HRIS sync job (${syncJob.syncJobId}) queued for ${integration.provider}${syncedAttendanceCount ? ` (${syncedAttendanceCount} attendance summaries refreshed)` : ''}. Incoming employee records will arrive via Knit webhooks.`
        : `Knit Sandbox sync completed for ${integration.provider}. ${employeeCount} employee records verified.`,
      integration: updated,
      syncedEmployeeCount: employeeCount,
      syncedAttendanceCount,
    };
  }

  /**
   * Receives Knit Sync & Integration Webhooks (`POST /hrms/knit/webhook`).
   * Verifies `X-Knit-Signature` (Base64URL HMAC-SHA256) and upserts Employee, Salary,
   * Attendance, and BankAccount records into the matching organization.
   */
  async processKnitWebhook(
    payload: any,
    signatureHeader?: string,
    rawBody?: string,
    integrationIdHeader?: string,
  ) {
    const bodyString = rawBody || JSON.stringify(payload || {});
    const isProductionOrStaging =
      process.env.NODE_ENV === 'production' || process.env.NODE_ENV === 'staging';

    if (this.adapter.isLiveMode || isProductionOrStaging || signatureHeader) {
      const isValid = this.adapter.verifyWebhookSignature(bodyString, signatureHeader);
      if (!isValid) {
        this.logger.warn('Rejected Knit webhook due to invalid or missing X-Knit-Signature.');
        throw new UnauthorizedException('Invalid Knit webhook signature (X-Knit-Signature).');
      }
    }

    const eventType = String(
      payload?.eventType || payload?.event?.type || payload?.type || 'sync.heartbeat',
    );
    const eventId = payload?.eventId ? `KNIT_${String(payload.eventId).trim()}` : null;
    const recordId = payload?.recordId ? String(payload.recordId).trim() : undefined;
    const knitIntegrationId = String(
      integrationIdHeader ||
      payload?.integrationId ||
      payload?.event?.integrationId ||
      payload?.integrationDetails?.id ||
      '',
    ).trim();

    // Always acknowledge Knit heartbeat / synthetic test pings with HTTP 200
    if (eventType === 'sync.heartbeat') {
      return {
        status: 'HEARTBEAT_OK',
        eventType,
        knitIntegrationId: knitIntegrationId || null,
      };
    }

    if (!knitIntegrationId) {
      this.logger.log(`Acknowledged Knit webhook test event (${eventType}) without integrationId.`);
      return {
        status: 'TEST_EVENT_ACKNOWLEDGED',
        eventType,
      };
    }

    // Deduplicate webhook delivery using Knit's eventId when available
    if (eventId && this.prisma.idempotencyRecord?.findUnique) {
      const existingEvent = await this.prisma.idempotencyRecord.findUnique({
        where: { key: eventId },
      });
      if (existingEvent) {
        return {
          status: 'IDEMPOTENT_IGNORED',
          eventId,
          eventType,
          knitIntegrationId,
        };
      }
    }

    const integration = await this.prisma.hRMSIntegration.findFirst({
      where: { apiUrl: `knit://${knitIntegrationId}` },
    });

    if (!integration) {
      this.logger.warn(`Knit webhook received for unknown integrationId=${knitIntegrationId}`);
      return {
        status: 'IGNORED_UNKNOWN_INTEGRATION',
        eventType,
        knitIntegrationId,
      };
    }

    // Handle sync.failed cleanly with HTTP 200
    if (eventType === 'sync.failed') {
      const errMsg = String(
        payload?.eventData?.error || payload?.error?.msg || payload?.message || 'Knit sync failed',
      );
      await this.prisma.hRMSIntegration.update({
        where: { id: integration.id },
        data: {
          lastSyncStatus: 'SYNC_FAILED',
          syncErrorLog: errMsg.slice(0, 1000),
        },
      });
      return {
        status: 'SYNC_FAILED_RECORDED',
        eventType,
        knitIntegrationId,
      };
    }

    // Handle sync lifecycle completion events cleanly
    if (
      eventType === 'sync.events.processed' ||
      eventType === 'sync.events.allConsumed' ||
      eventType === 'sync.completed'
    ) {
      await this.prisma.hRMSIntegration.update({
        where: { id: integration.id },
        data: {
          status: 'CONNECTED',
          lastSyncAt: new Date(),
          lastSyncStatus: 'SYNC_SUCCESS',
          syncErrorLog: null,
        },
      });
      if (eventId && this.prisma.idempotencyRecord?.create) {
        await this.prisma.idempotencyRecord
          .create({
            data: {
              key: eventId,
              operationName: 'KNIT_WEBHOOK',
              responseJson: JSON.stringify({ status: 'SYNC_COMPLETED' }),
            },
          })
          .catch(() => { });
      }
      return {
        status: 'SYNC_COMPLETED',
        eventType,
        knitIntegrationId,
      };
    }

    // Handle record.deleted by marking matching employee TERMINATED to block EWA/Loans immediately
    if (eventType === 'record.deleted') {
      const deletedEmail = String(
        payload?.eventData?.profile?.workEmail || payload?.eventData?.workEmail || '',
      )
        .trim()
        .toLowerCase();
      const deletedCode = String(
        recordId || payload?.eventData?.profile?.employeeId || payload?.eventData?.id || '',
      ).trim();

      let terminatedCount = 0;
      if (deletedEmail || deletedCode) {
        const res = await this.prisma.employee.updateMany({
          where: {
            organizationId: integration.organizationId,
            OR: [
              ...(deletedEmail ? [{ officialEmail: deletedEmail }] : []),
              ...(deletedCode ? [{ employeeCode: deletedCode }] : []),
            ],
          },
          data: {
            employmentStatus: 'TERMINATED',
            resignationDate: new Date(),
          },
        });
        terminatedCount = res.count;
      }

      if (eventId && this.prisma.idempotencyRecord?.create) {
        await this.prisma.idempotencyRecord
          .create({
            data: {
              key: eventId,
              operationName: 'KNIT_WEBHOOK',
              responseJson: JSON.stringify({ status: 'PROCESSED', terminatedCount }),
            },
          })
          .catch(() => { });
      }

      return {
        status: 'PROCESSED',
        eventType,
        knitIntegrationId,
        terminatedCount,
      };
    }

    // Extract record(s) from Knit's `eventData` (record.new / record.modified) or `data` / `event.data`
    const rawSource = payload?.eventData ?? payload?.event?.data ?? payload?.data;
    const rawRecords: any[] = Array.isArray(rawSource)
      ? rawSource
      : rawSource
        ? [rawSource]
        : [];

    let upsertedEmployees = 0;

    for (const raw of rawRecords) {
      const normalized = this.adapter.normalizeEmployeeRecord(raw, recordId);
      if (!normalized) continue;

      const emp = await this.prisma.employee.upsert({
        where: { officialEmail: normalized.officialEmail },
        update: {
          firstName: normalized.firstName,
          lastName: normalized.lastName,
          mobileNumber: normalized.mobileNumber,
          personalEmail: normalized.personalEmail,
          dateOfBirth: normalized.dateOfBirth,
          gender: normalized.gender,
          pincode: normalized.pincode,
          department: normalized.department,
          designation: normalized.designation,
          employmentStatus: normalized.employmentStatus,
          resignationDate: normalized.resignationDate,
        },
        create: {
          organizationId: integration.organizationId,
          employeeCode: normalized.employeeCode,
          firstName: normalized.firstName,
          lastName: normalized.lastName,
          officialEmail: normalized.officialEmail,
          personalEmail: normalized.personalEmail,
          mobileNumber: normalized.mobileNumber,
          panNumberMasked: 'PENDING-KYC',
          dateOfBirth: normalized.dateOfBirth,
          gender: normalized.gender,
          pincode: normalized.pincode,
          department: normalized.department,
          designation: normalized.designation,
          dateOfJoining: normalized.dateOfJoining,
          employmentStatus: normalized.employmentStatus,
          resignationDate: normalized.resignationDate,
        },
      });

      if (normalized.salary) {
        await this.prisma.salaryRecord.upsert({
          where: {
            employeeId_year_month: {
              employeeId: emp.id,
              year: normalized.salary.year,
              month: normalized.salary.month,
            },
          },
          update: {
            monthlyGrossPaise: normalized.salary.monthlyGrossPaise,
            monthlyNetPaise: normalized.salary.monthlyNetPaise,
            basicPayPaise: normalized.salary.basicPayPaise,
            hraPaise: normalized.salary.hraPaise,
            allowancesPaise: normalized.salary.allowancesPaise,
            pfDeductionPaise: normalized.salary.pfDeductionPaise,
            taxDeductionPaise: normalized.salary.taxDeductionPaise,
            otherDeductionsPaise: normalized.salary.otherDeductionsPaise,
          },
          create: {
            employeeId: emp.id,
            ...normalized.salary,
          },
        });
      }

      if (normalized.attendance) {
        await this.prisma.attendanceRecord.upsert({
          where: {
            employeeId_year_month: {
              employeeId: emp.id,
              year: normalized.attendance.year,
              month: normalized.attendance.month,
            },
          },
          update: {
            totalPayableDays: normalized.attendance.totalPayableDays,
            daysPresent: normalized.attendance.daysPresent,
            paidLeaveDays: normalized.attendance.paidLeaveDays,
            lossOfPayDays: normalized.attendance.lossOfPayDays,
            totalApprovedWorkedDays: normalized.attendance.totalApprovedWorkedDays,
          },
          create: {
            employeeId: emp.id,
            ...normalized.attendance,
          },
        });
      }

      if (normalized.bankAccount) {
        const existingBank = await this.prisma.bankAccount.findFirst({
          where: { employeeId: emp.id, isSalaryAccount: true },
        });
        if (!existingBank) {
          await this.prisma.bankAccount.create({
            data: {
              employeeId: emp.id,
              accountNumber: normalized.bankAccount.accountNumber,
              ifscCode: normalized.bankAccount.ifscCode,
              bankName: normalized.bankAccount.bankName,
              beneficiaryName: normalized.bankAccount.beneficiaryName,
              accountType: 'SALARY',
              isSalaryAccount: true,
              isPennyDropVerified: false,
            },
          });
        }
      }

      // Automatically re-match any previously OTP-verified WhatsApp phone against latest Knit HRMS mobile
      const kycDelegate = (this.prisma as any)?.kYCRecord;
      if (
        typeof kycDelegate?.findFirst === 'function' &&
        typeof kycDelegate?.update === 'function'
      ) {
        const phoneKyc = await kycDelegate.findFirst({
          where: {
            employeeId: emp.id,
            documentType: MOBILE_WHATSAPP_OTP_KYC_TYPE,
            status: 'VERIFIED',
          },
          orderBy: { createdAt: 'desc' },
        });
        if (phoneKyc?.rawResponse) {
          try {
            const parsed = JSON.parse(phoneKyc.rawResponse);
            if (parsed?.phoneE164) {
              const previousStatus = parsed.hrmsMatchStatus;
              const comparison = compareWithHrmsMobile(parsed.phoneE164, normalized.mobileNumber);
              const updatedMeta = {
                ...parsed,
                hrmsPhoneMatch: comparison.matched,
                hrmsMatchStatus: comparison.status,
                hrmsPhoneMasked: comparison.hrmsMasked,
                hrmsSource: integration.provider,
                hrmsLastCheckedAt: new Date().toISOString(),
              };
              await kycDelegate.update({
                where: { id: phoneKyc.id },
                data: {
                  rawResponse: JSON.stringify(updatedMeta),
                },
              });

              const auditCreator = (this.prisma as any)?.auditEvent?.create;
              if (
                previousStatus !== comparison.status &&
                comparison.status !== 'HRMS_MISSING' &&
                typeof auditCreator === 'function'
              ) {
                await auditCreator.call((this.prisma as any).auditEvent, {
                  data: {
                    organizationId: integration.organizationId,
                    action:
                      comparison.status === 'MATCHED'
                        ? 'KNIT_HRMS_PHONE_MATCHED'
                        : 'KNIT_HRMS_PHONE_MISMATCH',
                    resourceType: 'EMPLOYEE_PHONE',
                    resourceId: emp.id,
                    metadataJson: JSON.stringify({
                      previousStatus: previousStatus || null,
                      newStatus: comparison.status,
                      verifiedPhoneMasked: comparison.verifiedMasked,
                      hrmsPhoneMasked: comparison.hrmsMasked,
                      hrmsSource: integration.provider,
                    }),
                  },
                });
              }
            }
          } catch {
            // Ignore malformed JSON metadata on legacy KYC records
          }
        }
      }

      upsertedEmployees++;
    }

    await this.prisma.hRMSIntegration.update({
      where: { id: integration.id },
      data: {
        status: 'CONNECTED',
        lastSyncAt: new Date(),
        lastSyncStatus: 'SYNC_SUCCESS',
        syncErrorLog: null,
      },
    });

    if (eventId && this.prisma.idempotencyRecord?.create) {
      await this.prisma.idempotencyRecord
        .create({
          data: {
            key: eventId,
            operationName: 'KNIT_WEBHOOK',
            responseJson: JSON.stringify({ status: 'PROCESSED', upsertedEmployees }),
          },
        })
        .catch(() => { });
    }

    return {
      status: 'PROCESSED',
      eventType,
      knitIntegrationId,
      upsertedEmployees,
    };
  }
}
