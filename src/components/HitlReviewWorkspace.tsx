import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Check,
  Download,
  Search,
  ShieldAlert,
  Sparkles,
  X,
} from 'lucide-react';
import type { DatasetDetail, ReviewStatus, ValidationIssue } from '../types/data';

interface HitlReviewWorkspaceProps {
  dataset: DatasetDetail | null;
  onDatasetUpdated: (updated: DatasetDetail) => void;
  onNavigateInsights: () => void;
}

export const HitlReviewWorkspace: React.FC<HitlReviewWorkspaceProps> = ({
  dataset,
  onDatasetUpdated,
  onNavigateInsights,
}) => {
  const [subTab, setSubTab] = useState<'queue' | 'grid' | 'schema'>('queue');
  const [issueFilter, setIssueFilter] = useState<'hitl_pending' | 'all_pending' | 'resolved'>('hitl_pending');
  const [searchQuery, setSearchQuery] = useState('');
  const [customInputs, setCustomInputs] = useState<Record<string, string>>({});
  const [busyId, setBusyId] = useState<string | null>(null);
  const [autoCleaning, setAutoCleaning] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const filteredIssues = useMemo(() => {
    if (!dataset) return [];
    return dataset.issues.filter((iss) => {
      if (issueFilter === 'hitl_pending') return iss.status === 'pending' && iss.requiresHitl;
      if (issueFilter === 'all_pending') return iss.status === 'pending';
      return iss.status !== 'pending';
    });
  }, [dataset, issueFilter]);

  const lowRiskPendingCount = useMemo(() => {
    if (!dataset) return 0;
    return dataset.issues.filter((i) => i.status === 'pending' && !i.requiresHitl).length;
  }, [dataset]);

  const filteredRows = useMemo(() => {
    if (!dataset) return [];
    const q = searchQuery.trim().toLowerCase();
    return dataset.rows
      .map((row, idx) => ({ row, idx }))
      .filter(({ row }) => {
        if (!q) return true;
        return dataset.headers.some((h) => String(row[h] ?? '').toLowerCase().includes(q));
      });
  }, [dataset, searchQuery]);

  if (!dataset) {
    return (
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-12 text-center">
        <p className="text-sm text-slate-600 dark:text-slate-300">
          Select or ingest a dataset to inspect its validation rules and human-in-the-loop review queue.
        </p>
      </div>
    );
  }

  const quarantinedSet = new Set(dataset.quarantinedRowIndices);

  const handleAutoClean = async () => {
    setError(null);
    setAutoCleaning(true);
    try {
      const res = await fetch(`/api/datasets/${dataset.id}/auto-clean`, { method: 'POST' });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Auto-clean failed');
      onDatasetUpdated(data.dataset as DatasetDetail);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Auto-clean failed');
    } finally {
      setAutoCleaning(false);
    }
  };

  const handleResolveIssue = async (
    issue: ValidationIssue,
    action: Exclude<ReviewStatus, 'pending'>,
    customValue?: string
  ) => {
    setError(null);
    setBusyId(issue.id);
    try {
      const res = await fetch(`/api/datasets/${dataset.id}/issues/${issue.id}/resolve`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action,
          customValue,
          actor: 'Data Steward',
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Resolution failed');
      onDatasetUpdated(data as DatasetDetail);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Resolution failed');
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="space-y-6">
      {/* Dataset Header & Health Strip */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-6">
        <div className="flex flex-wrap items-start justify-between gap-4 pb-5 border-b border-slate-200 dark:border-slate-800">
          <div>
            <div className="text-xs text-slate-600 dark:text-slate-300 flex items-center gap-2">
              <span className="font-mono uppercase text-blue-600 dark:text-blue-400 font-medium">
                .{dataset.sourceFormat}
              </span>
              <span aria-hidden="true">·</span>
              <span className="tabular-nums">{dataset.rowCount} rows</span>
              <span aria-hidden="true">·</span>
              <span className="tabular-nums">{dataset.columnCount} columns</span>
            </div>
            <h2 className="mt-1 text-xl font-display font-semibold text-slate-950 dark:text-white">
              {dataset.name}
            </h2>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {lowRiskPendingCount > 0 && (
              <button
                type="button"
                disabled={autoCleaning}
                onClick={handleAutoClean}
                className="px-3.5 py-2 text-xs font-medium text-slate-900 dark:text-white bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 border border-slate-200 dark:border-slate-700 rounded-md transition-colors whitespace-nowrap cursor-pointer"
              >
                {autoCleaning ? 'Standardizing…' : `Auto-Clean Formatting (${lowRiskPendingCount})`}
              </button>
            )}
            <a
              href={`/api/datasets/${dataset.id}/export?format=csv`}
              className="px-3 py-2 text-xs font-medium text-slate-900 dark:text-white bg-white dark:bg-slate-950 hover:bg-slate-100 dark:hover:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-md inline-flex items-center gap-1.5 whitespace-nowrap"
            >
              <Download className="w-3.5 h-3.5" />
              <span>CSV</span>
            </a>
            <a
              href={`/api/datasets/${dataset.id}/export?format=xlsx`}
              className="px-3 py-2 text-xs font-medium text-slate-900 dark:text-white bg-white dark:bg-slate-950 hover:bg-slate-100 dark:hover:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-md inline-flex items-center gap-1.5 whitespace-nowrap"
            >
              <Download className="w-3.5 h-3.5" />
              <span>XLSX</span>
            </a>
            <button
              type="button"
              onClick={onNavigateInsights}
              className="px-4 py-2 text-xs font-medium text-white bg-slate-900 hover:bg-slate-800 dark:bg-white dark:text-slate-950 dark:hover:bg-slate-200 rounded-md inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
            >
              <Sparkles className="w-3.5 h-3.5" />
              <span>Insights &amp; Report</span>
            </button>
          </div>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 pt-5">
          <div>
            <div className="text-xs text-slate-500 dark:text-slate-400">Data Accuracy</div>
            <div className="mt-1 text-xl font-display font-bold text-slate-950 dark:text-white tabular-nums">
              {dataset.accuracyScore}%
            </div>
          </div>
          <div>
            <div className="text-xs text-slate-500 dark:text-slate-400">Completeness</div>
            <div className="mt-1 text-xl font-display font-bold text-slate-950 dark:text-white tabular-nums">
              {dataset.completenessScore}%
            </div>
          </div>
          <div>
            <div className="text-xs text-slate-500 dark:text-slate-400">HITL Trust Score</div>
            <div
              className={`mt-1 text-xl font-display font-bold tabular-nums ${
                dataset.trustScore >= 90
                  ? 'text-emerald-600 dark:text-emerald-400'
                  : dataset.trustScore >= 60
                  ? 'text-amber-600 dark:text-amber-400'
                  : 'text-red-600 dark:text-red-400'
              }`}
            >
              {dataset.trustScore}%
            </div>
          </div>
          <div>
            <div className="text-xs text-slate-500 dark:text-slate-400">High-Stakes Pending</div>
            <div className="mt-1 text-xl font-display font-bold text-slate-950 dark:text-white tabular-nums">
              {dataset.pendingHitlCount}{' '}
              <span className="text-xs font-normal text-slate-500 dark:text-slate-400">
                ({dataset.quarantinedCount} quarantined)
              </span>
            </div>
          </div>
        </div>
      </div>

      {error && (
        <div className="px-4 py-3 bg-red-600/5 border border-red-600/30 rounded-md text-xs text-red-600 dark:text-red-400">
          {error}
        </div>
      )}

      {/* Sub-navigation tabs */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-1 p-1 bg-slate-200/70 dark:bg-slate-800 rounded-md">
          <button
            type="button"
            onClick={() => setSubTab('queue')}
            className={`px-3.5 py-1.5 text-xs font-medium rounded transition-colors whitespace-nowrap cursor-pointer ${
              subTab === 'queue'
                ? 'bg-white dark:bg-slate-950 text-slate-950 dark:text-white shadow-xs'
                : 'text-slate-600 dark:text-slate-300 hover:text-slate-950 dark:hover:text-white'
            }`}
          >
            Human-in-the-Loop Queue ({dataset.issues.filter((i) => i.status === 'pending').length})
          </button>
          <button
            type="button"
            onClick={() => setSubTab('grid')}
            className={`px-3.5 py-1.5 text-xs font-medium rounded transition-colors whitespace-nowrap cursor-pointer ${
              subTab === 'grid'
                ? 'bg-white dark:bg-slate-950 text-slate-950 dark:text-white shadow-xs'
                : 'text-slate-600 dark:text-slate-300 hover:text-slate-950 dark:hover:text-white'
            }`}
          >
            Live Cleaned Grid ({dataset.rowCount})
          </button>
          <button
            type="button"
            onClick={() => setSubTab('schema')}
            className={`px-3.5 py-1.5 text-xs font-medium rounded transition-colors whitespace-nowrap cursor-pointer ${
              subTab === 'schema'
                ? 'bg-white dark:bg-slate-950 text-slate-950 dark:text-white shadow-xs'
                : 'text-slate-600 dark:text-slate-300 hover:text-slate-950 dark:hover:text-white'
            }`}
          >
            Schema &amp; PII Profile ({dataset.columnCount})
          </button>
        </div>

        {subTab === 'queue' && (
          <div className="flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-md">
            {(
              [
                ['hitl_pending', 'High-Stakes Pending'],
                ['all_pending', 'All Pending'],
                ['resolved', 'Verified / Resolved'],
              ] as const
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => setIssueFilter(key)}
                className={`px-3 py-1 text-xs font-medium rounded transition-colors whitespace-nowrap cursor-pointer ${
                  issueFilter === key
                    ? 'bg-white dark:bg-slate-950 text-slate-950 dark:text-white shadow-xs'
                    : 'text-slate-600 dark:text-slate-300 hover:text-slate-950 dark:hover:text-white'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Sub-tab 1: HITL Queue */}
      {subTab === 'queue' && (
        <div className="space-y-4">
          {filteredIssues.length === 0 ? (
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-10 text-center">
              <Check className="w-7 h-7 text-emerald-600 dark:text-emerald-400 mx-auto mb-2" />
              <div className="text-sm font-medium text-slate-950 dark:text-white">
                {issueFilter === 'resolved'
                  ? 'No resolved items recorded yet.'
                  : 'All items in this filter have been verified.'}
              </div>
              <p className="text-xs text-slate-600 dark:text-slate-300 mt-1">
                Proceed to Insights &amp; Reports to generate automated findings or download your verified dataset.
              </p>
            </div>
          ) : (
            filteredIssues.map((issue) => {
              const isBusy = busyId === issue.id;
              const customVal = customInputs[issue.id] ?? '';
              return (
                <div
                  key={issue.id}
                  className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-5 space-y-4"
                >
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <div className="flex items-center gap-2 text-xs">
                        {issue.severity === 'high-stakes' ? (
                          <span className="inline-flex items-center gap-1 font-medium text-red-600 dark:text-red-400">
                            <ShieldAlert className="w-3.5 h-3.5" />
                            High-Stakes Review
                          </span>
                        ) : issue.severity === 'warning' ? (
                          <span className="inline-flex items-center gap-1 font-medium text-amber-600 dark:text-amber-400">
                            <AlertTriangle className="w-3.5 h-3.5" />
                            Warning
                          </span>
                        ) : (
                          <span className="font-medium text-slate-600 dark:text-slate-300">
                            Formatting
                          </span>
                        )}
                        <span aria-hidden="true" className="text-slate-300 dark:text-slate-700">
                          ·
                        </span>
                        <span className="font-mono text-slate-600 dark:text-slate-300 tabular-nums">
                          Row #{issue.rowIndex + 1}
                        </span>
                        <span aria-hidden="true" className="text-slate-300 dark:text-slate-700">
                          ·
                        </span>
                        <span className="font-mono text-slate-950 dark:text-white font-medium">
                          {issue.column}
                        </span>
                        <span aria-hidden="true" className="text-slate-300 dark:text-slate-700">
                          ·
                        </span>
                        <span className="font-mono text-slate-500 dark:text-slate-400 tabular-nums">
                          {issue.confidence}% confidence
                        </span>
                      </div>
                      <h3 className="mt-1 text-sm font-display font-semibold text-slate-950 dark:text-white">
                        {issue.ruleName}
                      </h3>
                      <p className="mt-1 text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                        {issue.explanation}
                      </p>
                    </div>

                    {issue.status !== 'pending' && (
                      <div className="text-xs font-medium text-emerald-600 dark:text-emerald-400 whitespace-nowrap">
                        Status: {issue.status.toUpperCase()}
                      </div>
                    )}
                  </div>

                  {/* Side-by-side Diff */}
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-2 border-t border-slate-200 dark:border-slate-800">
                    <div>
                      <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400 mb-1">
                        Original Value
                      </div>
                      <div className="px-3 py-2 bg-red-600/5 dark:bg-red-500/10 border border-red-600/20 dark:border-red-500/30 rounded font-mono text-xs text-slate-900 dark:text-white break-all">
                        {issue.originalValue}
                      </div>
                    </div>
                    <div>
                      <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400 mb-1">
                        Proposed Remediation
                      </div>
                      <div className="px-3 py-2 bg-emerald-600/5 dark:bg-emerald-500/10 border border-emerald-600/25 dark:border-emerald-500/30 rounded font-mono text-xs text-slate-950 dark:text-white break-all">
                        {issue.customValue ?? issue.proposedValue}
                      </div>
                    </div>
                  </div>

                  {issue.status === 'pending' && (
                    <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
                      <div className="flex items-center gap-2 flex-1 min-w-[220px]">
                        <input
                          type="text"
                          value={customVal}
                          onChange={(e) =>
                            setCustomInputs((prev) => ({ ...prev, [issue.id]: e.target.value }))
                          }
                          placeholder="Enter manual override value…"
                          className="flex-1 max-w-xs px-3 py-1.5 text-xs font-mono text-slate-900 dark:text-white bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded focus:outline-none focus:border-slate-900 dark:focus:border-white"
                        />
                        {customVal.trim().length > 0 && (
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => void handleResolveIssue(issue, 'edited', customVal.trim())}
                            className="px-3 py-1.5 text-xs font-medium text-slate-900 dark:text-white bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 border border-slate-200 dark:border-slate-700 rounded whitespace-nowrap cursor-pointer"
                          >
                            Apply Custom
                          </button>
                        )}
                      </div>

                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => void handleResolveIssue(issue, 'rejected')}
                          className="px-3 py-1.5 text-xs font-medium text-slate-600 dark:text-slate-300 hover:text-slate-950 dark:hover:text-white bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded inline-flex items-center gap-1 whitespace-nowrap cursor-pointer"
                        >
                          <X className="w-3.5 h-3.5" />
                          <span>Keep Original</span>
                        </button>
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => void handleResolveIssue(issue, 'quarantined')}
                          className="px-3 py-1.5 text-xs font-medium text-red-600 dark:text-red-400 bg-red-600/5 hover:bg-red-600/10 border border-red-600/25 rounded whitespace-nowrap cursor-pointer"
                        >
                          Quarantine Row
                        </button>
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => void handleResolveIssue(issue, 'approved')}
                          className="px-3.5 py-1.5 text-xs font-medium text-white bg-slate-900 hover:bg-slate-800 dark:bg-white dark:text-slate-950 dark:hover:bg-slate-200 rounded inline-flex items-center gap-1 whitespace-nowrap cursor-pointer"
                        >
                          <Check className="w-3.5 h-3.5" />
                          <span>Approve Fix</span>
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              );
            })
          )}
        </div>
      )}

      {/* Sub-tab 2: Live Cleaned Grid */}
      {subTab === 'grid' && (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg">
          <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3">
            <div className="relative w-full max-w-sm">
              <Search className="w-3.5 h-3.5 text-slate-500 dark:text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Filter rows across all columns…"
                className="w-full pl-8 pr-3 py-1.5 text-xs text-slate-900 dark:text-white bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded focus:outline-none focus:border-slate-900 dark:focus:border-white"
              />
            </div>
            <div className="text-xs text-slate-600 dark:text-slate-300 tabular-nums">
              Showing {filteredRows.length} of {dataset.rowCount} records
            </div>
          </div>

          <div className="overflow-x-auto max-h-[520px]">
            <table className="w-full text-left border-collapse text-xs">
              <thead className="sticky top-0 bg-slate-50 dark:bg-slate-950 border-b border-slate-200 dark:border-slate-800">
                <tr>
                  <th className="py-2.5 px-4 font-medium text-slate-500 dark:text-slate-400 w-14">
                    #
                  </th>
                  {dataset.headers.map((h) => (
                    <th
                      key={h}
                      className="py-2.5 px-4 font-medium text-slate-950 dark:text-white whitespace-nowrap"
                    >
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                {filteredRows.slice(0, 150).map(({ row, idx }) => {
                  const isQuarantined = quarantinedSet.has(idx);
                  return (
                    <tr
                      key={idx}
                      className={
                        isQuarantined
                          ? 'bg-red-600/5 text-slate-400 line-through'
                          : 'hover:bg-slate-50 dark:hover:bg-slate-800/50'
                      }
                    >
                      <td className="py-2 px-4 font-mono tabular-nums text-slate-500 dark:text-slate-400">
                        {idx + 1}
                        {isQuarantined ? ' (Q)' : ''}
                      </td>
                      {dataset.headers.map((h) => {
                        const val = row[h];
                        const origVal = dataset.originalRows[idx]?.[h];
                        const modified = String(val ?? '') !== String(origVal ?? '');
                        return (
                          <td
                            key={h}
                            className={`py-2 px-4 whitespace-nowrap font-mono tabular-nums ${
                              modified
                                ? 'text-blue-600 dark:text-blue-400 font-medium bg-blue-600/5 dark:bg-blue-500/10'
                                : 'text-slate-900 dark:text-white'
                            }`}
                            title={modified ? `Original: ${String(origVal ?? '(empty)')}` : undefined}
                          >
                            {val === null || val === '' ? (
                              <span className="text-red-600 dark:text-red-400 italic">null</span>
                            ) : (
                              String(val)
                            )}
                          </td>
                        );
                      })}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Sub-tab 3: Schema & PII Profile */}
      {subTab === 'schema' && (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/50 text-slate-600 dark:text-slate-300">
                <th className="py-2.5 px-5 font-medium">Column</th>
                <th className="py-2.5 px-4 font-medium">Inferred Type</th>
                <th className="py-2.5 px-4 font-medium">PII Classification</th>
                <th className="py-2.5 px-4 font-medium text-right">Completeness</th>
                <th className="py-2.5 px-4 font-medium text-right">Unique</th>
                <th className="py-2.5 px-5 font-medium">Governance Tier</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
              {dataset.columns.map((col) => (
                <tr key={col.name} className="hover:bg-slate-50 dark:hover:bg-slate-800/50">
                  <td className="py-3 px-5 font-mono font-medium text-slate-950 dark:text-white">
                    {col.name}
                  </td>
                  <td className="py-3 px-4 font-mono text-slate-600 dark:text-slate-300">
                    {col.inferredType}
                  </td>
                  <td className="py-3 px-4">
                    {col.piiClassification !== 'none' ? (
                      <span className="text-amber-600 dark:text-amber-400 font-medium">
                        {col.piiClassification}
                      </span>
                    ) : (
                      <span className="text-slate-500 dark:text-slate-400">None detected</span>
                    )}
                  </td>
                  <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-900 dark:text-white">
                    {col.completenessPct}%
                  </td>
                  <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-900 dark:text-white">
                    {col.uniqueCount}
                  </td>
                  <td className="py-3 px-5">
                    {col.isHighStakes ? (
                      <span className="text-red-600 dark:text-red-400 font-medium">
                        High-Stakes (HITL Gated)
                      </span>
                    ) : (
                      <span className="text-slate-600 dark:text-slate-300">Standard</span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
};
