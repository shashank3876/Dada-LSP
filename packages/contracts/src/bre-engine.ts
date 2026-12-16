import {
  BreDecisionOutcome,
  BreRiskTier,
  EmploymentStatus,
  EwaPolicyConfig,
  OnboardingStepStatus,
  PayrollLoanPolicyConfig,
  ProductType,
} from './types';
import {
  calculateEwaEligibility,
  calculatePayrollLoanEligibility,
} from './financial-math';

export interface BreRuleEvaluation {
  stage: 'KNOCKOUT' | 'IDENTITY_FRAUD' | 'AFFORDABILITY' | 'PRICING_ROUTING';
  ruleCode: string;
  description: string;
  outcome: 'PASS' | 'REVIEW' | 'FAIL';
  actualValue: string | number | boolean;
  thresholdValue: string | number | boolean;
  remarks?: string;
}

export interface BreEvaluationInput {
  productType: ProductType;
  requestedAmountPaise?: number;
  // Stage 1: Employment & Statutory Gates
  employmentStatus: EmploymentStatus;
  serviceTenureMonths: number;
  minServiceTenureMonths?: number;
  onboardingStatus: OnboardingStepStatus | string;
  aadhaarPanLinked: boolean;
  // Stage 2: Identity & Fraud Scores
  panNameMatchScore: number;         // 0-100
  aadhaarNameMatchScore: number;     // 0-100
  faceMatchScore: number;            // 0-100
  livenessScore: number;             // 0-100
  bankNameMatchScore: number;        // 0-100
  isDuplicateIdentityHash: boolean;
  // Stage 3: Cashflow, Bureau & AA Signals
  monthlyNetSalaryPaise: number;
  totalPayableDaysInMonth?: number;
  approvedDaysWorked?: number;
  alreadyWithdrawnEwaPaise?: number;
  ewaWithdrawalCountInCycle?: number;
  internalActiveEmisPaise: number;
  externalAaOrBureauEmisPaise?: number;
  aaAvgSalaryCreditPaise?: number;
  aaChequeBounceCount6m?: number;
  creditBureauScore?: number;        // 300 - 900 (Payroll Loan)
  bureauMaxDpdLast12m?: number;      // Days Past Due
  // Stage 4: Policies & Available NBFC Partners
  ewaPolicy: EwaPolicyConfig;
  payrollLoanPolicy: PayrollLoanPolicyConfig;
  availableNbfcCodes?: string[];
}

export interface BreEvaluationResult {
  outcome: BreDecisionOutcome;
  riskTier: BreRiskTier;
  maxEligibleAmountPaise: number;
  minEligibleAmountPaise: number;
  assignedInterestRatePercent: number;
  assignedProcessingFeePercent: number;
  flatFeePaise: number;
  recommendedNbfcCode: string | null;
  matchedNbfcCodes: string[];
  rejectionReasons: string[];
  manualReviewReasons: string[];
  rulesTrace: BreRuleEvaluation[];
}

/**
 * Deterministic 4-Stage Preliminary Eligibility & Unbiased Lender Matching Engine.
 * Under RBI Digital Lending Directions, 2025, final credit underwriting, bureau pulls,
 * and binding pricing remain exclusively with the Regulated Entity (Lender).
 */
export function evaluateBreDecision(input: BreEvaluationInput): BreEvaluationResult {
  const rulesTrace: BreRuleEvaluation[] = [];
  const rejectionReasons: string[] = [];
  const manualReviewReasons: string[] = [];

  const recordRule = (rule: BreRuleEvaluation) => {
    rulesTrace.push(rule);
    if (rule.outcome === 'FAIL' && rule.remarks) {
      rejectionReasons.push(rule.remarks);
    } else if (rule.outcome === 'REVIEW' && rule.remarks) {
      manualReviewReasons.push(rule.remarks);
    }
  };

  // =========================================================================
  // STAGE 1: HARD KNOCKOUT GATES
  // =========================================================================
  const isActiveEmployment =
    input.employmentStatus === EmploymentStatus.CONFIRMED ||
    input.employmentStatus === EmploymentStatus.PROBATION;
  recordRule({
    stage: 'KNOCKOUT',
    ruleCode: 'EMP_STATUS_ELIGIBLE',
    description: 'Employee must not be in NOTICE_PERIOD, SUSPENDED, or TERMINATED status',
    outcome: isActiveEmployment ? 'PASS' : 'FAIL',
    actualValue: input.employmentStatus,
    thresholdValue: 'CONFIRMED | PROBATION',
    remarks: isActiveEmployment
      ? undefined
      : `Employment status ${input.employmentStatus} is ineligible for credit origination.`,
  });

  const minTenure =
    input.minServiceTenureMonths ?? (input.productType === ProductType.PAYROLL_LOAN ? 3 : 0);
  const tenurePass = input.serviceTenureMonths >= minTenure;
  recordRule({
    stage: 'KNOCKOUT',
    ruleCode: 'MIN_SERVICE_VINTAGE',
    description: 'Minimum employment vintage with corporate employer',
    outcome: tenurePass ? 'PASS' : 'FAIL',
    actualValue: input.serviceTenureMonths,
    thresholdValue: minTenure,
    remarks: tenurePass
      ? undefined
      : `Service vintage (${input.serviceTenureMonths}m) is below minimum required (${minTenure}m).`,
  });

  const kycVerified = input.onboardingStatus === OnboardingStepStatus.KYC_VERIFIED;
  const kycInReview = input.onboardingStatus === OnboardingStepStatus.MANUAL_REVIEW;
  recordRule({
    stage: 'KNOCKOUT',
    ruleCode: 'KYC_VERIFICATION_GATE',
    description: 'PAN, DigiLocker Aadhaar, Liveness, and Salary Bank Penny-Drop verified',
    outcome: kycVerified ? 'PASS' : kycInReview ? 'REVIEW' : 'FAIL',
    actualValue: input.onboardingStatus,
    thresholdValue: OnboardingStepStatus.KYC_VERIFIED,
    remarks: kycVerified
      ? undefined
      : `Onboarding KYC state is ${input.onboardingStatus}; full digital KYC verification is required.`,
  });

  recordRule({
    stage: 'KNOCKOUT',
    ruleCode: 'AADHAAR_PAN_SEEDING',
    description: 'PAN must be operatively linked with Aadhaar per NSDL/CBDT check',
    outcome: input.aadhaarPanLinked ? 'PASS' : 'FAIL',
    actualValue: input.aadhaarPanLinked,
    thresholdValue: true,
    remarks: input.aadhaarPanLinked
      ? undefined
      : 'PAN is inoperative / not seeded with Aadhaar.',
  });

  if (input.productType === ProductType.PAYROLL_LOAN) {
    if (input.creditBureauScore !== undefined) {
      const score = input.creditBureauScore;
      const bureauPass = score >= 650;
      recordRule({
        stage: 'KNOCKOUT',
        ruleCode: 'BUREAU_MIN_SCORE',
        description: 'Minimum Credit Bureau score cutoff for multi-month Payroll Loan',
        outcome: bureauPass ? 'PASS' : 'FAIL',
        actualValue: score,
        thresholdValue: 650,
        remarks: bureauPass ? undefined : `Credit bureau score (${score}) is below cutoff (650).`,
      });

      const dpd = input.bureauMaxDpdLast12m ?? 0;
      const dpdOutcome = dpd <= 30 ? 'PASS' : dpd <= 60 ? 'REVIEW' : 'FAIL';
      recordRule({
        stage: 'KNOCKOUT',
        ruleCode: 'BUREAU_DPD_12M',
        description: 'Maximum Days Past Due (DPD) in active tradelines over trailing 12 months',
        outcome: dpdOutcome,
        actualValue: dpd,
        thresholdValue: 30,
        remarks:
          dpdOutcome === 'PASS'
            ? undefined
            : `Trailing 12-month bureau DPD of ${dpd} days exceeds automated pass limit (30d).`,
      });
    } else {
      recordRule({
        stage: 'KNOCKOUT',
        ruleCode: 'BUREAU_DEFERRED_TO_RE',
        description: 'Credit bureau pull and underwriting delegated exclusively to Regulated Entity (Lender)',
        outcome: 'PASS',
        actualValue: 'DEFERRED_TO_RE',
        thresholdValue: 'RE_UNDERWRITING',
      });
    }
  }

  // =========================================================================
  // STAGE 2: IDENTITY & FRAUD CROSS-MATCH MATRIX
  // =========================================================================
  recordRule({
    stage: 'IDENTITY_FRAUD',
    ruleCode: 'IDENTITY_DEDUP_HASH',
    description: 'Salted blind-index uniqueness check on PAN & salary bank account',
    outcome: input.isDuplicateIdentityHash ? 'FAIL' : 'PASS',
    actualValue: input.isDuplicateIdentityHash,
    thresholdValue: false,
    remarks: input.isDuplicateIdentityHash
      ? 'Duplicate PAN or bank account hash linked to another borrower profile.'
      : undefined,
  });

  const evaluateFuzzyScore = (
    code: string,
    desc: string,
    score: number,
    passMin: number,
    reviewMin: number,
  ) => {
    const outcome = score >= passMin ? 'PASS' : score >= reviewMin ? 'REVIEW' : 'FAIL';
    recordRule({
      stage: 'IDENTITY_FRAUD',
      ruleCode: code,
      description: desc,
      outcome,
      actualValue: score,
      thresholdValue: passMin,
      remarks:
        outcome === 'PASS'
          ? undefined
          : `${desc} score (${score}%) is below auto-approval threshold (${passMin}%).`,
    });
  };

  evaluateFuzzyScore('NAME_MATCH_HRMS_PAN', 'HRMS Roster vs NSDL PAN name match', input.panNameMatchScore, 85, 70);
  evaluateFuzzyScore('NAME_MATCH_PAN_AADHAAR', 'PAN vs DigiLocker Aadhaar name match', input.aadhaarNameMatchScore, 85, 70);
  evaluateFuzzyScore('LIVENESS_ANTI_SPOOF', 'Passive selfie liveness anti-spoof score', input.livenessScore, 90, 80);
  evaluateFuzzyScore('BIOMETRIC_FACE_MATCH', 'Live selfie vs DigiLocker Aadhaar photo match', input.faceMatchScore, 80, 65);
  evaluateFuzzyScore('NAME_MATCH_BANK_PENNYDROP', 'Salary Bank Penny-Drop vs PAN/HRMS name match', input.bankNameMatchScore, 85, 70);

  if (input.productType === ProductType.PAYROLL_LOAN && input.aaAvgSalaryCreditPaise !== undefined) {
    const variancePercent =
      input.monthlyNetSalaryPaise > 0
        ? Math.round(
            (Math.abs(input.aaAvgSalaryCreditPaise - input.monthlyNetSalaryPaise) /
              input.monthlyNetSalaryPaise) *
              100,
          )
        : 100;
    const aaOutcome = variancePercent <= 15 ? 'PASS' : variancePercent <= 30 ? 'REVIEW' : 'FAIL';
    recordRule({
      stage: 'IDENTITY_FRAUD',
      ruleCode: 'AA_SALARY_CONSISTENCY',
      description: 'Account Aggregator bank salary credit consistency vs HRMS net pay',
      outcome: aaOutcome,
      actualValue: `${variancePercent}%`,
      thresholdValue: '15%',
      remarks:
        aaOutcome === 'PASS'
          ? undefined
          : `AA bank salary credit differs by ${variancePercent}% from HRMS salary ledger.`,
    });

    const bounces = input.aaChequeBounceCount6m ?? 0;
    recordRule({
      stage: 'IDENTITY_FRAUD',
      ruleCode: 'AA_NACH_BOUNCE_6M',
      description: 'Trailing 6-month inward NACH/ECS bounce count in bank statement',
      outcome: bounces === 0 ? 'PASS' : bounces <= 1 ? 'REVIEW' : 'FAIL',
      actualValue: bounces,
      thresholdValue: 0,
      remarks: bounces === 0 ? undefined : `${bounces} NACH/ECS bounce(s) detected in AA statement.`,
    });
  }

  // =========================================================================
  // STAGE 3: AFFORDABILITY, FOIR & INTEGER-PAISE LIMIT COMPUTATION
  // =========================================================================
  const totalMonthlyEmisPaise =
    input.internalActiveEmisPaise + (input.externalAaOrBureauEmisPaise ?? 0);

  let maxEligibleAmountPaise = 0;
  let minEligibleAmountPaise = 0;

  if (input.productType === ProductType.EWA) {
    const ewaCalc = calculateEwaEligibility({
      monthlyNetSalaryPaise: input.monthlyNetSalaryPaise,
      totalPayableDaysInMonth: input.totalPayableDaysInMonth ?? 30,
      approvedDaysWorked: input.approvedDaysWorked ?? 15,
      alreadyWithdrawnPaise: input.alreadyWithdrawnEwaPaise ?? 0,
      withdrawalCountInCycle: input.ewaWithdrawalCountInCycle ?? 0,
      activeMonthlyEmisPaise: 0,
      employmentStatus: input.employmentStatus,
      policy: input.ewaPolicy,
    });
    maxEligibleAmountPaise = ewaCalc.maxWithdrawalAllowedPaise;
    minEligibleAmountPaise = ewaCalc.minWithdrawalAllowedPaise;

    recordRule({
      stage: 'AFFORDABILITY',
      ruleCode: 'EWA_EARNED_CAP_CHECK',
      description: 'Earned wage cap minus prior cycle withdrawals',
      outcome: ewaCalc.isEligible ? 'PASS' : 'FAIL',
      actualValue: maxEligibleAmountPaise,
      thresholdValue: minEligibleAmountPaise,
      remarks: ewaCalc.ineligibilityReason,
    });
  } else {
    const plCalc = calculatePayrollLoanEligibility({
      monthlyNetSalaryPaise: input.monthlyNetSalaryPaise,
      activeMonthlyEmisPaise: totalMonthlyEmisPaise,
      employmentStatus: input.employmentStatus,
      policy: input.payrollLoanPolicy,
    });
    maxEligibleAmountPaise = plCalc.maxLoanAmountPaise;
    minEligibleAmountPaise = plCalc.minLoanAmountPaise;

    recordRule({
      stage: 'AFFORDABILITY',
      ruleCode: 'PAYROLL_LOAN_FOIR_CAP',
      description: 'Combined internal + Bureau/AA EMI obligations within Corporate FOIR cap',
      outcome: plCalc.isEligible ? 'PASS' : 'FAIL',
      actualValue: totalMonthlyEmisPaise,
      thresholdValue: Math.floor(
        (input.monthlyNetSalaryPaise * input.payrollLoanPolicy.maxFoirPercent) / 100,
      ),
      remarks: plCalc.ineligibilityReason,
    });
  }

  if (input.requestedAmountPaise !== undefined && maxEligibleAmountPaise > 0) {
    const withinCap =
      input.requestedAmountPaise >= minEligibleAmountPaise &&
      input.requestedAmountPaise <= maxEligibleAmountPaise;
    recordRule({
      stage: 'AFFORDABILITY',
      ruleCode: 'REQUESTED_AMOUNT_WITHIN_BOUNDS',
      description: 'Requested principal within BRE sanctioned min/max bounds',
      outcome: withinCap ? 'PASS' : 'FAIL',
      actualValue: input.requestedAmountPaise,
      thresholdValue: maxEligibleAmountPaise,
      remarks: withinCap
        ? undefined
        : `Requested ₹${input.requestedAmountPaise / 100} is outside eligible range [₹${minEligibleAmountPaise / 100}, ₹${maxEligibleAmountPaise / 100}].`,
    });
  }

  // =========================================================================
  // STAGE 4: PRELIMINARY SCREENING BAND & UNBIASED LENDER MATCHING
  // =========================================================================
  const hasFail = rulesTrace.some((r) => r.outcome === 'FAIL');
  const hasReview = rulesTrace.some((r) => r.outcome === 'REVIEW');

  const outcome = hasFail
    ? BreDecisionOutcome.REJECTED
    : hasReview
      ? BreDecisionOutcome.MANUAL_REVIEW
      : BreDecisionOutcome.APPROVED;

  let riskTier: BreRiskTier = BreRiskTier.PRIME;
  if (outcome === BreDecisionOutcome.REJECTED) {
    riskTier = BreRiskTier.INELIGIBLE;
  } else if (input.creditBureauScore !== undefined && input.productType === ProductType.PAYROLL_LOAN) {
    if (input.creditBureauScore >= 750 && !hasReview) {
      riskTier = BreRiskTier.PRIME;
    } else if (input.creditBureauScore >= 700) {
      riskTier = BreRiskTier.NEAR_PRIME;
    } else {
      riskTier = BreRiskTier.SUB_PRIME;
    }
  } else if (outcome === BreDecisionOutcome.MANUAL_REVIEW) {
    riskTier = BreRiskTier.NEAR_PRIME;
  }

  // Indicative policy rate only — LSP never applies risk-based pricing markups.
  const assignedInterestRatePercent =
    input.productType === ProductType.EWA
      ? 0
      : Number(input.payrollLoanPolicy.annualInterestRatePercent.toFixed(2));
  const assignedProcessingFeePercent =
    input.productType === ProductType.EWA ? 0 : input.payrollLoanPolicy.processingFeePercent;
  const flatFeePaise =
    input.productType === ProductType.EWA ? input.ewaPolicy.flatConvenienceFeePaise : 0;

  const nbfcPool =
    input.availableNbfcCodes && input.availableNbfcCodes.length > 0
      ? input.availableNbfcCodes
      : ['APEX_CAPITAL', 'DMI_FINANCE'];
  const matchedNbfcCodes = outcome === BreDecisionOutcome.REJECTED ? [] : [...nbfcPool];
  const recommendedNbfcCode = matchedNbfcCodes[0] ?? null;

  recordRule({
    stage: 'PRICING_ROUTING',
    ruleCode: 'RISK_TIER_NBFC_ASSIGNMENT',
    description: 'Preliminary eligibility band and unbiased partner RE matching',
    outcome: outcome === BreDecisionOutcome.REJECTED ? 'FAIL' : 'PASS',
    actualValue: `${riskTier} -> ${matchedNbfcCodes.join(', ') || 'NONE'}`,
    thresholdValue: 'ACTIVE_NBFC_MATCH',
  });

  return {
    outcome,
    riskTier,
    maxEligibleAmountPaise: outcome === BreDecisionOutcome.REJECTED ? 0 : maxEligibleAmountPaise,
    minEligibleAmountPaise,
    assignedInterestRatePercent,
    assignedProcessingFeePercent,
    flatFeePaise,
    recommendedNbfcCode,
    matchedNbfcCodes,
    rejectionReasons,
    manualReviewReasons,
    rulesTrace,
  };
}
