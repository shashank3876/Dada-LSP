'use client';

import React from 'react';
import Link from 'next/link';
import Image from 'next/image';
import {
  ShieldCheck,
  TrendingUp,
  Zap,
  Building2,
  Users,
  CheckCircle2,
  ArrowRight,
  Clock,
  Landmark,
  BadgePercent,
  FileCheck2,
  Lock,
  ChevronRight,
  HelpCircle,
  Award,
  Sparkles,
  Percent,
  FileText,
  CreditCard,
  PhoneCall,
  Mail,
  AlertCircle,
  RefreshCw,
  Download,
  Sliders,
  DollarSign,
  HeartHandshake,
} from 'lucide-react';

import SalarySlipSimulator from '@/components/home/SalarySlipSimulator';
import HrDashboardPreview from '@/components/home/HrDashboardPreview';

export default function HomePage() {
  return (
    <div className="space-y-24 pb-20">
      {/* 1. Hero Section with Dual-Audience CTAs, Trust Chips & Live Mockup */}
      <section className="relative overflow-hidden pt-12 md:pt-16 pb-20 bg-gradient-to-b from-amber-50/50 via-slate-50 to-white border-b border-slate-200">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-12 items-center">
            {/* Left Column: Headlines, Highlights & Dual CTAs */}
            <div className="lg:col-span-7 space-y-6 text-left">
              <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-amber-100/90 border border-amber-300 text-amber-950 text-xs font-bold shadow-xs">
                <ShieldCheck className="w-4 h-4 text-amber-700" />
                <span><span className="text-amber-700 font-extrabold">MintBridge</span> • A Digital Lending Platform by Dada Advisory Services LLP</span>
              </div>

              <h1 className="text-4xl md:text-5xl lg:text-6xl font-extrabold text-dada-950 tracking-tight leading-[1.15]">
                EWA, Salary Advance &amp; Personal Loans for Corporate&apos;s employee on <span className="text-amber-700">MintBridge</span>
              </h1>

              <p className="text-base md:text-lg text-slate-700 leading-relaxed max-w-2xl">
                <strong className="text-amber-700 font-extrabold">MintBridge</strong> is an enterprise financial wellness platform powered by <strong>Dada Advisory Services LLP</strong> (registered LSP). In partnership with RBI-regulated NBFCs <strong>ABC Finance Ltd</strong> and <strong>XYZ Finance Private Ltd</strong>, we deliver instant Earned Wage Access and low-cost credit with zero balance-sheet liability for employers.
              </p>

              {/* Quick Feature Chips */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-1 text-xs font-semibold text-slate-800">
                <div className="p-3 rounded-xl bg-white border border-slate-200 shadow-xs flex flex-col justify-center">
                  <span className="text-[10px] text-slate-500 uppercase tracking-wider">Interest Rate</span>
                  <span className="text-base font-extrabold text-amber-700">From 11.5%</span>
                  <span className="text-[10px] text-slate-500">Reducing p.a.</span>
                </div>
                <div className="p-3 rounded-xl bg-white border border-slate-200 shadow-xs flex flex-col justify-center">
                  <span className="text-[10px] text-slate-500 uppercase tracking-wider">Loan Tenure</span>
                  <span className="text-base font-extrabold text-slate-900">6 to 36</span>
                  <span className="text-[10px] text-slate-500">Months EMI</span>
                </div>
                <div className="p-3 rounded-xl bg-white border border-slate-200 shadow-xs flex flex-col justify-center">
                  <span className="text-[10px] text-slate-500 uppercase tracking-wider">Disbursement</span>
                  <span className="text-base font-extrabold text-emerald-700">&lt; 10 Mins</span>
                  <span className="text-[10px] text-slate-500">Direct IMPS to Salary A/C</span>
                </div>
                <div className="p-3 rounded-xl bg-white border border-slate-200 shadow-xs flex flex-col justify-center">
                  <span className="text-[10px] text-slate-500 uppercase tracking-wider">Employer Cost</span>
                  <span className="text-base font-extrabold text-slate-900">₹0 Cost</span>
                  <span className="text-[10px] text-slate-500">Zero Liability</span>
                </div>
              </div>

              {/* Dual-Audience Action Buttons (Inspired by SalaryCredits) */}
              <div className="flex flex-wrap items-center gap-4 pt-2">
                <Link
                  href="/login"
                  className="px-6 py-3.5 bg-slate-950 hover:bg-slate-900 text-white font-bold rounded-xl text-sm transition-all shadow-md flex items-center gap-2 border border-slate-800 group"
                >
                  <Lock className="w-4 h-4 text-emerald-400 group-hover:scale-110 transition-transform" />
                  <span>Sign In &amp; Check Eligibility</span>
                  <ArrowRight className="w-4 h-4 ml-1 group-hover:translate-x-1 transition-transform" />
                </Link>

                <Link
                  href="/contact"
                  className="px-6 py-3.5 bg-white hover:bg-slate-50 text-slate-800 font-bold rounded-xl text-sm transition-all border border-slate-300 shadow-xs flex items-center gap-2"
                >
                  <Building2 className="w-4 h-4 text-amber-600" />
                  <span>Book Corporate Demo</span>
                </Link>
              </div>

              {/* Trust Micro-Badges */}
              <div className="pt-2 flex flex-wrap items-center gap-3 text-xs font-semibold text-slate-600">
                <div className="flex items-center gap-1.5 bg-slate-100/80 px-3 py-1.5 rounded-lg border border-slate-200">
                  <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                  <span>5+ Years Industry Experience</span>
                </div>
                <div className="flex items-center gap-1.5 bg-slate-100/80 px-3 py-1.5 rounded-lg border border-slate-200">
                  <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                  <span>83% Positive Employee Rating</span>
                </div>
                <div className="flex items-center gap-1.5 bg-slate-100/80 px-3 py-1.5 rounded-lg border border-slate-200">
                  <CheckCircle2 className="w-3.5 h-3.5 text-amber-600 shrink-0" />
                  <span>Health, Protection &amp; Literacy Included</span>
                </div>
                <div className="flex items-center gap-1.5 bg-slate-100/80 px-3 py-1.5 rounded-lg border border-slate-200">
                  <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                  <span>0% Employer Cost &amp; Liability</span>
                </div>
              </div>
            </div>

            {/* Right Column: Corporate Employees Team Photography */}
            <div className="lg:col-span-5 relative flex justify-center items-center">
              <div className="relative w-full max-w-lg">
                <div className="relative rounded-3xl overflow-hidden shadow-2xl border-4 border-white bg-slate-100 aspect-[4/3] sm:aspect-[16/11]">
                  <Image
                    src="/images/corporate-team-meeting.jpg"
                    alt="Corporate Employees Collaborating on MintBridge"
                    width={800}
                    height={550}
                    className="object-cover w-full h-full"
                    priority
                  />
                  {/* Subtle Gradient Overlay */}
                  <div className="absolute inset-0 bg-gradient-to-t from-slate-950/70 via-slate-950/20 to-transparent" />

                  {/* Caption on Image */}
                  <div className="absolute bottom-4 left-4 right-4 text-white">
                    <div className="flex items-center gap-2">
                      <span className="w-2.5 h-2.5 rounded-full bg-emerald-400 animate-pulse" />
                      <span className="text-xs font-bold uppercase tracking-wider text-emerald-300">
                        Empowering India&apos;s Corporate Workforce
                      </span>
                    </div>
                    <p className="text-xs sm:text-sm font-semibold text-slate-200 mt-1">
                      Trusted by enterprise HR teams and thousands of corporate employees.
                    </p>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* 2. Enterprise-Grade Digital Lending Architecture (4-Stage Pipeline matching user architecture) */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="text-center max-w-3xl mx-auto mb-12 space-y-3">
          <div className="text-xs font-bold uppercase tracking-wider text-amber-700">
            End-To-End Infrastructure
          </div>
          <h2 className="text-3xl font-extrabold text-dada-950 tracking-tight">
            Our Recommended Platform Architecture for Corporate Lending
          </h2>
          <p className="text-sm text-slate-600">
            A battle-tested digital pipeline integrating corporate HRMS, automated KYC underwriting, and direct NBFC escrow disbursement.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
          {[
            {
              stage: 'Stage 1',
              title: 'Corporate Onboarding',
              step: 'HRMS Integration',
              software: 'Enterprise HRMS Sync',
              sub: 'Keka, Darwinbox, greytHR, Zoho + SFTP',
              desc: 'One-click automated employee sync and daily work attendance verification with full user consent.',
              icon: Building2,
              badgeColor: 'bg-blue-100 text-blue-900 border-blue-200',
            },
            {
              stage: 'Stage 2',
              title: 'Origination & KYC',
              step: 'Instant e-KYC & Underwriting',
              software: 'Digital LOS & Underwriting Engine',
              sub: 'PAN / Aadhaar DigiLocker + Bureau',
              desc: 'Zero-touch underwriting, real-time earned salary eligibility calculator, and transparent Key Fact Statement.',
              icon: ShieldCheck,
              badgeColor: 'bg-amber-100 text-amber-900 border-amber-200',
            },
            {
              stage: 'Stage 3',
              title: 'Lender Routing & Disbursal',
              step: 'Regulated Escrow Disbursal',
              software: 'ABC Finance & XYZ Finance LOS',
              sub: 'RBI-mandated Direct Disbursal',
              desc: 'Direct-to-bank IMPS transfer from registered NBFC escrow accounts directly to the employee salary bank account.',
              icon: Landmark,
              badgeColor: 'bg-emerald-100 text-emerald-900 border-emerald-200',
            },
            {
              stage: 'Stage 4',
              title: 'Monthly Carve-Out & MIS',
              step: 'Automated Settlement',
              software: 'MintBridge LSP Webhook + eNACH',
              sub: 'Digio / Setu / NPCI AutoPay Backup',
              desc: 'Seamless salary deduction carve-out before payroll cutoff, followed by automated UTR reconciliation.',
              icon: RefreshCw,
              badgeColor: 'bg-purple-100 text-purple-900 border-purple-200',
            },
          ].map((item, idx) => (
            <div
              key={idx}
              className="bg-white rounded-2xl p-6 border border-slate-200 shadow-xs hover:shadow-md transition-all flex flex-col justify-between space-y-4 group hover:border-amber-300"
            >
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-extrabold uppercase tracking-wider text-slate-500">
                    {item.stage}
                  </span>
                  <div className="p-2 rounded-xl bg-slate-50 group-hover:bg-amber-50 transition-colors">
                    <item.icon className="w-5 h-5 text-amber-600" />
                  </div>
                </div>

                <div>
                  <h3 className="font-bold text-base text-slate-900">{item.title}</h3>
                  <div className="text-xs font-semibold text-amber-700 mt-0.5">{item.step}</div>
                </div>

                <div className="pt-2 border-t border-slate-100">
                  <div className={`inline-block px-2.5 py-1 rounded-md text-[11px] font-bold border ${item.badgeColor}`}>
                    {item.software}
                  </div>
                  <div className="text-[10px] text-slate-500 mt-1 font-medium">{item.sub}</div>
                </div>

                <p className="text-xs text-slate-600 leading-relaxed pt-1">
                  {item.desc}
                </p>
              </div>

              <div className="pt-3 border-t border-slate-100 flex items-center gap-1 text-[11px] font-bold text-slate-700">
                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                <span>Fully Automated Rail</span>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* 3. "Self-Service Employee Utility Suite" (Quick Commands Grid from SalaryCredits) */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="bg-slate-900 rounded-3xl p-8 md:p-12 text-white border border-slate-800 shadow-xl space-y-10">
          <div className="max-w-2xl space-y-2">
            <div className="text-xs font-bold uppercase tracking-wider text-amber-400">
              Self-Service Employee Utility Suite
            </div>
            <h2 className="text-2xl md:text-3xl font-extrabold tracking-tight">
              Instant Financial Commands at Your Fingertips
            </h2>
            <p className="text-xs md:text-sm text-slate-400">
              Manage salary advances, emergency credit, repayments, and official documentation effortlessly through your verified employee self-service portal.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
            {[
              {
                title: 'Instant Salary Refill',
                desc: 'Withdraw accrued earned salary any day of the month. Disbursed directly to your salary account via IMPS in < 5 minutes.',
                tag: 'Earned Wage Access',
                icon: Zap,
                action: 'Refill Salary',
                href: '/login',
              },
              {
                title: 'Debt Consolidation & Credit',
                desc: 'Consolidate high-interest credit card debt into transparent corporate personal loans with EMIs spread across 6 to 36 months.',
                tag: 'Personal Loan',
                icon: CreditCard,
                action: 'Explore Loans',
                href: '/products',
              },
              {
                title: 'Single-Click Foreclosure',
                desc: 'Prepay or foreclose outstanding advances or loans anytime without hidden foreclosure fees or prepayment penalties.',
                tag: 'Zero Penalty',
                icon: Sliders,
                action: 'Manage Loans',
                href: '/login',
              },
              {
                title: 'Instant NOC & Statements',
                desc: 'Download digitally signed No Objection Certificates (NOC), repayment ledgers, and IT interest certificates instantly in PDF.',
                tag: 'Instant Certificate',
                icon: Download,
                action: 'Download Docs',
                href: '/login',
              },
            ].map((cmd, idx) => (
              <div
                key={idx}
                className="bg-slate-800/80 hover:bg-slate-800 rounded-2xl p-6 border border-slate-700 flex flex-col justify-between space-y-4 transition-all hover:border-amber-400/50"
              >
                <div className="space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="text-[10px] font-bold px-2.5 py-1 rounded-full bg-slate-700 text-amber-300">
                      {cmd.tag}
                    </span>
                    <cmd.icon className="w-5 h-5 text-amber-400" />
                  </div>
                  <h3 className="text-base font-bold text-white">{cmd.title}</h3>
                  <p className="text-xs text-slate-300 leading-relaxed">{cmd.desc}</p>
                </div>

                <Link
                  href={cmd.href}
                  className="inline-flex items-center gap-1.5 text-xs font-bold text-amber-400 hover:text-amber-300 pt-2 border-t border-slate-700/60"
                >
                  <span>{cmd.action}</span>
                  <ChevronRight className="w-3.5 h-3.5" />
                </Link>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* 3B. Interactive Payday Salary Slip Simulator */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <SalarySlipSimulator />
      </section>

      {/* 4. "Why Workplace Financial Wellness" ROI Section with Corporate Team Photo */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-12 items-center">
          {/* Left Column: Authentic Team Photography with Impact Metrics */}
          <div className="lg:col-span-6 relative">
            <div className="relative rounded-3xl overflow-hidden shadow-xl border-4 border-white bg-slate-100">
              <Image
                src="/images/team-collaboration.jpg"
                alt="Corporate Team Collaboration"
                width={600}
                height={400}
                className="object-cover w-full h-[380px]"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-slate-950/70 via-transparent to-transparent" />

              {/* Floating Stat Badge */}
              <div className="absolute bottom-5 left-5 right-5 bg-white/95 backdrop-blur-md rounded-2xl p-4 shadow-xl border border-slate-200">
                <div className="grid grid-cols-2 gap-4 divide-x divide-slate-200 text-center">
                  <div>
                    <div className="text-2xl font-black text-slate-900">1 in 3</div>
                    <div className="text-[11px] text-slate-500 font-medium leading-tight mt-0.5">
                      Indian corporate employees face mid-month liquidity crunches
                    </div>
                  </div>
                  <div>
                    <div className="text-2xl font-black text-emerald-600">+28%</div>
                    <div className="text-[11px] text-slate-500 font-medium leading-tight mt-0.5">
                      Retention boost for companies offering ethical EWA
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* Right Column: Employer Value Proposition */}
          <div className="lg:col-span-6 space-y-6">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-emerald-100 text-emerald-900 text-xs font-bold border border-emerald-300">
              <HeartHandshake className="w-3.5 h-3.5 text-emerald-700" />
              <span>Financial Wellness for Organizations</span>
            </div>

            <h2 className="text-3xl font-extrabold text-dada-950 tracking-tight leading-tight">
              Empower Your Workforce with Dignity &amp; Ethical Liquidity
            </h2>

            <p className="text-sm text-slate-600 leading-relaxed">
              Financial stress is the leading cause of employee distraction and unplanned turnover. <strong className="text-amber-700 font-bold">MintBridge</strong> integrates directly with your existing payroll systems to provide on-demand wages without touching company working capital or adding manual HR overhead.
            </p>

            <div className="space-y-3.5 pt-2">
              <div className="flex items-start gap-3 p-3.5 rounded-xl bg-slate-50 border border-slate-200">
                <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0 mt-0.5" />
                <div>
                  <h3 className="font-bold text-sm text-slate-900">0% Balance Sheet Liability</h3>
                  <p className="text-xs text-slate-600 mt-0.5">
                    All disbursements are financed directly by RBI-registered NBFC partners <strong>ABC Finance Ltd</strong> and <strong>XYZ Finance Private Ltd</strong>.
                  </p>
                </div>
              </div>

              <div className="flex items-start gap-3 p-3.5 rounded-xl bg-slate-50 border border-slate-200">
                <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0 mt-0.5" />
                <div>
                  <h3 className="font-bold text-sm text-slate-900">100% Automated Payroll Sync</h3>
                  <p className="text-xs text-slate-600 mt-0.5">
                    Pre-integrated with corporate HRMS suites (Darwinbox, Keka, greytHR, Zoho). Auto-deductions are reconciled automatically before payroll cutoff.
                  </p>
                </div>
              </div>

              <div className="flex items-start gap-3 p-3.5 rounded-xl bg-slate-50 border border-slate-200">
                <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0 mt-0.5" />
                <div>
                  <h3 className="font-bold text-sm text-slate-900">Zero Cost &amp; Zero Setup Fee</h3>
                  <p className="text-xs text-slate-600 mt-0.5">
                    Completely free for employers to onboard and operate. Live in less than 24 hours with dedicated enterprise support.
                  </p>
                </div>
              </div>
            </div>

            <div className="pt-2">
              <Link
                href="/contact"
                className="inline-flex items-center gap-2 px-6 py-3 bg-amber-600 hover:bg-amber-700 text-white font-bold rounded-xl text-sm transition-all shadow-md"
              >
                <Building2 className="w-4 h-4" />
                <span>Partner Your Organization Today</span>
                <ArrowRight className="w-4 h-4 ml-1" />
              </Link>
            </div>
          </div>
        </div>
      </section>

      {/* 4B. Live HR Admin Payroll Batch Reconciliation Console */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-6">
        <div className="text-center max-w-2xl mx-auto space-y-2">
          <span className="text-xs font-bold uppercase tracking-wider text-amber-700">
            Employer Control &amp; Visibility
          </span>
          <h2 className="text-2xl sm:text-3xl font-extrabold text-dada-950">
            Real-Time Payroll MIS &amp; Batch Reconciliation Console
          </h2>
          <p className="text-xs sm:text-sm text-slate-600">
            Inspect how the automated cutoff engine prepares one-click CSV export files for your existing payroll software with zero working capital exposure.
          </p>
        </div>
        <HrDashboardPreview />
      </section>

      {/* 5. Product Snapshot & Key Comparison Table */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="text-center max-w-3xl mx-auto mb-12 space-y-3">
          <div className="text-xs font-bold uppercase tracking-wider text-amber-700">
            Institutional Transparency
          </div>
          <h2 className="text-3xl font-extrabold text-dada-950 tracking-tight">
            Key Product Parameters &amp; Specifications
          </h2>
          <p className="text-sm text-slate-600">
            Compare our corporate financial solutions side-by-side with full regulatory fee disclosures.
          </p>
        </div>

        <div className="bg-white rounded-2xl border border-slate-200 overflow-x-auto shadow-xs">
          <table className="w-full text-left text-xs sm:text-sm border-collapse min-w-[700px]">
            <thead className="bg-slate-900 text-white border-b border-slate-800">
              <tr>
                <th className="py-4 px-6 font-bold w-1/4">Parameters</th>
                <th className="py-4 px-6 font-bold text-emerald-400 w-1/4">
                  <div className="text-[10px] text-slate-400 font-semibold uppercase">Product A</div>
                  <div>Instant EWA</div>
                </th>
                <th className="py-4 px-6 font-bold text-amber-400 w-1/4">
                  <div className="text-[10px] text-slate-400 font-semibold uppercase">Product B</div>
                  <div>Salary Advance Loan</div>
                </th>
                <th className="py-4 px-6 font-bold text-blue-400 w-1/4">
                  <div className="text-[10px] text-slate-400 font-semibold uppercase">Product C</div>
                  <div>Instant Personal Loan</div>
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-slate-700 text-xs">
              <tr>
                <td className="py-3 px-6 font-bold text-slate-900">Loan Ticket Size</td>
                <td className="py-3 px-6 font-extrabold text-slate-900">₹5,000 – ₹50,000</td>
                <td className="py-3 px-6 font-extrabold text-slate-900">₹20,000 – ₹1,00,000</td>
                <td className="py-3 px-6 font-extrabold text-slate-900">₹50,000 – ₹2,00,000</td>
              </tr>
              <tr>
                <td className="py-3 px-6 font-bold text-slate-900">Loan Capping</td>
                <td className="py-3 px-6 font-medium">50%–70% of accrued net salary</td>
                <td className="py-3 px-6 font-medium">Up to 2x monthly net salary</td>
                <td className="py-3 px-6 font-medium">Up to 3x monthly net salary</td>
              </tr>
              <tr>
                <td className="py-3 px-6 font-bold text-slate-900">Tenure &amp; Repayment</td>
                <td className="py-3 px-6">Up to 30 Days (Bullet recovery)</td>
                <td className="py-3 px-6">Up to 3 Months (EMIs)</td>
                <td className="py-3 px-6">3 to 10 Months (EMIs)</td>
              </tr>
              <tr>
                <td className="py-3 px-6 font-bold text-slate-900">Pricing / Interest</td>
                <td className="py-3 px-6 font-bold text-emerald-700">26% p.a.</td>
                <td className="py-3 px-6 font-bold text-amber-700">28% p.a. (reducing)</td>
                <td className="py-3 px-6 font-bold text-blue-700">24% – 30% p.a. (reducing)</td>
              </tr>
              <tr>
                <td className="py-3 px-6 font-bold text-slate-900">Processing Fee (PF)</td>
                <td className="py-3 px-6">Flat 3% upfront</td>
                <td className="py-3 px-6">Flat 4% upfront</td>
                <td className="py-3 px-6">Flat 4% upfront</td>
              </tr>
              <tr>
                <td className="py-3 px-6 font-bold text-slate-900">Disbursal Speed</td>
                <td className="py-3 px-6 font-bold text-emerald-700">Under 10 Minutes (24x7)</td>
                <td className="py-3 px-6 font-bold text-amber-700">Under 30 Minutes</td>
                <td className="py-3 px-6 font-bold text-blue-700">Under 2 Hours</td>
              </tr>
              <tr>
                <td className="py-3 px-6 font-bold text-slate-900">Repayment Mode</td>
                <td className="py-3 px-6">Payroll deduction / e-NACH</td>
                <td className="py-3 px-6">e-NACH / UPI AutoPay</td>
                <td className="py-3 px-6">e-NACH / UPI AutoPay</td>
              </tr>
              <tr>
                <td className="py-3 px-6 font-bold text-slate-900">Target Segment</td>
                <td className="py-3 px-6">Corporate salaried employees</td>
                <td className="py-3 px-6">Salaried employees (tie-up/direct)</td>
                <td className="py-3 px-6">Salaried &amp; self-employed</td>
              </tr>
            </tbody>
          </table>
        </div>
      </section>

      {/* 7. Eligibility & Documents Checklist */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
          {/* Eligibility Card */}
          <div className="bg-slate-50 p-8 rounded-2xl border border-slate-200 space-y-6">
            <div className="flex items-center gap-3">
              <div className="p-2.5 bg-amber-100 text-amber-800 rounded-xl">
                <CheckCircle2 className="w-6 h-6 text-amber-700" />
              </div>
              <div>
                <h3 className="text-xl font-extrabold text-dada-950">
                  Eligibility Criteria
                </h3>
                <p className="text-xs text-slate-600">Standard criteria for salaried employees</p>
              </div>
            </div>

            <ul className="space-y-3.5 text-xs sm:text-sm text-slate-700">
              <li className="flex items-start gap-3">
                <span className="w-5 h-5 rounded-full bg-emerald-100 text-emerald-800 font-bold flex items-center justify-center shrink-0 mt-0.5 text-xs">✓</span>
                <div>
                  <strong>Employment Type:</strong> Salaried employee confirmed with an active partner corporate employer.
                </div>
              </li>
              <li className="flex items-start gap-3">
                <span className="w-5 h-5 rounded-full bg-emerald-100 text-emerald-800 font-bold flex items-center justify-center shrink-0 mt-0.5 text-xs">✓</span>
                <div>
                  <strong>Age Requirement:</strong> Minimum 21 years up to 58 years at loan maturity.
                </div>
              </li>
              <li className="flex items-start gap-3">
                <span className="w-5 h-5 rounded-full bg-emerald-100 text-emerald-800 font-bold flex items-center justify-center shrink-0 mt-0.5 text-xs">✓</span>
                <div>
                  <strong>Minimum Net Monthly Income:</strong> ₹20,000 per month credited directly to bank account.
                </div>
              </li>
              <li className="flex items-start gap-3">
                <span className="w-5 h-5 rounded-full bg-emerald-100 text-emerald-800 font-bold flex items-center justify-center shrink-0 mt-0.5 text-xs">✓</span>
                <div>
                  <strong>Employment Tenure:</strong> Minimum 3 months with current employer (or confirmed probation completion).
                </div>
              </li>
            </ul>
          </div>

          {/* Documents Required Card */}
          <div className="bg-slate-50 p-8 rounded-2xl border border-slate-200 space-y-6">
            <div className="flex items-center gap-3">
              <div className="p-2.5 bg-emerald-100 text-emerald-800 rounded-xl">
                <FileText className="w-6 h-6 text-emerald-700" />
              </div>
              <div>
                <h3 className="text-xl font-extrabold text-dada-950">
                  Documents Required (100% Paperless)
                </h3>
                <p className="text-xs text-slate-600">Digital verification via DigiLocker &amp; e-KYC</p>
              </div>
            </div>

            <ul className="space-y-3.5 text-xs sm:text-sm text-slate-700">
              <li className="flex items-start gap-3">
                <span className="w-5 h-5 rounded-full bg-emerald-100 text-emerald-800 font-bold flex items-center justify-center shrink-0 mt-0.5 text-xs">✓</span>
                <div>
                  <strong>Identity Proof:</strong> PAN Card &amp; Aadhaar (verified via instant OTP through DigiLocker).
                </div>
              </li>
              <li className="flex items-start gap-3">
                <span className="w-5 h-5 rounded-full bg-emerald-100 text-emerald-800 font-bold flex items-center justify-center shrink-0 mt-0.5 text-xs">✓</span>
                <div>
                  <strong>Salary Verification:</strong> Automated corporate HRMS sync (Keka, Darwinbox) or last 3 months salary slips.
                </div>
              </li>
              <li className="flex items-start gap-3">
                <span className="w-5 h-5 rounded-full bg-emerald-100 text-emerald-800 font-bold flex items-center justify-center shrink-0 mt-0.5 text-xs">✓</span>
                <div>
                  <strong>Bank Account Proof:</strong> Last 3 months bank statements showing regular salary credits.
                </div>
              </li>
              <li className="flex items-start gap-3">
                <span className="w-5 h-5 rounded-full bg-emerald-100 text-emerald-800 font-bold flex items-center justify-center shrink-0 mt-0.5 text-xs">✓</span>
                <div>
                  <strong>Mandate Setup:</strong> Active Net Banking credentials or Debit Card to authenticate e-NACH auto-debit.
                </div>
              </li>
            </ul>
          </div>
        </div>
      </section>

      {/* 8. Institutional Support & Corporate Partnerships Banner */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="bg-gradient-to-r from-slate-900 via-slate-950 to-slate-900 text-white rounded-3xl p-8 md:p-12 border border-slate-800 shadow-xl grid grid-cols-1 lg:grid-cols-2 gap-8 items-center">
          <div className="space-y-4">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-amber-500/10 text-amber-400 text-xs font-bold border border-amber-500/30">
              <Building2 className="w-3.5 h-3.5" />
              <span>For Corporate Employers &amp; Enterprise HRs</span>
            </div>
            <h3 className="text-2xl md:text-3xl font-extrabold tracking-tight">
              Empower Your Workforce with Ethical Credit
            </h3>
            <p className="text-xs md:text-sm text-slate-400 leading-relaxed">
              Zero balance-sheet liability for employers. Pre-built API connectors for Darwinbox, Keka, greytHR, and SAP SuccessFactors. Reduce employee attrition and eliminate predatory payday loans. Partner NBFCs: <strong>ABC Finance Ltd</strong> and <strong>XYZ Finance Private Ltd</strong>.
            </p>
            <div className="pt-2 flex flex-wrap gap-4 text-xs font-semibold text-slate-300">
              <span className="flex items-center gap-1.5">
                <CheckCircle2 className="w-4 h-4 text-emerald-400" />
                <span>Zero Financial Liability</span>
              </span>
              <span className="flex items-center gap-1.5">
                <CheckCircle2 className="w-4 h-4 text-emerald-400" />
                <span>Automated Payroll Deductions</span>
              </span>
              <span className="flex items-center gap-1.5">
                <CheckCircle2 className="w-4 h-4 text-emerald-400" />
                <span>24-Hour Corporate Setup</span>
              </span>
            </div>
          </div>

          <div className="bg-slate-800/80 p-6 rounded-2xl border border-slate-700 space-y-4">
            <h4 className="font-bold text-sm text-white border-b border-slate-700 pb-2">
              Direct Contact &amp; Enterprise Support
            </h4>
            <div className="space-y-3 text-xs">
              <div className="flex items-center justify-between p-3 rounded-xl bg-slate-900 border border-slate-700/80">
                <div className="space-y-0.5">
                  <span className="text-[10px] text-slate-400 uppercase tracking-wider block">Corporate Partnerships:</span>
                  <a href="mailto:connect@dadaadvisoryservices.com" className="font-bold text-amber-400 hover:underline">
                    connect@dadaadvisoryservices.com
                  </a>
                </div>
                <Building2 className="w-4 h-4 text-amber-400" />
              </div>

              <div className="flex items-center justify-between p-3 rounded-xl bg-slate-900 border border-slate-700/80">
                <div className="space-y-0.5">
                  <span className="text-[10px] text-slate-400 uppercase tracking-wider block">Borrower &amp; Employee Support:</span>
                  <a href="mailto:support@dadaadvisoryservices.com" className="font-bold text-emerald-400 hover:underline">
                    support@dadaadvisoryservices.com
                  </a>
                </div>
                <Mail className="w-4 h-4 text-emerald-400" />
              </div>
            </div>
            <p className="text-[11px] text-slate-500 text-center">
              Customer Grievance Redressal SLA: Initial response within 24–48 business hours.
            </p>
          </div>
        </div>
      </section>
    </div>
  );
}
