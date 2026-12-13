'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { Search, Plus } from 'lucide-react';
import { apiRequest } from '@/lib/api';
import {
  CHART_PALETTE,
  ChartCard,
  InteractiveBarChart,
  InteractivePieChart,
  getStatusChartColor,
} from '@/components/charts/InteractiveCharts';

export default function HrEmployeesPage() {
  const [employees, setEmployees] = useState<any[]>([]);
  const [search, setSearch] = useState('');
  const [filterDept, setFilterDept] = useState<string | null>(null);
  const [filterStatus, setFilterStatus] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    async function load() {
      try {
        const res = await apiRequest('/employees');
        setEmployees(res || []);
      } catch (err) {
        console.error(err);
      } finally {
        setLoading(false);
      }
    }
    load();
  }, []);

  const filtered = employees.filter((e) => {
    if (filterDept && (e.department || 'General') !== filterDept) return false;
    if (filterStatus && e.employmentStatus !== filterStatus) return false;
    return `${e.firstName} ${e.lastName} ${e.employeeCode} ${e.department}`
      .toLowerCase()
      .includes(search.toLowerCase());
  });

  const deptCounts = employees.reduce<Record<string, number>>((acc, e) => {
    const dept = e.department || 'General';
    acc[dept] = (acc[dept] || 0) + 1;
    return acc;
  }, {});
  const deptBarData = Object.entries(deptCounts).map(([department, count]) => ({
    department,
    count,
    tooltipTitle: department,
    tooltipMeta: 'Click bar to filter roster table',
  }));

  const statusCounts = employees.reduce<Record<string, number>>((acc, e) => {
    const st = e.employmentStatus || 'UNKNOWN';
    acc[st] = (acc[st] || 0) + 1;
    return acc;
  }, {});
  const statusPieData = Object.entries(statusCounts).map(([name, value]) => ({
    name,
    value,
    color: getStatusChartColor(name),
  }));

  return (
    <div className="space-y-6 max-w-6xl">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-extrabold text-dada-950">Employee Roster</h1>
          <p className="text-xs text-slate-500">
            Corporate employees eligible for salary-linked lending and EWA. Sensitive PII masked.
          </p>
        </div>
        <div className="flex items-center gap-3">
          <Link
            href="/hr/employees/import"
            className="px-4 py-2 bg-dada-900 hover:bg-dada-800 text-white font-bold rounded-xl text-xs transition-all shadow flex items-center gap-1.5"
          >
            <Plus className="w-4 h-4" />
            <span>Import CSV</span>
          </Link>
        </div>
      </div>

      {/* Interactive Roster Charts */}
      {!loading && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-7">
            <ChartCard
              title="Headcount by Department"
              subtitle="Click any department bar to filter the employee roster table below"
              selectedLabel={filterDept}
              onClearSelection={() => setFilterDept(null)}
              isEmpty={deptBarData.length === 0}
            >
              <InteractiveBarChart
                data={deptBarData}
                xKey="department"
                series={[{ key: 'count', label: 'Employees', color: CHART_PALETTE.indigo }]}
                selectedKeyValue={filterDept}
                onSelect={(row) =>
                  setFilterDept((prev) => (prev === row.department ? null : row.department))
                }
              />
            </ChartCard>
          </div>

          <div className="lg:col-span-5">
            <ChartCard
              title="Employment Status Split"
              subtitle="Click a status slice to filter confirmed, probation, or notice-period staff"
              selectedLabel={filterStatus}
              onClearSelection={() => setFilterStatus(null)}
              isEmpty={statusPieData.length === 0}
            >
              <InteractivePieChart
                data={statusPieData}
                centerLabel="Roster"
                selectedName={filterStatus}
                onSelect={(slice) =>
                  setFilterStatus((prev) => (prev === slice.name ? null : slice.name))
                }
              />
            </ChartCard>
          </div>
        </div>
      )}

      <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden shadow-sm space-y-4 p-4">
        <div className="relative max-w-sm">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-3" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by name, code, or department..."
            className="w-full pl-9 pr-4 py-2 rounded-lg border border-slate-200 text-xs focus:outline-none focus:ring-2 focus:ring-emerald-500"
          />
        </div>

        <table className="w-full text-left text-xs">
          <thead className="bg-slate-50 border-y border-slate-200 text-slate-600 font-semibold">
            <tr>
              <th className="py-3 px-4">Code</th>
              <th className="py-3 px-4">Employee Name</th>
              <th className="py-3 px-4">Department</th>
              <th className="py-3 px-4">Masked PAN</th>
              <th className="py-3 px-4">Status</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 text-slate-700">
            {filtered.map((emp) => (
              <tr key={emp.id} className="hover:bg-slate-50">
                <td className="py-3.5 px-4 font-mono font-bold text-slate-900">{emp.employeeCode}</td>
                <td className="py-3.5 px-4 font-semibold text-dada-950">
                  {emp.firstName} {emp.lastName}
                  <div className="text-[10px] text-slate-400 font-normal">{emp.officialEmail}</div>
                </td>
                <td className="py-3.5 px-4">{emp.department}</td>
                <td className="py-3.5 px-4 font-mono">{emp.panNumberMasked}</td>
                <td className="py-3.5 px-4">
                  <span
                    className={`px-2 py-0.5 rounded-full font-bold text-[10px] ${
                      emp.employmentStatus === 'CONFIRMED'
                        ? 'bg-emerald-100 text-emerald-800'
                        : emp.employmentStatus === 'NOTICE_PERIOD'
                        ? 'bg-rose-100 text-rose-800'
                        : 'bg-amber-100 text-amber-800'
                    }`}
                  >
                    {emp.employmentStatus}
                  </span>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
