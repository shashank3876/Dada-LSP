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
} from 'lucide-react';
import { SITE_CONFIG } from '@/lib/constants';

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
    name: '₹15,000 EWA (Bullet 30 Days)',
    productType: 'Earned Wage Access (EWA)',
    loanAmount: 15000,
    tenure: '30 Days (Bullet on Next Payday)',
    emiMonths: 1,
    interestRateAnnual: 0,
    processingFee: 99,
    gst: 18,
    apr: 0,
    monthlyEmi: 15000,
    totalInterest: 0,
    netDisbursal: 14883,
  },
  {
    id: 'advance-50k',
    name: '₹50,000 Advance (3-Month EMI)',
    productType: 'Corporate Salary Advance',
    loanAmount: 50000,
    tenure: '3 Months (3 Equal Installments)',
    emiMonths: 3,
    interestRateAnnual: 18,
    processingFee: 1000,
    gst: 180,
    apr: 19.8,
    monthlyEmi: 17169,
    totalInterest: 1507,
    netDisbursal: 48820,
  },
  {
    id: 'personal-150k',
    name: '₹1,50,000 Personal Loan (12 Months)',
    productType: 'Corporate Personal Loan',
    loanAmount: 150000,
    tenure: '12 Months (12 Equal Installments)',
    emiMonths: 12,
    interestRateAnnual: 14.5,
    processingFee: 3000,
    gst: 540,
    apr: 16.2,
    monthlyEmi: 13506,
    totalInterest: 12072,
    netDisbursal: 146460,
  },
];

export default function KfsDocumentViewer() {
  const [selectedPreset, setSelectedPreset] = useState<KfsPreset>(KFS_PRESETS[1]);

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
            Adhering strictly to RBI Digital Lending Circular (RBI/2022-23/111). Every borrower inspects and digital e-Signs this standardized KFS prior to loan sanction.
          </p>
        </div>

        {/* Product Tier Switcher */}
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
                Under RBI Circular: RBI/2022-23/111 DOR.CRE.REC.66/21.04.048/2022-23
              </p>
            </div>
            <div className="text-left sm:text-right text-[11px] text-slate-600 font-mono">
              <div>Ref No: <span className="font-bold text-slate-900">KFS/MB/2026/09481</span></div>
              <div>Date: <span className="font-bold text-slate-900">28-Nov-2026</span></div>
              <div className="text-emerald-700 font-bold">Status: Sanction Ready</div>
            </div>
          </div>

          {/* Tripartite Entity Identification Table */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3 p-3.5 bg-slate-50 rounded-xl border border-slate-200 text-xs">
            <div>
              <span className="text-slate-400 block text-[9px] uppercase font-bold">1. Regulated Entity (Lender)</span>
              <span className="font-bold text-slate-900">InCred Financial Services Ltd</span>
              <span className="text-[10px] text-slate-500 block">RBI Reg No: N-13.02186</span>
            </div>
            <div>
              <span className="text-slate-400 block text-[9px] uppercase font-bold">2. Lending Service Provider (LSP)</span>
              <span className="font-bold text-slate-900">MintBridge (Dada Advisory)</span>
              <span className="text-[10px] text-slate-500 block">Digital Lending App (DLA)</span>
            </div>
            <div>
              <span className="text-slate-400 block text-[9px] uppercase font-bold">3. Verified Borrower</span>
              <span className="font-bold text-slate-900">Rahul S. Sharma</span>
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
                    ₹{selectedPreset.loanAmount.toLocaleString('en-IN')}
                  </td>
                </tr>
                <tr>
                  <td className="py-2.5 px-3 text-center font-bold text-slate-400">2</td>
                  <td className="py-2.5 px-3">
                    Upfront Processing Fee + GST (18%)
                    <span className="text-[10px] text-slate-400 block">Deducted at source from disbursement</span>
                  </td>
                  <td className="py-2.5 px-3 text-right font-mono">
                    ₹{selectedPreset.processingFee} + ₹{selectedPreset.gst} = ₹{selectedPreset.processingFee + selectedPreset.gst}
                  </td>
                </tr>
                <tr className="bg-emerald-50/50">
                  <td className="py-2.5 px-3 text-center font-bold text-emerald-700">3</td>
                  <td className="py-2.5 px-3 font-bold text-emerald-950">
                    Net Disbursed Amount (Escrow IMPS)
                    <span className="text-[10px] text-emerald-700 block font-normal">Credited directly to verified salary account</span>
                  </td>
                  <td className="py-2.5 px-3 text-right font-mono font-black text-emerald-800 text-sm">
                    ₹{selectedPreset.netDisbursal.toLocaleString('en-IN')}
                  </td>
                </tr>
                <tr>
                  <td className="py-2.5 px-3 text-center font-bold text-slate-400">4</td>
                  <td className="py-2.5 px-3 font-semibold text-slate-900">Annualized Percentage Rate (APR)</td>
                  <td className="py-2.5 px-3 text-right font-mono font-bold text-amber-700">
                    {selectedPreset.apr}% p.a.
                  </td>
                </tr>
                <tr>
                  <td className="py-2.5 px-3 text-center font-bold text-slate-400">5</td>
                  <td className="py-2.5 px-3">Loan Tenure &amp; Repayment Mode</td>
                  <td className="py-2.5 px-3 text-right font-medium text-slate-900">
                    {selectedPreset.tenure}
                  </td>
                </tr>
                <tr>
                  <td className="py-2.5 px-3 text-center font-bold text-slate-400">6</td>
                  <td className="py-2.5 px-3">Monthly Repayment Installment (EMI)</td>
                  <td className="py-2.5 px-3 text-right font-mono font-bold text-slate-900">
                    ₹{selectedPreset.monthlyEmi.toLocaleString('en-IN')} / month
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
                    Nodal Grievance Redressal Officer
                    <span className="text-[10px] text-slate-500 block font-normal">
                      Designated statutory point of contact for complaints
                    </span>
                  </td>
                  <td className="py-2.5 px-3 text-right text-[11px]">
                    Mr. Rajeshwar Rao<br />
                    <span className="text-amber-700 font-bold">{SITE_CONFIG.phone.display}</span>
                  </td>
                </tr>
                <tr>
                  <td className="py-2.5 px-3 text-center font-bold text-slate-400">10</td>
                  <td className="py-2.5 px-3">Regulatory Escalation Channel</td>
                  <td className="py-2.5 px-3 text-right text-[11px] font-mono text-indigo-700">
                    sachet.rbi.org.in (RBI CMS)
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
