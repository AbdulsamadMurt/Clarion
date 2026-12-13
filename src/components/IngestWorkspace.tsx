import React, { useRef, useState } from 'react';
import { FileSpreadsheet, FileText, Upload } from 'lucide-react';
import type { DataFormat, DatasetDetail } from '../types/data';

interface SampleMeta {
  key: string;
  title: string;
  subtitle: string;
  format: DataFormat;
  filename: string;
  rowCount: number;
  columnCount: number;
}

interface IngestWorkspaceProps {
  samples: SampleMeta[];
  onIngestSuccess: (dataset: DatasetDetail) => void;
}

export const IngestWorkspace: React.FC<IngestWorkspaceProps> = ({ samples, onIngestSuccess }) => {
  const [mode, setMode] = useState<'file' | 'paste'>('file');
  const [dragOver, setDragOver] = useState(false);
  const [datasetName, setDatasetName] = useState('');
  const [pasteFormat, setPasteFormat] = useState<'csv' | 'csc' | 'json'>('csv');
  const [rawText, setRawText] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const handleFile = async (file: File) => {
    setError(null);
    const ext = file.name.split('.').pop()?.toLowerCase() ?? '';
    if (!['csv', 'csc', 'xlsx', 'xls', 'json'].includes(ext)) {
      setError('Unsupported file extension. Please upload a .csv, .csc, .xlsx, or .json dataset.');
      return;
    }

    setSubmitting(true);
    try {
      const arrayBuffer = await file.arrayBuffer();
      const bytes = new Uint8Array(arrayBuffer);
      let binary = '';
      for (let i = 0; i < bytes.byteLength; i++) {
        binary += String.fromCharCode(bytes[i]);
      }
      const base64Content = btoa(binary);

      const res = await fetch('/api/datasets/ingest', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: datasetName.trim() || file.name,
          filename: file.name,
          base64Content,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Failed to ingest file');
      }
      onIngestSuccess(data as DatasetDetail);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'File upload failed');
    } finally {
      setSubmitting(false);
    }
  };

  const handlePasteSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!rawText.trim()) {
      setError('Paste CSV, CSC, or JSON records before profiling.');
      return;
    }
    setSubmitting(true);
    try {
      const res = await fetch('/api/datasets/ingest', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: datasetName.trim() || `Direct ${pasteFormat.toUpperCase()} Import`,
          filename: `pasted.${pasteFormat}`,
          format: pasteFormat,
          rawText,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Failed to parse pasted payload');
      }
      onIngestSuccess(data as DatasetDetail);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to parse pasted data');
    } finally {
      setSubmitting(false);
    }
  };

  const handleLoadSample = async (sampleKey: string) => {
    setError(null);
    setSubmitting(true);
    try {
      const res = await fetch('/api/datasets/ingest', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ sampleKey }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Failed to load sample dataset');
      }
      onIngestSuccess(data as DatasetDetail);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load sample dataset');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-8">
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-6">
        <div className="flex flex-wrap items-center justify-between gap-4 pb-5 border-b border-slate-200 dark:border-slate-800">
          <div>
            <h2 className="text-lg font-display font-semibold text-slate-950 dark:text-white">
              Ingest &amp; Profile Dataset
            </h2>
            <p className="text-sm text-slate-600 dark:text-slate-300 mt-0.5">
              Upload .csc, .csv, .xlsx, or .json files. Payloads are automatically profiled, scanned for anomalies, and stored securely.
            </p>
          </div>

          <div className="flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-md">
            <button
              type="button"
              onClick={() => setMode('file')}
              className={`px-3 py-1.5 text-xs font-medium rounded transition-colors whitespace-nowrap cursor-pointer ${
                mode === 'file'
                  ? 'bg-white dark:bg-slate-950 text-slate-950 dark:text-white shadow-xs'
                  : 'text-slate-600 dark:text-slate-300 hover:text-slate-950 dark:hover:text-white'
              }`}
            >
              File Upload
            </button>
            <button
              type="button"
              onClick={() => setMode('paste')}
              className={`px-3 py-1.5 text-xs font-medium rounded transition-colors whitespace-nowrap cursor-pointer ${
                mode === 'paste'
                  ? 'bg-white dark:bg-slate-950 text-slate-950 dark:text-white shadow-xs'
                  : 'text-slate-600 dark:text-slate-300 hover:text-slate-950 dark:hover:text-white'
              }`}
            >
              Paste Raw Data
            </button>
          </div>
        </div>

        <div className="mt-5 space-y-5">
          <div>
            <label
              htmlFor="dataset-name"
              className="block text-xs font-medium text-slate-900 dark:text-white mb-1.5"
            >
              Optional Dataset Name
            </label>
            <input
              id="dataset-name"
              type="text"
              value={datasetName}
              onChange={(e) => setDatasetName(e.target.value)}
              placeholder="e.g., Q4 Regional Operations Audit"
              className="w-full max-w-md px-3 py-2 text-sm text-slate-900 dark:text-white bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-md focus:outline-none focus:border-slate-900 dark:focus:border-white"
            />
          </div>

          {error && (
            <div className="px-4 py-3 bg-red-600/5 border border-red-600/30 rounded-md text-xs text-red-600 dark:text-red-400">
              {error}
            </div>
          )}

          {mode === 'file' ? (
            <div
              onDragOver={(e) => {
                e.preventDefault();
                setDragOver(true);
              }}
              onDragLeave={() => setDragOver(false)}
              onDrop={(e) => {
                e.preventDefault();
                setDragOver(false);
                const file = e.dataTransfer.files?.[0];
                if (file) void handleFile(file);
              }}
              onClick={() => fileInputRef.current?.click()}
              className={`border-2 border-dashed rounded-lg px-6 py-12 text-center cursor-pointer transition-colors ${
                dragOver
                  ? 'border-blue-600 bg-blue-600/5'
                  : 'border-slate-300 dark:border-slate-700 hover:border-slate-500 dark:hover:border-slate-500 bg-slate-50 dark:bg-slate-950/60'
              }`}
            >
              <input
                ref={fileInputRef}
                type="file"
                accept=".csv,.csc,.xlsx,.xls,.json"
                className="hidden"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (file) void handleFile(file);
                }}
              />
              <Upload className="w-8 h-8 text-blue-600 dark:text-blue-400 mx-auto mb-3" />
              <div className="text-sm font-medium text-slate-950 dark:text-white">
                {submitting
                  ? 'Parsing & profiling dataset…'
                  : 'Drop a dataset file here or click to browse'}
              </div>
              <div className="mt-1.5 text-xs text-slate-600 dark:text-slate-300">
                Supported formats: .csc · .csv · .xlsx · .json (up to 15 MB)
              </div>
            </div>
          ) : (
            <form onSubmit={handlePasteSubmit} className="space-y-4">
              <div className="flex items-center gap-2">
                <span className="text-xs font-medium text-slate-900 dark:text-white">Format:</span>
                {(['csv', 'csc', 'json'] as const).map((fmt) => (
                  <button
                    key={fmt}
                    type="button"
                    onClick={() => setPasteFormat(fmt)}
                    className={`px-3 py-1 text-xs font-mono uppercase rounded border cursor-pointer ${
                      pasteFormat === fmt
                        ? 'bg-slate-900 text-white border-slate-900 dark:bg-white dark:text-slate-950 dark:border-white'
                        : 'bg-white dark:bg-slate-950 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:text-slate-950 dark:hover:text-white'
                    }`}
                  >
                    .{fmt}
                  </button>
                ))}
              </div>
              <textarea
                rows={8}
                value={rawText}
                onChange={(e) => setRawText(e.target.value)}
                placeholder={
                  pasteFormat === 'json'
                    ? '[{"order_id": "ORD-101", "amount": 420.50, "email": "ops@company.com"}]'
                    : 'order_id,customer,amount,status,order_date\nORD-101,Acme Corp,$1240.00,Paid,2026-10-01'
                }
                className="w-full p-3 font-mono text-xs text-slate-900 dark:text-white bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-md focus:outline-none focus:border-slate-900 dark:focus:border-white"
              />
              <button
                type="submit"
                disabled={submitting}
                className="px-5 py-2.5 text-xs font-medium text-white bg-slate-900 hover:bg-slate-800 dark:bg-white dark:text-slate-950 dark:hover:bg-slate-200 disabled:opacity-50 rounded-md transition-colors cursor-pointer"
              >
                {submitting ? 'Profiling Dataset…' : 'Ingest & Profile Data'}
              </button>
            </form>
          )}
        </div>
      </div>

      {/* 1-Click Sample Datasets */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-6">
        <div className="mb-4">
          <h3 className="text-base font-display font-semibold text-slate-950 dark:text-white">
            Load Benchmark Datasets
          </h3>
          <p className="text-xs text-slate-600 dark:text-slate-300 mt-0.5">
            Test multi-format ingestion (.xlsx, .csc, .json), statistical outlier detection, PII masking, and HITL review in one click.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {samples.map((s) => (
            <div
              key={s.key}
              className="border border-slate-200 dark:border-slate-800 rounded-lg p-4 flex flex-col justify-between bg-slate-50 dark:bg-slate-950/60"
            >
              <div>
                <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400 mb-2">
                  <span className="font-mono uppercase font-medium text-blue-600 dark:text-blue-400">
                    .{s.format}
                  </span>
                  <span className="tabular-nums">
                    {s.rowCount} rows · {s.columnCount} cols
                  </span>
                </div>
                <div className="text-sm font-display font-semibold text-slate-950 dark:text-white flex items-center gap-2">
                  {s.format === 'xlsx' ? (
                    <FileSpreadsheet className="w-4 h-4 text-blue-600 dark:text-blue-400 shrink-0" />
                  ) : (
                    <FileText className="w-4 h-4 text-blue-600 dark:text-blue-400 shrink-0" />
                  )}
                  <span>{s.title}</span>
                </div>
                <p className="mt-1.5 text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                  {s.subtitle}
                </p>
              </div>
              <button
                type="button"
                disabled={submitting}
                onClick={() => handleLoadSample(s.key)}
                className="mt-4 w-full py-2 px-3 text-xs font-medium text-slate-900 dark:text-white bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 hover:border-slate-900 dark:hover:border-white rounded-md transition-colors cursor-pointer"
              >
                Ingest &amp; Profile
              </button>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};
