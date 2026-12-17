'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  FileCheck2,
  CheckCircle2,
  ShieldCheck,
  Building2,
  Printer,
  ArrowRight,
  AlertCircle,
  Loader2,
  Lock,
} from 'lucide-react';
import { apiRequest } from '@/lib/api';

const UNDERTAKING_VERSION = 'v1.0';

export default function EmployeeUndertakingPage() {
  const router = useRouter();
  const [profile, setProfile] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [isOnboarding, setIsOnboarding] = useState(false);

  const [deductionChecked, setDeductionChecked] = useState(false);
  const [fnfChecked, setFnfChecked] = useState(false);
  const [signedName, setSignedName] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  useEffect(() => {
    if (typeof window !== 'undefined') {
      const params = new URLSearchParams(window.location.search);
      const fromQuery = params.get('onboarding') === '1';
      const fromStorage = sessionStorage.getItem('dada_post_reg_onboarding') === '1';
      if (fromQuery && !fromStorage) {
        sessionStorage.setItem('dada_post_reg_onboarding', '1');
        window.dispatchEvent(new Event('dada-onboarding-changed'));
      }
      setIsOnboarding(fromQuery || fromStorage);
    }

    async function loadProfile() {
      try {
        const me = await apiRequest('/auth/me');
        setProfile(me);
        const derivedName =
          me?.fullName ||
          (me?.employee ? `${me.employee.firstName || ''} ${me.employee.lastName || ''}`.trim() : '');
        if (derivedName) {
          setSignedName(derivedName);
        }
      } catch (err: any) {
        setError(err.message || 'Unable to load your employee profile.');
      } finally {
        setLoading(false);
      }
    }

    loadProfile();
  }, []);

  if (loading) {
    return (
      <div className="p-8 text-center text-sm font-semibold text-slate-500">
        Loading HR Salary Deduction Undertaking...
      </div>
    );
  }

  const employeeName =
    profile?.fullName ||
    (profile?.employee ? `${profile.employee.firstName} ${profile.employee.lastName}` : 'Employee');
  const employeeCode = profile?.employee?.employeeCode || '—';
  const officialEmail = profile?.employee?.officialEmail || profile?.email || '—';
  const designation = profile?.employee?.designation || 'Corporate Employee';
  const organizationName = profile?.organization?.name || 'Corporate Employer';
  const undertaking = profile?.salaryDeductionUndertaking;
  const isAccepted = Boolean(profile?.salaryDeductionUndertakingAccepted);
  const canSubmit = deductionChecked && fnfChecked && signedName.trim().length >= 2 && !submitting;

  const formattedDate = new Date().toLocaleDateString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });

  const handleAccept = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canSubmit) return;

    setSubmitting(true);
    setError(null);
    setSuccessMsg(null);

    try {
      const res = await apiRequest('/auth/salary-deduction-undertaking', {
        method: 'POST',
        body: JSON.stringify({
          accepted: true,
          signedName: signedName.trim(),
          consentVersion: UNDERTAKING_VERSION,
        }),
      });

      setProfile((prev: any) => ({
        ...prev,
        salaryDeductionUndertakingAccepted: true,
        salaryDeductionUndertaking: res.undertaking,
      }));
      setSuccessMsg(
        isOnboarding
          ? 'Undertaking accepted and recorded! Redirecting to Digital KYC verification...'
          : 'HR Salary Deduction Undertaking accepted and recorded successfully.',
      );

      if (isOnboarding) {
        if (typeof window !== 'undefined') {
          sessionStorage.setItem('dada_post_reg_onboarding', '1');
          window.dispatchEvent(new Event('dada-onboarding-changed'));
        }
        setTimeout(() => {
          router.push('/employee/kyc?onboarding=1');
        }, 1200);
      }
    } catch (err: any) {
      setError(err.message || 'Failed to record undertaking acceptance.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="max-w-4xl mx-auto space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-800 text-[11px] font-bold">
            <ShieldCheck className="w-3.5 h-3.5" />
            <span>Payroll Repayment Mandate • Version {UNDERTAKING_VERSION}</span>
          </div>
          <h1 className="text-2xl font-extrabold text-dada-950 tracking-tight">
            HR Salary Deduction Undertaking
          </h1>
          <p className="text-xs text-slate-500">
            Authorize your employer&apos;s HR &amp; Payroll team to deduct active Earned Wage Access (EWA) and
            Salary-Linked Loan dues directly toward Partner Lender repayment.
          </p>
        </div>

        <button
          type="button"
          onClick={() => window.print()}
          className="inline-flex items-center gap-2 px-4 py-2.5 bg-white border border-slate-200 hover:bg-slate-50 text-slate-700 font-semibold rounded-xl text-xs shadow-sm transition-colors print:hidden self-start"
        >
          <Printer className="w-4 h-4" />
          <span>Print / Save PDF</span>
        </button>
      </div>

      {/* Onboarding 3-Step Progress Stepper */}
      {(isOnboarding || !isAccepted) && (
        <div className="bg-white rounded-2xl border border-slate-200 p-4 sm:p-5 shadow-sm print:hidden">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="flex items-center gap-3 p-3 rounded-xl bg-emerald-50 border border-emerald-200">
              <div className="w-7 h-7 rounded-full bg-emerald-600 text-white flex items-center justify-center shrink-0">
                <CheckCircle2 className="w-4 h-4" />
              </div>
              <div className="min-w-0">
                <div className="text-[10px] font-bold uppercase tracking-wider text-emerald-700">Step 1</div>
                <div className="text-xs font-bold text-emerald-950 truncate">Account Registered</div>
              </div>
            </div>

            <div
              className={`flex items-center gap-3 p-3 rounded-xl border ${
                isAccepted
                  ? 'bg-emerald-50 border-emerald-200'
                  : 'bg-amber-50 border-amber-300 ring-2 ring-amber-200/60'
              }`}
            >
              <div
                className={`w-7 h-7 rounded-full flex items-center justify-center text-xs font-extrabold shrink-0 ${
                  isAccepted ? 'bg-emerald-600 text-white' : 'bg-amber-500 text-white'
                }`}
              >
                {isAccepted ? <CheckCircle2 className="w-4 h-4" /> : '2'}
              </div>
              <div className="min-w-0">
                <div
                  className={`text-[10px] font-bold uppercase tracking-wider ${
                    isAccepted ? 'text-emerald-700' : 'text-amber-700'
                  }`}
                >
                  Step 2
                </div>
                <div
                  className={`text-xs font-bold truncate ${
                    isAccepted ? 'text-emerald-950' : 'text-amber-950'
                  }`}
                >
                  HR Salary Deduction Undertaking
                </div>
              </div>
            </div>

            <div className="flex items-center gap-3 p-3 rounded-xl bg-slate-50 border border-slate-200">
              <div className="w-7 h-7 rounded-full bg-slate-200 text-slate-700 flex items-center justify-center text-xs font-extrabold shrink-0">
                3
              </div>
              <div className="min-w-0">
                <div className="text-[10px] font-bold uppercase tracking-wider text-slate-500">Step 3</div>
                <div className="text-xs font-bold text-slate-700 truncate">Digital KYC Verification</div>
              </div>
            </div>
          </div>
        </div>
      )}

      {error && (
        <div className="p-4 rounded-xl bg-rose-50 border border-rose-200 text-rose-900 text-xs flex items-center gap-2">
          <AlertCircle className="w-4 h-4 shrink-0 text-rose-600" />
          <span>{error}</span>
        </div>
      )}

      {successMsg && (
        <div className="p-4 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-900 text-xs flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-600" />
          <span>{successMsg}</span>
        </div>
      )}

      {/* Accepted Receipt Banner */}
      {isAccepted && (
        <div className="bg-emerald-50 border border-emerald-200 rounded-2xl p-5 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex items-start gap-3">
              <div className="w-10 h-10 rounded-full bg-emerald-600 text-white flex items-center justify-center shrink-0">
                <CheckCircle2 className="w-5 h-5" />
              </div>
              <div className="space-y-1">
                <h2 className="text-sm font-extrabold text-emerald-950">
                  HR Salary Deduction Undertaking Recorded &amp; Verified
                </h2>
                <p className="text-xs text-emerald-800">
                  Your payroll deduction authorization for {organizationName} is on file for all EWA advances
                  and Salary-Linked Loans.
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2 print:hidden shrink-0">
              <Link
                href={isOnboarding ? '/employee/kyc?onboarding=1' : '/employee/kyc'}
                className="inline-flex items-center gap-1.5 px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white font-bold rounded-xl text-xs shadow-sm transition-colors"
              >
                <span>Proceed to Digital KYC</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </Link>
              {!isOnboarding && (
                <Link
                  href="/employee/dashboard"
                  className="inline-flex items-center gap-1.5 px-4 py-2 bg-white border border-emerald-300 hover:bg-emerald-100/60 text-emerald-900 font-bold rounded-xl text-xs transition-colors"
                >
                  <span>Go to Dashboard</span>
                </Link>
              )}
            </div>
          </div>

          {undertaking && (
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-3 border-t border-emerald-200/80 text-xs">
              <div>
                <div className="text-[10px] font-bold uppercase text-emerald-700">Reference ID</div>
                <div className="font-mono font-semibold text-emerald-950 truncate">{undertaking.id}</div>
              </div>
              <div>
                <div className="text-[10px] font-bold uppercase text-emerald-700">Version</div>
                <div className="font-semibold text-emerald-950">{undertaking.consentVersion || UNDERTAKING_VERSION}</div>
              </div>
              <div>
                <div className="text-[10px] font-bold uppercase text-emerald-700">Signed Timestamp</div>
                <div className="font-semibold text-emerald-950">
                  {undertaking.timestamp
                    ? new Date(undertaking.timestamp).toLocaleString('en-IN', {
                        dateStyle: 'medium',
                        timeStyle: 'short',
                      })
                    : formattedDate}
                </div>
              </div>
              <div>
                <div className="text-[10px] font-bold uppercase text-emerald-700">Recorded IP Address</div>
                <div className="font-mono font-semibold text-emerald-950">{undertaking.ipAddress || '—'}</div>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Printable Formal Undertaking Document */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
        <div className="bg-gradient-to-r from-dada-950 via-dada-900 to-dada-800 px-6 py-5 text-white flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-white/10 border border-white/20 flex items-center justify-center shrink-0">
              <FileCheck2 className="w-5 h-5 text-emerald-400" />
            </div>
            <div>
              <div className="text-[10px] font-bold uppercase tracking-wider text-emerald-400">
                Formal Payroll Authorization Document
              </div>
              <h2 className="text-base font-extrabold">
                Irrevocable Employee Undertaking &amp; Authorization for HR Salary Deduction
              </h2>
            </div>
          </div>
          <div className="text-xs text-slate-300 sm:text-right">
            <div>Version: {UNDERTAKING_VERSION}</div>
            <div>Date: {formattedDate}</div>
          </div>
        </div>

        {/* Dynamic Party Metadata */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 px-6 py-4 bg-slate-50 border-b border-slate-200 text-xs">
          <div>
            <div className="text-[10px] font-bold uppercase text-slate-400">Employee &amp; Code</div>
            <div className="font-bold text-dada-950 mt-0.5">{employeeName}</div>
            <div className="text-slate-600">
              Code: <span className="font-mono font-semibold">{employeeCode}</span> • {designation}
            </div>
            <div className="text-slate-500 truncate">{officialEmail}</div>
          </div>
          <div>
            <div className="text-[10px] font-bold uppercase text-slate-400">Employer (Payroll Deductor)</div>
            <div className="font-bold text-dada-950 mt-0.5 flex items-center gap-1.5">
              <Building2 className="w-3.5 h-3.5 text-slate-500 shrink-0" />
              <span>{organizationName}</span>
            </div>
            <div className="text-slate-500 mt-0.5">Authorized HR &amp; Payroll Processing Team</div>
          </div>
          <div>
            <div className="text-[10px] font-bold uppercase text-slate-400">LSP &amp; Partner Lender</div>
            <div className="font-bold text-dada-950 mt-0.5">MintBridge (Dada Advisory Services LLP)</div>
            <div className="text-slate-600">Partner Lender: InCred Financial Services Ltd.</div>
          </div>
        </div>

        {/* Formal Undertaking Clauses */}
        <div className="p-6 space-y-4 text-xs leading-relaxed text-slate-700">
          <p className="font-medium text-slate-800">
            I, <strong className="text-dada-950">{employeeName}</strong> (Employee Code:{' '}
            <strong className="font-mono text-dada-950">{employeeCode}</strong>), currently employed with{' '}
            <strong className="text-dada-950">{organizationName}</strong> (&ldquo;Employer&rdquo;), hereby
            voluntarily execute this undertaking in favour of my Employer,{' '}
            <strong className="text-dada-950">Dada Advisory Services LLP (MintBridge)</strong> acting as Lending
            Service Provider (LSP), and <strong className="text-dada-950">InCred Financial Services Ltd.</strong>{' '}
            (and any RBI-regulated Partner Lender sanctioning my credit facility):
          </p>

          <div className="space-y-3 bg-slate-50/80 border border-slate-200 rounded-xl p-4 sm:p-5">
            <div>
              <h3 className="font-bold text-dada-950">1. Payroll Deduction Authorization</h3>
              <p className="mt-0.5 text-slate-600">
                I explicitly authorize my Employer&apos;s Human Resources (HR) and Payroll departments to deduct from
                my monthly net salary / wages, on each applicable salary payout date, the exact Earned Wage Access
                (EWA) withdrawal amounts, applicable convenience fees, and scheduled Salary-Linked Loan EMIs or
                overdue charges confirmed under my Key Fact Statement (KFS) and Loan Agreement.
              </p>
            </div>

            <div>
              <h3 className="font-bold text-dada-950">2. Direct Lender Escrow Remittance (Zero LSP Custody)</h3>
              <p className="mt-0.5 text-slate-600">
                I acknowledge that all amounts deducted from my salary by the Employer pursuant to this
                authorization shall be remitted directly by the Employer to the designated escrow / repayment bank
                account of the RBI-regulated Partner Lender (InCred Financial Services Ltd.) in compliance with the RBI
                Digital Lending Directions, and that MintBridge / Dada Advisory Services LLP never holds or pools
                repayment funds.
              </p>
            </div>

            <div>
              <h3 className="font-bold text-dada-950">3. Full &amp; Final (F&amp;F) Settlement Adjustment</h3>
              <p className="mt-0.5 text-slate-600">
                In the event of resignation, notice period, retirement, termination, or separation from service for
                any reason prior to full repayment, I irrevocably authorize my Employer to recover and adjust all
                outstanding EWA balances, principal, accrued interest, and dues against my Full &amp; Final (F&amp;F)
                settlement, leave encashment, or terminal benefits payable to me, and remit the same directly to the
                Partner Lender.
              </p>
            </div>

            <div>
              <h3 className="font-bold text-dada-950">4. Fallback Direct Repayment Liability</h3>
              <p className="mt-0.5 text-slate-600">
                I confirm that if my net payable salary in any cycle, or my Full &amp; Final settlement dues upon
                separation, are insufficient for any reason to cover the due amount, my personal repayment liability to
                the Partner Lender remains unconditional, and I shall honour the shortfall directly via e-NACH, UPI
                Autopay, or bank transfer.
              </p>
            </div>

            <div>
              <h3 className="font-bold text-dada-950">5. Irrevocability &amp; Electronic Execution</h3>
              <p className="mt-0.5 text-slate-600">
                This authorization shall remain irrevocable and binding until all EWA withdrawals, Salary-Linked Loan
                installments, and obligations availed through the MintBridge platform are repaid in full and closed
                with the Partner Lender. My electronic acceptance below is recorded with an immutable timestamp, IP
                address, and browser audit trail under the Information Technology Act, 2000.
              </p>
            </div>
          </div>

          {/* Acceptance Form (shown only when not yet accepted) */}
          {!isAccepted && (
            <form onSubmit={handleAccept} className="pt-2 space-y-4 print:hidden">
              <div className="space-y-2.5 bg-amber-50/70 border border-amber-200 rounded-xl p-4">
                <label className="flex items-start gap-2.5 cursor-pointer text-xs text-slate-800">
                  <input
                    type="checkbox"
                    checked={deductionChecked}
                    onChange={(e) => setDeductionChecked(e.target.checked)}
                    className="mt-0.5 h-4 w-4 rounded border-slate-300 text-emerald-600 focus:ring-emerald-500 shrink-0"
                  />
                  <span>
                    I irrevocably authorize <strong>{organizationName} (HR &amp; Payroll)</strong> to deduct EWA
                    advances and Salary-Linked Loan EMIs from my monthly net salary and remit them directly to the
                    Partner Lender&apos;s designated repayment account.
                  </span>
                </label>

                <label className="flex items-start gap-2.5 cursor-pointer text-xs text-slate-800">
                  <input
                    type="checkbox"
                    checked={fnfChecked}
                    onChange={(e) => setFnfChecked(e.target.checked)}
                    className="mt-0.5 h-4 w-4 rounded border-slate-300 text-emerald-600 focus:ring-emerald-500 shrink-0"
                  />
                  <span>
                    I authorize HR to adjust any unpaid balance from my <strong>Full &amp; Final (F&amp;F)</strong>{' '}
                    settlement upon separation and confirm my continued personal repayment responsibility if salary or
                    F&amp;F dues are insufficient.
                  </span>
                </label>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 items-end">
                <div>
                  <label className="block text-[11px] font-bold text-slate-700 uppercase tracking-wider mb-1.5">
                    Type Full Name to Electronically Sign
                  </label>
                  <input
                    type="text"
                    required
                    value={signedName}
                    onChange={(e) => setSignedName(e.target.value)}
                    placeholder={employeeName}
                    className="w-full px-3.5 py-2.5 border border-slate-300 rounded-xl text-xs font-semibold text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-500"
                  />
                </div>

                <button
                  type="submit"
                  disabled={!canSubmit}
                  className="w-full py-3 px-5 bg-emerald-600 hover:bg-emerald-700 text-white font-bold rounded-xl text-xs transition-all shadow-md flex items-center justify-center gap-2 disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  {submitting ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      <span>Recording Undertaking...</span>
                    </>
                  ) : (
                    <>
                      <Lock className="w-3.5 h-3.5" />
                      <span>Accept HR Salary Deduction Undertaking &amp; Continue</span>
                      <ArrowRight className="w-4 h-4" />
                    </>
                  )}
                </button>
              </div>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
