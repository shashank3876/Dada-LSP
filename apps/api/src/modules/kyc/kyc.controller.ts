import { Controller, ForbiddenException, Get, Post, Body, Query, Req, UseGuards } from '@nestjs/common';
import {
  ApiTags,
  ApiOperation,
  ApiBearerAuth,
  ApiOkResponse,
  ApiCreatedResponse,
  ApiQuery,
  ApiBadRequestResponse,
  ApiConflictResponse,
  ApiUnauthorizedResponse,
} from '@nestjs/swagger';
import { Request } from 'express';
import { BankVerificationMode } from '@dada/contracts';
import { KycService } from './kyc.service';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import {
  CaptureKycConsentDto,
  ExchangeDigiLockerCallbackDto,
  ExchangeDigiLockerResponseDto,
  InitDigiLockerDto,
  InitDigiLockerResponseDto,
  OnboardingSessionResponseDto,
  SendAadhaarOtpDto,
  SendAadhaarOtpResponseDto,
  VerifyAadhaarOtpDto,
  VerifyAadhaarOtpResponseDto,
  VerifyBankAccountDto,
  VerifyBankAccountResponseDto,
  VerifyPanDto,
  VerifyPanResponseDto,
  VerifySelfieLivenessDto,
  VerifySelfieLivenessResponseDto,
} from './dto/kyc.dto';
import { ErrorResponseDto } from '../../common/dto/swagger-responses.dto';

@ApiTags('KYC & Verification')
@Controller('kyc')
@UseGuards(JwtAuthGuard)
@ApiBearerAuth()
@ApiUnauthorizedResponse({ description: 'Missing or invalid JWT Bearer token', type: ErrorResponseDto })
export class KycController {
  constructor(private readonly service: KycService) {}

  private resolveEmployeeId(user: any, requestedEmployeeId?: string): string {
    if (user?.role === 'EMPLOYEE' && requestedEmployeeId && requestedEmployeeId !== user.employeeId) {
      throw new ForbiddenException('Access denied: You can only perform KYC actions for your own profile.');
    }
    return requestedEmployeeId || user.employeeId;
  }

  @Get('session')
  @ApiOperation({
    summary: 'Get resumable KYC onboarding session state and match scores',
    description:
      'Returns the borrower `OnboardingSession` state (`CONSENT_PENDING` -> `KYC_VERIFIED`), PAN/Aadhaar/Face/Bank match scores, verified records, and encrypted vault artifact count.',
  })
  @ApiQuery({ name: 'employeeId', required: false, description: 'Optional employee UUID' })
  @ApiOkResponse({ description: 'Current KYC onboarding session', type: OnboardingSessionResponseDto })
  getSession(@CurrentUser() user: any, @Query('employeeId') employeeId?: string) {
    return this.service.getOnboardingSession(this.resolveEmployeeId(user, employeeId));
  }

  @Post('consent')
  @ApiOperation({
    summary: 'Step 0: Record explicit DPDP & RBI Digital Lending KYC consent',
    description:
      'Captures purpose-bound borrower consent with IP address, User-Agent, and policy version before invoking NSDL, DigiLocker, or Penny Drop TSPs.',
  })
  @ApiCreatedResponse({ description: 'Consent recorded and session moved to PAN_PENDING' })
  @ApiBadRequestResponse({ description: 'Consent not accepted', type: ErrorResponseDto })
  captureConsent(
    @CurrentUser() user: any,
    @Body() body: CaptureKycConsentDto,
    @Req() req: Request,
  ) {
    return this.service.captureConsent({
      userId: user.id,
      employeeId: this.resolveEmployeeId(user, body.employeeId),
      accepted: body.accepted,
      consentVersion: body.consentVersion,
      ipAddress: req.ip,
      userAgent: req.headers['user-agent'],
    });
  }

  @Post('pan/verify')
  @ApiOperation({
    summary: 'Step 1: Verify PAN via direct NSDL/Protean TSP + Aadhaar seeding + HRMS fuzzy match',
    description:
      'Validates PAN format, checks `HMAC-SHA256` blind index uniqueness, verifies active status & Aadhaar linkage via primary/failover TSP (Setu/Karza), fuzzy-matches PAN name against HRMS roster, and seals PAN token in the AES-256-GCM KYC vault.',
  })
  @ApiCreatedResponse({ description: 'PAN verified and sealed in vault', type: VerifyPanResponseDto })
  @ApiBadRequestResponse({ description: 'Invalid/unlinked PAN or HRMS name mismatch', type: ErrorResponseDto })
  @ApiConflictResponse({ description: 'Duplicate PAN registered to another borrower', type: ErrorResponseDto })
  verifyPanV2(@CurrentUser() user: any, @Body() body: VerifyPanDto) {
    return this.service.verifyPan(this.resolveEmployeeId(user, body.employeeId), body.panNumber);
  }

  @Post('aadhaar/digilocker/init')
  @ApiOperation({
    summary: 'Step 2A: Initiate MeitY DigiLocker OAuth 2.0 PKCE flow (Zero raw Aadhaar input)',
    description:
      'Generates an OAuth 2.0 PKCE authorization URL for `digilocker.gov.in` so the borrower enters Aadhaar + UIDAI OTP directly on Govt DigiLocker rather than Dada servers.',
  })
  @ApiCreatedResponse({
    description: 'DigiLocker OAuth 2.0 authorization URL and PKCE state',
    type: InitDigiLockerResponseDto,
  })
  initDigiLocker(@CurrentUser() user: any, @Body() body: InitDigiLockerDto) {
    return this.service.initDigiLockerAadhaar(
      this.resolveEmployeeId(user, body.employeeId),
      body.redirectUri,
    );
  }

  @Post('aadhaar/digilocker/callback')
  @ApiOperation({
    summary: 'Step 2B: Exchange DigiLocker OAuth code, verify UIDAI XML signature, and vault e-Aadhaar',
    description:
      'Exchanges the DigiLocker OAuth `code` & PKCE `state`, validates the UIDAI digital XML signature, seals the signed XML + resident photo in the AES-256-GCM KYC vault, and persists only `XXXX-XXXX-9012`.',
  })
  @ApiCreatedResponse({
    description: 'DigiLocker e-Aadhaar verified and vaulted',
    type: ExchangeDigiLockerResponseDto,
  })
  @ApiBadRequestResponse({ description: 'Invalid PKCE state, invalid signature, or name mismatch', type: ErrorResponseDto })
  exchangeDigiLocker(@CurrentUser() user: any, @Body() body: ExchangeDigiLockerCallbackDto) {
    return this.service.exchangeDigiLockerCallback({
      employeeId: this.resolveEmployeeId(user, body.employeeId),
      code: body.code,
      state: body.state,
      redirectUri: body.redirectUri,
    });
  }

  @Post('selfie/verify')
  @ApiOperation({
    summary: 'Step 3: Live WebRTC selfie passive liveness & face match vs DigiLocker Aadhaar photo',
    description:
      'Unseals the borrower DigiLocker Aadhaar reference photo internally, runs passive anti-spoof liveness (`>= 90%`) + biometric face similarity (`>= 80%`), and seals the selfie frame in the KYC vault.',
  })
  @ApiCreatedResponse({
    description: 'Selfie liveness and biometric face-match verified',
    type: VerifySelfieLivenessResponseDto,
  })
  @ApiBadRequestResponse({ description: 'Liveness spoof detected or face similarity below threshold', type: ErrorResponseDto })
  verifySelfie(@CurrentUser() user: any, @Body() body: VerifySelfieLivenessDto) {
    return this.service.verifySelfieLiveness(
      this.resolveEmployeeId(user, body.employeeId),
      body.selfieBase64,
    );
  }

  @Post('bank/verify')
  @ApiOperation({
    summary: 'Step 4: Verify corporate salary bank account (IMPS Penny Drop or UPI ₹1 Reverse Penny Drop)',
    description:
      'Verifies active salary bank account via `IMPS_PENNY_DROP` or `UPI_REVERSE_PENNY_DROP`, enforces beneficiary name match (`>= 85%`) against HRMS/PAN to prevent third-party disbursement, and transitions session to `KYC_VERIFIED`.',
  })
  @ApiCreatedResponse({
    description: 'Salary bank account verified and locked',
    type: VerifyBankAccountResponseDto,
  })
  @ApiBadRequestResponse({ description: 'Invalid IFSC/account or third-party name mismatch', type: ErrorResponseDto })
  verifyBankV2(@CurrentUser() user: any, @Body() body: VerifyBankAccountDto) {
    return this.service.verifyBankAccount(
      this.resolveEmployeeId(user, body.employeeId),
      body.accountNumber,
      body.ifscCode,
      body.mode || BankVerificationMode.IMPS_PENNY_DROP,
      body.upiVpa,
    );
  }

  // ===========================================================================
  // Backwards-Compatible Legacy Routes
  // ===========================================================================
  @Post('verify-pan')
  @ApiOperation({
    summary: 'Verify PAN (Alias for POST /kyc/pan/verify)',
  })
  @ApiCreatedResponse({ type: VerifyPanResponseDto })
  verifyPanLegacy(@CurrentUser() user: any, @Body() body: VerifyPanDto) {
    return this.service.verifyPan(this.resolveEmployeeId(user, body.employeeId), body.panNumber);
  }

  @Post('verify-bank-account')
  @ApiOperation({
    summary: 'Verify bank account via Penny Drop (Alias for POST /kyc/bank/verify)',
  })
  @ApiCreatedResponse({ type: VerifyBankAccountResponseDto })
  verifyBankAccountLegacy(@CurrentUser() user: any, @Body() body: VerifyBankAccountDto) {
    return this.service.verifyBankAccount(
      this.resolveEmployeeId(user, body.employeeId),
      body.accountNumber,
      body.ifscCode,
      body.mode || BankVerificationMode.IMPS_PENNY_DROP,
      body.upiVpa,
    );
  }

  @Post('send-aadhaar-otp')
  @ApiOperation({
    deprecated: true,
    summary: '[Deprecated — Use DigiLocker OAuth] Request simulated Aadhaar OTP',
  })
  @ApiCreatedResponse({ type: SendAadhaarOtpResponseDto })
  sendAadhaarOtp(@CurrentUser() user: any, @Body() body: SendAadhaarOtpDto) {
    return this.service.sendAadhaarOtp(this.resolveEmployeeId(user, body.employeeId), body.aadhaarNumber);
  }

  @Post('verify-aadhaar-otp')
  @ApiOperation({
    deprecated: true,
    summary: '[Deprecated — Use DigiLocker OAuth] Verify simulated Aadhaar OTP',
  })
  @ApiCreatedResponse({ type: VerifyAadhaarOtpResponseDto })
  verifyAadhaarOtp(@CurrentUser() user: any, @Body() body: VerifyAadhaarOtpDto) {
    return this.service.verifyAadhaarOtp(
      this.resolveEmployeeId(user, body.employeeId),
      body.aadhaarNumber,
      body.otp,
    );
  }
}
