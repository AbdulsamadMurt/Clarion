import React from 'react';
import { ArrowRight, CheckCircle2, Download, Trash2 } from 'lucide-react';
import type { DatasetSummary, OverviewAnalytics } from '../types/data';
import { IssueCategoryBarChart, QualityTrendChart } from './Charts';

interface OverviewDashboardProps {
  overview: OverviewAnalytics | null;
  datasets: DatasetSummary[];
  loading: boolean;
  onSelectDataset: (id: string, targetTab: 'review' | 'insights') => void;
  onDeleteDataset: (id: string) => void;
  onNavigateIngest: () => void;
}

export const OverviewDashboard: React.FC<OverviewDashboardProps> = ({
  overview,
  datasets,
  loading,
  onSelectDataset,
  onDeleteDataset,
  onNavigateIngest,
}) => {
  if (loading && !overview) {
    return (
      <div className="space-y-6">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {[0, 1, 2, 3].map((i) => (
            <div
              key={i}
              className="h-24 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg animate-pulse"
            />
          ))}
        </div>
        <div className="h-72 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg animate-pulse" />
      </div>
    );
  }

  return (
    <div className="space-y-8">
      {/* 4-column full-width KPI strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-5">
          <div className="text-xs font-medium text-slate-600 dark:text-slate-300">
            Records Processed
          </div>
          <div className="mt-2 text-2xl font-display font-bold text-slate-950 dark:text-white tabular-nums">
            {(overview?.totalRowsProcessed ?? 0).toLocaleString()}
          </div>
          <div className="mt-1 text-xs text-slate-500 dark:text-slate-400 tabular-nums">
            Across {overview?.totalDatasets ?? 0} active datasets
          </div>
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-5">
          <div className="text-xs font-medium text-slate-600 dark:text-slate-300">
            Mean Data Accuracy
          </div>
          <div className="mt-2 text-2xl font-display font-bold text-slate-950 dark:text-white tabular-nums">
            {overview?.avgAccuracyScore ?? 100}%
          </div>
          <div className="mt-1 text-xs text-emerald-600 dark:text-emerald-400 font-medium tabular-nums">
            {overview?.avgCompletenessScore ?? 100}% mean completeness
          </div>
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-5">
          <div className="text-xs font-medium text-slate-600 dark:text-slate-300">
            Pending HITL Reviews
          </div>
          <div className="mt-2 text-2xl font-display font-bold text-slate-950 dark:text-white tabular-nums">
            {overview?.pendingHitlTotal ?? 0}
          </div>
          <div className="mt-1 text-xs text-amber-600 dark:text-amber-400 font-medium tabular-nums">
            {overview?.resolvedIssuesTotal ?? 0} anomalies verified
          </div>
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-5">
          <div className="text-xs font-medium text-slate-600 dark:text-slate-300">
            Verified Anomalies
          </div>
          <div className="mt-2 text-2xl font-display font-bold text-slate-950 dark:text-white inline-flex items-center gap-2 tabular-nums">
            <CheckCircle2 className="w-5 h-5 text-emerald-600 dark:text-emerald-400" />
            <span>{overview?.resolvedIssuesTotal ?? 0}</span>
          </div>
          <div className="mt-1 text-xs text-slate-500 dark:text-slate-400 tabular-nums">
            Human-in-the-loop audit verified
          </div>
        </div>
      </div>

      {/* Real-time Visualization Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-7 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-6">
          <div className="flex items-start justify-between gap-4 mb-4">
            <div>
              <h2 className="text-base font-display font-semibold text-slate-950 dark:text-white">
                Accuracy &amp; Completeness Across Datasets
              </h2>
              <p className="text-xs text-slate-600 dark:text-slate-300 mt-0.5">
                Real-time quality trajectory recalculated on every human-in-the-loop verification.
              </p>
            </div>
          </div>
          <QualityTrendChart data={overview?.qualityTrendSeries ?? []} />
        </div>

        <div className="lg:col-span-5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-6">
          <div className="mb-4">
            <h2 className="text-base font-display font-semibold text-slate-950 dark:text-white">
              Validation Findings by Category
            </h2>
            <p className="text-xs text-slate-600 dark:text-slate-300 mt-0.5">
              Resolved vs. pending anomalies across ingested schemas.
            </p>
          </div>
          <IssueCategoryBarChart data={overview?.issueCategoryBreakdown ?? []} />
        </div>
      </div>

      {/* Processed Datasets Directory */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg">
        <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-4">
          <div>
            <h2 className="text-base font-display font-semibold text-slate-950 dark:text-white">
              Processed Datasets
            </h2>
            <p className="text-xs text-slate-600 dark:text-slate-300 mt-0.5">
              Select any dataset to inspect high-stakes HITL reviews, generate AI reports, or download audit summaries.
            </p>
          </div>
          <button
            onClick={onNavigateIngest}
            className="px-4 py-2 text-xs font-medium text-white bg-slate-900 hover:bg-slate-800 dark:bg-white dark:text-slate-950 dark:hover:bg-slate-200 rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            Ingest New Data
          </button>
        </div>

        {datasets.length === 0 ? (
          <div className="px-6 py-12 text-center">
            <p className="text-sm text-slate-600 dark:text-slate-300">
              No datasets processed yet. Upload a .csv, .csc, .xlsx, or .json file to begin.
            </p>
            <button
              onClick={onNavigateIngest}
              className="mt-4 px-4 py-2 text-xs font-medium text-white bg-slate-900 hover:bg-slate-800 dark:bg-white dark:text-slate-950 dark:hover:bg-slate-200 rounded-md transition-colors cursor-pointer"
            >
              Upload First Dataset
            </button>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/50 text-[12px] font-medium text-slate-600 dark:text-slate-300">
                  <th className="py-2.5 px-6">Dataset</th>
                  <th className="py-2.5 px-4 text-right">Rows</th>
                  <th className="py-2.5 px-4 text-right">Accuracy</th>
                  <th className="py-2.5 px-4 text-right">Trust Score</th>
                  <th className="py-2.5 px-4 text-right">HITL Queue</th>
                  <th className="py-2.5 px-6 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 dark:divide-slate-800 text-sm">
                {datasets.map((ds) => (
                  <tr
                    key={ds.id}
                    className="hover:bg-slate-50 dark:hover:bg-slate-800/50 transition-colors"
                  >
                    <td className="py-3 px-6">
                      <div className="font-medium text-slate-950 dark:text-white">{ds.name}</div>
                      <div className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 flex items-center gap-1.5">
                        <span className="font-mono uppercase">{ds.sourceFormat}</span>
                        <span aria-hidden="true">·</span>
                        <span>{ds.columnCount} columns</span>
                        <span aria-hidden="true">·</span>
                        <span>{ds.detectedDomain ?? 'Ready for AI profiling'}</span>
                      </div>
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-900 dark:text-white">
                      {ds.rowCount.toLocaleString()}
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums font-medium text-slate-950 dark:text-white">
                      {ds.accuracyScore}%
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums">
                      <span
                        className={
                          ds.trustScore >= 90
                            ? 'text-emerald-600 dark:text-emerald-400 font-medium'
                            : ds.trustScore >= 60
                            ? 'text-amber-600 dark:text-amber-400 font-medium'
                            : 'text-red-600 dark:text-red-400 font-medium'
                        }
                      >
                        {ds.trustScore}%
                      </span>
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums">
                      {ds.pendingHitlCount > 0 ? (
                        <span className="text-amber-600 dark:text-amber-400 font-medium">
                          {ds.pendingHitlCount} pending
                        </span>
                      ) : (
                        <span className="text-emerald-600 dark:text-emerald-400">Verified</span>
                      )}
                    </td>
                    <td className="py-3 px-6 text-right">
                      <div className="inline-flex items-center gap-2">
                        <button
                          onClick={() => onSelectDataset(ds.id, 'review')}
                          className="px-2.5 py-1.5 text-xs font-medium text-slate-900 dark:text-white bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 rounded transition-colors whitespace-nowrap cursor-pointer"
                        >
                          Review
                        </button>
                        <button
                          onClick={() => onSelectDataset(ds.id, 'insights')}
                          className="px-2.5 py-1.5 text-xs font-medium text-blue-600 dark:text-blue-400 hover:bg-blue-600/10 rounded transition-colors inline-flex items-center gap-1 whitespace-nowrap cursor-pointer"
                        >
                          <span>Insights</span>
                          <ArrowRight className="w-3.5 h-3.5" />
                        </button>
                        <a
                          href={`/api/datasets/${ds.id}/report-bundle?format=html`}
                          title="Download Statistical & History Summary"
                          className="p-1.5 text-slate-600 dark:text-slate-300 hover:text-slate-950 dark:hover:text-white rounded hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
                        >
                          <Download className="w-3.5 h-3.5" />
                        </a>
                        <button
                          onClick={() => onDeleteDataset(ds.id)}
                          title="Delete Dataset"
                          className="p-1.5 text-slate-500 dark:text-slate-400 hover:text-red-600 dark:hover:text-red-400 rounded hover:bg-red-600/10 transition-colors cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Processing Audit History */}
      {overview && overview.recentHistory.length > 0 && (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg">
          <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800">
            <h2 className="text-base font-display font-semibold text-slate-950 dark:text-white">
              Recent Processing &amp; Verification History
            </h2>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/50 text-[12px] font-medium text-slate-600 dark:text-slate-300">
                  <th className="py-2.5 px-6">Timestamp</th>
                  <th className="py-2.5 px-4">Dataset</th>
                  <th className="py-2.5 px-4">Event</th>
                  <th className="py-2.5 px-4">Actor</th>
                  <th className="py-2.5 px-6 text-right">Checksum</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 dark:divide-slate-800 text-xs">
                {overview.recentHistory.slice(0, 8).map((evt) => (
                  <tr key={evt.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/50">
                    <td className="py-2.5 px-6 font-mono tabular-nums text-slate-500 dark:text-slate-400 whitespace-nowrap">
                      {new Date(evt.timestamp).toLocaleString()}
                    </td>
                    <td className="py-2.5 px-4 font-medium text-slate-950 dark:text-white whitespace-nowrap">
                      {evt.datasetName}
                    </td>
                    <td className="py-2.5 px-4 text-slate-800 dark:text-slate-200">{evt.summary}</td>
                    <td className="py-2.5 px-4 text-slate-600 dark:text-slate-300 whitespace-nowrap">
                      {evt.actor}
                    </td>
                    <td className="py-2.5 px-6 text-right font-mono tabular-nums text-slate-500 dark:text-slate-400">
                      {evt.afterChecksum}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
};
