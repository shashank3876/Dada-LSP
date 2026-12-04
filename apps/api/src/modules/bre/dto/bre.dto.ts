import { IsEnum, IsInt, IsOptional, IsString, Max, Min } from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { BreDecisionOutcome, BreRiskTier, ProductType } from '@dada/contracts';

export class EvaluateBreRequestDto {
  @ApiProperty({ enum: ProductType, example: ProductType.PAYROLL_LOAN })
  @IsEnum(ProductType)
  productType!: ProductType;

  @ApiPropertyOptional({
    example: 12000000,
    description: 'Optional requested loan/withdrawal amount in paise',
  })
  @IsOptional()
  @IsInt()
  @Min(1)
  requestedAmountPaise?: number;

  @ApiPropertyOptional({
    example: 775,
    minimum: 300,
    maximum: 900,
    description: 'Optional Credit Bureau score from NBFC soft pull (300-900)',
  })
  @IsOptional()
  @IsInt()
  @Min(300)
  @Max(900)
  creditBureauScore?: number;

  @ApiPropertyOptional({ example: 'emp-uuid-101' })
  @IsOptional()
  @IsString()
  employeeId?: string;
}

export class BreRuleTraceItemDto {
  @ApiProperty({ example: 'KNOCKOUT', enum: ['KNOCKOUT', 'IDENTITY_FRAUD', 'AFFORDABILITY', 'PRICING_ROUTING'] })
  stage!: string;

  @ApiProperty({ example: 'EMP_STATUS_ELIGIBLE' })
  ruleCode!: string;

  @ApiProperty({ example: 'Employee must not be in NOTICE_PERIOD, SUSPENDED, or TERMINATED status' })
  description!: string;

  @ApiProperty({ example: 'PASS', enum: ['PASS', 'REVIEW', 'FAIL'] })
  outcome!: string;

  @ApiProperty({ example: 'CONFIRMED' })
  actualValue!: string | number | boolean;

  @ApiProperty({ example: 'CONFIRMED | PROBATION' })
  thresholdValue!: string | number | boolean;

  @ApiPropertyOptional({ example: undefined })
  remarks?: string;
}

export class BreEvaluationResponseDto {
  @ApiProperty({ example: 'bre-log-uuid-001' })
  decisionLogId!: string;

  @ApiProperty({ enum: BreDecisionOutcome, example: BreDecisionOutcome.APPROVED })
  outcome!: string;

  @ApiProperty({ enum: BreRiskTier, example: BreRiskTier.PRIME })
  riskTier!: string;

  @ApiProperty({ example: 18000000, description: 'Maximum sanctioned amount in paise' })
  maxEligibleAmountPaise!: number;

  @ApiProperty({ example: 2500000 })
  minEligibleAmountPaise!: number;

  @ApiProperty({ example: 14.5 })
  assignedInterestRatePercent!: number;

  @ApiProperty({ example: 1.5 })
  assignedProcessingFeePercent!: number;

  @ApiProperty({ example: 0 })
  flatFeePaise!: number;

  @ApiPropertyOptional({ example: 'APEX_CAPITAL', nullable: true })
  recommendedNbfcCode!: string | null;

  @ApiProperty({ type: [String], example: [] })
  rejectionReasons!: string[];

  @ApiProperty({ type: [String], example: [] })
  manualReviewReasons!: string[];

  @ApiProperty({ type: () => [BreRuleTraceItemDto] })
  rulesTrace!: BreRuleTraceItemDto[];
}
