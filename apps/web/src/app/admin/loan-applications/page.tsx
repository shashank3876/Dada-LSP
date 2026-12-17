'use client';

import React, { useEffect, useState } from 'react';
import { ShieldAlert } from 'lucide-react';
import { apiRequest } from '@/lib/api';
import { formatINR, formatApplicationStatus } from '@/lib/utils';
import {
  IncredLifecycleStepper,
  buildIncredStepsFromApplication,
} from '@/components/incred/IncredLifecycleStepper';
import {
  CHART_PALETTE,
  ChartCard,
  InteractiveBarChart,
  InteractivePieChart,
  formatRupeesCompact,
  formatRupeesFull,
  getStatusChartColor,
} from '@/components/charts/InteractiveCharts';

export default function AdminApplicationsPage() {
  const [applications, setApplications] = useState<any[]>([]);
  const [filterProduct, setFilterProduct] = useState('ALL');
  const [filterStatus, setFilterStatus] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [selectedApp, setSelectedApp] = useState<any>(null);

  async function load() {
    try {
      const res = await apiRequest('/loan-applications');
      setApplications(res || []);
    } catch (e) {
      console.error(e);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    load();
  }, []);

  const productFiltered = applications.filter((a) =>
    filterProduct === 'ALL' ? true : a.productType === filterProduct,
  );

  const filtered = productFiltered.filter((a) =>
    filterStatus ? a.status === filterStatus : true,
  );

  const statusCounts = productFiltered.reduce<Record<string, number>>((acc, a) => {
    acc[a.status] = (acc[a.status] || 0) + 1;
    return acc;
  }, {});

  const statusPieData = Object.entries(statusCounts).map(([name, value]) => ({
    name,
    value,
    color: getStatusChartColor(name),
  }));

  const instanceBarData = filtered.map((app) => ({
    label: app.applicationNumber,
    amountInr: Math.round((app.requestedAmountPaise || 0) / 100),
    status: app.status,
    tooltipTitle: `${app.applicationNumber} • ${app.employee?.firstName || ''} ${app.employee?.lastName || ''}`.trim(),
    tooltipSubtitle: `${app.productType} • ${formatApplicationStatus(app.status)}`,
    tooltipMeta: 'Click bar to view loan lifecycle',
    raw: app,
  }));

  return (
    <div className="space-y-6 max-w-6xl">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-extrabold text-dada-950">Loan Application Oversight</h1>
          <p className="text-xs text-slate-500">
            System-wide read-only oversight of loan applications and lifecycle statuses across all onboarded employers.
          </p>
        </div>
        <div className="flex items-center gap-2 text-xs">
          <button
            onClick={() => setFilterProduct('ALL')}
            className={`px-3 py-1.5 rounded-lg font-bold ${filterProduct === 'ALL' ? 'bg-dada-900 text-white' : 'bg-slate-100 text-slate-700'}`}
          >
            All Products
          </button>
          <button
            onClick={() => setFilterProduct('EWA')}
            className={`px-3 py-1.5 rounded-lg font-bold ${filterProduct === 'EWA' ? 'bg-emerald-600 text-white' : 'bg-slate-100 text-slate-700'}`}
          >
            EWA Only
          </button>
          <button
            onClick={() => setFilterProduct('PAYROLL_LOAN')}
            className={`px-3 py-1.5 rounded-lg font-bold ${filterProduct === 'PAYROLL_LOAN' ? 'bg-blue-600 text-white' : 'bg-slate-100 text-slate-700'}`}
          >
            Payroll Loans
          </button>
        </div>
      </div>

      {/* Interactive Graphs */}
      {!loading && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-7">
            <ChartCard
              title="Requested Loan Amount per Application (₹)"
              subtitle="Click any bar to inspect loan lifecycle statuses and audit history"
              interactiveHint="Click bar to view lifecycle"
              selectedLabel={filterStatus}
              onClearSelection={() => setFilterStatus(null)}
              isEmpty={instanceBarData.length === 0}
            >
              <InteractiveBarChart
                data={instanceBarData}
                xKey="label"
                series={[{ key: 'amountInr', label: 'Requested (₹)', color: CHART_PALETTE.blue }]}
                valueFormatter={formatRupeesFull}
                yAxisFormatter={formatRupeesCompact}
                selectedKeyValue={selectedApp?.applicationNumber || null}
                colorByRow={(row) => getStatusChartColor(row.status)}
                onSelect={(row) => setSelectedApp(row.raw)}
              />
            </ChartCard>
          </div>

          <div className="lg:col-span-5">
            <ChartCard
              title="Applications by Status"
              subtitle="Click a slice to filter both the chart and oversight table"
              selectedLabel={filterStatus}
              onClearSelection={() => setFilterStatus(null)}
              isEmpty={statusPieData.length === 0}
            >
              <InteractivePieChart
                data={statusPieData}
                centerLabel="Total"
                selectedName={filterStatus}
                onSelect={(slice) =>
                  setFilterStatus((prev) => (prev === slice.name ? null : slice.name))
                }
              />
            </ChartCard>
          </div>
        </div>
      )}

      <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden shadow-sm">
        <table className="w-full text-left text-xs">
          <thead className="bg-slate-50 border-b border-slate-200 text-slate-600 font-semibold">
            <tr>
              <th className="py-3.5 px-4">Application Number</th>
              <th className="py-3.5 px-4">Employee</th>
              <th className="py-3.5 px-4">Product</th>
              <th className="py-3.5 px-4">Requested</th>
              <th className="py-3.5 px-4">Status</th>
              <th className="py-3.5 px-4">Date</th>
              <th className="py-3.5 px-4">Action</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 text-slate-700">
            {filtered.map((app) => (
              <tr key={app.id} className="hover:bg-slate-50">
                <td className="py-3.5 px-4 font-mono font-bold text-dada-950">{app.applicationNumber}</td>
                <td className="py-3.5 px-4 font-semibold text-slate-900">
                  {app.employee?.firstName} {app.employee?.lastName}
                  <div className="text-[10px] text-slate-400 font-mono">{app.employee?.employeeCode}</div>
                </td>
                <td className="py-3.5 px-4 font-bold">{app.productType}</td>
                <td className="py-3.5 px-4 font-bold text-slate-900">{formatINR(app.requestedAmountPaise)}</td>
                <td className="py-3.5 px-4">
                  <span className={`px-2 py-0.5 rounded-full font-bold text-[10px] ${
                    app.status === 'DISBURSED'
                      ? 'bg-emerald-100 text-emerald-800'
                      : app.status === 'APPROVED'
                      ? 'bg-blue-100 text-blue-800'
                      : 'bg-amber-100 text-amber-800'
                  }`}>
                    {formatApplicationStatus(app.status)}
                  </span>
                </td>
                <td className="py-3.5 px-4 text-slate-500">
                  {new Date(app.createdAt).toLocaleDateString('en-IN')}
                </td>
                <td className="py-3.5 px-4">
                  <button
                    type="button"
                    onClick={() => setSelectedApp(app)}
                    className="px-2.5 py-1 rounded bg-slate-900 hover:bg-slate-800 text-white font-bold text-[11px]"
                  >
                    View Lifecycle
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Read-Only Loan Lifecycle Modal */}
      {selectedApp && (() => {
        const currentStatus = String(selectedApp.status || '').toUpperCase();
        const isRejected =
          currentStatus === 'REJECTED' ||
          currentStatus === 'REJECTED_BY_BORROWER' ||
          currentStatus === 'CANCELLED' ||
          currentStatus === 'FAILED';
        const isDisbursed = currentStatus === 'DISBURSED';
        const isApproved =
          isDisbursed ||
          [
            'APPROVED',
            'OFFER_ACCEPTED',
            'ESIGN_PENDING',
            'MANDATE_PENDING',
            'READY_FOR_DISBURSEMENT',
            'DISBURSEMENT_PENDING',
          ].includes(currentStatus);
        const isSent =
          isApproved ||
          currentStatus === 'SENT_TO_NBFC' ||
          currentStatus === 'NBFC_REVIEW_PENDING' ||
          Boolean(selectedApp.nbfcApplicationRef);

        return (
          <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4">
            <div className="bg-white rounded-2xl max-w-2xl w-full max-h-[90vh] overflow-y-auto p-6 space-y-5 shadow-2xl">
              <div className="flex items-center justify-between pb-2 border-b border-slate-100">
                <h3 className="font-bold text-base text-dada-950">
                  Loan Lifecycle: {selectedApp.applicationNumber}
                </h3>
                <button
                  type="button"
                  onClick={() => setSelectedApp(null)}
                  className="text-slate-400 hover:text-slate-600 text-sm"
                >
                  ✕
                </button>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs bg-slate-50 p-3.5 rounded-xl border border-slate-200">
                <div>
                  <span className="text-slate-400 text-[10px]">Applicant:</span>
                  <div className="font-bold text-slate-900">
                    {selectedApp.employee?.firstName} {selectedApp.employee?.lastName}
                  </div>
                </div>
                <div>
                  <span className="text-slate-400 text-[10px]">Employer:</span>
                  <div className="font-bold text-slate-900">{selectedApp.organization?.name || '—'}</div>
                </div>
                <div>
                  <span className="text-slate-400 text-[10px]">Product:</span>
                  <div className="font-bold text-slate-900">{selectedApp.productType}</div>
                </div>
                <div>
                  <span className="text-slate-400 text-[10px]">Current Status:</span>
                  <div className="font-bold text-emerald-700">{formatApplicationStatus(selectedApp.status)}</div>
                </div>
                <div>
                  <span className="text-slate-400 text-[10px]">Requested Amount:</span>
                  <div className="font-bold text-slate-900">{formatINR(selectedApp.requestedAmountPaise)}</div>
                </div>
                <div>
                  <span className="text-slate-400 text-[10px]">Approved Amount:</span>
                  <div className="font-bold text-slate-900">
                    {selectedApp.approvedAmountPaise ? formatINR(selectedApp.approvedAmountPaise) : 'Pending'}
                  </div>
                </div>
                <div>
                  <span className="text-slate-400 text-[10px]">Partner Lender:</span>
                  <div className="font-bold text-slate-900">
                    {selectedApp.nbfcPartner?.name || 'InCred Financial Services Ltd'}
                  </div>
                </div>
                <div>
                  <span className="text-slate-400 text-[10px]">Lender App Ref:</span>
                  <div className="font-mono font-bold text-slate-900 truncate">
                    {selectedApp.nbfcApplicationRef || '—'}
                  </div>
                </div>
              </div>

              {/* Read-Only 4-Stage Visual Stepper */}
              <div className="py-1">
                <div className="grid grid-cols-4 gap-2 text-center text-xs">
                  <div className="space-y-1.5">
                    <div className="w-8 h-8 rounded-full bg-emerald-600 text-white flex items-center justify-center mx-auto font-bold text-xs">
                      ✓
                    </div>
                    <div className="font-bold text-slate-900">Submitted</div>
                  </div>
                  <div className="space-y-1.5">
                    <div
                      className={`w-8 h-8 rounded-full flex items-center justify-center mx-auto font-bold text-xs ${
                        isSent ? 'bg-emerald-600 text-white' : 'bg-slate-200 text-slate-500'
                      }`}
                    >
                      {isSent ? '✓' : '2'}
                    </div>
                    <div className="font-bold text-slate-900">Lender Review</div>
                  </div>
                  <div className="space-y-1.5">
                    <div
                      className={`w-8 h-8 rounded-full flex items-center justify-center mx-auto font-bold text-xs ${
                        isRejected
                          ? 'bg-rose-600 text-white'
                          : isApproved
                          ? 'bg-emerald-600 text-white'
                          : 'bg-slate-200 text-slate-500'
                      }`}
                    >
                      {isRejected ? '✕' : isApproved ? '✓' : '3'}
                    </div>
                    <div className="font-bold text-slate-900">{isRejected ? 'Declined' : 'Sanctioned'}</div>
                  </div>
                  <div className="space-y-1.5">
                    <div
                      className={`w-8 h-8 rounded-full flex items-center justify-center mx-auto font-bold text-xs ${
                        isDisbursed ? 'bg-emerald-600 text-white' : 'bg-slate-200 text-slate-500'
                      }`}
                    >
                      {isDisbursed ? '✓' : '4'}
                    </div>
                    <div className="font-bold text-slate-900">Disbursed</div>
                  </div>
                </div>
              </div>

              {selectedApp.productType === 'PAYROLL_LOAN' && selectedApp.nbfcApplicationRef && (
                <IncredLifecycleStepper
                  compact
                  steps={buildIncredStepsFromApplication(selectedApp)}
                  title="InCred Application Lifecycle"
                />
              )}

              {/* Audit History */}
              <div className="space-y-1.5 text-xs">
                <span className="font-bold text-slate-700">Lifecycle Audit History:</span>
                <div className="max-h-40 overflow-y-auto space-y-1.5 bg-slate-50 p-3 rounded-lg border border-slate-200 text-[11px] text-slate-600">
                  {selectedApp.statusHistory?.length ? (
                    selectedApp.statusHistory.map((h: any, i: number) => (
                      <div key={i} className="flex items-start gap-1.5">
                        <span className="text-slate-400 font-mono shrink-0">
                          [{new Date(h.createdAt).toLocaleString('en-IN')}]
                        </span>
                        <strong className="text-slate-800 shrink-0">
                          {formatApplicationStatus(h.toStatus)}
                          {h.changedByRole ? ` (${h.changedByRole})` : ''}:
                        </strong>
                        <span>{h.remarks}</span>
                      </div>
                    ))
                  ) : (
                    <div className="text-slate-400">No lifecycle transition records yet.</div>
                  )}
                </div>
              </div>

              <div className="p-2.5 rounded-lg bg-slate-50 border border-slate-200 text-slate-700 text-[11px] flex items-center gap-2">
                <ShieldAlert className="w-4 h-4 text-slate-500 shrink-0" />
                <span>
                  Read-Only Oversight: Admins can monitor loan lifecycle statuses and audit history, but cannot
                  manually modify or override any loan step.
                </span>
              </div>

              <div className="flex justify-end pt-1">
                <button
                  type="button"
                  onClick={() => setSelectedApp(null)}
                  className="px-5 py-2 rounded-lg bg-dada-900 hover:bg-dada-800 text-white font-bold text-xs"
                >
                  Close
                </button>
              </div>
            </div>
          </div>
        );
      })()}
    </div>
  );
}
