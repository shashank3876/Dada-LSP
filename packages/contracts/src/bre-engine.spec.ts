import {
  BreDecisionOutcome,
  BreRiskTier,
  EmploymentStatus,
  OnboardingStepStatus,
  ProductType,
  calculateNameSimilarity,
  evaluateBreDecision,
  isValidIfscFormat,
  isValidPanFormat,
} from './index';

const defaultEwaPolicy = {
  maxEwaPercentage: 50,
  minWithdrawalPaise: 100000,
  maxWithdrawalPaise: 5000000,
  maxWithdrawalsPerCycle: 2,
  payrollCutoffDay: 25,
  payrollFreezeDaysBeforeCutoff: 0,
  flatConvenienceFeePaise: 9900,
};

const defaultPlPolicy = {
  salaryMultiplier: 3,
  minTenureMonths: 6,
  maxTenureMonths: 24,
  provisionalTenuresMonths: [6, 12, 18, 24],
  annualInterestRatePercent: 14.5,
  processingFeePercent: 1.5,
  maxFoirPercent: 50,
};

describe('In-House BRE & Identity Utilities (FinBox Replacement)', () => {
  it('computes resilient fuzzy name similarity across honorifics and inverted Indian name order', () => {
    expect(calculateNameSimilarity('Rajesh Kumar', 'KUMAR RAJESH')).toBe(100);
    expect(calculateNameSimilarity('Shri Rajesh Kumar', 'Rajesh Kumar')).toBe(100);
    expect(calculateNameSimilarity('Rajesh K', 'Rajesh Kumar')).toBeGreaterThanOrEqual(85);
    expect(calculateNameSimilarity('Rajesh Kumar', 'Amit Verma')).toBeLessThan(40);
  });

  it('validates PAN and IFSC formats accurately', () => {
    expect(isValidPanFormat('ABCDE1234F')).toBe(true);
    expect(isValidPanFormat('INVALID123')).toBe(false);
    expect(isValidIfscFormat('HDFC0000123')).toBe(true);
    expect(isValidIfscFormat('HDFC1000123')).toBe(false);
  });

  it('approves PRIME Payroll Loan when KYC, Bureau, AA salary consistency, and FOIR pass', () => {
    const res = evaluateBreDecision({
      productType: ProductType.PAYROLL_LOAN,
      requestedAmountPaise: 12000000, // Rs 1,20,000
      employmentStatus: EmploymentStatus.CONFIRMED,
      serviceTenureMonths: 14,
      onboardingStatus: OnboardingStepStatus.KYC_VERIFIED,
      aadhaarPanLinked: true,
      panNameMatchScore: 100,
      aadhaarNameMatchScore: 95,
      faceMatchScore: 92,
      livenessScore: 98,
      bankNameMatchScore: 96,
      isDuplicateIdentityHash: false,
      monthlyNetSalaryPaise: 6000000, // Rs 60,000
      internalActiveEmisPaise: 0,
      externalAaOrBureauEmisPaise: 500000, // Rs 5,000 external EMI
      aaAvgSalaryCreditPaise: 6000000,
      aaChequeBounceCount6m: 0,
      creditBureauScore: 782,
      bureauMaxDpdLast12m: 0,
      ewaPolicy: defaultEwaPolicy,
      payrollLoanPolicy: defaultPlPolicy,
      availableNbfcCodes: ['APEX_CAPITAL', 'DMI_FINANCE'],
    });

    expect(res.outcome).toBe(BreDecisionOutcome.APPROVED);
    expect(res.riskTier).toBe(BreRiskTier.PRIME);
    expect(res.maxEligibleAmountPaise).toBe(18000000);
    expect(res.assignedInterestRatePercent).toBe(14.5);
    expect(res.recommendedNbfcCode).toBe('APEX_CAPITAL');
    expect(res.matchedNbfcCodes).toEqual(['APEX_CAPITAL', 'DMI_FINANCE']);
  });

  it('flags MANUAL_REVIEW when name match is fuzzy (75%) without applying LSP risk-pricing markup', () => {
    const res = evaluateBreDecision({
      productType: ProductType.PAYROLL_LOAN,
      employmentStatus: EmploymentStatus.CONFIRMED,
      serviceTenureMonths: 8,
      onboardingStatus: OnboardingStepStatus.KYC_VERIFIED,
      aadhaarPanLinked: true,
      panNameMatchScore: 76, // Between 70 and 84 -> REVIEW
      aadhaarNameMatchScore: 92,
      faceMatchScore: 88,
      livenessScore: 95,
      bankNameMatchScore: 90,
      isDuplicateIdentityHash: false,
      monthlyNetSalaryPaise: 6000000,
      internalActiveEmisPaise: 0,
      creditBureauScore: 715,
      ewaPolicy: defaultEwaPolicy,
      payrollLoanPolicy: defaultPlPolicy,
    });

    expect(res.outcome).toBe(BreDecisionOutcome.MANUAL_REVIEW);
    expect(res.riskTier).toBe(BreRiskTier.NEAR_PRIME);
    expect(res.assignedInterestRatePercent).toBe(14.5);
    expect(res.manualReviewReasons.length).toBeGreaterThan(0);
  });

  it('defers credit bureau evaluation to RE without fabricating a synthetic score', () => {
    const res = evaluateBreDecision({
      productType: ProductType.PAYROLL_LOAN,
      requestedAmountPaise: 10000000,
      employmentStatus: EmploymentStatus.CONFIRMED,
      serviceTenureMonths: 12,
      onboardingStatus: OnboardingStepStatus.KYC_VERIFIED,
      aadhaarPanLinked: true,
      panNameMatchScore: 100,
      aadhaarNameMatchScore: 95,
      faceMatchScore: 92,
      livenessScore: 98,
      bankNameMatchScore: 96,
      isDuplicateIdentityHash: false,
      monthlyNetSalaryPaise: 6000000,
      internalActiveEmisPaise: 0,
      ewaPolicy: defaultEwaPolicy,
      payrollLoanPolicy: defaultPlPolicy,
      availableNbfcCodes: ['INCRED_FINANCE', 'APEX_CAPITAL'],
    });

    expect(res.outcome).toBe(BreDecisionOutcome.APPROVED);
    expect(res.matchedNbfcCodes).toEqual(['INCRED_FINANCE', 'APEX_CAPITAL']);
    const bureauDeferredRule = res.rulesTrace.find((r) => r.ruleCode === 'BUREAU_DEFERRED_TO_RE');
    expect(bureauDeferredRule).toBeDefined();
    expect(bureauDeferredRule?.outcome).toBe('PASS');
    expect(bureauDeferredRule?.actualValue).toBe('DEFERRED_TO_RE');
  });

  it('hard-rejects duplicate identity hash or unverified KYC', () => {
    const res = evaluateBreDecision({
      productType: ProductType.EWA,
      employmentStatus: EmploymentStatus.CONFIRMED,
      serviceTenureMonths: 12,
      onboardingStatus: OnboardingStepStatus.PAN_VERIFIED,
      aadhaarPanLinked: true,
      panNameMatchScore: 100,
      aadhaarNameMatchScore: 0,
      faceMatchScore: 0,
      livenessScore: 0,
      bankNameMatchScore: 0,
      isDuplicateIdentityHash: true,
      monthlyNetSalaryPaise: 6000000,
      internalActiveEmisPaise: 0,
      ewaPolicy: defaultEwaPolicy,
      payrollLoanPolicy: defaultPlPolicy,
    });

    expect(res.outcome).toBe(BreDecisionOutcome.REJECTED);
    expect(res.maxEligibleAmountPaise).toBe(0);
    expect(res.rejectionReasons.some((r) => r.includes('Duplicate PAN'))).toBe(true);
  });
});
