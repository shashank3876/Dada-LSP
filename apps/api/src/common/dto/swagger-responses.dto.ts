import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  ApplicationStatus,
  EmploymentStatus,
  ProductType,
  ReconciliationExceptionType,
  UserRole,
} from '@dada/contracts';

export class ErrorDetailDto {
  @ApiProperty({
    example: 'Invalid credentials.',
    description: 'Human-readable error message or array of validation messages',
    oneOf: [{ type: 'string' }, { type: 'array', items: { type: 'string' } }],
  })
  message!: string | string[];

  @ApiPropertyOptional({ example: 'Bad Request' })
  error?: string;

  @ApiPropertyOptional({ example: 400 })
  statusCode?: number;
}

export class ErrorResponseDto {
  @ApiProperty({ example: 400, description: 'HTTP status code' })
  statusCode!: number;

  @ApiProperty({
    example: '2026-11-15T10:30:00.000Z',
    description: 'ISO-8601 timestamp when the error occurred',
  })
  timestamp!: string;

  @ApiProperty({ example: '/ewa/apply', description: 'Request URL path' })
  path!: string;

  @ApiProperty({ type: () => ErrorDetailDto, description: 'Error payload details' })
  error!: ErrorDetailDto;
}

export class OrganizationSummaryDto {
  @ApiProperty({ example: 'TechCorp Solutions Pvt Ltd' })
  name!: string;

  @ApiProperty({ example: 'TECHCORP' })
  code!: string;
}

export class CorporatePolicyDto {
  @ApiProperty({ example: '550e8400-e29b-41d4-a716-446655440000' })
  id!: string;

  @ApiProperty({ example: '550e8400-e29b-41d4-a716-446655440001' })
  organizationId!: string;

  @ApiProperty({ example: 50, description: 'Maximum % of earned net wage withdrawable via EWA' })
  maxEwaPercentage!: number;

  @ApiProperty({ example: 100000, description: 'Minimum EWA withdrawal in paise (₹1,000)' })
  minEwaWithdrawalPaise!: number;

  @ApiProperty({ example: 5000000, description: 'Maximum EWA withdrawal in paise (₹50,000)' })
  maxEwaWithdrawalPaise!: number;

  @ApiProperty({ example: 2, description: 'Maximum EWA withdrawals permitted per payroll cycle' })
  maxEwaWithdrawalsPerCycle!: number;

  @ApiProperty({ example: 25, description: 'Day of the month for payroll deduction cutoff' })
  payrollCutoffDay!: number;

  @ApiProperty({ example: 9900, description: 'Flat convenience fee per EWA withdrawal in paise (₹99)' })
  ewaFeePaise!: number;

  @ApiProperty({ example: true, description: 'Whether multi-month corporate payroll loans are enabled' })
  allowPayrollLoans!: boolean;

  @ApiProperty({ example: 3, description: 'Maximum loan principal multiplier against monthly net salary' })
  salaryMultiplier!: number;

  @ApiProperty({ example: 6, description: 'Minimum payroll loan tenure in months' })
  minTenureMonths!: number;

  @ApiProperty({ example: 24, description: 'Maximum payroll loan tenure in months' })
  maxTenureMonths!: number;

  @ApiProperty({ example: 14.5, description: 'Annual reducing-balance interest rate (%)' })
  annualInterestRatePercent!: number;

  @ApiProperty({ example: 1.5, description: 'One-time processing fee (%)' })
  processingFeePercent!: number;

  @ApiProperty({ example: 50, description: 'Maximum Fixed Obligation to Income Ratio (%)' })
  maxFoirPercent!: number;

  @ApiProperty({ example: true })
  isActive!: boolean;

  @ApiProperty({ example: '2026-11-01T00:00:00.000Z' })
  createdAt!: Date;

  @ApiProperty({ example: '2026-11-01T00:00:00.000Z' })
  updatedAt!: Date;
}

export class EmployeeSummaryDto {
  @ApiProperty({ example: 'emp-uuid-101' })
  id!: string;

  @ApiProperty({ example: 'TC-1001' })
  employeeCode!: string;

  @ApiProperty({ example: 'Rajesh' })
  firstName!: string;

  @ApiProperty({ example: 'Kumar' })
  lastName!: string;

  @ApiPropertyOptional({ example: 'Engineering' })
  department?: string | null;

  @ApiPropertyOptional({ enum: EmploymentStatus, example: EmploymentStatus.CONFIRMED })
  employmentStatus?: string;
}

export class BankAccountDto {
  @ApiProperty({ example: 'bank-uuid-001' })
  id!: string;

  @ApiProperty({ example: 'emp-uuid-101' })
  employeeId!: string;

  @ApiProperty({ example: 'XXXX-XXXX-4589', description: 'Masked salary bank account number' })
  accountNumber!: string;

  @ApiProperty({ example: 'HDFC0000123' })
  ifscCode!: string;

  @ApiProperty({ example: 'HDFC Bank Ltd' })
  bankName!: string;

  @ApiPropertyOptional({ example: 'Kanjurmarg Mumbai' })
  branchName?: string | null;

  @ApiProperty({ example: 'SALARY', enum: ['SAVINGS', 'SALARY'] })
  accountType!: string;

  @ApiProperty({ example: true })
  isSalaryAccount!: boolean;

  @ApiProperty({ example: true })
  isPennyDropVerified!: boolean;

  @ApiProperty({ example: 'Rajesh Kumar' })
  beneficiaryName!: string;
}

export class KycRecordDto {
  @ApiProperty({ example: 'kyc-uuid-001' })
  id!: string;

  @ApiProperty({ example: 'emp-uuid-101' })
  employeeId!: string;

  @ApiProperty({ example: 'PAN', enum: ['PAN', 'AADHAAR', 'BANK_PASSBOOK', 'SALARY_SLIP'] })
  documentType!: string;

  @ApiProperty({ example: 'VERIFIED', enum: ['PENDING', 'VERIFIED', 'REJECTED'] })
  status!: string;

  @ApiPropertyOptional({ example: 'PAN_NSDL_482910' })
  verificationRef?: string | null;

  @ApiPropertyOptional({ example: '2026-11-10T09:15:00.000Z' })
  verifiedAt?: Date | null;

  @ApiPropertyOptional({ example: 'ABXXXXX4F', description: 'Masked document identifier' })
  documentNumber?: string | null;
}

export class ApplicationStatusHistoryDto {
  @ApiProperty({ example: 'hist-uuid-001' })
  id!: string;

  @ApiProperty({ example: 'app-uuid-001' })
  applicationId!: string;

  @ApiPropertyOptional({ enum: ApplicationStatus, example: ApplicationStatus.SUBMITTED })
  fromStatus?: string | null;

  @ApiProperty({ enum: ApplicationStatus, example: ApplicationStatus.SENT_TO_NBFC })
  toStatus!: string;

  @ApiPropertyOptional({
    example: 'SYSTEM',
    description: 'Actor role (EMPLOYEE, HR_ADMIN, DADA_ADMIN, SYSTEM, NBFC_WEBHOOK)',
  })
  changedByRole?: string | null;

  @ApiPropertyOptional({ example: 'Eligibility verified, routed to NBFC partner' })
  remarks?: string | null;

  @ApiProperty({ example: '2026-11-15T10:00:00.000Z' })
  createdAt!: Date;
}

export class EwaApplicationDetailsDto {
  @ApiProperty({ example: 'ewa-uuid-001' })
  id!: string;

  @ApiProperty({ example: 'app-uuid-001' })
  applicationId!: string;

  @ApiProperty({ example: 11 })
  salaryCycleMonth!: number;

  @ApiProperty({ example: 2026 })
  salaryCycleYear!: number;

  @ApiProperty({ example: 18 })
  approvedDaysWorked!: number;

  @ApiProperty({ example: 3600000, description: 'Gross earned wages in paise' })
  grossEarnedPaise!: number;

  @ApiProperty({ example: 9900, description: 'Convenience fee in paise (₹99)' })
  convenienceFeePaise!: number;

  @ApiProperty({ example: 990100, description: 'Net disbursement credited to borrower in paise' })
  netDisbursementPaise!: number;

  @ApiProperty({ example: '2026-11-30T00:00:00.000Z' })
  repaymentDueDate!: Date;
}

export class PayrollLoanApplicationDetailsDto {
  @ApiProperty({ example: 'pl-uuid-001' })
  id!: string;

  @ApiProperty({ example: 'app-uuid-002' })
  applicationId!: string;

  @ApiPropertyOptional({ example: 'Medical Emergency' })
  purpose?: string | null;

  @ApiPropertyOptional({ example: 760 })
  creditBureauScore?: number | null;

  @ApiPropertyOptional({ example: 22.5 })
  foirPercentCalculated?: number | null;

  @ApiProperty({ example: 1185200, description: 'Total interest payable in paise' })
  totalInterestPaise!: number;

  @ApiProperty({ example: 16185200, description: 'Total principal + interest repayable in paise' })
  totalRepaymentPaise!: number;

  @ApiProperty({ example: '2026-12-31T00:00:00.000Z' })
  firstEmiDate!: Date;
}

export class RepaymentScheduleDto {
  @ApiProperty({ example: 'sched-uuid-001' })
  id!: string;

  @ApiProperty({ example: 1 })
  installmentNumber!: number;

  @ApiProperty({ example: '2026-12-30T00:00:00.000Z' })
  dueDate!: Date;

  @ApiProperty({ example: 1250000 })
  principalPaise!: number;

  @ApiProperty({ example: 98767 })
  interestPaise!: number;

  @ApiProperty({ example: 1348767 })
  totalDuePaise!: number;

  @ApiProperty({ example: 0 })
  paidPaise!: number;

  @ApiProperty({ example: 'PENDING', enum: ['PENDING', 'PARTIALLY_PAID', 'PAID', 'OVERDUE'] })
  status!: string;
}

export class LoanDto {
  @ApiProperty({ example: 'loan-uuid-001' })
  id!: string;

  @ApiProperty({ example: 'LN-EWA-492018' })
  loanAccountNumber!: string;

  @ApiProperty({ example: 'app-uuid-001' })
  applicationId!: string;

  @ApiProperty({ enum: ProductType, example: ProductType.EWA })
  productType!: string;

  @ApiProperty({ example: 1000000, description: 'Sanctioned principal in paise' })
  principalPaise!: number;

  @ApiProperty({ example: 0 })
  interestRatePercent!: number;

  @ApiProperty({ example: 1 })
  tenureMonths!: number;

  @ApiProperty({ example: 1000000 })
  monthlyEmiPaise!: number;

  @ApiProperty({ example: 1000000 })
  totalRepayablePaise!: number;

  @ApiProperty({ example: 0 })
  totalPaidPaise!: number;

  @ApiProperty({ example: 1000000 })
  outstandingPaise!: number;

  @ApiPropertyOptional({ example: 'CMS1731667200123', description: 'Direct NBFC bank transfer UTR' })
  disbursementUtr?: string | null;

  @ApiPropertyOptional({ example: '2026-11-15T10:35:00.000Z' })
  disbursedAt?: Date | null;

  @ApiProperty({ example: 'ACTIVE', enum: ['ACTIVE', 'CLOSED', 'DEFAULTED'] })
  status!: string;

  @ApiPropertyOptional({ type: () => [RepaymentScheduleDto] })
  repaymentSchedules?: RepaymentScheduleDto[];
}

export class LoanApplicationResponseDto {
  @ApiProperty({ example: 'app-uuid-001' })
  id!: string;

  @ApiProperty({ example: 'DADA-EWA-839201' })
  applicationNumber!: string;

  @ApiProperty({ example: 'org-uuid-001' })
  organizationId!: string;

  @ApiProperty({ example: 'emp-uuid-101' })
  employeeId!: string;

  @ApiPropertyOptional({ example: 'nbfc-uuid-001' })
  nbfcPartnerId?: string | null;

  @ApiProperty({ enum: ProductType, example: ProductType.EWA })
  productType!: string;

  @ApiProperty({ enum: ApplicationStatus, example: ApplicationStatus.SENT_TO_NBFC })
  status!: string;

  @ApiProperty({ example: 1000000, description: 'Requested amount in paise (₹10,000)' })
  requestedAmountPaise!: number;

  @ApiPropertyOptional({ example: 1000000, description: 'NBFC-sanctioned amount in paise' })
  approvedAmountPaise?: number | null;

  @ApiPropertyOptional({ example: 1 })
  tenureMonths?: number | null;

  @ApiPropertyOptional({ example: 0 })
  interestRatePercent?: number | null;

  @ApiPropertyOptional({ example: 9900 })
  processingFeePaise?: number | null;

  @ApiPropertyOptional({ example: 1000000 })
  monthlyEmiPaise?: number | null;

  @ApiPropertyOptional({ example: 'XXXX-XXXX-4589' })
  disbursementAccountNo?: string | null;

  @ApiPropertyOptional({ example: 'HDFC0000123' })
  disbursementIfsc?: string | null;

  @ApiPropertyOptional({ example: null })
  rejectionReason?: string | null;

  @ApiPropertyOptional({ example: 'APEX-EWA-DADA-EWA-839201' })
  nbfcApplicationRef?: string | null;

  @ApiPropertyOptional({ example: '2026-11-15T10:35:00.000Z' })
  disbursedAt?: Date | null;

  @ApiProperty({ example: '2026-11-15T10:00:00.000Z' })
  createdAt!: Date;

  @ApiProperty({ example: '2026-11-15T10:00:00.000Z' })
  updatedAt!: Date;

  @ApiPropertyOptional({ type: () => EmployeeSummaryDto })
  employee?: EmployeeSummaryDto;

  @ApiPropertyOptional({ type: () => EwaApplicationDetailsDto })
  ewaDetails?: EwaApplicationDetailsDto | null;

  @ApiPropertyOptional({ type: () => PayrollLoanApplicationDetailsDto })
  payrollLoanDetails?: PayrollLoanApplicationDetailsDto | null;

  @ApiPropertyOptional({ type: () => [ApplicationStatusHistoryDto] })
  statusHistory?: ApplicationStatusHistoryDto[];

  @ApiPropertyOptional({ type: () => LoanDto })
  loan?: LoanDto | null;
}

export class ReconciliationExceptionDto {
  @ApiProperty({ example: 'exc-uuid-001' })
  id!: string;

  @ApiPropertyOptional({ example: 'recon-uuid-001' })
  reconciliationRecordId?: string | null;

  @ApiPropertyOptional({ example: 'item-uuid-001' })
  payrollBatchItemId?: string | null;

  @ApiProperty({
    enum: ReconciliationExceptionType,
    example: ReconciliationExceptionType.PARTIAL_DEDUCTION,
  })
  exceptionType!: string;

  @ApiProperty({ example: 2000000, description: 'Expected amount in paise' })
  expectedPaise!: number;

  @ApiProperty({ example: 1500000, description: 'Actual deducted/remitted amount in paise' })
  actualPaise!: number;

  @ApiProperty({ example: 'OPEN', enum: ['OPEN', 'RESOLVED', 'WAIVED'] })
  status!: string;

  @ApiPropertyOptional({ example: 'Variance detected during monthly payroll remittance' })
  resolutionNotes?: string | null;

  @ApiPropertyOptional({ example: '2026-11-28T14:20:00.000Z' })
  resolvedAt?: Date | null;

  @ApiProperty({ example: '2026-11-26T11:00:00.000Z' })
  createdAt!: Date;
}

export { UserRole };
