export type DataFormat = 'csv' | 'csc' | 'xlsx' | 'json' | 'api';

export type ColumnType =
  | 'integer'
  | 'float'
  | 'currency'
  | 'percentage'
  | 'date'
  | 'email'
  | 'phone'
  | 'boolean'
  | 'identifier'
  | 'categorical'
  | 'text';

export type PiiClassification =
  | 'none'
  | 'email'
  | 'phone'
  | 'ssn_tax_id'
  | 'financial_account'
  | 'personal_name';

export type SeverityLevel = 'high-stakes' | 'warning' | 'info';

export type IssueCategory =
  | 'missing_value'
  | 'outlier'
  | 'format_mismatch'
  | 'duplicate_row'
  | 'pii_exposure'
  | 'invalid_syntax'
  | 'domain_violation'
  | 'whitespace_casing';

export type ReviewStatus =
  | 'pending'
  | 'approved'
  | 'edited'
  | 'rejected'
  | 'quarantined';

export interface HistogramBin {
  bin: string;
  count: number;
  minVal: number;
  maxVal: number;
}

export interface NumericStats {
  min: number;
  max: number;
  mean: number;
  median: number;
  stdDev: number;
  q1: number;
  q3: number;
  iqr: number;
  skewness: number;
  sum: number;
  histogram: HistogramBin[];
}

export interface ColumnProfile {
  name: string;
  inferredType: ColumnType;
  nonNullCount: number;
  nullCount: number;
  completenessPct: number;
  uniqueCount: number;
  isHighStakes: boolean;
  piiClassification: PiiClassification;
  numericStats?: NumericStats;
  topValues: { value: string; count: number; pct: number }[];
  sampleValues: string[];
}

export interface ValidationIssue {
  id: string;
  rowIndex: number;
  column: string;
  category: IssueCategory;
  severity: SeverityLevel;
  confidence: number;
  requiresHitl: boolean;
  ruleName: string;
  explanation: string;
  originalValue: string;
  proposedValue: string;
  status: ReviewStatus;
  customValue?: string;
  reviewedBy?: string;
  reviewedAt?: string;
  rationale?: string;
}

export type ProcessingAction =
  | 'ingested'
  | 'profiled'
  | 'auto_cleaned'
  | 'hitl_approved'
  | 'hitl_edited'
  | 'hitl_rejected'
  | 'hitl_quarantined'
  | 'ai_report_generated'
  | 'exported';

export interface ProcessingEvent {
  id: string;
  timestamp: string;
  action: ProcessingAction;
  actor: string;
  summary: string;
  affectedRows: number;
  beforeChecksum: string;
  afterChecksum: string;
}

export interface KeyFinding {
  title: string;
  metric: string;
  impact: 'positive' | 'negative' | 'neutral';
  detail: string;
}

export interface StatisticalTrend {
  trend: string;
  evidence: string;
  implication: string;
}

export interface ActionableRecommendation {
  priority: 'High' | 'Medium' | 'Low';
  action: string;
  expectedOutcome: string;
}

export interface AiInsightReport {
  generatedAt: string;
  modelUsed: string;
  detectedDomain: string;
  whatToAnalyze: string[];
  executiveSummary: string;
  keyFindings: KeyFinding[];
  statisticalTrends: StatisticalTrend[];
  actionableRecommendations: ActionableRecommendation[];
  presentationGuidance: string;
}

export interface SecurityMeta {
  encryptedAtRest: boolean;
  algorithm: string;
  keyFingerprint: string;
  payloadSha256: string;
  piiColumnsDetected: string[];
  inTransitProtocol: string;
}

export interface DatasetSummary {
  id: string;
  name: string;
  sourceFormat: DataFormat;
  ingestedAt: string;
  updatedAt: string;
  rowCount: number;
  columnCount: number;
  accuracyScore: number;
  completenessScore: number;
  trustScore: number;
  pendingHitlCount: number;
  totalIssueCount: number;
  resolvedIssueCount: number;
  quarantinedCount: number;
  hasAiReport: boolean;
  detectedDomain?: string;
  securityMeta: SecurityMeta;
}

export interface DatasetDetail extends DatasetSummary {
  headers: string[];
  rows: Record<string, string | number | boolean | null>[];
  originalRows: Record<string, string | number | boolean | null>[];
  quarantinedRowIndices: number[];
  columns: ColumnProfile[];
  issues: ValidationIssue[];
  history: ProcessingEvent[];
  aiReport?: AiInsightReport;
}

export interface WorkspaceApiKey {
  id: string;
  name: string;
  prefix: string;
  createdAt: string;
  lastUsedAt: string | null;
  scopes: string[];
  status: 'active' | 'revoked';
}

export interface OverviewAnalytics {
  totalDatasets: number;
  totalRowsProcessed: number;
  avgAccuracyScore: number;
  avgCompletenessScore: number;
  pendingHitlTotal: number;
  resolvedIssuesTotal: number;
  encryptedPayloadsCount: number;
  qualityTrendSeries: {
    label: string;
    accuracy: number;
    completeness: number;
    rows: number;
  }[];
  issueCategoryBreakdown: {
    category: string;
    count: number;
    resolved: number;
  }[];
  recentHistory: (ProcessingEvent & { datasetId: string; datasetName: string })[];
}
