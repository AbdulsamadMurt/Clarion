import React, { useEffect, useState } from 'react';
import { Download, Send, Sparkles } from 'lucide-react';
import type { DatasetDetail } from '../types/data';
import { NumericHistogramChart } from './Charts';

interface InsightsReportsWorkspaceProps {
  dataset: DatasetDetail | null;
  onDatasetUpdated: (updated: DatasetDetail) => void;
}

export const InsightsReportsWorkspace: React.FC<InsightsReportsWorkspaceProps> = ({
  dataset,
  onDatasetUpdated,
}) => {
  const [selectedColumnName, setSelectedColumnName] = useState<string>('');
  const [generating, setGenerating] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [question, setQuestion] = useState('');
  const [qaAnswer, setQaAnswer] = useState<string | null>(null);
  const [asking, setAsking] = useState(false);

  useEffect(() => {
    if (!dataset) return;
    const numericCol = dataset.columns.find((c) => c.numericStats);
    setSelectedColumnName(numericCol?.name ?? dataset.columns[0]?.name ?? '');
    setQaAnswer(null);
    setError(null);
  }, [dataset?.id]);

  if (!dataset) {
    return (
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-12 text-center">
        <p className="text-sm text-slate-600 dark:text-slate-300">
          Select or ingest a dataset to inspect automated statistical insights and download audit reports.
        </p>
      </div>
    );
  }

  const activeColumn =
    dataset.columns.find((c) => c.name === selectedColumnName) ?? dataset.columns[0];

  const handleGenerateInsights = async () => {
    setError(null);
    setGenerating(true);
    try {
      const res = await fetch(`/api/datasets/${dataset.id}/insights`, { method: 'POST' });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to generate AI report');
      onDatasetUpdated(data as DatasetDetail);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to generate AI insights');
    } finally {
      setGenerating(false);
    }
  };

  const handleAskQuestion = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!question.trim()) return;
    setError(null);
    setAsking(true);
    try {
      const res = await fetch(`/api/datasets/${dataset.id}/ask`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ question }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Analyst query failed');
      setQaAnswer(data.answer as string);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to answer question');
    } finally {
      setAsking(false);
    }
  };

  const report = dataset.aiReport;

  return (
    <div className="space-y-6">
      {/* Header & Download Summary Bar */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <div className="text-xs text-slate-600 dark:text-slate-300 flex items-center gap-2">
              <span>{report?.detectedDomain ?? 'Statistical Profile & Automated Intelligence'}</span>
              <span aria-hidden="true">·</span>
              <span className="tabular-nums">Accuracy {dataset.accuracyScore}%</span>
              <span aria-hidden="true">·</span>
              <span className="tabular-nums">Trust {dataset.trustScore}%</span>
            </div>
            <h2 className="mt-1 text-xl font-display font-semibold text-slate-950 dark:text-white">
              {dataset.name}
            </h2>
          </div>

          <button
            type="button"
            disabled={generating}
            onClick={handleGenerateInsights}
            className="px-4 py-2 text-xs font-medium text-white bg-slate-900 hover:bg-slate-800 dark:bg-white dark:text-slate-950 dark:hover:bg-slate-200 disabled:opacity-50 rounded-md inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
          >
            <Sparkles className="w-3.5 h-3.5" />
            <span>
              {generating
                ? 'Analyzing Profile & Trends…'
                : report
                ? 'Regenerate Automated Report'
                : 'Generate Automated Report'}
            </span>
          </button>
        </div>

        {/* Download Summary of Processing History & Statistical Trends */}
        <div className="mt-5 pt-5 border-t border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-4">
          <div>
            <div className="text-xs font-semibold text-slate-950 dark:text-white">
              Download Processing History &amp; Statistical Trends
            </div>
            <div className="text-xs text-slate-600 dark:text-slate-300 mt-0.5">
              Export executive summaries, immutable verification logs, or cleaned datasets.
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <a
              href={`/api/datasets/${dataset.id}/report-bundle?format=html`}
              className="px-3 py-1.5 text-xs font-medium text-slate-950 dark:text-white bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 border border-slate-200 dark:border-slate-700 rounded inline-flex items-center gap-1.5 whitespace-nowrap"
            >
              <Download className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
              <span>Summary Report (.html)</span>
            </a>
            <a
              href={`/api/datasets/${dataset.id}/report-bundle?format=json`}
              className="px-3 py-1.5 text-xs font-medium text-slate-900 dark:text-white bg-white dark:bg-slate-950 hover:bg-slate-100 dark:hover:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded inline-flex items-center gap-1.5 whitespace-nowrap"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Trends Bundle (.json)</span>
            </a>
            <a
              href={`/api/datasets/${dataset.id}/report-bundle?format=csv`}
              className="px-3 py-1.5 text-xs font-medium text-slate-900 dark:text-white bg-white dark:bg-slate-950 hover:bg-slate-100 dark:hover:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded inline-flex items-center gap-1.5 whitespace-nowrap"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Audit Log (.csv)</span>
            </a>
            <a
              href={`/api/datasets/${dataset.id}/export?format=xlsx`}
              className="px-3 py-1.5 text-xs font-medium text-blue-600 dark:text-blue-400 bg-blue-600/5 hover:bg-blue-600/10 border border-blue-600/25 rounded inline-flex items-center gap-1.5 whitespace-nowrap"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Clean Data (.xlsx)</span>
            </a>
          </div>
        </div>
      </div>

      {error && (
        <div className="px-4 py-3 bg-red-600/5 border border-red-600/30 rounded-md text-xs text-red-600 dark:text-red-400">
          {error}
        </div>
      )}

      {/* Automated AI Report */}
      {report ? (
        <div className="space-y-6">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            <div className="lg:col-span-8 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-6 space-y-4">
              <div className="text-xs text-slate-600 dark:text-slate-300">
                Executive Summary · {report.modelUsed} ·{' '}
                {new Date(report.generatedAt).toLocaleString()}
              </div>
              <p className="text-sm text-slate-900 dark:text-white leading-relaxed">
                {report.executiveSummary}
              </p>

              <div className="pt-4 border-t border-slate-200 dark:border-slate-800">
                <h3 className="text-xs font-semibold text-slate-950 dark:text-white mb-2">
                  What to Analyze in This Dataset
                </h3>
                <ul className="space-y-1.5 text-xs text-slate-800 dark:text-slate-200">
                  {report.whatToAnalyze.map((item, idx) => (
                    <li key={idx} className="flex items-start gap-2">
                      <span className="font-mono text-blue-600 dark:text-blue-400 font-semibold">
                        0{idx + 1}.
                      </span>
                      <span>{item}</span>
                    </li>
                  ))}
                </ul>
              </div>
            </div>

            <div className="lg:col-span-4 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-6 space-y-3">
              <h3 className="text-sm font-display font-semibold text-slate-950 dark:text-white">
                How to Present Findings
              </h3>
              <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                {report.presentationGuidance}
              </p>
            </div>
          </div>

          {/* Key Findings */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {report.keyFindings.map((f, idx) => (
              <div
                key={idx}
                className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-5"
              >
                <div className="text-xs text-slate-500 dark:text-slate-400">
                  {f.impact === 'positive'
                    ? 'Positive Signal'
                    : f.impact === 'negative'
                    ? 'Risk / Anomaly'
                    : 'Observation'}
                </div>
                <div className="mt-1 text-lg font-display font-bold text-slate-950 dark:text-white tabular-nums">
                  {f.metric}
                </div>
                <div className="mt-1 text-sm font-semibold text-slate-900 dark:text-white">
                  {f.title}
                </div>
                <p className="mt-1.5 text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                  {f.detail}
                </p>
              </div>
            ))}
          </div>

          {/* Statistical Trends & Actionable Recommendations */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-6">
              <h3 className="text-base font-display font-semibold text-slate-950 dark:text-white mb-4">
                Statistical Trends Detected
              </h3>
              <div className="divide-y divide-slate-200 dark:divide-slate-800">
                {report.statisticalTrends.map((t, idx) => (
                  <div key={idx} className="py-3 first:pt-0 last:pb-0">
                    <div className="text-sm font-medium text-slate-950 dark:text-white">
                      {t.trend}
                    </div>
                    <div className="mt-1 text-xs text-slate-600 dark:text-slate-400 font-mono">
                      {t.evidence}
                    </div>
                    <div className="mt-1 text-xs text-slate-800 dark:text-slate-200">
                      {t.implication}
                    </div>
                  </div>
                ))}
              </div>
            </div>

            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-6">
              <h3 className="text-base font-display font-semibold text-slate-950 dark:text-white mb-4">
                Actionable Recommendations
              </h3>
              <div className="divide-y divide-slate-200 dark:divide-slate-800">
                {report.actionableRecommendations.map((rec, idx) => (
                  <div key={idx} className="py-3 first:pt-0 last:pb-0">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-sm font-medium text-slate-950 dark:text-white">
                        {rec.action}
                      </span>
                      <span
                        className={`text-xs font-medium whitespace-nowrap ${
                          rec.priority === 'High'
                            ? 'text-red-600 dark:text-red-400'
                            : rec.priority === 'Medium'
                            ? 'text-amber-600 dark:text-amber-400'
                            : 'text-slate-600 dark:text-slate-300'
                        }`}
                      >
                        {rec.priority} Priority
                      </span>
                    </div>
                    <p className="mt-1 text-xs text-slate-600 dark:text-slate-300">
                      {rec.expectedOutcome}
                    </p>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      ) : (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-8 text-center">
          <Sparkles className="w-7 h-7 text-blue-600 dark:text-blue-400 mx-auto mb-2" />
          <div className="text-sm font-medium text-slate-950 dark:text-white">
            Automated Executive Report Not Generated Yet
          </div>
          <p className="text-xs text-slate-600 dark:text-slate-300 mt-1 max-w-lg mx-auto">
            Click &ldquo;Generate Automated Report&rdquo; to analyze your sanitized schema statistics, identify what matters most for your domain, and produce stakeholder presentation guidance.
          </p>
        </div>
      )}

      {/* Interactive Column Statistical Explorer */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-6">
        <div className="flex flex-wrap items-center justify-between gap-4 pb-4 border-b border-slate-200 dark:border-slate-800">
          <div>
            <h3 className="text-base font-display font-semibold text-slate-950 dark:text-white">
              Column Distribution &amp; Statistical Explorer
            </h3>
            <p className="text-xs text-slate-600 dark:text-slate-300 mt-0.5">
              Inspect deterministic histograms, central tendencies, and categorical frequencies.
            </p>
          </div>
          <select
            value={activeColumn?.name ?? ''}
            onChange={(e) => setSelectedColumnName(e.target.value)}
            className="px-3 py-1.5 text-xs font-mono text-slate-950 dark:text-white bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded focus:outline-none focus:border-slate-900 dark:focus:border-white"
          >
            {dataset.columns.map((c) => (
              <option key={c.name} value={c.name}>
                {c.name} ({c.inferredType})
              </option>
            ))}
          </select>
        </div>

        <div className="mt-5">
          {activeColumn && <NumericHistogramChart column={activeColumn} />}
        </div>
      </div>

      {/* Analyst Follow-Up Query */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-6 space-y-3">
        <h3 className="text-sm font-display font-semibold text-slate-950 dark:text-white">
          Query Dataset Statistics &amp; Findings
        </h3>
        <form onSubmit={handleAskQuestion} className="flex flex-wrap gap-2">
          <input
            type="text"
            value={question}
            onChange={(e) => setQuestion(e.target.value)}
            placeholder="e.g., Which column exhibits the highest variance or risk exposure?"
            className="flex-1 min-w-[240px] px-3 py-2 text-xs text-slate-900 dark:text-white bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded focus:outline-none focus:border-slate-900 dark:focus:border-white"
          />
          <button
            type="submit"
            disabled={asking || !question.trim()}
            className="px-4 py-2 text-xs font-medium text-white bg-slate-900 hover:bg-slate-800 dark:bg-white dark:text-slate-950 dark:hover:bg-slate-200 disabled:opacity-50 rounded inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
          >
            <Send className="w-3.5 h-3.5" />
            <span>{asking ? 'Analyzing…' : 'Ask Analyst'}</span>
          </button>
        </form>
        {qaAnswer && (
          <div className="p-4 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded text-xs text-slate-900 dark:text-white leading-relaxed">
            {qaAnswer}
          </div>
        )}
      </div>
    </div>
  );
};
