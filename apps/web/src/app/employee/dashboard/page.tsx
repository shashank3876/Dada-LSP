'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import {
  Zap,
  TrendingUp,
  CreditCard,
  Calendar,
  AlertCircle,
  ArrowRight,
  ShieldCheck,
  Clock,
  CheckCircle2,
  Lock,
} from 'lucide-react';
import { apiRequest } from '@/lib/api';
import { formatINR, formatApplicationStatus } from '@/lib/utils';

const TERMINAL_STATUSES = [
  'DISBURSED',
  'REJECTED',
  'REJECTED_BY_BORROWER',
  'CANCELLED',
  'FAILED',
  'CLOSED',
  'EXPIRED',
];

export default function EmployeeDashboard() {
  const [profile, setProfile] = useState<any>(null);
  const [ewaEligibility, setEwaEligibility] = useState<any>(null);
  const [plEligibility, setPlEligibility] = useState<any>(null);
  const [applications, setApplications] = useState<any[]>([]);
  const [kycSession, setKycSession] = useState<any>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    async function loadData() {
      try {
        const [me, ewa, pl, apps, kyc] = await Promise.all([
          apiRequest('/auth/me').catch(() => null),
          apiRequest('/eligibility/ewa').catch(() => null),
          apiRequest('/eligibility/payroll-loan').catch(() => null),
          apiRequest('/loan-applications').catch(() => []),
          apiRequest('/kyc/session').catch(() => null),
        ]);
        setProfile(me);
        setEwaEligibility(ewa);
        setPlEligibility(pl);
        setApplications(apps || []);
        setKycSession(kyc);
      } catch (e) {
        console.error(e);
      } finally {
        setLoading(false);
      }
    }
    loadData();
  }, []);

  if (loading) {
    return <div className="p-8 text-center text-sm font-semibold text-slate-500">Loading dashboard...</div>;
  }

  const activeInProgressApp =
    ewaEligibility?.activeInProgressApplication ||
    plEligibility?.activeInProgressApplication ||
    applications.find((app: any) => !TERMINAL_STATUSES.includes(app.status)) ||
    null;

  return (
    <div className="space-y-8 max-w-6xl">
      {/* Welcome & Employer Header */}
      <div className="bg-gradient-to-r from-dada-950 via-dada-900 to-dada-800 rounded-2xl p-6 md:p-8 text-white flex flex-col md:flex-row md:items-center justify-between gap-6 shadow-md">
        <div className="space-y-2">
          <div className="text-xs font-semibold text-emerald-400 uppercase tracking-wider">
            Verified Corporate Borrower
          </div>
          <h1 className="text-2xl md:text-3xl font-extrabold tracking-tight">
            Welcome back, {profile?.fullName || (profile?.employee ? `${profile.employee.firstName} ${profile.employee.lastName}` : 'Employee')}
          </h1>
          <p className="text-xs text-slate-300">
            Employer: <span className="font-semibold text-white">{profile?.organization?.name || 'Corporate Employer'}</span> • Employee Code:{' '}
            <span className="font-semibold text-white">{profile?.employee?.employeeCode || '—'}</span>
            {profile?.employee?.designation ? (
              <>
                {' '}• <span className="font-semibold text-white">{profile.employee.designation}</span>
              </>
            ) : null}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          {activeInProgressApp ? (
            <Link
              href="/employee/applications"
              className="px-4 py-2.5 bg-amber-400 hover:bg-amber-300 text-dada-950 font-bold rounded-xl text-xs transition-all flex items-center gap-1.5 shadow"
            >
              <Clock className="w-4 h-4" />
              <span>Track Active Application ({activeInProgressApp.applicationNumber}) →</span>
            </Link>
          ) : (
            <>
              <Link
                href="/employee/ewa/apply"
                className="px-4 py-2.5 bg-emerald-500 hover:bg-emerald-600 text-dada-950 font-bold rounded-xl text-xs transition-all flex items-center gap-1.5 shadow"
              >
                <Zap className="w-4 h-4" />
                <span>Withdraw EWA</span>
              </Link>
              <Link
                href="/employee/payroll-loan/apply?product=salary-advance"
                className="px-4 py-2.5 bg-amber-400/90 hover:bg-amber-400 text-dada-950 font-bold rounded-xl text-xs transition-all flex items-center gap-1.5 shadow"
              >
                <TrendingUp className="w-4 h-4" />
                <span>Salary Advance</span>
              </Link>
              <Link
                href="/employee/payroll-loan/apply?product=personal-loan"
                className="px-4 py-2.5 bg-white/10 hover:bg-white/20 text-white font-semibold rounded-xl text-xs transition-all border border-white/20 flex items-center gap-1.5"
              >
                <TrendingUp className="w-4 h-4 text-emerald-400" />
                <span>Personal Loan</span>
              </Link>
            </>
          )}
        </div>
      </div>

      {/* Single Active Loan Lock Banner */}
      {activeInProgressApp && (
        <div className="p-4 rounded-xl bg-amber-50 border border-amber-200 text-amber-950 text-xs flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-start sm:items-center gap-3">
            <Lock className="w-5 h-5 text-amber-700 shrink-0 mt-0.5 sm:mt-0" />
            <div>
              <span className="font-bold">Active Application In Progress ({activeInProgressApp.applicationNumber}): </span>
              You currently have an ongoing{' '}
              <span className="font-semibold">
                {activeInProgressApp.productType === 'EWA' ? 'EWA Advance' : 'Salary-Linked Loan'}
              </span>{' '}
              ({formatApplicationStatus(activeInProgressApp.status)}). Only one loan can be applied at a time — new applications unlock once this loan is passed/disbursed or closed.
            </div>
          </div>
          <Link
            href="/employee/applications"
            className="inline-flex items-center gap-1 font-bold text-amber-900 hover:text-amber-950 whitespace-nowrap shrink-0 underline underline-offset-2"
          >
            Track Application →
          </Link>
        </div>
      )}

      {/* Pending Digital KYC Callout */}
      {kycSession && kycSession.status !== 'KYC_VERIFIED' && kycSession.status !== 'KYC_COMPLETED' && (
        <div className="p-4 rounded-xl bg-amber-50 border border-amber-200 text-amber-950 text-xs flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-start sm:items-center gap-3">
            <ShieldCheck className="w-5 h-5 text-amber-700 shrink-0 mt-0.5 sm:mt-0" />
            <div>
              <span className="font-bold">Digital KYC Incomplete: </span>
              You skipped or haven&apos;t finished Digital KYC yet. Complete PAN, DigiLocker Aadhaar, Selfie, and
              Salary Bank verification to apply for loans.
            </div>
          </div>
          <Link
            href="/employee/kyc"
            className="inline-flex items-center gap-1 font-bold text-amber-900 hover:text-amber-950 whitespace-nowrap shrink-0 underline underline-offset-2"
          >
            Complete Digital KYC →
          </Link>
        </div>
      )}

      {/* HR Salary Deduction Undertaking Callout */}
      {profile && profile.salaryDeductionUndertakingAccepted === false && (
        <div className="p-4 rounded-xl bg-sky-50 border border-sky-200 text-sky-950 text-xs flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-start sm:items-center gap-3">
            <ShieldCheck className="w-5 h-5 text-sky-700 shrink-0 mt-0.5 sm:mt-0" />
            <div>
              <span className="font-bold">HR Salary Deduction Undertaking Pending: </span>
              Please review and electronically accept your employer payroll deduction authorization for EWA and
              Salary-Linked Loan repayments.
            </div>
          </div>
          <Link
            href="/employee/undertaking"
            className="inline-flex items-center gap-1 font-bold text-sky-900 hover:text-sky-950 whitespace-nowrap shrink-0 underline underline-offset-2"
          >
            Review &amp; Accept Undertaking →
          </Link>
        </div>
      )}

      {/* Notice Period Warning Alert if applicable */}
      {profile?.employee?.employmentStatus === 'NOTICE_PERIOD' && (
        <div className="p-4 rounded-xl bg-rose-50 border border-rose-200 text-rose-900 text-xs flex items-center gap-3">
          <AlertCircle className="w-5 h-5 text-rose-600 shrink-0" />
          <div>
            <span className="font-bold">Notice Period Policy Notice: </span>
            Employees currently serving notice period are not eligible for new EWA withdrawals or corporate loans in accordance with corporate risk guidelines.
          </div>
        </div>
      )}

      {/* HRMS-Synced Employee Profile Summary (Auto-Prefilled from Knit / Corporate HRMS) */}
      {profile?.employee && (() => {
        const emp = profile.employee;
        const latestSalary = emp.salaryRecords?.[0];
        const salaryBank = emp.bankAccounts?.find((b: any) => b.isSalaryAccount) || emp.bankAccounts?.[0];
        return (
          <div className="bg-white p-6 rounded-2xl border border-slate-200 shadow-sm space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-100">
              <div className="flex items-center gap-2">
                <ShieldCheck className="w-4 h-4 text-emerald-600" />
                <h2 className="text-sm font-extrabold text-dada-950">
                  Your HRMS-Synced Corporate Profile
                </h2>
              </div>
              <span className="text-[11px] font-bold px-2.5 py-0.5 rounded-full bg-emerald-50 text-emerald-800 border border-emerald-200">
                {emp.employmentStatus || 'CONFIRMED'}
              </span>
            </div>

            <div className="grid grid-cols-2 md:grid-cols-4 gap-4 text-xs">
              <div>
                <div className="text-[11px] text-slate-400">Official Email</div>
                <div className="font-semibold text-slate-800 truncate">{emp.officialEmail}</div>
              </div>
              <div>
                <div className="text-[11px] text-slate-400">Mobile Number</div>
                <div className="font-semibold text-slate-800">{emp.mobileNumber || '—'}</div>
              </div>
              <div>
                <div className="text-[11px] text-slate-400">Department &amp; Role</div>
                <div className="font-semibold text-slate-800">
                  {[emp.department, emp.designation].filter(Boolean).join(' • ') || '—'}
                </div>
              </div>
              <div>
                <div className="text-[11px] text-slate-400">Date of Joining</div>
                <div className="font-semibold text-slate-800">
                  {emp.dateOfJoining ? new Date(emp.dateOfJoining).toLocaleDateString('en-IN') : '—'}
                </div>
              </div>
              <div>
                <div className="text-[11px] text-slate-400">Date of Birth / Gender</div>
                <div className="font-semibold text-slate-800">
                  {emp.dateOfBirth || '—'}{emp.gender ? ` • ${emp.gender}` : ''}
                </div>
              </div>
              <div>
                <div className="text-[11px] text-slate-400">Residential PIN Code</div>
                <div className="font-semibold text-slate-800 font-mono">{emp.pincode || '—'}</div>
              </div>
              <div>
                <div className="text-[11px] text-slate-400">Latest Monthly Net Salary</div>
                <div className="font-bold text-emerald-700">
                  {latestSalary ? formatINR(latestSalary.monthlyNetPaise) : 'Pending HR sync'}
                </div>
              </div>
              <div>
                <div className="text-[11px] text-slate-400">Salary Bank Account</div>
                <div className="font-semibold text-slate-800 truncate">
                  {salaryBank ? `${salaryBank.bankName} (${salaryBank.ifscCode})` : 'Pending sync / KYC'}
                </div>
              </div>
            </div>
          </div>
        );
      })()}

      {/* KPI Cards */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        {/* EWA Available Limit Card */}
        <div className="bg-white p-6 rounded-2xl border border-slate-200 shadow-sm space-y-4">
          <div className="flex justify-between items-center">
            <span className="text-xs font-bold text-slate-500 uppercase tracking-wider">
              EWA (Earned Wage Access)
            </span>
            <div className="w-8 h-8 rounded-lg bg-emerald-100 text-emerald-800 flex items-center justify-center">
              <Zap className="w-4 h-4 text-emerald-600" />
            </div>
          </div>
          <div>
            <div className="text-3xl font-extrabold text-dada-950">
              {formatINR(ewaEligibility?.availableEwaPaise || 0)}
            </div>
            <div className="text-xs text-slate-500 mt-1">
              50% cap of {ewaEligibility?.attendance?.totalApprovedWorkedDays || 18} approved days worked
            </div>
          </div>
          <div className="pt-2 border-t border-slate-100 flex items-center justify-between text-xs">
            <span className="text-slate-500">Gross Earned: {formatINR(ewaEligibility?.grossEarnedWagePaise || 0)}</span>
            {activeInProgressApp ? (
              <Link href="/employee/applications" className="font-bold text-amber-700 hover:text-amber-800">
                Track Application →
              </Link>
            ) : (
              <Link href="/employee/ewa/apply" className="font-bold text-emerald-600 hover:text-emerald-700">
                Withdraw →
              </Link>
            )}
          </div>
        </div>

        {/* Payroll Loan Eligibility Card */}
        <div className="bg-white p-6 rounded-2xl border border-slate-200 shadow-sm space-y-4">
          <div className="flex justify-between items-center">
            <span className="text-xs font-bold text-slate-500 uppercase tracking-wider">
              Salary-Linked Loan Limit
            </span>
            <div className="w-8 h-8 rounded-lg bg-dada-100 text-dada-900 flex items-center justify-center">
              <TrendingUp className="w-4 h-4 text-dada-700" />
            </div>
          </div>
          <div>
            <div className="text-3xl font-extrabold text-dada-950">
              {formatINR(plEligibility?.maxLoanAmountPaise || 22500000)}
            </div>
            <div className="text-xs text-slate-500 mt-1">
              Up to 3x Net Salary • From 13% p.a.
            </div>
          </div>
          <div className="pt-2 border-t border-slate-100 flex items-center justify-between text-xs">
            <span className="text-slate-500">Max FOIR: 50%</span>
            {activeInProgressApp ? (
              <Link href="/employee/applications" className="font-bold text-amber-700 hover:text-amber-800">
                Track Application →
              </Link>
            ) : (
              <Link href="/employee/payroll-loan/apply" className="font-bold text-dada-700 hover:text-dada-900">
                Calculate EMI →
              </Link>
            )}
          </div>
        </div>

        {/* Upcoming Repayment Card */}
        <div className="bg-white p-6 rounded-2xl border border-slate-200 shadow-sm space-y-4">
          <div className="flex justify-between items-center">
            <span className="text-xs font-bold text-slate-500 uppercase tracking-wider">
              Upcoming Salary Deduction
            </span>
            <div className="w-8 h-8 rounded-lg bg-amber-100 text-amber-900 flex items-center justify-center">
              <Calendar className="w-4 h-4 text-amber-700" />
            </div>
          </div>
          <div>
            <div className="text-3xl font-extrabold text-dada-950">
              {formatINR(2000000)}
            </div>
            <div className="text-xs text-slate-500 mt-1">
              Due on salary day: 30 Nov 2026
            </div>
          </div>
          <div className="pt-2 border-t border-slate-100 flex items-center justify-between text-xs">
            <span className="text-slate-500">Auto-deducted by HR</span>
            <Link href="/employee/repayments" className="font-bold text-slate-700 hover:text-slate-900">
              View Schedule →
            </Link>
          </div>
        </div>
      </div>

      {/* Applications Activity Table */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
        <div className="p-6 border-b border-slate-200 flex items-center justify-between">
          <div>
            <h3 className="font-bold text-base text-dada-950">Recent Applications</h3>
            <p className="text-xs text-slate-500">Real-time status tracking with partner Lender underwriter.</p>
          </div>
          <Link
            href="/employee/applications"
            className="text-xs font-bold text-emerald-600 hover:text-emerald-700 flex items-center gap-1"
          >
            <span>View All</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </Link>
        </div>

        <div className="divide-y divide-slate-100">
          {applications.length > 0 ? (
            applications.map((app) => (
              <div key={app.id} className="p-6 flex flex-col md:flex-row md:items-center justify-between gap-4">
                <div className="space-y-1">
                  <div className="flex items-center gap-2">
                    <span className="font-bold text-sm text-dada-950">{app.applicationNumber}</span>
                    <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-slate-100 text-slate-700">
                      {app.productType}
                    </span>
                  </div>
                  <div className="text-xs text-slate-500">
                    Requested: <span className="font-semibold text-slate-800">{formatINR(app.requestedAmountPaise)}</span> • Partner Lender: InCred Finance
                  </div>
                </div>

                <div className="flex items-center gap-4">
                  <span
                    className={`text-xs font-bold px-2.5 py-1 rounded-full ${
                      app.status === 'DISBURSED'
                        ? 'bg-emerald-100 text-emerald-800'
                        : app.status === 'APPROVED'
                        ? 'bg-blue-100 text-blue-800'
                        : app.status === 'REJECTED'
                        ? 'bg-rose-100 text-rose-800'
                        : 'bg-amber-100 text-amber-800'
                    }`}
                  >
                    {formatApplicationStatus(app.status)}
                  </span>
                  <Link
                    href="/employee/applications"
                    className="text-xs font-semibold text-slate-600 hover:text-dada-900 border border-slate-200 px-3 py-1.5 rounded-lg"
                  >
                    View Stepper
                  </Link>
                </div>
              </div>
            ))
          ) : (
            <div className="p-8 text-center text-xs text-slate-500">No applications submitted yet.</div>
          )}
        </div>
      </div>
    </div>
  );
}
