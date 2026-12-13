import React, { useState } from 'react';
import type { ColumnProfile, HistogramBin } from '../types/data';

interface QualityPoint {
  label: string;
  accuracy: number;
  completeness: number;
  rows: number;
}

export const QualityTrendChart: React.FC<{ data: QualityPoint[] }> = ({ data }) => {
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);

  if (data.length === 0) {
    return (
      <div className="h-64 flex items-center justify-center text-sm text-slate-600 dark:text-slate-300">
        Ingest datasets to visualize quality progression.
      </div>
    );
  }

  const width = 560;
  const height = 220;
  const pad = { top: 20, right: 20, bottom: 36, left: 42 };
  const innerW = width - pad.left - pad.right;
  const innerH = height - pad.top - pad.bottom;

  const minY = Math.max(0, Math.min(...data.flatMap((d) => [d.accuracy, d.completeness])) - 8);
  const maxY = 100;
  const rangeY = Math.max(10, maxY - minY);

  const getX = (idx: number) =>
    data.length === 1 ? pad.left + innerW / 2 : pad.left + (idx / (data.length - 1)) * innerW;
  const getY = (val: number) => pad.top + ((maxY - val) / rangeY) * innerH;

  const accPoints = data.map((d, i) => `${getX(i)},${getY(d.accuracy)}`).join(' ');
  const compPoints = data.map((d, i) => `${getX(i)},${getY(d.completeness)}`).join(' ');

  const areaPath =
    data.length > 1
      ? `M ${getX(0)},${pad.top + innerH} L ${data
          .map((d, i) => `${getX(i)},${getY(d.accuracy)}`)
          .join(' L ')} L ${getX(data.length - 1)},${pad.top + innerH} Z`
      : '';

  const yTicks = [minY, minY + rangeY / 2, 100].map((v) => Math.round(v));

  return (
    <div className="relative">
      <div className="flex items-center justify-end gap-5 mb-2 text-xs text-slate-600 dark:text-slate-300">
        <span className="inline-flex items-center gap-1.5">
          <span className="w-3 h-0.5 bg-blue-600 dark:bg-blue-400 inline-block" />
          Accuracy %
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="w-3 h-0.5 bg-emerald-600 dark:bg-emerald-400 inline-block border-b border-dashed" />
          Completeness %
        </span>
      </div>

      <svg viewBox={`0 0 ${width} ${height}`} className="w-full h-56 overflow-visible">
        <defs>
          <linearGradient id="accGrad" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#3B82F6" stopOpacity="0.18" />
            <stop offset="100%" stopColor="#3B82F6" stopOpacity="0.0" />
          </linearGradient>
        </defs>

        {yTicks.map((tick) => {
          const y = getY(tick);
          return (
            <g key={tick}>
              <line
                x1={pad.left}
                y1={y}
                x2={width - pad.right}
                y2={y}
                className="stroke-slate-200 dark:stroke-slate-800"
                strokeWidth="1"
              />
              <text
                x={pad.left - 8}
                y={y + 4}
                textAnchor="end"
                className="fill-slate-500 dark:fill-slate-400 text-[10px] font-mono tabular-nums"
              >
                {tick}%
              </text>
            </g>
          );
        })}

        {areaPath && <path d={areaPath} fill="url(#accGrad)" />}

        {data.length > 1 && (
          <>
            <polyline
              fill="none"
              className="stroke-emerald-600 dark:stroke-emerald-400"
              strokeWidth="2"
              strokeDasharray="4 3"
              points={compPoints}
            />
            <polyline
              fill="none"
              className="stroke-blue-600 dark:stroke-blue-400"
              strokeWidth="2.5"
              points={accPoints}
            />
          </>
        )}

        {data.map((d, i) => {
          const cx = getX(i);
          const cyAcc = getY(d.accuracy);
          const cyComp = getY(d.completeness);
          const isHover = hoveredIdx === i;
          return (
            <g
              key={d.label + i}
              onMouseEnter={() => setHoveredIdx(i)}
              onMouseLeave={() => setHoveredIdx(null)}
              className="cursor-pointer"
            >
              <rect x={cx - 18} y={pad.top} width={36} height={innerH} fill="transparent" />
              {isHover && (
                <line
                  x1={cx}
                  y1={pad.top}
                  x2={cx}
                  y2={pad.top + innerH}
                  className="stroke-slate-300 dark:stroke-slate-700"
                  strokeWidth="1"
                />
              )}
              <circle
                cx={cx}
                cy={cyComp}
                r={isHover ? 5 : 3.5}
                className="fill-white dark:fill-slate-900 stroke-emerald-600 dark:stroke-emerald-400"
                strokeWidth="2"
              />
              <circle
                cx={cx}
                cy={cyAcc}
                r={isHover ? 5.5 : 4}
                className="fill-blue-600 dark:fill-blue-400 stroke-white dark:stroke-slate-900"
                strokeWidth="1.5"
              />
              <text
                x={cx}
                y={height - 10}
                textAnchor="middle"
                className="fill-slate-600 dark:fill-slate-300 text-[10px]"
              >
                {d.label.length > 14 ? `${d.label.slice(0, 12)}…` : d.label}
              </text>
            </g>
          );
        })}
      </svg>

      {hoveredIdx !== null && data[hoveredIdx] && (
        <div className="mt-1 px-3 py-2 bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-md flex items-center justify-between text-xs text-slate-900 dark:text-white">
          <span className="font-medium truncate max-w-[200px]">{data[hoveredIdx].label}</span>
          <span className="font-mono tabular-nums text-slate-600 dark:text-slate-300">
            Accuracy {data[hoveredIdx].accuracy}% · Completeness {data[hoveredIdx].completeness}% ·{' '}
            {data[hoveredIdx].rows} rows
          </span>
        </div>
      )}
    </div>
  );
};

interface IssueCategoryPoint {
  category: string;
  count: number;
  resolved: number;
}

const CATEGORY_LABELS: Record<string, string> = {
  outlier: 'Statistical Outliers',
  missing_value: 'Missing Values',
  format_mismatch: 'Format Mismatches',
  duplicate_row: 'Duplicate Records',
  pii_exposure: 'PII Exposure',
  invalid_syntax: 'Invalid Syntax',
  domain_violation: 'Domain Violations',
  whitespace_casing: 'Whitespace / Casing',
};

export const IssueCategoryBarChart: React.FC<{ data: IssueCategoryPoint[] }> = ({ data }) => {
  if (data.length === 0) {
    return (
      <div className="h-56 flex items-center justify-center text-sm text-slate-600 dark:text-slate-300">
        No anomalies flagged across active datasets.
      </div>
    );
  }

  const maxCount = Math.max(1, ...data.map((d) => d.count));

  return (
    <div className="space-y-3">
      {data.map((item) => {
        const totalPct = (item.count / maxCount) * 100;
        const resolvedPct = item.count > 0 ? (item.resolved / item.count) * 100 : 0;
        const pending = item.count - item.resolved;
        return (
          <div key={item.category} className="space-y-1">
            <div className="flex items-center justify-between text-xs">
              <span className="font-medium text-slate-900 dark:text-white">
                {CATEGORY_LABELS[item.category] ?? item.category}
              </span>
              <span className="font-mono tabular-nums text-slate-600 dark:text-slate-300">
                {item.resolved}/{item.count} resolved
                {pending > 0 ? ` (${pending} pending)` : ''}
              </span>
            </div>
            <div className="h-2.5 w-full bg-slate-100 dark:bg-slate-800 rounded-sm overflow-hidden">
              <div
                className="h-full bg-amber-500/40 dark:bg-amber-400/40 rounded-sm relative overflow-hidden"
                style={{ width: `${Math.max(4, totalPct)}%` }}
              >
                <div
                  className="h-full bg-blue-600 dark:bg-blue-400 transition-all duration-200"
                  style={{ width: `${resolvedPct}%` }}
                />
              </div>
            </div>
          </div>
        );
      })}
      <div className="pt-2 flex items-center gap-5 text-xs text-slate-500 dark:text-slate-400">
        <span className="inline-flex items-center gap-1.5">
          <span className="w-2.5 h-2.5 bg-blue-600 dark:bg-blue-400 rounded-xs inline-block" />
          Verified / Resolved
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="w-2.5 h-2.5 bg-amber-500/45 dark:bg-amber-400/45 rounded-xs inline-block" />
          Pending Review
        </span>
      </div>
    </div>
  );
};

export const NumericHistogramChart: React.FC<{ column: ColumnProfile }> = ({ column }) => {
  const [hoverBin, setHoverBin] = useState<HistogramBin | null>(null);
  const stats = column.numericStats;

  if (!stats || stats.histogram.length === 0) {
    return (
      <div className="space-y-2.5">
        <div className="text-xs font-medium text-slate-600 dark:text-slate-300">
          Top Categorical Values
        </div>
        {column.topValues.map((tv) => (
          <div key={tv.value} className="space-y-1">
            <div className="flex justify-between text-xs">
              <span className="text-slate-900 dark:text-white truncate max-w-[260px]">
                {tv.value}
              </span>
              <span className="font-mono tabular-nums text-slate-600 dark:text-slate-300">
                {tv.count} ({tv.pct}%)
              </span>
            </div>
            <div className="h-2 bg-slate-100 dark:bg-slate-800 rounded-sm overflow-hidden">
              <div
                className="h-full bg-blue-600 dark:bg-blue-400"
                style={{ width: `${tv.pct}%` }}
              />
            </div>
          </div>
        ))}
      </div>
    );
  }

  const maxCount = Math.max(1, ...stats.histogram.map((b) => b.count));

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-3 sm:grid-cols-6 gap-3 pb-3 border-b border-slate-200 dark:border-slate-800">
        <div>
          <div className="text-[11px] text-slate-500 dark:text-slate-400">Min</div>
          <div className="text-sm font-mono tabular-nums font-semibold text-slate-950 dark:text-white">
            {stats.min.toLocaleString()}
          </div>
        </div>
        <div>
          <div className="text-[11px] text-slate-500 dark:text-slate-400">Median</div>
          <div className="text-sm font-mono tabular-nums font-semibold text-slate-950 dark:text-white">
            {stats.median.toLocaleString()}
          </div>
        </div>
        <div>
          <div className="text-[11px] text-slate-500 dark:text-slate-400">Mean</div>
          <div className="text-sm font-mono tabular-nums font-semibold text-slate-950 dark:text-white">
            {stats.mean.toLocaleString()}
          </div>
        </div>
        <div>
          <div className="text-[11px] text-slate-500 dark:text-slate-400">Max</div>
          <div className="text-sm font-mono tabular-nums font-semibold text-slate-950 dark:text-white">
            {stats.max.toLocaleString()}
          </div>
        </div>
        <div>
          <div className="text-[11px] text-slate-500 dark:text-slate-400">Std Dev (σ)</div>
          <div className="text-sm font-mono tabular-nums font-semibold text-slate-950 dark:text-white">
            {stats.stdDev.toLocaleString()}
          </div>
        </div>
        <div>
          <div className="text-[11px] text-slate-500 dark:text-slate-400">Skewness</div>
          <div className="text-sm font-mono tabular-nums font-semibold text-slate-950 dark:text-white">
            {stats.skewness}
          </div>
        </div>
      </div>

      <div className="h-44 flex items-end gap-2 pt-4">
        {stats.histogram.map((bin, idx) => {
          const heightPct = (bin.count / maxCount) * 100;
          return (
            <div
              key={bin.bin + idx}
              className="flex-1 flex flex-col items-center gap-1.5 h-full justify-end group cursor-pointer"
              onMouseEnter={() => setHoverBin(bin)}
              onMouseLeave={() => setHoverBin(null)}
            >
              <div className="text-[11px] font-mono tabular-nums text-slate-600 dark:text-slate-300 opacity-80 group-hover:opacity-100">
                {bin.count}
              </div>
              <div className="w-full flex-1 flex items-end bg-slate-100 dark:bg-slate-800 rounded-t-sm">
                <div
                  className="w-full bg-blue-600 dark:bg-blue-400 group-hover:bg-blue-700 dark:group-hover:bg-blue-300 transition-colors rounded-t-sm"
                  style={{ height: `${Math.max(bin.count > 0 ? 8 : 2, heightPct)}%` }}
                />
              </div>
              <div className="text-[10px] font-mono tabular-nums text-slate-500 dark:text-slate-400 truncate max-w-full">
                {bin.bin}
              </div>
            </div>
          );
        })}
      </div>

      {hoverBin && (
        <div className="text-xs text-slate-600 dark:text-slate-300 font-mono tabular-nums">
          Range [{hoverBin.bin}]: {hoverBin.count} records
        </div>
      )}
    </div>
  );
};
