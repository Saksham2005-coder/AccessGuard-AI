import { apiClient } from "./client";

export type ManualAuditStatus =
  | "not_started"
  | "needs_review"
  | "passed"
  | "failed"
  | "not_applicable";

export interface ManualAuditRevision {
  id: string;
  audit_item_id: string;
  scan_id: string | null;
  reviewer_id: string | null;
  reviewer_email: string;
  previous_status: string | null;
  new_status: ManualAuditStatus | string;
  notes: string | null;
  evidence_references: Array<Record<string, unknown>>;
  created_at: string;
}

export interface ManualAuditEvidenceFile {
  id: string;
  audit_item_id: string;
  uploaded_by: string | null;
  filename: string;
  content_type: string;
  byte_size: number;
  download_url: string;
  created_at: string;
}

export interface LinkedIncompleteFinding {
  finding_id: string;
  axe_rule_id: string;
  description: string;
  selector: string | null;
  impact: string | null;
  is_incomplete: boolean;
}

export interface ManualWcagGuidance {
  criterion_id: string | null;
  title: string;
  source_title: string;
  source_url: string;
  excerpt: string;
}

export interface ManualAuditItem {
  id: string;
  project_id: string;
  scan_id: string | null;
  linked_finding_id: string | null;
  check_key: string;
  category: "keyboard" | "screen_reader" | "content_context" | string;
  wcag_criterion: string;
  wcag_title: string;
  title: string;
  description: string;
  instructions: string;
  status: ManualAuditStatus;
  reviewer_notes: string | null;
  evidence_references: Array<Record<string, unknown>>;
  reviewer_id: string | null;
  reviewer_email: string | null;
  last_reviewed_at: string | null;
  created_at: string;
  updated_at: string;
  revisions: ManualAuditRevision[];
  evidence_files: ManualAuditEvidenceFile[];
  linked_incomplete_findings: LinkedIncompleteFinding[];
  wcag_guidance: ManualWcagGuidance[];
}

export interface CategoryCompletionSummary {
  category: string;
  label: string;
  total: number;
  not_started: number;
  needs_review: number;
  passed: number;
  failed: number;
  not_applicable: number;
  reviewed_count: number;
}

export interface ManualAuditChecklist {
  project_id: string;
  scan_id: string | null;
  items: ManualAuditItem[];
  category_summaries: CategoryCompletionSummary[];
  automated_incomplete_count: number;
}

export async function getManualAuditChecklistApi(params: {
  project_id: string;
  scan_id?: string;
  category?: string;
  status_filter?: string;
}): Promise<ManualAuditChecklist> {
  const { project_id, ...queryParams } = params;
  const res = await apiClient.get<ManualAuditChecklist>(
    `/projects/${project_id}/manual-audit`,
    { params: queryParams }
  );
  return res.data;
}

export async function submitManualReviewApi(params: {
  project_id: string;
  item_id: string;
  status: ManualAuditStatus;
  notes?: string;
  scan_id?: string;
}): Promise<ManualAuditItem> {
  const { project_id, item_id, ...payload } = params;
  const res = await apiClient.post<ManualAuditItem>(
    `/projects/${project_id}/manual-audit/items/${item_id}/review`,
    payload
  );
  return res.data;
}

export async function uploadManualEvidenceApi(params: {
  project_id: string;
  item_id: string;
  file: File;
}): Promise<ManualAuditEvidenceFile> {
  const formData = new FormData();
  formData.append("file", params.file);
  const res = await apiClient.post<ManualAuditEvidenceFile>(
    `/projects/${params.project_id}/manual-audit/items/${params.item_id}/evidence`,
    formData,
    {
      headers: { "Content-Type": "multipart/form-data" },
    }
  );
  return res.data;
}
