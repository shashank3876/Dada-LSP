'use client';

import React, { useEffect, useState } from 'react';
import { apiRequest } from '@/lib/api';
import { formatINR, formatApplicationStatus } from '@/lib/utils';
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

export default function HrLoanRequestsPage() {
  const [applications, setApplications] = useState<any[]>([]);
  const [filterProduct, setFilterProduct] = useState('ALL');
  const [filterStatus, setFilterStatus] = useState<string | null>(null);
  const [inspectedApp, setInspectedApp] = useState<any>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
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
    load();
  }, []);

  const productFiltered = applications.filter((a) =>
    filterProduct === 'ALL' ? true : a.productType === filterProduct,
  );

  const filtered = productFiltered.filter((a) =>
    filterStatus ? a.status === filterStatus : true,
  );

  if (loading) {
    return <div className="p-8 text-center text-sm font-semibold text-slate-500">Loading loan requests...</div>;
  }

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
    tooltipMeta: 'Click bar to inspect request details',
    raw: app,
  }));

  return (
    <div className="space-y-6 max-w-6xl">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-extrabold text-dada-950">Employee Credit Requests</h1>
          <p className="text-xs text-slate-500">
            Real-time status of Earned Wage Access withdrawals and personal loans underwritten by partner Lenders.
          </p>
        </div>
        <div className="flex items-center gap-2 text-xs">
          <button
            onClick={() => setFilterProduct('ALL')}
            className={`px-3 py-1.5 rounded-lg font-bold ${
              filterProduct === 'ALL' ? 'bg-dada-900 text-white' : 'bg-slate-100 text-slate-700'
            }`}
          >
            All Products
          </button>
          <button
            onClick={() => setFilterProduct('EWA')}
            className={`px-3 py-1.5 rounded-lg font-bold ${
              filterProduct === 'EWA' ? 'bg-emerald-600 text-white' : 'bg-slate-100 text-slate-700'
            }`}
          >
            EWA Only
          </button>
          <button
            onClick={() => setFilterProduct('PAYROLL_LOAN')}
            className={`px-3 py-1.5 rounded-lg font-bold ${
              filterProduct === 'PAYROLL_LOAN' ? 'bg-blue-600 text-white' : 'bg-slate-100 text-slate-700'
            }`}
          >
            Payroll Loans
          </button>
        </div>
      </div>

      {/* Interactive Credit Request Charts */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-7">
          <ChartCard
            title="Requested Credit per Application Instance (₹)"
            subtitle="Click any application bar to inspect employee request details"
            selectedLabel={inspectedApp?.applicationNumber || filterStatus}
            onClearSelection={() => {
              setInspectedApp(null);
              setFilterStatus(null);
            }}
            isEmpty={instanceBarData.length === 0}
          >
            <InteractiveBarChart
              data={instanceBarData}
              xKey="label"
              series={[{ key: 'amountInr', label: 'Requested (₹)', color: CHART_PALETTE.blue }]}
              valueFormatter={formatRupeesFull}
              yAxisFormatter={formatRupeesCompact}
              selectedKeyValue={inspectedApp?.applicationNumber || null}
              colorByRow={(row) => getStatusChartColor(row.status)}
              onSelect={(row) => setInspectedApp(row.raw)}
            />
          </ChartCard>
        </div>

        <div className="lg:col-span-5">
          <ChartCard
            title="Requests by Status"
            subtitle="Click a status slice to filter the requests table"
            selectedLabel={filterStatus}
            onClearSelection={() => setFilterStatus(null)}
            isEmpty={statusPieData.length === 0}
          >
            <InteractivePieChart
              data={statusPieData}
              centerLabel="Requests"
              selectedName={filterStatus}
              onSelect={(slice) =>
                setFilterStatus((prev) => (prev === slice.name ? null : slice.name))
              }
            />
          </ChartCard>
        </div>
      </div>

      {inspectedApp && (
        <InstanceDetailBanner
          title={`Application ${inspectedApp.applicationNumber}`}
          badge={inspectedApp.status}
          subtitle={`${inspectedApp.employee?.firstName || ''} ${inspectedApp.employee?.lastName || ''}`.trim()}
          onClose={() => setInspectedApp(null)}
          items={[
            { label: 'Employee Code', value: inspectedApp.employee?.employeeCode || 'N/A', mono: true },
            { label: 'Product', value: inspectedApp.productType },
            { label: 'Requested Amount', value: formatINR(inspectedApp.requestedAmountPaise || 0) },
            {
              label: 'Submitted Date',
              value: new Date(inspectedApp.createdAt).toLocaleDateString('en-IN'),
            },
          ]}
        />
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
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 text-slate-700">
            {filtered.length === 0 ? (
              <tr>
                <td colSpan={6} className="py-8 text-center text-slate-400">
                  No applications found for this filter.
                </td>
              </tr>
            ) : (
              filtered.map((app) => (
                <tr key={app.id} className="hover:bg-slate-50">
                  <td className="py-3.5 px-4 font-mono font-bold text-dada-950">{app.applicationNumber}</td>
                  <td className="py-3.5 px-4 font-semibold text-slate-900">
                    {app.employee?.firstName} {app.employee?.lastName}
                    <div className="text-[10px] text-slate-400 font-mono">{app.employee?.employeeCode}</div>
                  </td>
                  <td className="py-3.5 px-4 font-bold">{app.productType}</td>
                  <td className="py-3.5 px-4 font-bold text-slate-900">{formatINR(app.requestedAmountPaise)}</td>
                  <td className="py-3.5 px-4">
                    <span
                      className={`px-2 py-0.5 rounded-full font-bold text-[10px] ${
                        app.status === 'DISBURSED'
                          ? 'bg-emerald-100 text-emerald-800'
                          : app.status === 'APPROVED'
                          ? 'bg-blue-100 text-blue-800'
                          : 'bg-amber-100 text-amber-800'
                      }`}
                    >
                      {formatApplicationStatus(app.status)}
                    </span>
                  </td>
                  <td className="py-3.5 px-4 text-slate-400 font-mono text-[11px]">
                    {new Date(app.createdAt).toLocaleDateString('en-IN')}
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
