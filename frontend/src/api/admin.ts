import { apiClient } from "./client";

export interface AdminActionCount {
  action_type: string;
  count: number;
}

export interface AdminDailyMetric {
  date: string;
  searches: number;
  scans: number;
  assistant_queries: number;
  total_actions: number;
}

export interface AdminOverview {
  total_users: number;
  active_users: number;
  total_projects: number;
  total_scans: number;
  total_findings: number;
  total_searches: number;
  total_assistant_queries: number;
  total_activities: number;
  actions_by_type: AdminActionCount[];
  daily_activity: AdminDailyMetric[];
  top_search_queries: Array<{ query: string; count: number }>;
}

export interface AdminUserSummary {
  id: string;
  email: string;
  display_name: string | null;
  role: string;
  is_active: boolean;
  created_at: string;
  projects_count: number;
  scans_count: number;
  searches_count: number;
  assistant_queries_count: number;
  total_actions: number;
  last_active_at: string | null;
}

export interface AdminActivityItem {
  id: string;
  user_id: string | null;
  user_email: string;
  action_type: string;
  resource_type: string | null;
  resource_id: string | null;
  search_query: string | null;
  summary: string;
  metadata_json: Record<string, unknown> | null;
  created_at: string;
}

export interface AdminActivityListResponse {
  items: AdminActivityItem[];
  total: number;
  limit: number;
  offset: number;
}

export async function getAdminOverviewApi(): Promise<AdminOverview> {
  const res = await apiClient.get<AdminOverview>("/admin/overview");
  return res.data;
}

export async function listAdminUsersApi(): Promise<AdminUserSummary[]> {
  const res = await apiClient.get<AdminUserSummary[]>("/admin/users");
  return res.data;
}

export async function listAdminActivitiesApi(params?: {
  user_id?: string;
  action_type?: string;
  search?: string;
  limit?: number;
  offset?: number;
}): Promise<AdminActivityListResponse> {
  const res = await apiClient.get<AdminActivityListResponse>("/admin/activities", {
    params,
  });
  return res.data;
}

export async function updateAdminUserStatusApi(
  userId: string,
  isActive: boolean
): Promise<AdminUserSummary> {
  const res = await apiClient.patch<AdminUserSummary>(`/admin/users/${userId}/status`, {
    is_active: isActive,
  });
  return res.data;
}
