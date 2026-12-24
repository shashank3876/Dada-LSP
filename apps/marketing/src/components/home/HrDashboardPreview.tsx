'use client';

import React, { useState } from 'react';
import {
  Download,
  Filter,
  Search,
  CheckCircle2,
  Clock,
  Building2,
  ArrowRight,
  ShieldCheck,
  FileSpreadsheet,
  RefreshCw,
  ExternalLink,
} from 'lucide-react';

interface EmployeeReconciliationRow {
  empId: string;
  name: string;
  dept: string;
  bank: string;
  accruedDays: number;
  monthlySalary: number;
  advanceWithdrawn: number;
  deductionScheduled: number;
  status: 'Reconciled' | 'Pending Cutoff' | 'Settled';
  utrRef: string;
}

const RECONCILIATION_DATA: EmployeeReconciliationRow[] = [
  {
    empId: 'EMP-0412',
    name: 'Vikram S. Joshi',
    dept: 'Engineering (DevOps)',
    bank: 'HDFC Bank ••••4092',
    accruedDays: 24,
    monthlySalary: 75000,
    advanceWithdrawn: 15000,
    deductionScheduled: 15000,
    status: 'Reconciled',
    utrRef: 'CMS9021882019',
  },
  {
    empId: 'EMP-0891',
    name: 'Ananya Sengupta',
    dept: 'Product Management',
    bank: 'ICICI Bank ••••7712',
    accruedDays: 22,
    monthlySalary: 85000,
    advanceWithdrawn: 20000,
    deductionScheduled: 20000,
    status: 'Reconciled',
    utrRef: 'CMS9021994102',
  },
  {
    empId: 'EMP-1044',
    name: 'Rajesh M. Verma',
    dept: 'Logistics & Supply',
    bank: 'State Bank of India ••••1098',
    accruedDays: 25,
    monthlySalary: 42000,
    advanceWithdrawn: 10000,
    deductionScheduled: 10000,
    status: 'Reconciled',
    utrRef: 'CMS9022011045',
  },
  {
    empId: 'EMP-1205',
    name: 'Pooja K. Nair',
    dept: 'Customer Success',
    bank: 'Axis Bank ••••3321',
    accruedDays: 21,
    monthlySalary: 48000,
    advanceWithdrawn: 12000,
    deductionScheduled: 12000,
    status: 'Pending Cutoff',
    utrRef: 'CMS9022089182',
  },
  {
    empId: 'EMP-1450',
    name: 'Sunil R. Deshmukh',
    dept: 'Operations & Plant',
    bank: 'Kotak Mahindra ••••6641',
    accruedDays: 26,
    monthlySalary: 38000,
    advanceWithdrawn: 8000,
    deductionScheduled: 8000,
    status: 'Reconciled',
    utrRef: 'CMS9022144091',
  },
];

export default function HrDashboardPreview() {
  const [selectedDept, setSelectedDept] = useState<string>('All');
  const [searchQuery, setSearchQuery] = useState<string>('');

  const filteredData = RECONCILIATION_DATA.filter((row) => {
    const matchesDept = selectedDept === 'All' || row.dept.includes(selectedDept);
    const matchesSearch =
      row.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
      row.empId.toLowerCase().includes(searchQuery.toLowerCase()) ||
      row.utrRef.toLowerCase().includes(searchQuery.toLowerCase());
    return matchesDept && matchesSearch;
  });

  const totalAdvance = filteredData.reduce((acc, row) => acc + row.advanceWithdrawn, 0);

  return (
    <div className="bg-slate-900 rounded-3xl border border-slate-800 shadow-2xl overflow-hidden text-white space-y-0">
      {/* macOS Safari Window Chrome Top Bar */}
      <div className="bg-slate-950 px-4 py-3 border-b border-slate-800 flex items-center justify-between gap-4">
        {/* Window Dots */}
        <div className="flex items-center gap-2">
          <span className="w-3 h-3 rounded-full bg-red-500/80 inline-block"></span>
          <span className="w-3 h-3 rounded-full bg-yellow-500/80 inline-block"></span>
          <span className="w-3 h-3 rounded-full bg-emerald-500/80 inline-block"></span>
        </div>

        {/* Browser Mock Address Bar */}
        <div className="flex-1 max-w-xl mx-auto bg-slate-900 px-4 py-1.5 rounded-lg border border-slate-800 text-[11px] text-slate-400 font-mono flex items-center justify-between">
          <div className="flex items-center gap-1.5 truncate">
            <span className="text-emerald-400">🔒</span>
            <span className="text-slate-300">https://admin.mintbridge.in</span>
            <span className="text-slate-500">/payroll/reconciliation/nov-2026</span>
          </div>
          <span className="text-[10px] text-emerald-400 font-bold uppercase hidden sm:inline">
            Live Escrow Sync
          </span>
        </div>

        {/* User Badge */}
        <div className="flex items-center gap-2 text-xs text-slate-300">
          <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse"></span>
          <span className="hidden sm:inline font-semibold">Acme HR Operations</span>
        </div>
      </div>

      {/* Dashboard Sub-Header & Controls */}
      <div className="p-6 sm:p-8 bg-slate-900 border-b border-slate-800 space-y-6">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div>
            <div className="text-xs font-bold text-amber-400 uppercase tracking-wider flex items-center gap-1.5">
              <Building2 className="w-4 h-4" />
              <span>HR Admin Console • Payroll Reconciliation Window</span>
            </div>
            <h3 className="text-xl sm:text-2xl font-extrabold text-white mt-1">
              Monthly Advance Carve-Out &amp; MIS Ledger
            </h3>
            <p className="text-xs text-slate-400 mt-0.5">
              Cutoff Date: <span className="text-white font-bold">25-Nov-2026 (11:59 PM IST)</span> • Auto-Deductions reconciled with zero manual math.
            </p>
          </div>

          {/* Action Buttons */}
          <div className="flex flex-wrap items-center gap-2.5">
            <button
              onClick={() => alert('Exporting live reconciliation file: acme-reconciliation-nov-2026.csv')}
              className="px-4 py-2 bg-emerald-600 hover:bg-emerald-500 text-white font-bold rounded-xl text-xs transition-all shadow-sm flex items-center gap-2"
            >
              <FileSpreadsheet className="w-4 h-4" />
              <span>Export Tally / Excel CSV</span>
            </button>
            <div className="px-3 py-2 bg-slate-800 text-slate-300 rounded-xl border border-slate-700 text-xs font-medium flex items-center gap-1.5">
              <Clock className="w-3.5 h-3.5 text-amber-400" />
              <span>Auto-Sync in 4 hrs</span>
            </div>
          </div>
        </div>

        {/* 4 Summary Metric Cards */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          <div className="p-3.5 rounded-xl bg-slate-800/80 border border-slate-700">
            <span className="text-[10px] text-slate-400 uppercase font-bold block">Active Advances</span>
            <span className="text-lg font-black text-white font-mono mt-0.5 block">{filteredData.length}</span>
            <span className="text-[10px] text-emerald-400 font-semibold">100% Verified</span>
          </div>

          <div className="p-3.5 rounded-xl bg-slate-800/80 border border-slate-700">
            <span className="text-[10px] text-slate-400 uppercase font-bold block">Total Advance Carve-Out</span>
            <span className="text-lg font-black text-amber-400 font-mono mt-0.5 block">
              ₹{totalAdvance.toLocaleString('en-IN')}
            </span>
            <span className="text-[10px] text-slate-400">Deducted from gross salary</span>
          </div>

          <div className="p-3.5 rounded-xl bg-slate-800/80 border border-slate-700">
            <span className="text-[10px] text-slate-400 uppercase font-bold block">Employer Working Capital</span>
            <span className="text-lg font-black text-emerald-400 font-mono mt-0.5 block">₹0.00</span>
            <span className="text-[10px] text-emerald-400 font-semibold">Zero Exposure</span>
          </div>

          <div className="p-3.5 rounded-xl bg-slate-800/80 border border-slate-700">
            <span className="text-[10px] text-slate-400 uppercase font-bold block">Lender Escrow Remittance</span>
            <span className="text-lg font-black text-blue-400 font-mono mt-0.5 block">Automated</span>
            <span className="text-[10px] text-slate-400">InCred Finance Escrow</span>
          </div>
        </div>

        {/* Filter & Search Bar */}
        <div className="flex flex-col sm:flex-row items-center justify-between gap-3 pt-2">
          <div className="flex items-center gap-1.5 overflow-x-auto w-full sm:w-auto pb-1 sm:pb-0">
            {['All', 'Engineering', 'Product', 'Logistics', 'Operations'].map((dept) => (
              <button
                key={dept}
                onClick={() => setSelectedDept(dept)}
                className={`px-3 py-1 rounded-lg text-xs font-semibold whitespace-nowrap transition-all ${
                  selectedDept === dept
                    ? 'bg-amber-600 text-white font-bold'
                    : 'bg-slate-800 text-slate-400 hover:text-white'
                }`}
              >
                {dept}
              </button>
            ))}
          </div>

          <div className="relative w-full sm:w-64">
            <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              placeholder="Search EMP ID, Name, UTR..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full pl-9 pr-3 py-1.5 bg-slate-800 border border-slate-700 rounded-lg text-xs text-white placeholder-slate-500 focus:outline-none focus:border-amber-500"
            />
          </div>
        </div>
      </div>

      {/* Table Section */}
      <div className="overflow-x-auto">
        <table className="w-full text-left text-xs divide-y divide-slate-800">
          <thead className="bg-slate-950/70 text-slate-400 text-[11px] font-bold uppercase tracking-wider">
            <tr>
              <th className="py-3 px-4">Employee</th>
              <th className="py-3 px-4">Accrued Work</th>
              <th className="py-3 px-4">Disbursed Bank</th>
              <th className="py-3 px-4 text-right">EWA Advance</th>
              <th className="py-3 px-4 text-right">Payroll Deduction</th>
              <th className="py-3 px-4 text-center">Status</th>
              <th className="py-3 px-4">IMPS UTR Ref</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-800/60 font-mono text-[11px]">
            {filteredData.map((row) => (
              <tr key={row.empId} className="hover:bg-slate-800/40 transition-colors">
                <td className="py-3 px-4 font-sans">
                  <div className="font-bold text-white text-xs">{row.name}</div>
                  <div className="text-[10px] text-slate-400 font-mono">{row.empId} • {row.dept}</div>
                </td>
                <td className="py-3 px-4 text-slate-300">
                  <span className="font-bold text-white">{row.accruedDays} Days</span>
                  <span className="text-[10px] text-slate-500 block">Verified Attendance</span>
                </td>
                <td className="py-3 px-4 font-sans text-slate-300">
                  {row.bank}
                </td>
                <td className="py-3 px-4 text-right font-bold text-amber-400">
                  ₹{row.advanceWithdrawn.toLocaleString('en-IN')}
                </td>
                <td className="py-3 px-4 text-right font-bold text-emerald-400">
                  -₹{row.deductionScheduled.toLocaleString('en-IN')}
                </td>
                <td className="py-3 px-4 text-center font-sans">
                  <span
                    className={`inline-block px-2 py-0.5 rounded-full text-[10px] font-bold ${
                      row.status === 'Reconciled'
                        ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/30'
                        : 'bg-amber-500/20 text-amber-300 border border-amber-500/30'
                    }`}
                  >
                    {row.status}
                  </span>
                </td>
                <td className="py-3 px-4 text-[10px] text-slate-400">
                  {row.utrRef}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Table Footer */}
      <div className="p-4 bg-slate-950 border-t border-slate-800 flex flex-col sm:flex-row items-center justify-between text-xs text-slate-400 gap-2">
        <div className="flex items-center gap-2">
          <ShieldCheck className="w-4 h-4 text-emerald-400" />
          <span>RBI DLG Compliant • Remittance directly to Partner Lender Escrow Account</span>
        </div>
        <div className="font-mono text-[11px] text-slate-400">
          Showing {filteredData.length} of {RECONCILIATION_DATA.length} employee records
        </div>
      </div>
    </div>
  );
}
