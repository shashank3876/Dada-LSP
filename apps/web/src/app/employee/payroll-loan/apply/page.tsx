'use client';

import React, { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import {
  ShieldCheck,
  AlertCircle,
  ArrowRight,
  ExternalLink,
  CheckCircle2,
  XCircle,
  Clock,
  Loader2,
  RefreshCw,
  Landmark,
} from 'lucide-react';
import { apiRequest } from '@/lib/api';
import { calculateAprPercent, calculatePayrollLoanEmi } from '@dada/contracts';
import { formatINR } from '@/lib/utils';
import { SITE_CONFIG } from '@/lib/constants';
import {
  IncredLifecycleStepper,
  LifecycleStepModal,
  buildIncredStepsFromResult,
} from '@/components/incred/IncredLifecycleStepper';

const STEP_STAGE_MESSAGES = [
  'Step 1/6: Creating MintBridge loan application & checking policy eligibility...',
  'Step 2/6: Running InCred SHA-256 privacy-safe dedupe check...',
  'Step 3/6: Registering borrower profile & income with InCred...',
  'Step 4/6: Pulling bureau report & requesting offer...',
  'Step 5/6: Evaluating credit decision & generating personalized offer...',
  'Step 6/6: Preparing secure InCred SSO Web Journey handoff...',
];

interface IncredLoanOffer {
  TYPE: 'PREAPPROVED' | 'BANKING' | string;
  LOAN_AMOUNT: number;
  LOAN_MAX_TENURE: number;
  LOAN_RATE: number;
  PROCESSING_FEE: number;
}

interface IncredSubmitResponse {
  dedupe: { isAllowed: boolean; message?: string; allowedAfterDays?: number };
  init?: { customerId: string; applicationId: string; partnerReference: string };
  offerRequest?: { applicationId: string; requestId: string };
  offerStatus?: {
    applicationId: string;
    requestId: string;
    status: 'PENDING' | 'COMPLETED' | 'REJECTED' | 'ERROR';
    offers: IncredLoanOffer[];
    rejectReason?: string;
    errorMessage?: string;
  };
  loginLink?: {
    applicationId: string;
    url?: string;
    ttlSeconds?: number;
    status?: string;
    rejectReason?: string;
  };
}

const RESIDENCE_OPTIONS = [
  { value: '', label: 'Select Residence Type (Optional)' },
  { value: 'OWNED_SELF_SPOUSE', label: 'Owned — Self / Spouse' },
  { value: 'OWNED_BY_PARENTS', label: 'Owned — Parents' },
  { value: 'OWNED_BY_FAMILY_MEMBER', label: 'Owned — Family Member' },
  { value: 'RENTED_SELF_ALONE', label: 'Rented — Living Alone' },
  { value: 'RENTED_SELF_WITH_FAMILY', label: 'Rented — With Family' },
  { value: 'RENTED_WITH_FRIENDS_PL', label: 'Rented — With Friends' },
  { value: 'RENTED_ACCOMMODATION_BY_EMPLOYER', label: 'Company Provided' },
  { value: 'PAYING_GUEST_PL', label: 'Paying Guest (PG)' },
  { value: 'HOSTEL_PL', label: 'Hostel' },
];

export default function PayrollLoanApplyPage() {
  const [profile, setProfile] = useState<any>(null);
  const [eligibility, setEligibility] = useState<any>(null);
  const [selectedProductTier, setSelectedProductTier] = useState<'SALARY_ADVANCE' | 'PERSONAL_LOAN'>(
    'PERSONAL_LOAN',
  );
  const [loanAmount, setLoanAmount] = useState(100000);
  const [tenure, setTenure] = useState(6);
  const [indicativeRate, setIndicativeRate] = useState<number>(13);
  const [purpose, setPurpose] = useState('Home Renovation & Appliances');

  // Production InCred PL_OMNI KYC & Bureau Consent fields
  const [pan, setPan] = useState('');
  const [pincode, setPincode] = useState('');
  const [residenceType, setResidenceType] = useState('');
  const [bureauConsent, setBureauConsent] = useState(false);

  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [submitStage, setSubmitStage] = useState<string>('');
  const [targetStepIndex, setTargetStepIndex] = useState<number>(0);
  const [displayedStepIndex, setDisplayedStepIndex] = useState<number>(0);
  const [allStepsCompleted, setAllStepsCompleted] = useState<boolean>(false);
  const [liveStepDetails, setLiveStepDetails] = useState<{
    appRef?: string | null;
    customerId?: string | null;
    offerRequestId?: string | null;
    offerCount?: number;
  }>({});
  const [error, setError] = useState<string | null>(null);

  // Post-submit InCred decision state
  const [createdAppId, setCreatedAppId] = useState<string | null>(null);
  const [createdAppNumber, setCreatedAppNumber] = useState<string | null>(null);
  const [incredResult, setIncredResult] = useState<IncredSubmitResponse | null>(null);
  const [refreshingLink, setRefreshingLink] = useState(false);
  const [queuedTimeout, setQueuedTimeout] = useState(false);
  const [deadLetterError, setDeadLetterError] = useState<string | null>(null);
  const pollTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const isMountedRef = useRef(true);
  const displayedStepRef = useRef<number>(0);
  const lastSubmittedPanRef = useRef<string>('');

  useEffect(() => {
    displayedStepRef.current = displayedStepIndex;
  }, [displayedStepIndex]);

  useEffect(() => {
    if (!submitting) return;
    if (displayedStepIndex < targetStepIndex) {
      const timer = setTimeout(() => {
        setDisplayedStepIndex((prev) => {
          const next = Math.min(prev + 1, targetStepIndex);
          displayedStepRef.current = next;
          return next;
        });
      }, 550);
      return () => clearTimeout(timer);
    }
  }, [submitting, displayedStepIndex, targetStepIndex]);

  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
      if (pollTimerRef.current) {
        clearTimeout(pollTimerRef.current);
      }
      lastSubmittedPanRef.current = '';
    };
  }, []);

  useEffect(() => {
    if (typeof window !== 'undefined') {
      const productParam = new URLSearchParams(window.location.search).get('product');
      if (productParam === 'salary-advance') {
        setSelectedProductTier('SALARY_ADVANCE');
        setLoanAmount(50000);
        setTenure(3);
      }
    }

    async function loadData() {
      try {
        const [res, me] = await Promise.all([
          apiRequest('/eligibility/payroll-loan'),
          apiRequest('/auth/me').catch(() => null),
        ]);
        setEligibility(res);
        setProfile(me);
        if (me?.employee?.pincode) {
          setPincode(String(me.employee.pincode).replace(/\D/g, '').slice(0, 6));
        }
        if (me?.employee?.residenceType) {
          setResidenceType(me.employee.residenceType);
        }
      } catch (err: any) {
        setError(err.message);
      } finally {
        setLoading(false);
      }
    }
    loadData();
  }, []);

  const emiDetails = calculatePayrollLoanEmi({
    principalPaise: loanAmount * 100,
    annualInterestRatePercent: indicativeRate,
    tenureMonths: tenure,
    processingFeePercent: 4,
  });

  const netMonthlySalaryInr = Math.round((eligibility?.employee?.monthlyNetSalaryPaise || 8500000) / 100);
  const productMinAmount = selectedProductTier === 'SALARY_ADVANCE' ? 20000 : 50000;
  const productMaxAmount =
    selectedProductTier === 'SALARY_ADVANCE'
      ? Math.max(20000, Math.min(100000, netMonthlySalaryInr))
      : Math.max(
          50000,
          Math.min(
            200000,
            eligibility?.maxLoanAmountPaise ? Math.round(eligibility.maxLoanAmountPaise / 100) : 200000,
          ),
        );
  const tenureOptions = selectedProductTier === 'SALARY_ADVANCE' ? [1, 2, 3] : [3, 6, 9, 10];

  const handleSelectProductTier = (tier: 'SALARY_ADVANCE' | 'PERSONAL_LOAN') => {
    setSelectedProductTier(tier);
    if (tier === 'SALARY_ADVANCE') {
      const maxAdv = Math.max(20000, Math.min(100000, netMonthlySalaryInr));
      setLoanAmount(Math.min(50000, maxAdv));
      setTenure(3);
    } else {
      const maxPl = Math.max(
        50000,
        Math.min(
          200000,
          eligibility?.maxLoanAmountPaise ? Math.round(eligibility.maxLoanAmountPaise / 100) : 200000,
        ),
      );
      setLoanAmount(Math.min(100000, maxPl));
      setTenure(6);
    }
  };

  const pollApplicationStatus = async (appId: string, appNumber: string | null) => {
    const startedAt = Date.now();
    const maxWaitMs = 90000;

    const tick = async () => {
      if (!isMountedRef.current) return;
      try {
        const statusRes = await apiRequest<{
          applicationId: string;
          applicationNumber: string;
          status: string;
          nbfcApplicationRef?: string | null;
          nbfcCustomerId?: string | null;
          nbfcOfferRequestId?: string | null;
          offers?: IncredLoanOffer[];
          rejectionReason?: string | null;
          jobStatus?: string | null;
          jobError?: string | null;
        }>(`/nbfc/incred/applications/${appId}/status`);

        if (!isMountedRef.current) return;

        // Persist live InCred references and advance target step sequentially
        setLiveStepDetails({
          appRef: statusRes.nbfcApplicationRef,
          customerId: statusRes.nbfcCustomerId,
          offerRequestId: statusRes.nbfcOfferRequestId,
          offerCount: statusRes.offers?.length || 0,
        });

        if (statusRes.nbfcOfferRequestId) {
          setTargetStepIndex((prev) => Math.max(prev, 4));
        } else if (statusRes.nbfcCustomerId) {
          setTargetStepIndex((prev) => Math.max(prev, 3));
        } else if (statusRes.jobStatus === 'PROCESSING') {
          setTargetStepIndex((prev) => Math.max(prev, 2));
        } else {
          setTargetStepIndex((prev) => Math.max(prev, 1));
        }

        const waitForStepAnimation = async (endStep: number, markDone: boolean) => {
          setTargetStepIndex((prev) => Math.max(prev, endStep));
          let safetyTicks = 0;
          while (
            isMountedRef.current &&
            displayedStepRef.current < endStep &&
            safetyTicks < 16
          ) {
            safetyTicks += 1;
            await new Promise((r) => setTimeout(r, 200));
          }
          if (!isMountedRef.current) return;
          if (markDone) {
            setAllStepsCompleted(true);
            await new Promise((r) => setTimeout(r, 700));
          } else {
            await new Promise((r) => setTimeout(r, 500));
          }
        };

        if (statusRes.status === 'APPROVED') {
          lastSubmittedPanRef.current = '';
          let loginLink: IncredSubmitResponse['loginLink'];
          try {
            const linkRes = await apiRequest<{ url?: string; ttlSeconds?: number }>(
              `/nbfc/incred/applications/${appId}/login-link`,
            );
            if (linkRes?.url) {
              loginLink = {
                applicationId: statusRes.nbfcApplicationRef || appId,
                url: linkRes.url,
                ttlSeconds: linkRes.ttlSeconds,
              };
            }
          } catch {
            // Link can still be refreshed via button on next screen
          }

          await waitForStepAnimation(5, true);
          if (!isMountedRef.current) return;
          setIncredResult({
            dedupe: { isAllowed: true },
            init: statusRes.nbfcCustomerId
              ? {
                  customerId: statusRes.nbfcCustomerId,
                  applicationId: statusRes.nbfcApplicationRef || '',
                  partnerReference: statusRes.applicationNumber || appNumber || '',
                }
              : undefined,
            offerRequest: statusRes.nbfcOfferRequestId
              ? {
                  applicationId: statusRes.nbfcApplicationRef || '',
                  requestId: statusRes.nbfcOfferRequestId,
                }
              : undefined,
            offerStatus: {
              applicationId: statusRes.nbfcApplicationRef || '',
              requestId: statusRes.nbfcOfferRequestId || '',
              status: 'COMPLETED',
              offers: statusRes.offers || [],
            },
            loginLink,
          });
          setSubmitting(false);
          setAllStepsCompleted(false);
          setSubmitStage('');
          return;
        }

        if (statusRes.status === 'REJECTED') {
          lastSubmittedPanRef.current = '';
          await waitForStepAnimation(statusRes.nbfcCustomerId ? 4 : 1, false);
          if (!isMountedRef.current) return;
          setIncredResult({
            dedupe: statusRes.nbfcCustomerId
              ? { isAllowed: true }
              : {
                  isAllowed: false,
                  message: statusRes.rejectionReason || 'Application rejected during dedupe check.',
                },
            init: statusRes.nbfcCustomerId
              ? {
                  customerId: statusRes.nbfcCustomerId,
                  applicationId: statusRes.nbfcApplicationRef || '',
                  partnerReference: statusRes.applicationNumber || appNumber || '',
                }
              : undefined,
            offerStatus: statusRes.nbfcCustomerId
              ? {
                  applicationId: statusRes.nbfcApplicationRef || '',
                  requestId: statusRes.nbfcOfferRequestId || '',
                  status: 'REJECTED',
                  offers: [],
                  rejectReason: statusRes.rejectionReason || 'InCred Policy Reject',
                }
              : undefined,
          });
          setSubmitting(false);
          setSubmitStage('');
          return;
        }

        if (statusRes.jobStatus === 'DEAD_LETTER') {
          setDeadLetterError(
            statusRes.jobError ||
              'Submission to InCred failed after multiple retries. You can safely retry without duplicating your application.',
          );
          setSubmitting(false);
          setSubmitStage('');
          return;
        }

        if (Date.now() - startedAt >= maxWaitMs) {
          setQueuedTimeout(true);
          setSubmitting(false);
          setSubmitStage('');
          return;
        }

        pollTimerRef.current = setTimeout(tick, 2500);
      } catch (err: any) {
        if (!isMountedRef.current) return;
        if (Date.now() - startedAt >= maxWaitMs) {
          setQueuedTimeout(true);
          setSubmitting(false);
          setSubmitStage('');
          return;
        }
        pollTimerRef.current = setTimeout(tick, 3000);
      }
    };

    await tick();
  };

  const startAsyncIncredSubmission = async (
    appId: string,
    appNumber: string | null,
    cleanPan: string,
    cleanPincode: string,
  ) => {
    setDeadLetterError(null);
    setQueuedTimeout(false);
    setTargetStepIndex((prev) => Math.max(prev, 1));
    setSubmitStage('Step 2/6: Enqueuing application for durable InCred processing...');

    await apiRequest(`/nbfc/incred/applications/${appId}/submit-async`, {
      method: 'POST',
      body: JSON.stringify({
        unmaskedPan: cleanPan,
        pincode: cleanPincode,
        ...(residenceType ? { residenceType } : {}),
        bureauConsentGranted: true,
        bureauConsentAt: new Date().toISOString(),
      }),
    });

    lastSubmittedPanRef.current = cleanPan;
    setPan(''); // Clear raw PAN from controlled input once transmitted
    await pollApplicationStatus(appId, appNumber);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setDeadLetterError(null);
    setQueuedTimeout(false);

    const cleanPan = (pan || lastSubmittedPanRef.current).trim().toUpperCase();
    const cleanPincode = pincode.replace(/\D/g, '');

    if (!/^[A-Z]{5}[0-9]{4}[A-Z]$/.test(cleanPan)) {
      setError('Please enter a valid 10-character PAN (e.g., ABCDE1234F).');
      return;
    }
    if (!/^\d{6}$/.test(cleanPincode)) {
      setError('Please enter a valid 6-digit residential PIN code.');
      return;
    }
    if (!bureauConsent) {
      setError('Explicit bureau pull consent is mandatory under RBI Digital Lending Guidelines.');
      return;
    }

    if (pollTimerRef.current) {
      clearTimeout(pollTimerRef.current);
    }

    setSubmitting(true);
    setAllStepsCompleted(false);
    setLiveStepDetails({});
    setTargetStepIndex(0);
    setDisplayedStepIndex(0);
    displayedStepRef.current = 0;

    try {
      let appId = createdAppId;
      let appNumber = createdAppNumber;

      if (!appId) {
        setSubmitStage('Step 1/6: Creating MintBridge loan application...');
        const created = await apiRequest('/payroll-loans/apply', {
          method: 'POST',
          body: JSON.stringify({
            requestedAmountPaise: loanAmount * 100,
            tenureMonths: tenure,
            purpose,
          }),
        });
        const createdApp = created?.application || created;
        appId = createdApp?.id;
        appNumber = createdApp?.applicationNumber;
        if (!appId) {
          throw new Error('Application created, but no application ID was returned.');
        }
        setCreatedAppId(appId);
        setCreatedAppNumber(appNumber);
      }

      await startAsyncIncredSubmission(appId, appNumber, cleanPan, cleanPincode);
    } catch (err: any) {
      setError(err.message || 'Loan submission to InCred failed');
      setSubmitting(false);
      setSubmitStage('');
    }
  };

  const handleRetrySubmission = async () => {
    if (!createdAppId) return;
    const cleanPan = (pan || lastSubmittedPanRef.current).trim().toUpperCase();
    const cleanPincode = pincode.replace(/\D/g, '');
    if (!/^[A-Z]{5}[0-9]{4}[A-Z]$/.test(cleanPan)) {
      setError('Please re-enter your 10-character PAN to retry submission.');
      return;
    }
    setError(null);
    setAllStepsCompleted(false);
    setLiveStepDetails({});
    setTargetStepIndex(1);
    setDisplayedStepIndex(0);
    displayedStepRef.current = 0;
    setSubmitting(true);
    try {
      await startAsyncIncredSubmission(createdAppId, createdAppNumber, cleanPan, cleanPincode);
    } catch (err: any) {
      setError(err.message || 'Retry submission failed');
      setSubmitting(false);
      setSubmitStage('');
    }
  };

  const handleOpenIncredJourney = async () => {
    if (!createdAppId) return;
    setRefreshingLink(true);
    setError(null);
    try {
      const link = await apiRequest<{ url?: string; ttlSeconds?: number; rejectReason?: string }>(
        `/nbfc/incred/applications/${createdAppId}/login-link`,
      );
      if (link?.url) {
        setIncredResult((prev) =>
          prev
            ? {
                ...prev,
                loginLink: {
                  applicationId: prev.init?.applicationId || createdAppId,
                  url: link.url,
                  ttlSeconds: link.ttlSeconds,
                },
              }
            : prev,
        );
        window.open(link.url, '_blank', 'noopener,noreferrer');
      } else {
        setError(link?.rejectReason || 'Offer is still being finalized. Please retry in a few seconds.');
      }
    } catch (err: any) {
      setError(err.message || 'Unable to generate InCred SSO login link.');
    } finally {
      setRefreshingLink(false);
    }
  };

  if (loading) {
    return <div className="p-8 text-center text-sm text-slate-500">Checking loan eligibility...</div>;
  }

  // Stage 2: Instant InCred Decision & SSO Handoff Screen
  if (incredResult) {
    const isDedupeRejected = incredResult.dedupe && !incredResult.dedupe.isAllowed;
    const offerStatus = incredResult.offerStatus?.status;
    const offers = incredResult.offerStatus?.offers || [];
    const isRejected = isDedupeRejected || offerStatus === 'REJECTED';
    const isApproved = offerStatus === 'COMPLETED' && offers.length > 0;

    return (
      <div className="max-w-2xl mx-auto space-y-6">
        <div className="space-y-1">
          <h1 className="text-2xl font-extrabold text-dada-950">Partner Lender Offer Decision</h1>
          <p className="text-xs text-slate-500">
            Application <span className="font-semibold text-slate-700">{createdAppNumber}</span> •
            Underwritten directly by <span className="font-semibold text-slate-700">InCred Financial Services Ltd.</span>
          </p>
        </div>

        {error && (
          <div className="p-4 rounded-xl bg-rose-50 border border-rose-200 text-rose-900 text-xs flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0 text-rose-600" />
            <span>{error}</span>
          </div>
        )}

        {isApproved && (
          <div className="bg-white p-8 rounded-2xl border border-emerald-200 shadow-sm space-y-6">
            <div className="flex items-start gap-3">
              <div className="w-10 h-10 rounded-full bg-emerald-100 text-emerald-700 flex items-center justify-center shrink-0">
                <CheckCircle2 className="w-6 h-6" />
              </div>
              <div>
                <h2 className="text-lg font-extrabold text-emerald-950">
                  Congratulations! Your InCred Offer is Ready
                </h2>
                <p className="text-xs text-slate-600 mt-0.5">
                  Complete KYC, Key Fact Statement (KFS) e-Sign, and mandate setup directly on InCred&apos;s
                  secure web journey for direct bank disbursement.
                </p>
              </div>
            </div>

            <div className="p-3.5 rounded-xl bg-blue-50/70 border border-blue-200 text-xs text-blue-950">
              <strong>Unbiased Lender Offer Display (RBI Digital Lending Directions, 2025):</strong> All matching offers returned by partnered Regulated Entities are presented neutrally with full APR, tenor, fees, and Lender KFS links—without dark patterns or preferential steering.
            </div>

            <div className="space-y-3">
              {offers.map((offer, idx) => {
                const offerPrincipalPaise = Math.round((offer.LOAN_AMOUNT || 0) * 100);
                const offerTenure = offer.LOAN_MAX_TENURE || tenure;
                const offerEmi = calculatePayrollLoanEmi({
                  principalPaise: offerPrincipalPaise > 0 ? offerPrincipalPaise : loanAmount * 100,
                  annualInterestRatePercent: offer.LOAN_RATE || 0,
                  tenureMonths: offerTenure,
                  processingFeePercent: offer.PROCESSING_FEE || 0,
                });

                return (
                  <div
                    key={idx}
                    className="p-5 rounded-xl bg-slate-50 border border-slate-200 space-y-3"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-1.5 text-[11px] font-bold px-2.5 py-0.5 rounded-full bg-emerald-100 text-emerald-800">
                        <Landmark className="w-3.5 h-3.5" />
                        InCred Financial Services Ltd • {offer.TYPE} OFFER
                      </span>
                      <span className="text-xs text-slate-500">
                        InCred Ref: <span className="font-mono font-semibold">{incredResult.init?.applicationId}</span>
                      </span>
                    </div>
                    <div className="grid grid-cols-2 sm:grid-cols-5 gap-4 pt-1">
                      <div>
                        <div className="text-[11px] text-slate-500">Max Sanction Amount</div>
                        <div className="text-lg font-extrabold text-dada-950">
                          {formatINR(offerPrincipalPaise)}
                        </div>
                      </div>
                      <div>
                        <div className="text-[11px] text-slate-500">Interest Rate</div>
                        <div className="text-base font-bold text-slate-900">{offer.LOAN_RATE}% p.a.</div>
                      </div>
                      <div>
                        <div className="text-[11px] text-slate-500">Effective APR</div>
                        <div className="text-base font-extrabold text-emerald-700">{offerEmi.aprPercent}% p.a.</div>
                      </div>
                      <div>
                        <div className="text-[11px] text-slate-500">Max Tenure</div>
                        <div className="text-base font-bold text-slate-900">{offer.LOAN_MAX_TENURE} Months</div>
                      </div>
                      <div>
                        <div className="text-[11px] text-slate-500">Processing Fee</div>
                        <div className="text-base font-bold text-slate-900">{offer.PROCESSING_FEE}%</div>
                      </div>
                    </div>
                    <div className="pt-2 border-t border-slate-200/80 flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-600">
                      <span>Standardized Key Fact Statement (KFS) is issued by InCred Financial Services Ltd prior to eSign.</span>
                      <a
                        href={SITE_CONFIG.nbfcPartners[0].dlaDisclosureUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="text-indigo-700 font-semibold hover:underline inline-flex items-center gap-1"
                      >
                        <span>Lender KFS &amp; DLA Disclosure</span>
                        <ExternalLink className="w-3 h-3" />
                      </a>
                    </div>
                  </div>
                );
              })}
            </div>

            <div className="flex flex-col sm:flex-row gap-3 pt-2">
              {incredResult.loginLink?.url ? (
                <a
                  href={incredResult.loginLink.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex-1 py-3.5 px-5 bg-emerald-600 hover:bg-emerald-700 text-white font-bold rounded-xl text-sm transition-all shadow-md flex items-center justify-center gap-2"
                >
                  <span>Continue on InCred Web Journey</span>
                  <ExternalLink className="w-4 h-4" />
                </a>
              ) : (
                <button
                  type="button"
                  onClick={handleOpenIncredJourney}
                  disabled={refreshingLink}
                  className="flex-1 py-3.5 px-5 bg-emerald-600 hover:bg-emerald-700 text-white font-bold rounded-xl text-sm transition-all shadow-md flex items-center justify-center gap-2 disabled:opacity-50"
                >
                  {refreshingLink ? <Loader2 className="w-4 h-4 animate-spin" /> : <ExternalLink className="w-4 h-4" />}
                  <span>Launch InCred Web Journey</span>
                </button>
              )}

              <button
                type="button"
                onClick={handleOpenIncredJourney}
                disabled={refreshingLink}
                className="py-3.5 px-4 bg-white border border-slate-300 hover:bg-slate-50 text-slate-700 font-bold rounded-xl text-xs flex items-center justify-center gap-1.5 disabled:opacity-50"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${refreshingLink ? 'animate-spin' : ''}`} />
                <span>Refresh SSO Link</span>
              </button>
            </div>

            <div className="text-[11px] text-slate-500 flex items-center justify-between pt-2 border-t border-slate-100">
              <span>Zero custody of funds — disbursement is made directly by InCred to your salary bank account.</span>
              <Link href="/employee/applications" className="text-dada-900 font-bold hover:underline shrink-0 ml-3">
                View My Applications →
              </Link>
            </div>
          </div>
        )}

        {!isApproved && !isRejected && (
          <div className="bg-white p-8 rounded-2xl border border-amber-200 shadow-sm space-y-5">
            <div className="flex items-start gap-3">
              <div className="w-10 h-10 rounded-full bg-amber-100 text-amber-700 flex items-center justify-center shrink-0">
                <Clock className="w-6 h-6" />
              </div>
              <div>
                <h2 className="text-lg font-extrabold text-amber-950">Offer Generation In Progress</h2>
                <p className="text-xs text-slate-600 mt-1">
                  InCred is still completing your credit bureau evaluation (Ref:{' '}
                  <span className="font-mono font-semibold">{incredResult.init?.applicationId}</span>). You can
                  retry launching the InCred journey in a few seconds or track status in My Applications.
                </p>
              </div>
            </div>
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={handleOpenIncredJourney}
                disabled={refreshingLink}
                className="px-5 py-2.5 bg-dada-900 hover:bg-dada-800 text-white font-bold rounded-xl text-xs flex items-center gap-2 disabled:opacity-50"
              >
                {refreshingLink ? <Loader2 className="w-4 h-4 animate-spin" /> : <RefreshCw className="w-4 h-4" />}
                <span>Check & Open InCred Journey</span>
              </button>
              <Link
                href="/employee/applications"
                className="px-4 py-2.5 bg-white border border-slate-300 hover:bg-slate-50 text-slate-700 font-bold rounded-xl text-xs"
              >
                Go to My Applications
              </Link>
            </div>
          </div>
        )}

        {isRejected && (
          <div className="bg-white p-8 rounded-2xl border border-rose-200 shadow-sm space-y-5">
            <div className="flex items-start gap-3">
              <div className="w-10 h-10 rounded-full bg-rose-100 text-rose-700 flex items-center justify-center shrink-0">
                <XCircle className="w-6 h-6" />
              </div>
              <div>
                <h2 className="text-lg font-extrabold text-rose-950">Application Not Approved by Partner Lender</h2>
                <p className="text-xs text-rose-800 mt-1">
                  Reason:{' '}
                  <span className="font-semibold">
                    {incredResult.dedupe?.message ||
                      incredResult.offerStatus?.rejectReason ||
                      'Did not meet current Lender underwriting policy criteria.'}
                  </span>
                </p>
              </div>
            </div>
            <div className="flex items-center gap-3">
              <Link
                href="/employee/applications"
                className="px-5 py-2.5 bg-dada-900 hover:bg-dada-800 text-white font-bold rounded-xl text-xs"
              >
                View Application History
              </Link>
              <Link
                href="/employee/ewa"
                className="px-4 py-2.5 bg-emerald-50 border border-emerald-200 text-emerald-800 font-bold rounded-xl text-xs"
              >
                Check Earned Wage Access (EWA)
              </Link>
            </div>
          </div>
        )}

        {/* Full InCred Application Lifecycle Summary */}
        <IncredLifecycleStepper
          steps={buildIncredStepsFromResult({
            createdAppNumber,
            incredResult,
          })}
          title="InCred Application Lifecycle"
        />

        <LifecycleStepModal
          open={refreshingLink}
          title="Preparing InCred Web Journey"
          subtitle="Connecting to partner Lender for encrypted SSO handoff"
          stageMessage="Generating fresh 180-second secure login link..."
          steps={[
            {
              id: 'sso_link',
              title: 'InCred Web Journey SSO Session',
              subtitle: 'Authenticating with InCred and minting a secure handoff URL for KYC, KFS e-Sign, mandate & disbursement.',
              status: 'in_progress',
              detail: incredResult.init?.applicationId ? `Ref: ${incredResult.init.applicationId}` : undefined,
            },
          ]}
        />
      </div>
    );
  }

  // Stage 1: Loan Application + NBFC Verification & Consent Form
  return (
    <div className="max-w-2xl mx-auto space-y-8">
      <div className="space-y-2">
        <h1 className="text-2xl font-extrabold text-dada-950">Apply for Corporate Payroll Loan</h1>
        <p className="text-xs text-slate-500">
          Salary-linked personal loan underwritten directly by RBI-regulated partner Lender (InCred Financial Services Ltd.).
        </p>
      </div>

      {error && (
        <div className="p-4 rounded-xl bg-rose-50 border border-rose-200 text-rose-900 text-xs flex items-center gap-2">
          <AlertCircle className="w-4 h-4 shrink-0 text-rose-600" />
          <span>{error}</span>
        </div>
      )}

      {!eligibility?.isEligible ? (
        <div className="bg-white p-8 rounded-2xl border border-slate-200 text-center space-y-4">
          <div className="w-12 h-12 rounded-full bg-rose-100 text-rose-600 flex items-center justify-center mx-auto">
            <AlertCircle className="w-6 h-6" />
          </div>
          <h3 className="text-lg font-bold text-dada-950">Loan Application Unavailable</h3>
          <p className="text-xs text-slate-500 max-w-md mx-auto">
            {eligibility?.ineligibilityReason ||
              'You are currently not eligible to submit a new Salary-Linked Loan application.'}
          </p>
          {eligibility?.activeInProgressApplication && (
            <div className="pt-2">
              <Link
                href="/employee/applications"
                className="inline-flex items-center gap-2 px-5 py-2.5 bg-dada-900 hover:bg-dada-800 text-white font-bold rounded-xl text-xs transition-all"
              >
                <span>Track Active Application ({eligibility.activeInProgressApplication.applicationNumber})</span>
                <ArrowRight className="w-4 h-4" />
              </Link>
            </div>
          )}
        </div>
      ) : (
        <form onSubmit={handleSubmit} className="bg-white p-8 rounded-2xl border border-slate-200 shadow-sm space-y-6">
        {/* Product Selector (Product B vs Product C) */}
        <div className="space-y-2">
          <label className="block text-xs font-semibold text-slate-700 uppercase tracking-wider">
            Select Credit Product
          </label>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <button
              type="button"
              disabled={submitting}
              onClick={() => handleSelectProductTier('SALARY_ADVANCE')}
              className={`p-3.5 rounded-xl border text-left transition-all ${
                selectedProductTier === 'SALARY_ADVANCE'
                  ? 'border-amber-500 bg-amber-50/70 ring-2 ring-amber-200'
                  : 'border-slate-200 bg-white hover:border-slate-300'
              }`}
            >
              <div className="flex items-center justify-between">
                <span className="text-[10px] font-bold uppercase text-amber-700">Product B</span>
                <span className="text-[10px] font-bold text-slate-500">1–3 EMIs</span>
              </div>
              <div className="text-sm font-extrabold text-dada-950 mt-0.5">Salary Advance Loan</div>
              <div className="text-[11px] text-slate-600 mt-0.5">₹20,000 – ₹1,00,000 • Up to 1x salary</div>
            </button>

            <button
              type="button"
              disabled={submitting}
              onClick={() => handleSelectProductTier('PERSONAL_LOAN')}
              className={`p-3.5 rounded-xl border text-left transition-all ${
                selectedProductTier === 'PERSONAL_LOAN'
                  ? 'border-blue-600 bg-blue-50/70 ring-2 ring-blue-200'
                  : 'border-slate-200 bg-white hover:border-slate-300'
              }`}
            >
              <div className="flex items-center justify-between">
                <span className="text-[10px] font-bold uppercase text-blue-700">Product C</span>
                <span className="text-[10px] font-bold text-slate-500">3–10 EMIs</span>
              </div>
              <div className="text-sm font-extrabold text-dada-950 mt-0.5">Instant Personal Loan</div>
              <div className="text-[11px] text-slate-600 mt-0.5">₹50,000 – ₹2,00,000 • Up to 3x salary</div>
            </button>
          </div>
        </div>

        {/* Loan Amount Slider */}
        <div className="space-y-3">
          <div className="flex justify-between items-center">
            <span className="text-xs font-semibold text-slate-500 uppercase">Loan Principal Amount</span>
            <span className="text-2xl font-extrabold text-dada-950">{formatINR(loanAmount * 100)}</span>
          </div>
          <input
            type="range"
            min={productMinAmount}
            max={productMaxAmount}
            step="5000"
            value={Math.min(Math.max(loanAmount, productMinAmount), productMaxAmount)}
            onChange={(e) => setLoanAmount(Number(e.target.value))}
            disabled={submitting}
            className="w-full h-2.5 bg-slate-200 rounded-lg appearance-none cursor-pointer accent-emerald-600"
          />
          <div className="flex justify-between text-xs text-slate-400 font-medium">
            <span>Min: ₹{productMinAmount.toLocaleString('en-IN')}</span>
            <span>Max Sanction Limit: ₹{productMaxAmount.toLocaleString('en-IN')}</span>
          </div>
        </div>

        {/* Tenure Selection */}
        <div className="space-y-2">
          <label className="block text-xs font-semibold text-slate-700 uppercase tracking-wider">
            Repayment Tenure (Months)
          </label>
          <div className={`grid gap-3 ${tenureOptions.length === 3 ? 'grid-cols-3' : 'grid-cols-4'}`}>
            {tenureOptions.map((t) => (
              <button
                key={t}
                type="button"
                disabled={submitting}
                onClick={() => setTenure(t)}
                className={`py-2.5 text-xs font-bold rounded-lg border transition-all ${
                  tenure === t
                    ? 'bg-dada-900 text-white border-dada-900 shadow-sm'
                    : 'bg-white text-slate-700 border-slate-300 hover:border-slate-400'
                }`}
              >
                {t} {t === 1 ? 'Month' : 'Months'}
              </button>
            ))}
          </div>
        </div>

        {/* UI-only Indicative Interest Rate Slider */}
        <div className="space-y-3">
          <div className="flex justify-between items-center">
            <span className="text-xs font-semibold text-slate-700 uppercase tracking-wider">
              Indicative Interest Rate (Starting from 13% p.a.)
            </span>
            <span className="text-lg font-extrabold text-dada-950">{indicativeRate.toFixed(1)}% p.a.</span>
          </div>
          <input
            type="range"
            min="13"
            max="28"
            step="0.5"
            value={indicativeRate}
            onChange={(e) => setIndicativeRate(Number(e.target.value))}
            disabled={submitting}
            className="w-full h-2 bg-slate-200 rounded-lg appearance-none cursor-pointer accent-emerald-600"
          />
          <div className="flex justify-between text-[11px] text-slate-400 font-medium">
            <span>13.0%</span>
            <span>20.5%</span>
            <span>28.0%</span>
          </div>
          <p className="text-[11px] text-slate-500">
            For UI estimation only — final sanction interest rate is determined by the Lender.
          </p>
        </div>

        {/* Purpose */}
        <div className="space-y-2">
          <label className="block text-xs font-semibold text-slate-700 uppercase tracking-wider">
            Loan Purpose
          </label>
          <select
            value={purpose}
            disabled={submitting}
            onChange={(e) => setPurpose(e.target.value)}
            className="w-full p-2.5 rounded-lg border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500"
          >
            <option value="Home Renovation & Appliances">Home Renovation & Appliances</option>
            <option value="Medical & Family Health">Medical & Family Health</option>
            <option value="Education & Higher Studies">Education & Higher Studies</option>
            <option value="Debt Consolidation">Debt Consolidation</option>
            <option value="Personal / Travel">Personal / Travel</option>
          </select>
        </div>

        {/* Lender Underwriting & KYC Verification Inputs */}
        <div className="pt-4 border-t border-slate-100 space-y-4">
          <div className="flex items-center gap-2 text-xs font-bold text-dada-950 uppercase tracking-wider">
            <ShieldCheck className="w-4 h-4 text-emerald-600" />
            <span>Instant Lender Offer Verification (InCred PL_OMNI)</span>
          </div>

          {profile?.employee && (
            <div className="p-3.5 rounded-xl bg-emerald-50/70 border border-emerald-200 grid grid-cols-2 sm:grid-cols-4 gap-3 text-[11px]">
              <div>
                <div className="text-slate-500">Name (HRMS)</div>
                <div className="font-bold text-slate-900">
                  {profile.employee.firstName} {profile.employee.lastName}
                </div>
              </div>
              <div>
                <div className="text-slate-500">Mobile</div>
                <div className="font-semibold text-slate-800">{profile.employee.mobileNumber || '—'}</div>
              </div>
              <div>
                <div className="text-slate-500">DOB</div>
                <div className="font-semibold text-slate-800">{profile.employee.dateOfBirth || 'Missing'}</div>
              </div>
              <div>
                <div className="text-slate-500">Net Salary</div>
                <div className="font-bold text-emerald-700">
                  {profile.employee.salaryRecords?.[0]
                    ? formatINR(profile.employee.salaryRecords[0].monthlyNetPaise)
                    : 'Missing'}
                </div>
              </div>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <label className="block text-xs font-semibold text-slate-700">
                PAN Number <span className="text-rose-500">*</span>
              </label>
              <input
                type="text"
                required
                maxLength={10}
                disabled={submitting}
                placeholder="ABCDE1234F"
                value={pan}
                onChange={(e) => setPan(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ''))}
                className="w-full p-2.5 rounded-lg border border-slate-300 text-sm font-mono uppercase focus:outline-none focus:ring-2 focus:ring-emerald-500"
              />
            </div>

            <div className="space-y-1.5">
              <label className="block text-xs font-semibold text-slate-700">
                Current Residential PIN Code <span className="text-rose-500">*</span>
              </label>
              <input
                type="text"
                required
                inputMode="numeric"
                maxLength={6}
                disabled={submitting}
                placeholder="400001"
                value={pincode}
                onChange={(e) => setPincode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                className="w-full p-2.5 rounded-lg border border-slate-300 text-sm font-mono focus:outline-none focus:ring-2 focus:ring-emerald-500"
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <label className="block text-xs font-semibold text-slate-700">Residence Type (Optional)</label>
            <select
              value={residenceType}
              disabled={submitting}
              onChange={(e) => setResidenceType(e.target.value)}
              className="w-full p-2.5 rounded-lg border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500"
            >
              {RESIDENCE_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* Real-time EMI Breakdown */}
        <div className="p-5 rounded-xl bg-slate-50 border border-slate-200 space-y-3 text-xs">
          <div className="flex justify-between font-bold text-sm text-dada-950">
            <span>Estimated Monthly EMI:</span>
            <span className="text-emerald-600 text-base">{formatINR(emiDetails.monthlyEmiPaise)}</span>
          </div>
          <div className="flex justify-between text-slate-600">
            <span>Indicative Annual Interest Rate:</span>
            <span className="font-semibold">{indicativeRate.toFixed(1)}% p.a. (reducing)</span>
          </div>
          <div className="flex justify-between text-slate-600">
            <span>Total Interest Payable:</span>
            <span className="font-semibold">{formatINR(emiDetails.totalInterestPaise)}</span>
          </div>
          <div className="flex justify-between text-slate-600">
            <span>Total Repayment Amount:</span>
            <span className="font-semibold">{formatINR(emiDetails.totalRepaymentPaise)}</span>
          </div>
          <div className="flex justify-between text-slate-600">
            <span>Processing Fee (4%):</span>
            <span className="font-semibold">{formatINR(emiDetails.processingFeePaise)}</span>
          </div>
          <div className="flex justify-between text-amber-800 font-bold pt-1 border-t border-slate-200">
            <span>Indicative Annual Percentage Rate (APR):</span>
            <span>{emiDetails.aprPercent}% p.a.</span>
          </div>
        </div>

        {/* Explicit RBI & Bureau Pull Consent */}
        <label className="flex items-start gap-3 p-4 rounded-xl bg-blue-50/70 border border-blue-200 cursor-pointer">
          <input
            type="checkbox"
            checked={bureauConsent}
            disabled={submitting}
            onChange={(e) => setBureauConsent(e.target.checked)}
            className="mt-0.5 h-4 w-4 rounded border-slate-300 text-emerald-600 focus:ring-emerald-500"
          />
          <span className="text-[11px] leading-relaxed text-slate-700">
            <strong>Credit Bureau &amp; LSP Consent (RBI Digital Lending Guidelines):</strong> I hereby
            authorize MintBridge (Dada Advisory Services LLP, acting strictly as an LSP) and its RBI-regulated
            partner Lender <strong>InCred Financial Services Ltd.</strong> to perform dedupe checks, fetch my
            credit report via bureau pull, and generate a personalized loan offer.
          </span>
        </label>

        <LifecycleStepModal
          open={submitting}
          title="InCred Loan Application Lifecycle"
          subtitle={
            createdAppNumber
              ? `Application ${createdAppNumber} • InCred Financial Services Ltd.`
              : 'Connecting to InCred Financial Services Ltd.'
          }
          stageMessage={STEP_STAGE_MESSAGES[displayedStepIndex] || submitStage}
          steps={buildIncredStepsFromResult({
            isSubmitting: true,
            activeStepIndex: displayedStepIndex,
            allCompleted: allStepsCompleted,
            createdAppNumber,
            liveDetails: liveStepDetails,
          })}
        />

        {deadLetterError && !submitting && (
          <div className="p-4 rounded-xl bg-rose-50 border border-rose-200 text-rose-900 text-xs space-y-3">
            <div className="flex items-start gap-2">
              <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
              <div>
                <div className="font-bold">Submission Interrupted</div>
                <p className="mt-1 text-rose-800">{deadLetterError}</p>
              </div>
            </div>
            <button
              type="button"
              onClick={handleRetrySubmission}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-rose-700 hover:bg-rose-800 text-white font-bold text-xs transition-colors"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              <span>Retry Submission</span>
            </button>
          </div>
        )}

        {queuedTimeout && !submitting && (
          <div className="p-4 rounded-xl bg-amber-50 border border-amber-200 text-amber-900 text-xs space-y-2.5">
            <div className="flex items-start gap-2">
              <Clock className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
              <div>
                <div className="font-bold">Still Processing with Partner Lender</div>
                <p className="mt-1 text-amber-800">
                  Your application ({createdAppNumber}) is safely queued and awaiting InCred&apos;s credit decision. You will receive an in-app and email notification as soon as it completes.
                </p>
              </div>
            </div>
            <Link
              href="/employee/applications"
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-amber-700 hover:bg-amber-800 text-white font-bold text-xs transition-colors"
            >
              <span>Track Live Progress in Applications Tracker</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </Link>
          </div>
        )}

        <button
          type="submit"
          disabled={submitting || !bureauConsent}
          className="w-full py-3.5 bg-dada-900 hover:bg-dada-800 text-white font-bold rounded-xl text-sm transition-all shadow-md flex items-center justify-center gap-2 disabled:opacity-50"
        >
          {submitting ? (
            <>
              <Loader2 className="w-4 h-4 animate-spin" />
              <span>Fetching Live Offer from InCred...</span>
            </>
          ) : (
            <>
              <span>Submit &amp; Check Instant Offer with InCred</span>
              <ArrowRight className="w-4 h-4" />
            </>
          )}
        </button>
      </form>
      )}
    </div>
  );
}
