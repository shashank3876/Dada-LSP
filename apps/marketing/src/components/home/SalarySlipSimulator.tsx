'use client';

import React, { useState } from 'react';
import {
  FileText,
  Sliders,
  CheckCircle2,
  AlertCircle,
  TrendingDown,
  Building2,
  Calendar,
  Lock,
  ArrowRight,
  Info,
  DollarSign,
  Download,
} from 'lucide-react';

export default function SalarySlipSimulator() {
  const [grossSalary, setGrossSalary] = useState<number>(65000);
  const [advanceAmount, setAdvanceAmount] = useState<number>(15000);
  const [activeTab, setActiveTab] = useState<'with-ewa' | 'standard'>('with-ewa');

  // Salary breakdown calculations (Realistic Indian CTC structure)
  const basicSalary = Math.round(grossSalary * 0.5); // 50% Basic
  const hra = Math.round(grossSalary * 0.25); // 25% HRA
  const specialAllowance = grossSalary - basicSalary - hra; // 25% Special Allowance

  // Statutory Deductions
  const pf = Math.min(Math.round(basicSalary * 0.12), 1800); // PF capped at ₹1,800 or 12%
  const professionalTax = 200; // Flat ₹200 PT (Maharashtra standard)
  const regularDeductions = pf + professionalTax;

  // MintBridge EWA Deduction
  const ewaDeduction = activeTab === 'with-ewa' ? advanceAmount : 0;
  const totalDeductions = regularDeductions + ewaDeduction;
  const netTakeHome = grossSalary - totalDeductions;

  // Max advance is 50% of gross salary
  const maxAdvance = Math.round(grossSalary * 0.5);

  return (
    <div className="bg-white rounded-3xl border border-slate-200 shadow-xl overflow-hidden">
      {/* Simulator Top Header */}
      <div className="bg-slate-900 text-white p-6 sm:p-8 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-amber-400/20 text-amber-300 text-xs font-bold border border-amber-400/30">
            <Sliders className="w-3.5 h-3.5" />
            <span>Interactive Operational Simulator</span>
          </div>
          <h3 className="text-xl sm:text-2xl font-extrabold text-white mt-2">
            The &quot;Payday Salary Slip&quot; Simulator
          </h3>
          <p className="text-xs text-slate-400 mt-1 max-w-xl">
            See exactly how an instant salary advance reconciles on an authentic Indian monthly payslip before month-end payroll cutoff.
          </p>
        </div>

        {/* View Switcher Toggle */}
        <div className="flex items-center bg-slate-800 p-1.5 rounded-xl border border-slate-700 self-start md:self-auto">
          <button
            onClick={() => setActiveTab('with-ewa')}
            className={`px-4 py-2 rounded-lg text-xs font-bold transition-all ${
              activeTab === 'with-ewa'
                ? 'bg-amber-600 text-white shadow-sm'
                : 'text-slate-400 hover:text-white'
            }`}
          >
            With MintBridge EWA
          </button>
          <button
            onClick={() => setActiveTab('standard')}
            className={`px-4 py-2 rounded-lg text-xs font-bold transition-all ${
              activeTab === 'standard'
                ? 'bg-slate-700 text-white shadow-sm'
                : 'text-slate-400 hover:text-white'
            }`}
          >
            Standard Payday (No Advance)
          </button>
        </div>
      </div>

      <div className="p-6 sm:p-8 grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        {/* Left Column: Interactive Controls (4 cols) */}
        <div className="lg:col-span-5 space-y-6">
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <label className="text-xs font-bold text-slate-700 uppercase tracking-wider">
                Monthly Gross Salary
              </label>
              <span className="text-lg font-black text-dada-950 font-mono">
                ₹{grossSalary.toLocaleString('en-IN')}
              </span>
            </div>
            <input
              type="range"
              min={25000}
              max={150000}
              step={5000}
              value={grossSalary}
              onChange={(e) => {
                const val = Number(e.target.value);
                setGrossSalary(val);
                if (advanceAmount > Math.round(val * 0.5)) {
                  setAdvanceAmount(Math.round(val * 0.5));
                }
              }}
              className="w-full accent-amber-600 h-2 bg-slate-200 rounded-lg cursor-pointer"
            />
            <div className="flex justify-between text-[11px] text-slate-500 font-mono">
              <span>₹25,000</span>
              <span>₹85,000</span>
              <span>₹1,50,000</span>
            </div>
          </div>

          {activeTab === 'with-ewa' ? (
            <div className="space-y-4 p-5 rounded-2xl bg-amber-50/70 border border-amber-200">
              <div className="flex items-center justify-between">
                <div>
                  <span className="text-xs font-bold text-amber-900 uppercase tracking-wider block">
                    Instant Advance Taken (Mid-Month)
                  </span>
                  <span className="text-[11px] text-amber-700">Available to withdraw: up to 50% accrued</span>
                </div>
                <span className="text-lg font-black text-amber-800 font-mono">
                  ₹{advanceAmount.toLocaleString('en-IN')}
                </span>
              </div>
              <input
                type="range"
                min={3000}
                max={maxAdvance}
                step={1000}
                value={advanceAmount}
                onChange={(e) => setAdvanceAmount(Number(e.target.value))}
                className="w-full accent-amber-700 h-2 bg-amber-200 rounded-lg cursor-pointer"
              />
              <div className="flex justify-between text-[11px] text-amber-800 font-mono">
                <span>₹3,000</span>
                <span>Max: ₹{maxAdvance.toLocaleString('en-IN')} (50%)</span>
              </div>

              <div className="pt-2 border-t border-amber-200/80 text-[11px] text-amber-900 flex items-center justify-between">
                <span>Disbursal UTR:</span>
                <span className="font-mono font-bold">CMS9021882019</span>
              </div>
            </div>
          ) : (
            <div className="p-5 rounded-2xl bg-slate-50 border border-slate-200 text-xs text-slate-600 space-y-2">
              <div className="font-bold text-slate-900 flex items-center gap-1.5">
                <Info className="w-4 h-4 text-slate-500" />
                <span>Standard Payday Mode</span>
              </div>
              <p className="text-[11px] leading-relaxed">
                Employee waits until the 30th/31st for liquidity. In case of unexpected mid-month emergencies, employees often resort to high-interest informal loans or credit cards.
              </p>
            </div>
          )}

          {/* Operational Highlight Box */}
          <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-2">
            <div className="text-xs font-bold text-slate-800 flex items-center gap-1.5">
              <Building2 className="w-4 h-4 text-emerald-600" />
              <span>How Corporate Payroll Reconciles:</span>
            </div>
            <p className="text-[11px] text-slate-600 leading-relaxed">
              Before the 25th payroll cutoff, MintBridge exports the consolidated auto-deduction file. The HR team simply imports the CSV into their payroll system.
            </p>
            <div className="flex items-center gap-2 pt-1 text-[11px] font-bold text-emerald-700">
              <CheckCircle2 className="w-3.5 h-3.5" />
              <span>Zero Working Capital Lock-up for Employer</span>
            </div>
          </div>
        </div>

        {/* Right Column: Authentic Indian Salary Slip (7 cols) */}
        <div className="lg:col-span-7 bg-slate-50 p-6 sm:p-7 rounded-2xl border-2 border-slate-300 shadow-inner font-sans text-xs text-slate-800 space-y-5">
          {/* Slip Header */}
          <div className="pb-4 border-b border-slate-300 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <div className="text-base font-black text-slate-900 tracking-tight">
                ACME ENTERPRISES INDIA PVT. LTD.
              </div>
              <div className="text-[11px] text-slate-500">
                Tower B, Sector 62, Gurugram, Haryana - 122002
              </div>
            </div>
            <div className="sm:text-right">
              <span className="inline-block px-2.5 py-1 rounded bg-slate-200 text-slate-800 font-bold text-[10px] uppercase">
                Payslip: November 2026
              </span>
              <div className="text-[10px] text-slate-500 mt-1 font-mono">
                Ref: ACME/PAY/2026-11/4092
              </div>
            </div>
          </div>

          {/* Employee Meta Row */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 p-3 bg-white rounded-xl border border-slate-200 text-[11px]">
            <div>
              <span className="text-slate-400 block text-[9px] uppercase font-bold">Employee Name</span>
              <span className="font-bold text-slate-900">Vikram S. Joshi</span>
            </div>
            <div>
              <span className="text-slate-400 block text-[9px] uppercase font-bold">Employee ID</span>
              <span className="font-mono font-bold text-slate-900">EMP-04128</span>
            </div>
            <div>
              <span className="text-slate-400 block text-[9px] uppercase font-bold">Designation</span>
              <span className="font-medium text-slate-800">Sr. Tech Lead</span>
            </div>
            <div>
              <span className="text-slate-400 block text-[9px] uppercase font-bold">Bank A/C (Salary)</span>
              <span className="font-mono font-bold text-slate-900">HDFC ••••4092</span>
            </div>
          </div>

          {/* Earnings & Deductions Breakdown Tables */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {/* Earnings Column */}
            <div className="bg-white rounded-xl border border-slate-200 overflow-hidden">
              <div className="bg-slate-100 px-3.5 py-2 font-bold text-[11px] text-slate-800 border-b border-slate-200 flex justify-between">
                <span>Earnings (Gross)</span>
                <span>Amount</span>
              </div>
              <div className="p-3 space-y-2 text-[11px]">
                <div className="flex justify-between">
                  <span className="text-slate-600">Basic Salary</span>
                  <span className="font-mono font-semibold">₹{basicSalary.toLocaleString('en-IN')}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-600">House Rent Allowance (HRA)</span>
                  <span className="font-mono font-semibold">₹{hra.toLocaleString('en-IN')}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-600">Special / Flexi Allowance</span>
                  <span className="font-mono font-semibold">₹{specialAllowance.toLocaleString('en-IN')}</span>
                </div>
                <div className="pt-2 border-t border-slate-100 flex justify-between font-bold text-slate-900">
                  <span>Gross Earnings</span>
                  <span className="font-mono">₹{grossSalary.toLocaleString('en-IN')}</span>
                </div>
              </div>
            </div>

            {/* Deductions Column */}
            <div className="bg-white rounded-xl border border-slate-200 overflow-hidden">
              <div className="bg-slate-100 px-3.5 py-2 font-bold text-[11px] text-slate-800 border-b border-slate-200 flex justify-between">
                <span>Deductions</span>
                <span>Amount</span>
              </div>
              <div className="p-3 space-y-2 text-[11px]">
                <div className="flex justify-between">
                  <span className="text-slate-600">Provident Fund (EPF)</span>
                  <span className="font-mono font-semibold text-slate-700">₹{pf.toLocaleString('en-IN')}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-600">Professional Tax (PT)</span>
                  <span className="font-mono font-semibold text-slate-700">₹{professionalTax.toLocaleString('en-IN')}</span>
                </div>

                {/* MintBridge EWA Highlighted Line Item */}
                {activeTab === 'with-ewa' && (
                  <div className="p-2 rounded-lg bg-amber-50 border border-amber-300 flex justify-between items-center text-amber-950 font-bold">
                    <div className="leading-tight">
                      <span className="block text-[11px]">MintBridge EWA Advance</span>
                      <span className="text-[9px] text-amber-700 font-mono font-normal">
                        Disbursed on 14-Nov via IMPS
                      </span>
                    </div>
                    <span className="font-mono text-amber-800 font-black">
                      -₹{advanceAmount.toLocaleString('en-IN')}
                    </span>
                  </div>
                )}

                <div className="pt-2 border-t border-slate-100 flex justify-between font-bold text-slate-900">
                  <span>Total Deductions</span>
                  <span className="font-mono text-red-600">₹{totalDeductions.toLocaleString('en-IN')}</span>
                </div>
              </div>
            </div>
          </div>

          {/* Net Pay Bottom Highlight Banner */}
          <div className="p-4 rounded-xl bg-gradient-to-r from-slate-900 to-slate-950 text-white flex flex-col sm:flex-row items-center justify-between gap-3 shadow-sm">
            <div>
              <span className="text-[10px] text-slate-400 uppercase tracking-wider block font-bold">
                Net Take-Home Salary (Credited on 30-Nov)
              </span>
              <div className="text-xl sm:text-2xl font-black font-mono text-emerald-400 mt-0.5">
                ₹{netTakeHome.toLocaleString('en-IN')}
              </div>
            </div>

            <div className="text-left sm:text-right text-[11px] text-slate-300 space-y-0.5">
              <div>
                Payment Mode: <span className="font-bold text-white">Direct Bank NEFT/NACH</span>
              </div>
              <div className="text-[10px] text-emerald-400 font-semibold">
                ✓ 100% Payroll Reconciliation Verified
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
