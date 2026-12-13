import crypto from 'crypto';
import dotenv from 'dotenv';
import express, { type NextFunction, type Request, type Response } from 'express';
import path from 'path';
import { createServer as createViteServer } from 'vite';
import type {
  DataFormat,
  DatasetDetail,
  DatasetSummary,
  OverviewAnalytics,
  ReviewStatus,
  WorkspaceApiKey,
} from './src/types/data';
import { answerDatasetQuestion, generateDatasetInsights } from './server/aiInsights';
import {
  computeSha256,
  deleteDatasetEncrypted,
  listEncryptedDatasetIds,
  loadDatasetEncrypted,
  loadEncryptedKeyStore,
  pruneStaleEphemeralVaultEntries,
  saveDatasetEncrypted,
  saveEncryptedKeyStore,
} from './server/cryptoVault';
import {
  applyIssueResolution,
  applyLowRiskAutoClean,
  createDatasetRecord,
  exportDatasetToFormat,
  parseUploadedPayload,
  type DataRow,
} from './server/profiler';
import { SAMPLE_DATASETS } from './server/sampleDatasets';

dotenv.config();

interface StoredApiKeyRecord extends WorkspaceApiKey {
  tokenHash: string;
}

const PORT = 3000;
const VALID_REVIEW_ACTIONS = new Set<Exclude<ReviewStatus, 'pending'>>([
  'approved',
  'edited',
  'rejected',
  'quarantined',
]);

function toSummary(ds: DatasetDetail): DatasetSummary {
  return {
    id: ds.id,
    name: ds.name,
    sourceFormat: ds.sourceFormat,
    ingestedAt: ds.ingestedAt,
    updatedAt: ds.updatedAt,
    rowCount: ds.rowCount,
    columnCount: ds.columnCount,
    accuracyScore: ds.accuracyScore,
    completenessScore: ds.completenessScore,
    trustScore: ds.trustScore,
    pendingHitlCount: ds.pendingHitlCount,
    totalIssueCount: ds.totalIssueCount,
    resolvedIssueCount: ds.resolvedIssueCount,
    quarantinedCount: ds.quarantinedCount,
    hasAiReport: Boolean(ds.aiReport),
    detectedDomain: ds.aiReport?.detectedDomain,
    securityMeta: ds.securityMeta,
  };
}

function loadAllDatasets(): DatasetDetail[] {
  const ids = listEncryptedDatasetIds();
  const list: DatasetDetail[] = [];
  for (const id of ids) {
    try {
      const ds = loadDatasetEncrypted<DatasetDetail>(id);
      if (ds) list.push(ds);
    } catch (err) {
      console.error(`Failed to decrypt dataset ${id}:`, err);
    }
  }
  return list.sort((a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime());
}

function seedInitialDatasetsIfEmpty(): void {
  const existing = listEncryptedDatasetIds();
  if (existing.length > 0) return;

  // Seed two realistic sample datasets into encrypted vault on initial boot
  for (const preset of SAMPLE_DATASETS.slice(0, 2)) {
    const ds = createDatasetRecord({
      name: preset.title,
      format: preset.format,
      headers: preset.headers,
      rows: preset.rows,
      actor: 'Initial Workspace Seed',
    });
    saveDatasetEncrypted(ds.id, ds);
  }
}

function verifyWorkspaceApiKey(req: Request, res: Response, next: NextFunction): void {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Missing Bearer API token in Authorization header' });
    return;
  }
  const token = authHeader.slice('Bearer '.length).trim();
  if (!token) {
    res.status(401).json({ error: 'Empty Bearer token' });
    return;
  }

  const incomingHash = computeSha256(token);
  const incomingBuf = Buffer.from(incomingHash, 'hex');

  // Check server-configured INGEST_API_KEY first
  const envKey = process.env.INGEST_API_KEY?.trim();
  if (envKey) {
    const envBuf = Buffer.from(computeSha256(envKey), 'hex');
    if (envBuf.length === incomingBuf.length && crypto.timingSafeEqual(envBuf, incomingBuf)) {
      res.locals.apiKeyName = 'Server Environment Key';
      next();
      return;
    }
  }

  const keys = loadEncryptedKeyStore<StoredApiKeyRecord[]>([]);
  let matched: StoredApiKeyRecord | undefined;
  for (const record of keys) {
    if (record.status !== 'active') continue;
    const storedBuf = Buffer.from(record.tokenHash, 'hex');
    if (storedBuf.length === incomingBuf.length && crypto.timingSafeEqual(storedBuf, incomingBuf)) {
      matched = record;
      break;
    }
  }

  if (!matched) {
    res.status(403).json({ error: 'Invalid or revoked workspace API key' });
    return;
  }

  matched.lastUsedAt = new Date().toISOString();
  saveEncryptedKeyStore(keys);
  res.locals.apiKeyName = matched.name;
  next();
}

function escapeHtml(input: string): string {
  return input
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function buildPrintableReportHtml(ds: DatasetDetail): string {
  const statsRows = ds.columns
    .map((c) => {
      const statsText = c.numericStats
        ? `Min ${c.numericStats.min.toFixed(2)} · Med ${c.numericStats.median.toFixed(2)} · Mean ${c.numericStats.mean.toFixed(2)} · Max ${c.numericStats.max.toFixed(2)} · σ ${c.numericStats.stdDev.toFixed(2)}`
        : `${c.uniqueCount} unique values`;
      return `<tr>
        <td><strong>${escapeHtml(c.name)}</strong></td>
        <td>${escapeHtml(c.inferredType)}</td>
        <td>${c.completenessPct}%</td>
        <td>${c.isHighStakes ? 'High-Stakes' : 'Standard'}</td>
        <td>${escapeHtml(statsText)}</td>
      </tr>`;
    })
    .join('');

  const historyRows = ds.history
    .map(
      (h) => `<tr>
        <td>${escapeHtml(new Date(h.timestamp).toLocaleString())}</td>
        <td>${escapeHtml(h.action)}</td>
        <td>${escapeHtml(h.actor)}</td>
        <td>${escapeHtml(h.summary)}</td>
        <td><code>${escapeHtml(h.afterChecksum)}</code></td>
      </tr>`
    )
    .join('');

  const aiHtml = ds.aiReport
    ? `<section>
        <h2>Automated Executive Insights (${escapeHtml(ds.aiReport.detectedDomain)})</h2>
        <p>${escapeHtml(ds.aiReport.executiveSummary)}</p>
        <h3>Key Findings</h3>
        <ul>${ds.aiReport.keyFindings
          .map(
            (f) =>
              `<li><strong>${escapeHtml(f.title)} (${escapeHtml(f.metric)}):</strong> ${escapeHtml(f.detail)}</li>`
          )
          .join('')}</ul>
        <h3>Statistical Trends</h3>
        <ul>${ds.aiReport.statisticalTrends
          .map(
            (t) =>
              `<li><strong>${escapeHtml(t.trend)}:</strong> ${escapeHtml(t.evidence)} — ${escapeHtml(t.implication)}</li>`
          )
          .join('')}</ul>
        <h3>Actionable Recommendations</h3>
        <ul>${ds.aiReport.actionableRecommendations
          .map(
            (r) =>
              `<li><strong>[${escapeHtml(r.priority)}] ${escapeHtml(r.action)}:</strong> ${escapeHtml(r.expectedOutcome)}</li>`
          )
          .join('')}</ul>
      </section>`
    : '';

  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <title>${escapeHtml(ds.name)} — Clarion Processing & Statistical Summary</title>
  <style>
    body { font-family: system-ui, -apple-system, sans-serif; color: #1C2E4A; max-width: 960px; margin: 40px auto; padding: 0 24px; line-height: 1.55; }
    h1, h2, h3 { color: #132238; }
    .meta { color: #4A6082; font-size: 14px; border-bottom: 1px solid #E2E8F0; padding-bottom: 16px; margin-bottom: 24px; }
    .kpis { display: grid; grid-template-columns: repeat(4, 1fr); gap: 16px; margin: 20px 0 32px; }
    .kpi { border: 1px solid #E2E8F0; border-radius: 8px; padding: 14px; background: #F7F9FC; }
    .kpi-label { font-size: 12px; color: #4A6082; }
    .kpi-val { font-size: 24px; font-weight: 700; color: #132238; font-variant-numeric: tabular-nums; }
    table { width: 100%; border-collapse: collapse; margin: 16px 0 32px; font-size: 13px; }
    th, td { border-bottom: 1px solid #E2E8F0; text-align: left; padding: 8px 10px; vertical-align: top; }
    th { background: #F1F5FA; color: #132238; font-weight: 600; }
    code { font-family: monospace; background: #F1F5FA; padding: 2px 5px; border-radius: 4px; }
  </style>
</head>
<body>
  <h1>${escapeHtml(ds.name)}</h1>
  <div class="meta">
    Format: ${escapeHtml(ds.sourceFormat.toUpperCase())} · Generated: ${escapeHtml(new Date().toUTCString())}
  </div>
  <div class="kpis">
    <div class="kpi"><div class="kpi-label">Records Processed</div><div class="kpi-val">${ds.rowCount}</div></div>
    <div class="kpi"><div class="kpi-label">Data Accuracy</div><div class="kpi-val">${ds.accuracyScore}%</div></div>
    <div class="kpi"><div class="kpi-label">Completeness</div><div class="kpi-val">${ds.completenessScore}%</div></div>
    <div class="kpi"><div class="kpi-label">HITL Trust Score</div><div class="kpi-val">${ds.trustScore}%</div></div>
  </div>
  ${aiHtml}
  <h2>Column Statistical Profile</h2>
  <table>
    <thead><tr><th>Column</th><th>Type</th><th>Completeness</th><th>Tier</th><th>Distribution / Summary</th></tr></thead>
    <tbody>${statsRows}</tbody>
  </table>
  <h2>Immutable Processing &amp; Audit History</h2>
  <table>
    <thead><tr><th>Timestamp</th><th>Action</th><th>Actor</th><th>Summary</th><th>Checksum</th></tr></thead>
    <tbody>${historyRows}</tbody>
  </table>
</body>
</html>`;
}

async function startServer() {
  pruneStaleEphemeralVaultEntries();
  seedInitialDatasetsIfEmpty();

  const app = express();
  app.set('trust proxy', 1);

  // In-transit & browser hardening headers
  app.use((_req, res, next) => {
    res.setHeader('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    next();
  });

  app.use(express.json({ limit: '20mb' }));
  app.use(express.text({ type: ['text/csv', 'text/plain'], limit: '20mb' }));

  // Health Check
  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, timestamp: new Date().toISOString() });
  });

  // Sample dataset presets metadata
  app.get('/api/samples', (_req, res) => {
    res.json(
      SAMPLE_DATASETS.map((s) => ({
        key: s.key,
        title: s.title,
        subtitle: s.subtitle,
        format: s.format,
        filename: s.filename,
        rowCount: s.rows.length,
        columnCount: s.headers.length,
      }))
    );
  });

  // Real-time overview analytics across all encrypted datasets
  app.get('/api/overview', (_req, res) => {
    const datasets = loadAllDatasets();
    const totalDatasets = datasets.length;
    const totalRowsProcessed = datasets.reduce((acc, d) => acc + d.rowCount, 0);
    const avgAccuracyScore =
      totalDatasets > 0
        ? Number((datasets.reduce((acc, d) => acc + d.accuracyScore, 0) / totalDatasets).toFixed(1))
        : 100;
    const avgCompletenessScore =
      totalDatasets > 0
        ? Number((datasets.reduce((acc, d) => acc + d.completenessScore, 0) / totalDatasets).toFixed(1))
        : 100;
    const pendingHitlTotal = datasets.reduce((acc, d) => acc + d.pendingHitlCount, 0);
    const resolvedIssuesTotal = datasets.reduce((acc, d) => acc + d.resolvedIssueCount, 0);

    const qualityTrendSeries = [...datasets]
      .reverse()
      .map((d) => ({
        label: d.name.length > 20 ? `${d.name.slice(0, 18)}…` : d.name,
        accuracy: d.accuracyScore,
        completeness: d.completenessScore,
        rows: d.rowCount,
      }));

    const catMap = new Map<string, { count: number; resolved: number }>();
    for (const d of datasets) {
      for (const iss of d.issues) {
        const entry = catMap.get(iss.category) ?? { count: 0, resolved: 0 };
        entry.count += 1;
        if (iss.status !== 'pending') entry.resolved += 1;
        catMap.set(iss.category, entry);
      }
    }
    const issueCategoryBreakdown = Array.from(catMap.entries()).map(([category, v]) => ({
      category,
      count: v.count,
      resolved: v.resolved,
    }));

    const recentHistory = datasets
      .flatMap((d) =>
        d.history.map((h) => ({
          ...h,
          datasetId: d.id,
          datasetName: d.name,
        }))
      )
      .sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime())
      .slice(0, 15);

    const payload: OverviewAnalytics = {
      totalDatasets,
      totalRowsProcessed,
      avgAccuracyScore,
      avgCompletenessScore,
      pendingHitlTotal,
      resolvedIssuesTotal,
      encryptedPayloadsCount: datasets.filter((d) => d.securityMeta.encryptedAtRest).length,
      qualityTrendSeries,
      issueCategoryBreakdown,
      recentHistory,
    };

    res.json(payload);
  });

  // List datasets
  app.get('/api/datasets', (_req, res) => {
    const datasets = loadAllDatasets().map(toSummary);
    res.json(datasets);
  });

  // Get single dataset detail
  app.get('/api/datasets/:id', (req, res) => {
    try {
      const ds = loadDatasetEncrypted<DatasetDetail>(req.params.id);
      if (!ds) {
        res.status(404).json({ error: 'Dataset not found' });
        return;
      }
      res.json(ds);
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Invalid dataset ID' });
    }
  });

  // Delete dataset
  app.delete('/api/datasets/:id', (req, res) => {
    try {
      const deleted = deleteDatasetEncrypted(req.params.id);
      if (!deleted) {
        res.status(404).json({ error: 'Dataset not found' });
        return;
      }
      res.json({ deleted: true });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Delete failed' });
    }
  });

  // Browser workspace ingestion (.csv, .csc, .xlsx, .json, raw text, or sample preset)
  app.post('/api/datasets/ingest', (req, res) => {
    try {
      const { sampleKey, name, filename, format, base64Content, rawText } = req.body as {
        sampleKey?: string;
        name?: string;
        filename?: string;
        format?: DataFormat;
        base64Content?: string;
        rawText?: string;
      };

      if (sampleKey) {
        const preset = SAMPLE_DATASETS.find((s) => s.key === sampleKey);
        if (!preset) {
          res.status(404).json({ error: 'Sample dataset preset not found' });
          return;
        }
        const ds = createDatasetRecord({
          name: preset.title,
          format: preset.format,
          headers: preset.headers,
          rows: preset.rows,
          actor: 'Sample Dataset Loader',
        });
        saveDatasetEncrypted(ds.id, ds);
        res.status(201).json(ds);
        return;
      }

      if (!base64Content && !rawText) {
        res.status(400).json({ error: 'Provide a file upload (.csv, .csc, .xlsx, .json) or raw data text' });
        return;
      }

      const buffer = base64Content
        ? Buffer.from(base64Content, 'base64')
        : Buffer.from(String(rawText), 'utf8');

      const parsed = parseUploadedPayload(buffer, filename || `dataset.${format || 'csv'}`, format);
      const displayName = (name || filename || 'Uploaded Dataset').replace(/\.(csv|csc|xlsx|xls|json)$/i, '');

      const ds = createDatasetRecord({
        name: displayName,
        format: parsed.format,
        headers: parsed.headers,
        rows: parsed.rows,
        actor: 'Workspace Ingestion',
      });
      saveDatasetEncrypted(ds.id, ds);
      res.status(201).json(ds);
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Failed to parse and profile dataset' });
    }
  });

  // Auto-clean low-risk formatting/whitespace anomalies
  app.post('/api/datasets/:id/auto-clean', (req, res) => {
    try {
      const ds = loadDatasetEncrypted<DatasetDetail>(req.params.id);
      if (!ds) {
        res.status(404).json({ error: 'Dataset not found' });
        return;
      }
      const fixedCount = applyLowRiskAutoClean(ds);
      saveDatasetEncrypted(ds.id, ds);
      res.json({ fixedCount, dataset: ds });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Auto-clean failed' });
    }
  });

  // Human-in-the-loop review resolution
  app.post('/api/datasets/:id/issues/:issueId/resolve', (req, res) => {
    try {
      const { action, customValue, rationale, actor } = req.body as {
        action: Exclude<ReviewStatus, 'pending'>;
        customValue?: string;
        rationale?: string;
        actor?: string;
      };
      if (!VALID_REVIEW_ACTIONS.has(action)) {
        res.status(400).json({ error: 'Invalid HITL review action' });
        return;
      }

      const ds = loadDatasetEncrypted<DatasetDetail>(req.params.id);
      if (!ds) {
        res.status(404).json({ error: 'Dataset not found' });
        return;
      }

      applyIssueResolution(ds, req.params.issueId, action, customValue, rationale, actor || 'Data Steward');
      saveDatasetEncrypted(ds.id, ds);
      res.json(ds);
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Failed to resolve review item' });
    }
  });

  // Generate AI Automated Insights & Executive Report
  app.post('/api/datasets/:id/insights', async (req, res) => {
    try {
      const ds = loadDatasetEncrypted<DatasetDetail>(req.params.id);
      if (!ds) {
        res.status(404).json({ error: 'Dataset not found' });
        return;
      }
      const report = await generateDatasetInsights(ds);
      const beforeChecksum = computeSha256(ds.rows).slice(0, 12);
      ds.aiReport = report;
      ds.hasAiReport = true;
      ds.detectedDomain = report.detectedDomain;
      ds.updatedAt = new Date().toISOString();
      ds.history.unshift({
        id: `evt-${crypto.randomUUID().slice(0, 8)}`,
        timestamp: ds.updatedAt,
        action: 'ai_report_generated',
        actor: 'Clarion Automated Intelligence',
        summary: `Generated executive insights report for domain "${report.detectedDomain}" (${report.keyFindings.length} findings, ${report.actionableRecommendations.length} actions)`,
        affectedRows: ds.rowCount,
        beforeChecksum,
        afterChecksum: beforeChecksum,
      });
      saveDatasetEncrypted(ds.id, ds);
      res.json(ds);
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Failed to generate AI report';
      res.status(500).json({ error: message });
    }
  });

  // Ask targeted analytical question about processed dataset
  app.post('/api/datasets/:id/ask', async (req, res) => {
    try {
      const { question } = req.body as { question?: string };
      if (!question || !question.trim()) {
        res.status(400).json({ error: 'Question is required' });
        return;
      }
      const ds = loadDatasetEncrypted<DatasetDetail>(req.params.id);
      if (!ds) {
        res.status(404).json({ error: 'Dataset not found' });
        return;
      }
      const answer = await answerDatasetQuestion(ds, question.trim());
      res.json({ answer });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Failed to answer question' });
    }
  });

  // Download cleaned dataset (.csv, .xlsx, .json)
  app.get('/api/datasets/:id/export', (req, res) => {
    try {
      const ds = loadDatasetEncrypted<DatasetDetail>(req.params.id);
      if (!ds) {
        res.status(404).json({ error: 'Dataset not found' });
        return;
      }
      const fmtParam = String(req.query.format || 'csv').toLowerCase();
      const format = fmtParam === 'xlsx' || fmtParam === 'json' ? fmtParam : 'csv';
      const exported = exportDatasetToFormat(ds, format);

      const checksum = computeSha256(ds.rows).slice(0, 12);
      ds.history.unshift({
        id: `evt-${crypto.randomUUID().slice(0, 8)}`,
        timestamp: new Date().toISOString(),
        action: 'exported',
        actor: 'Export Pipeline',
        summary: `Downloaded cleaned dataset as ${format.toUpperCase()} (${ds.rowCount - ds.quarantinedCount} active rows)`,
        affectedRows: ds.rowCount - ds.quarantinedCount,
        beforeChecksum: checksum,
        afterChecksum: checksum,
      });
      saveDatasetEncrypted(ds.id, ds);

      res.setHeader('Content-Type', exported.mimeType);
      res.setHeader('Content-Disposition', `attachment; filename="${exported.filename}"`);
      res.send(exported.content);
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Export failed' });
    }
  });

  // Download summary of data processing history & statistical trends (HTML report, JSON audit bundle, or CSV history log)
  app.get('/api/datasets/:id/report-bundle', (req, res) => {
    try {
      const ds = loadDatasetEncrypted<DatasetDetail>(req.params.id);
      if (!ds) {
        res.status(404).json({ error: 'Dataset not found' });
        return;
      }
      const fmt = String(req.query.format || 'html').toLowerCase();
      const safeBase = ds.name.replace(/[^a-zA-Z0-9_-]+/g, '_').replace(/^_|_$/g, '') || 'dataset';

      if (fmt === 'json') {
        const bundle = {
          generatedAt: new Date().toISOString(),
          datasetId: ds.id,
          name: ds.name,
          metrics: {
            rowCount: ds.rowCount,
            quarantinedCount: ds.quarantinedCount,
            accuracyScore: ds.accuracyScore,
            completenessScore: ds.completenessScore,
            trustScore: ds.trustScore,
          },
          securityMeta: ds.securityMeta,
          statisticalProfile: ds.columns,
          aiInsights: ds.aiReport ?? null,
          processingHistory: ds.history,
        };
        res.setHeader('Content-Type', 'application/json');
        res.setHeader('Content-Disposition', `attachment; filename="${safeBase}_history_trends.json"`);
        res.send(JSON.stringify(bundle, null, 2));
        return;
      }

      if (fmt === 'csv') {
        const header = 'timestamp,action,actor,affected_rows,before_checksum,after_checksum,summary\n';
        const lines = ds.history
          .map(
            (h) =>
              `"${h.timestamp}","${h.action}","${h.actor.replace(/"/g, '""')}",${h.affectedRows},"${h.beforeChecksum}","${h.afterChecksum}","${h.summary.replace(/"/g, '""')}"`
          )
          .join('\n');
        res.setHeader('Content-Type', 'text/csv;charset=utf-8');
        res.setHeader('Content-Disposition', `attachment; filename="${safeBase}_processing_history.csv"`);
        res.send(header + lines);
        return;
      }

      const html = buildPrintableReportHtml(ds);
      res.setHeader('Content-Type', 'text/html;charset=utf-8');
      res.setHeader('Content-Disposition', `attachment; filename="${safeBase}_executive_summary.html"`);
      res.send(html);
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Report export failed' });
    }
  });

  // External Authenticated REST API v1 (authenticated strictly via server-side keys)
  app.post('/api/v1/ingest', verifyWorkspaceApiKey, (req, res) => {
    try {
      const apiKeyName = String(res.locals.apiKeyName || 'External API Client');
      let datasetName = 'API Stream Batch';
      let parsed: { format: DataFormat; headers: string[]; rows: DataRow[] };

      if (typeof req.body === 'string') {
        parsed = parseUploadedPayload(Buffer.from(req.body, 'utf8'), 'stream.csv', 'csv');
      } else if (req.body && typeof req.body === 'object') {
        const payload = req.body as {
          datasetName?: string;
          format?: DataFormat;
          records?: Record<string, unknown>[];
          rawText?: string;
        };
        if (payload.datasetName) datasetName = String(payload.datasetName);
        if (Array.isArray(payload.records)) {
          parsed = parseUploadedPayload(
            Buffer.from(JSON.stringify(payload.records), 'utf8'),
            'api_payload.json',
            'json'
          );
        } else if (payload.rawText) {
          parsed = parseUploadedPayload(
            Buffer.from(String(payload.rawText), 'utf8'),
            `api_payload.${payload.format || 'csv'}`,
            payload.format || 'csv'
          );
        } else {
          res.status(400).json({ error: 'Provide JSON { datasetName, records: [...] } or CSV text body' });
          return;
        }
      } else {
        res.status(400).json({ error: 'Unsupported request payload' });
        return;
      }

      const ds = createDatasetRecord({
        name: datasetName,
        format: 'api',
        headers: parsed.headers,
        rows: parsed.rows,
        actor: `API Key (${apiKeyName})`,
      });
      saveDatasetEncrypted(ds.id, ds);

      res.status(201).json({
        datasetId: ds.id,
        name: ds.name,
        rowCount: ds.rowCount,
        accuracyScore: ds.accuracyScore,
        completenessScore: ds.completenessScore,
        pendingHitlCount: ds.pendingHitlCount,
      });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'API ingestion failed' });
    }
  });

  app.get('/api/v1/datasets/:id/report', verifyWorkspaceApiKey, (req, res) => {
    try {
      const ds = loadDatasetEncrypted<DatasetDetail>(req.params.id);
      if (!ds) {
        res.status(404).json({ error: 'Dataset not found' });
        return;
      }
      res.json({
        id: ds.id,
        name: ds.name,
        accuracyScore: ds.accuracyScore,
        completenessScore: ds.completenessScore,
        trustScore: ds.trustScore,
        pendingHitlCount: ds.pendingHitlCount,
        columns: ds.columns,
        aiReport: ds.aiReport ?? null,
        historyCount: ds.history.length,
      });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Failed to load report' });
    }
  });

  app.all('/api/*', (_req, res) => {
    res.status(404).json({ error: 'API endpoint not found' });
  });

  // Vite dev middleware or production static build
  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.resolve(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Clarion full-stack server running on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Fatal server startup error:', err);
  process.exit(1);
});
