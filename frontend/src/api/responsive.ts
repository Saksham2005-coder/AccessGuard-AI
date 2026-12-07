/**
 * API client for Responsive Multi-Viewport Accessibility Testing.
 * Phase 19 Feature 9: Multi-viewport audit matrix, shared vs viewport-specific violation diffing.
 */

import { apiClient } from './client';

export interface ViewportProfile {
  name: string;
  width: number;
  height: number;
  device_scale_factor: number;
  is_mobile: boolean;
  has_touch: boolean;
}

export interface ViewportFindingDiff {
  rule_id: string;
  impact: string;
  selector: string | null;
  description: string;
  viewports_affected?: string[];
  viewports_detected?: string[];
  is_shared_across_all: boolean;
}

export interface ViewportRunSummary {
  id: string;
  scan_id?: string;
  viewport_name: string;
  width: number;
  height: number;
  status?: string;
  device_scale_factor?: number;
  is_mobile?: boolean;
  violations_count?: number;
  total_violations?: number;
  critical_count: number;
  serious_count: number;
  moderate_count: number;
  minor_count: number;
  unique_violations_count?: number;
  created_at?: string;
}

export interface ResponsiveMatrixReport {
  scan_id: string;
  target_url: string;
  viewport_runs: ViewportRunSummary[];
  shared_findings: ViewportFindingDiff[];
  viewport_specific_findings: ViewportFindingDiff[];
  total_unique_rules?: number;
  total_cross_viewport_violations?: number;
  tested_at?: string;
}

export interface RunResponsiveMatrixRequest {
  viewports?: ViewportProfile[];
  profiles?: ViewportProfile[];
  force_recompute?: boolean;
}

export function normalizeResponsiveMatrix(raw: ResponsiveMatrixReport): ResponsiveMatrixReport {
  const runs = (raw.viewport_runs ?? []).map((run) => ({
    ...run,
    violations_count: run.violations_count ?? run.total_violations ?? 0,
    total_violations: run.total_violations ?? run.violations_count ?? 0,
    device_scale_factor:
      run.device_scale_factor ?? (run.viewport_name === 'mobile' ? 2.0 : 1.0),
  }));

  const normalizeDiff = (item: ViewportFindingDiff): ViewportFindingDiff => ({
    ...item,
    viewports_affected: item.viewports_affected ?? item.viewports_detected ?? [],
  });

  const shared = (raw.shared_findings ?? []).map(normalizeDiff);
  const specific = (raw.viewport_specific_findings ?? []).map(normalizeDiff);

  const uniqueRules = new Set([...shared, ...specific].map((f) => f.rule_id)).size;
  const totalCross = runs.reduce((acc, r) => acc + (r.violations_count ?? 0), 0);

  return {
    ...raw,
    viewport_runs: runs,
    shared_findings: shared,
    viewport_specific_findings: specific,
    total_unique_rules: raw.total_unique_rules ?? uniqueRules,
    total_cross_viewport_violations: raw.total_cross_viewport_violations ?? totalCross,
  };
}

export async function getResponsiveMatrix(scanId: string): Promise<ResponsiveMatrixReport> {
  const response = await apiClient.get<ResponsiveMatrixReport>(`/scans/${scanId}/responsive-matrix`);
  return normalizeResponsiveMatrix(response.data);
}

export async function runResponsiveMatrix(
  scanId: string,
  data?: RunResponsiveMatrixRequest
): Promise<ResponsiveMatrixReport> {
  const payload = data?.viewports || data?.profiles
    ? { viewports: data.viewports ?? data.profiles }
    : {};
  const response = await apiClient.post<ResponsiveMatrixReport>(
    `/scans/${scanId}/responsive-matrix/run`,
    payload
  );
  return normalizeResponsiveMatrix(response.data);
}
