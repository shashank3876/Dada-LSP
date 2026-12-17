'use client';

import React, { useEffect, useState } from 'react';
import { apiRequest } from '@/lib/api';
import { formatINR } from '@/lib/utils';
import {
  CHART_PALETTE,
  ChartCard,
  InstanceDetailBanner,
  InteractiveBarChart,
  InteractivePieChart,
  formatRupeesCompact,
  formatRupeesFull,
  getStatusChartColor,
} from '@/components/charts/InteractiveCharts';

export default function AdminReconciliationPage() {
  const [remittances, setRemittances] = useState<any[]>([]);
  const [exceptions, setExceptions] = useState<any[]>([]);
  const [selectedRemittance, setSelectedRemittance] = useState<any>(null);
  const [selectedExceptionStatus, setSelectedExceptionStatus] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    async function load() {
      try {
        const [rems, excs] = await Promise.all([
          apiRequest('/reconciliation/remittances').catch(() => []),
          apiRequest('/reconciliation/exceptions').catch(() => []),
        ]);
        setRemittances(rems || []);
        setExceptions(excs || []);
      } catch (e) {
        console.error(e);
      } finally {
        setLoading(false);
      }
    }
    load();
  }, []);

  if (loading) {
    return <div className="p-8 text-center text-sm font-semibold text-slate-500">Loading cross-tenant reconciliation...</div>;
  }

  const remittanceChartData = remittances.map((r) => ({
    label: r.utrNumber,
    amountInr: Math.round((r.remittedAmountPaise || 0) / 100),
    status: r.status,
    tooltipTitle: `UTR: ${r.utrNumber}`,
    tooltipSubtitle: `${r.organization?.name || 'Employer'} • ${r.status}`,
    tooltipMeta: 'Click bar to inspect remittance instance',
    raw: r,
  }));

  const excCounts = exceptions.reduce<Record<string, number>>((acc, e) => {
    const k = e.status === 'RESOLVED' ? 'RESOLVED' : 'OPEN';
    acc[k] = (acc[k] || 0) + 1;
    return acc;
  }, {});

  const excPieData = Object.entries(excCounts).map(([name, value]) => ({
    name,
    value,
    color: getStatusChartColor(name),
  }));

  const filteredExceptions = selectedExceptionStatus
    ? exceptions.filter((e) => (e.status === 'RESOLVED' ? 'RESOLVED' : 'OPEN') === selectedExceptionStatus)
    : exceptions;

  return (
    <div className="space-y-8 max-w-6xl">
      <div>
        <h1 className="text-2xl font-extrabold text-dada-950">Global Repayment Reconciliation Overview</h1>
        <p className="text-xs text-slate-500">
          Cross-employer ledger verifying employer salary deductions remitted directly to partner Lender escrow accounts.
        </p>
      </div>

      {/* Metrics */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        <div className="bg-white p-6 rounded-2xl border border-slate-200 shadow-sm space-y-2">
          <span className="text-xs font-semibold text-slate-500 uppercase">Total Remittances Tracked</span>
          <div className="text-3xl font-extrabold text-dada-950">{remittances.length}</div>
          <p className="text-[11px] text-emerald-600 font-semibold">Matched against partner Lender ledgers</p>
        </div>

        <div className="bg-white p-6 rounded-2xl border border-slate-200 shadow-sm space-y-2">
          <span className="text-xs font-semibold text-slate-500 uppercase">Unresolved Exceptions</span>
          <div className="text-3xl font-extrabold text-rose-600">
            {exceptions.filter((e) => e.status !== 'RESOLVED').length}
          </div>
          <p className="text-[11px] text-slate-400">Overdraws or variance flags</p>
        </div>

        <div className="bg-white p-6 rounded-2xl border border-slate-200 shadow-sm space-y-2">
          <span className="text-xs font-semibold text-slate-500 uppercase">Custody Model</span>
          <div className="text-xl font-extrabold text-dada-950">Zero Escrow Custody</div>
          <p className="text-[11px] text-slate-400">Dada acts solely as LSP technology layer</p>
        </div>
      </div>

      {/* Interactive Reconciliation Graphs */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-7">
          <ChartCard
            title="Remittance Volume per UTR Instance (₹)"
            subtitle="Click any UTR bar to inspect employer & Lender settlement details"
            selectedLabel={selectedRemittance?.utrNumber}
            onClearSelection={() => setSelectedRemittance(null)}
            isEmpty={remittanceChartData.length === 0}
          >
            <InteractiveBarChart
              data={remittanceChartData}
              xKey="label"
              series={[{ key: 'amountInr', label: 'Remitted (₹)', color: CHART_PALETTE.emerald }]}
              valueFormatter={formatRupeesFull}
              yAxisFormatter={formatRupeesCompact}
              selectedKeyValue={selectedRemittance?.utrNumber || null}
              colorByRow={(row) => getStatusChartColor(row.status)}
              onSelect={(row) => setSelectedRemittance(row.raw)}
            />
          </ChartCard>
        </div>

        <div className="lg:col-span-5">
          <ChartCard
            title="Reconciliation Exceptions Split"
            subtitle="Click a slice to inspect open vs resolved variances"
            selectedLabel={selectedExceptionStatus}
            onClearSelection={() => setSelectedExceptionStatus(null)}
            isEmpty={excPieData.length === 0}
            emptyMessage="Zero reconciliation exceptions across all employers."
          >
            <InteractivePieChart
              data={excPieData}
              centerLabel="Exceptions"
              selectedName={selectedExceptionStatus}
              onSelect={(slice) =>
                setSelectedExceptionStatus((prev) => (prev === slice.name ? null : slice.name))
              }
            />
          </ChartCard>
        </div>
      </div>

      {selectedRemittance && (
        <InstanceDetailBanner
          title={`UTR ${selectedRemittance.utrNumber}`}
          badge={selectedRemittance.status}
          subtitle={selectedRemittance.organization?.name || 'Corporate Employer'}
          onClose={() => setSelectedRemittance(null)}
          items={[
            { label: 'UTR Reference', value: selectedRemittance.utrNumber, mono: true },
            { label: 'Employer', value: selectedRemittance.organization?.name || 'N/A' },
            { label: 'Partner Lender', value: selectedRemittance.nbfcPartner?.name || 'InCred Financial Services Ltd' },
            { label: 'Remitted Amount', value: formatINR(selectedRemittance.remittedAmountPaise || 0) },
            { label: 'Status', value: selectedRemittance.status },
            { label: 'Timestamp', value: new Date(selectedRemittance.createdAt).toLocaleString('en-IN') },
          ]}
        />
      )}

      {filteredExceptions.length > 0 && (
        <div className="bg-white rounded-2xl border border-slate-200 p-6 shadow-sm space-y-3">
          <h3 className="font-bold text-sm text-dada-950">
            Reconciliation Exceptions ({filteredExceptions.length})
          </h3>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 border-y border-slate-200 text-slate-600 font-semibold">
                <tr>
                  <th className="py-2.5 px-3">Type</th>
                  <th className="py-2.5 px-3">Variance</th>
                  <th className="py-2.5 px-3">Reason</th>
                  <th className="py-2.5 px-3">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredExceptions.map((exc) => (
                  <tr key={exc.id}>
                    <td className="py-2.5 px-3 font-bold text-rose-700">{exc.exceptionType}</td>
                    <td className="py-2.5 px-3 font-mono font-bold">{formatINR(exc.discrepancyPaise || 0)}</td>
                    <td className="py-2.5 px-3 text-slate-600">{exc.reason}</td>
                    <td className="py-2.5 px-3 font-bold">{exc.status}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
      <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden shadow-sm space-y-3 p-6">
        <h3 className="font-bold text-sm text-dada-950">Cross-Corporate Remittance UTRs</h3>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 border-y border-slate-200 text-slate-600 font-semibold">
              <tr>
                <th className="py-3 px-4">UTR Number</th>
                <th className="py-3 px-4">Employer</th>
                <th className="py-3 px-4">Partner Lender</th>
                <th className="py-3 px-4">Amount</th>
                <th className="py-3 px-4">Status</th>
                <th className="py-3 px-4">Timestamp</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-slate-700">
              {remittances.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-6 text-center text-slate-400">
                    No remittances recorded yet.
                  </td>
                </tr>
              ) : (
                remittances.map((r) => (
                  <tr key={r.id} className="hover:bg-slate-50">
                    <td className="py-3.5 px-4 font-mono font-bold text-slate-900">{r.utrNumber}</td>
                    <td className="py-3.5 px-4 font-semibold text-dada-950">{r.organization?.name || 'N/A'}</td>
                    <td className="py-3.5 px-4">{r.nbfcPartner?.name || 'InCred Financial Services Ltd'}</td>
                    <td className="py-3.5 px-4 font-bold text-slate-900">{formatINR(r.remittedAmountPaise)}</td>
                    <td className="py-3.5 px-4">
                      <span className="px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 font-bold text-[10px]">
                        {r.status}
                      </span>
                    </td>
                    <td className="py-3.5 px-4 text-slate-400 font-mono text-[11px]">
                      {new Date(r.createdAt).toLocaleDateString('en-IN')}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
