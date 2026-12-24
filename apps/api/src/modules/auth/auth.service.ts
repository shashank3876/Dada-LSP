import {
  Injectable,
  UnauthorizedException,
  BadRequestException,
  HttpException,
  HttpStatus,
} from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import * as bcrypt from 'bcryptjs';
import * as crypto from 'crypto';
import { PrismaService } from '../../common/prisma.service';
import { InMemoryRateLimiter, DistributedRateLimiter } from '../../common/rate-limiter';
import {
  LoginDto,
  OtpVerifyDto,
  ForgotPasswordDto,
  ResetPasswordDto,
  RegisterEmployeeDto,
  InitiateEmployeeRegistrationDto,
  VerifyRegistrationOtpDto,
  AcceptSalaryDeductionUndertakingDto,
  STRONG_PASSWORD_REGEX,
  STRONG_PASSWORD_MESSAGE,
} from './dto/login.dto';
import { NotificationsService } from '../notifications/notifications.service';
import {
  compareWithHrmsMobile,
  HrmsPhoneComparisonResult,
  normalizeIndianMobile,
} from '../../common/phone.utils';

export const HR_SALARY_DEDUCTION_UNDERTAKING_PURPOSE = 'HR_SALARY_DEDUCTION_UNDERTAKING';
export const HR_SALARY_DEDUCTION_UNDERTAKING_VERSION = 'v1.0';
export const MOBILE_WHATSAPP_OTP_KYC_TYPE = 'MOBILE_WHATSAPP_OTP';

type PendingRegistrationOtp = {
  otp: string;
  mobileNumberE164?: string;
  mobileDigits10?: string;
  expiresAt: number;
  attempts: number;
  lastSentAt: number;
  otpVerified?: boolean;
  verifiedAt?: string | null;
  hrmsMatchStatus?: 'MATCHED' | 'MISMATCH' | 'HRMS_MISSING' | null;
  hrmsPhoneMasked?: string | null;
};

const MAX_FAILED_ATTEMPTS = 5;
const LOCKOUT_DURATION_MS = 15 * 60 * 1000; // 15 minutes
const MAX_FAILED_OTP_ATTEMPTS = 3;

@Injectable()
export class AuthService {
  constructor(
    private prisma: PrismaService,
    private jwtService: JwtService,
    private notificationsService: NotificationsService,
  ) {}

  async login(loginDto: LoginDto, clientIp = '127.0.0.1') {
    const normalizedEmail = loginDto.email.trim();
    // 1. Dual-Tier Rate Limiting: strict account limit (5 / 60s) + corporate NAT-friendly IP limit (120 / 60s)
    const rateCheck = await DistributedRateLimiter.consumeDualTier(normalizedEmail, clientIp, 5, 120, 60 * 1000);
    if (!rateCheck.allowed) {
      const target = rateCheck.tier === 'ACCOUNT' ? 'for this account' : 'from this network';
      throw new HttpException(
        `Too many login attempts ${target}. Please wait ${rateCheck.retryAfterSeconds} second(s) before retrying.`,
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }

    let user = await this.prisma.user.findUnique({
      where: { email: normalizedEmail },
      include: {
        organization: true,
        employee: true,
      },
    });

    if (!user && typeof this.prisma.user.findFirst === 'function') {
      user = await this.prisma.user.findFirst({
        where: { email: { equals: normalizedEmail, mode: 'insensitive' } },
        include: {
          organization: true,
          employee: true,
        },
      });
    }

    if (!user) {
      throw new UnauthorizedException('Invalid credentials.');
    }

    // Check account lockout
    if (user.lockedUntil && user.lockedUntil > new Date()) {
      const minutesRemaining = Math.ceil(
        (user.lockedUntil.getTime() - Date.now()) / (60 * 1000),
      );
      throw new UnauthorizedException(
        `Account is temporarily locked due to multiple failed login attempts. Try again in ${minutesRemaining} minute(s) or reset your password.`,
      );
    }

    const isPasswordValid = await bcrypt.compare(loginDto.password, user.passwordHash);
    if (!isPasswordValid) {
      const newAttempts = user.failedLoginAttempts + 1;
      const isNowLocked = newAttempts >= MAX_FAILED_ATTEMPTS;

      await this.prisma.user.update({
        where: { id: user.id },
        data: {
          failedLoginAttempts: newAttempts,
          lockedUntil: isNowLocked ? new Date(Date.now() + LOCKOUT_DURATION_MS) : null,
        },
      });

      if (isNowLocked) {
        throw new UnauthorizedException(
          'Account has been locked for 15 minutes due to 5 consecutive failed login attempts. Please reset your password or wait.',
        );
      }

      const attemptsRemaining = MAX_FAILED_ATTEMPTS - newAttempts;
      throw new UnauthorizedException(
        `Invalid credentials. ${attemptsRemaining} attempt(s) remaining before account lockout.`,
      );
    }

    if (!user.isActive) {
      throw new UnauthorizedException('Account is inactive. Please contact support.');
    }

    // Reset failed attempts and rate limit on successful authentication
    await DistributedRateLimiter.reset(`login:${loginDto.email.toLowerCase()}:${clientIp}`);
    await DistributedRateLimiter.reset(`rl:account:${loginDto.email.toLowerCase()}`);
    await this.prisma.user.update({
      where: { id: user.id },
      data: {
        failedLoginAttempts: 0,
        lockedUntil: null,
        lastLoginAt: new Date(),
      },
    });

    const token = this.generateToken(user);

    return {
      accessToken: token,
      user: {
        id: user.id,
        email: user.email,
        fullName: user.fullName,
        role: user.role,
        organizationId: user.organizationId,
        organizationName: user.organization?.name,
        employeeId: user.employeeId,
        employeeCode: user.employee?.employeeCode,
      },
    };
  }

  async forgotPassword(dto: ForgotPasswordDto, clientIp = '127.0.0.1') {
    // Rate Limiting: max 3 forgot-password requests per 15 minutes
    const rateLimitKey = `forgot:${dto.email.toLowerCase()}:${clientIp}`;
    const rateCheck = await DistributedRateLimiter.consume(rateLimitKey, 3, 15 * 60 * 1000);
    if (!rateCheck.allowed) {
      throw new HttpException(
        `Too many password reset requests. Please wait ${rateCheck.retryAfterSeconds} second(s).`,
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }

    const user = await this.prisma.user.findUnique({
      where: { email: dto.email },
    });

    // To prevent user enumeration, always return standard message
    if (!user) {
      return {
        message: 'If an account exists with this email, password reset instructions have been generated.',
      };
    }

    // Generate secure 32-byte cryptographic token
    const rawResetToken = crypto.randomBytes(32).toString('hex');
    // Store only the SHA-256 hash in the database
    const hashedResetToken = crypto.createHash('sha256').update(rawResetToken).digest('hex');
    const resetExpires = new Date(Date.now() + 60 * 60 * 1000); // 1 hour expiry

    await this.prisma.user.update({
      where: { id: user.id },
      data: {
        passwordResetToken: hashedResetToken,
        passwordResetExpires: resetExpires,
      },
    });

    const isProductionOrStaging =
      process.env.NODE_ENV === 'production' || process.env.NODE_ENV === 'staging';

    return {
      message: 'If an account exists with this email, password reset instructions have been generated.',
      // In staging/production, never expose token in API responses
      ...(!isProductionOrStaging ? { resetToken: rawResetToken } : {}),
    };
  }

  async resetPassword(dto: ResetPasswordDto, clientIp = '127.0.0.1') {
    // Rate Limiting: max 5 reset attempts per 15 minutes per IP
    const rateLimitKey = `reset:${clientIp}`;
    const rateCheck = await DistributedRateLimiter.consume(rateLimitKey, 5, 15 * 60 * 1000);
    if (!rateCheck.allowed) {
      throw new HttpException(
        `Too many password reset attempts. Please wait ${rateCheck.retryAfterSeconds} second(s).`,
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }

    // Hash the presented raw token to match against database hash
    const hashedToken = crypto.createHash('sha256').update(dto.token).digest('hex');

    const user = await this.prisma.user.findFirst({
      where: {
        passwordResetToken: hashedToken,
        passwordResetExpires: {
          gt: new Date(),
        },
      },
    });

    if (!user) {
      throw new BadRequestException('Password reset token is invalid or has expired.');
    }

    if (!dto.newPassword || dto.newPassword.length < 6) {
      throw new BadRequestException('New password must be at least 6 characters long.');
    }

    const newPasswordHash = await bcrypt.hash(dto.newPassword, 10);

    // Invalidate token (single-use) and unlock account
    await this.prisma.user.update({
      where: { id: user.id },
      data: {
        passwordHash: newPasswordHash,
        passwordResetToken: null,
        passwordResetExpires: null,
        failedLoginAttempts: 0,
        lockedUntil: null,
      },
    });

    return {
      success: true,
      message: 'Password has been reset successfully. You may now log in with your new password.',
    };
  }

  async verifyOtp(dto: OtpVerifyDto, clientIp = '127.0.0.1') {
    // 1. Rate Limiting: max 5 OTP submissions per 60 seconds
    const rateLimitKey = `otp:${dto.email.toLowerCase()}:${clientIp}`;
    const rateCheck = await DistributedRateLimiter.consume(rateLimitKey, 5, 60 * 1000);
    if (!rateCheck.allowed) {
      throw new HttpException(
        `Too many OTP verification attempts. Please wait ${rateCheck.retryAfterSeconds} second(s).`,
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }

    const user = await this.prisma.user.findUnique({
      where: { email: dto.email },
      include: { organization: true, employee: true },
    });

    if (!user) {
      throw new UnauthorizedException('No account found with this email.');
    }

    // 2. OTP Lockout Check
    if (user.otpLockedUntil && user.otpLockedUntil > new Date()) {
      const minutesRemaining = Math.ceil(
        (user.otpLockedUntil.getTime() - Date.now()) / (60 * 1000),
      );
      throw new UnauthorizedException(
        `OTP verification is temporarily locked due to multiple invalid attempts. Try again in ${minutesRemaining} minute(s).`,
      );
    }

    const isProductionOrStaging =
      process.env.NODE_ENV === 'production' || process.env.NODE_ENV === 'staging';

    // Verify OTP (demo value: '123456')
    if (dto.otp !== '123456') {
      const newFailed = user.failedOtpAttempts + 1;
      const isLocked = newFailed >= MAX_FAILED_OTP_ATTEMPTS;

      await this.prisma.user.update({
        where: { id: user.id },
        data: {
          failedOtpAttempts: newFailed,
          otpLockedUntil: isLocked ? new Date(Date.now() + LOCKOUT_DURATION_MS) : null,
        },
      });

      if (isLocked) {
        throw new UnauthorizedException(
          'OTP verification has been locked for 15 minutes due to 3 consecutive failed attempts.',
        );
      }

      const remaining = MAX_FAILED_OTP_ATTEMPTS - newFailed;
      const errorMsg = isProductionOrStaging
        ? `Invalid OTP. ${remaining} attempt(s) remaining.`
        : `Invalid OTP. ${remaining} attempt(s) remaining. (Demo OTP: 123456)`;

      throw new BadRequestException(errorMsg);
    }

    // Reset OTP failed attempts on success
    await this.prisma.user.update({
      where: { id: user.id },
      data: {
        failedOtpAttempts: 0,
        otpLockedUntil: null,
      },
    });
    await DistributedRateLimiter.reset(rateLimitKey);

    const token = this.generateToken(user);
    return {
      accessToken: token,
      user: {
        id: user.id,
        email: user.email,
        fullName: user.fullName,
        role: user.role,
        organizationId: user.organizationId,
        organizationName: user.organization?.name,
        employeeId: user.employeeId,
        employeeCode: user.employee?.employeeCode,
      },
    };
  }

  private static pendingRegistrationOtps = new Map<string, PendingRegistrationOtp>();

  private isStrictHrmsPhoneMatchEnabled(): boolean {
    return (process.env.REGISTRATION_REQUIRE_HRMS_PHONE_MATCH ?? 'true').toLowerCase() !== 'false';
  }

  private isWhatsappLive(): boolean {
    return Boolean((this.notificationsService as any)?.isWhatsappLiveMode);
  }

  private async resolveHrmsProviderName(organizationId: string): Promise<string> {
    const finder = (this.prisma as any)?.hRMSIntegration?.findFirst;
    if (typeof finder === 'function') {
      const integration = await finder.call((this.prisma as any).hRMSIntegration, {
        where: { organizationId },
        select: { provider: true },
      });
      if (integration?.provider) return String(integration.provider);
    }
    return 'KNIT_UNIFIED';
  }

  private async persistVerifiedEmployeePhone(params: {
    employeeId: string;
    organizationId: string;
    verifiedE164: string;
    verifiedDigits10: string;
    verifiedMasked: string;
    hrmsComparison: HrmsPhoneComparisonResult;
    clientIp: string;
    hrmsProviderName: string;
  }) {
    const {
      employeeId,
      organizationId,
      verifiedE164,
      verifiedDigits10,
      verifiedMasked,
      hrmsComparison,
      clientIp,
      hrmsProviderName,
    } = params;

    const now = new Date();
    const nowIso = now.toISOString();
    const payloadJson = JSON.stringify({
      verified: true,
      provider: 'GUPSHUP_WHATSAPP',
      channel: 'WHATSAPP',
      phoneE164: verifiedE164,
      digits10: verifiedDigits10,
      verifiedAt: nowIso,
      hrmsPhoneMatch: hrmsComparison.matched,
      hrmsMatchStatus: hrmsComparison.status,
      hrmsPhoneMasked: hrmsComparison.hrmsMasked,
      hrmsSource: hrmsProviderName,
    });

    const kycDelegate = (this.prisma as any)?.kYCRecord;
    if (
      typeof kycDelegate?.findFirst === 'function' &&
      typeof kycDelegate?.create === 'function' &&
      typeof kycDelegate?.update === 'function'
    ) {
      const existing = await kycDelegate.findFirst({
        where: { employeeId, documentType: MOBILE_WHATSAPP_OTP_KYC_TYPE },
        orderBy: { createdAt: 'desc' },
      });

      if (existing) {
        await kycDelegate.update({
          where: { id: existing.id },
          data: {
            status: 'VERIFIED',
            verificationRef: `GUPSHUP_WA_OTP_${Date.now()}`,
            verifiedAt: now,
            documentNumber: verifiedMasked,
            rawResponse: payloadJson,
          },
        });
      } else {
        await kycDelegate.create({
          data: {
            employeeId,
            documentType: MOBILE_WHATSAPP_OTP_KYC_TYPE,
            status: 'VERIFIED',
            verificationRef: `GUPSHUP_WA_OTP_${Date.now()}`,
            verifiedAt: now,
            documentNumber: verifiedMasked,
            rawResponse: payloadJson,
          },
        });
      }
    }

    const auditCreator = (this.prisma as any)?.auditEvent?.create;
    if (typeof auditCreator === 'function') {
      await auditCreator.call((this.prisma as any).auditEvent, {
        data: {
          organizationId,
          action:
            hrmsComparison.status === 'MISMATCH'
              ? 'REGISTRATION_PHONE_VERIFIED_HRMS_MISMATCH'
              : 'REGISTRATION_PHONE_VERIFIED',
          resourceType: 'EMPLOYEE_PHONE',
          resourceId: employeeId,
          ipAddress: clientIp,
          metadataJson: JSON.stringify({
            provider: 'GUPSHUP_WHATSAPP',
            verifiedPhoneMasked: verifiedMasked,
            hrmsPhoneMatch: hrmsComparison.matched,
            hrmsMatchStatus: hrmsComparison.status,
            hrmsPhoneMasked: hrmsComparison.hrmsMasked,
            hrmsSource: hrmsProviderName,
          }),
        },
      });
    }

    return nowIso;
  }

  private hasFullIdempotencyDelegate(): boolean {
    const idemp = (this.prisma as any)?.idempotencyRecord;
    return (
      typeof idemp?.findUnique === 'function' &&
      typeof idemp?.upsert === 'function' &&
      typeof idemp?.deleteMany === 'function'
    );
  }

  private async getPendingOtp(otpKey: string): Promise<PendingRegistrationOtp | undefined> {
    if (this.hasFullIdempotencyDelegate()) {
      const record = await this.prisma.idempotencyRecord.findUnique({
        where: { key: `reg-otp:${otpKey}` },
      });
      if (!record?.responseJson) return undefined;
      try {
        return JSON.parse(record.responseJson) as PendingRegistrationOtp;
      } catch {
        return undefined;
      }
    }
    return AuthService.pendingRegistrationOtps.get(otpKey);
  }

  private async savePendingOtp(otpKey: string, value: PendingRegistrationOtp) {
    if (this.hasFullIdempotencyDelegate()) {
      await this.prisma.idempotencyRecord.upsert({
        where: { key: `reg-otp:${otpKey}` },
        create: {
          key: `reg-otp:${otpKey}`,
          operationName: 'REG_OTP',
          responseJson: JSON.stringify(value),
        },
        update: {
          responseJson: JSON.stringify(value),
        },
      });
      return;
    }
    AuthService.pendingRegistrationOtps.set(otpKey, value);
  }

  private async deletePendingOtp(otpKey: string) {
    if (this.hasFullIdempotencyDelegate()) {
      await this.prisma.idempotencyRecord
        .deleteMany({ where: { key: `reg-otp:${otpKey}` } })
        .catch(() => {});
      return;
    }
    AuthService.pendingRegistrationOtps.delete(otpKey);
  }

  private maskEmail(email: string): string {
    const [user, domain] = email.split('@');
    if (!user || !domain) return email;
    if (user.length <= 2) return `${user[0]}*@${domain}`;
    const start = user[0];
    const end = user[user.length - 1];
    return `${start}***${end}@${domain}`;
  }

  private maskPhone(phone?: string | null): string | undefined {
    if (!phone) return undefined;
    const normalized = normalizeIndianMobile(phone);
    if (normalized) return normalized.masked;
    const clean = phone.replace(/[^0-9+]/g, '');
    if (clean.length < 8) return clean;
    const visibleStart = clean.startsWith('+') ? clean.slice(0, 5) : clean.slice(0, 4);
    const visibleEnd = clean.slice(-2);
    return `${visibleStart}****${visibleEnd}`;
  }

  async initiateEmployeeRegistration(
    dto: InitiateEmployeeRegistrationDto,
    clientIp = '127.0.0.1',
  ) {
    const isProductionOrStaging =
      process.env.NODE_ENV === 'production' || process.env.NODE_ENV === 'staging';
    const showDemoHint = !this.isWhatsappLive() && !isProductionOrStaging;

    const explicitMobile = dto.mobileNumber?.trim()
      ? normalizeIndianMobile(dto.mobileNumber)
      : null;
    if (dto.mobileNumber?.trim() && !explicitMobile?.valid) {
      throw new BadRequestException(
        'Please enter a valid 10-digit Indian WhatsApp mobile number.',
      );
    }

    const rateLimitKey = `reg-otp-init:${dto.officialEmail.toLowerCase()}:${clientIp}`;
    const rateCheck = await DistributedRateLimiter.consume(rateLimitKey, 10, 15 * 60 * 1000);
    if (!rateCheck.allowed) {
      throw new HttpException(
        `Too many registration OTP requests. Please wait ${rateCheck.retryAfterSeconds} second(s).`,
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }

    const genericSuccessResponse: {
      success: boolean;
      message: string;
      maskedEmail?: string;
      maskedPhone?: string;
      channel?: string;
      whatsappSimulated?: boolean;
      whatsappDelivered?: boolean;
      whatsappError?: string;
      demoOtpHint?: string;
    } = {
      success: true,
      message:
        'If your corporate employee details match our records, a one-time verification code has been dispatched to your WhatsApp number and official corporate email address.',
      ...(showDemoHint ? { demoOtpHint: '123456' } : {}),
    };

    const org = await this.prisma.organization.findFirst({
      where: {
        code: {
          equals: dto.organizationCode.trim(),
          mode: 'insensitive',
        },
        isActive: true,
      },
    });

    if (!org) {
      // Return indistinguishable response to prevent corporate organization probing
      return genericSuccessResponse;
    }

    const employee = await this.prisma.employee.findFirst({
      where: {
        organizationId: org.id,
        employeeCode: {
          equals: dto.employeeCode.trim(),
          mode: 'insensitive',
        },
        officialEmail: {
          equals: dto.officialEmail.trim(),
          mode: 'insensitive',
        },
      },
    });

    if (!employee) {
      // Return indistinguishable response to prevent corporate roster enumeration
      return genericSuccessResponse;
    }

    // Check if user already exists
    const existingUser = await this.prisma.user.findFirst({
      where: {
        OR: [{ email: employee.officialEmail }, { employeeId: employee.id }],
      },
    });

    if (existingUser) {
      // Return indistinguishable response to prevent user existence probing
      return genericSuccessResponse;
    }

    const targetPhone = explicitMobile || normalizeIndianMobile(employee.mobileNumber);
    if (!targetPhone?.valid) {
      throw new BadRequestException(
        'A valid 10-digit WhatsApp mobile number is required to receive your verification OTP.',
      );
    }

    const otpKey = `${org.id}:${employee.id}`;
    const existingOtp = await this.getPendingOtp(otpKey);

    // Resend throttling: require at least 60 seconds between OTP dispatches
    if (existingOtp && Date.now() - existingOtp.lastSentAt < 60 * 1000) {
      const waitRemaining = Math.ceil((60 * 1000 - (Date.now() - existingOtp.lastSentAt)) / 1000);
      return {
        ...genericSuccessResponse,
        maskedEmail: this.maskEmail(employee.officialEmail),
        maskedPhone: targetPhone.masked,
        message: `OTP was recently sent. Please wait ${waitRemaining}s before requesting a new code.`,
      };
    }

    // Generate cryptographically secure 6-digit Registration OTP
    const registrationOtp = crypto.randomInt(100000, 1000000).toString();
    await this.savePendingOtp(otpKey, {
      otp: registrationOtp,
      mobileNumberE164: targetPhone.e164,
      mobileDigits10: targetPhone.digits10,
      expiresAt: Date.now() + 10 * 60 * 1000, // 10 minutes
      attempts: 0,
      lastSentAt: Date.now(),
      otpVerified: false,
      verifiedAt: null,
      hrmsMatchStatus: null,
      hrmsPhoneMasked: null,
    });

    // Dual-channel dispatch: WhatsApp (Gupshup) + Official Email (Resend)
    const delivery = await this.notificationsService.sendDualOtp({
      mobile: targetPhone.e164,
      email: employee.officialEmail,
      otp: registrationOtp,
      organizationName: org.name,
      recipientName: `${employee.firstName} ${employee.lastName}`,
      purpose: 'Corporate Portal Registration',
    });

    const whatsappResult = (delivery as any)?.whatsappResult;
    const maskedEmail = this.maskEmail(employee.officialEmail);
    const maskedPhone = targetPhone.masked;

    return {
      success: true,
      message: `A 6-digit verification code has been dispatched via WhatsApp to ${maskedPhone} and email to ${maskedEmail}.`,
      maskedEmail,
      maskedPhone,
      channel: whatsappResult?.channel || 'WHATSAPP_SIMULATED',
      whatsappSimulated: Boolean(whatsappResult?.simulated ?? true),
      whatsappDelivered: whatsappResult ? Boolean(whatsappResult.success) : true,
      whatsappError: whatsappResult?.success === false ? whatsappResult.error : undefined,
      ...(showDemoHint ? { demoOtpHint: '123456' } : {}),
    };
  }

  async verifyRegistrationOtp(dto: VerifyRegistrationOtpDto, clientIp = '127.0.0.1') {
    const rateLimitKey = `reg-otp-verify:${dto.officialEmail.toLowerCase()}:${clientIp}`;
    const rateCheck = await DistributedRateLimiter.consume(rateLimitKey, 10, 60 * 1000);
    if (!rateCheck.allowed) {
      throw new HttpException(
        `Too many OTP verification attempts. Please wait ${rateCheck.retryAfterSeconds} second(s).`,
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }

    const org = await this.prisma.organization.findFirst({
      where: {
        code: {
          equals: dto.organizationCode.trim(),
          mode: 'insensitive',
        },
        isActive: true,
      },
    });

    if (!org) {
      throw new BadRequestException('Organization not found with code: ' + dto.organizationCode);
    }

    const employee = await this.prisma.employee.findFirst({
      where: {
        organizationId: org.id,
        employeeCode: {
          equals: dto.employeeCode.trim(),
          mode: 'insensitive',
        },
        officialEmail: {
          equals: dto.officialEmail.trim(),
          mode: 'insensitive',
        },
      },
    });

    if (!employee) {
      throw new BadRequestException(
        'Employee record not found for the provided code and official email.',
      );
    }

    const existingUser = await this.prisma.user.findFirst({
      where: {
        OR: [{ email: employee.officialEmail }, { employeeId: employee.id }],
      },
    });

    if (existingUser) {
      throw new BadRequestException(
        'An account has already been registered for this employee. Please sign in or use Forgot Password.',
      );
    }

    const otpKey = `${org.id}:${employee.id}`;
    const pending = await this.getPendingOtp(otpKey);

    if (!pending || pending.expiresAt < Date.now()) {
      throw new BadRequestException(
        'Registration OTP has expired or was not initiated. Please request a new OTP first.',
      );
    }

    if (pending.attempts >= 3) {
      await this.deletePendingOtp(otpKey);
      throw new BadRequestException(
        'Too many invalid OTP attempts. For security, please initiate registration again.',
      );
    }

    if (dto.mobileNumber?.trim() && pending.mobileDigits10) {
      const provided = normalizeIndianMobile(dto.mobileNumber);
      if (!provided?.valid || provided.digits10 !== pending.mobileDigits10) {
        throw new BadRequestException(
          'Mobile number does not match the number to which the OTP was sent.',
        );
      }
    }

    const presentedOtp = dto.otp.trim();
    const allowDemoOtp = !this.isWhatsappLive() && process.env.NODE_ENV !== 'production';
    const otpMatches = presentedOtp === pending.otp || (allowDemoOtp && presentedOtp === '123456');

    if (!otpMatches) {
      pending.attempts += 1;
      await this.savePendingOtp(otpKey, pending);
      const remaining = 3 - pending.attempts;
      throw new BadRequestException(
        `Invalid registration OTP. ${remaining} attempt(s) remaining before invalidation.`,
      );
    }

    const verifiedPhoneRaw = pending.mobileNumberE164 || dto.mobileNumber || employee.mobileNumber;
    const hrmsComparison = compareWithHrmsMobile(verifiedPhoneRaw, employee.mobileNumber);
    const hrmsProviderName = await this.resolveHrmsProviderName(org.id);

    const verifiedAt = await this.persistVerifiedEmployeePhone({
      employeeId: employee.id,
      organizationId: org.id,
      verifiedE164: hrmsComparison.verifiedE164,
      verifiedDigits10: hrmsComparison.verifiedDigits10,
      verifiedMasked: hrmsComparison.verifiedMasked,
      hrmsComparison,
      clientIp,
      hrmsProviderName,
    });

    await this.savePendingOtp(otpKey, {
      ...pending,
      mobileNumberE164: hrmsComparison.verifiedE164,
      mobileDigits10: hrmsComparison.verifiedDigits10,
      otpVerified: true,
      verifiedAt,
      hrmsMatchStatus: hrmsComparison.status,
      hrmsPhoneMasked: hrmsComparison.hrmsMasked,
    });

    const strictHrmsMatchRequired = this.isStrictHrmsPhoneMatchEnabled();
    const canCompleteRegistration =
      hrmsComparison.status !== 'MISMATCH' || !strictHrmsMatchRequired;

    let message: string;
    if (hrmsComparison.status === 'MATCHED') {
      message = `WhatsApp number ${hrmsComparison.verifiedMasked} verified and matched with your Knit HRMS record.`;
    } else if (hrmsComparison.status === 'HRMS_MISSING') {
      message = `WhatsApp number ${hrmsComparison.verifiedMasked} verified and stored. No valid Knit HRMS mobile number is synced yet — it will be matched automatically on the next HRMS sync.`;
    } else {
      message = strictHrmsMatchRequired
        ? `WhatsApp number ${hrmsComparison.verifiedMasked} is verified and stored, but it does not match your Knit HRMS record (${hrmsComparison.hrmsMasked}). Please verify with the number registered in your HR portal or contact HR.`
        : `WhatsApp number ${hrmsComparison.verifiedMasked} is verified and stored, but differs from your Knit HRMS record (${hrmsComparison.hrmsMasked}).`;
    }

    return {
      success: true,
      otpVerified: true,
      phoneVerified: true,
      verifiedPhone: hrmsComparison.verifiedE164,
      verifiedPhoneMasked: hrmsComparison.verifiedMasked,
      verifiedAt,
      hrmsPhoneMatch: hrmsComparison.matched,
      hrmsMatchStatus: hrmsComparison.status,
      hrmsPhoneMasked: hrmsComparison.hrmsMasked,
      strictHrmsMatchRequired,
      canCompleteRegistration,
      message,
    };
  }

  async registerEmployee(dto: RegisterEmployeeDto, clientIp = '127.0.0.1') {
    if (!dto.password || !STRONG_PASSWORD_REGEX.test(dto.password)) {
      throw new BadRequestException(STRONG_PASSWORD_MESSAGE);
    }

    if (dto.password !== dto.confirmPassword) {
      throw new BadRequestException(
        'Passwords do not match. Please confirm your password and try again.',
      );
    }

    if (
      dto.consentTermsAccepted === false ||
      dto.consentDataSharingAccepted === false ||
      dto.consentCommunicationAccepted === false
    ) {
      throw new BadRequestException(
        'All three registration consents must be accepted to activate your account.',
      );
    }

    const org = await this.prisma.organization.findFirst({
      where: {
        code: {
          equals: dto.organizationCode.trim(),
          mode: 'insensitive',
        },
        isActive: true,
      },
    });

    if (!org) {
      throw new BadRequestException('Organization not found with code: ' + dto.organizationCode);
    }

    const employee = await this.prisma.employee.findFirst({
      where: {
        organizationId: org.id,
        employeeCode: {
          equals: dto.employeeCode.trim(),
          mode: 'insensitive',
        },
        officialEmail: {
          equals: dto.officialEmail.trim(),
          mode: 'insensitive',
        },
      },
    });

    if (!employee) {
      throw new BadRequestException(
        'Employee record not found for code ' +
          dto.employeeCode +
          ' and email ' +
          dto.officialEmail +
          ' under ' +
          org.name +
          '. Please verify with your corporate HR team.',
      );
    }

    // Check if user already exists
    const existingUser = await this.prisma.user.findFirst({
      where: {
        OR: [{ email: employee.officialEmail }, { employeeId: employee.id }],
      },
    });

    if (existingUser) {
      throw new BadRequestException(
        'An account has already been registered for this employee. Please sign in or use Forgot Password.',
      );
    }

    // Verify Registration OTP: Protects against unauthorized registration
    const otpKey = `${org.id}:${employee.id}`;
    const pending = await this.getPendingOtp(otpKey);

    if (!pending || pending.expiresAt < Date.now()) {
      throw new BadRequestException(
        'Registration OTP has expired or was not initiated. Please request a new OTP first.',
      );
    }

    if (dto.mobileNumber?.trim() && pending.mobileDigits10) {
      const provided = normalizeIndianMobile(dto.mobileNumber);
      if (!provided?.valid || provided.digits10 !== pending.mobileDigits10) {
        throw new BadRequestException(
          'Mobile number does not match the number to which the OTP was sent.',
        );
      }
    }

    if (pending.attempts >= 3) {
      await this.deletePendingOtp(otpKey);
      throw new BadRequestException(
        'Too many invalid OTP attempts. For security, please initiate registration again.',
      );
    }

    const presentedOtp = dto.otp.trim();
    const allowDemoOtp = !this.isWhatsappLive() && process.env.NODE_ENV !== 'production';
    const otpMatches =
      presentedOtp === pending.otp || (allowDemoOtp && presentedOtp === '123456');

    if (!otpMatches) {
      pending.attempts += 1;
      await this.savePendingOtp(otpKey, pending);
      const remaining = 3 - pending.attempts;
      throw new BadRequestException(
        `Invalid registration OTP. ${remaining} attempt(s) remaining before invalidation.`,
      );
    }

    const verifiedPhoneRaw = pending.mobileNumberE164 || employee.mobileNumber;
    const hrmsComparison = compareWithHrmsMobile(verifiedPhoneRaw, employee.mobileNumber);

    if (!pending.otpVerified) {
      const hrmsProviderName = await this.resolveHrmsProviderName(org.id);
      await this.persistVerifiedEmployeePhone({
        employeeId: employee.id,
        organizationId: org.id,
        verifiedE164: hrmsComparison.verifiedE164,
        verifiedDigits10: hrmsComparison.verifiedDigits10,
        verifiedMasked: hrmsComparison.verifiedMasked,
        hrmsComparison,
        clientIp,
        hrmsProviderName,
      });
    }

    if (hrmsComparison.status === 'MISMATCH' && this.isStrictHrmsPhoneMatchEnabled()) {
      throw new BadRequestException(
        `Your WhatsApp number (${hrmsComparison.verifiedMasked}) was verified via OTP and stored, but it does not match the mobile number in your Knit HRMS record (${hrmsComparison.hrmsMasked}). Please register using your HR-registered mobile number or ask HR to update Knit HRMS.`,
      );
    }

    // Successful OTP verification & HRMS match: clear pending OTP and activate account
    await this.deletePendingOtp(otpKey);

    const passwordHash = await bcrypt.hash(dto.password, 10);
    const user = await this.prisma.user.create({
      data: {
        email: employee.officialEmail,
        fullName: `${employee.firstName} ${employee.lastName}`,
        phoneNumber: hrmsComparison.verifiedE164,
        passwordHash,
        role: 'EMPLOYEE',
        organizationId: org.id,
        employeeId: employee.id,
        isActive: true,
      },
    });

    const consentCreator = (this.prisma as any)?.consentRecord?.create;
    if (typeof consentCreator === 'function') {
      const acceptedPurposes = [
        'REGISTRATION_TERMS_PRIVACY',
        'REGISTRATION_DATA_SHARING',
        'REGISTRATION_COMMUNICATIONS',
      ];
      for (const purpose of acceptedPurposes) {
        await (this.prisma as any).consentRecord.create({
          data: {
            userId: user.id,
            purpose,
            consentVersion: 'v1.0-draft',
            ipAddress: clientIp,
            userAgent: 'DADA_PORTAL_WEB',
          },
        });
      }
    }

    const token = this.generateToken(user);

    return {
      message: 'Registration verified and account activated successfully. Welcome to the employee portal.',
      accessToken: token,
      user: {
        id: user.id,
        email: user.email,
        fullName: user.fullName,
        phoneNumber: user.phoneNumber,
        phoneVerified: true,
        hrmsPhoneMatch: hrmsComparison.matched,
        hrmsMatchStatus: hrmsComparison.status,
        role: user.role,
        organizationId: user.organizationId,
        organizationName: org.name,
        employeeId: user.employeeId,
        employeeCode: employee.employeeCode,
      },
    };
  }

  async getProfile(userId: string) {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      include: {
        organization: {
          include: { policies: true },
        },
        employee: {
          include: {
            bankAccounts: true,
            kycRecords: true,
            salaryRecords: {
              orderBy: [{ year: 'desc' }, { month: 'desc' }],
              take: 3,
            },
            attendanceRecords: {
              orderBy: [{ year: 'desc' }, { month: 'desc' }],
              take: 1,
            },
            loans: {
              include: {
                repaymentSchedules: { orderBy: { installmentNumber: 'asc' } },
                nbfcPartner: true,
              },
            },
          },
        },
      },
    });

    if (!user) {
      throw new UnauthorizedException('User not found.');
    }

    let undertakingRecord: any = null;
    const consentFinder = (this.prisma as any)?.consentRecord?.findFirst;
    if (typeof consentFinder === 'function') {
      undertakingRecord = await (this.prisma as any).consentRecord.findFirst({
        where: {
          userId,
          purpose: HR_SALARY_DEDUCTION_UNDERTAKING_PURPOSE,
          isRevoked: false,
        },
        orderBy: { timestamp: 'desc' },
      });
    }

    const kycRecords: any[] = Array.isArray(user.employee?.kycRecords)
      ? user.employee.kycRecords
      : [];
    const phoneKyc = kycRecords.find(
      (rec) => rec.documentType === MOBILE_WHATSAPP_OTP_KYC_TYPE && rec.status === 'VERIFIED',
    );
    let phoneMeta: any = null;
    if (phoneKyc?.rawResponse) {
      try {
        phoneMeta = JSON.parse(phoneKyc.rawResponse);
      } catch {
        phoneMeta = null;
      }
    }

    const { passwordHash, ...safeUser } = user;
    return {
      ...safeUser,
      phoneVerified: Boolean(phoneKyc),
      phoneVerification: phoneKyc
        ? {
            id: phoneKyc.id,
            provider: phoneMeta?.provider || 'GUPSHUP_WHATSAPP',
            channel: phoneMeta?.channel || 'WHATSAPP',
            verifiedPhoneMasked: phoneKyc.documentNumber,
            verifiedAt: phoneKyc.verifiedAt || phoneMeta?.verifiedAt || null,
            hrmsPhoneMatch: Boolean(phoneMeta?.hrmsPhoneMatch),
            hrmsMatchStatus: phoneMeta?.hrmsMatchStatus || null,
            hrmsPhoneMasked: phoneMeta?.hrmsPhoneMasked || null,
          }
        : null,
      salaryDeductionUndertakingAccepted: Boolean(undertakingRecord),
      salaryDeductionUndertaking: undertakingRecord
        ? {
            id: undertakingRecord.id,
            consentVersion: undertakingRecord.consentVersion,
            timestamp: undertakingRecord.timestamp,
            ipAddress: undertakingRecord.ipAddress,
          }
        : null,
    };
  }

  async acceptSalaryDeductionUndertaking(
    userId: string,
    dto: AcceptSalaryDeductionUndertakingDto,
    ipAddress = '127.0.0.1',
    userAgent = 'DADA_PORTAL_WEB',
  ) {
    if (!dto?.accepted) {
      throw new BadRequestException('You must accept the HR Salary Deduction Undertaking to proceed.');
    }

    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      include: { organization: true, employee: true },
    });

    if (!user) {
      throw new UnauthorizedException('User not found.');
    }

    const consentFinder = (this.prisma as any)?.consentRecord?.findFirst;
    if (typeof consentFinder === 'function') {
      const existing = await (this.prisma as any).consentRecord.findFirst({
        where: {
          userId,
          purpose: HR_SALARY_DEDUCTION_UNDERTAKING_PURPOSE,
          isRevoked: false,
        },
        orderBy: { timestamp: 'desc' },
      });

      if (existing) {
        return {
          success: true,
          alreadyAccepted: true,
          undertaking: existing,
          message: 'HR Salary Deduction Undertaking is already accepted and recorded.',
        };
      }
    }

    const record = await this.prisma.consentRecord.create({
      data: {
        userId,
        purpose: HR_SALARY_DEDUCTION_UNDERTAKING_PURPOSE,
        consentVersion: dto.consentVersion || HR_SALARY_DEDUCTION_UNDERTAKING_VERSION,
        ipAddress,
        userAgent,
      },
    });

    const auditCreator = (this.prisma as any)?.auditEvent?.create;
    if (typeof auditCreator === 'function') {
      await (this.prisma as any).auditEvent.create({
        data: {
          organizationId: user.organizationId,
          userId,
          action: 'SALARY_DEDUCTION_UNDERTAKING_ACCEPTED',
          resourceType: 'CONSENT_RECORD',
          resourceId: record.id,
          ipAddress,
          metadataJson: JSON.stringify({
            purpose: HR_SALARY_DEDUCTION_UNDERTAKING_PURPOSE,
            consentVersion: record.consentVersion,
            signedName: dto.signedName?.trim() || user.fullName,
            employeeCode: user.employee?.employeeCode || null,
          }),
        },
      });
    }

    return {
      success: true,
      alreadyAccepted: false,
      undertaking: record,
      message: 'HR Salary Deduction Undertaking accepted and recorded successfully.',
    };
  }

  private generateToken(user: any) {
    return this.jwtService.sign({
      sub: user.id,
      email: user.email,
      role: user.role,
      organizationId: user.organizationId,
      employeeId: user.employeeId,
    });
  }
}
