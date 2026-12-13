import { Type } from 'class-transformer';
import {
  Allow,
  IsArray,
  IsBoolean,
  IsEnum,
  IsIn,
  IsInt,
  IsNotEmpty,
  IsNumber,
  IsOptional,
  IsString,
  Max,
  Min,
  ValidateNested,
} from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { ApplicationStatus } from '@dada/contracts';

export class CreateOrganizationDto {
  @ApiProperty({ example: 'TECHCORP', description: 'Unique uppercase corporate code' })
  @IsString()
  @IsNotEmpty()
  code!: string;

  @ApiProperty({ example: 'TechCorp Solutions Pvt Ltd' })
  @IsString()
  @IsNotEmpty()
  name!: string;

  @ApiProperty({ example: 'U72200MH2018PTC312456' })
  @IsString()
  @IsNotEmpty()
  cinNumber!: string;

  @ApiProperty({ example: 'BKC, Mumbai, Maharashtra 400051' })
  @IsString()
  @IsNotEmpty()
  registeredAddress!: string;

  @ApiPropertyOptional({ example: 'techcorp.in' })
  @IsOptional()
  @IsString()
  domain?: string;
}

export class EmployeeImportRowSchemaDto {
  @ApiProperty({ example: 'TC-1099' })
  employeeCode!: string;

  @ApiProperty({ example: 'Ananya' })
  firstName!: string;

  @ApiProperty({ example: 'Iyer' })
  lastName!: string;

  @ApiProperty({ example: 'ananya.i@techcorp.in' })
  officialEmail!: string;

  @ApiProperty({ example: '9876543210' })
  mobileNumber!: string;

  @ApiPropertyOptional({ example: 'Engineering' })
  department?: string;

  @ApiPropertyOptional({ example: 'Software Engineer' })
  designation?: string;

  @ApiPropertyOptional({ example: 6500000, description: 'Monthly net salary in paise' })
  monthlyNetPaise?: number;
}

export class BatchImportEmployeesDto {
  @ApiProperty({
    type: () => [EmployeeImportRowSchemaDto],
    description: 'Array of employee rows for validated batch import with per-row error reporting',
  })
  @IsArray()
  employees!: Record<string, any>[];
}

export class CorrectAttendanceDto {
  @ApiProperty({ example: 11, minimum: 1, maximum: 12 })
  @IsInt()
  @Min(1)
  @Max(12)
  month!: number;

  @ApiProperty({ example: 2026 })
  @IsInt()
  @Min(2020)
  year!: number;

  @ApiProperty({ example: 18, minimum: 0, maximum: 31 })
  @IsInt()
  @Min(0)
  @Max(31)
  newDaysPresent!: number;

  @ApiProperty({ example: 2, minimum: 0, maximum: 31 })
  @IsInt()
  @Min(0)
  @Max(31)
  newPaidLeaveDays!: number;

  @ApiProperty({ example: 'LOP adjustment after biometric audit' })
  @IsString()
  notes!: string;
}

export class UpdateCorporatePolicyDto {
  @ApiPropertyOptional({ example: 50 })
  @IsOptional()
  @IsNumber()
  maxEwaPercentage?: number;

  @ApiPropertyOptional({ example: 100000 })
  @IsOptional()
  @IsNumber()
  minEwaWithdrawalPaise?: number;

  @ApiPropertyOptional({ example: 5000000 })
  @IsOptional()
  @IsNumber()
  maxEwaWithdrawalPaise?: number;

  @ApiPropertyOptional({ example: 2 })
  @IsOptional()
  @IsNumber()
  maxEwaWithdrawalsPerCycle?: number;

  @ApiPropertyOptional({ example: 25 })
  @IsOptional()
  @IsNumber()
  payrollCutoffDay?: number;

  @ApiPropertyOptional({ example: 3 })
  @IsOptional()
  @IsNumber()
  payrollFreezeDaysBeforeCutoff?: number;

  @ApiPropertyOptional({ example: 9900 })
  @IsOptional()
  @IsNumber()
  ewaFeePaise?: number;

  @ApiPropertyOptional({ example: true })
  @IsOptional()
  @IsBoolean()
  allowPayrollLoans?: boolean;

  @ApiPropertyOptional({ example: 3 })
  @IsOptional()
  @IsNumber()
  salaryMultiplier?: number;

  @ApiPropertyOptional({ example: 6 })
  @IsOptional()
  @IsNumber()
  minTenureMonths?: number;

  @ApiPropertyOptional({ example: 36 })
  @IsOptional()
  @IsNumber()
  maxTenureMonths?: number;

  @ApiPropertyOptional({ example: '[6, 12, 18, 24, 36]' })
  @IsOptional()
  @IsString()
  provisionalTenuresJson?: string;

  @ApiPropertyOptional({ example: 14.5 })
  @IsOptional()
  @IsNumber()
  annualInterestRatePercent?: number;

  @ApiPropertyOptional({ example: 1.5 })
  @IsOptional()
  @IsNumber()
  processingFeePercent?: number;

  @ApiPropertyOptional({ example: 50 })
  @IsOptional()
  @IsNumber()
  maxFoirPercent?: number;

  @ApiPropertyOptional({ example: true })
  @IsOptional()
  @IsBoolean()
  considerEwaInFoir?: boolean;

  @ApiPropertyOptional({ example: 20000000 })
  @IsOptional()
  @IsNumber()
  maxCombinedDebtPaise?: number;

  @ApiPropertyOptional({ example: true })
  @IsOptional()
  @IsBoolean()
  isActive?: boolean;
}

export class ApplyEwaDto {
  @ApiProperty({ example: 1000000, description: 'Requested EWA withdrawal in paise (₹10,000)' })
  @IsNumber()
  @Min(1)
  requestedAmountPaise!: number;

  @ApiPropertyOptional({ example: 'emp-uuid-101' })
  @IsOptional()
  @IsString()
  employeeId?: string;
}

export class CalculateEmiDto {
  @ApiProperty({ example: 15000000, description: 'Principal in paise (₹1,50,000)' })
  @IsNumber()
  @Min(1)
  principalPaise!: number;

  @ApiProperty({ example: 14.5 })
  @IsNumber()
  @Min(0)
  annualInterestRatePercent!: number;

  @ApiProperty({ example: 12 })
  @IsInt()
  @Min(1)
  tenureMonths!: number;
}

export class ApplyPayrollLoanDto {
  @ApiProperty({ example: 15000000, description: 'Requested loan principal in paise' })
  @IsNumber()
  @Min(1)
  requestedAmountPaise!: number;

  @ApiProperty({ example: 12 })
  @IsInt()
  @Min(1)
  tenureMonths!: number;

  @ApiProperty({ example: 'Medical Emergency' })
  @IsString()
  @IsNotEmpty()
  purpose!: string;

  @ApiPropertyOptional({ example: 'emp-uuid-101' })
  @IsOptional()
  @IsString()
  employeeId?: string;
}

export class TransitionApplicationStatusDto {
  @ApiProperty({ enum: ApplicationStatus, example: ApplicationStatus.OFFER_ACCEPTED })
  @IsEnum(ApplicationStatus)
  toStatus!: ApplicationStatus;

  @ApiPropertyOptional({ example: 'KFS accepted by borrower' })
  @IsOptional()
  @IsString()
  remarks?: string;
}

export class NbfcWebhookDataDto {
  @ApiPropertyOptional({ example: 1000000 })
  @IsOptional()
  @Allow()
  approvedAmountPaise?: number;

  @ApiPropertyOptional({ example: 'FOIR exceeded' })
  @IsOptional()
  @Allow()
  rejectionReason?: string;

  @ApiPropertyOptional({ example: 'CMS9988776655' })
  @IsOptional()
  @Allow()
  utrNumber?: string;
}

export class NbfcWebhookPayloadDto {
  @ApiPropertyOptional({ example: 'EVT_1731667200' })
  @IsOptional()
  @IsString()
  eventId?: string;

  @ApiPropertyOptional({ example: 'INCRED_FINANCE' })
  @IsOptional()
  @IsString()
  source?: string;

  @ApiProperty({
    enum: ['APPLICATION_APPROVED', 'APPLICATION_REJECTED', 'DISBURSEMENT_CONFIRMED'],
    example: 'DISBURSEMENT_CONFIRMED',
  })
  @IsString()
  @IsNotEmpty()
  eventType!: string;

  @ApiProperty({ example: 'app-uuid-001' })
  @IsString()
  @IsNotEmpty()
  applicationId!: string;

  @ApiPropertyOptional({ example: '2026-11-15T10:35:00.000Z' })
  @IsOptional()
  @Allow()
  timestamp?: string;

  @ApiPropertyOptional({ example: false })
  @IsOptional()
  @Allow()
  isSimulated?: boolean;

  @ApiPropertyOptional({ type: () => NbfcWebhookDataDto })
  @IsOptional()
  @ValidateNested()
  @Type(() => NbfcWebhookDataDto)
  data?: NbfcWebhookDataDto;
}

export class SimulateNbfcActionDto {
  @ApiProperty({ example: 'app-uuid-001' })
  @IsString()
  @IsNotEmpty()
  applicationId!: string;

  @ApiProperty({ enum: ['APPROVE', 'REJECT', 'DISBURSE'], example: 'DISBURSE' })
  @IsIn(['APPROVE', 'REJECT', 'DISBURSE'])
  action!: 'APPROVE' | 'REJECT' | 'DISBURSE';

  @ApiPropertyOptional({ example: 'Simulated underwriting action' })
  @IsOptional()
  @IsString()
  remarks?: string;
}

export class GeneratePayrollBatchDto {
  @ApiPropertyOptional({ example: 11 })
  @IsOptional()
  @IsNumber()
  month?: number;

  @ApiPropertyOptional({ example: 2026 })
  @IsOptional()
  @IsNumber()
  year?: number;

  @ApiPropertyOptional({ example: 'org-uuid-001' })
  @IsOptional()
  @IsString()
  organizationId?: string;
}

export class UploadRemittanceDto {
  @ApiProperty({ example: 'batch-uuid-001' })
  @IsString()
  @IsNotEmpty()
  payrollBatchId!: string;

  @ApiProperty({ example: 'UTR20261130HDFC009821' })
  @IsString()
  @IsNotEmpty()
  utrNumber!: string;

  @ApiProperty({ example: 5450000 })
  @IsNumber()
  @Min(0)
  remittedAmountPaise!: number;

  @ApiPropertyOptional({ example: 'Remitted directly to Partner NBFC Escrow' })
  @IsOptional()
  @IsString()
  notes?: string;
}

export class ResolveExceptionDto {
  @ApiProperty({ example: 'Variance collected and settled off-cycle' })
  @IsString()
  @IsNotEmpty()
  notes!: string;
}

export class IncredSubmitDto {
  @ApiProperty({ example: 'ABCDE1234F' })
  @IsString()
  @IsNotEmpty()
  unmaskedPan!: string;

  @ApiPropertyOptional({ example: '400079' })
  @IsOptional()
  @IsString()
  pincode?: string;

  @ApiPropertyOptional({ example: 'RENTED_SELF_ALONE' })
  @IsOptional()
  @IsString()
  residenceType?: string;

  @ApiProperty({ example: true })
  @IsBoolean()
  bureauConsentGranted!: boolean;

  @ApiPropertyOptional({ example: '2026-12-14T00:00:00.000Z' })
  @IsOptional()
  @IsString()
  bureauConsentAt?: string;

  @ApiPropertyOptional({ example: false })
  @IsOptional()
  @IsBoolean()
  skipDedupe?: boolean;
}

export class IncredWebhookPayloadDto {
  @ApiProperty({ example: '1998472996971072A' })
  @Allow()
  APPLICATION_ID!: string;

  @ApiProperty({ example: 'loanAgreementCompleted' })
  @Allow()
  EVENT!: string;

  @ApiPropertyOptional({ example: 'INPROGRESS' })
  @Allow()
  STATUS?: string;

  @ApiPropertyOptional({ example: 'DADA-PL-742316' })
  @Allow()
  PARTNER_REFERENCE?: string;

  @ApiPropertyOptional({ example: 1712315691598 })
  @Allow()
  TIMESTAMP?: number | string;
}

export class EmptyActionDto {
  @ApiPropertyOptional({ example: 'Triggered via portal or admin console' })
  @IsOptional()
  @Allow()
  reason?: string;
}
