'use client';

import React, { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { FileText, CheckCircle2, Clock, Landmark, AlertCircle, FileCheck, XCircle, ArrowRight, ShieldCheck, ExternalLink, Loader2, ChevronDown, ChevronUp } from 'lucide-react';
import { calculateAprPercent, calculatePayrollLoanEmi } from '@dada/contracts';
import { apiRequest } from '@/lib/api';
import { formatINR, formatApplicationStatus } from '@/lib/utils';
import { SITE_CONFIG } from '@/lib/constants';
import {
  IncredLifecycleStepper,
  LifecycleStepModal,
  buildIncredStepsFromApplication,
  buildIncredStepsFromResult,
  type IncredLifecycleStep,
} from '@/components/incred/IncredLifecycleStepper';

const INCRED_STAGE_MESSAGES = [
  'Step 1/6: MintBridge application created & verified',
  'Step 2/6: Running InCred SHA-256 privacy-safe dedupe check...',
  'Step 3/6: Registering borrower profile & income with InCred...',
  'Step 4/6: Pulling bureau report & requesting offer...',
  'Step 5/6: Evaluating credit decision & generating personalized offer...',
  'Step 6/6: Preparing secure InCred SSO Web Journey handoff...',
];

const INACTIVE_STATUSES = new Set([
  'REJECTED',
  'REJECTED_BY_BORROWER',
  'CANCELLED',
  'CLOSED',
  'EXPIRED',
  'DISBURSED',
]);

export default function ApplicationsTrackerPage() {
  const [applications, setApplications] = useState<any[]>([]);
  const [expandedIds, setExpandedIds] = useState<Record<string, boolean>>({});
  const [loading, setLoading] = useState(true);
  const [actionLoading, setActionLoading] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [incredModalAppId, setIncredModalAppId] = useState<string | null>(null);
  const [incredPan, setIncredPan] = useState('');
  const [incredPincode, setIncredPincode] = useState('');
  const [incredConsent, setIncredConsent] = useState(false);

  // Full-screen sequential lifecycle modal state
  const [incredFlowActive, setIncredFlowActive] = useState(false);
  const [incredFlowAppNumber, setIncredFlowAppNumber] = useState<string | null>(null);
  const [incredTargetStep, setIncredTargetStep] = useState(1);
  const [incredDisplayedStep, setIncredDisplayedStep] = useState(1);
  const [incredAllDone, setIncredAllDone] = useState(false);
  const [incredLiveDetails, setIncredLiveDetails] = useState<{
    appRef?: string | null;
    customerId?: string | null;
    offerRequestId?: string | null;
    offerCount?: number;
  }>({});
  const [actionModal, setActionModal] = useState<{
    open: boolean;
    title: string;
    subtitle?: string;
    stageMessage?: string;
    steps: IncredLifecycleStep[];
  }>({ open: false, title: '', steps: [] });
  const isMountedRef = useRef(true);
  const displayedStepRef = useRef(1);

  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
    };
  }, []);

  useEffect(() => {
    displayedStepRef.current = incredDisplayedStep;
  }, [incredDisplayedStep]);

  useEffect(() => {
    if (!incredFlowActive) return;
    if (incredDisplayedStep < incredTargetStep) {
      const timer = setTimeout(() => {
        setIncredDisplayedStep((prev) => {
          const next = Math.min(prev + 1, incredTargetStep);
          displayedStepRef.current = next;
          return next;
        });
      }, 550);
      return () => clearTimeout(timer);
    }
  }, [incredFlowActive, incredDisplayedStep, incredTargetStep]);

  async function loadApps() {
    try {
      const res = await apiRequest('/loan-applications');
      const activeSorted = (res || [])
        .filter((app: any) => !INACTIVE_STATUSES.has(app.status))
        .sort(
          (a: any, b: any) =>
            new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime(),
        );
      setApplications(activeSorted);
      setExpandedIds((prev) => {
        // Keep existing user toggles; by default open only the most recent (top) application
        if (Object.keys(prev).length > 0) return prev;
        if (activeSorted.length > 0) {
          return { [activeSorted[0].id]: true };
        }
        return {};
      });
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  }

  const toggleExpand = (appId: string) => {
    setExpandedIds((prev) => ({ ...prev, [appId]: !prev[appId] }));
  };

  const allExpanded =
    applications.length > 0 && applications.every((app) => Boolean(expandedIds[app.id]));

  const toggleAll = () => {
    if (allExpanded) {
      setExpandedIds({});
    } else {
      const next: Record<string, boolean> = {};
      applications.forEach((app) => {
        next[app.id] = true;
      });
      setExpandedIds(next);
    }
  };

  useEffect(() => {
    loadApps();
  }, []);

  const handleTransition = async (appId: string, toStatus: string, remarks: string) => {
    const matchedApp = applications.find((a) => a.id === appId);
    const transitionSteps: Record<string, { title: string; subtitle: string; msg: string }> = {
      OFFER_ACCEPTED: {
        title: 'Key Fact Statement (KFS) Acceptance',
        subtitle: `Recording statutory KFS acceptance for ${matchedApp?.applicationNumber || 'application'}`,
        msg: 'Verifying sanctioned terms & advancing to Digital e-Sign...',
      },
      ESIGN_PENDING: {
        title: 'Aadhaar OTP e-Sign Execution',
        subtitle: `Initiating digital agreement e-Sign for ${matchedApp?.applicationNumber || 'application'}`,
        msg: 'Executing loan agreement & moving toward disbursement...',
      },
      CANCELLED: {
        title: 'Cancelling Loan Application',
        subtitle: `Updating lifecycle status for ${matchedApp?.applicationNumber || 'application'}`,
        msg: 'Closing application request cleanly...',
      },
    };
    const meta = transitionSteps[toStatus] || {
      title: `Advancing Lifecycle (${toStatus.replace(/_/g, ' ')})`,
      subtitle: matchedApp?.applicationNumber || 'Updating loan application',
      msg: 'Persisting next lifecycle step...',
    };

    setActionLoading(appId);
    setMessage(null);
    setErrorMsg(null);
    setActionModal({
      open: true,
      title: 'Advancing Loan Lifecycle',
      subtitle: meta.subtitle,
      stageMessage: meta.msg,
      steps: [
        {
          id: `transition-${toStatus}`,
          title: meta.title,
          subtitle: meta.subtitle,
          status: 'in_progress',
          detail: matchedApp?.applicationNumber,
        },
      ],
    });
    try {
      await apiRequest(`/loan-applications/${appId}/transition`, {
        method: 'POST',
        body: JSON.stringify({ toStatus, remarks }),
      });
      setActionModal((prev) => ({
        ...prev,
        stageMessage: `Lifecycle updated to ${toStatus.replace(/_/g, ' ')}.`,
        steps: prev.steps.map((s) => ({ ...s, status: 'completed' })),
      }));
      await new Promise((r) => setTimeout(r, 550));
      setMessage(`Application successfully transitioned to ${toStatus}.`);
      await loadApps();
    } catch (e: any) {
      setErrorMsg(e.message || 'Transition failed');
    } finally {
      setActionModal((prev) => ({ ...prev, open: false }));
      setActionLoading(null);
    }
  };

  const handleOpenIncredLoginLink = async (appId: string) => {
    const matchedApp = applications.find((a) => a.id === appId);
    setActionLoading(appId);
    setMessage(null);
    setErrorMsg(null);
    setActionModal({
      open: true,
      title: 'Launching InCred Web Journey',
      subtitle: `Application ${matchedApp?.applicationNumber || ''} • InCred PL_OMNI`,
      stageMessage: 'Authenticating with InCred & generating fresh 180s SSO session link...',
      steps: [
        {
          id: 'incred-sso-handoff',
          title: 'SSO Login Link & InCred Web Journey',
          subtitle: 'Generating encrypted handoff URL for InCred KYC, KFS e-Sign, e-NACH & disbursement.',
          status: 'in_progress',
          detail: matchedApp?.nbfcApplicationRef ? `Ref: ${matchedApp.nbfcApplicationRef}` : undefined,
        },
      ],
    });
    try {
      const res = await apiRequest<{ url?: string; ttlSeconds?: number; rejectReason?: string }>(
        `/nbfc/incred/applications/${appId}/login-link`,
      );
      if (res?.url) {
        setActionModal((prev) => ({
          ...prev,
          stageMessage: 'SSO session ready — opening InCred Web Journey...',
          steps: prev.steps.map((s) => ({
            ...s,
            status: 'completed',
            detail: `SSO ready (TTL: ${res.ttlSeconds || 1800}s)`,
          })),
        }));
        await new Promise((r) => setTimeout(r, 450));
        window.open(res.url, '_blank', 'noopener,noreferrer');
        setMessage('Opened fresh InCred Web Journey SSO link in a new tab.');
      } else {
        setErrorMsg(res?.rejectReason || 'InCred offer is still being generated. Please try again in a few seconds.');
      }
    } catch (e: any) {
      setErrorMsg(e.message || 'Unable to generate InCred SSO login link.');
    } finally {
      setActionModal((prev) => ({ ...prev, open: false }));
      setActionLoading(null);
    }
  };

  const handleSubmitToIncred = async (appId: string) => {
    setErrorMsg(null);
    setMessage(null);
    const cleanPan = incredPan.trim().toUpperCase();
    const cleanPincode = incredPincode.replace(/\D/g, '');
    if (!/^[A-Z]{5}[0-9]{4}[A-Z]$/.test(cleanPan)) {
      setErrorMsg('Please enter a valid 10-character PAN.');
      return;
    }
    if (!/^\d{6}$/.test(cleanPincode)) {
      setErrorMsg('Please enter a valid 6-digit PIN code.');
      return;
    }
    if (!incredConsent) {
      setErrorMsg('Please grant bureau pull consent to proceed.');
      return;
    }

    const matchedApp = applications.find((a) => a.id === appId);
    setActionLoading(appId);
    setIncredFlowAppNumber(matchedApp?.applicationNumber || null);
    setIncredLiveDetails({});
    setIncredAllDone(false);
    setIncredTargetStep(1);
    setIncredDisplayedStep(1);
    displayedStepRef.current = 1;
    setIncredFlowActive(true);

    try {
      await apiRequest(`/nbfc/incred/applications/${appId}/submit-async`, {
        method: 'POST',
        body: JSON.stringify({
          unmaskedPan: cleanPan,
          pincode: cleanPincode,
          bureauConsentGranted: true,
          bureauConsentAt: new Date().toISOString(),
        }),
      });
      setIncredModalAppId(null);
      setIncredPan('');
      setIncredPincode('');
      setIncredConsent(false);

      const startedAt = Date.now();
      const maxWaitMs = 90000;
      let finalOutcome: 'APPROVED' | 'REJECTED' | 'DEAD_LETTER' | 'TIMEOUT' = 'TIMEOUT';
      let finalReason = '';

      while (isMountedRef.current && Date.now() - startedAt < maxWaitMs) {
        const statusRes = await apiRequest<{
          status: string;
          nbfcApplicationRef?: string | null;
          nbfcCustomerId?: string | null;
          nbfcOfferRequestId?: string | null;
          offers?: any[];
          rejectionReason?: string | null;
          jobStatus?: string | null;
          jobError?: string | null;
        }>(`/nbfc/incred/applications/${appId}/status`);

        if (!isMountedRef.current) break;

        setIncredLiveDetails({
          appRef: statusRes.nbfcApplicationRef,
          customerId: statusRes.nbfcCustomerId,
          offerRequestId: statusRes.nbfcOfferRequestId,
          offerCount: statusRes.offers?.length || 0,
        });

        if (statusRes.nbfcOfferRequestId) {
          setIncredTargetStep((prev) => Math.max(prev, 4));
        } else if (statusRes.nbfcCustomerId) {
          setIncredTargetStep((prev) => Math.max(prev, 3));
        } else if (statusRes.jobStatus === 'PROCESSING') {
          setIncredTargetStep((prev) => Math.max(prev, 2));
        }

        if (statusRes.status === 'APPROVED') {
          setIncredTargetStep(5);
          let safety = 0;
          while (isMountedRef.current && displayedStepRef.current < 5 && safety < 16) {
            safety += 1;
            await new Promise((r) => setTimeout(r, 200));
          }
          setIncredAllDone(true);
          await new Promise((r) => setTimeout(r, 700));
          finalOutcome = 'APPROVED';
          break;
        }

        if (statusRes.status === 'REJECTED') {
          const rejectStep = statusRes.nbfcCustomerId ? 4 : 1;
          setIncredTargetStep(rejectStep);
          let safety = 0;
          while (isMountedRef.current && displayedStepRef.current < rejectStep && safety < 16) {
            safety += 1;
            await new Promise((r) => setTimeout(r, 200));
          }
          finalOutcome = 'REJECTED';
          finalReason = statusRes.rejectionReason || 'Application rejected by InCred.';
          break;
        }

        if (statusRes.jobStatus === 'DEAD_LETTER') {
          finalOutcome = 'DEAD_LETTER';
          finalReason = statusRes.jobError || 'InCred submission failed after retries.';
          break;
        }

        await new Promise((r) => setTimeout(r, 2500));
      }

      await loadApps();

      if (finalOutcome === 'APPROVED') {
        setMessage('InCred offer generated! Click "Continue on InCred Web Journey" to complete KYC & disbursement.');
      } else if (finalOutcome === 'REJECTED' || finalOutcome === 'DEAD_LETTER') {
        setErrorMsg(finalReason);
      } else {
        setMessage('Submitted to InCred. Offer generation is in progress — refresh in a few seconds.');
      }
    } catch (e: any) {
      setErrorMsg(e.message || 'InCred submission failed.');
    } finally {
      setIncredFlowActive(false);
      setIncredAllDone(false);
      setActionLoading(null);
    }
  };

  if (loading) return <div className="p-8 text-center text-sm font-semibold text-slate-500">Loading applications...</div>;

  return (
    <div className="max-w-4xl mx-auto space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div className="space-y-1.5">
          <h1 className="text-2xl font-extrabold text-dada-950">Active Loan Applications</h1>
          <p className="text-xs text-slate-500">
            Showing active in-progress applications (most recent first). Click Open / Close on any application to view details.
          </p>
        </div>
        {applications.length > 1 && (
          <button
            type="button"
            onClick={toggleAll}
            className="self-start sm:self-auto px-3 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 flex items-center gap-1.5 shadow-sm transition-all"
          >
            {allExpanded ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
            <span>{allExpanded ? 'Collapse All' : 'Expand All'}</span>
          </button>
        )}
      </div>

      {message && (
        <div className="p-4 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-900 text-xs flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
          <span>{message}</span>
        </div>
      )}

      {errorMsg && (
        <div className="p-4 rounded-xl bg-rose-50 border border-rose-200 text-rose-900 text-xs flex items-center gap-2">
          <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
          <span>{errorMsg}</span>
        </div>
      )}

      {applications.length === 0 ? (
        <div className="bg-white rounded-2xl border border-slate-200 p-12 text-center shadow-sm space-y-4">
          <div className="w-12 h-12 rounded-full bg-slate-100 text-slate-400 flex items-center justify-center mx-auto">
            <FileText className="w-6 h-6" />
          </div>
          <h3 className="text-lg font-bold text-dada-950">No Active Applications</h3>
          <p className="text-xs text-slate-500 max-w-md mx-auto">
            You don&apos;t have any active Earned Wage Access or Corporate Payroll Loan applications in progress right now.
          </p>
          <div className="flex items-center justify-center gap-3 pt-2">
            <Link
              href="/employee/ewa/apply"
              className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white font-bold rounded-xl text-xs"
            >
              Withdraw EWA
            </Link>
            <Link
              href="/employee/payroll-loan/apply"
              className="px-4 py-2 bg-dada-900 hover:bg-dada-800 text-white font-bold rounded-xl text-xs"
            >
              Apply Payroll Loan
            </Link>
          </div>
        </div>
      ) : (
        <div className="space-y-4">
          {applications.map((app, index) => {
            const isExpanded = Boolean(expandedIds[app.id]);
            const isDisbursed = app.status === 'DISBURSED';
            const isApproved =
              app.status === 'APPROVED' ||
              app.status === 'OFFER_ACCEPTED' ||
              app.status === 'ESIGN_PENDING' ||
              app.status === 'DISBURSEMENT_PENDING' ||
              isDisbursed;
            const isSent =
              app.status === 'SENT_TO_NBFC' ||
              app.status === 'NBFC_REVIEW_PENDING' ||
              isApproved;

            return (
              <div key={app.id} className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
                <div
                  onClick={() => toggleExpand(app.id)}
                  className={`p-5 md:px-6 flex flex-col md:flex-row md:items-center justify-between gap-4 cursor-pointer hover:bg-slate-50/70 transition-colors ${
                    isExpanded ? 'border-b border-slate-100' : ''
                  }`}
                >
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-extrabold text-base md:text-lg text-dada-950">{app.applicationNumber}</span>
                      <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-slate-100 text-slate-800">
                        {app.productType === 'EWA' ? 'Earned Wage Access' : 'Payroll Loan'}
                      </span>
                      {index === 0 && (
                        <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-emerald-100 text-emerald-800">
                          Most Recent
                        </span>
                      )}
                    </div>
                    <div className="text-xs text-slate-500 mt-1">
                      Submitted on: {new Date(app.createdAt).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' })} • Underwriter:{' '}
                      {app.nbfcPartner?.name || 'InCred Financial Services Ltd'}
                    </div>
                  </div>

                  <div className="flex items-center justify-between md:justify-end gap-4">
                    <div className="text-left md:text-right">
                      <div className="text-xl md:text-2xl font-extrabold text-dada-950">
                        {formatINR(app.requestedAmountPaise)}
                      </div>
                      <div
                        className={`text-xs font-bold mt-0.5 ${
                          app.status === 'DISBURSED' || app.status === 'APPROVED'
                            ? 'text-emerald-600'
                            : app.status === 'REJECTED' || app.status === 'CANCELLED'
                            ? 'text-rose-600'
                            : 'text-blue-600'
                        }`}
                      >
                        {formatApplicationStatus(app.status)}
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        toggleExpand(app.id);
                      }}
                      aria-expanded={isExpanded}
                      className="px-3 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-100 text-xs font-semibold text-slate-700 flex items-center gap-1 shrink-0 transition-all"
                    >
                      <span>{isExpanded ? 'Close' : 'Open'}</span>
                      {isExpanded ? (
                        <ChevronUp className="w-3.5 h-3.5" />
                      ) : (
                        <ChevronDown className="w-3.5 h-3.5" />
                      )}
                    </button>
                  </div>
                </div>

                {isExpanded && (
                <div className="p-6 md:p-8 space-y-6">

                {/* State Machine Stepper */}
                <div className="py-2">
                  <div className="grid grid-cols-4 gap-2 text-center text-xs">
                    <div className="space-y-2">
                      <div className="w-8 h-8 rounded-full bg-emerald-600 text-white flex items-center justify-center mx-auto font-bold text-xs">
                        ✓
                      </div>
                      <div className="font-bold text-slate-900">Submitted</div>
                    </div>
                    <div className="space-y-2">
                      <div
                        className={`w-8 h-8 rounded-full flex items-center justify-center mx-auto font-bold text-xs ${
                          isSent ? 'bg-emerald-600 text-white' : 'bg-slate-200 text-slate-500'
                        }`}
                      >
                        {isSent ? '✓' : '2'}
                      </div>
                      <div className="font-bold text-slate-900">Lender Review</div>
                    </div>
                    <div className="space-y-2">
                      <div
                        className={`w-8 h-8 rounded-full flex items-center justify-center mx-auto font-bold text-xs ${
                          isApproved ? 'bg-emerald-600 text-white' : 'bg-slate-200 text-slate-500'
                        }`}
                      >
                        {isApproved ? '✓' : '3'}
                      </div>
                      <div className="font-bold text-slate-900">Sanctioned</div>
                    </div>
                    <div className="space-y-2">
                      <div
                        className={`w-8 h-8 rounded-full flex items-center justify-center mx-auto font-bold text-xs ${
                          isDisbursed ? 'bg-emerald-600 text-white' : 'bg-slate-200 text-slate-500'
                        }`}
                      >
                        {isDisbursed ? '✓' : '4'}
                      </div>
                      <div className="font-bold text-slate-900">Disbursed</div>
                    </div>
                  </div>
                </div>

                {/* InCred Application Lifecycle (for all Payroll Loans) */}
                {app.productType === 'PAYROLL_LOAN' && (
                  <IncredLifecycleStepper
                    steps={buildIncredStepsFromApplication(app)}
                    title="InCred Application Lifecycle"
                    compact
                  />
                )}

                {/* InCred PL_OMNI Live Offer & SSO Handoff */}
                {app.productType === 'PAYROLL_LOAN' && app.nbfcCustomerId && app.nbfcApplicationRef && app.status !== 'REJECTED' && app.status !== 'DISBURSED' && (
                  <div className="p-5 rounded-xl bg-emerald-50/70 border border-emerald-200 space-y-3 text-xs">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                      <div className="flex items-center gap-2 font-bold text-emerald-950 text-sm">
                        <Landmark className="w-4 h-4 text-emerald-700" />
                        <span>InCred Financial Services (PL_OMNI)</span>
                      </div>
                      <span className="text-[11px] text-emerald-800 font-mono">
                        Ref: {app.nbfcApplicationRef}
                      </span>
                    </div>

                    {(() => {
                      let offers: any[] = [];
                      try {
                        offers = app.nbfcOfferJson ? JSON.parse(app.nbfcOfferJson) : [];
                      } catch {
                        offers = [];
                      }
                      if (!offers.length) {
                        return (
                          <p className="text-emerald-900 text-xs">
                            Application initiated with InCred. If your offer is ready, launch the secure InCred Web Journey below.
                          </p>
                        );
                      }
                      return (
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                          {offers.map((o: any, idx: number) => {
                            const offerAmountPaise = Number(o.LOAN_AMOUNT || 0) * 100;
                            const offerEmi = calculatePayrollLoanEmi({
                              principalPaise: offerAmountPaise > 0 ? offerAmountPaise : app.requestedAmountPaise,
                              annualInterestRatePercent: Number(o.LOAN_RATE || 0),
                              tenureMonths: Number(o.LOAN_MAX_TENURE || app.tenureMonths || 12),
                              processingFeePercent: Number(o.PROCESSING_FEE || 0),
                            });
                            return (
                              <div key={idx} className="p-3 bg-white rounded-lg border border-emerald-200 space-y-1">
                                <div className="text-[10px] font-bold text-emerald-700 uppercase">
                                  {app.nbfcPartner?.name || 'InCred Financial Services Ltd'} • {o.TYPE} OFFER
                                </div>
                                <div className="font-extrabold text-sm text-dada-950">
                                  Up to {formatINR(offerAmountPaise)}
                                </div>
                                <div className="text-[11px] text-slate-600">
                                  {o.LOAN_RATE}% p.a. • <strong className="text-emerald-700">APR {offerEmi.aprPercent}%</strong> • Max {o.LOAN_MAX_TENURE}m • {o.PROCESSING_FEE}% PF
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      );
                    })()}

                    <div className="pt-1">
                      <button
                        type="button"
                        onClick={() => handleOpenIncredLoginLink(app.id)}
                        disabled={actionLoading === app.id}
                        className="px-4 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white font-bold rounded-lg text-xs flex items-center gap-2 shadow-sm disabled:opacity-50"
                      >
                        {actionLoading === app.id ? (
                          <Loader2 className="w-4 h-4 animate-spin" />
                        ) : (
                          <ExternalLink className="w-4 h-4" />
                        )}
                        <span>Continue on InCred Web Journey (SSO)</span>
                      </button>
                    </div>
                  </div>
                )}

                {/* Resume InCred Submission if Payroll Loan was not yet sent to InCred */}
                {app.productType === 'PAYROLL_LOAN' && !app.nbfcCustomerId && app.status === 'SENT_TO_NBFC' && (
                  <div className="p-5 rounded-xl bg-slate-50 border border-slate-200 space-y-3 text-xs">
                    <div className="flex items-center justify-between">
                      <div className="font-bold text-dada-950 flex items-center gap-2">
                        <Landmark className="w-4 h-4 text-dada-900" />
                        <span>Get Instant Offer from InCred (Lender)</span>
                      </div>
                      {incredModalAppId !== app.id && (
                        <button
                          type="button"
                          onClick={() => setIncredModalAppId(app.id)}
                          className="px-3.5 py-2 bg-dada-900 hover:bg-dada-800 text-white font-bold rounded-lg text-xs"
                        >
                          Submit to InCred
                        </button>
                      )}
                    </div>

                    {incredModalAppId === app.id && (
                      <div className="space-y-3 pt-2 border-t border-slate-200">
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                          <input
                            type="text"
                            maxLength={10}
                            placeholder="PAN (e.g. ABCDE1234F)"
                            value={incredPan}
                            onChange={(e) => setIncredPan(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ''))}
                            className="p-2 rounded-lg border border-slate-300 text-xs font-mono uppercase bg-white"
                          />
                          <input
                            type="text"
                            maxLength={6}
                            inputMode="numeric"
                            placeholder="6-digit PIN Code (e.g. 400001)"
                            value={incredPincode}
                            onChange={(e) => setIncredPincode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                            className="p-2 rounded-lg border border-slate-300 text-xs font-mono bg-white"
                          />
                        </div>
                        <label className="flex items-start gap-2 text-[11px] text-slate-700 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={incredConsent}
                            onChange={(e) => setIncredConsent(e.target.checked)}
                            className="mt-0.5 h-3.5 w-3.5"
                          />
                          <span>
                            I authorize MintBridge (LSP) &amp; InCred Financial Services Ltd. to run dedupe and pull bureau checks.
                          </span>
                        </label>
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => handleSubmitToIncred(app.id)}
                            disabled={actionLoading === app.id || !incredConsent}
                            className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white font-bold rounded-lg text-xs flex items-center gap-1.5 disabled:opacity-50"
                          >
                            {actionLoading === app.id && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                            <span>{actionLoading === app.id ? 'Fetching Offer (~20s)...' : 'Confirm & Fetch Offer'}</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => setIncredModalAppId(null)}
                            className="px-3 py-2 bg-white border border-slate-300 text-slate-600 font-semibold rounded-lg text-xs"
                          >
                            Cancel
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                )}

                {/* Borrower Actions: KFS Acceptance & Cancellation */}
                {app.status === 'APPROVED' && (
                  <div className="p-5 rounded-xl bg-purple-50 border border-purple-200 space-y-4 text-xs">
                    <div className="flex items-center gap-2 text-purple-950 font-bold text-sm">
                      <FileCheck className="w-5 h-5 text-purple-600" />
                      <span>Statutory Key Fact Statement (KFS) Approved</span>
                    </div>
                    <p className="text-purple-800 text-xs">
                      Under RBI (Digital Lending) Directions, 2025, please review the Regulated Entity&apos;s Key Fact Statement (KFS) terms including APR and cooling-off period before proceeding to agreement execution:
                    </p>
                    {(() => {
                      const principalPaise = app.approvedAmountPaise || app.requestedAmountPaise;
                      const apr = calculateAprPercent({
                        principalPaise,
                        tenureMonths: app.tenureMonths || 1,
                        monthlyEmiPaise: app.monthlyEmiPaise || principalPaise,
                        processingFeePaise: app.processingFeePaise || 0,
                      });
                      return (
                        <div className="grid grid-cols-2 md:grid-cols-6 gap-3 p-3 bg-white rounded-lg border border-purple-200">
                          <div>
                            <span className="text-slate-400 text-[10px]">Sanctioned Amount:</span>
                            <div className="font-bold text-slate-900">{formatINR(principalPaise)}</div>
                          </div>
                          <div>
                            <span className="text-slate-400 text-[10px]">Interest Rate:</span>
                            <div className="font-bold text-slate-900">{app.interestRatePercent || 0}% p.a.</div>
                          </div>
                          <div>
                            <span className="text-slate-400 text-[10px]">Effective APR:</span>
                            <div className="font-extrabold text-emerald-700">{apr}% p.a.</div>
                          </div>
                          <div>
                            <span className="text-slate-400 text-[10px]">Processing Fee:</span>
                            <div className="font-bold text-slate-900">{formatINR(app.processingFeePaise || 0)}</div>
                          </div>
                          <div>
                            <span className="text-slate-400 text-[10px]">Tenure / EMI:</span>
                            <div className="font-bold text-slate-900">
                              {app.tenureMonths || 1}m • {formatINR(app.monthlyEmiPaise || principalPaise)}
                            </div>
                          </div>
                          <div>
                            <span className="text-slate-400 text-[10px]">Cooling-Off Period:</span>
                            <div className="font-bold text-emerald-700">{SITE_CONFIG.nbfcPartners[0].coolingOffDays} Business Days</div>
                          </div>
                        </div>
                      );
                    })()}
                    <div className="text-[11px] text-purple-900 flex flex-wrap items-center gap-3">
                      <span>Lender: <strong>{app.nbfcPartner?.name || SITE_CONFIG.nbfcPartners[0].name}</strong></span>
                      <a
                        href={SITE_CONFIG.nbfcPartners[0].website}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="underline text-indigo-700"
                      >
                        Lender Website
                      </a>
                      <a
                        href={SITE_CONFIG.rbiPortals.cms}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="underline text-indigo-700"
                      >
                        RBI CMS
                      </a>
                      <a
                        href={SITE_CONFIG.rbiPortals.sachet}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="underline text-indigo-700"
                      >
                        RBI Sachet
                      </a>
                    </div>

                    <div className="flex items-center gap-3 pt-1">
                      <button
                        onClick={() =>
                          handleTransition(app.id, 'OFFER_ACCEPTED', 'Borrower reviewed and accepted statutory Key Fact Statement (KFS)')
                        }
                        disabled={actionLoading === app.id}
                        className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white font-bold rounded-lg text-xs flex items-center gap-1.5 transition-all shadow"
                      >
                        <ShieldCheck className="w-4 h-4" />
                        <span>Accept KFS &amp; Proceed</span>
                      </button>
                      <button
                        onClick={() =>
                          handleTransition(app.id, 'CANCELLED', 'Borrower declined the sanctioned loan offer')
                        }
                        disabled={actionLoading === app.id}
                        className="px-4 py-2 bg-white border border-rose-200 hover:bg-rose-50 text-rose-700 font-bold rounded-lg text-xs flex items-center gap-1.5 transition-all"
                      >
                        <XCircle className="w-4 h-4 text-rose-600" />
                        <span>Decline Offer</span>
                      </button>
                    </div>
                  </div>
                )}

                {app.status === 'OFFER_ACCEPTED' && (
                  <div className="p-4 rounded-xl bg-blue-50 border border-blue-200 flex items-center justify-between text-xs">
                    <div>
                      <div className="font-bold text-blue-950">KFS Accepted • Ready for Digital e-Sign</div>
                      <div className="text-blue-700 text-[11px] mt-0.5">Proceed to execute agreement via Aadhaar OTP e-Sign.</div>
                    </div>
                    <button
                      onClick={() =>
                        handleTransition(app.id, 'ESIGN_PENDING', 'Borrower initiated Aadhaar OTP e-Sign agreement execution')
                      }
                      disabled={actionLoading === app.id}
                      className="px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white font-bold rounded-lg text-xs shadow flex items-center gap-1"
                    >
                      <span>Simulate e-Sign</span>
                      <ArrowRight className="w-3.5 h-3.5" />
                    </button>
                  </div>
                )}

                {app.status === 'SUBMITTED' && (
                  <div className="flex justify-end">
                    <button
                      onClick={() =>
                        handleTransition(app.id, 'CANCELLED', 'Borrower cancelled withdrawal request prior to underwrite')
                      }
                      disabled={actionLoading === app.id}
                      className="text-xs text-rose-600 hover:text-rose-700 font-semibold"
                    >
                      Cancel Application
                    </button>
                  </div>
                )}

                {/* Status History & Audit Notes */}
                <div className="bg-slate-50 p-4 rounded-xl border border-slate-200 text-xs space-y-2">
                  <div className="font-bold text-slate-800">Status History & Audit Trail:</div>
                  <div className="space-y-1.5 text-slate-600">
                    {app.statusHistory?.map((h: any, i: number) => (
                      <div key={i} className="flex items-start gap-2">
                        <span className="text-slate-400 font-mono">[{new Date(h.createdAt).toLocaleTimeString()}]</span>
                        <span className="font-semibold text-slate-800">{h.toStatus}:</span>
                        <span>{h.remarks}</span>
                      </div>
                    ))}
                  </div>
                </div>
                </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      <LifecycleStepModal
        open={incredFlowActive}
        title="InCred Loan Application Lifecycle"
        subtitle={
          incredFlowAppNumber
            ? `Application ${incredFlowAppNumber} • InCred Financial Services Ltd.`
            : 'Processing with InCred Financial Services Ltd.'
        }
        stageMessage={INCRED_STAGE_MESSAGES[incredDisplayedStep]}
        steps={buildIncredStepsFromResult({
          isSubmitting: true,
          activeStepIndex: incredDisplayedStep,
          allCompleted: incredAllDone,
          createdAppNumber: incredFlowAppNumber,
          liveDetails: incredLiveDetails,
        })}
      />

      <LifecycleStepModal
        open={actionModal.open && !incredFlowActive}
        title={actionModal.title}
        subtitle={actionModal.subtitle}
        stageMessage={actionModal.stageMessage}
        steps={actionModal.steps}
      />
    </div>
  );
}
