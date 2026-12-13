import type { DataFormat } from '../src/types/data';
import type { DataRow } from './profiler';

export interface SampleDatasetPreset {
  key: string;
  title: string;
  subtitle: string;
  format: DataFormat;
  filename: string;
  headers: string[];
  rows: DataRow[];
}

export const SAMPLE_DATASETS: SampleDatasetPreset[] = [
  {
    key: 'enterprise_ledger',
    title: 'Q3 Enterprise Revenue & Invoices',
    subtitle: '20 financial records with currency formatting drift, negative quantity anomaly, duplicate ID, and high-value outlier',
    format: 'xlsx',
    filename: 'enterprise_ledger_q3.xlsx',
    headers: ['invoice_id', 'client_name', 'region', 'billing_date', 'units', 'contract_amount', 'payment_status', 'billing_email'],
    rows: [
      { invoice_id: 'INV-1041', client_name: 'Northstar Logistics', region: 'North America', billing_date: '2026-07-04', units: 42, contract_amount: '$18,400.00', payment_status: 'Paid', billing_email: 'ap@northstar.io' },
      { invoice_id: 'INV-1042', client_name: 'Helios Biotech', region: 'Europe', billing_date: '07/09/2026', units: 28, contract_amount: '$14,200.00', payment_status: 'paid', billing_email: 'finance@heliosbio.eu' },
      { invoice_id: 'INV-1042', client_name: 'Helios Biotech', region: 'Europe', billing_date: '07/09/2026', units: 28, contract_amount: '$14,200.00', payment_status: 'paid', billing_email: 'finance@heliosbio.eu' },
      { invoice_id: 'INV-1043', client_name: 'Vanguard Retail Group', region: 'North America', billing_date: '2026-07-14', units: 65, contract_amount: '24500', payment_status: 'Paid', billing_email: 'billing@vanguardretail.com' },
      { invoice_id: 'INV-1044', client_name: 'Kestrel Energy', region: 'EMEA', billing_date: '2026-07-19', units: -12, contract_amount: '$9,600.00', payment_status: 'Pending', billing_email: 'accounts@kestrelenergy.co.uk' },
      { invoice_id: 'INV-1045', client_name: 'Meridian Health', region: 'North America', billing_date: '2026-07-23', units: 54, contract_amount: '$22,100.00', payment_status: 'Paid', billing_email: 'ap@meridianhealth.org' },
      { invoice_id: 'INV-1046', client_name: 'Aurelia Manufacturing', region: '', billing_date: '2026-08-02', units: 36, contract_amount: '$16,850.00', payment_status: 'Paid', billing_email: 'invoices@aurelia-mfg.com' },
      { invoice_id: 'INV-1047', client_name: 'Solstice Mobility', region: 'APAC', billing_date: '08/08/2026', units: 49, contract_amount: '$21,300.00', payment_status: 'PAID', billing_email: 'treasury@solsticemobility.jp' },
      { invoice_id: 'INV-1048', client_name: 'Borealis Capital', region: 'North America', billing_date: '2026-08-14', units: 88, contract_amount: '$348,900.00', payment_status: 'Pending', billing_email: 'ops@borealiscap.com' },
      { invoice_id: 'INV-1049', client_name: 'Cobalt Cloud Systems', region: ' North America ', billing_date: '2026-08-19', units: 39, contract_amount: '$17,900.00', payment_status: 'Paid', billing_email: 'finance@cobaltcloud.dev' },
      { invoice_id: 'INV-1050', client_name: 'Veridian AgriTech', region: 'Europe', billing_date: '2026-08-25', units: 31, contract_amount: '$15,400.00', payment_status: 'Paid', billing_email: 'billing@veridianagri' },
      { invoice_id: 'INV-1051', client_name: 'Atlas Freight', region: 'North America', billing_date: '2026-09-01', units: 58, contract_amount: '$25,100.00', payment_status: 'Paid', billing_email: 'ap@atlasfreight.com' },
      { invoice_id: 'INV-1052', client_name: 'Cinder Robotics', region: 'APAC', billing_date: '2026-09-06', units: 44, contract_amount: '$19,750.00', payment_status: 'Paid', billing_email: 'pay@cinderrobotics.ai' },
      { invoice_id: 'INV-1053', client_name: 'Oakhaven Diagnostics', region: 'Europe', billing_date: '2026-09-12', units: 27, contract_amount: null, payment_status: 'Pending', billing_email: 'ap@oakhavendx.de' },
      { invoice_id: 'INV-1054', client_name: 'Redwood Media', region: 'North America', billing_date: '2026-09-17', units: 35, contract_amount: '$16,200.00', payment_status: 'Paid', billing_email: 'finance@redwoodmedia.co' },
      { invoice_id: 'INV-1055', client_name: 'Polaris Defense', region: 'North America', billing_date: '2026-09-24', units: 62, contract_amount: '$26,400.00', payment_status: 'Paid', billing_email: 'contracts@polarisdef.com' },
    ],
  },
  {
    key: 'clinical_biomarkers',
    title: 'Clinical Trial Cohort Biomarkers',
    subtitle: '16 anonymized trial observations (.csc format) with outlier vitals, missing HbA1c, and unmasked tax/ID pattern',
    format: 'csc',
    filename: 'clinical_biomarkers.csc',
    headers: ['subject_id', 'study_arm', 'visit_date', 'systolic_bp', 'hba1c_pct', 'cholesterol_mg_dl', 'patient_tax_ref', 'adherence_status'],
    rows: [
      { subject_id: 'SUB-401', study_arm: 'Treatment A', visit_date: '2026-09-01', systolic_bp: 122, hba1c_pct: 5.8, cholesterol_mg_dl: 184, patient_tax_ref: '***-**-4412', adherence_status: 'Compliant' },
      { subject_id: 'SUB-402', study_arm: 'Treatment A', visit_date: '2026-09-02', systolic_bp: 128, hba1c_pct: 6.1, cholesterol_mg_dl: 192, patient_tax_ref: '***-**-8821', adherence_status: 'Compliant' },
      { subject_id: 'SUB-403', study_arm: 'Placebo', visit_date: '09/03/2026', systolic_bp: 134, hba1c_pct: 6.5, cholesterol_mg_dl: 205, patient_tax_ref: '***-**-1093', adherence_status: 'compliant' },
      { subject_id: 'SUB-404', study_arm: 'Treatment B', visit_date: '2026-09-04', systolic_bp: 294, hba1c_pct: 5.9, cholesterol_mg_dl: 179, patient_tax_ref: '412-88-9034', adherence_status: 'Compliant' },
      { subject_id: 'SUB-405', study_arm: 'Treatment A', visit_date: '2026-09-05', systolic_bp: 118, hba1c_pct: null, cholesterol_mg_dl: 174, patient_tax_ref: '***-**-3310', adherence_status: 'Compliant' },
      { subject_id: 'SUB-406', study_arm: 'Placebo', visit_date: '2026-09-06', systolic_bp: 139, hba1c_pct: 6.8, cholesterol_mg_dl: 218, patient_tax_ref: '***-**-5529', adherence_status: 'Missed Dose' },
      { subject_id: 'SUB-407', study_arm: 'Treatment B', visit_date: '2026-09-07', systolic_bp: 121, hba1c_pct: 5.6, cholesterol_mg_dl: 168, patient_tax_ref: '***-**-7742', adherence_status: 'Compliant' },
      { subject_id: 'SUB-408', study_arm: 'Treatment A', visit_date: '2026-09-08', systolic_bp: 125, hba1c_pct: 5.7, cholesterol_mg_dl: 181, patient_tax_ref: '***-**-6194', adherence_status: 'Compliant' },
      { subject_id: 'SUB-409', study_arm: 'Placebo', visit_date: '2026-09-09', systolic_bp: 141, hba1c_pct: 6.9, cholesterol_mg_dl: 224, patient_tax_ref: '***-**-2841', adherence_status: 'Compliant' },
      { subject_id: 'SUB-410', study_arm: 'Treatment B', visit_date: '2026-09-10', systolic_bp: 116, hba1c_pct: 5.4, cholesterol_mg_dl: 165, patient_tax_ref: '***-**-9012', adherence_status: 'Compliant' },
      { subject_id: 'SUB-411', study_arm: 'Treatment A', visit_date: '2026-09-11', systolic_bp: 124, hba1c_pct: 5.9, cholesterol_mg_dl: 188, patient_tax_ref: '***-**-4471', adherence_status: 'Compliant' },
      { subject_id: 'SUB-412', study_arm: 'Placebo', visit_date: '2026-09-12', systolic_bp: 136, hba1c_pct: 6.6, cholesterol_mg_dl: 211, patient_tax_ref: '***-**-5190', adherence_status: 'Missed Dose' },
    ],
  },
  {
    key: 'saas_telemetry',
    title: 'SaaS Product Telemetry & Churn Risk',
    subtitle: '14 customer workspace telemetry snapshots (.json) with latency spike outlier, null MRR, and malformed contact',
    format: 'json',
    filename: 'saas_telemetry.json',
    headers: ['account_id', 'plan_tier', 'recorded_at', 'active_users', 'p95_latency_ms', 'monthly_mrr', 'owner_email', 'churn_risk'],
    rows: [
      { account_id: 'ACC-8801', plan_tier: 'Enterprise', recorded_at: '2026-11-01', active_users: 142, p95_latency_ms: 118, monthly_mrr: 4800, owner_email: 'd.patel@fintrust.io', churn_risk: 'Low' },
      { account_id: 'ACC-8802', plan_tier: ' Enterprise ', recorded_at: '2026-11-02', active_users: 168, p95_latency_ms: 124, monthly_mrr: 5400, owner_email: 's.kim@orbithealth.com', churn_risk: 'Low' },
      { account_id: 'ACC-8803', plan_tier: 'Growth', recorded_at: '2026-11-03', active_users: 34, p95_latency_ms: 145, monthly_mrr: 1200, owner_email: 'm.chen@acmecorp', churn_risk: 'Medium' },
      { account_id: 'ACC-8804', plan_tier: 'Growth', recorded_at: '2026-11-04', active_users: 29, p95_latency_ms: 94200, monthly_mrr: 1200, owner_email: 'l.ortega@lumina.co', churn_risk: 'High' },
      { account_id: 'ACC-8805', plan_tier: 'Enterprise', recorded_at: '2026-11-05', active_users: 215, p95_latency_ms: 112, monthly_mrr: null, owner_email: 'j.alvarez@strata.ai', churn_risk: 'Low' },
      { account_id: 'ACC-8806', plan_tier: 'Starter', recorded_at: '2026-11-06', active_users: 11, p95_latency_ms: 162, monthly_mrr: 390, owner_email: 'r.singh@kinetics.dev', churn_risk: 'Medium' },
      { account_id: 'ACC-8807', plan_tier: 'Enterprise', recorded_at: '2026-11-07', active_users: 184, p95_latency_ms: 121, monthly_mrr: 5100, owner_email: 'n.brooks@vertexops.com', churn_risk: 'Low' },
      { account_id: 'ACC-8808', plan_tier: 'Growth', recorded_at: '2026-11-08', active_users: 41, p95_latency_ms: 138, monthly_mrr: 1450, owner_email: 'a.foster@clearview.io', churn_risk: 'Low' },
      { account_id: 'ACC-8809', plan_tier: 'Starter', recorded_at: '2026-11-09', active_users: 8, p95_latency_ms: 179, monthly_mrr: 390, owner_email: 't.nguyen@harborlabs.org', churn_risk: 'High' },
      { account_id: 'ACC-8810', plan_tier: 'Enterprise', recorded_at: '2026-11-10', active_users: 196, p95_latency_ms: 115, monthly_mrr: 5250, owner_email: 'c.white@summitbio.com', churn_risk: 'Low' },
    ],
  },
];
