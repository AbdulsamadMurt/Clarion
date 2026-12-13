import crypto from 'crypto';
import Papa from 'papaparse';
import * as XLSX from 'xlsx';
import type {
  ColumnProfile,
  ColumnType,
  DataFormat,
  DatasetDetail,
  HistogramBin,
  NumericStats,
  PiiClassification,
  ProcessingEvent,
  ReviewStatus,
  SeverityLevel,
  ValidationIssue,
} from '../src/types/data';
import { computeSha256, getKeyFingerprint } from './cryptoVault';

const FORBIDDEN_KEYS = new Set(['__proto__', 'constructor', 'prototype']);
const NULL_TOKENS = new Set(['', 'null', 'nil', 'na', 'n/a', 'nan', 'none', 'undefined', 'tbd', '-']);

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const PHONE_RE = /^(?:\+?\d{1,3}[\s.-]?)?(?:\(?\d{3}\)?[\s.-]?)\d{3}[\s.-]?\d{4}$/;
const SSN_RE = /^\d{3}-\d{2}-\d{4}$/;
const CARD_RE = /^(?:\d{4}[\s-]?){3}\d{4}$/;
const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}(?:[T ]\d{2}:\d{2}(?::\d{2})?)?/;
const SLASH_DATE_RE = /^(\d{1,2})\/(\d{1,2})\/(\d{2,4})$/;
const DASH_DMY_RE = /^(\d{1,2})-(\d{1,2})-(\d{4})$/;

export type CellValue = string | number | boolean | null;
export type DataRow = Record<string, CellValue>;

function sanitizeRow(obj: Record<string, unknown>, headers: string[]): DataRow {
  const clean: DataRow = {};
  for (const key of headers) {
    if (FORBIDDEN_KEYS.has(key)) continue;
    const raw = obj[key];
    if (raw === undefined || raw === null) {
      clean[key] = null;
    } else if (typeof raw === 'object') {
      clean[key] = JSON.stringify(raw);
    } else if (typeof raw === 'number' || typeof raw === 'boolean') {
      clean[key] = raw;
    } else {
      clean[key] = String(raw);
    }
  }
  return clean;
}

function flattenObject(obj: Record<string, unknown>, prefix = ''): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(obj)) {
    if (FORBIDDEN_KEYS.has(k)) continue;
    const key = prefix ? `${prefix}.${k}` : k;
    if (v && typeof v === 'object' && !Array.isArray(v)) {
      Object.assign(out, flattenObject(v as Record<string, unknown>, key));
    } else {
      out[key] = v;
    }
  }
  return out;
}

export function parseUploadedPayload(
  buffer: Buffer,
  filename: string,
  explicitFormat?: DataFormat
): { format: DataFormat; headers: string[]; rows: DataRow[] } {
  const ext = filename.split('.').pop()?.toLowerCase() ?? '';
  let format: DataFormat = explicitFormat ?? 'csv';
  if (!explicitFormat) {
    if (ext === 'csc') format = 'csc';
    else if (ext === 'csv') format = 'csv';
    else if (ext === 'xlsx' || ext === 'xls') format = 'xlsx';
    else if (ext === 'json') format = 'json';
  }

  if (format === 'xlsx') {
    const workbook = XLSX.read(buffer, { type: 'buffer', cellDates: false });
    const firstSheetName = workbook.SheetNames[0];
    if (!firstSheetName) {
      throw new Error('Spreadsheet contains no worksheets');
    }
    const sheet = workbook.Sheets[firstSheetName];
    const jsonRows = XLSX.utils.sheet_to_json<Record<string, unknown>>(sheet, {
      defval: null,
      raw: false,
    });
    if (jsonRows.length === 0) {
      throw new Error('Spreadsheet worksheet is empty');
    }
    const headers = Array.from(
      new Set(jsonRows.flatMap((r) => Object.keys(r).filter((k) => !FORBIDDEN_KEYS.has(k))))
    );
    const rows = jsonRows.map((r) => sanitizeRow(r, headers));
    return { format: 'xlsx', headers, rows };
  }

  if (format === 'json') {
    const text = buffer.toString('utf8').trim();
    const parsed = JSON.parse(text) as unknown;
    let rawArray: unknown[];
    if (Array.isArray(parsed)) {
      rawArray = parsed;
    } else if (parsed && typeof parsed === 'object') {
      const container = parsed as Record<string, unknown>;
      const candidate =
        container.data ?? container.records ?? container.rows ?? container.items ?? container.results;
      if (Array.isArray(candidate)) {
        rawArray = candidate;
      } else {
        rawArray = [container];
      }
    } else {
      throw new Error('JSON payload must be an array of records or an object containing records');
    }

    if (rawArray.length === 0) {
      throw new Error('JSON dataset contains zero records');
    }

    const flattened = rawArray.map((item) =>
      item && typeof item === 'object' && !Array.isArray(item)
        ? flattenObject(item as Record<string, unknown>)
        : { value: item }
    );
    const headers = Array.from(
      new Set(flattened.flatMap((r) => Object.keys(r).filter((k) => !FORBIDDEN_KEYS.has(k))))
    );
    const rows = flattened.map((r) => sanitizeRow(r, headers));
    return { format: 'json', headers, rows };
  }

  // .csv or .csc delimited text
  const text = buffer.toString('utf8').replace(/^\uFEFF/, '');
  const parsed = Papa.parse<Record<string, unknown>>(text, {
    header: true,
    skipEmptyLines: 'greedy',
    transformHeader: (h) => h.trim(),
  });

  if (!parsed.data || parsed.data.length === 0) {
    throw new Error('Delimited file contains zero data rows');
  }

  const headers = (parsed.meta.fields ?? Object.keys(parsed.data[0])).filter(
    (h) => h && !FORBIDDEN_KEYS.has(h)
  );
  if (headers.length === 0) {
    throw new Error('No column headers detected in file');
  }
  const rows = parsed.data.map((r) => sanitizeRow(r, headers));
  return { format: format === 'csc' ? 'csc' : 'csv', headers, rows };
}

function isNullish(val: CellValue): boolean {
  if (val === null || val === undefined) return true;
  if (typeof val === 'string') {
    return NULL_TOKENS.has(val.trim().toLowerCase());
  }
  return false;
}

function parseNumeric(val: CellValue): { num: number | null; isCurrency: boolean; isPercent: boolean } {
  if (typeof val === 'number') {
    return { num: Number.isFinite(val) ? val : null, isCurrency: false, isPercent: false };
  }
  if (typeof val !== 'string') {
    return { num: null, isCurrency: false, isPercent: false };
  }
  const trimmed = val.trim();
  if (!trimmed || NULL_TOKENS.has(trimmed.toLowerCase())) {
    return { num: null, isCurrency: false, isPercent: false };
  }
  const isCurrency = /^[\$€£¥]|[\$€£¥]$/.test(trimmed);
  const isPercent = trimmed.endsWith('%');
  const cleaned = trimmed.replace(/[\$€£¥,\s%]/g, '');
  if (!/^[-+]?(?:\d+\.?\d*|\.\d+)$/.test(cleaned)) {
    return { num: null, isCurrency: false, isPercent: false };
  }
  const num = Number(cleaned);
  return { num: Number.isFinite(num) ? num : null, isCurrency, isPercent };
}

function normalizeDateCandidate(raw: string): string | null {
  const t = raw.trim();
  if (ISO_DATE_RE.test(t)) {
    return t.slice(0, 10);
  }
  const slash = t.match(SLASH_DATE_RE);
  if (slash) {
    const a = Number(slash[1]);
    const b = Number(slash[2]);
    let y = Number(slash[3]);
    if (y < 100) y += 2000;
    let month = a;
    let day = b;
    if (a > 12 && b <= 12) {
      day = a;
      month = b;
    }
    if (month >= 1 && month <= 12 && day >= 1 && day <= 31) {
      return `${y.toString().padStart(4, '0')}-${month.toString().padStart(2, '0')}-${day
        .toString()
        .padStart(2, '0')}`;
    }
  }
  const dmy = t.match(DASH_DMY_RE);
  if (dmy) {
    const d = Number(dmy[1]);
    const m = Number(dmy[2]);
    const y = Number(dmy[3]);
    if (m >= 1 && m <= 12 && d >= 1 && d <= 31) {
      return `${y.toString().padStart(4, '0')}-${m.toString().padStart(2, '0')}-${d
        .toString()
        .padStart(2, '0')}`;
    }
  }
  return null;
}

function detectPiiClassification(colName: string, values: string[]): PiiClassification {
  const lower = colName.toLowerCase();
  const nonEmpty = values.filter((v) => v.length > 0);
  if (lower.includes('email') || lower.includes('e-mail') || nonEmpty.some((v) => EMAIL_RE.test(v))) {
    return 'email';
  }
  if (lower.includes('ssn') || lower.includes('tax_id') || lower.includes('national_id') || nonEmpty.some((v) => SSN_RE.test(v))) {
    return 'ssn_tax_id';
  }
  if (
    lower.includes('card') ||
    lower.includes('iban') ||
    lower.includes('account_no') ||
    nonEmpty.some((v) => CARD_RE.test(v))
  ) {
    return 'financial_account';
  }
  if (lower.includes('phone') || lower.includes('mobile') || lower.includes('tel') || nonEmpty.some((v) => PHONE_RE.test(v))) {
    return 'phone';
  }
  if (
    lower === 'name' ||
    lower.includes('patient_name') ||
    lower.includes('full_name') ||
    lower.includes('customer_name')
  ) {
    return 'personal_name';
  }
  return 'none';
}

function isHighStakesColumn(colName: string, pii: PiiClassification, inferredType: ColumnType): boolean {
  if (pii !== 'none') return true;
  if (inferredType === 'currency') return true;
  const lower = colName.toLowerCase();
  return /amount|revenue|mrr|arr|salary|price|cost|invoice|balance|dosage|glucose|systolic|diastolic|hba1c|bp|bmi|risk|score|credit|patient|diagnosis|tax|id$/.test(
    lower
  );
}

function computeHistogram(nums: number[], binCount = 8): HistogramBin[] {
  if (nums.length === 0) return [];
  const min = Math.min(...nums);
  const max = Math.max(...nums);
  if (min === max) {
    return [{ bin: `${min.toFixed(1)}`, count: nums.length, minVal: min, maxVal: max }];
  }
  const step = (max - min) / binCount;
  const bins: HistogramBin[] = Array.from({ length: binCount }, (_, i) => {
    const start = min + i * step;
    const end = i === binCount - 1 ? max : min + (i + 1) * step;
    const formatNum = (n: number) =>
      Math.abs(n) >= 1000 ? `${(n / 1000).toFixed(1)}k` : Number.isInteger(n) ? `${n}` : n.toFixed(1);
    return {
      bin: `${formatNum(start)}–${formatNum(end)}`,
      count: 0,
      minVal: start,
      maxVal: end,
    };
  });
  for (const val of nums) {
    let idx = Math.floor((val - min) / step);
    if (idx >= binCount) idx = binCount - 1;
    if (idx < 0) idx = 0;
    bins[idx].count += 1;
  }
  return bins;
}

function computeNumericStats(nums: number[]): NumericStats | undefined {
  if (nums.length === 0) return undefined;
  const sorted = [...nums].sort((a, b) => a - b);
  const n = sorted.length;
  const sum = sorted.reduce((acc, v) => acc + v, 0);
  const mean = sum / n;
  const median = n % 2 === 0 ? (sorted[n / 2 - 1] + sorted[n / 2]) / 2 : sorted[Math.floor(n / 2)];
  const variance = sorted.reduce((acc, v) => acc + (v - mean) ** 2, 0) / n;
  const stdDev = Math.sqrt(variance);
  const q1 = sorted[Math.floor((n - 1) * 0.25)];
  const q3 = sorted[Math.floor((n - 1) * 0.75)];
  const iqr = q3 - q1;
  const skewness =
    stdDev > 0
      ? sorted.reduce((acc, v) => acc + ((v - mean) / stdDev) ** 3, 0) / n
      : 0;

  return {
    min: sorted[0],
    max: sorted[n - 1],
    mean: Number(mean.toFixed(4)),
    median: Number(median.toFixed(4)),
    stdDev: Number(stdDev.toFixed(4)),
    q1: Number(q1.toFixed(4)),
    q3: Number(q3.toFixed(4)),
    iqr: Number(iqr.toFixed(4)),
    skewness: Number(skewness.toFixed(3)),
    sum: Number(sum.toFixed(2)),
    histogram: computeHistogram(sorted),
  };
}

function inferColumnType(colName: string, rawValues: CellValue[]): { type: ColumnType; pii: PiiClassification } {
  const nonNull = rawValues.filter((v) => !isNullish(v));
  const strVals = nonNull.map((v) => String(v).trim());
  const pii = detectPiiClassification(colName, strVals);

  if (strVals.length === 0) return { type: 'text', pii };
  if (pii === 'email') return { type: 'email', pii };
  if (pii === 'phone') return { type: 'phone', pii };

  let numericCount = 0;
  let intCount = 0;
  let currencyCount = 0;
  let percentCount = 0;
  let dateCount = 0;
  let boolCount = 0;

  for (const val of nonNull) {
    const s = String(val).trim();
    const lower = s.toLowerCase();
    if (['true', 'false', 'yes', 'no'].includes(lower)) {
      boolCount++;
      continue;
    }
    const parsed = parseNumeric(val);
    if (parsed.num !== null) {
      numericCount++;
      if (Number.isInteger(parsed.num)) intCount++;
      if (parsed.isCurrency) currencyCount++;
      if (parsed.isPercent) percentCount++;
      continue;
    }
    if (normalizeDateCandidate(s)) {
      dateCount++;
    }
  }

  const ratio = (c: number) => c / nonNull.length;
  if (ratio(boolCount) >= 0.8) return { type: 'boolean', pii };
  if (ratio(currencyCount) >= 0.4 || (/revenue|amount|price|cost|salary|mrr|arr|balance|total/i.test(colName) && ratio(numericCount) >= 0.6)) {
    return { type: 'currency', pii };
  }
  if (ratio(percentCount) >= 0.5) return { type: 'percentage', pii };
  if (ratio(dateCount) >= 0.65 || (/date|created|updated|timestamp|dob/i.test(colName) && ratio(dateCount) >= 0.4)) {
    return { type: 'date', pii };
  }
  if (ratio(numericCount) >= 0.7) {
    return { type: intCount === numericCount ? 'integer' : 'float', pii };
  }

  const uniqueRatio = new Set(strVals.map((s) => s.toLowerCase())).size / strVals.length;
  if (/id$|_id$|code$|sku$/i.test(colName) && uniqueRatio >= 0.7) {
    return { type: 'identifier', pii };
  }
  if (uniqueRatio <= 0.45 || new Set(strVals).size <= 12) {
    return { type: 'categorical', pii };
  }
  return { type: 'text', pii };
}

export function profileColumns(headers: string[], rows: DataRow[], quarantinedIndices: Set<number>): ColumnProfile[] {
  const activeRows = rows.filter((_, idx) => !quarantinedIndices.has(idx));
  return headers.map((header) => {
    const colVals = activeRows.map((r) => r[header] ?? null);
    const { type, pii } = inferColumnType(header, colVals);
    const nonNull = colVals.filter((v) => !isNullish(v));
    const nullCount = colVals.length - nonNull.length;
    const completenessPct = colVals.length > 0 ? Number(((nonNull.length / colVals.length) * 100).toFixed(1)) : 100;
    const strVals = nonNull.map((v) => String(v).trim());
    const uniqueCount = new Set(strVals).size;

    const counts = new Map<string, number>();
    for (const s of strVals) {
      counts.set(s, (counts.get(s) ?? 0) + 1);
    }
    const topValues = Array.from(counts.entries())
      .sort((a, b) => b[1] - a[1])
      .slice(0, 6)
      .map(([value, count]) => ({
        value,
        count,
        pct: nonNull.length > 0 ? Number(((count / nonNull.length) * 100).toFixed(1)) : 0,
      }));

    let numericStats: NumericStats | undefined;
    if (type === 'integer' || type === 'float' || type === 'currency' || type === 'percentage') {
      const nums = nonNull
        .map((v) => parseNumeric(v).num)
        .filter((n): n is number => n !== null);
      numericStats = computeNumericStats(nums);
    }

    return {
      name: header,
      inferredType: type,
      nonNullCount: nonNull.length,
      nullCount,
      completenessPct,
      uniqueCount,
      isHighStakes: isHighStakesColumn(header, pii, type),
      piiClassification: pii,
      numericStats,
      topValues,
      sampleValues: strVals.slice(0, 4),
    };
  });
}

export function detectValidationIssues(
  headers: string[],
  rows: DataRow[],
  columns: ColumnProfile[]
): ValidationIssue[] {
  const issues: ValidationIssue[] = [];
  const colMap = new Map(columns.map((c) => [c.name, c]));

  // 1. Duplicate Row Detection (exact row or primary identifier)
  const seenRowSignatures = new Map<string, number>();
  const idCol = columns.find((c) => c.inferredType === 'identifier' || /id$/i.test(c.name));
  const seenIds = new Map<string, number>();

  rows.forEach((row, rowIndex) => {
    const signature = headers.map((h) => String(row[h] ?? '').trim().toLowerCase()).join('||');
    if (seenRowSignatures.has(signature)) {
      const firstRow = seenRowSignatures.get(signature)!;
      issues.push({
        id: `iss-${rowIndex}-dup-exact`,
        rowIndex,
        column: headers[0],
        category: 'duplicate_row',
        severity: 'high-stakes',
        confidence: 99,
        requiresHitl: true,
        ruleName: 'Exact Duplicate Record',
        explanation: `Row ${rowIndex + 1} is an exact duplicate of Row ${firstRow + 1}. Quarantine recommended to avoid double-counting metrics.`,
        originalValue: `Duplicate of Row #${firstRow + 1}`,
        proposedValue: 'QUARANTINE_ROW',
        status: 'pending',
      });
    } else {
      seenRowSignatures.set(signature, rowIndex);
    }

    if (idCol) {
      const idVal = String(row[idCol.name] ?? '').trim();
      if (idVal && !NULL_TOKENS.has(idVal.toLowerCase())) {
        if (seenIds.has(idVal) && !issues.some((i) => i.rowIndex === rowIndex && i.category === 'duplicate_row')) {
          const firstRow = seenIds.get(idVal)!;
          issues.push({
            id: `iss-${rowIndex}-dup-id`,
            rowIndex,
            column: idCol.name,
            category: 'duplicate_row',
            severity: 'high-stakes',
            confidence: 95,
            requiresHitl: true,
            ruleName: 'Duplicate Primary Identifier',
            explanation: `Identifier "${idVal}" in "${idCol.name}" already appeared in Row ${firstRow + 1}. Human review required before merging or quarantining.`,
            originalValue: idVal,
            proposedValue: 'QUARANTINE_ROW',
            status: 'pending',
          });
        } else {
          seenIds.set(idVal, rowIndex);
        }
      }
    }
  });

  // 2. Per-Column Cell Validation
  for (const colName of headers) {
    const col = colMap.get(colName);
    if (!col) continue;

    // Canonical casing map for categoricals
    const canonicalCase = new Map<string, string>();
    if (col.inferredType === 'categorical') {
      const freq = new Map<string, number>();
      for (const r of rows) {
        const v = r[colName];
        if (!isNullish(v)) {
          const s = String(v).trim();
          freq.set(s, (freq.get(s) ?? 0) + 1);
        }
      }
      for (const [val] of Array.from(freq.entries()).sort((a, b) => b[1] - a[1])) {
        const key = val.toLowerCase();
        if (!canonicalCase.has(key)) {
          canonicalCase.set(key, val);
        }
      }
    }

    rows.forEach((row, rowIndex) => {
      const rawVal = row[colName];
      const strVal = rawVal === null || rawVal === undefined ? '' : String(rawVal);
      const trimmed = strVal.trim();

      // Missing values
      if (isNullish(rawVal)) {
        const proposed =
          col.numericStats !== undefined
            ? String(col.numericStats.median)
            : col.topValues[0]?.value ?? '';
        const isCritical = col.isHighStakes;
        issues.push({
          id: `iss-${rowIndex}-${colName}-missing`,
          rowIndex,
          column: colName,
          category: 'missing_value',
          severity: isCritical ? 'high-stakes' : 'warning',
          confidence: col.numericStats ? 78 : 65,
          requiresHitl: isCritical || !proposed,
          ruleName: 'Missing / Null Value',
          explanation: isCritical
            ? `High-stakes field "${colName}" is missing a value at Row ${rowIndex + 1}. Imputing ${col.numericStats ? `median (${proposed})` : `"${proposed}"`} requires human approval.`
            : `Empty value in "${colName}". Proposed imputation: ${proposed || 'Manual entry'}.`,
          originalValue: strVal || '(empty)',
          proposedValue: proposed || 'N/A',
          status: 'pending',
        });
        return;
      }

      // Leading/trailing whitespace (low-risk deterministic)
      if (strVal !== trimmed) {
        issues.push({
          id: `iss-${rowIndex}-${colName}-ws`,
          rowIndex,
          column: colName,
          category: 'whitespace_casing',
          severity: 'info',
          confidence: 99,
          requiresHitl: false,
          ruleName: 'Whitespace Normalization',
          explanation: `Leading or trailing whitespace detected in "${colName}" at Row ${rowIndex + 1}.`,
          originalValue: `"${strVal}"`,
          proposedValue: trimmed,
          status: 'pending',
        });
      }

      // Unmasked PII patterns (SSN / Credit Card)
      if (SSN_RE.test(trimmed) || CARD_RE.test(trimmed)) {
        const masked = SSN_RE.test(trimmed)
          ? `***-**-${trimmed.slice(-4)}`
          : `****-****-****-${trimmed.replace(/\D/g, '').slice(-4)}`;
        issues.push({
          id: `iss-${rowIndex}-${colName}-pii`,
          rowIndex,
          column: colName,
          category: 'pii_exposure',
          severity: 'high-stakes',
          confidence: 98,
          requiresHitl: true,
          ruleName: 'Sensitive PII Exposure',
          explanation: `Unmasked ${SSN_RE.test(trimmed) ? 'SSN/Tax ID' : 'Payment Card'} pattern detected in "${colName}". Approve redaction to maintain privacy compliance.`,
          originalValue: trimmed,
          proposedValue: masked,
          status: 'pending',
        });
        return;
      }

      // Email syntax
      if (col.inferredType === 'email' && !EMAIL_RE.test(trimmed)) {
        const repaired = trimmed.includes('@') && !trimmed.split('@')[1].includes('.') ? `${trimmed}.com` : trimmed;
        issues.push({
          id: `iss-${rowIndex}-${colName}-email`,
          rowIndex,
          column: colName,
          category: 'invalid_syntax',
          severity: 'high-stakes',
          confidence: 94,
          requiresHitl: true,
          ruleName: 'Malformed Email Address',
          explanation: `"${trimmed}" is not a valid RFC email address. Human verification needed before delivery or CRM sync.`,
          originalValue: trimmed,
          proposedValue: repaired !== trimmed ? repaired : 'QUARANTINE_CELL',
          status: 'pending',
        });
        return;
      }

      // Date standardization
      if (col.inferredType === 'date') {
        const normalized = normalizeDateCandidate(trimmed);
        if (!normalized) {
          issues.push({
            id: `iss-${rowIndex}-${colName}-datebad`,
            rowIndex,
            column: colName,
            category: 'invalid_syntax',
            severity: 'high-stakes',
            confidence: 90,
            requiresHitl: true,
            ruleName: 'Unparseable Date Value',
            explanation: `"${trimmed}" cannot be parsed into an ISO-8601 date.`,
            originalValue: trimmed,
            proposedValue: new Date().toISOString().slice(0, 10),
            status: 'pending',
          });
        } else if (!ISO_DATE_RE.test(trimmed)) {
          issues.push({
            id: `iss-${rowIndex}-${colName}-datefmt`,
            rowIndex,
            column: colName,
            category: 'format_mismatch',
            severity: 'info',
            confidence: 97,
            requiresHitl: false,
            ruleName: 'ISO-8601 Date Normalization',
            explanation: `Non-standard date format "${trimmed}" standardized to ISO-8601 (${normalized}).`,
            originalValue: trimmed,
            proposedValue: normalized,
            status: 'pending',
          });
        }
        return;
      }

      // Numeric / Currency validation, negative domain violations, & statistical outliers
      if (
        col.inferredType === 'integer' ||
        col.inferredType === 'float' ||
        col.inferredType === 'currency' ||
        col.inferredType === 'percentage'
      ) {
        const parsed = parseNumeric(rawVal);
        if (parsed.num === null) {
          issues.push({
            id: `iss-${rowIndex}-${colName}-numbad`,
            rowIndex,
            column: colName,
            category: 'invalid_syntax',
            severity: 'high-stakes',
            confidence: 93,
            requiresHitl: true,
            ruleName: 'Non-Numeric Value in Numeric Column',
            explanation: `"${trimmed}" cannot be parsed as a number in "${colName}".`,
            originalValue: trimmed,
            proposedValue: col.numericStats ? String(col.numericStats.median) : '0',
            status: 'pending',
          });
          return;
        }

        // Format mismatch on currency symbols/commas
        if (typeof rawVal === 'string' && /[\$€£¥,]/.test(trimmed)) {
          const cleanNum = col.inferredType === 'currency' ? parsed.num.toFixed(2) : String(parsed.num);
          issues.push({
            id: `iss-${rowIndex}-${colName}-curfmt`,
            rowIndex,
            column: colName,
            category: 'format_mismatch',
            severity: 'info',
            confidence: 99,
            requiresHitl: false,
            ruleName: 'Numeric Format Standardization',
            explanation: `Strip currency symbols/thousands separators from "${trimmed}" for clean numeric aggregation.`,
            originalValue: trimmed,
            proposedValue: cleanNum,
            status: 'pending',
          });
        }

        // Negative domain violation for strictly non-negative metrics
        if (
          parsed.num < 0 &&
          /age|qty|quantity|count|latency|bp|systolic|diastolic|hba1c|units|price|mrr|arr|users|sessions/i.test(
            colName
          )
        ) {
          issues.push({
            id: `iss-${rowIndex}-${colName}-neg`,
            rowIndex,
            column: colName,
            category: 'domain_violation',
            severity: 'high-stakes',
            confidence: 96,
            requiresHitl: true,
            ruleName: 'Impossible Negative Metric',
            explanation: `Value ${parsed.num} in "${colName}" violates non-negative domain constraints. Review whether sign was inverted (${Math.abs(parsed.num)}).`,
            originalValue: trimmed,
            proposedValue: String(Math.abs(parsed.num)),
            status: 'pending',
          });
          return;
        }

        // Outlier detection via IQR or Z-score
        if (col.numericStats && col.nonNullCount >= 6) {
          const { q1, q3, iqr, mean, stdDev, median } = col.numericStats;
          const upperFence = q3 + 1.5 * (iqr > 0 ? iqr : stdDev);
          const lowerFence = q1 - 1.5 * (iqr > 0 ? iqr : stdDev);
          const zScore = stdDev > 0 ? Math.abs((parsed.num - mean) / stdDev) : 0;

          if (zScore >= 2.6 || (iqr > 0 && (parsed.num > upperFence * 1.15 || parsed.num < lowerFence - iqr))) {
            const capped =
              parsed.num > upperFence
                ? Number(upperFence.toFixed(2))
                : Number(Math.max(0, median).toFixed(2));
            issues.push({
              id: `iss-${rowIndex}-${colName}-outlier`,
              rowIndex,
              column: colName,
              category: 'outlier',
              severity: 'high-stakes',
              confidence: Math.min(99, Math.round(70 + zScore * 7)),
              requiresHitl: true,
              ruleName: 'Statistical Outlier (Z-Score / IQR)',
              explanation: `Value ${parsed.num} in "${colName}" deviates ${zScore.toFixed(1)}σ from mean (${mean.toFixed(1)}). Verify if genuine extreme event or data entry error.`,
              originalValue: trimmed,
              proposedValue: String(capped),
              status: 'pending',
            });
          }
        }
      }

      // Categorical casing drift
      if (col.inferredType === 'categorical') {
        const canonical = canonicalCase.get(trimmed.toLowerCase());
        if (canonical && canonical !== trimmed) {
          issues.push({
            id: `iss-${rowIndex}-${colName}-case`,
            rowIndex,
            column: colName,
            category: 'whitespace_casing',
            severity: 'info',
            confidence: 96,
            requiresHitl: false,
            ruleName: 'Canonical Casing Alignment',
            explanation: `Value "${trimmed}" differs only in casing from canonical category "${canonical}".`,
            originalValue: trimmed,
            proposedValue: canonical,
            status: 'pending',
          });
        }
      }
    });
  }

  // Sort high-stakes pending first, then warnings, then info
  const order: Record<SeverityLevel, number> = { 'high-stakes': 0, warning: 1, info: 2 };
  return issues.sort((a, b) => order[a.severity] - order[b.severity] || a.rowIndex - b.rowIndex);
}

export function recalculateMetrics(dataset: DatasetDetail): void {
  const quarantinedSet = new Set(dataset.quarantinedRowIndices);
  dataset.columns = profileColumns(dataset.headers, dataset.rows, quarantinedSet);

  const totalCells = Math.max(1, dataset.rows.length * dataset.headers.length);
  const totalNulls = dataset.columns.reduce((acc, c) => acc + c.nullCount, 0);
  const activeCells = Math.max(1, (dataset.rows.length - quarantinedSet.size) * dataset.headers.length);
  dataset.completenessScore = Number((((activeCells - totalNulls) / activeCells) * 100).toFixed(1));

  const unresolvedCriticalOrWarn = dataset.issues.filter(
    (i) => i.status === 'pending' && (i.severity === 'high-stakes' || i.severity === 'warning')
  ).length;

  const resolvedCount = dataset.issues.filter((i) => i.status !== 'pending').length;
  const pendingHitlCount = dataset.issues.filter((i) => i.status === 'pending' && i.requiresHitl).length;

  const hitlTotal = dataset.issues.filter((i) => i.requiresHitl).length;
  const hitlResolved = dataset.issues.filter((i) => i.requiresHitl && i.status !== 'pending').length;

  dataset.accuracyScore = Number(
    Math.max(0, Math.min(100, ((totalCells - unresolvedCriticalOrWarn) / totalCells) * 100)).toFixed(1)
  );
  dataset.trustScore =
    hitlTotal === 0 ? 100 : Number(((hitlResolved / hitlTotal) * 100).toFixed(1));

  dataset.pendingHitlCount = pendingHitlCount;
  dataset.totalIssueCount = dataset.issues.length;
  dataset.resolvedIssueCount = resolvedCount;
  dataset.quarantinedCount = dataset.quarantinedRowIndices.length;
  dataset.updatedAt = new Date().toISOString();
}

export function applyIssueResolution(
  dataset: DatasetDetail,
  issueId: string,
  action: Exclude<ReviewStatus, 'pending'>,
  customValue?: string,
  rationale?: string,
  actor = 'Data Steward'
): ValidationIssue {
  const issue = dataset.issues.find((i) => i.id === issueId);
  if (!issue) {
    throw new Error('Validation issue not found');
  }

  const beforeChecksum = computeSha256(dataset.rows);
  const row = dataset.rows[issue.rowIndex];

  if (action === 'quarantined' || (action === 'approved' && issue.proposedValue === 'QUARANTINE_ROW')) {
    if (!dataset.quarantinedRowIndices.includes(issue.rowIndex)) {
      dataset.quarantinedRowIndices.push(issue.rowIndex);
    }
    issue.status = 'quarantined';
  } else if (action === 'approved') {
    if (row && issue.proposedValue !== 'QUARANTINE_CELL') {
      row[issue.column] = coerceCellOutput(issue.proposedValue, row[issue.column]);
    }
    issue.status = 'approved';
  } else if (action === 'edited') {
    if (row && customValue !== undefined) {
      row[issue.column] = coerceCellOutput(customValue, row[issue.column]);
      issue.customValue = customValue;
    }
    issue.status = 'edited';
  } else if (action === 'rejected') {
    issue.status = 'rejected';
  }

  issue.reviewedBy = actor;
  issue.reviewedAt = new Date().toISOString();
  if (rationale) issue.rationale = rationale;

  recalculateMetrics(dataset);
  const afterChecksum = computeSha256(dataset.rows);

  const event: ProcessingEvent = {
    id: `evt-${crypto.randomUUID().slice(0, 8)}`,
    timestamp: new Date().toISOString(),
    action:
      issue.status === 'quarantined'
        ? 'hitl_quarantined'
        : issue.status === 'edited'
        ? 'hitl_edited'
        : issue.status === 'rejected'
        ? 'hitl_rejected'
        : 'hitl_approved',
    actor,
    summary: `${issue.ruleName} on "${issue.column}" (Row ${issue.rowIndex + 1}): ${issue.status.toUpperCase()}`,
    affectedRows: 1,
    beforeChecksum: beforeChecksum.slice(0, 12),
    afterChecksum: afterChecksum.slice(0, 12),
  };
  dataset.history.unshift(event);
  return issue;
}

export function applyLowRiskAutoClean(dataset: DatasetDetail, actor = 'Automated Rules Engine'): number {
  const lowRiskPending = dataset.issues.filter((i) => i.status === 'pending' && !i.requiresHitl);
  if (lowRiskPending.length === 0) return 0;

  const beforeChecksum = computeSha256(dataset.rows);
  const touchedRows = new Set<number>();

  for (const issue of lowRiskPending) {
    const row = dataset.rows[issue.rowIndex];
    if (row && issue.proposedValue !== 'QUARANTINE_ROW' && issue.proposedValue !== 'QUARANTINE_CELL') {
      row[issue.column] = coerceCellOutput(issue.proposedValue, row[issue.column]);
    }
    issue.status = 'approved';
    issue.reviewedBy = actor;
    issue.reviewedAt = new Date().toISOString();
    issue.rationale = 'Low-risk deterministic formatting normalization';
    touchedRows.add(issue.rowIndex);
  }

  recalculateMetrics(dataset);
  const afterChecksum = computeSha256(dataset.rows);

  dataset.history.unshift({
    id: `evt-${crypto.randomUUID().slice(0, 8)}`,
    timestamp: new Date().toISOString(),
    action: 'auto_cleaned',
    actor,
    summary: `Auto-standardized ${lowRiskPending.length} low-risk formatting & whitespace anomalies across ${touchedRows.size} rows`,
    affectedRows: touchedRows.size,
    beforeChecksum: beforeChecksum.slice(0, 12),
    afterChecksum: afterChecksum.slice(0, 12),
  });

  return lowRiskPending.length;
}

function coerceCellOutput(proposed: string, previous: CellValue): CellValue {
  if (typeof previous === 'number') {
    const n = Number(proposed);
    if (Number.isFinite(n)) return n;
  }
  return proposed;
}

export function createDatasetRecord(params: {
  name: string;
  format: DataFormat;
  headers: string[];
  rows: DataRow[];
  actor?: string;
}): DatasetDetail {
  const id = `ds-${crypto.randomUUID().slice(0, 8)}`;
  const now = new Date().toISOString();
  const originalRows = params.rows.map((r) => ({ ...r }));
  const workingRows = params.rows.map((r) => ({ ...r }));
  const quarantinedSet = new Set<number>();

  const columns = profileColumns(params.headers, workingRows, quarantinedSet);
  const issues = detectValidationIssues(params.headers, workingRows, columns);
  const payloadSha256 = computeSha256(originalRows);
  const piiColumnsDetected = columns
    .filter((c) => c.piiClassification !== 'none')
    .map((c) => `${c.name} (${c.piiClassification})`);

  const dataset: DatasetDetail = {
    id,
    name: params.name,
    sourceFormat: params.format,
    ingestedAt: now,
    updatedAt: now,
    rowCount: workingRows.length,
    columnCount: params.headers.length,
    accuracyScore: 100,
    completenessScore: 100,
    trustScore: 100,
    pendingHitlCount: 0,
    totalIssueCount: issues.length,
    resolvedIssueCount: 0,
    quarantinedCount: 0,
    hasAiReport: false,
    headers: params.headers,
    rows: workingRows,
    originalRows,
    quarantinedRowIndices: [],
    columns,
    issues,
    history: [
      {
        id: `evt-${crypto.randomUUID().slice(0, 8)}`,
        timestamp: now,
        action: 'profiled',
        actor: 'Profiler & Anomaly Engine',
        summary: `Profiled ${params.headers.length} columns and flagged ${issues.filter((i) => i.requiresHitl).length} high-stakes items for human review`,
        affectedRows: workingRows.length,
        beforeChecksum: payloadSha256.slice(0, 12),
        afterChecksum: payloadSha256.slice(0, 12),
      },
      {
        id: `evt-${crypto.randomUUID().slice(0, 8)}`,
        timestamp: now,
        action: 'ingested',
        actor: params.actor ?? 'Secure Pipeline',
        summary: `Ingested ${workingRows.length} records (${params.format.toUpperCase()}) encrypted with AES-256-GCM at rest`,
        affectedRows: workingRows.length,
        beforeChecksum: payloadSha256.slice(0, 12),
        afterChecksum: payloadSha256.slice(0, 12),
      },
    ],
    securityMeta: {
      encryptedAtRest: true,
      algorithm: 'AES-256-GCM',
      keyFingerprint: getKeyFingerprint(),
      payloadSha256,
      piiColumnsDetected,
      inTransitProtocol: 'HTTPS / TLS 1.3 + SHA-256 Integrity',
    },
  };

  recalculateMetrics(dataset);
  return dataset;
}

export function exportDatasetToFormat(
  dataset: DatasetDetail,
  format: 'csv' | 'xlsx' | 'json'
): { content: Buffer | string; mimeType: string; filename: string } {
  const quarantined = new Set(dataset.quarantinedRowIndices);
  const cleanRows = dataset.rows.filter((_, idx) => !quarantined.has(idx));
  const safeBase = dataset.name.replace(/[^a-zA-Z0-9_-]+/g, '_').replace(/^_|_$/g, '') || 'dataset';

  if (format === 'json') {
    return {
      content: JSON.stringify(cleanRows, null, 2),
      mimeType: 'application/json',
      filename: `${safeBase}_cleaned.json`,
    };
  }

  if (format === 'xlsx') {
    const ws = XLSX.utils.json_to_sheet(cleanRows);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Cleaned Data');
    const out = XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' }) as Buffer;
    return {
      content: out,
      mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      filename: `${safeBase}_cleaned.xlsx`,
    };
  }

  const csv = Papa.unparse(cleanRows);
  return {
    content: csv,
    mimeType: 'text/csv;charset=utf-8',
    filename: `${safeBase}_cleaned.csv`,
  };
}
