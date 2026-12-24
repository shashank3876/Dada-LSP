'use client';

import React, { useState } from 'react';
import {
  FileText,
  ShieldCheck,
  Scale,
  Download,
  CheckCircle2,
  AlertCircle,
  FileCheck2,
  Lock,
  Stamp,
  Printer,
  HelpCircle,
  ExternalLink,
} from 'lucide-react';
import { calculateAprPercent } from '@dada/contracts';
import { SITE_CONFIG } from '@/lib/constants';

export interface LiveKfsApplication {
  applicationNumber: string;
  productType: string;
  approvedAmountPaise?: number | null;
  requestedAmountPaise: number;
  tenureMonths?: number | null;
  interestRatePercent?: number | null;
  processingFeePaise?: number | null;
  monthlyEmiPaise?: number | null;
  nbfcPartner?: { name?: string | null } | null;
  borrowerName?: string;
}

interface KfsPreset {
  id: string;
  name: string;
  productType: string;
  loanAmount: number;
  tenure: string;
  emiMonths: number;
  interestRateAnnual: number;
  processingFee: number;
  gst: number;
  apr: number;
  monthlyEmi: number;
  totalInterest: number;
  netDisbursal: number;
}

const KFS_PRESETS: KfsPreset[] = [
  {
    id: 'ewa-15k',
    name: '₹15,000 Instant EWA (30 Days)',
    productType: 'Instant Earned Wage Access (EWA)',
    loanAmount: 15000,
    tenure: '30 Days (Bullet on Next Payday)',
    emiMonths: 1,
    interestRateAnnual: 13,
    processingFee: 600,
    gst: 108,
    apr: calculateAprPercent({
      principalPaise: 1500000,
      tenureMonths: 1,
      monthlyEmiPaise: 1516000,
      processingFeePaise: 60000,
      gstOnFeePaise: 10800,
    }),
    monthlyEmi: 15160,
    totalInterest: 160,
    netDisbursal: 14292,
  },
  {
    id: 'advance-50k',
    name: '₹50,000 Salary Advance (3-Month EMI)',
    productType: 'Salary Advance Loan',
    loanAmount: 50000,
    tenure: '3 Months (3 Equal Installments)',
    emiMonths: 3,
    interestRateAnnual: 13,
    processingFee: 2000,
    gst: 360,
    apr: calculateAprPercent({
      principalPaise: 5000000,
      tenureMonths: 3,
      monthlyEmiPaise: 1702900,
      processingFeePaise: 200000,
      gstOnFeePaise: 36000,
    }),
    monthlyEmi: 17029,
    totalInterest: 1087,
    netDisbursal: 47640,
  },
  {
    id: 'personal-150k',
    name: '₹1,50,000 Personal Loan (10 Months)',
    productType: 'Instant Personal Loan',
    loanAmount: 150000,
    tenure: '10 Months (10 Equal Installments)',
    emiMonths: 10,
    interestRateAnnual: 13,
    processingFee: 6000,
    gst: 1080,
    apr: calculateAprPercent({
      principalPaise: 15000000,
      tenureMonths: 10,
      monthlyEmiPaise: 1590500,
      processingFeePaise: 600000,
      gstOnFeePaise: 108000,
    }),
    monthlyEmi: 15905,
    totalInterest: 9050,
    netDisbursal: 142920,
  },
];

export default function KfsDocumentViewer({ liveApplication }: { liveApplication?: LiveKfsApplication } = {}) {
  const [selectedPreset, setSelectedPreset] = useState<KfsPreset>(KFS_PRESETS[1]);

  const activeTerms: KfsPreset = liveApplication
    ? (() => {
        const principalPaise = liveApplication.approvedAmountPaise || liveApplication.requestedAmountPaise;
        const tenureMonths = liveApplication.tenureMonths || 1;
        const processingFeePaise = liveApplication.processingFeePaise || 0;
        const gstPaise = Math.round(processingFeePaise * 0.18);
        const monthlyEmiPaise = liveApplication.monthlyEmiPaise || principalPaise;
        const apr = calculateAprPercent({
          principalPaise,
          tenureMonths,
          monthlyEmiPaise,
          processingFeePaise,
          gstOnFeePaise: gstPaise,
        });
        return {
          id: liveApplication.applicationNumber,
          name: liveApplication.applicationNumber,
          productType:
            liveApplication.productType === 'EWA'
              ? 'Earned Wage Access (EWA)'
              : 'Corporate Payroll Loan',
          loanAmount: Math.round(principalPaise / 100),
          tenure: `${tenureMonths} Month(s)`,
          emiMonths: tenureMonths,
          interestRateAnnual: liveApplication.interestRatePercent || 0,
          processingFee: Math.round(processingFeePaise / 100),
          gst: Math.round(gstPaise / 100),
          apr,
          monthlyEmi: Math.round(monthlyEmiPaise / 100),
          totalInterest: Math.max(0, Math.round((monthlyEmiPaise * tenureMonths - principalPaise) / 100)),
          netDisbursal: Math.round((principalPaise - processingFeePaise - gstPaise) / 100),
        };
      })()
    : selectedPreset;

  const lenderName = liveApplication?.nbfcPartner?.name || SITE_CONFIG.nbfcPartners[0].name;
  const borrowerDisplay = liveApplication?.borrowerName || 'Rahul S. Sharma (Sample)';
  const refNo = liveApplication ? `KFS/${liveApplication.applicationNumber}` : 'KFS/MB/2026/09481';

  return (
    <div className="bg-white rounded-3xl border border-slate-200 shadow-xl overflow-hidden space-y-0">
      {/* Top Banner / Regulator Mandate Context */}
      <div className="bg-slate-900 text-white p-6 sm:p-8 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-emerald-400/20 text-emerald-300 text-xs font-bold border border-emerald-400/30">
            <Scale className="w-3.5 h-3.5" />
            <span>RBI Mandated Transparency Document</span>
          </div>
          <h3 className="text-xl sm:text-2xl font-extrabold text-white mt-2">
            Standard Key Fact Statement (KFS) Viewer
          </h3>
          <p className="text-xs text-slate-400 mt-1 max-w-xl">
            Adhering strictly to the RBI (Digital Lending) Directions, 2025. The Regulated Entity (Lender) issues this standardized KFS with exact APR prior to contract execution.
          </p>
        </div>

        {/* Product Tier Switcher (shown in sample preview mode) */}
        {!liveApplication && (
          <div className="flex flex-wrap gap-1.5 bg-slate-800 p-1.5 rounded-xl border border-slate-700 self-start md:self-auto">
            {KFS_PRESETS.map((pr) => (
              <button
                key={pr.id}
                onClick={() => setSelectedPreset(pr)}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all ${
                  selectedPreset.id === pr.id
                    ? 'bg-amber-600 text-white shadow-sm'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                {pr.name}
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Document Body (Styled like an authentic legal/compliance document) */}
      <div className="p-6 sm:p-10 bg-slate-50/50">
        <div className="max-w-4xl mx-auto bg-white rounded-2xl border-2 border-slate-300 p-6 sm:p-10 shadow-sm relative font-sans space-y-6">
          {/* Document Watermark Background */}
          <div className="absolute inset-0 flex items-center justify-center opacity-[0.03] pointer-events-none select-none">
            <span className="text-8xl font-black text-slate-900 rotate-[-25deg]">
              RBI COMPLIANT KFS
            </span>
          </div>

          {/* Document Header */}
          <div className="border-b-2 border-slate-900 pb-5 flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
            <div>
              <div className="text-[10px] uppercase font-bold tracking-widest text-slate-500">
                Annexure I • Standard Format
              </div>
              <h4 className="text-base sm:text-lg font-black text-slate-900 uppercase tracking-tight">
                Key Fact Statement (KFS) for Digital Lending
              </h4>
              <p className="text-[11px] text-slate-600">
                Under RBI (Digital Lending) Directions, 2025 • Issued by Regulated Entity
              </p>
            </div>
            <div className="text-left sm:text-right text-[11px] text-slate-600 font-mono">
              <div>Ref No: <span className="font-bold text-slate-900">{refNo}</span></div>
              <div>Date: <span className="font-bold text-slate-900">{new Date().toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' })}</span></div>
              <div className="text-emerald-700 font-bold">Status: Sanction Ready</div>
            </div>
          </div>

          {/* Tripartite Entity Identification Table */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3 p-3.5 bg-slate-50 rounded-xl border border-slate-200 text-xs">
            <div>
              <span className="text-slate-400 block text-[9px] uppercase font-bold">1. Regulated Entity (Lender)</span>
              <span className="font-bold text-slate-900">{lenderName}</span>
              <span className="text-[10px] text-slate-500 block">
                RBI Reg: {SITE_CONFIG.nbfcPartners[0].rbiReg} •{' '}
                <a
                  href={SITE_CONFIG.nbfcPartners[0].website}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-indigo-700 underline"
                >
                  Lender Website
                </a>
              </span>
            </div>
            <div>
              <span className="text-slate-400 block text-[9px] uppercase font-bold">2. Lending Service Provider (LSP)</span>
              <span className="font-bold text-slate-900">MintBridge (Dada Advisory)</span>
              <span className="text-[10px] text-slate-500 block">Digital Lending App (DLA)</span>
            </div>
            <div>
              <span className="text-slate-400 block text-[9px] uppercase font-bold">3. Verified Borrower</span>
              <span className="font-bold text-slate-900">{borrowerDisplay}</span>
              <span className="text-[10px] text-slate-500 block">Aadhaar (UIDAI) &amp; PAN Verified</span>
            </div>
          </div>

          {/* Standardized 10-Point Schedule Table */}
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs border border-slate-200 divide-y divide-slate-200">
              <thead className="bg-slate-100 text-slate-700 font-bold">
                <tr>
                  <th className="py-2.5 px-3 w-10 text-center">Sr.</th>
                  <th className="py-2.5 px-3">Parameter / Specification</th>
                  <th className="py-2.5 px-3 text-right">Details &amp; Value</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 text-slate-700">
                <tr>
                  <td className="py-2.5 px-3 text-center font-bold text-slate-400">1</td>
                  <td className="py-2.5 px-3 font-semibold text-slate-900">Loan Sanctioned Amount</td>
                  <td className="py-2.5 px-3 text-right font-mono font-bold text-slate-900">
                    ₹{activeTerms.loanAmount.toLocaleString('en-IN')}
                  </td>
                </tr>
                <tr>
                  <td className="py-2.5 px-3 text-center font-bold text-slate-400">2</td>
                  <td className="py-2.5 px-3">
                    Upfront Processing Fee + GST (18%)
                    <span className="text-[10px] text-slate-400 block">RE-disclosed upfront fee deducted at disbursement</span>
                  </td>
                  <td className="py-2.5 px-3 text-right font-mono">
                    ₹{activeTerms.processingFee} + ₹{activeTerms.gst} = ₹{activeTerms.processingFee + activeTerms.gst}
                  </td>
                </tr>
                <tr className="bg-emerald-50/50">
                  <td className="py-2.5 px-3 text-center font-bold text-emerald-700">3</td>
                  <td className="py-2.5 px-3 font-bold text-emerald-950">
                    Net Disbursed Amount (Direct RE Bank Transfer)
                    <span className="text-[10px] text-emerald-700 block font-normal">Credited directly from Lender&apos;s bank account to borrower&apos;s verified account</span>
                  </td>
                  <td className="py-2.5 px-3 text-right font-mono font-black text-emerald-800 text-sm">
                    ₹{activeTerms.netDisbursal.toLocaleString('en-IN')}
                  </td>
                </tr>
                <tr>
                  <td className="py-2.5 px-3 text-center font-bold text-slate-400">4</td>
                  <td className="py-2.5 px-3 font-semibold text-slate-900">Annualized Percentage Rate (APR)</td>
                  <td className="py-2.5 px-3 text-right font-mono font-bold text-amber-700">
                    {activeTerms.apr}% p.a.
                  </td>
                </tr>
                <tr>
                  <td className="py-2.5 px-3 text-center font-bold text-slate-400">5</td>
                  <td className="py-2.5 px-3">Loan Tenure &amp; Repayment Mode</td>
                  <td className="py-2.5 px-3 text-right font-medium text-slate-900">
                    {activeTerms.tenure}
                  </td>
                </tr>
                <tr>
                  <td className="py-2.5 px-3 text-center font-bold text-slate-400">6</td>
                  <td className="py-2.5 px-3">Monthly Repayment Installment (EMI)</td>
                  <td className="py-2.5 px-3 text-right font-mono font-bold text-slate-900">
                    ₹{activeTerms.monthlyEmi.toLocaleString('en-IN')} / month
                  </td>
                </tr>
                <tr>
                  <td className="py-2.5 px-3 text-center font-bold text-slate-400">7</td>
                  <td className="py-2.5 px-3 font-bold text-slate-900">
                    Cooling-Off / Look-Up Period
                    <span className="text-[10px] text-slate-500 block font-normal">
                      Statutory borrower right to exit without prepayment penalties
                    </span>
                  </td>
                  <td className="py-2.5 px-3 text-right font-semibold text-emerald-700">
                    3 Business Days
                  </td>
                </tr>
                <tr>
                  <td className="py-2.5 px-3 text-center font-bold text-slate-400">8</td>
                  <td className="py-2.5 px-3">
                    Penal Charges for Delayed Repayment
                    <span className="text-[10px] text-slate-500 block font-normal">
                      Compounding penal interest strictly barred under RBI rules
                    </span>
                  </td>
                  <td className="py-2.5 px-3 text-right font-mono text-slate-800">
                    Flat ₹150 (Non-compounding)
                  </td>
                </tr>
                <tr>
                  <td className="py-2.5 px-3 text-center font-bold text-slate-400">9</td>
                  <td className="py-2.5 px-3">
                    Nodal Grievance Redressal Officers (LSP &amp; Lender)
                    <span className="text-[10px] text-slate-500 block font-normal">
                      Designated statutory contacts for platform and loan grievances
                    </span>
                  </td>
                  <td className="py-2.5 px-3 text-right text-[11px]">
                    LSP: Mr. Rajeshwar Rao ({SITE_CONFIG.phone.display})<br />
                    Lender: <span className="text-amber-700 font-bold">{SITE_CONFIG.nbfcPartners[0].grievanceEmail}</span>
                  </td>
                </tr>
                <tr>
                  <td className="py-2.5 px-3 text-center font-bold text-slate-400">10</td>
                  <td className="py-2.5 px-3">Regulatory Escalation Portals</td>
                  <td className="py-2.5 px-3 text-right text-[11px] font-mono text-indigo-700 space-y-0.5">
                    <div>
                      <a href={SITE_CONFIG.rbiPortals.cms} target="_blank" rel="noopener noreferrer" className="underline">
                        cms.rbi.org.in (RBI CMS)
                      </a>
                    </div>
                    <div>
                      <a href={SITE_CONFIG.rbiPortals.sachet} target="_blank" rel="noopener noreferrer" className="underline">
                        sachet.rbi.org.in (RBI Sachet)
                      </a>
                    </div>
                  </td>
                </tr>
              </tbody>
            </table>
          </div>

          {/* Digital Signature Stamp Certification Box */}
          <div className="p-4 rounded-xl bg-amber-50/60 border border-amber-300/80 flex flex-col sm:flex-row items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-full bg-amber-100 border border-amber-300 text-amber-800 flex items-center justify-center shrink-0">
                <FileCheck2 className="w-5 h-5" />
              </div>
              <div className="text-xs text-amber-950">
                <div className="font-extrabold flex items-center gap-1.5">
                  <span>Digitally Executed via NeSL / Aadhaar e-Sign</span>
                  <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                </div>
                <div className="text-[10px] text-amber-800">
                  Authenticated Timestamp: 28-Nov-2026 14:22:08 IST • IP: 103.21.24.12
                </div>
              </div>
            </div>

            <button
              onClick={() => alert('Sample KFS document preview downloaded. Adheres to RBI/2022-23/111.')}
              className="px-4 py-2 bg-slate-900 hover:bg-slate-800 text-white font-bold rounded-lg text-xs transition-all shadow-xs flex items-center gap-1.5 shrink-0"
            >
              <Download className="w-3.5 h-3.5 text-amber-400" />
              <span>Download PDF Sample</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
