'use client';

import React, { useEffect, useState } from 'react';
import { CheckCircle2, Save } from 'lucide-react';
import { apiRequest } from '@/lib/api';
import {
  CHART_PALETTE,
  ChartCard,
  InstanceDetailBanner,
  InteractiveBarChart,
  formatRupeesCompact,
  formatRupeesFull,
} from '@/components/charts/InteractiveCharts';

export default function HrPoliciesPage() {
  const [policy, setPolicy] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [selectedBracket, setSelectedBracket] = useState<any>(null);

  useEffect(() => {
    async function load() {
      try {
        const res = await apiRequest('/policies');
        setPolicy(res);
      } catch (err) {
        console.error(err);
      } finally {
        setLoading(false);
      }
    }
    load();
  }, []);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setMessage(null);

    try {
      const res = await apiRequest('/policies', {
        method: 'PUT',
        body: JSON.stringify({
          maxEwaPercentage: Number(policy.maxEwaPercentage),
          maxEwaWithdrawalsPerCycle: Number(policy.maxEwaWithdrawalsPerCycle),
          payrollCutoffDay: Number(policy.payrollCutoffDay),
          payrollFreezeDaysBeforeCutoff: Number(policy.payrollFreezeDaysBeforeCutoff || 0),
          allowPayrollLoans: Boolean(policy.allowPayrollLoans),
          salaryMultiplier: Number(policy.salaryMultiplier),
          maxFoirPercent: Number(policy.maxFoirPercent),
        }),
      });
      setPolicy(res);
      setMessage('Corporate lending policy updated successfully.');
    } catch (err: any) {
      alert(err.message || 'Failed to update policy');
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return <div className="p-8 text-center text-sm font-semibold text-slate-500">Loading corporate lending policies...</div>;
  }

  const maxEwaPct = Number(policy?.maxEwaPercentage || 50);
  const salaryMult = Number(policy?.salaryMultiplier || 3);
  const maxFoirPct = Number(policy?.maxFoirPercent || 50);

  const policySimulationData = [30000, 50000, 80000, 120000].map((salaryInr) => {
    const maxEwaInr = Math.round((salaryInr * maxEwaPct) / 100);
    const maxLoanPrincipalInr = salaryInr * salaryMult;
    const maxMonthlyEmiInr = Math.round((salaryInr * maxFoirPct) / 100);
    return {
      bracket: `₹${(salaryInr / 1000).toFixed(0)}k/mo`,
      salaryInr,
      maxEwaInr,
      maxLoanPrincipalInr,
      maxMonthlyEmiInr,
      tooltipTitle: `Monthly Net Salary: ${formatRupeesFull(salaryInr)}`,
      tooltipSubtitle: `Max EMI Cap (${maxFoirPct}% FOIR): ${formatRupeesFull(maxMonthlyEmiInr)}/mo`,
      tooltipMeta: 'Click bar to inspect salary bracket limits',
    };
  });

  return (
    <div className="space-y-6 max-w-4xl mx-auto">
      <div>
        <h1 className="text-2xl font-extrabold text-dada-950">Corporate Lending Policies</h1>
        <p className="text-xs text-slate-500">
          Configure salary exposure limits, EWA percentages, payroll cutoff windows, and FOIR guardrails for your organization.
        </p>
      </div>

      {message && (
        <div className="p-4 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-900 text-xs flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
          <span>{message}</span>
        </div>
      )}

      <ChartCard
        title="Live Policy Exposure Simulator by Employee Salary Bracket (₹)"
        subtitle="Adjust EWA %, Salary Multiplier, or FOIR % below and watch employee credit limits update live"
        selectedLabel={selectedBracket?.bracket}
        onClearSelection={() => setSelectedBracket(null)}
      >
        <InteractiveBarChart
          data={policySimulationData}
          xKey="bracket"
          series={[
            { key: 'maxEwaInr', label: `Max EWA (${maxEwaPct}%)`, color: CHART_PALETTE.emerald },
            { key: 'maxLoanPrincipalInr', label: `Max Loan (${salaryMult}x Salary)`, color: CHART_PALETTE.blue },
            { key: 'maxMonthlyEmiInr', label: `Max Monthly EMI (${maxFoirPct}% FOIR)`, color: CHART_PALETTE.amber },
          ]}
          valueFormatter={formatRupeesFull}
          yAxisFormatter={formatRupeesCompact}
          selectedKeyValue={selectedBracket?.bracket || null}
          onSelect={(row) => setSelectedBracket(row)}
        />

        {selectedBracket && (
          <InstanceDetailBanner
            title={`Employee Salary Tier: ${formatRupeesFull(selectedBracket.salaryInr)}/mo`}
            badge={`FOIR ${maxFoirPct}%`}
            onClose={() => setSelectedBracket(null)}
            items={[
              { label: 'Monthly Net Salary', value: formatRupeesFull(selectedBracket.salaryInr) },
              { label: `Max EWA (${maxEwaPct}%)`, value: formatRupeesFull(selectedBracket.maxEwaInr) },
              { label: `Max Payroll Loan (${salaryMult}x)`, value: formatRupeesFull(selectedBracket.maxLoanPrincipalInr) },
              { label: `Max EMI / Month`, value: formatRupeesFull(selectedBracket.maxMonthlyEmiInr) },
            ]}
          />
        )}
      </ChartCard>

      <form onSubmit={handleSave} className="bg-white p-6 md:p-8 rounded-2xl border border-slate-200 shadow-sm space-y-6">
        <div className="border-b border-slate-100 pb-4">
          <h3 className="font-bold text-sm text-dada-950">Earned Wage Access (EWA) Guardrails</h3>
          <p className="text-xs text-slate-400">Rules governing short-term daily earned wage withdrawals.</p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
          <div>
            <label className="font-semibold text-slate-700">Max EWA Percentage of Accrued Wages (%)</label>
            <input
              type="number"
              min="10"
              max="100"
              value={policy?.maxEwaPercentage || 50}
              onChange={(e) => setPolicy({ ...policy, maxEwaPercentage: e.target.value })}
              className="w-full mt-1 p-2.5 rounded-lg border border-slate-300 font-mono font-bold"
            />
          </div>

          <div>
            <label className="font-semibold text-slate-700">Max Withdrawals per Salary Cycle</label>
            <input
              type="number"
              min="1"
              max="5"
              value={policy?.maxEwaWithdrawalsPerCycle || 2}
              onChange={(e) => setPolicy({ ...policy, maxEwaWithdrawalsPerCycle: e.target.value })}
              className="w-full mt-1 p-2.5 rounded-lg border border-slate-300 font-mono font-bold"
            />
          </div>

          <div>
            <label className="font-semibold text-slate-700">Monthly Payroll Cutoff Day (1 - 28)</label>
            <input
              type="number"
              min="1"
              max="28"
              value={policy?.payrollCutoffDay || 25}
              onChange={(e) => setPolicy({ ...policy, payrollCutoffDay: e.target.value })}
              className="w-full mt-1 p-2.5 rounded-lg border border-slate-300 font-mono font-bold"
            />
          </div>

          <div>
            <label className="font-semibold text-slate-700">Freeze Days Prior to Cutoff</label>
            <input
              type="number"
              min="0"
              max="5"
              value={policy?.payrollFreezeDaysBeforeCutoff || 0}
              onChange={(e) => setPolicy({ ...policy, payrollFreezeDaysBeforeCutoff: e.target.value })}
              className="w-full mt-1 p-2.5 rounded-lg border border-slate-300 font-mono font-bold"
            />
          </div>
        </div>

        <div className="border-b border-slate-100 pb-4 pt-4">
          <h3 className="font-bold text-sm text-dada-950">Corporate Payroll Loan Rules</h3>
          <p className="text-xs text-slate-400">Rules governing term loans repaid via multi-month payroll deductions.</p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
          <div>
            <label className="font-semibold text-slate-700">Salary Multiplier (Max Loan Principal)</label>
            <input
              type="number"
              min="1"
              max="6"
              value={policy?.salaryMultiplier || 3}
              onChange={(e) => setPolicy({ ...policy, salaryMultiplier: e.target.value })}
              className="w-full mt-1 p-2.5 rounded-lg border border-slate-300 font-mono font-bold"
            />
          </div>

          <div>
            <label className="font-semibold text-slate-700">Max Fixed Obligation to Income Ratio (FOIR %)</label>
            <input
              type="number"
              min="20"
              max="70"
              value={policy?.maxFoirPercent || 50}
              onChange={(e) => setPolicy({ ...policy, maxFoirPercent: e.target.value })}
              className="w-full mt-1 p-2.5 rounded-lg border border-slate-300 font-mono font-bold"
            />
          </div>
        </div>

        <div className="flex justify-end pt-4">
          <button
            type="submit"
            disabled={saving}
            className="px-6 py-2.5 bg-dada-900 hover:bg-dada-800 text-white font-bold rounded-xl text-xs transition-all shadow flex items-center gap-1.5 disabled:opacity-50"
          >
            <Save className="w-4 h-4" />
            <span>{saving ? 'Updating...' : 'Save Policy Changes'}</span>
          </button>
        </div>
      </form>
    </div>
  );
}
