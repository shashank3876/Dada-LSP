'use client';

import React from 'react';
import { CheckCircle2, Loader2, XCircle, Circle, Clock } from 'lucide-react';

export type LifecycleStepStatus = 'pending' | 'in_progress' | 'completed' | 'failed';

export interface IncredLifecycleStep {
  id: string;
  title: string;
  subtitle: string;
  apiTag: string;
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
  createdAppNumber?: string | null;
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
  const { isSubmitting, activeStepIndex = 0, createdAppNumber, incredResult } = params;

  const baseSteps: Array<{ id: string; title: string; subtitle: string; apiTag: string }> = [
    {
      id: 'apply',
      title: 'MintBridge Application Created',
      subtitle: 'Employer policy, salary cap & internal BRE eligibility verified',
      apiTag: 'POST /payroll-loans/apply',
    },
    {
      id: 'dedupe',
      title: 'InCred Privacy-Safe Dedupe Check',
      subtitle: 'SHA-256 hashed mobile & PAN checked for existing/recent loans',
      apiTag: 'POST /v3/digital-partner/dedupe-match',
    },
    {
      id: 'init',
      title: 'InCred Application Initiated',
      subtitle: 'Borrower profile, salary & pincode registered with partner NBFC',
      apiTag: 'POST /v3/digital-partner/application/init',
    },
    {
      id: 'offer_request',
      title: 'Equifax Bureau Pull & Offer Trigger',
      subtitle: 'Credit bureau report requested with explicit borrower consent',
      apiTag: 'POST /v3/digital-partner/offer/request',
    },
    {
      id: 'offer_status',
      title: 'Underwriting & Offer Generation',
      subtitle: 'Polling InCred decision engine until personalized offer settles',
      apiTag: 'POST /v3/digital-partner/offer/status',
    },
    {
      id: 'login_link',
      title: 'SSO Login Link & InCred Web Journey',
      subtitle: 'Secure handoff for InCred KYC, KFS e-Sign, mandate & disbursement',
      apiTag: 'GET /v3/digital-partner/application/login-link',
    },
  ];

  // Live animated state while request is in flight
  if (isSubmitting && !incredResult) {
    return baseSteps.map((step, idx) => ({
      ...step,
      status:
        idx < activeStepIndex
          ? 'completed'
          : idx === activeStepIndex
          ? 'in_progress'
          : 'pending',
      detail: idx === 0 && createdAppNumber ? `Ref: ${createdAppNumber}` : undefined,
    }));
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
      apiTag: 'POST /payroll-loans/apply',
      status: 'completed',
      detail: app.applicationNumber,
    },
    {
      id: 'dedupe',
      title: 'InCred Dedupe Check',
      subtitle: 'SHA-256 mobile & PAN verification',
      apiTag: 'dedupe-match',
      status: hasInit ? 'completed' : isRejected ? 'failed' : 'pending',
      detail: hasInit ? 'Passed' : isRejected ? app.rejectionReason : undefined,
    },
    {
      id: 'init',
      title: 'InCred Application Initiated',
      subtitle: 'Registered with InCred PL_OMNI',
      apiTag: 'application/init',
      status: hasInit ? 'completed' : 'pending',
      detail: hasInit ? `App: ${app.nbfcApplicationRef} • Cust: ${app.nbfcCustomerId}` : undefined,
    },
    {
      id: 'offer_request',
      title: 'Equifax Bureau Pull Requested',
      subtitle: 'Offer generation triggered',
      apiTag: 'offer/request',
      status: hasOfferReq || isApprovedOrBeyond ? 'completed' : hasInit ? 'in_progress' : 'pending',
      detail: hasOfferReq ? `Req: ${app.nbfcOfferRequestId}` : undefined,
    },
    {
      id: 'offer_status',
      title: 'Offer Decision',
      subtitle: 'Underwriting & pricing calculation',
      apiTag: 'offer/status',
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
      apiTag: 'login-link + webhooks',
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
  title = 'InCred PL_OMNI Backend API Lifecycle',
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
                  <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-white border border-slate-200 text-slate-500">
                    {step.apiTag}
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
