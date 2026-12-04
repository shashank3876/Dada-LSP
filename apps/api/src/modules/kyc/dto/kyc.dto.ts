import { IsBoolean, IsEnum, IsNotEmpty, IsOptional, IsString } from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { BankVerificationMode, OnboardingStepStatus } from '@dada/contracts';
import {
  BankAccountDto,
  KycRecordDto,
} from '../../../common/dto/swagger-responses.dto';

export class CaptureKycConsentDto {
  @ApiProperty({
    example: true,
    description: 'Explicit borrower consent for PAN, MeitY DigiLocker e-KYC, Liveness, Penny Drop, and NBFC sharing',
  })
  @IsBoolean()
  accepted!: boolean;

  @ApiPropertyOptional({ example: 'v2.0-rbi-dlg-dpdp', default: 'v2.0-rbi-dlg-dpdp' })
  @IsOptional()
  @IsString()
  consentVersion?: string;

  @ApiPropertyOptional({ example: 'emp-uuid-101' })
  @IsOptional()
  @IsString()
  employeeId?: string;
}

export class OnboardingSessionResponseDto {
  @ApiProperty({ example: 'sess-uuid-001' })
  id!: string;

  @ApiProperty({ example: 'emp-uuid-101' })
  employeeId!: string;

  @ApiProperty({ enum: OnboardingStepStatus, example: OnboardingStepStatus.KYC_VERIFIED })
  status!: string;

  @ApiProperty({ example: true })
  aadhaarPanLinked!: boolean;

  @ApiProperty({ example: 100 })
  panNameMatchScore!: number;

  @ApiProperty({ example: 96 })
  aadhaarNameMatchScore!: number;

  @ApiProperty({ example: 97 })
  livenessScore!: number;

  @ApiProperty({ example: 93 })
  faceMatchScore!: number;

  @ApiProperty({ example: 98 })
  bankNameMatchScore!: number;

  @ApiPropertyOptional({ example: '40089123456789', nullable: true })
  ckycKin?: string | null;

  @ApiPropertyOptional({ type: () => [KycRecordDto] })
  kycRecords?: KycRecordDto[];

  @ApiPropertyOptional({ type: () => [BankAccountDto] })
  bankAccounts?: BankAccountDto[];

  @ApiPropertyOptional({ example: 4, description: 'Count of KMS/AES-256-GCM encrypted vault artifacts' })
  vaultArtifactCount?: number;
}

export class VerifyPanDto {
  @ApiProperty({
    example: 'ABCDE1234F',
    minLength: 10,
    maxLength: 10,
    description: '10-character Indian Permanent Account Number (PAN)',
  })
  @IsString()
  @IsNotEmpty()
  panNumber!: string;

  @ApiPropertyOptional({
    example: 'emp-uuid-101',
    description: 'Optional employee ID (defaults to authenticated employee)',
  })
  @IsOptional()
  @IsString()
  employeeId?: string;
}

export class VerifyPanResponseDto {
  @ApiProperty({ example: true })
  success!: boolean;

  @ApiProperty({ example: 'VERIFIED' })
  status!: string;

  @ApiProperty({ example: 'ABXXXXX4F', description: 'Masked PAN stored in ledger' })
  maskedPan!: string;

  @ApiProperty({ example: true, description: 'Whether PAN is operatively linked with Aadhaar' })
  aadhaarLinked!: boolean;

  @ApiProperty({ example: 100, description: 'Fuzzy name match score vs corporate HRMS roster (0-100)' })
  nameMatchScore!: number;

  @ApiProperty({ enum: OnboardingStepStatus, example: OnboardingStepStatus.PAN_VERIFIED })
  onboardingStatus!: string;

  @ApiProperty({ example: 'kyc-uuid-001' })
  kycRecordId!: string;

  @ApiProperty({ example: 'PAN verified via direct NSDL TSP and sealed in encrypted KYC vault.' })
  message!: string;
}

export class InitDigiLockerDto {
  @ApiPropertyOptional({
    example: 'http://localhost:3000/employee/kyc',
    description: 'Frontend callback URL after user completes MeitY DigiLocker OAuth consent',
  })
  @IsOptional()
  @IsString()
  redirectUri?: string;

  @ApiPropertyOptional({ example: 'emp-uuid-101' })
  @IsOptional()
  @IsString()
  employeeId?: string;
}

export class InitDigiLockerResponseDto {
  @ApiProperty({
    example: 'https://digilocker.meripehchaan.gov.in/public/oauth2/1/authorize?...',
    description: 'Redirect user here to complete Aadhaar + OTP directly on Govt DigiLocker',
  })
  authorizationUrl!: string;

  @ApiProperty({ example: 'dl_state_9f82a1c4', description: 'CSRF / PKCE state token' })
  state!: string;

  @ApiProperty({ example: 'SANDBOX_DIRECT_TSP' })
  provider!: string;

  @ApiProperty({ example: true })
  isSandboxSimulated!: boolean;

  @ApiPropertyOptional({
    example: 'DL_AUTH_a1b2c3d4e5f6',
    description: 'Populated only when KYC_PROVIDER_MODE=sandbox for 1-click local testing',
  })
  sandboxSimulatedCode?: string;
}

export class ExchangeDigiLockerCallbackDto {
  @ApiProperty({
    example: 'DL_AUTH_a1b2c3d4e5f6',
    description: 'Authorization code returned by MeitY DigiLocker callback',
  })
  @IsString()
  @IsNotEmpty()
  code!: string;

  @ApiProperty({
    example: 'dl_state_9f82a1c4',
    description: 'OAuth PKCE state parameter issued during /kyc/aadhaar/digilocker/init',
  })
  @IsString()
  @IsNotEmpty()
  state!: string;

  @ApiPropertyOptional({ example: 'http://localhost:3000/employee/kyc' })
  @IsOptional()
  @IsString()
  redirectUri?: string;

  @ApiPropertyOptional({ example: 'emp-uuid-101' })
  @IsOptional()
  @IsString()
  employeeId?: string;
}

export class ExchangeDigiLockerResponseDto {
  @ApiProperty({ example: true })
  success!: boolean;

  @ApiProperty({ example: 'XXXX-XXXX-9012', description: 'Masked Aadhaar extracted from signed XML' })
  maskedAadhaar!: string;

  @ApiProperty({ example: 96, description: 'Fuzzy name match score vs PAN & HRMS (0-100)' })
  aadhaarNameMatchScore!: number;

  @ApiProperty({ example: true, description: 'UIDAI digital XML signature verified' })
  xmlSignatureValid!: boolean;

  @ApiPropertyOptional({ example: '40089123456789' })
  ckycKin?: string;

  @ApiProperty({ enum: OnboardingStepStatus, example: OnboardingStepStatus.AADHAAR_VERIFIED })
  onboardingStatus!: string;

  @ApiProperty({
    example:
      'MeitY DigiLocker e-Aadhaar XML verified and encrypted in KYC vault with zero raw Aadhaar storage.',
  })
  message!: string;
}

export class VerifySelfieLivenessDto {
  @ApiProperty({
    example: 'data:image/jpeg;base64,/9j/4AAQSkZJRgABAQAAAQABAAD...',
    description: 'Base64-encoded live WebRTC camera frame captured from borrower device',
  })
  @IsString()
  @IsNotEmpty()
  selfieBase64!: string;

  @ApiPropertyOptional({ example: 'emp-uuid-101' })
  @IsOptional()
  @IsString()
  employeeId?: string;
}

export class VerifySelfieLivenessResponseDto {
  @ApiProperty({ example: true })
  success!: boolean;

  @ApiProperty({ example: true })
  isLive!: boolean;

  @ApiProperty({ example: 97, description: 'Anti-spoof passive liveness score (0-100)' })
  livenessScore!: number;

  @ApiProperty({ example: 93, description: 'Biometric similarity vs DigiLocker Aadhaar photo (0-100)' })
  faceMatchScore!: number;

  @ApiProperty({ enum: OnboardingStepStatus, example: OnboardingStepStatus.LIVENESS_VERIFIED })
  onboardingStatus!: string;

  @ApiProperty({ example: 'Live selfie liveness and Aadhaar biometric face-match verified.' })
  message!: string;
}

export class VerifyBankAccountDto {
  @ApiPropertyOptional({
    enum: BankVerificationMode,
    default: BankVerificationMode.IMPS_PENNY_DROP,
    example: BankVerificationMode.IMPS_PENNY_DROP,
    description: 'Verification rail: IMPS_PENNY_DROP (account + IFSC) or UPI_REVERSE_PENNY_DROP (₹1 UPI intent)',
  })
  @IsOptional()
  @IsEnum(BankVerificationMode)
  mode?: BankVerificationMode;

  @ApiPropertyOptional({
    example: '50100234984589',
    description: 'Employee salary bank account number (required for IMPS_PENNY_DROP)',
  })
  @IsOptional()
  @IsString()
  accountNumber?: string;

  @ApiPropertyOptional({
    example: 'HDFC0000123',
    description: '11-character bank branch IFSC code (required for IMPS_PENNY_DROP)',
  })
  @IsOptional()
  @IsString()
  ifscCode?: string;

  @ApiPropertyOptional({
    example: 'rajesh.k@okhdfcbank',
    description: 'Optional UPI VPA for UPI_REVERSE_PENNY_DROP',
  })
  @IsOptional()
  @IsString()
  upiVpa?: string;

  @ApiPropertyOptional({
    example: 'emp-uuid-101',
    description: 'Optional employee ID (defaults to authenticated employee)',
  })
  @IsOptional()
  @IsString()
  employeeId?: string;
}

export class VerifyBankAccountResponseDto {
  @ApiProperty({ example: true })
  success!: boolean;

  @ApiProperty({ enum: BankVerificationMode, example: BankVerificationMode.IMPS_PENNY_DROP })
  mode!: string;

  @ApiPropertyOptional({ type: () => BankAccountDto })
  verifiedAccount?: BankAccountDto;

  @ApiPropertyOptional({ example: 98 })
  bankNameMatchScore?: number;

  @ApiPropertyOptional({
    example: 'upi://pay?pa=verify.dada@icici&am=1.00',
    description: 'Populated when initiating live UPI Reverse Penny Drop intent',
  })
  upiIntentUrl?: string;

  @ApiProperty({ enum: OnboardingStepStatus, example: OnboardingStepStatus.KYC_VERIFIED })
  onboardingStatus!: string;

  @ApiProperty({
    example:
      'Salary bank account verified and locked for direct NBFC disbursement. Full KYC complete.',
  })
  message!: string;
}

// Legacy DTOs preserved for backwards compatibility
export class SendAadhaarOtpDto {
  @ApiProperty({ example: '234567899012', description: 'Deprecated: Use /kyc/aadhaar/digilocker/init instead' })
  @IsString()
  @IsNotEmpty()
  aadhaarNumber!: string;

  @ApiPropertyOptional({ example: 'emp-uuid-101' })
  @IsOptional()
  @IsString()
  employeeId?: string;
}

export class SendAadhaarOtpResponseDto {
  @ApiProperty({ example: true })
  success!: boolean;

  @ApiProperty({ example: 'XXXX-XXXX-9012' })
  maskedAadhaar!: string;

  @ApiProperty({ example: 'Simulated OTP sent. Prefer DigiLocker OAuth 2.0 flow in production.' })
  message!: string;
}

export class VerifyAadhaarOtpDto {
  @ApiProperty({ example: '234567899012' })
  @IsString()
  @IsNotEmpty()
  aadhaarNumber!: string;

  @ApiProperty({ example: '123456' })
  @IsString()
  @IsNotEmpty()
  otp!: string;

  @ApiPropertyOptional({ example: 'emp-uuid-101' })
  @IsOptional()
  @IsString()
  employeeId?: string;
}

export class VerifyAadhaarOtpResponseDto {
  @ApiProperty({ example: true })
  success!: boolean;

  @ApiProperty({ example: 'VERIFIED' })
  status!: string;

  @ApiProperty({ example: 'XXXX-XXXX-9012' })
  maskedAadhaar!: string;

  @ApiProperty({ example: 'kyc-uuid-002' })
  kycRecordId!: string;

  @ApiProperty({ example: 'Aadhaar e-KYC verified.' })
  message!: string;
}
