'use client';

import React from 'react';
import Link from 'next/link';
import {
  ShieldCheck,
  Building2,
  Users,
  ArrowRight,
  CheckCircle2,
  Landmark,
  Zap,
  RefreshCw,
  CreditCard,
  Layers,
  FileCheck2,
  Cpu,
} from 'lucide-react';
import { SITE_CONFIG } from '@/lib/constants';
import SalarySlipSimulator from '@/components/home/SalarySlipSimulator';

export default function HowItWorksPage() {
  const steps = [
    {
      num: '01',
      title: 'Corporate Onboarding',
      desc: 'Employees register effortlessly via the Employer Admin Dashboard or automated HRMS roster synchronization with zero manual paperwork.',
      badge: 'HRMS Sync / SFTP',
      icon: Building2,
    },
    {
      num: '02',
      title: 'Digital Application',
      desc: 'Once activated, employees calculate their eligible advance limit and apply in minutes via the Web portal or mobile interface.',
      badge: '< 2 Mins Paperless',
      icon: Zap,
    },
    {
      num: '03',
      title: 'Direct Escrow Disbursement',
      desc: 'Following automated verification and digital e-Sign of the Key Fact Statement, partner Lenders transfer funds directly to the employee’s salary bank account.',
      badge: 'Instant IMPS Escrow',
      icon: Landmark,
    },
    {
      num: '04',
      title: 'Net Salary Credit',
      desc: 'On monthly payday, the employer processes regular payroll and credits salary to the employee account net of scheduled EMI deductions.',
      badge: 'Payday Automation',
      icon: CreditCard,
    },
    {
      num: '05',
      title: 'Automated MIS & Reconciliation',
      desc: 'EMIs are reconciled automatically at source before payroll cutoff and remitted to the Lender escrow account—preventing overdue defaults.',
      badge: '100% Zero Default',
      icon: RefreshCw,
    },
  ];

  const hrmsPlatforms = [
    { name: 'SAP SuccessFactors', code: 'SAP' },
    { name: 'Workday', code: 'WD' },
    { name: 'Zoho People', code: 'ZH' },
    { name: 'PeopleWorks', code: 'PW' },
    { name: 'ADP Workforce', code: 'ADP' },
    { name: 'Darwinbox', code: 'DH' },
    { name: 'Keka HR', code: 'KK' },
    { name: 'greytHR', code: 'GH' },
  ];

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-16 space-y-20">
      {/* Header */}
      <div className="text-center max-w-3xl mx-auto space-y-4">
        <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-amber-50 border border-amber-200 text-amber-900 text-xs font-bold shadow-xs">
          <ShieldCheck className="w-4 h-4 text-amber-600" />
          <span>Tripartite Architecture • Zero Balance Sheet Holding</span>
        </div>
        <h1 className="text-3xl sm:text-4xl md:text-5xl font-extrabold text-dada-950 tracking-tight">
          How <span className="text-amber-700">MintBridge</span> Operates
        </h1>
        <p className="text-sm sm:text-base text-slate-600 leading-relaxed">
          A compliant, tripartite digital ecosystem connecting Corporate Employers, Employees, and Regulated Financial Institutions (Banks &amp; Lenders) under RBI Digital Lending Guidelines.
        </p>
      </div>

      {/* 5-STEP AUTOMATED OPERATIONAL WORKFLOW */}
      <div className="space-y-8">
        <div className="text-center max-w-2xl mx-auto space-y-2">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-emerald-50 text-emerald-900 text-xs font-bold border border-emerald-200">
            <Cpu className="w-3.5 h-3.5 text-emerald-600" />
            <span>End-to-End Operational Journey</span>
          </div>
          <h2 className="text-2xl sm:text-3xl font-extrabold text-dada-950">
            The 5-Step Automated Workflow
          </h2>
          <p className="text-xs sm:text-sm text-slate-600">
            From roster onboarding to direct loan credit and payroll deduction reconciliation.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-5 gap-4">
          {steps.map((st, idx) => {
            const Icon = st.icon;
            return (
              <div
                key={idx}
                className="bg-white rounded-2xl p-6 border border-slate-200 shadow-xs flex flex-col justify-between space-y-4 hover:border-amber-400 hover:shadow-md transition-all relative group"
              >
                <div className="space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="text-2xl font-black text-amber-600">{st.num}</span>
                    <div className="w-8 h-8 rounded-lg bg-amber-50 text-amber-700 flex items-center justify-center">
                      <Icon className="w-4 h-4" />
                    </div>
                  </div>
                  <h3 className="font-extrabold text-sm text-dada-950 leading-snug">{st.title}</h3>
                  <p className="text-[11px] text-slate-600 leading-relaxed">{st.desc}</p>
                </div>
                <div className="pt-3 border-t border-slate-100">
                  <span className="inline-block px-2 py-0.5 rounded-md bg-slate-100 text-slate-800 text-[10px] font-bold">
                    {st.badge}
                  </span>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* PLUG-AND-PLAY HRMS & PAYROLL INTEGRATION */}
      <div className="bg-slate-900 text-white rounded-3xl p-8 sm:p-12 border border-slate-800 space-y-8">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-6 border-b border-slate-800">
          <div>
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-amber-400/20 text-amber-300 text-xs font-bold border border-amber-400/30">
              <Layers className="w-3.5 h-3.5" />
              <span>Zero-Code Corporate Integrations</span>
            </div>
            <h3 className="text-2xl font-extrabold text-white mt-2">
              Plug-and-Play HRMS &amp; Payroll Integrations
            </h3>
            <p className="text-xs text-slate-400 mt-1 max-w-2xl">
              Pre-built backend connectors for India’s leading HRMS and payroll platforms—plus custom SFTP and API integrations deployed within days via a single company authorization.
            </p>
          </div>
          <div className="text-xs text-emerald-400 font-bold shrink-0">
            ✓ 100% Secure OAuth2 / API Sync
          </div>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 md:grid-cols-8 gap-3">
          {hrmsPlatforms.map((h, i) => (
            <div
              key={i}
              className="p-3.5 rounded-xl bg-slate-800/80 border border-slate-700 text-center hover:border-amber-400/80 transition-all group"
            >
              <div className="text-xs font-black text-amber-400 group-hover:scale-105 transition-transform">
                {h.code}
              </div>
              <div className="text-[11px] text-slate-300 font-semibold mt-1 truncate" title={h.name}>
                {h.name}
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* 3-STAKEHOLDER ARCHITECTURE */}
      <div className="space-y-6">
        <div className="text-center max-w-2xl mx-auto space-y-2">
          <h2 className="text-2xl sm:text-3xl font-extrabold text-dada-950">
            Built for Three Synchronized Stakeholders
          </h2>
          <p className="text-xs sm:text-sm text-slate-600">
            How MintBridge brings mutual value to employees, corporate employers, and institutional lenders.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-8">
          {/* Employee */}
          <div className="bg-white p-8 rounded-2xl border border-slate-200 shadow-xs space-y-5 flex flex-col justify-between hover:border-amber-400 transition-all">
            <div className="space-y-4">
              <div className="w-10 h-10 rounded-xl bg-amber-50 text-amber-800 flex items-center justify-center font-extrabold text-lg border border-amber-200">
                1
              </div>
              <h3 className="text-xl font-bold text-dada-950">For Employees</h3>
              <p className="text-xs text-slate-600 leading-relaxed">
                Access pre-approved credit directly through the employee self-service portal. Complete digital KYC with PAN and Aadhaar OTP, review your Key Fact Statement (KFS), accept Lender loan terms via digital e-Sign, and receive direct disbursement into your salary bank account within minutes.
              </p>
              <ul className="text-xs text-slate-700 space-y-1.5 pt-2">
                <li className="flex items-center gap-2">
                  <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                  <span>Instant loan calculation &amp; KFS</span>
                </li>
                <li className="flex items-center gap-2">
                  <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                  <span>100% paperless digital sanction</span>
                </li>
              </ul>
            </div>
            <Link
              href="/eligibility"
              className="inline-flex items-center gap-1.5 text-xs font-bold text-amber-700 hover:text-amber-800 pt-4 border-t border-slate-100"
            >
              <span>View Eligibility &amp; Documents</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </Link>
          </div>

          {/* HR */}
          <div className="bg-white p-8 rounded-2xl border border-slate-200 shadow-xs space-y-5 flex flex-col justify-between hover:border-slate-800 transition-all">
            <div className="space-y-4">
              <div className="w-10 h-10 rounded-xl bg-slate-900 text-white flex items-center justify-center font-extrabold text-lg">
                2
              </div>
              <h3 className="text-xl font-bold text-dada-950">For Corporate HR</h3>
              <p className="text-xs text-slate-600 leading-relaxed">
                Sync employee roster and monthly attendance via HRMS integrations or encrypted CSV. On payroll cutoff day, export the automated deduction batch, deduct loan installments from salary, and remit directly to the partner Lender escrow account with zero employer liability.
              </p>
              <ul className="text-xs text-slate-700 space-y-1.5 pt-2">
                <li className="flex items-center gap-2">
                  <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                  <span>Zero financial liability for employer</span>
                </li>
                <li className="flex items-center gap-2">
                  <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                  <span>Automated payroll reconciliation</span>
                </li>
              </ul>
            </div>
            <a
              href={`mailto:${SITE_CONFIG.supportEmail}`}
              className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-900 hover:text-amber-700 pt-4 border-t border-slate-100"
            >
              <span>Corporate HR Onboarding</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </a>
          </div>

          {/* NBFC */}
          <div className="bg-white p-8 rounded-2xl border border-slate-200 shadow-xs space-y-5 flex flex-col justify-between hover:border-emerald-400 transition-all">
            <div className="space-y-4">
              <div className="w-10 h-10 rounded-xl bg-emerald-50 text-emerald-800 flex items-center justify-center font-extrabold text-lg border border-emerald-200">
                3
              </div>
              <h3 className="text-xl font-bold text-dada-950">For Partner Lenders</h3>
              <p className="text-xs text-slate-600 leading-relaxed">
                Lending partners receive verified applications through standardized API abstractions. The Lender underwrites the borrower, issues the Key Fact Statement (KFS), directly disburses funds from its escrow account into the employee’s salary bank account, and receives reconciled payroll repayments.
              </p>
              <ul className="text-xs text-slate-700 space-y-1.5 pt-2">
                <li className="flex items-center gap-2">
                  <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                  <span>Escrow-to-salary direct disbursement</span>
                </li>
                <li className="flex items-center gap-2">
                  <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                  <span>Real-time webhook reconciliation</span>
                </li>
              </ul>
            </div>
            <a
              href={`mailto:${SITE_CONFIG.supportEmail}`}
              className="inline-flex items-center gap-1.5 text-xs font-bold text-emerald-800 hover:text-emerald-900 pt-4 border-t border-slate-100"
            >
              <span>Lender Partnership Desk</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </a>
          </div>
        </div>
      </div>

      {/* Interactive Payday Salary Slip Demonstration */}
      <div className="space-y-6 pt-4">
        <div className="text-center max-w-2xl mx-auto space-y-2">
          <span className="text-xs font-bold uppercase tracking-wider text-amber-700">
            Interactive Operational Proof
          </span>
          <h2 className="text-2xl sm:text-3xl font-extrabold text-dada-950">
            Inspect the Payday Salary Slip Reconciliation
          </h2>
          <p className="text-xs sm:text-sm text-slate-600">
            Simulate how mid-month advances reconcile smoothly on employee payslips before cutoff with zero employer working capital risk.
          </p>
        </div>
        <SalarySlipSimulator />
      </div>
    </div>
  );
}
