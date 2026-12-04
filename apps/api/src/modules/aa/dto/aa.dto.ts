import { IsInt, IsOptional, IsString, Min } from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { AccountAggregatorStatus } from '@dada/contracts';

export class InitAaSessionDto {
  @ApiPropertyOptional({
    example: '9876543210@onemoney',
    description: 'Optional borrower AA VUA handle (defaults to employee mobile @finvu/@setu)',
  })
  @IsOptional()
  @IsString()
  vuaHandle?: string;

  @ApiPropertyOptional({ example: 'http://localhost:3000/employee/kyc' })
  @IsOptional()
  @IsString()
  redirectUrl?: string;

  @ApiPropertyOptional({ example: 'emp-uuid-101' })
  @IsOptional()
  @IsString()
  employeeId?: string;
}

export class SimulateAaAnalysisDto {
  @ApiPropertyOptional({
    example: 6000000,
    description: 'Simulated average monthly salary credit in paise (defaults to employee HRMS net salary)',
  })
  @IsOptional()
  @IsInt()
  @Min(0)
  avgMonthlySalaryPaise?: number;

  @ApiPropertyOptional({
    example: 500000,
    description: 'Simulated detected external NACH/EMI debits in paise (e.g. ₹5,000)',
  })
  @IsOptional()
  @IsInt()
  @Min(0)
  detectedExternalEmisPaise?: number;

  @ApiPropertyOptional({
    example: 0,
    description: 'Simulated inward cheque/NACH bounce count in trailing 6 months',
  })
  @IsOptional()
  @IsInt()
  @Min(0)
  chequeBounceCount6m?: number;
}

export class AaWebhookPayloadDto {
  @ApiProperty({ example: 'AA_HANDLE_998877' })
  @IsString()
  consentHandle!: string;

  @ApiProperty({
    enum: AccountAggregatorStatus,
    example: AccountAggregatorStatus.FI_READY,
  })
  @IsString()
  status!: string;

  @ApiPropertyOptional({ example: 'CONSENT_ID_12345' })
  @IsOptional()
  @IsString()
  consentId?: string;
}

export class AccountAggregatorSessionResponseDto {
  @ApiProperty({ example: 'aa-uuid-001' })
  id!: string;

  @ApiProperty({ example: 'emp-uuid-101' })
  employeeId!: string;

  @ApiProperty({ example: 'SETU_AA' })
  provider!: string;

  @ApiProperty({ example: 'AA_HANDLE_998877' })
  consentHandle!: string;

  @ApiPropertyOptional({ example: 'https://anumati.setu.co/consents/webview/...' })
  webviewUrl?: string | null;

  @ApiProperty({ enum: AccountAggregatorStatus, example: AccountAggregatorStatus.ANALYZED })
  status!: string;

  @ApiPropertyOptional({ example: 6000000, description: 'Analyzed 6m avg monthly salary credit in paise' })
  avgMonthlySalaryPaise?: number | null;

  @ApiPropertyOptional({ example: 500000, description: 'Detected external NACH/EMI obligations in paise' })
  detectedExternalEmisPaise?: number | null;

  @ApiPropertyOptional({ example: 0 })
  chequeBounceCount6m?: number | null;

  @ApiPropertyOptional({ example: 1450000 })
  minEndOfMonthBalancePaise?: number | null;
}
