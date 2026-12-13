import { GoogleGenAI, ThinkingLevel, Type } from '@google/genai';
import type { AiInsightReport, DatasetDetail } from '../src/types/data';

function createGeminiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) {
    throw new Error(
      'GEMINI_API_KEY is not configured. Please add your API key in Settings > Secrets to generate automated AI insights.'
    );
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

function buildSanitizedProfileContext(dataset: DatasetDetail): string {
  // Never pass raw PII cell values to the LLM; pass column statistics, distributions, and rule-level summaries.
  const columnSummaries = dataset.columns.map((c) => ({
    column: c.name,
    type: c.inferredType,
    isHighStakes: c.isHighStakes,
    piiClassification: c.piiClassification,
    completenessPct: c.completenessPct,
    nullCount: c.nullCount,
    uniqueCount: c.uniqueCount,
    numericStats: c.numericStats
      ? {
          min: c.numericStats.min,
          max: c.numericStats.max,
          mean: c.numericStats.mean,
          median: c.numericStats.median,
          stdDev: c.numericStats.stdDev,
          skewness: c.numericStats.skewness,
          sum: c.numericStats.sum,
        }
      : undefined,
    topCategories:
      c.piiClassification === 'none' && c.inferredType !== 'email' && c.inferredType !== 'phone'
        ? c.topValues.slice(0, 5)
        : undefined,
  }));

  const issueCountsByCategory: Record<string, { total: number; pending: number; resolved: number }> = {};
  for (const iss of dataset.issues) {
    if (!issueCountsByCategory[iss.category]) {
      issueCountsByCategory[iss.category] = { total: 0, pending: 0, resolved: 0 };
    }
    issueCountsByCategory[iss.category].total += 1;
    if (iss.status === 'pending') issueCountsByCategory[iss.category].pending += 1;
    else issueCountsByCategory[iss.category].resolved += 1;
  }

  return JSON.stringify(
    {
      datasetName: dataset.name,
      sourceFormat: dataset.sourceFormat,
      rowCount: dataset.rowCount,
      quarantinedRows: dataset.quarantinedCount,
      columnCount: dataset.columnCount,
      accuracyScore: dataset.accuracyScore,
      completenessScore: dataset.completenessScore,
      trustScore: dataset.trustScore,
      columns: columnSummaries,
      validationSummary: issueCountsByCategory,
      recentHistoryActions: dataset.history.slice(0, 8).map((h) => ({
        action: h.action,
        summary: h.summary,
        affectedRows: h.affectedRows,
      })),
    },
    null,
    2
  );
}

export async function generateDatasetInsights(dataset: DatasetDetail): Promise<AiInsightReport> {
  const ai = createGeminiClient();
  const contextJson = buildSanitizedProfileContext(dataset);

  const response = await ai.models.generateContent({
    model: 'gemini-4-hydrogen',
    contents: `Analyze this sanitized dataset statistical profile and validation telemetry, determine what domain this data belongs to, decide what is most critical to analyze and how to present findings, and produce an authoritative executive insights report.\n\nDATASET PROFILE:\n${contextJson}`,
    config: {
      systemInstruction:
        'You are a principal data scientist and governance architect. Provide crisp, quantitative, evidence-backed executive insights grounded strictly in the provided metrics. Never fabricate numbers not supported by the profile. Focus on what to analyze, data trust/accuracy, statistical trends, and concrete business or operational recommendations.',
      thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
      responseMimeType: 'application/json',
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          detectedDomain: {
            type: Type.STRING,
            description: 'Short industry/domain label, e.g., Clinical Trial Biomarkers or B2B SaaS Revenue Ledger',
          },
          whatToAnalyze: {
            type: Type.ARRAY,
            items: { type: Type.STRING },
            description: '3 to 4 key analytical angles most relevant for this dataset schema',
          },
          executiveSummary: {
            type: Type.STRING,
            description: '2-3 sentence executive summary covering data health, trust posture, and top takeaway',
          },
          keyFindings: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                title: { type: Type.STRING },
                metric: { type: Type.STRING },
                impact: { type: Type.STRING, description: 'positive, negative, or neutral' },
                detail: { type: Type.STRING },
              },
              required: ['title', 'metric', 'impact', 'detail'],
            },
          },
          statisticalTrends: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                trend: { type: Type.STRING },
                evidence: { type: Type.STRING },
                implication: { type: Type.STRING },
              },
              required: ['trend', 'evidence', 'implication'],
            },
          },
          actionableRecommendations: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                priority: { type: Type.STRING, description: 'High, Medium, or Low' },
                action: { type: Type.STRING },
                expectedOutcome: { type: Type.STRING },
              },
              required: ['priority', 'action', 'expectedOutcome'],
            },
          },
          presentationGuidance: {
            type: Type.STRING,
            description: 'Concise guidance on the best charts and KPI framing for presenting these findings to stakeholders',
          },
        },
        required: [
          'detectedDomain',
          'whatToAnalyze',
          'executiveSummary',
          'keyFindings',
          'statisticalTrends',
          'actionableRecommendations',
          'presentationGuidance',
        ],
      },
    },
  });

  const text = (response.text ?? '').trim();
  if (!text) {
    throw new Error('Empty response returned from Gemini insights engine');
  }

  const parsed = JSON.parse(text) as Omit<AiInsightReport, 'generatedAt' | 'modelUsed'>;
  return {
    ...parsed,
    keyFindings: (parsed.keyFindings ?? []).map((f) => ({
      ...f,
      impact: f.impact === 'positive' || f.impact === 'negative' ? f.impact : 'neutral',
    })),
    actionableRecommendations: (parsed.actionableRecommendations ?? []).map((r) => ({
      ...r,
      priority: r.priority === 'High' || r.priority === 'Low' ? r.priority : 'Medium',
    })),
    generatedAt: new Date().toISOString(),
    modelUsed: 'Gemini 4 Hydrogen',
  };
}

export async function answerDatasetQuestion(dataset: DatasetDetail, question: string): Promise<string> {
  const ai = createGeminiClient();
  const contextJson = buildSanitizedProfileContext(dataset);

  const response = await ai.models.generateContent({
    model: 'gemini-4-hydrogen',
    contents: `DATASET PROFILE:\n${contextJson}\n\nANALYST QUESTION:\n${question}`,
    config: {
      systemInstruction:
        'You are a senior quantitative analyst. Answer the analyst question concisely in 2-4 clear sentences grounded strictly in the provided sanitized dataset profile, distributions, and validation findings.',
      thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
    },
  });

  return (response.text ?? '').trim() || 'No analytical summary was returned.';
}
