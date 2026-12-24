import { Injectable, Logger } from '@nestjs/common';
import { normalizeIndianMobile } from '../../../common/phone.utils';

export interface GupshupOtpParams {
  mobileNumber: string;
  otp: string;
  organizationName?: string;
  purpose?: string;
  recipientName?: string;
}

export type GupshupMilestoneEvent = 'KYC_VERIFIED' | 'SANCTIONED' | 'DISBURSED';

export const ALLOWED_GUPSHUP_MILESTONE_EVENTS: ReadonlySet<GupshupMilestoneEvent> = new Set([
  'KYC_VERIFIED',
  'SANCTIONED',
  'DISBURSED',
]);

export interface GupshupMilestoneUpdateParams {
  mobileNumber: string;
  event: GupshupMilestoneEvent;
  recipientName?: string;
  organizationName?: string;
  applicationNumber?: string;
  amountPaise?: number;
  reference?: string;
}

export interface GupshupOtpResult {
  success: boolean;
  channel: 'WHATSAPP' | 'WHATSAPP_SIMULATED';
  messageId?: string;
  recipient: string;
  simulated: boolean;
  error?: string;
}

@Injectable()
export class GupshupWhatsappAdapter {
  private readonly logger = new Logger(GupshupWhatsappAdapter.name);

  get isLiveMode(): boolean {
    const apiKey = this.apiKey;
    const mode = (process.env.GUPSHUP_MODE || (apiKey ? 'live' : 'sandbox')).toLowerCase();
    return mode === 'live' && Boolean(apiKey);
  }

  private get baseUrl(): string {
    return (process.env.GUPSHUP_BASE_URL || 'https://api.gupshup.io').replace(/\/+$/, '');
  }

  private get apiKey(): string {
    return (process.env.GUPSHUP_API_KEY || '').trim();
  }

  private get appName(): string {
    return (process.env.GUPSHUP_APP_NAME || 'MintBridge').trim();
  }

  private get sourceNumber(): string {
    return (process.env.GUPSHUP_SOURCE_NUMBER || '').replace(/[^0-9]/g, '');
  }

  private get otpTemplateId(): string {
    return (process.env.GUPSHUP_OTP_TEMPLATE_ID || '').trim();
  }

  private get autoOptIn(): boolean {
    return (process.env.GUPSHUP_AUTO_OPT_IN ?? 'true').toLowerCase() !== 'false';
  }

  private getMilestoneTemplateId(event: GupshupMilestoneEvent): string {
    switch (event) {
      case 'KYC_VERIFIED':
        return (process.env.GUPSHUP_KYC_VERIFIED_TEMPLATE_ID || '').trim();
      case 'SANCTIONED':
        return (process.env.GUPSHUP_SANCTIONED_TEMPLATE_ID || '').trim();
      case 'DISBURSED':
        return (process.env.GUPSHUP_DISBURSED_TEMPLATE_ID || '').trim();
      default:
        return '';
    }
  }

  private formatDestination(mobileNumber: string): { e164NoPlus: string; recipient: string } {
    const normalized = normalizeIndianMobile(mobileNumber);
    if (normalized) {
      return {
        e164NoPlus: normalized.e164NoPlus,
        recipient: normalized.e164,
      };
    }

    const digits = String(mobileNumber || '').replace(/[^0-9]/g, '');
    const e164NoPlus =
      digits.startsWith('91') && digits.length === 12
        ? digits
        : digits.length === 10
        ? `91${digits}`
        : digits;

    return {
      e164NoPlus,
      recipient: `+${e164NoPlus}`,
    };
  }

  async optInUser(destinationE164NoPlus: string): Promise<void> {
    if (!this.apiKey || !this.appName) return;

    try {
      const response = await fetch(
        `${this.baseUrl}/sm/api/v1/app/opt/in/${encodeURIComponent(this.appName)}`,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/x-www-form-urlencoded',
            apikey: this.apiKey,
          },
          body: new URLSearchParams({
            user: destinationE164NoPlus,
          }).toString(),
        },
      );

      if (!response.ok) {
        const text = await response.text().catch(() => '');
        this.logger.warn(
          `Gupshup opt-in returned HTTP ${response.status} for +${destinationE164NoPlus}: ${text}`,
        );
      }
    } catch (err: any) {
      this.logger.warn(
        `Gupshup opt-in warning for +${destinationE164NoPlus}: ${err?.message || err}`,
      );
    }
  }

  async sendOtp(params: GupshupOtpParams): Promise<GupshupOtpResult> {
    const { e164NoPlus, recipient } = this.formatDestination(params.mobileNumber);
    const orgName = params.organizationName || 'MintBridge';
    const purpose = params.purpose || 'verification';

    if (!this.isLiveMode) {
      this.logger.log(
        `[GUPSHUP WHATSAPP SIMULATION] OTP dispatched to ${recipient} | Code: [${params.otp}] | Purpose: ${purpose} (${orgName})`,
      );
      return {
        success: true,
        channel: 'WHATSAPP_SIMULATED',
        messageId: `gupshup_sim_${Date.now()}`,
        recipient,
        simulated: true,
      };
    }

    if (!this.sourceNumber || !this.appName) {
      const error = 'Missing GUPSHUP_SOURCE_NUMBER or GUPSHUP_APP_NAME configuration.';
      this.logger.error(`Gupshup dispatch aborted: ${error}`);
      return {
        success: false,
        channel: 'WHATSAPP',
        recipient,
        simulated: false,
        error,
      };
    }

    try {
      if (this.autoOptIn) {
        await this.optInUser(e164NoPlus);
      }

      const useTemplateApi = Boolean(this.otpTemplateId);
      const endpoint = useTemplateApi
        ? `${this.baseUrl}/wa/api/v1/template/msg`
        : `${this.baseUrl}/sm/api/v1/msg`;

      const formParams = new URLSearchParams({
        channel: 'whatsapp',
        source: this.sourceNumber,
        'src.name': this.appName,
        destination: e164NoPlus,
      });

      if (useTemplateApi) {
        formParams.set(
          'template',
          JSON.stringify({
            id: this.otpTemplateId,
            params: [params.otp],
          }),
        );
      } else {
        formParams.set(
          'message',
          JSON.stringify({
            type: 'text',
            text: `${params.otp} is your MintBridge verification code for ${purpose} (${orgName}). Valid for 10 minutes. Do not share this OTP.`,
          }),
        );
      }

      this.logger.log(
        `Dispatching live WhatsApp OTP via Gupshup (${useTemplateApi ? 'template' : 'session'}) to ${recipient}...`,
      );

      const response = await fetch(endpoint, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/x-www-form-urlencoded',
          apikey: this.apiKey,
          'Cache-Control': 'no-cache',
        },
        body: formParams.toString(),
      });

      const data = (await response.json().catch(() => ({}))) as any;

      if (!response.ok || data?.status === 'error') {
        const errMsg =
          data?.message || data?.error || `HTTP ${response.status} from Gupshup WhatsApp API`;
        this.logger.error(`Gupshup dispatch failed for ${recipient}: ${errMsg}`);
        return {
          success: false,
          channel: 'WHATSAPP',
          recipient,
          simulated: false,
          error: errMsg,
        };
      }

      const messageId = data?.messageId || data?.id;
      this.logger.log(
        `Live WhatsApp OTP submitted via Gupshup to ${recipient} (messageId: ${messageId || 'n/a'})`,
      );
      return {
        success: true,
        channel: 'WHATSAPP',
        messageId,
        recipient,
        simulated: false,
      };
    } catch (err: any) {
      this.logger.error(`Error connecting to Gupshup API: ${err?.message || err}`);
      return {
        success: false,
        channel: 'WHATSAPP',
        recipient,
        simulated: false,
        error: err?.message || 'Failed to reach Gupshup WhatsApp API',
      };
    }
  }

  /**
   * Sends a WhatsApp milestone update strictly for KYC_VERIFIED, SANCTIONED, or DISBURSED.
   * Rejects any other event at runtime.
   */
  async sendMilestoneUpdate(params: GupshupMilestoneUpdateParams): Promise<GupshupOtpResult> {
    if (!ALLOWED_GUPSHUP_MILESTONE_EVENTS.has(params.event)) {
      this.logger.warn(
        `Blocked unsupported Gupshup WhatsApp update event: ${String(params.event)}`,
      );
      return {
        success: false,
        channel: 'WHATSAPP',
        recipient: '',
        simulated: !this.isLiveMode,
        error: 'Unsupported Gupshup WhatsApp update event.',
      };
    }

    const { e164NoPlus, recipient } = this.formatDestination(params.mobileNumber);
    const recipientName = params.recipientName?.trim() || 'Employee';
    const appRef = params.applicationNumber?.trim() || 'your application';
    const formattedAmount =
      params.amountPaise && params.amountPaise > 0
        ? `₹${Math.round(params.amountPaise / 100).toLocaleString('en-IN')}`
        : 'your approved amount';
    const reference = params.reference?.trim() || 'Salary Bank Account';

    let templateParams: string[];
    let fallbackText: string;

    if (params.event === 'KYC_VERIFIED') {
      templateParams = [recipientName];
      fallbackText = `Hi ${recipientName}, your Digital KYC has been verified on MintBridge. You can now apply for EWA and Salary-Linked Loans.`;
    } else if (params.event === 'SANCTIONED') {
      templateParams = [recipientName, appRef, formattedAmount];
      fallbackText = `Hi ${recipientName}, great news! Your loan application ${appRef} for ${formattedAmount} has been sanctioned by our lending partner. Log in to MintBridge to view your offer and next steps.`;
    } else {
      templateParams = [recipientName, appRef, formattedAmount, reference];
      fallbackText = `Hi ${recipientName}, your loan ${appRef} of ${formattedAmount} has been disbursed to your bank account (Ref: ${reference}). View details on MintBridge.`;
    }

    if (!this.isLiveMode) {
      this.logger.log(
        `[GUPSHUP WHATSAPP UPDATE SIMULATION] Event: ${params.event} | To: ${recipient} | ${fallbackText}`,
      );
      return {
        success: true,
        channel: 'WHATSAPP_SIMULATED',
        messageId: `gupshup_update_sim_${Date.now()}`,
        recipient,
        simulated: true,
      };
    }

    if (!this.sourceNumber || !this.appName) {
      const error = 'Missing GUPSHUP_SOURCE_NUMBER or GUPSHUP_APP_NAME configuration.';
      this.logger.error(`Gupshup milestone update aborted: ${error}`);
      return {
        success: false,
        channel: 'WHATSAPP',
        recipient,
        simulated: false,
        error,
      };
    }

    try {
      if (this.autoOptIn) {
        await this.optInUser(e164NoPlus);
      }

      const templateId = this.getMilestoneTemplateId(params.event);
      const useTemplateApi = Boolean(templateId);
      const endpoint = useTemplateApi
        ? `${this.baseUrl}/wa/api/v1/template/msg`
        : `${this.baseUrl}/sm/api/v1/msg`;

      const formParams = new URLSearchParams({
        channel: 'whatsapp',
        source: this.sourceNumber,
        'src.name': this.appName,
        destination: e164NoPlus,
      });

      if (useTemplateApi) {
        formParams.set(
          'template',
          JSON.stringify({
            id: templateId,
            params: templateParams,
          }),
        );
      } else {
        formParams.set(
          'message',
          JSON.stringify({
            type: 'text',
            text: fallbackText,
          }),
        );
      }

      this.logger.log(
        `Dispatching live Gupshup WhatsApp update (${params.event}, ${useTemplateApi ? 'template' : 'session'}) to ${recipient}...`,
      );

      const response = await fetch(endpoint, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/x-www-form-urlencoded',
          apikey: this.apiKey,
          'Cache-Control': 'no-cache',
        },
        body: formParams.toString(),
      });

      const data = (await response.json().catch(() => ({}))) as any;

      if (!response.ok || data?.status === 'error') {
        const errMsg =
          data?.message || data?.error || `HTTP ${response.status} from Gupshup WhatsApp API`;
        this.logger.error(`Gupshup update (${params.event}) failed for ${recipient}: ${errMsg}`);
        return {
          success: false,
          channel: 'WHATSAPP',
          recipient,
          simulated: false,
          error: errMsg,
        };
      }

      const messageId = data?.messageId || data?.id;
      this.logger.log(
        `Live Gupshup WhatsApp update (${params.event}) submitted to ${recipient} (messageId: ${messageId || 'n/a'})`,
      );
      return {
        success: true,
        channel: 'WHATSAPP',
        messageId,
        recipient,
        simulated: false,
      };
    } catch (err: any) {
      this.logger.error(`Error sending Gupshup milestone update: ${err?.message || err}`);
      return {
        success: false,
        channel: 'WHATSAPP',
        recipient,
        simulated: false,
        error: err?.message || 'Failed to reach Gupshup WhatsApp API',
      };
    }
  }
}
