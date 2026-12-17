'use client';

import React, { useEffect, useState } from 'react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
  PieChart,
  Pie,
  Cell,
} from 'recharts';
import { MousePointerClick, X } from 'lucide-react';
import { sanitizeLenderLabel } from '@/lib/utils';

export const CHART_PALETTE = {
  emerald: '#059669',
  blue: '#2563eb',
  amber: '#d97706',
  purple: '#7c3aed',
  rose: '#e11d48',
  cyan: '#0891b2',
  slate: '#475569',
  indigo: '#4f46e5',
  teal: '#0d9488',
  sky: '#0284c7',
  violet: '#8b5cf6',
  orange: '#ea580c',
  fuchsia: '#c026d3',
  lime: '#65a30d',
  pink: '#db2777',
  red: '#dc2626',
  zinc: '#71717a',
} as const;

export const CHART_COLOR_LIST = [
  CHART_PALETTE.emerald,
  CHART_PALETTE.blue,
  CHART_PALETTE.amber,
  CHART_PALETTE.purple,
  CHART_PALETTE.cyan,
  CHART_PALETTE.rose,
  CHART_PALETTE.indigo,
  CHART_PALETTE.slate,
  CHART_PALETTE.teal,
  CHART_PALETTE.sky,
  CHART_PALETTE.orange,
  CHART_PALETTE.fuchsia,
  CHART_PALETTE.lime,
  CHART_PALETTE.pink,
];

const STATUS_COLOR_MAP: Record<string, string> = {
  DISBURSED: CHART_PALETTE.emerald,
  MATCHED: CHART_PALETTE.emerald,
  CONFIRMED: CHART_PALETTE.emerald,
  RESOLVED: CHART_PALETTE.emerald,
  ACTIVE: CHART_PALETTE.emerald,
  APPROVED: CHART_PALETTE.blue,
  READY_FOR_DISBURSEMENT: CHART_PALETTE.teal,
  OFFER_ACCEPTED: CHART_PALETTE.lime,
  SENT_TO_NBFC: CHART_PALETTE.indigo,
  NBFC_REVIEW_PENDING: CHART_PALETTE.amber,
  SUBMITTED: CHART_PALETTE.sky,
  GENERATED: CHART_PALETTE.sky,
  ELIGIBLE: CHART_PALETTE.cyan,
  KYC_VERIFIED: CHART_PALETTE.cyan,
  KYC_PENDING: CHART_PALETTE.purple,
  ELIGIBILITY_CHECK_PENDING: CHART_PALETTE.purple,
  ESIGN_PENDING: CHART_PALETTE.fuchsia,
  MANDATE_PENDING: CHART_PALETTE.violet,
  DISBURSEMENT_PENDING: CHART_PALETTE.orange,
  REJECTED: CHART_PALETTE.rose,
  MISMATCH: CHART_PALETTE.rose,
  NOTICE_PERIOD: CHART_PALETTE.rose,
  OPEN: CHART_PALETTE.rose,
  REJECTED_BY_BORROWER: CHART_PALETTE.pink,
  FAILED: CHART_PALETTE.red,
  INELIGIBLE: CHART_PALETTE.red,
  CANCELLED: CHART_PALETTE.slate,
  DRAFT: CHART_PALETTE.slate,
  CLOSED: CHART_PALETTE.zinc,
  EXPIRED: CHART_PALETTE.zinc,
};

export function getStatusChartColor(status?: string): string {
  const s = (status || '').toUpperCase();
  if (!s) return CHART_PALETTE.slate;
  if (STATUS_COLOR_MAP[s]) return STATUS_COLOR_MAP[s];

  let hash = 0;
  for (let i = 0; i < s.length; i += 1) {
    hash = (hash * 31 + s.charCodeAt(i)) >>> 0;
  }
  return CHART_COLOR_LIST[hash % CHART_COLOR_LIST.length];
}

export function formatRupeesCompact(rupees: number): string {
  if (!Number.isFinite(rupees)) return '₹0';
  const abs = Math.abs(rupees);
  if (abs >= 10000000) return `₹${(rupees / 10000000).toFixed(1)}Cr`;
  if (abs >= 100000) return `₹${(rupees / 100000).toFixed(1)}L`;
  if (abs >= 1000) return `₹${(rupees / 1000).toFixed(0)}k`;
  return `₹${Math.round(rupees).toLocaleString('en-IN')}`;
}

export function formatRupeesFull(rupees: number): string {
  if (!Number.isFinite(rupees)) return '₹0';
  return `₹${Math.round(rupees).toLocaleString('en-IN')}`;
}

interface ChartCardProps {
  title: string;
  subtitle?: string;
  interactiveHint?: string;
  selectedLabel?: string | null;
  onClearSelection?: () => void;
  isEmpty?: boolean;
  emptyMessage?: string;
  rightSlot?: React.ReactNode;
  children: React.ReactNode;
}

export function ChartCard({
  title,
  subtitle,
  interactiveHint = 'Hover for values • Click any item to inspect',
  selectedLabel,
  onClearSelection,
  isEmpty = false,
  emptyMessage = 'No data available yet to visualize.',
  rightSlot,
  children,
}: ChartCardProps) {
  return (
    <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-2">
        <div className="space-y-0.5 min-w-0">
          <h3 className="font-bold text-sm text-dada-950">{title}</h3>
          {subtitle && <p className="text-[11px] text-slate-500">{subtitle}</p>}
        </div>

        <div className="flex items-center gap-2 flex-wrap shrink-0">
          {selectedLabel && onClearSelection && (
            <button
              type="button"
              onClick={onClearSelection}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-800 text-[10px] font-bold hover:bg-emerald-100 transition-colors"
            >
              <span>Filter: {sanitizeLenderLabel(selectedLabel)}</span>
              <X className="w-3 h-3" />
            </button>
          )}
          {rightSlot}
          {!isEmpty && interactiveHint && (
            <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-slate-400">
              <MousePointerClick className="w-3 h-3 text-slate-400" />
              <span>{interactiveHint}</span>
            </span>
          )}
        </div>
      </div>

      {isEmpty ? (
        <div className="h-52 rounded-xl bg-slate-50 border border-dashed border-slate-200 flex items-center justify-center text-xs text-slate-400 px-4 text-center">
          {emptyMessage}
        </div>
      ) : (
        children
      )}
    </div>
  );
}

export interface BarSeriesConfig {
  key: string;
  label: string;
  color: string;
  stackId?: string;
}

interface InteractiveBarChartProps {
  data: any[];
  xKey: string;
  series: BarSeriesConfig[];
  height?: number;
  layout?: 'horizontal' | 'vertical';
  valueFormatter?: (value: number) => string;
  yAxisFormatter?: (value: number) => string;
  selectedKeyValue?: string | null;
  onSelect?: (row: any) => void;
  colorByRow?: (row: any, index: number) => string;
}

function CustomTooltipContent({
  active,
  payload,
  label,
  valueFormatter,
}: {
  active?: boolean;
  payload?: any[];
  label?: string;
  valueFormatter: (v: number) => string;
}) {
  if (!active || !payload || payload.length === 0) return null;
  const row = payload[0]?.payload || {};

  return (
    <div className="rounded-xl border border-slate-200 bg-white/95 backdrop-blur px-3.5 py-2.5 shadow-lg text-xs space-y-1.5 max-w-[260px]">
      <div className="font-bold text-dada-950 border-b border-slate-100 pb-1">
        {row.tooltipTitle || label}
      </div>
      {row.tooltipSubtitle && (
        <div className="text-[11px] text-slate-500">{row.tooltipSubtitle}</div>
      )}
      <div className="space-y-1">
        {payload.map((entry, idx) => (
          <div key={idx} className="flex items-center justify-between gap-4">
            <span className="flex items-center gap-1.5 text-slate-600">
              <span
                className="w-2.5 h-2.5 rounded-sm shrink-0"
                style={{ backgroundColor: entry.color || CHART_PALETTE.emerald }}
              />
              <span>{entry.name}:</span>
            </span>
            <span className="font-bold font-mono text-slate-900">
              {valueFormatter(Number(entry.value ?? 0))}
            </span>
          </div>
        ))}
      </div>
      {row.tooltipMeta && (
        <div className="text-[10px] text-emerald-700 font-semibold pt-1 border-t border-slate-100">
          {row.tooltipMeta}
        </div>
      )}
    </div>
  );
}

export function InteractiveBarChart({
  data,
  xKey,
  series,
  height = 260,
  layout = 'horizontal',
  valueFormatter = (v) => v.toLocaleString('en-IN'),
  yAxisFormatter,
  selectedKeyValue,
  onSelect,
  colorByRow,
}: InteractiveBarChartProps) {
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  if (!mounted) {
    return <div style={{ height }} className="w-full rounded-xl bg-slate-50 animate-pulse" />;
  }

  const isVertical = layout === 'vertical';
  const axisFormatter = yAxisFormatter || valueFormatter;

  return (
    <div style={{ width: '100%', height }}>
      <ResponsiveContainer width="100%" height="100%">
        <BarChart
          data={data}
          layout={layout}
          margin={{
            top: 8,
            right: 16,
            left: isVertical ? 24 : 4,
            bottom: 8,
          }}
        >
          <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={!isVertical} horizontal={isVertical || true} />
          {isVertical ? (
            <>
              <XAxis
                type="number"
                tick={{ fontSize: 11, fill: '#64748b' }}
                tickFormatter={axisFormatter}
                axisLine={{ stroke: '#cbd5e1' }}
                tickLine={false}
              />
              <YAxis
                type="category"
                dataKey={xKey}
                width={115}
                tick={{ fontSize: 11, fill: '#334155', fontWeight: 600 }}
                axisLine={false}
                tickLine={false}
              />
            </>
          ) : (
            <>
              <XAxis
                dataKey={xKey}
                tick={{ fontSize: 11, fill: '#475569', fontWeight: 600 }}
                axisLine={{ stroke: '#cbd5e1' }}
                tickLine={false}
                interval={0}
                angle={data.length > 6 ? -18 : 0}
                textAnchor={data.length > 6 ? 'end' : 'middle'}
                height={data.length > 6 ? 48 : 30}
              />
              <YAxis
                tick={{ fontSize: 11, fill: '#64748b' }}
                tickFormatter={axisFormatter}
                axisLine={false}
                tickLine={false}
                width={60}
              />
            </>
          )}

          <Tooltip
            cursor={{ fill: 'rgba(148, 163, 184, 0.12)' }}
            content={<CustomTooltipContent valueFormatter={valueFormatter} />}
          />
          {series.length > 1 && (
            <Legend wrapperStyle={{ fontSize: '11px', paddingTop: '6px' }} />
          )}

          {series.map((s) => (
            <Bar
              key={s.key}
              dataKey={s.key}
              name={s.label}
              stackId={s.stackId}
              fill={s.color}
              radius={s.stackId ? [0, 0, 0, 0] : isVertical ? [0, 6, 6, 0] : [6, 6, 0, 0]}
              style={onSelect ? { cursor: 'pointer' } : undefined}
              onClick={(barData: any) => {
                if (!onSelect) return;
                const row = barData?.payload || barData;
                if (row) onSelect(row);
              }}
            >
              {data.map((entry, idx) => {
                const baseColor = colorByRow ? colorByRow(entry, idx) : s.color;
                const isDimmed =
                  Boolean(selectedKeyValue) && String(entry?.[xKey]) !== String(selectedKeyValue);
                return (
                  <Cell
                    key={`cell-${s.key}-${idx}`}
                    fill={baseColor}
                    fillOpacity={isDimmed ? 0.32 : 1}
                    stroke={
                      selectedKeyValue && String(entry?.[xKey]) === String(selectedKeyValue)
                        ? '#0f172a'
                        : 'none'
                    }
                    strokeWidth={1.5}
                  />
                );
              })}
            </Bar>
          ))}
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}

export interface PieSliceDatum {
  name: string;
  value: number;
  color?: string;
  meta?: any;
}

interface InteractivePieChartProps {
  data: PieSliceDatum[];
  height?: number;
  valueFormatter?: (value: number) => string;
  centerLabel?: string;
  selectedName?: string | null;
  onSelect?: (slice: PieSliceDatum) => void;
}

export function InteractivePieChart({
  data,
  height = 240,
  valueFormatter = (v) => v.toLocaleString('en-IN'),
  centerLabel,
  selectedName,
  onSelect,
}: InteractivePieChartProps) {
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  if (!mounted) {
    return <div style={{ height }} className="w-full rounded-xl bg-slate-50 animate-pulse" />;
  }

  const total = data.reduce((sum, item) => sum + (Number(item.value) || 0), 0);

  return (
    <div className="space-y-3">
      <div className="relative" style={{ width: '100%', height }}>
        <ResponsiveContainer width="100%" height="100%">
          <PieChart>
            <Pie
              data={data}
              dataKey="value"
              nameKey="name"
              cx="50%"
              cy="50%"
              innerRadius="54%"
              outerRadius="82%"
              paddingAngle={data.length > 1 ? 3 : 0}
              onClick={(entry: any) => {
                if (!onSelect) return;
                const item = entry?.payload || entry;
                if (item) onSelect(item);
              }}
              style={onSelect ? { cursor: 'pointer' } : undefined}
            >
              {data.map((entry, idx) => {
                const color = entry.color || CHART_COLOR_LIST[idx % CHART_COLOR_LIST.length];
                const isDimmed = Boolean(selectedName) && selectedName !== entry.name;
                return (
                  <Cell
                    key={`pie-cell-${entry.name}-${idx}`}
                    fill={color}
                    fillOpacity={isDimmed ? 0.35 : 1}
                    stroke={selectedName === entry.name ? '#0f172a' : '#ffffff'}
                    strokeWidth={selectedName === entry.name ? 2 : 1.5}
                  />
                );
              })}
            </Pie>
            <Tooltip
              formatter={(value: any, name: any) => [
                `${valueFormatter(Number(value ?? 0))}${
                  total > 0 ? ` (${Math.round((Number(value ?? 0) / total) * 100)}%)` : ''
                }`,
                sanitizeLenderLabel(String(name)),
              ]}
              contentStyle={{
                borderRadius: '12px',
                border: '1px solid #e2e8f0',
                fontSize: '12px',
                boxShadow: '0 10px 15px -3px rgba(0, 0, 0, 0.1)',
              }}
            />
          </PieChart>
        </ResponsiveContainer>

        {centerLabel && (
          <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center">
            <span className="text-lg font-extrabold text-dada-950">{valueFormatter(total)}</span>
            <span className="text-[10px] font-semibold text-slate-400 uppercase tracking-wider">
              {centerLabel}
            </span>
          </div>
        )}
      </div>

      {/* Interactive Legend Pills */}
      <div className="flex flex-wrap items-center justify-center gap-1.5">
        {data.map((slice, idx) => {
          const color = slice.color || CHART_COLOR_LIST[idx % CHART_COLOR_LIST.length];
          const isSelected = selectedName === slice.name;
          const pct = total > 0 ? Math.round((slice.value / total) * 100) : 0;
          return (
            <button
              key={slice.name}
              type="button"
              onClick={() => onSelect && onSelect(slice)}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-semibold border transition-all ${
                isSelected
                  ? 'bg-slate-900 text-white border-slate-900 shadow-xs'
                  : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
              } ${onSelect ? 'cursor-pointer' : 'cursor-default'}`}
            >
              <span className="w-2 h-2 rounded-full shrink-0" style={{ backgroundColor: color }} />
              <span>{sanitizeLenderLabel(slice.name)}</span>
              <span className={isSelected ? 'text-slate-300 font-mono' : 'text-slate-500 font-mono'}>
                {valueFormatter(slice.value)} ({pct}%)
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
}

export interface InstanceDetailField {
  label: string;
  value: string;
  mono?: boolean;
}

interface InstanceDetailBannerProps {
  title: string;
  subtitle?: string;
  badge?: string;
  items: InstanceDetailField[];
  onClose: () => void;
  actionLabel?: string;
  onAction?: () => void;
}

export function InstanceDetailBanner({
  title,
  subtitle,
  badge,
  items,
  onClose,
  actionLabel,
  onAction,
}: InstanceDetailBannerProps) {
  return (
    <div className="rounded-xl border border-emerald-200 bg-emerald-50/60 p-4 space-y-3">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
        <div className="flex items-center gap-2 flex-wrap">
          <span className="text-xs font-extrabold text-dada-950">{title}</span>
          {badge && (
            <span className="px-2 py-0.5 rounded-full bg-white border border-emerald-200 text-emerald-800 text-[10px] font-bold">
              {sanitizeLenderLabel(badge)}
            </span>
          )}
          {subtitle && <span className="text-[11px] text-slate-500">{subtitle}</span>}
        </div>
        <div className="flex items-center gap-2">
          {actionLabel && onAction && (
            <button
              type="button"
              onClick={onAction}
              className="px-3 py-1 rounded-lg bg-dada-900 hover:bg-dada-800 text-white text-[11px] font-bold transition-colors"
            >
              {actionLabel}
            </button>
          )}
          <button
            type="button"
            onClick={onClose}
            aria-label="Close instance details"
            className="p-1 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-white/80"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-2.5 text-xs">
        {items.map((item) => (
          <div key={item.label} className="bg-white rounded-lg border border-slate-200/80 px-3 py-2">
            <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
              {item.label}
            </div>
            <div
              className={`text-xs font-bold text-slate-900 mt-0.5 truncate ${
                item.mono ? 'font-mono' : ''
              }`}
              title={item.value}
            >
              {item.value}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
