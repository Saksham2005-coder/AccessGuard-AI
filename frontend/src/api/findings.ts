import { apiClient } from "./client";

export interface FindingNode {
  id: string;
  target: string[];
  html_snippet: string | null;
  failure_summary: string | null;
  bounding_box?: Record<string, number> | null;
  geometry_status?: string | null;
  screenshot_reference: string | null;
}

export interface FindingEvidenceViewport {
  width: number;
  height: number;
  device_pixel_ratio: number;
}

export interface FindingEvidenceNode {
  id: string;
  node_index: number;
  selector: string | null;
  target: string[];
  html_snippet: string | null;
  attributes: Record<string, string>;
  failure_summary: string | null;
  bounding_box: { x: number; y: number; width: number; height: number } | null;
  geometry_status: string;
}

export interface FindingWcagReference {
  criterion_id: string | null;
  criterion_level: string | null;
  title: string;
  source_title: string;
  source_url: string;
  excerpt: string;
}

export interface FindingEvidence {
  finding_id: string;
  scan_id: string;
  project_id: string;
  scan_page_id: string;
  page_url: string;
  page_title: string | null;
  capture_timestamp: string | null;
  axe_rule_id: string;
  impact: string | null;
  description: string;
  help: string | null;
  help_url: string | null;
  failure_summary: string | null;
  wcag_tags: string[];
  is_incomplete: boolean;
  selector: string | null;
  html_snippet: string | null;
  element_attributes: Record<string, string>;
  screenshot_available: boolean;
  screenshot_url: string | null;
  viewport: FindingEvidenceViewport;
  geometry_status: string;
  located_nodes_count: number;
  unlocated_nodes_count: number;
  nodes: FindingEvidenceNode[];
  wcag_references: FindingWcagReference[];
}

export async function getFindingEvidenceApi(
  findingId: string
): Promise<FindingEvidence> {
  const response = await apiClient.get<FindingEvidence>(
    `/findings/${findingId}/evidence`
  );
  return response.data;
}

export interface Finding {
  id: string;
  scan_page_id: string;
  axe_rule_id: string;
  impact: "minor" | "moderate" | "serious" | "critical" | string | null;
  description: string;
  help: string | null;
  help_url: string | null;
  wcag_tags: string[];
  selector: string | null;
  html_snippet: string | null;
  failure_summary: string | null;
  fingerprint: string;
  is_incomplete: boolean;
  created_at: string;
  updated_at: string;
}

export interface FindingDetail extends Finding {
  nodes: FindingNode[];
}

export interface FindingListResponse {
  items: Finding[];
  total: number;
}

export interface ListFindingsParams {
  project_id?: string;
  scan_id?: string;
  impact?: string;
  axe_rule_id?: string;
}

export async function listFindingsApi(
  params?: ListFindingsParams
): Promise<FindingListResponse> {
  const response = await apiClient.get<FindingListResponse>("/findings", {
    params,
  });
  return response.data;
}

export async function getFindingApi(findingId: string): Promise<FindingDetail> {
  const response = await apiClient.get<FindingDetail>(`/findings/${findingId}`);
  return response.data;
}

export async function listScanFindingsApi(
  scanId: string
): Promise<FindingListResponse> {
  const response = await apiClient.get<FindingListResponse>(
    `/scans/${scanId}/findings`
  );
  return response.data;
}
