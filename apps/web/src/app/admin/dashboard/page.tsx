'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Landmark, TrendingUp, Zap } from 'lucide-react';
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

export default function AdminDashboardPage() {
  const router = useRouter();
  const [stats, setStats] = useState<any>(null);
  const [applications, setApplications] = useState<any[]>([]);
  const [organizations, setOrganizations] = useState<any[]>([]);
  const [remittances, setRemittances] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  const [selectedStatus, setSelectedStatus] = useState<string | null>(null);
  const [selectedProduct, setSelectedProduct] = useState<string | null>(null);
  const [inspectedApp, setInspectedApp] = useState<any>(null);

  useEffect(() => {
    async function load() {
      try {
        const [adminStats, apps, orgs, rems] = await Promise.all([
          apiRequest('/reports/admin').catch(() => null),
          apiRequest('/loan-applications').catch(() => []),
          apiRequest('/organizations').catch(() => []),
          apiRequest('/reconciliation/remittances').catch(() => []),
        ]);
        setStats(adminStats);
        setApplications(apps || []);
        setOrganizations(orgs || []);
        setRemittances(rems || []);
      } catch (e) {
        console.error(e);
      } finally {
        setLoading(false);
      }
    }
    load();
  }, []);

  if (loading) return <div className="p-8 text-center text-sm">Loading admin analytics...</div>;

  const productData = [
    {
      product: 'EWA Advances',
      code: 'EWA',
      total: stats?.productBreakdown?.ewa?.total ?? applications.filter((a) => a.productType === 'EWA').length,
      disbursed:
        stats?.productBreakdown?.ewa?.disbursed ??
        applications.filter((a) => a.productType === 'EWA' && a.status === 'DISBURSED').length,
      pending:
        stats?.productBreakdown?.ewa?.pending ??
        applications.filter((a) => a.productType === 'EWA' && !['DISBURSED', 'REJECTED', 'CANCELLED'].includes(a.status)).length,
      tooltipTitle: 'Earned Wage Access (0% Interest)',
      tooltipMeta: 'Click to filter or view EWA portfolio',
    },
    {
      product: 'Payroll Loans',
      code: 'PAYROLL_LOAN',
      total:
        stats?.productBreakdown?.payrollLoan?.total ??
        applications.filter((a) => a.productType === 'PAYROLL_LOAN').length,
      disbursed:
        stats?.productBreakdown?.payrollLoan?.disbursed ??
        applications.filter((a) => a.productType === 'PAYROLL_LOAN' && a.status === 'DISBURSED').length,
      pending:
        stats?.productBreakdown?.payrollLoan?.pending ??
        applications.filter((a) => a.productType === 'PAYROLL_LOAN' && !['DISBURSED', 'REJECTED', 'CANCELLED'].includes(a.status)).length,
      tooltipTitle: 'Corporate Payroll Loans (EMI)',
      tooltipMeta: 'Click to filter or view Payroll Loan portfolio',
    },
  ];

  const statusCounts = applications.reduce<Record<string, number>>((acc, app) => {
    const key = app.status || 'UNKNOWN';
    acc[key] = (acc[key] || 0) + 1;
    return acc;
  }, {});

  const statusPieData = Object.entries(statusCounts).map(([name, value]) => ({
    name,
    value,
    color: getStatusChartColor(name),
  }));

  const filteredApps = applications.filter((app) => {
    if (selectedStatus && app.status !== selectedStatus) return false;
    if (selectedProduct && app.productType !== selectedProduct) return false;
    return true;
  });

  const appInstanceData = filteredApps.map((app) => ({
    id: app.id,
    label: app.applicationNumber,
    amountInr: Math.round((app.requestedAmountPaise || 0) / 100),
    status: app.status,
    tooltipTitle: `${app.applicationNumber} • ${app.employee?.firstName || ''} ${app.employee?.lastName || ''}`.trim(),
    tooltipSubtitle: `${app.productType} • ${app.status.replace(/NBFC_REVIEW_PENDING/g, 'Lender Review Pending').replace(/SENT_TO_NBFC/g, 'Sent to Lender').replace(/_/g, ' ')}`,
    tooltipMeta: 'Click bar to inspect full application instance',
    raw: app,
  }));

  const orgChartData = organizations.map((org) => ({
    label: org.code || org.name,
    employees: org._count?.employees || 0,
    applications: org._count?.loanApplications || 0,
    tooltipTitle: org.name,
    tooltipSubtitle: `CIN: ${org.cinNumber || 'N/A'}`,
  }));

  const remittanceChartData = remittances.map((r) => ({
    label: r.utrNumber,
    amountInr: Math.round((r.remittedAmountPaise || 0) / 100),
    tooltipTitle: `UTR: ${r.utrNumber}`,
    tooltipSubtitle: `${r.organization?.name || 'Employer'} • ${r.status}`,
  }));

  return (
    <div className="space-y-8 max-w-6xl">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-extrabold text-dada-950">Executive LSP Dashboard</h1>
          <p className="text-xs text-slate-500">
            Interactive platform-wide portfolio metrics across corporate employers, loan instances, and partner Lenders.
          </p>
        </div>
        <div className="flex items-center gap-3">
          <Link
            href="/admin/nbfc-partners"
            className="px-4 py-2 bg-purple-600 hover:bg-purple-700 text-white font-bold rounded-xl text-xs transition-all shadow flex items-center gap-1.5"
          >
            <Landmark className="w-4 h-4" />
            <span>Lender Partner Simulator</span>
          </Link>
        </div>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-1 md:grid-cols-4 gap-6">
        <div className="bg-white p-6 rounded-2xl border border-slate-200 shadow-sm space-y-2">
          <span className="text-xs font-bold text-slate-500 uppercase">Total Organizations</span>
          <div className="text-3xl font-extrabold text-dada-950">{stats?.kpi?.totalOrganizations ?? organizations.length}</div>
          <div className="text-xs text-slate-500">Corporate employers</div>
        </div>

        <div className="bg-white p-6 rounded-2xl border border-slate-200 shadow-sm space-y-2">
          <span className="text-xs font-bold text-slate-500 uppercase">Registered Employees</span>
          <div className="text-3xl font-extrabold text-dada-950">{stats?.kpi?.totalRegisteredEmployees ?? 0}</div>
          <div className="text-xs text-emerald-600 font-semibold">100% KYC verified</div>
        </div>

        <div className="bg-white p-6 rounded-2xl border border-slate-200 shadow-sm space-y-2">
          <span className="text-xs font-bold text-slate-500 uppercase">Total Disbursed Volume</span>
          <div className="text-3xl font-extrabold text-emerald-600">{formatINR(stats?.kpi?.totalDisbursedPaise ?? 0)}</div>
          <div className="text-xs text-slate-500">Disbursed by partner Lenders</div>
        </div>

        <div className="bg-white p-6 rounded-2xl border border-slate-200 shadow-sm space-y-2">
          <span className="text-xs font-bold text-slate-500 uppercase">Lender Approval Rate</span>
          <div className="text-3xl font-extrabold text-dada-950">{stats?.nbfcApprovalRate || '94.2%'}</div>
          <div className="text-xs text-emerald-600 font-semibold">InCred Finance Active</div>
        </div>
      </div>

      {/* Row 1: Portfolio Split & Status Mix */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-7">
          <ChartCard
            title="Product Portfolio Breakdown (EWA vs Payroll Loans)"
            subtitle="Hover to compare counts • Click a product bar to filter application instances below"
            selectedLabel={selectedProduct}
            onClearSelection={() => setSelectedProduct(null)}
          >
            <InteractiveBarChart
              data={productData}
              xKey="product"
              series={[
                { key: 'total', label: 'Total Requests', color: CHART_PALETTE.blue },
                { key: 'disbursed', label: 'Disbursed', color: CHART_PALETTE.emerald },
                { key: 'pending', label: 'In Progress', color: CHART_PALETTE.amber },
              ]}
              selectedKeyValue={
                selectedProduct === 'EWA'
                  ? 'EWA Advances'
                  : selectedProduct === 'PAYROLL_LOAN'
                  ? 'Payroll Loans'
                  : null
              }
              onSelect={(row) =>
                setSelectedProduct((prev) => (prev === row.code ? null : row.code))
              }
            />
          </ChartCard>
        </div>

        <div className="lg:col-span-5">
          <ChartCard
            title="Applications by Status"
            subtitle="Click any slice or pill to filter the instance chart"
            selectedLabel={selectedStatus}
            onClearSelection={() => setSelectedStatus(null)}
            isEmpty={statusPieData.length === 0}
          >
            <InteractivePieChart
              data={statusPieData}
              centerLabel="Applications"
              selectedName={selectedStatus}
              onSelect={(slice) =>
                setSelectedStatus((prev) => (prev === slice.name ? null : slice.name))
              }
            />
          </ChartCard>
        </div>
      </div>

      {/* Row 2: Per-Instance Loan Application Chart */}
      <ChartCard
        title="Loan Applications by Individual Instance (₹)"
        subtitle="Each bar represents an individual employee loan application colored by status"
        interactiveHint="Click any application bar to inspect full details"
        selectedLabel={inspectedApp?.applicationNumber}
        onClearSelection={() => setInspectedApp(null)}
        isEmpty={appInstanceData.length === 0}
        emptyMessage="No applications match the active chart filters."
      >
        <InteractiveBarChart
          data={appInstanceData}
          xKey="label"
          series={[{ key: 'amountInr', label: 'Requested Amount', color: CHART_PALETTE.emerald }]}
          valueFormatter={formatRupeesFull}
          yAxisFormatter={formatRupeesCompact}
          selectedKeyValue={inspectedApp?.applicationNumber || null}
          colorByRow={(row) => getStatusChartColor(row.status)}
          onSelect={(row) => setInspectedApp(row.raw)}
        />

        {inspectedApp && (
          <InstanceDetailBanner
            title={`Application ${inspectedApp.applicationNumber}`}
            badge={inspectedApp.status}
            subtitle={`${inspectedApp.employee?.firstName || ''} ${inspectedApp.employee?.lastName || ''}`.trim()}
            onClose={() => setInspectedApp(null)}
            actionLabel="Open in Oversight"
            onAction={() => router.push('/admin/loan-applications')}
            items={[
              { label: 'Employee Code', value: inspectedApp.employee?.employeeCode || 'N/A', mono: true },
              { label: 'Product', value: inspectedApp.productType },
              { label: 'Requested', value: formatINR(inspectedApp.requestedAmountPaise || 0) },
              {
                label: 'Approved',
                value: inspectedApp.approvedAmountPaise
                  ? formatINR(inspectedApp.approvedAmountPaise)
                  : 'Pending',
              },
              { label: 'Lending Partner', value: inspectedApp.nbfcPartner?.name || 'InCred Financial Services Ltd' },
              { label: 'Tenure', value: `${inspectedApp.tenureMonths || 1} month(s)` },
              { label: 'Interest Rate', value: `${inspectedApp.interestRatePercent ?? 0}% p.a.` },
              {
                label: 'Created',
                value: new Date(inspectedApp.createdAt).toLocaleDateString('en-IN'),
              },
            ]}
          />
        )}
      </ChartCard>

      {/* Row 3: Corporate Organizations & Remittances */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <ChartCard
          title="Corporate Employers: Roster vs Loan Activity"
          subtitle="Employees and credit applications per onboarded organization"
          interactiveHint="Hover for CIN & counts"
          isEmpty={orgChartData.length === 0}
        >
          <InteractiveBarChart
            data={orgChartData}
            xKey="label"
            series={[
              { key: 'employees', label: 'Employees', color: CHART_PALETTE.indigo },
              { key: 'applications', label: 'Applications', color: CHART_PALETTE.cyan },
            ]}
          />
        </ChartCard>

        <ChartCard
          title="Employer Remittances by UTR (₹)"
          subtitle="Direct-to-Lender escrow repayments tracked globally"
          interactiveHint="Hover for employer & UTR details"
          isEmpty={remittanceChartData.length === 0}
          emptyMessage="No employer remittances recorded yet."
        >
          <InteractiveBarChart
            data={remittanceChartData}
            xKey="label"
            series={[{ key: 'amountInr', label: 'Remitted Amount', color: CHART_PALETTE.emerald }]}
            valueFormatter={formatRupeesFull}
            yAxisFormatter={formatRupeesCompact}
          />
        </ChartCard>
      </div>

      {/* Product Split Summary Cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        <div className="bg-white p-6 rounded-2xl border border-slate-200 shadow-sm space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="font-bold text-sm text-dada-950 flex items-center gap-2">
              <Zap className="w-4 h-4 text-emerald-600" />
              <span>Earned Wage Access (EWA) Portfolio</span>
            </h3>
            <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-emerald-100 text-emerald-800">
              0% Interest
            </span>
          </div>
          <div className="grid grid-cols-3 gap-2 text-center text-xs">
            <div className="p-3 bg-slate-50 rounded-xl">
              <div className="text-slate-500">Total Requests</div>
              <div className="text-lg font-bold text-slate-900 mt-1">{productData[0].total}</div>
            </div>
            <div className="p-3 bg-slate-50 rounded-xl">
              <div className="text-slate-500">Disbursed</div>
              <div className="text-lg font-bold text-emerald-600 mt-1">{productData[0].disbursed}</div>
            </div>
            <div className="p-3 bg-slate-50 rounded-xl">
              <div className="text-slate-500">Pending</div>
              <div className="text-lg font-bold text-amber-600 mt-1">{productData[0].pending}</div>
            </div>
          </div>
        </div>

        <div className="bg-white p-6 rounded-2xl border border-slate-200 shadow-sm space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="font-bold text-sm text-dada-950 flex items-center gap-2">
              <TrendingUp className="w-4 h-4 text-dada-700" />
              <span>Corporate Payroll Loans Portfolio</span>
            </h3>
            <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-blue-100 text-blue-800">
              EMI Personal Loans
            </span>
          </div>
          <div className="grid grid-cols-3 gap-2 text-center text-xs">
            <div className="p-3 bg-slate-50 rounded-xl">
              <div className="text-slate-500">Total Requests</div>
              <div className="text-lg font-bold text-slate-900 mt-1">{productData[1].total}</div>
            </div>
            <div className="p-3 bg-slate-50 rounded-xl">
              <div className="text-slate-500">Disbursed</div>
              <div className="text-lg font-bold text-emerald-600 mt-1">{productData[1].disbursed}</div>
            </div>
            <div className="p-3 bg-slate-50 rounded-xl">
              <div className="text-slate-500">Pending Offer</div>
              <div className="text-lg font-bold text-amber-600 mt-1">{productData[1].pending}</div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
