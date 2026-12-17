import React from 'react';
import Link from 'next/link';
import Image from 'next/image';
import {
  ShieldCheck,
  Building2,
  Users,
  CheckCircle2,
  ArrowRight,
  Landmark,
  Scale,
  Award,
  Lock,
  Phone,
  Mail,
  MapPin,
  Clock,
  Briefcase,
  FileText,
  BadgeCheck,
  HeartPulse,
  GraduationCap,
  TrendingUp,
  BarChart3,
  PieChart,
  Zap,
  AlertCircle,
  Sparkles,
  Laptop,
  Activity,
  Smile,
  ShieldAlert,
} from 'lucide-react';
import { SITE_CONFIG } from '@/lib/constants';
import { WhatsAppIcon } from '@/components/common/WhatsAppIcon';
import KfsDocumentViewer from '@/components/compliance/KfsDocumentViewer';

export const metadata = {
  title: 'About Us | MintBridge',
  description:
    'MintBridge, powered by Dada Advisory Services LLP, is a comprehensive B2B2C Employee Financial & Health Wellness Platform partnering with RBI-regulated Lenders to deliver Earned Wage Access, social security insurance, health wellness, and banker-led financial education to India’s workforce.',
};

export default function AboutPage() {
  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-14 space-y-20">
      {/* 1. HERO SECTION */}
      <div className="text-center max-w-4xl mx-auto space-y-5">
        <div className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full bg-amber-50 border border-amber-200 text-amber-900 text-xs font-bold shadow-xs">
          <ShieldCheck className="w-4 h-4 text-amber-600" />
          <span>MintBridge • A Digital Lending Platform by Dada Advisory Services LLP</span>
        </div>
        <h1 className="text-3xl sm:text-4xl md:text-5xl font-extrabold text-dada-950 tracking-tight leading-tight">
          Empowering India’s Organizations Through <span className="text-amber-700">Holistic Financial &amp; Workplace Wellness</span>
        </h1>
        <p className="text-sm sm:text-base text-slate-600 leading-relaxed max-w-3xl mx-auto">
          <strong>MintBridge</strong> is an enterprise <strong>B2B2C Financial Inclusion &amp; Wellness Platform</strong> developed and operated by <strong>Dada Advisory Services LLP</strong>. In institutional partnership with RBI-regulated Institutional Lenders, we eliminate workplace financial stress through instant earned wage access, flexible salary advances, health and nutrition consultations, and banker-led financial literacy—with zero cost and zero balance-sheet risk to employers.
        </p>

        {/* Real People & Workplace Trust Strip */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-4">
          <div className="relative h-48 sm:h-56 rounded-2xl overflow-hidden border border-slate-200 shadow-sm group">
            <Image
              src="/images/corporate-team-meeting.jpg"
              alt="Corporate leadership and HR teams partnering with MintBridge"
              fill
              className="object-cover group-hover:scale-105 transition-transform duration-500"
              priority
            />
            <div className="absolute inset-0 bg-gradient-to-t from-slate-950/75 via-slate-950/15 to-transparent" />
            <div className="absolute bottom-3 left-3.5 right-3.5 text-left">
              <div className="text-xs font-bold text-white">Enterprise HR Partnerships</div>
              <div className="text-[11px] text-slate-200">Zero-cost financial wellness for Indian teams</div>
            </div>
          </div>

          <div className="relative h-48 sm:h-56 rounded-2xl overflow-hidden border border-slate-200 shadow-sm group">
            <Image
              src="/images/stress-free-indian-workforce.jpg"
              alt="Relaxed Indian corporate colleagues smiling over coffee and laptops in a sunlit modern office"
              fill
              className="object-cover object-[center_25%] group-hover:scale-105 transition-transform duration-500"
            />
            <div className="absolute inset-0 bg-gradient-to-t from-slate-950/75 via-slate-950/15 to-transparent" />
            <div className="absolute bottom-3 left-3.5 right-3.5 text-left">
              <div className="text-xs font-bold text-white">Stress-Free Workforce</div>
              <div className="text-[11px] text-slate-200">Instant access to earned salary when life happens</div>
            </div>
          </div>

          <div className="relative h-48 sm:h-56 rounded-2xl overflow-hidden border border-slate-200 shadow-sm group">
            <Image
              src="/images/human-first-financial-advisory.jpg"
              alt="Senior Indian financial advisor guiding a salaried employee one-on-one with a notebook and tablet"
              fill
              className="object-cover object-[center_20%] group-hover:scale-105 transition-transform duration-500"
            />
            <div className="absolute inset-0 bg-gradient-to-t from-slate-950/75 via-slate-950/15 to-transparent" />
            <div className="absolute bottom-3 left-3.5 right-3.5 text-left">
              <div className="text-xs font-bold text-white">Human-First Advisory</div>
              <div className="text-[11px] text-slate-200">Backed by ex-bankers &amp; RBI-regulated Lenders</div>
            </div>
          </div>
        </div>

        {/* 4 Track Record Proof Points */}
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4 pt-6 text-left">
          <div className="p-4 rounded-2xl bg-white border border-slate-200 shadow-xs hover:border-amber-400 transition-all">
            <div className="text-2xl sm:text-3xl font-extrabold text-amber-700">5+ Years</div>
            <div className="text-xs font-bold text-slate-900 mt-1">Proven Industry Track Record</div>
            <div className="text-[11px] text-slate-500 mt-0.5">Delivering financial stability and security to corporate workforces.</div>
          </div>
          <div className="p-4 rounded-2xl bg-white border border-slate-200 shadow-xs hover:border-amber-400 transition-all">
            <div className="text-2xl sm:text-3xl font-extrabold text-emerald-700">83%</div>
            <div className="text-xs font-bold text-slate-900 mt-1">Positive User Experience</div>
            <div className="text-[11px] text-slate-500 mt-0.5">Employees report feeling significantly more financially secure and confident.</div>
          </div>
          <div className="p-4 rounded-2xl bg-white border border-slate-200 shadow-xs hover:border-amber-400 transition-all">
            <div className="text-2xl sm:text-3xl font-extrabold text-blue-700">₹0 Cost</div>
            <div className="text-xs font-bold text-slate-900 mt-1">Zero Employer Liability</div>
            <div className="text-[11px] text-slate-500 mt-0.5">No setup fees, no maintenance charges, and zero working capital lock-up.</div>
          </div>
          <div className="p-4 rounded-2xl bg-white border border-slate-200 shadow-xs hover:border-amber-400 transition-all">
            <div className="text-2xl sm:text-3xl font-extrabold text-purple-700">100%</div>
            <div className="text-xs font-bold text-slate-900 mt-1">Direct Lender Escrow</div>
            <div className="text-[11px] text-slate-500 mt-0.5">Funds disburse direct from RBI-regulated Lender accounts into salary accounts.</div>
          </div>
        </div>
      </div>

      {/* 2. CORPORATE OVERVIEW & MEDALLION EMBLEM */}
      <div className="bg-white rounded-3xl border border-slate-200 p-8 sm:p-12 shadow-sm grid grid-cols-1 lg:grid-cols-12 gap-10 items-center">
        <div className="lg:col-span-7 space-y-6">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-md bg-slate-100 text-slate-800 text-xs font-bold uppercase tracking-wider">
            <Building2 className="w-3.5 h-3.5 text-amber-600" />
            <span>Corporate Identity &amp; Standing</span>
          </div>
          <h2 className="text-2xl sm:text-3xl font-extrabold text-dada-950 leading-snug">
            Bridging Corporate Employers, Salaried Employees, and Institutional Lender Capital
          </h2>
          <p className="text-sm text-slate-600 leading-relaxed">
            MintBridge functions as the digital front-office and technology orchestration layer of <strong>Dada Advisory Services LLP</strong> (incorporated under the Limited Liability Partnership Act, LLPIN: <span className="font-semibold text-slate-900">{SITE_CONFIG.address.llpin}</span>). The platform operates strictly in adherence to the <strong>Reserve Bank of India Digital Lending Guidelines (RBI Circular: DOR.CRE.REC.66/21.04.048/2022-23)</strong>.
          </p>
          <p className="text-sm text-slate-600 leading-relaxed">
            By connecting directly with corporate HRMS suites (such as Keka, Darwinbox, Zoho, and GreytHR), MintBridge verifies real-time employee attendance and accrued wages, enabling partner Lenders to sanction instantaneous workplace credit without predatory interest rates or manual paperwork hurdles.
          </p>

          <div className="grid grid-cols-2 gap-4 pt-2">
            <div className="p-4 rounded-xl bg-slate-50 border border-slate-200">
              <div className="text-2xl font-extrabold text-emerald-700">Risk-Free</div>
              <div className="text-xs font-bold text-slate-700 mt-0.5">No Balance-Sheet Burden</div>
              <div className="text-[11px] text-slate-500 mt-1">Zero balance sheet lending; funds move direct from Lender to borrower.</div>
            </div>
            <div className="p-4 rounded-xl bg-slate-50 border border-slate-200">
              <div className="text-2xl font-extrabold text-amber-600">&lt; 10 Mins</div>
              <div className="text-xs font-bold text-slate-700 mt-0.5">Instant IMPS Liquidity</div>
              <div className="text-[11px] text-slate-500 mt-1">Automated underwriting via Account Aggregator and HRMS sync.</div>
            </div>
          </div>
        </div>

        {/* Right Medallion Emblem */}
        <div className="lg:col-span-5 flex flex-col items-center justify-center text-center p-8 rounded-2xl bg-gradient-to-b from-amber-50/50 via-white to-slate-50 border border-amber-200/80">
          <div className="relative w-36 h-36 rounded-full overflow-hidden border-4 border-amber-500 shadow-xl bg-amber-50 mb-5">
            <Image
              src="/logo.png"
              alt="MintBridge Medallion"
              fill
              className="object-cover"
              priority
            />
          </div>
          <div className="font-extrabold text-xl text-amber-700">MintBridge</div>
          <div className="text-xs font-semibold text-slate-600 mt-0.5">A Digital Lending Platform by Dada Advisory Services LLP</div>
          <div className="text-[11px] text-slate-500 mt-2 max-w-xs">
            Regulatory Ref: {SITE_CONFIG.address.regRef} • Mumbai, India
          </div>
          <div className="mt-5 pt-4 border-t border-slate-200 w-full flex items-center justify-center gap-2 text-xs font-bold text-emerald-700">
            <BadgeCheck className="w-4 h-4" />
            <span>Verified Regulated LSP Protocol</span>
          </div>
        </div>
      </div>

      {/* 3. MARKET OPPORTUNITY: INDIA VS. GLOBAL ADOPTION */}
      <div className="space-y-6">
        <div className="text-center max-w-3xl mx-auto space-y-2">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-blue-50 text-blue-900 border border-blue-200 text-xs font-bold">
            <TrendingUp className="w-4 h-4 text-blue-600" />
            <span>Market Context • India vs. Global Adoption</span>
          </div>
          <h2 className="text-2xl sm:text-3xl font-extrabold text-dada-950">
            The 95% Workplace Adoption Gap &amp; The Literacy Imperative
          </h2>
          <p className="text-xs sm:text-sm text-slate-600">
            Why corporate employee financial wellness is India&apos;s next strategic human capital differentiator.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
          {/* Adoption Gap Card */}
          <div className="bg-white rounded-3xl p-8 border border-slate-200 shadow-xs space-y-6 flex flex-col justify-between">
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold uppercase tracking-wider text-slate-500">Corporate Adoption Gap</span>
                <span className="px-2.5 py-1 rounded-full bg-red-50 text-red-700 text-xs font-extrabold border border-red-200">
                  95% Untapped in India
                </span>
              </div>
              <h3 className="text-xl font-extrabold text-dada-950">
                Only 5% of Indian Corporates Offer Structured Wellness
              </h3>
              <p className="text-xs text-slate-600 leading-relaxed">
                While over <strong>80% of global enterprises</strong> have adopted structured financial wellness and liquidity tools for their employees, <strong>95% of Indian corporates</strong> have yet to implement such programs, creating an urgent competitive advantage for early adopters.
              </p>

              {/* Visual Horizontal Comparison Bars */}
              <div className="space-y-3 pt-2">
                <div>
                  <div className="flex justify-between text-xs font-bold mb-1">
                    <span className="text-slate-700">India (With Financial Wellness)</span>
                    <span className="text-indigo-600 font-extrabold">5%</span>
                  </div>
                  <div className="w-full bg-slate-100 rounded-full h-3.5 overflow-hidden">
                    <div className="bg-indigo-600 h-3.5 rounded-full" style={{ width: '5%' }}></div>
                  </div>
                </div>

                <div>
                  <div className="flex justify-between text-xs font-bold mb-1">
                    <span className="text-slate-700">India (No Structured Program)</span>
                    <span className="text-slate-500 font-extrabold">95%</span>
                  </div>
                  <div className="w-full bg-slate-100 rounded-full h-3.5 overflow-hidden">
                    <div className="bg-slate-300 h-3.5 rounded-full" style={{ width: '95%' }}></div>
                  </div>
                </div>

                <div>
                  <div className="flex justify-between text-xs font-bold mb-1">
                    <span className="text-slate-700">Global Enterprises (With Wellness)</span>
                    <span className="text-emerald-600 font-extrabold">80%</span>
                  </div>
                  <div className="w-full bg-slate-100 rounded-full h-3.5 overflow-hidden">
                    <div className="bg-emerald-600 h-3.5 rounded-full" style={{ width: '80%' }}></div>
                  </div>
                </div>
              </div>
            </div>

            <div className="pt-4 border-t border-slate-100 text-xs text-slate-500 flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
              <span>Early-mover advantage in talent attraction, hiring, and retention.</span>
            </div>
          </div>

          {/* Literacy Imperative Card */}
          <div className="bg-white rounded-3xl p-8 border border-slate-200 shadow-xs space-y-6 flex flex-col justify-between">
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold uppercase tracking-wider text-slate-500">The Literacy Imperative</span>
                <span className="px-2.5 py-1 rounded-full bg-amber-50 text-amber-800 text-xs font-extrabold border border-amber-200">
                  IBEF National Data
                </span>
              </div>
              <h3 className="text-xl font-extrabold text-dada-950">
                Only 27.6% of India&apos;s Population is Financially Literate
              </h3>
              <p className="text-xs text-slate-600 leading-relaxed">
                According to official IBEF studies, <strong>over 72% of salaried and wage earners</strong> in India lack fundamental financial knowledge—leaving them highly vulnerable to unorganized money lenders, predatory payday credit apps, and compounding debt spirals.
              </p>

              {/* Circle Graphic Mockup */}
              <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200 flex items-center gap-5">
                <div className="relative w-20 h-20 rounded-full bg-slate-200 flex items-center justify-center shrink-0 border-4 border-indigo-600">
                  <div className="text-center">
                    <div className="text-sm font-extrabold text-slate-900 leading-none">27.6%</div>
                    <div className="text-[9px] text-slate-500 mt-0.5">Literate</div>
                  </div>
                </div>
                <div className="text-xs text-slate-600 space-y-1">
                  <div className="font-bold text-slate-900">Why Employers Must Intervene:</div>
                  <p className="text-[11px] leading-relaxed">
                    By combining <strong>safe liquidity</strong> with <strong>Ex-Banker educational masterclasses</strong>, MintBridge shields your workforce from predatory lenders and empowers informed household budgeting.
                  </p>
                </div>
              </div>
            </div>

            <div className="pt-4 border-t border-slate-100 text-xs text-slate-500 flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
              <span>Protects employees against digital fraud, loan sharks, and credit traps.</span>
            </div>
          </div>
        </div>
      </div>

      {/* 4. THE BUSINESS CASE: WHY FINANCIAL WELLNESS MATTERS */}
      <div className="bg-slate-950 text-white rounded-3xl p-8 sm:p-12 border border-slate-800 space-y-10">
        <div className="text-center max-w-3xl mx-auto space-y-3">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-amber-500/20 text-amber-300 border border-amber-500/30 text-xs font-bold">
            <BarChart3 className="w-4 h-4 text-amber-400" />
            <span>The Business Case • Return On Wellness (ROW)</span>
          </div>
          <h2 className="text-2xl sm:text-4xl font-extrabold tracking-tight text-white">
            The Hidden Cost of Employee Financial Stress
          </h2>
          <p className="text-xs sm:text-sm text-slate-400">
            53% of all employees experience chronic financial stress—making them 2x more likely to look for another job and costing companies hundreds of hours in lost output.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          <div className="p-6 rounded-2xl bg-slate-900/90 border border-slate-800 space-y-3 hover:border-amber-400/50 transition-all">
            <div className="text-3xl font-extrabold text-amber-400">156+ Hrs</div>
            <div className="text-sm font-bold text-white">Annual Productivity Loss</div>
            <p className="text-xs text-slate-400 leading-relaxed">
              Each financially stressed employee loses over 156 productive work hours annually (3+ hours per week) distracted by personal money anxiety on company time.
            </p>
          </div>

          <div className="p-6 rounded-2xl bg-slate-900/90 border border-slate-800 space-y-3 hover:border-amber-400/50 transition-all">
            <div className="text-3xl font-extrabold text-red-400">76%</div>
            <div className="text-sm font-bold text-white">High Employee Attrition</div>
            <p className="text-xs text-slate-400 leading-relaxed">
              76% of financially stressed employees report that they are actively likely to switch employers in search of better financial support and liquidity mechanisms.
            </p>
          </div>

          <div className="p-6 rounded-2xl bg-slate-900/90 border border-slate-800 space-y-3 hover:border-amber-400/50 transition-all">
            <div className="text-3xl font-extrabold text-purple-400">69%</div>
            <div className="text-sm font-bold text-white">Lower Employee Engagement</div>
            <p className="text-xs text-slate-400 leading-relaxed">
              Over two-thirds of financially stressed staff feel less valued at work, dampening team collaboration, daily morale, and client-facing output.
            </p>
          </div>

          <div className="p-6 rounded-2xl bg-slate-900/90 border border-slate-800 space-y-3 hover:border-amber-400/50 transition-all">
            <div className="text-3xl font-extrabold text-blue-400">64%</div>
            <div className="text-sm font-bold text-white">Millennial Workforce Strain</div>
            <p className="text-xs text-slate-400 leading-relaxed">
              64% of millennial employees report severe financial stress, directly threatening core mid-career talent retention and leadership succession.
            </p>
          </div>

          <div className="p-6 rounded-2xl bg-slate-900/90 border border-slate-800 space-y-3 hover:border-amber-400/50 transition-all">
            <div className="text-3xl font-extrabold text-emerald-400">53%</div>
            <div className="text-sm font-bold text-white">Eroded Employer Trust</div>
            <p className="text-xs text-slate-400 leading-relaxed">
              Over half of stressed staff feel less confident that their employer genuinely cares about their holistic well-being when emergency advances are inaccessible.
            </p>
          </div>

          <div className="p-6 rounded-2xl bg-slate-900/90 border border-slate-800 space-y-3 hover:border-amber-400/50 transition-all">
            <div className="text-3xl font-extrabold text-amber-400">Zero Strain</div>
            <div className="text-sm font-bold text-white">Restores HR Strategic Bandwidth</div>
            <p className="text-xs text-slate-400 leading-relaxed">
              Eliminating awkward manual salary advance requests allows HR to focus on strategic culture, employee growth, and business expansion.
            </p>
          </div>
        </div>
      </div>

      {/* 5. HOLISTIC EMPLOYEE WELLNESS SUITE (BEYOND LOANS) */}
      <div className="space-y-8">
        <div className="text-center max-w-3xl mx-auto space-y-3">
          <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-emerald-50 text-emerald-900 border border-emerald-200 text-xs font-bold">
            <Sparkles className="w-4 h-4 text-emerald-600" />
            <span>Value-Added Corporate Benefits • 100% Zero Cost for Employers</span>
          </div>
          <h2 className="text-2xl sm:text-4xl font-extrabold text-dada-950">
            Going Beyond Salary Loans: <span className="text-amber-700">Health, Protection &amp; Literacy Suite</span>
          </h2>
          <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
            Dada Advisory Services LLP complements digital lending with three institutional welfare pillars designed to safeguard employee health, protect families, and foster lifelong financial security.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-8">
          {/* Pillar 1: Health & Nutrition */}
          <div className="bg-white rounded-3xl p-8 border border-slate-200 shadow-sm space-y-5 flex flex-col justify-between hover:border-emerald-400 hover:shadow-md transition-all">
            <div className="space-y-4">
              <div className="w-12 h-12 rounded-2xl bg-emerald-50 text-emerald-700 flex items-center justify-center font-bold">
                <HeartPulse className="w-6 h-6" />
              </div>
              <span className="px-2.5 py-1 rounded-full bg-emerald-50 text-emerald-800 text-[11px] font-extrabold border border-emerald-200 uppercase tracking-wider inline-block">
                Pillar 1 • Tele-Health
              </span>
              <h3 className="text-xl font-extrabold text-dada-950">Health &amp; Nutrition Wellness</h3>
              <p className="text-xs text-slate-600 leading-relaxed">
                Proactive, personalized nutrition &amp; diet consultations tailored to modern employee lifestyles, corporate desk habits, and rotating shift schedules.
              </p>
              <ul className="text-xs text-slate-700 space-y-2 pt-2">
                <li className="flex items-start gap-2">
                  <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                  <span>Accessible tele-health Dietitian consultations without taking time off work.</span>
                </li>
                <li className="flex items-start gap-2">
                  <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                  <span>Personalized diet roadmaps designed to reduce sick-day absenteeism.</span>
                </li>
                <li className="flex items-start gap-2">
                  <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                  <span>Keeps workforce energized, mentally alert, and resilient against burnout.</span>
                </li>
              </ul>
            </div>
            <div className="pt-4 border-t border-slate-100 text-xs font-semibold text-emerald-700">
              100% Free Corporate Add-On
            </div>
          </div>

          {/* Pillar 2: Insurance Shield */}
          <div className="bg-white rounded-3xl p-8 border border-slate-200 shadow-sm space-y-5 flex flex-col justify-between hover:border-amber-400 hover:shadow-md transition-all">
            <div className="space-y-4">
              <div className="w-12 h-12 rounded-2xl bg-amber-50 text-amber-700 flex items-center justify-center font-bold">
                <ShieldCheck className="w-6 h-6" />
              </div>
              <span className="px-2.5 py-1 rounded-full bg-amber-50 text-amber-800 text-[11px] font-extrabold border border-amber-200 uppercase tracking-wider inline-block">
                Pillar 2 • Social Security
              </span>
              <h3 className="text-xl font-extrabold text-dada-950">₹4 Lakh PM Insurance Shield</h3>
              <p className="text-xs text-slate-600 leading-relaxed">
                Assisted activation of Government-backed social security insurance schemes, securing corporate and field workers’ families with ₹4 Lakh coverage at negligible annual cost.
              </p>
              <ul className="text-xs text-slate-700 space-y-2 pt-2">
                <li className="flex items-start gap-2">
                  <CheckCircle2 className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                  <span><strong>PMSBY:</strong> ₹2 Lakh Accidental Death &amp; Disability Cover @ ₹20/year.</span>
                </li>
                <li className="flex items-start gap-2">
                  <CheckCircle2 className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                  <span><strong>PMJJBY:</strong> ₹2 Lakh Term Life Cover @ ₹436/year.</span>
                </li>
                <li className="flex items-start gap-2">
                  <CheckCircle2 className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                  <span>Pre-filled digital bank consent declarations &amp; 1-click activation guidance with zero HR paperwork.</span>
                </li>
              </ul>
            </div>
            <div className="pt-4 border-t border-slate-100 text-xs font-semibold text-amber-700">
              Negligible Cost • Zero HR Paperwork
            </div>
          </div>

          {/* Pillar 3: Banker's Literacy */}
          <div className="bg-white rounded-3xl p-8 border border-slate-200 shadow-sm space-y-5 flex flex-col justify-between hover:border-blue-400 hover:shadow-md transition-all">
            <div className="space-y-4">
              <div className="w-12 h-12 rounded-2xl bg-blue-50 text-blue-700 flex items-center justify-center font-bold">
                <GraduationCap className="w-6 h-6" />
              </div>
              <span className="px-2.5 py-1 rounded-full bg-blue-50 text-blue-800 text-[11px] font-extrabold border border-blue-200 uppercase tracking-wider inline-block">
                Pillar 3 • Financial Education
              </span>
              <h3 className="text-xl font-extrabold text-dada-950">Banker&apos;s Financial Literacy</h3>
              <p className="text-xs text-slate-600 leading-relaxed">
                Monthly 30-minute interactive online masterclasses in Hindi &amp; English led personally by an experienced <strong>Ex-Banker</strong> to build lasting money management skills.
              </p>
              <ul className="text-xs text-slate-700 space-y-2 pt-2">
                <li className="flex items-start gap-2">
                  <CheckCircle2 className="w-4 h-4 text-blue-600 shrink-0 mt-0.5" />
                  <span>Practical guidance on UPI fraud prevention and digital cyber safety.</span>
                </li>
                <li className="flex items-start gap-2">
                  <CheckCircle2 className="w-4 h-4 text-blue-600 shrink-0 mt-0.5" />
                  <span>Household budgeting, emergency fund creation, and CIBIL score building.</span>
                </li>
                <li className="flex items-start gap-2">
                  <CheckCircle2 className="w-4 h-4 text-blue-600 shrink-0 mt-0.5" />
                  <span>Inculcates disciplined, safe borrowing habits rather than debt traps.</span>
                </li>
              </ul>
            </div>
            <div className="pt-4 border-t border-slate-100 text-xs font-semibold text-blue-700">
              Monthly Ex-Banker Masterclass
            </div>
          </div>
        </div>
      </div>

      {/* 6. DUAL-PLATFORM EXPERIENCE: HR & EMPLOYEES */}
      <div className="bg-slate-50 rounded-3xl border border-slate-200 p-8 sm:p-12 space-y-8">
        <div className="text-center max-w-2xl mx-auto space-y-2">
          <span className="text-xs font-bold uppercase tracking-wider text-slate-500">Platform Experience</span>
          <h2 className="text-2xl sm:text-3xl font-extrabold text-dada-950">
            Purpose-Built Portals for HR Leadership &amp; Salaried Employees
          </h2>
          <p className="text-xs sm:text-sm text-slate-600">
            Engineered for enterprise security, transparent oversight, and frictionless self-service on web and mobile.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
          {/* Employer Dashboard */}
          <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden shadow-xs">
            <div className="relative h-56 w-full">
              <Image
                src="/images/corporate-office-team.jpg"
                alt="Corporate HR and leadership team managing employee financial wellness dashboard"
                fill
                className="object-cover object-center"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-slate-950/65 via-transparent to-transparent" />
              <span className="absolute bottom-3 left-4 px-2.5 py-1 rounded-full bg-white/95 text-slate-900 text-[11px] font-bold shadow-xs">
                Built for HR &amp; Payroll Leaders
              </span>
            </div>
            <div className="p-7 space-y-4">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-purple-50 text-purple-700 flex items-center justify-center font-bold">
                  <Laptop className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="font-extrabold text-lg text-dada-950">Employer Admin Dashboard</h3>
                  <p className="text-xs text-slate-500">Complete governance &amp; real-time control</p>
                </div>
              </div>
              <ul className="text-xs text-slate-700 space-y-2.5 pt-2">
                <li className="flex items-start gap-2">
                  <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                  <span><strong>Roster Management:</strong> Bulk import employee rosters with automated role-based access controls.</span>
                </li>
                <li className="flex items-start gap-2">
                  <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                  <span><strong>Advance Tracking &amp; MIS:</strong> Filterable live statements and exportable payroll reconciliation reports.</span>
                </li>
                <li className="flex items-start gap-2">
                  <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                  <span><strong>Smart Account Mapping:</strong> Automated salary deduction carve-out before payroll cutoff for zero defaults.</span>
                </li>
                <li className="flex items-start gap-2">
                  <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                  <span><strong>Enterprise Security:</strong> Full audit logs, SOC2-aligned encryption, and strict data privacy.</span>
                </li>
              </ul>
            </div>
          </div>

          {/* Employee Self-Service Portal */}
          <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden shadow-xs">
            <div className="relative h-56 w-full">
              <Image
                src="/images/built-for-salaried-employees.jpg"
                alt="Salaried Indian corporate employees smiling at their desks while using the MintBridge mobile and web portal"
                fill
                className="object-cover object-[center_25%]"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-slate-950/65 via-transparent to-transparent" />
              <span className="absolute bottom-3 left-4 px-2.5 py-1 rounded-full bg-white/95 text-slate-900 text-[11px] font-bold shadow-xs">
                Built for Salaried Employees
              </span>
            </div>
            <div className="p-7 space-y-4">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-amber-50 text-amber-700 flex items-center justify-center font-bold">
                  <Zap className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="font-extrabold text-lg text-dada-950">Employee Web &amp; Mobile Portal</h3>
                  <p className="text-xs text-slate-500">Intuitive self-service putting liquidity at fingertips</p>
                </div>
              </div>
              <ul className="text-xs text-slate-700 space-y-2.5 pt-2">
                <li className="flex items-start gap-2">
                  <CheckCircle2 className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                  <span><strong>Unified Product Access:</strong> Apply for Earned Wage Access, Fast Pay, and Custom Advances in seconds.</span>
                </li>
                <li className="flex items-start gap-2">
                  <CheckCircle2 className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                  <span><strong>Self-Service Management:</strong> View accrued wages, track repayment schedules, or foreclose anytime.</span>
                </li>
                <li className="flex items-start gap-2">
                  <CheckCircle2 className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                  <span><strong>In-App DigiLocker KYC:</strong> Instant, paperless verification with zero manual branch visits.</span>
                </li>
                <li className="flex items-start gap-2">
                  <CheckCircle2 className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                  <span><strong>Financial Toolkit:</strong> Integrated CIBIL credit score checker, EMI calculator, and Financial Learning Center.</span>
                </li>
              </ul>
            </div>
          </div>
        </div>
      </div>

      {/* 7. REGULATED ENTITY (RE) LENDING PARTNERS */}
      <div className="space-y-6">
        <div className="text-center max-w-2xl mx-auto space-y-2">
          <h2 className="text-2xl sm:text-3xl font-extrabold text-dada-950">
            Our Regulated Entity (RE) Lending Partners
          </h2>
          <p className="text-xs sm:text-sm text-slate-600">
            All credit facilities, loan sanction letters, and Key Fact Statements (KFS) are issued directly by our partner RBI-registered Lenders.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          {SITE_CONFIG.nbfcPartners.map((nbfc, idx) => (
            <div
              key={idx}
              className="p-8 rounded-2xl bg-white border border-slate-200 shadow-sm hover:border-amber-400 hover:shadow-md transition-all flex flex-col justify-between"
            >
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <span className="px-3 py-1 rounded-full bg-emerald-50 text-emerald-800 text-[11px] font-extrabold border border-emerald-200 uppercase tracking-wider">
                    Authorized Lending Partner
                  </span>
                  <Landmark className="w-5 h-5 text-amber-600" />
                </div>
                <h3 className="text-xl font-extrabold text-dada-950">{nbfc.name}</h3>
                <p className="text-xs text-slate-600 leading-relaxed">
                  Reserve Bank of India Registration No: <span className="font-bold text-slate-900">{nbfc.rbiReg}</span>. Authorized institutional lending balance sheet providing corporate personal loans and earned wage credit facilities.
                </p>
              </div>
              <div className="mt-6 pt-4 border-t border-slate-100 flex items-center justify-between text-xs text-slate-500 font-medium">
                <span>Disbursal Mode: 100% Escrow IMPS/NEFT</span>
                <span className="text-emerald-700 font-bold">Active Co-Lending Desk</span>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* 8. CORE OPERATING PILLARS */}
      <div className="space-y-6">
        <div className="text-center max-w-2xl mx-auto space-y-2">
          <h2 className="text-2xl sm:text-3xl font-extrabold text-dada-950">
            Our Core Operating Pillars
          </h2>
          <p className="text-xs sm:text-sm text-slate-600">
            How we maintain transparency, borrower safety, and regulatory compliance at every touchpoint.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-4 gap-6">
          <div className="p-6 rounded-2xl bg-white border border-slate-200 space-y-3">
            <div className="w-10 h-10 rounded-xl bg-amber-50 text-amber-600 flex items-center justify-center font-bold">
              <Scale className="w-5 h-5" />
            </div>
            <h3 className="font-bold text-sm text-dada-950">RBI DLG 2022 Compliance</h3>
            <p className="text-xs text-slate-600 leading-relaxed">
              We never hold borrower funds. Loan disbursements flow directly from Lender escrow to the employee’s salary account, and repayments return straight to the lender.
            </p>
          </div>

          <div className="p-6 rounded-2xl bg-white border border-slate-200 space-y-3">
            <div className="w-10 h-10 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center font-bold">
              <Lock className="w-5 h-5" />
            </div>
            <h3 className="font-bold text-sm text-dada-950">Zero Intrusive Data Access</h3>
            <p className="text-xs text-slate-600 leading-relaxed">
              We never request or scrape contacts, phone galleries, or call logs. Underwriting uses only Account Aggregator bank data and verified HRMS attendance.
            </p>
          </div>

          <div className="p-6 rounded-2xl bg-white border border-slate-200 space-y-3">
            <div className="w-10 h-10 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center font-bold">
              <FileText className="w-5 h-5" />
            </div>
            <h3 className="font-bold text-sm text-dada-950">Transparent KFS Disclosures</h3>
            <p className="text-xs text-slate-600 leading-relaxed">
              Every loan presents a standardized Key Fact Statement disclosing Annual Percentage Rate (APR), processing fees, and full installment repayment tables upfront.
            </p>
          </div>

          <div className="p-6 rounded-2xl bg-white border border-slate-200 space-y-3">
            <div className="w-10 h-10 rounded-xl bg-purple-50 text-purple-600 flex items-center justify-center font-bold">
              <Award className="w-5 h-5" />
            </div>
            <h3 className="font-bold text-sm text-dada-950">Fair Recovery &amp; Penal Rules</h3>
            <p className="text-xs text-slate-600 leading-relaxed">
              Strict adherence to RBI guidelines barring compounding penal interest. Only flat, reasonable penal charges are levied, alongside a 3-day cooling-off exit window.
            </p>
          </div>
        </div>
      </div>

      {/* 8B. STANDARDIZED RBI KEY FACT STATEMENT (KFS) VIEWER */}
      <div className="space-y-4">
        <KfsDocumentViewer />
      </div>

      {/* 9. STATUTORY GRIEVANCE REDRESSAL MECHANISM */}
      <div className="bg-slate-900 text-white rounded-3xl p-8 sm:p-10 border border-slate-800 space-y-8">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-6 border-b border-slate-800">
          <div>
            <span className="text-xs font-bold uppercase tracking-wider text-amber-400">
              Corporate Governance &amp; Borrower Protection
            </span>
            <h3 className="text-2xl font-extrabold text-white mt-1">
              Statutory Grievance Redressal Mechanism
            </h3>
          </div>
          <div className="text-xs text-slate-400">
            Resolution TAT: <span className="font-bold text-emerald-400">24 to 48 business hours</span>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-6 text-xs text-slate-300">
          <div className="space-y-2 p-5 rounded-2xl bg-slate-800/80 border border-slate-700">
            <div className="font-bold text-sm text-white flex items-center gap-2">
              <Users className="w-4 h-4 text-amber-400" />
              <span>Nodal Grievance Officer</span>
            </div>
            <div className="text-slate-200 font-semibold text-sm">Mr. Rajeshwar Rao</div>
            <div className="text-slate-400">Head of Regulatory Compliance &amp; Grievance</div>
            <div className="pt-2 text-slate-300">
              Direct Phone: <a href={`tel:${SITE_CONFIG.phone.tel}`} className="text-amber-400 hover:underline">{SITE_CONFIG.phone.display}</a>
            </div>
          </div>

          <div className="space-y-2 p-5 rounded-2xl bg-slate-800/80 border border-slate-700">
            <div className="font-bold text-sm text-white flex items-center gap-2">
              <Mail className="w-4 h-4 text-emerald-400" />
              <span>Dedicated Redressal Desk</span>
            </div>
            <div className="text-slate-400">
              Email your dispute, statement queries, or cancellation requests:
            </div>
            <a
              href={`mailto:${SITE_CONFIG.supportEmail}`}
              className="text-emerald-400 font-bold hover:underline block pt-1"
            >
              {SITE_CONFIG.supportEmail}
            </a>
            <div className="text-[11px] text-slate-500 pt-1">
              Escalation available via RBI CMS Portal (sachet.rbi.org.in).
            </div>
          </div>

          <div className="space-y-2 p-5 rounded-2xl bg-slate-800/80 border border-slate-700">
            <div className="font-bold text-sm text-white flex items-center gap-2">
              <MapPin className="w-4 h-4 text-blue-400" />
              <span>Registered Corporate Office</span>
            </div>
            <div className="text-slate-300 leading-relaxed">
              {SITE_CONFIG.address.line1}<br />
              {SITE_CONFIG.address.line2}
            </div>
            <div className="text-[11px] text-slate-400 pt-1">
              Working Hours: {SITE_CONFIG.phone.hours}
            </div>
          </div>
        </div>
      </div>

      {/* 10. CTA STRIP */}
      <div className="bg-gradient-to-r from-amber-50 via-white to-emerald-50 rounded-3xl border border-amber-200/80 p-8 sm:p-10 flex flex-col md:flex-row items-center justify-between gap-6">
        <div className="space-y-1 text-center md:text-left">
          <h3 className="text-xl font-extrabold text-dada-950">
            Ready to launch an integrated financial &amp; health wellness program for your workforce?
          </h3>
          <p className="text-xs text-slate-600">
            Inspect our flexible advance suite, calculate your EMI or EWA disbursal, and onboard your corporate in less than 48 hours with zero employer liability.
          </p>
        </div>
        <div className="flex items-center gap-3 shrink-0">
          <Link
            href="/products"
            className="px-6 py-3 bg-dada-950 hover:bg-slate-900 text-white font-bold rounded-xl text-xs sm:text-sm transition-all shadow-sm flex items-center gap-2"
          >
            <span>View Products &amp; Wellness Suite</span>
            <ArrowRight className="w-4 h-4 text-amber-400" />
          </Link>
          <a
            href={SITE_CONFIG.whatsapp.link}
            target="_blank"
            rel="noopener noreferrer"
            className="px-5 py-3 bg-emerald-600 hover:bg-emerald-500 text-white font-bold rounded-xl text-xs sm:text-sm transition-all shadow-sm flex items-center gap-2"
          >
            <WhatsAppIcon className="w-4 h-4" />
            <span>Chat With Us</span>
          </a>
        </div>
      </div>
    </div>
  );
}
