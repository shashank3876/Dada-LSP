'use client';

import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { CheckCircle2, Loader2, XCircle, Circle, Clock, Lock, ShieldCheck } from 'lucide-react';

export type LifecycleStepStatus = 'pending' | 'in_progress' | 'completed' | 'failed';

export interface IncredLifecycleStep {
  id: string;
  title: string;
  subtitle: string;
  status: LifecycleStepStatus;
  detail?: string;
}

interface IncredLifecycleStepperProps {
  steps: IncredLifecycleStep[];
  title?: string;
  compact?: boolean;
}

export function buildIncredStepsFromResult(params: {
  isSubmitting?: boolean;
  activeStepIndex?: number;
  allCompleted?: boolean;
  createdAppNumber?: string | null;
  liveDetails?: {
    appRef?: string | null;
    customerId?: string | null;
    offerRequestId?: string | null;
    offerCount?: number;
  };
  incredResult?: {
    dedupe?: { isAllowed: boolean; message?: string };
    init?: { customerId?: string; applicationId?: string };
    offerRequest?: { requestId?: string };
    offerStatus?: {
      status?: 'PENDING' | 'COMPLETED' | 'REJECTED' | 'ERROR' | string;
      offers?: Array<{ TYPE: string; LOAN_AMOUNT: number }>;
      rejectReason?: string;
    };
    loginLink?: { url?: string; ttlSeconds?: number };
  } | null;
}): IncredLifecycleStep[] {
  const {
    isSubmitting,
    activeStepIndex = 0,
    allCompleted = false,
    createdAppNumber,
    liveDetails,
    incredResult,
  } = params;

  const baseSteps: Array<{ id: string; title: string; subtitle: string }> = [
    {
      id: 'apply',
      title: 'MintBridge Application Created',
      subtitle: 'Employer policy, salary cap & internal BRE eligibility verified',
    },
    {
      id: 'dedupe',
      title: 'InCred Privacy-Safe Dedupe Check',
      subtitle: 'SHA-256 hashed mobile & PAN checked for existing/recent loans',
    },
    {
      id: 'init',
      title: 'InCred Application Initiated',
      subtitle: 'Borrower profile, salary & pincode registered with partner NBFC',
    },
    {
      id: 'offer_request',
      title: 'Equifax Bureau Pull & Offer Trigger',
      subtitle: 'Credit bureau report requested with explicit borrower consent',
    },
    {
      id: 'offer_status',
      title: 'Underwriting & Offer Generation',
      subtitle: 'Polling InCred decision engine until personalized offer settles',
    },
    {
      id: 'login_link',
      title: 'SSO Login Link & InCred Web Journey',
      subtitle: 'Secure handoff for InCred KYC, KFS e-Sign, mandate & disbursement',
    },
  ];

  // Live animated state while request is in flight
  if (isSubmitting && !incredResult) {
    return baseSteps.map((step, idx) => {
      const status: LifecycleStepStatus = allCompleted
        ? 'completed'
        : idx < activeStepIndex
        ? 'completed'
        : idx === activeStepIndex
        ? 'in_progress'
        : 'pending';

      let detail: string | undefined;
      if (idx === 0 && createdAppNumber) {
        detail = `Ref: ${createdAppNumber}`;
      } else if (idx === 1 && status === 'completed') {
        detail = 'Eligible — no conflicting application';
      } else if (idx === 2 && liveDetails?.appRef) {
        detail = `App: ${liveDetails.appRef}${liveDetails.customerId ? ` • Cust: ${liveDetails.customerId}` : ''}`;
      } else if (idx === 3 && liveDetails?.offerRequestId) {
        detail = `Req: ${liveDetails.offerRequestId}`;
      } else if (idx === 4 && status === 'completed' && (liveDetails?.offerCount || 0) > 0) {
        detail = `${liveDetails?.offerCount} offer(s) ready`;
      } else if (idx === 5 && status === 'completed') {
        detail = 'SSO Web Journey ready';
      }

      return {
        ...step,
        status,
        detail,
      };
    });
  }

  // Final / settled state derived from actual InCred API response
  if (incredResult) {
    const dedupeOk = incredResult.dedupe ? incredResult.dedupe.isAllowed : true;
    const hasInit = Boolean(incredResult.init?.applicationId);
    const hasOfferReq = Boolean(incredResult.offerRequest?.requestId);
    const offerStat = incredResult.offerStatus?.status;
    const hasOffers = (incredResult.offerStatus?.offers?.length || 0) > 0;
    const hasLoginLink = Boolean(incredResult.loginLink?.url);

    return [
      {
        ...baseSteps[0],
        status: 'completed',
        detail: createdAppNumber ? `Ref: ${createdAppNumber}` : undefined,
      },
      {
        ...baseSteps[1],
        status: dedupeOk ? 'completed' : 'failed',
        detail: dedupeOk
          ? 'Eligible — no conflicting application'
          : incredResult.dedupe?.message || 'Rejected at dedupe check',
      },
      {
        ...baseSteps[2],
        status: !dedupeOk ? 'pending' : hasInit ? 'completed' : 'failed',
        detail: hasInit
          ? `App ID: ${incredResult.init?.applicationId} • Customer: ${incredResult.init?.customerId}`
          : undefined,
      },
      {
        ...baseSteps[3],
        status: !hasInit ? 'pending' : hasOfferReq ? 'completed' : 'failed',
        detail: hasOfferReq ? `Request ID: ${incredResult.offerRequest?.requestId}` : undefined,
      },
      {
        ...baseSteps[4],
        status: !hasOfferReq
          ? 'pending'
          : offerStat === 'COMPLETED'
          ? 'completed'
          : offerStat === 'REJECTED' || offerStat === 'ERROR'
          ? 'failed'
          : 'in_progress',
        detail:
          offerStat === 'COMPLETED' && hasOffers
            ? `${incredResult.offerStatus?.offers?.length} offer(s) generated`
            : offerStat === 'REJECTED'
            ? incredResult.offerStatus?.rejectReason || 'InCred Policy Reject'
            : offerStat === 'PENDING'
            ? 'Still evaluating — check status again in a few seconds'
            : undefined,
      },
      {
        ...baseSteps[5],
        status:
          offerStat !== 'COMPLETED'
            ? 'pending'
            : hasLoginLink
            ? 'completed'
            : 'in_progress',
        detail: hasLoginLink
          ? `SSO URL ready (TTL: ${incredResult.loginLink?.ttlSeconds || 1800}s)`
          : undefined,
      },
    ];
  }

  return baseSteps.map((s) => ({ ...s, status: 'pending' }));
}

export function buildIncredStepsFromApplication(app: any): IncredLifecycleStep[] {
  let offers: any[] = [];
  try {
    offers = app.nbfcOfferJson ? JSON.parse(app.nbfcOfferJson) : [];
  } catch {
    offers = [];
  }

  const hasInit = Boolean(app.nbfcCustomerId && app.nbfcApplicationRef);
  const hasOfferReq = Boolean(app.nbfcOfferRequestId);
  const isRejected = app.status === 'REJECTED';
  const isApprovedOrBeyond =
    offers.length > 0 ||
    ['APPROVED', 'OFFER_ACCEPTED', 'ESIGN_PENDING', 'MANDATE_PENDING', 'READY_FOR_DISBURSEMENT', 'DISBURSEMENT_PENDING', 'DISBURSED'].includes(
      app.status,
    );
  const isDisbursed = app.status === 'DISBURSED';

  return [
    {
      id: 'apply',
      title: 'MintBridge Application Created',
      subtitle: 'Policy & BRE verified',
      status: 'completed',
      detail: app.applicationNumber,
    },
    {
      id: 'dedupe',
      title: 'InCred Dedupe Check',
      subtitle: 'SHA-256 mobile & PAN verification',
      status: hasInit ? 'completed' : isRejected ? 'failed' : 'pending',
      detail: hasInit ? 'Passed' : isRejected ? app.rejectionReason : undefined,
    },
    {
      id: 'init',
      title: 'InCred Application Initiated',
      subtitle: 'Registered with InCred PL_OMNI',
      status: hasInit ? 'completed' : 'pending',
      detail: hasInit ? `App: ${app.nbfcApplicationRef} • Cust: ${app.nbfcCustomerId}` : undefined,
    },
    {
      id: 'offer_request',
      title: 'Equifax Bureau Pull Requested',
      subtitle: 'Offer generation triggered',
      status: hasOfferReq || isApprovedOrBeyond ? 'completed' : hasInit ? 'in_progress' : 'pending',
      detail: hasOfferReq ? `Req: ${app.nbfcOfferRequestId}` : undefined,
    },
    {
      id: 'offer_status',
      title: 'Offer Decision',
      subtitle: 'Underwriting & pricing calculation',
      status: isApprovedOrBeyond
        ? 'completed'
        : isRejected && hasInit
        ? 'failed'
        : hasOfferReq
        ? 'in_progress'
        : 'pending',
      detail: isApprovedOrBeyond
        ? offers.length
          ? `${offers.length} offer(s) ready`
          : 'Approved'
        : isRejected && hasInit
        ? app.rejectionReason || 'Policy Reject'
        : hasOfferReq
        ? 'Polling / awaiting webhook'
        : undefined,
    },
    {
      id: 'login_link',
      title: 'InCred Web Journey & Webhooks',
      subtitle: 'KYC, KFS e-Sign, e-NACH & direct disbursement',
      status: isDisbursed ? 'completed' : isApprovedOrBeyond ? 'in_progress' : 'pending',
      detail: isDisbursed
        ? 'Loan disbursed by InCred'
        : isApprovedOrBeyond
        ? 'Ready for borrower SSO handoff'
        : undefined,
    },
  ];
}

export function IncredLifecycleStepper({
  steps,
  title = 'InCred Application Lifecycle',
  compact = false,
}: IncredLifecycleStepperProps) {
  return (
    <div
      className={`rounded-xl border border-slate-200 bg-slate-50/80 ${
        compact ? 'p-4 space-y-3' : 'p-5 space-y-4'
      }`}
    >
      <div className="flex items-center justify-between gap-2">
        <span className="text-[11px] font-extrabold uppercase tracking-wider text-dada-950">
          {title}
        </span>
        <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-slate-200/80 text-slate-600">
          6-Step NBFC Flow
        </span>
      </div>

      <ol className="space-y-2.5">
        {steps.map((step, index) => {
          const isLast = index === steps.length - 1;
          return (
            <li key={step.id} className="relative flex items-start gap-3">
              {!isLast && (
                <span
                  aria-hidden="true"
                  className={`absolute left-[11px] top-6 -bottom-3 w-0.5 ${
                    step.status === 'completed'
                      ? 'bg-emerald-300'
                      : step.status === 'failed'
                      ? 'bg-rose-200'
                      : 'bg-slate-200'
                  }`}
                />
              )}

              <div className="mt-0.5 shrink-0 bg-slate-50 rounded-full">
                {step.status === 'completed' && (
                  <CheckCircle2 className="w-6 h-6 text-emerald-600" />
                )}
                {step.status === 'in_progress' && (
                  <Loader2 className="w-6 h-6 text-blue-600 animate-spin" />
                )}
                {step.status === 'failed' && <XCircle className="w-6 h-6 text-rose-600" />}
                {step.status === 'pending' && <Circle className="w-6 h-6 text-slate-300" />}
              </div>

              <div className="min-w-0 flex-1 pb-1">
                <div className="flex flex-wrap items-center justify-between gap-1.5">
                  <span
                    className={`text-xs font-bold ${
                      step.status === 'completed'
                        ? 'text-slate-900'
                        : step.status === 'in_progress'
                        ? 'text-blue-900'
                        : step.status === 'failed'
                        ? 'text-rose-900'
                        : 'text-slate-500'
                    }`}
                  >
                    {index + 1}. {step.title}
                  </span>
                </div>

                {!compact && (
                  <p className="text-[11px] text-slate-500 mt-0.5">{step.subtitle}</p>
                )}

                {step.detail && (
                  <div
                    className={`mt-1 inline-flex items-center gap-1 text-[10px] font-mono px-2 py-0.5 rounded ${
                      step.status === 'failed'
                        ? 'bg-rose-100 text-rose-800'
                        : step.status === 'completed'
                        ? 'bg-emerald-100/80 text-emerald-900'
                        : 'bg-blue-100/80 text-blue-900'
                    }`}
                  >
                    {step.status === 'in_progress' && <Clock className="w-3 h-3" />}
                    <span>{step.detail}</span>
                  </div>
                )}
              </div>
            </li>
          );
        })}
      </ol>
    </div>
  );
}

export interface LifecycleStepModalProps {
  open: boolean;
  steps: IncredLifecycleStep[];
  title?: string;
  subtitle?: string;
  stageMessage?: string;
}

export function LifecycleStepModal({
  open,
  steps,
  title = 'InCred Loan Application Lifecycle',
  subtitle = 'Processing step-by-step with RBI-regulated partner NBFC',
  stageMessage,
}: LifecycleStepModalProps) {
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  useEffect(() => {
    if (!open || typeof document === 'undefined') return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = prevOverflow;
    };
  }, [open]);

  if (!open || !mounted || typeof document === 'undefined' || steps.length === 0) {
    return null;
  }

  const inProgressIdx = steps.findIndex((s) => s.status === 'in_progress');
  const failedIdx = steps.findIndex((s) => s.status === 'failed');
  let lastCompletedIdx = -1;
  for (let i = steps.length - 1; i >= 0; i--) {
    if (steps[i].status === 'completed') {
      lastCompletedIdx = i;
      break;
    }
  }

  const activeIdx =
    inProgressIdx >= 0
      ? inProgressIdx
      : failedIdx >= 0
      ? failedIdx
      : lastCompletedIdx >= 0
      ? lastCompletedIdx
      : 0;
  const activeStep = steps[activeIdx];
  const totalSteps = steps.length;
  const progressUnits =
    activeStep.status === 'completed' ? activeIdx + 1 : activeIdx + 0.55;
  const progressPercent = Math.max(8, Math.min(100, Math.round((progressUnits / totalSteps) * 100)));

  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="lifecycle-step-modal-title"
      className="fixed inset-0 z-[9999] bg-slate-950/75 backdrop-blur-md flex items-center justify-center p-4 sm:p-6 select-none"
      onClick={(e) => e.stopPropagation()}
      onKeyDown={(e) => {
        if (e.key === 'Escape') {
          e.preventDefault();
          e.stopPropagation();
        }
      }}
    >
      <div className="w-full max-w-xl rounded-2xl bg-white border border-slate-200 shadow-2xl overflow-hidden animate-lifecycle-step-in">
        {/* Header & Progress Bar */}
        <div className="bg-slate-900 text-white px-6 py-5 space-y-3">
          <div className="flex items-start justify-between gap-3">
            <div className="space-y-1">
              <div className="inline-flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider text-emerald-400">
                <ShieldCheck className="w-3.5 h-3.5" />
                <span>Live NBFC Processing</span>
              </div>
              <h2 id="lifecycle-step-modal-title" className="text-base sm:text-lg font-extrabold tracking-tight">
                {title}
              </h2>
              {subtitle && <p className="text-[11px] text-slate-300">{subtitle}</p>}
            </div>
            <span className="shrink-0 text-[11px] font-bold px-2.5 py-1 rounded-full bg-white/10 border border-white/15 text-amber-300">
              Step {activeIdx + 1} of {totalSteps}
            </span>
          </div>

          <div className="w-full h-2 rounded-full bg-slate-800 overflow-hidden">
            <div
              className={`h-full rounded-full transition-all duration-500 ease-out ${
                activeStep.status === 'failed'
                  ? 'bg-rose-500'
                  : activeStep.status === 'completed'
                  ? 'bg-emerald-400'
                  : 'bg-sky-400'
              }`}
              style={{ width: `${progressPercent}%` }}
            />
          </div>
        </div>

        <div className="p-6 space-y-5 max-h-[75vh] overflow-y-auto">
          {/* Animated Spotlight Card for the Current Step */}
          <div
            key={activeStep.id}
            className={`animate-lifecycle-step-in p-5 rounded-xl border-2 space-y-3 ${
              activeStep.status === 'failed'
                ? 'bg-rose-50/90 border-rose-300'
                : activeStep.status === 'completed'
                ? 'bg-emerald-50/90 border-emerald-300'
                : 'bg-blue-50/90 border-blue-300'
            }`}
          >
            <div className="flex items-start gap-3.5">
              <div className="shrink-0 mt-0.5">
                {activeStep.status === 'completed' && (
                  <div className="w-11 h-11 rounded-full bg-emerald-100 text-emerald-700 flex items-center justify-center">
                    <CheckCircle2 className="w-7 h-7" />
                  </div>
                )}
                {activeStep.status === 'in_progress' && (
                  <div className="w-11 h-11 rounded-full bg-blue-100 text-blue-700 flex items-center justify-center">
                    <Loader2 className="w-7 h-7 animate-spin" />
                  </div>
                )}
                {activeStep.status === 'failed' && (
                  <div className="w-11 h-11 rounded-full bg-rose-100 text-rose-700 flex items-center justify-center">
                    <XCircle className="w-7 h-7" />
                  </div>
                )}
                {activeStep.status === 'pending' && (
                  <div className="w-11 h-11 rounded-full bg-slate-100 text-slate-400 flex items-center justify-center">
                    <Circle className="w-7 h-7" />
                  </div>
                )}
              </div>

              <div className="min-w-0 flex-1 space-y-1">
                <div className="text-[11px] font-extrabold uppercase tracking-wider text-slate-500">
                  Current Step {activeIdx + 1}/{totalSteps}
                </div>
                <div className="text-base font-extrabold text-slate-900">
                  {activeStep.title}
                </div>
                <p className="text-xs text-slate-600 leading-relaxed">
                  {activeStep.subtitle}
                </p>
              </div>
            </div>

            {(stageMessage || activeStep.detail) && (
              <div
                className={`inline-flex items-center gap-2 px-3 py-1.5 rounded-lg text-[11px] font-semibold ${
                  activeStep.status === 'failed'
                    ? 'bg-rose-100 text-rose-900'
                    : activeStep.status === 'completed'
                    ? 'bg-emerald-100 text-emerald-900'
                    : 'bg-blue-100 text-blue-900'
                }`}
              >
                {activeStep.status === 'in_progress' && <Clock className="w-3.5 h-3.5 shrink-0" />}
                <span>{stageMessage || activeStep.detail}</span>
              </div>
            )}
          </div>

          {/* Full Sequential Checklist */}
          <ol className="space-y-2">
            {steps.map((step, index) => {
              const isCurrent = index === activeIdx;
              return (
                <li
                  key={step.id}
                  className={`flex items-center justify-between gap-3 px-3.5 py-2.5 rounded-xl border transition-all ${
                    isCurrent
                      ? 'bg-slate-50 border-slate-300 shadow-2xs'
                      : step.status === 'completed'
                      ? 'bg-emerald-50/40 border-emerald-100'
                      : step.status === 'failed'
                      ? 'bg-rose-50/60 border-rose-200'
                      : 'bg-white border-slate-100 opacity-60'
                  }`}
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    {step.status === 'completed' && (
                      <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                    )}
                    {step.status === 'in_progress' && (
                      <Loader2 className="w-4 h-4 text-blue-600 animate-spin shrink-0" />
                    )}
                    {step.status === 'failed' && (
                      <XCircle className="w-4 h-4 text-rose-600 shrink-0" />
                    )}
                    {step.status === 'pending' && (
                      <Circle className="w-4 h-4 text-slate-300 shrink-0" />
                    )}
                    <span
                      className={`text-xs font-bold truncate ${
                        step.status === 'completed'
                          ? 'text-slate-800'
                          : isCurrent
                          ? 'text-blue-950'
                          : step.status === 'failed'
                          ? 'text-rose-900'
                          : 'text-slate-400'
                      }`}
                    >
                      {index + 1}. {step.title}
                    </span>
                  </div>

                  {step.detail && (
                    <span className="shrink-0 max-w-[45%] truncate text-[10px] font-mono px-2 py-0.5 rounded bg-slate-100 text-slate-700">
                      {step.detail}
                    </span>
                  )}
                </li>
              );
            })}
          </ol>
        </div>

        {/* Blocking Lock Footer */}
        <div className="bg-slate-50 border-t border-slate-200 px-6 py-3.5 flex items-center gap-2 text-[11px] font-medium text-slate-600">
          <Lock className="w-3.5 h-3.5 text-amber-600 shrink-0" />
          <span>
            Please do not refresh, go back, or close this window while your application moves to the next step.
          </span>
        </div>
      </div>
    </div>,
    document.body,
  );
}
