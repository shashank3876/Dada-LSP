'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { RotateCcw, RefreshCw, Calendar } from 'lucide-react';
import { apiRequest } from '@/lib/api';
import { formatINR } from '@/lib/utils';
import {
  CHART_COLOR_LIST,
  CHART_PALETTE,
  ChartCard,
  InstanceDetailBanner,
  InteractiveBarChart,
  InteractivePieChart,
  formatRupeesCompact,
  formatRupeesFull,
  getStatusChartColor,
} from '@/components/charts/InteractiveCharts';

export default function HrDashboardPage() {
  const [stats, setStats] = useState<any>(null);
  const [employees, setEmployees] = useState<any[]>([]);
  const [applications, setApplications] = useState<any[]>([]);
  const [salaries, setSalaries] = useState<any[]>([]);
  const [attendance, setAttendance] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  const [selectedDept, setSelectedDept] = useState<string | null>(null);
  const [inspectedEmployee, setInspectedEmployee] = useState<any>(null);
  const [inspectedApp, setInspectedApp] = useState<any>(null);

  useEffect(() => {
    async function load() {
      try {
        const [hrStats, emps, apps, sals, atts] = await Promise.all([
          apiRequest('/reports/hr').catch(() => null),
          apiRequest('/employees').catch(() => []),
          apiRequest('/loan-applications').catch(() => []),
          apiRequest('/salary?month=11&year=2026').catch(() => []),
          apiRequest('/attendance').catch(() => []),
        ]);
        setStats(hrStats);
        setEmployees(emps || []);
        setApplications(apps || []);
        setSalaries(sals || []);
        setAttendance(atts || []);
      } catch (err) {
        console.error(err);
      } finally {
        setLoading(false);
      }
    }
    load();
  }, []);

  if (loading) return <div className="p-8 text-center text-sm">Loading HR metrics...</div>;

  const deptCounts = employees.reduce<Record<string, number>>((acc, e) => {
    const dept = e.department || 'General';
    acc[dept] = (acc[dept] || 0) + 1;
    return acc;
  }, {});

  const deptPieData = Object.entries(deptCounts).map(([name, value], idx) => ({
    name,
    value,
    color: CHART_COLOR_LIST[idx % CHART_COLOR_LIST.length],
  }));

  const salaryChartData = salaries
    .filter((s) => (selectedDept ? (s.employee?.department || 'General') === selectedDept : true))
    .map((s) => {
      const empId = s.employeeId || s.employee?.id;
      const att = attendance.find((a) => a.employeeId === empId);
      const name = `${s.employee?.firstName || ''} ${s.employee?.lastName || ''}`.trim() || s.employee?.employeeCode;
      return {
        label: s.employee?.employeeCode || name,
        netInr: Math.round((s.monthlyNetPaise || 0) / 100),
        grossInr: Math.round((s.monthlyGrossPaise || 0) / 100),
        tooltipTitle: name,
        tooltipSubtitle: `${s.employee?.department || 'General'} • ${att ? `${att.totalApprovedWorkedDays} worked days` : 'Verified payroll'}`,
        tooltipMeta: 'Click bar to inspect employee instance',
        raw: { salary: s, attendance: att, employee: s.employee },
      };
    });

  const appChartData = applications.map((app) => ({
    label: app.applicationNumber,
    amountInr: Math.round((app.requestedAmountPaise || 0) / 100),
    status: app.status,
    tooltipTitle: `${app.applicationNumber} • ${app.employee?.firstName || ''} ${app.employee?.lastName || ''}`.trim(),
    tooltipSubtitle: `${app.productType} • ${app.status.replace(/NBFC_REVIEW_PENDING/g, 'Lender Review Pending').replace(/SENT_TO_NBFC/g, 'Sent to Lender').replace(/_/g, ' ')}`,
    tooltipMeta: 'Click bar to inspect credit request',
    raw: app,
  }));

  return (
    <div className="space-y-8 max-w-6xl">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-extrabold text-dada-950">Corporate HR &amp; Payroll Hub</h1>
          <p className="text-xs text-slate-500">
            Interactive workforce analytics, attendance tracking, lending policy caps, and payroll deduction reconciliation.
          </p>
        </div>
        <div className="flex items-center gap-3">
          <Link
            href="/hr/payroll/batches"
            className="px-4 py-2 bg-dada-900 hover:bg-dada-800 text-white font-bold rounded-xl text-xs transition-all shadow"
          >
            Generate Payroll Batch
          </Link>
          <Link
            href="/hr/employees/import"
            className="px-4 py-2 bg-white hover:bg-slate-100 text-slate-700 font-semibold rounded-xl text-xs transition-all border border-slate-300"
          >
            Import Employees CSV
          </Link>
        </div>
      </div>

      {/* KPI Stats */}
      <div className="grid grid-cols-1 md:grid-cols-4 gap-6">
        <div className="bg-white p-6 rounded-2xl border border-slate-200 shadow-sm space-y-2">
          <span className="text-xs font-bold text-slate-500 uppercase">Total Employees</span>
          <div className="text-3xl font-extrabold text-dada-950">{stats?.totalEmployees ?? employees.length}</div>
          <div className="text-xs text-emerald-600 font-semibold">{stats?.activeEmployees ?? employees.length} Active / Eligible</div>
        </div>

        <div className="bg-white p-6 rounded-2xl border border-slate-200 shadow-sm space-y-2">
          <span className="text-xs font-bold text-slate-500 uppercase">Active EWA Advances</span>
          <div className="text-3xl font-extrabold text-dada-950">{stats?.activeEwaWithdrawalsCount ?? 0}</div>
          <div className="text-xs text-slate-500">Auto-deducted on cutoff</div>
        </div>

        <div className="bg-white p-6 rounded-2xl border border-slate-200 shadow-sm space-y-2">
          <span className="text-xs font-bold text-slate-500 uppercase">Active Payroll Loans</span>
          <div className="text-3xl font-extrabold text-dada-950">{stats?.activePayrollLoansCount ?? 0}</div>
          <div className="text-xs text-slate-500">Multi-month EMI schedule</div>
        </div>

        <div className="bg-white p-6 rounded-2xl border border-slate-200 shadow-sm space-y-2">
          <span className="text-xs font-bold text-slate-500 uppercase">Upcoming Deductions</span>
          <div className="text-3xl font-extrabold text-dada-950">{formatINR(stats?.totalActiveObligationsPaise ?? 0)}</div>
          <div className="text-xs text-amber-600 font-semibold">Cutoff: 25th of month</div>
        </div>
      </div>

      {/* Interactive HR Graphs */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-5">
          <ChartCard
            title="Workforce by Department"
            subtitle="Click a department slice to filter employee payroll bars"
            selectedLabel={selectedDept}
            onClearSelection={() => setSelectedDept(null)}
            isEmpty={deptPieData.length === 0}
          >
            <InteractivePieChart
              data={deptPieData}
              centerLabel="Employees"
              selectedName={selectedDept}
              onSelect={(slice) =>
                setSelectedDept((prev) => (prev === slice.name ? null : slice.name))
              }
            />
          </ChartCard>
        </div>

        <div className="lg:col-span-7">
          <ChartCard
            title="Monthly Salary Breakdown per Employee (₹)"
            subtitle="Hover for department & attendance • Click any employee bar to inspect"
            selectedLabel={inspectedEmployee?.employee?.employeeCode || selectedDept}
            onClearSelection={() => {
              setInspectedEmployee(null);
              setSelectedDept(null);
            }}
            isEmpty={salaryChartData.length === 0}
          >
            <InteractiveBarChart
              data={salaryChartData}
              xKey="label"
              series={[
                { key: 'netInr', label: 'Monthly Net (₹)', color: CHART_PALETTE.emerald },
                { key: 'grossInr', label: 'Monthly Gross (₹)', color: CHART_PALETTE.blue },
              ]}
              valueFormatter={formatRupeesFull}
              yAxisFormatter={formatRupeesCompact}
              selectedKeyValue={inspectedEmployee?.employee?.employeeCode || null}
              onSelect={(row) => setInspectedEmployee(row.raw)}
            />
          </ChartCard>
        </div>
      </div>

      {inspectedEmployee && (
        <InstanceDetailBanner
          title={`${inspectedEmployee.employee?.firstName || ''} ${inspectedEmployee.employee?.lastName || ''}`.trim()}
          badge={inspectedEmployee.employee?.department || 'Employee'}
          subtitle={inspectedEmployee.employee?.employeeCode}
          onClose={() => setInspectedEmployee(null)}
          items={[
            { label: 'Employee Code', value: inspectedEmployee.employee?.employeeCode || 'N/A', mono: true },
            { label: 'Monthly Net', value: formatINR(inspectedEmployee.salary?.monthlyNetPaise || 0) },
            { label: 'Monthly Gross', value: formatINR(inspectedEmployee.salary?.monthlyGrossPaise || 0) },
            {
              label: 'Worked Days',
              value: inspectedEmployee.attendance
                ? `${inspectedEmployee.attendance.totalApprovedWorkedDays} / ${inspectedEmployee.attendance.totalPayableDays}`
                : 'N/A',
            },
          ]}
        />
      )}

      <ChartCard
        title="Employee Credit Requests by Instance (₹)"
        subtitle="Real-time EWA & Payroll Loan requests across your corporate roster"
        selectedLabel={inspectedApp?.applicationNumber}
        onClearSelection={() => setInspectedApp(null)}
        isEmpty={appChartData.length === 0}
        emptyMessage="No employee credit applications submitted yet."
      >
        <InteractiveBarChart
          data={appChartData}
          xKey="label"
          series={[{ key: 'amountInr', label: 'Requested (₹)', color: CHART_PALETTE.emerald }]}
          valueFormatter={formatRupeesFull}
          yAxisFormatter={formatRupeesCompact}
          selectedKeyValue={inspectedApp?.applicationNumber || null}
          colorByRow={(row) => getStatusChartColor(row.status)}
          onSelect={(row) => setInspectedApp(row.raw)}
        />

        {inspectedApp && (
          <InstanceDetailBanner
            title={`Request ${inspectedApp.applicationNumber}`}
            badge={inspectedApp.status}
            subtitle={`${inspectedApp.employee?.firstName || ''} ${inspectedApp.employee?.lastName || ''}`.trim()}
            onClose={() => setInspectedApp(null)}
            items={[
              { label: 'Employee Code', value: inspectedApp.employee?.employeeCode || 'N/A', mono: true },
              { label: 'Product', value: inspectedApp.productType },
              { label: 'Requested Amount', value: formatINR(inspectedApp.requestedAmountPaise || 0) },
              { label: 'Created Date', value: new Date(inspectedApp.createdAt).toLocaleDateString('en-IN') },
            ]}
          />
        )}
      </ChartCard>

      {/* Quick Action Cards */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        <Link href="/hr/attendance" className="bg-white p-6 rounded-2xl border border-slate-200 shadow-sm hover:border-emerald-500 transition-all space-y-3">
          <div className="w-10 h-10 rounded-xl bg-emerald-100 text-emerald-800 flex items-center justify-center font-bold">
            <Calendar className="w-5 h-5" />
          </div>
          <h3 className="font-bold text-base text-dada-950">Attendance &amp; Leave Audit</h3>
          <p className="text-xs text-slate-500 leading-relaxed">
            Review monthly approved days worked. Correct attendance with automated EWA remaining limit recalculation.
          </p>
        </Link>

        <Link href="/hr/payroll/batches" className="bg-white p-6 rounded-2xl border border-slate-200 shadow-sm hover:border-dada-900 transition-all space-y-3">
          <div className="w-10 h-10 rounded-xl bg-dada-100 text-dada-800 flex items-center justify-center font-bold">
            <RefreshCw className="w-5 h-5" />
          </div>
          <h3 className="font-bold text-base text-dada-950">Payroll Deduction Batches</h3>
          <p className="text-xs text-slate-500 leading-relaxed">
            Generate employee-wise salary deduction batches and export formatted CSV ledgers for salary processing.
          </p>
        </Link>

        <Link href="/hr/payroll/reconciliation" className="bg-white p-6 rounded-2xl border border-slate-200 shadow-sm hover:border-amber-500 transition-all space-y-3">
          <div className="w-10 h-10 rounded-xl bg-amber-100 text-amber-800 flex items-center justify-center font-bold">
            <RotateCcw className="w-5 h-5" />
          </div>
          <h3 className="font-bold text-base text-dada-950">Remittance Reconciliation</h3>
          <p className="text-xs text-slate-500 leading-relaxed">
            Upload employer remittance UTR transferred directly to Lender escrow and resolve exception mismatches.
          </p>
        </Link>
      </div>
    </div>
  );
}
