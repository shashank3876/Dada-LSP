'use client';

import React, { useEffect, useState } from 'react';
import { apiRequest } from '@/lib/api';
import {
  CHART_COLOR_LIST,
  CHART_PALETTE,
  ChartCard,
  InstanceDetailBanner,
  InteractiveBarChart,
  InteractivePieChart,
} from '@/components/charts/InteractiveCharts';

export default function AuditLogsPage() {
  const [logs, setLogs] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [filterAction, setFilterAction] = useState<string | null>(null);
  const [filterResource, setFilterResource] = useState<string | null>(null);
  const [selectedLog, setSelectedLog] = useState<any>(null);

  useEffect(() => {
    async function load() {
      try {
        const res = await apiRequest('/audit');
        setLogs(res || []);
      } catch (e) {
        console.error(e);
      } finally {
        setLoading(false);
      }
    }
    load();
  }, []);

  if (loading) {
    return <div className="p-8 text-center text-sm text-slate-500">Loading immutable audit trail...</div>;
  }

  const actionCounts = logs.reduce<Record<string, number>>((acc, l) => {
    const k = l.action || 'UNKNOWN';
    acc[k] = (acc[k] || 0) + 1;
    return acc;
  }, {});

  const actionChartData = Object.entries(actionCounts)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 10)
    .map(([action, count]) => ({
      action,
      count,
      tooltipTitle: action,
      tooltipMeta: 'Click bar to filter audit table',
    }));

  const resourceCounts = logs.reduce<Record<string, number>>((acc, l) => {
    const k = l.resourceType || 'SYSTEM';
    acc[k] = (acc[k] || 0) + 1;
    return acc;
  }, {});

  const resourcePieData = Object.entries(resourceCounts).map(([name, value], idx) => ({
    name,
    value,
    color: CHART_COLOR_LIST[idx % CHART_COLOR_LIST.length],
  }));

  const filteredLogs = logs.filter((log) => {
    if (filterAction && log.action !== filterAction) return false;
    if (filterResource && log.resourceType !== filterResource) return false;
    return true;
  });

  return (
    <div className="space-y-6 max-w-6xl">
      <div>
        <h1 className="text-2xl font-extrabold text-dada-950">Immutable Audit Trail</h1>
        <p className="text-xs text-slate-500">
          Traceable event logs for sensitive financial mutations, attendance overrides, and webhook events.
        </p>
      </div>

      {/* Interactive Audit Charts */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-7">
          <ChartCard
            title="Audit Events by Action Type"
            subtitle="Click any action bar to filter the audit trail table"
            selectedLabel={filterAction}
            onClearSelection={() => setFilterAction(null)}
            isEmpty={actionChartData.length === 0}
          >
            <InteractiveBarChart
              data={actionChartData}
              xKey="action"
              layout="vertical"
              series={[{ key: 'count', label: 'Events', color: CHART_PALETTE.purple }]}
              selectedKeyValue={filterAction}
              onSelect={(row) =>
                setFilterAction((prev) => (prev === row.action ? null : row.action))
              }
            />
          </ChartCard>
        </div>

        <div className="lg:col-span-5">
          <ChartCard
            title="Events by Resource Type"
            subtitle="Click any resource slice to filter events"
            selectedLabel={filterResource}
            onClearSelection={() => setFilterResource(null)}
            isEmpty={resourcePieData.length === 0}
          >
            <InteractivePieChart
              data={resourcePieData}
              centerLabel="Events"
              selectedName={filterResource}
              onSelect={(slice) =>
                setFilterResource((prev) => (prev === slice.name ? null : slice.name))
              }
            />
          </ChartCard>
        </div>
      </div>

      {selectedLog && (
        <InstanceDetailBanner
          title={selectedLog.action}
          badge={selectedLog.resourceType}
          subtitle={new Date(selectedLog.createdAt).toLocaleString()}
          onClose={() => setSelectedLog(null)}
          items={[
            { label: 'Event ID', value: selectedLog.id, mono: true },
            { label: 'Actor', value: selectedLog.user?.fullName || 'SYSTEM' },
            { label: 'Resource ID', value: selectedLog.resourceId || 'N/A', mono: true },
            { label: 'Metadata', value: selectedLog.metadataJson || '{}', mono: true },
          ]}
        />
      )}

      <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden shadow-sm">
        <table className="w-full text-left text-xs">
          <thead className="bg-slate-50 border-b border-slate-200 text-slate-600 font-semibold">
            <tr>
              <th className="py-3.5 px-4">Timestamp</th>
              <th className="py-3.5 px-4">Action</th>
              <th className="py-3.5 px-4">Actor</th>
              <th className="py-3.5 px-4">Resource</th>
              <th className="py-3.5 px-4">Metadata</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 text-slate-700">
            {filteredLogs.map((log) => (
              <tr
                key={log.id}
                onClick={() => setSelectedLog(log)}
                className="hover:bg-slate-50 cursor-pointer"
              >
                <td className="py-3.5 px-4 font-mono text-slate-500">
                  {new Date(log.createdAt).toLocaleString()}
                </td>
                <td className="py-3.5 px-4 font-bold text-slate-900">{log.action}</td>
                <td className="py-3.5 px-4 font-semibold">{log.user?.fullName || 'SYSTEM'}</td>
                <td className="py-3.5 px-4 font-mono text-[11px]">{log.resourceType}</td>
                <td className="py-3.5 px-4 font-mono text-[10px] text-slate-500 max-w-xs truncate">
                  {log.metadataJson}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
