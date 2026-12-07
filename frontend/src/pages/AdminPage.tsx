import { useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import {
  Activity,
  Bot,
  CheckCircle2,
  FolderKanban,
  Search,
  ShieldAlert,
  ShieldCheck,
  UserCheck,
  UserX,
  Users,
} from "lucide-react";
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import {
  getAdminOverviewApi,
  listAdminActivitiesApi,
  listAdminUsersApi,
  updateAdminUserStatusApi,
} from "../api/admin";
import { extractApiErrorMessage } from "../api/client";
import { useAuthStore } from "../store/authStore";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "../components/ui/Card";
import { Badge } from "../components/ui/Badge";
import { Button } from "../components/ui/Button";
import { Skeleton } from "../components/ui/Skeleton";

interface TooltipPayloadEntry {
  name?: string;
  value?: number;
  color?: string;
}

function AdminChartTooltip({
  active,
  payload,
  label,
}: {
  active?: boolean;
  payload?: TooltipPayloadEntry[];
  label?: string;
}) {
  if (active && payload && payload.length) {
    return (
      <div className="rounded-xl border border-[var(--border-graphite)] bg-[var(--bg-card)] px-3 py-2 text-xs shadow-xl">
        <p className="font-semibold text-[var(--text-primary)] mb-1">{label}</p>
        {payload.map((entry, idx) => (
          <div key={idx} className="flex items-center justify-between gap-4">
            <span className="text-[var(--text-secondary)]">{entry.name}:</span>
            <span className="font-bold tabular-nums text-[var(--text-primary)]">{entry.value}</span>
          </div>
        ))}
      </div>
    );
  }
  return null;
}

const ACTION_BADGE_MAP: Record<
  string,
  { label: string; variant: "primary" | "success" | "warning" | "critical" | "secondary" }
> = {
  knowledge_search: { label: "Knowledge Search", variant: "primary" },
  assistant_query: { label: "AI Assistant", variant: "warning" },
  scan_started: { label: "Scan Launched", variant: "success" },
  project_created: { label: "Project Created", variant: "secondary" },
  domain_verification_checked: { label: "Domain Verify", variant: "secondary" },
  remediation_proposed: { label: "AI Remediation", variant: "primary" },
  remediation_approved: { label: "Patch Approved", variant: "success" },
  remediation_rejected: { label: "Patch Rejected", variant: "critical" },
  passport_generated: { label: "Passport", variant: "success" },
  login: { label: "Sign In", variant: "secondary" },
  register: { label: "Registration", variant: "primary" },
  admin_user_status_changed: { label: "Admin Governance", variant: "warning" },
};

const BAR_COLORS = ["#10B981", "#D97706", "#0D9488", "#E11D48", "#6366F1", "#64748B"];

export function AdminPage() {
  const { user } = useAuthStore();
  const queryClient = useQueryClient();

  const [selectedUserId, setSelectedUserId] = useState<string>("");
  const [selectedActionType, setSelectedActionType] = useState<string>("");
  const [searchFilter, setSearchFilter] = useState<string>("");
  const [actionError, setActionError] = useState<string | null>(null);

  const isAdmin = user?.role === "admin";

  const { data: overview, isLoading: loadingOverview } = useQuery({
    queryKey: ["adminOverview"],
    queryFn: getAdminOverviewApi,
    enabled: isAdmin,
  });

  const { data: usersList = [], isLoading: loadingUsers } = useQuery({
    queryKey: ["adminUsers"],
    queryFn: listAdminUsersApi,
    enabled: isAdmin,
  });

  const { data: activitiesRes, isLoading: loadingActivities } = useQuery({
    queryKey: ["adminActivities", selectedUserId, selectedActionType, searchFilter],
    queryFn: () =>
      listAdminActivitiesApi({
        user_id: selectedUserId || undefined,
        action_type: selectedActionType || undefined,
        search: searchFilter.trim() || undefined,
        limit: 80,
      }),
    enabled: isAdmin,
  });

  const toggleStatusMutation = useMutation({
    mutationFn: ({ targetUserId, nextActive }: { targetUserId: string; nextActive: boolean }) =>
      updateAdminUserStatusApi(targetUserId, nextActive),
    onSuccess: () => {
      setActionError(null);
      queryClient.invalidateQueries({ queryKey: ["adminUsers"] });
      queryClient.invalidateQueries({ queryKey: ["adminOverview"] });
      queryClient.invalidateQueries({ queryKey: ["adminActivities"] });
    },
    onError: (err) => {
      setActionError(extractApiErrorMessage(err, "Unable to update user status."));
    },
  });

  const actionChartData = useMemo(() => {
    if (!overview?.actions_by_type) return [];
    return overview.actions_by_type.slice(0, 6).map((item, idx) => ({
      name: ACTION_BADGE_MAP[item.action_type]?.label || item.action_type,
      count: item.count,
      fill: BAR_COLORS[idx % BAR_COLORS.length],
    }));
  }, [overview]);

  if (!isAdmin) {
    return (
      <div className="max-w-xl mx-auto py-16">
        <Card className="p-8 text-center space-y-4">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-xl bg-rose-500/15 border border-rose-500/30 text-[#FB7185]">
            <ShieldAlert className="h-6 w-6" />
          </div>
          <h1 className="text-xl font-bold text-[var(--text-primary)]">
            Administrator Access Required
          </h1>
          <p className="text-sm text-[var(--text-secondary)]">
            Cross-user search telemetry and tenant governance are strictly isolated to platform
            administrators. Regular user accounts cannot view other users&apos; activity.
          </p>
          <div className="pt-2">
            <Link to="/app/overview">
              <Button variant="default">Return to Overview</Button>
            </Link>
          </div>
        </Card>
      </div>
    );
  }

  const activities = activitiesRes?.items || [];

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 border-b border-[var(--border-graphite)] pb-5">
        <div>
          <div className="flex items-center gap-2.5">
            <h1 className="text-2xl font-bold tracking-tight text-[var(--text-primary)]">
              Admin Telemetry & User Audit Console
            </h1>
            <Badge variant="primary" className="gap-1">
              <ShieldCheck className="h-3 w-3" />
              <span>Admin Role</span>
            </Badge>
          </div>
          <p className="text-sm text-[var(--text-secondary)] mt-1">
            Monitor what users search, scan, prompt, and remediate across isolated tenant workspaces.
          </p>
        </div>

        {(selectedUserId || selectedActionType || searchFilter) && (
          <Button
            variant="outline"
            size="sm"
            onClick={() => {
              setSelectedUserId("");
              setSelectedActionType("");
              setSearchFilter("");
            }}
          >
            Reset Audit Filters
          </Button>
        )}
      </div>

      {actionError && (
        <div
          role="alert"
          className="rounded-lg border border-rose-500/30 bg-rose-500/10 p-3 text-xs text-[#FB7185]"
        >
          {actionError}
        </div>
      )}

      {/* Top KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <Card className="ag-card-interactive p-5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-[var(--text-secondary)]">
              Registered Users
            </span>
            <Users className="h-4 w-4 text-[var(--accent-primary)]" />
          </div>
          {loadingOverview ? (
            <Skeleton className="h-8 w-20 mt-2" />
          ) : (
            <div className="mt-2 flex items-baseline gap-2">
              <span className="text-2xl font-bold tabular-nums text-[var(--text-primary)]">
                {overview?.total_users ?? 0}
              </span>
              <span className="text-xs text-[var(--text-secondary)]">
                ({overview?.active_users ?? 0} active)
              </span>
            </div>
          )}
        </Card>

        <Card className="ag-card-interactive p-5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-[var(--text-secondary)]">
              Knowledge Searches
            </span>
            <Search className="h-4 w-4 text-[var(--accent-primary)]" />
          </div>
          {loadingOverview ? (
            <Skeleton className="h-8 w-20 mt-2" />
          ) : (
            <div className="mt-2 flex items-baseline gap-2">
              <span className="text-2xl font-bold tabular-nums text-[var(--text-primary)]">
                {overview?.total_searches ?? 0}
              </span>
              <span className="text-xs text-[var(--text-secondary)]">WCAG queries logged</span>
            </div>
          )}
        </Card>

        <Card className="ag-card-interactive p-5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-[var(--text-secondary)]">
              AI Assistant Prompts
            </span>
            <Bot className="h-4 w-4 text-[var(--accent-secondary)]" />
          </div>
          {loadingOverview ? (
            <Skeleton className="h-8 w-20 mt-2" />
          ) : (
            <div className="mt-2 flex items-baseline gap-2">
              <span className="text-2xl font-bold tabular-nums text-[var(--text-primary)]">
                {overview?.total_assistant_queries ?? 0}
              </span>
              <span className="text-xs text-[var(--text-secondary)]">conversations audited</span>
            </div>
          )}
        </Card>

        <Card className="ag-card-interactive p-5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-[var(--text-secondary)]">
              Projects & Scans
            </span>
            <FolderKanban className="h-4 w-4 text-[var(--accent-primary)]" />
          </div>
          {loadingOverview ? (
            <Skeleton className="h-8 w-20 mt-2" />
          ) : (
            <div className="mt-2 flex items-baseline gap-2">
              <span className="text-2xl font-bold tabular-nums text-[var(--text-primary)]">
                {overview?.total_scans ?? 0}
              </span>
              <span className="text-xs text-[var(--text-secondary)]">
                across {overview?.total_projects ?? 0} projects
              </span>
            </div>
          )}
        </Card>
      </div>

      {/* Graphical Telemetry Charts */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <Card className="lg:col-span-2">
          <CardHeader>
            <CardTitle>14-Day Cross-User Search & Scan Velocity</CardTitle>
            <CardDescription>
              Daily distribution of WCAG knowledge searches, AI prompts, and accessibility scans.
            </CardDescription>
          </CardHeader>
          <CardContent>
            {loadingOverview ? (
              <Skeleton className="h-60 w-full" />
            ) : (
              <div className="h-60 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart
                    data={overview?.daily_activity || []}
                    margin={{ top: 10, right: 12, left: -18, bottom: 0 }}
                  >
                    <CartesianGrid strokeDasharray="3 3" stroke="var(--border-graphite)" opacity={0.45} />
                    <XAxis
                      dataKey="date"
                      stroke="var(--text-secondary)"
                      fontSize={11}
                      tickFormatter={(v: string) => v.slice(5)}
                    />
                    <YAxis stroke="var(--text-secondary)" fontSize={11} allowDecimals={false} />
                    <Tooltip content={<AdminChartTooltip />} />
                    <Area
                      type="monotone"
                      dataKey="searches"
                      name="Searches"
                      stroke="#10B981"
                      fill="#10B981"
                      fillOpacity={0.2}
                      strokeWidth={2}
                    />
                    <Area
                      type="monotone"
                      dataKey="assistant_queries"
                      name="AI Queries"
                      stroke="#D97706"
                      fill="#D97706"
                      fillOpacity={0.18}
                      strokeWidth={2}
                    />
                    <Area
                      type="monotone"
                      dataKey="scans"
                      name="Scans"
                      stroke="#0D9488"
                      fill="#0D9488"
                      fillOpacity={0.15}
                      strokeWidth={2}
                    />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Actions Breakdown</CardTitle>
            <CardDescription>Most frequent platform operations across all accounts.</CardDescription>
          </CardHeader>
          <CardContent>
            {loadingOverview ? (
              <Skeleton className="h-60 w-full" />
            ) : actionChartData.length === 0 ? (
              <div className="h-60 flex items-center justify-center text-xs text-[var(--text-secondary)]">
                No recorded platform activity yet.
              </div>
            ) : (
              <div className="h-60 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart
                    data={actionChartData}
                    layout="vertical"
                    margin={{ top: 4, right: 16, left: 8, bottom: 4 }}
                  >
                    <XAxis type="number" stroke="var(--text-secondary)" fontSize={11} allowDecimals={false} />
                    <YAxis
                      type="category"
                      dataKey="name"
                      stroke="var(--text-secondary)"
                      fontSize={11}
                      width={110}
                    />
                    <Tooltip content={<AdminChartTooltip />} />
                    <Bar dataKey="count" name="Events" radius={[0, 6, 6, 0]} isAnimationActive={false}>
                      {actionChartData.map((entry, idx) => (
                        <Cell key={idx} fill={entry.fill} />
                      ))}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Top User Search Queries */}
      {overview && overview.top_search_queries.length > 0 && (
        <Card className="p-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-3">
            <div>
              <h2 className="text-sm font-semibold text-[var(--text-primary)]">
                Trending User Searches & Prompts
              </h2>
              <p className="text-xs text-[var(--text-secondary)]">
                Click any query chip below to filter the cross-user audit feed.
              </p>
            </div>
          </div>
          <div className="flex flex-wrap gap-2">
            {overview.top_search_queries.map((q) => (
              <button
                key={q.query}
                type="button"
                onClick={() => setSearchFilter(q.query)}
                className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full text-xs font-medium bg-[var(--bg-elevated)] border border-[var(--border-graphite)] text-[var(--text-primary)] hover:border-[var(--accent-primary)] transition-colors cursor-pointer"
              >
                <Search className="h-3 w-3 text-[var(--accent-primary)]" />
                <span>{q.query}</span>
                <span className="px-1.5 py-0.2 rounded-full bg-[var(--accent-soft)] text-[var(--accent-primary)] font-bold tabular-nums">
                  {q.count}
                </span>
              </button>
            ))}
          </div>
        </Card>
      )}

      {/* User Directory & Governance */}
      <Card className="overflow-hidden">
        <CardHeader>
          <CardTitle>User Accounts & Activity Summary</CardTitle>
          <CardDescription>
            Click any user row to filter their searches and actions below, or suspend/activate non-admin accounts.
          </CardDescription>
        </CardHeader>
        <CardContent className="p-0">
          {loadingUsers ? (
            <div className="p-6 space-y-3">
              <Skeleton className="h-10 w-full" />
              <Skeleton className="h-10 w-full" />
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-y border-[var(--border-graphite)] bg-[var(--bg-elevated)]/60 text-[var(--text-secondary)] uppercase font-semibold">
                    <th className="py-3 px-4">User</th>
                    <th className="py-3 px-4">Role & Status</th>
                    <th className="py-3 px-4">Projects</th>
                    <th className="py-3 px-4">Scans</th>
                    <th className="py-3 px-4">Searches</th>
                    <th className="py-3 px-4">AI Queries</th>
                    <th className="py-3 px-4">Last Activity</th>
                    <th className="py-3 px-4 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--border-graphite)]">
                  {usersList.map((u) => {
                    const isSelf = u.id === user?.id;
                    const isSelected = selectedUserId === u.id;
                    return (
                      <tr
                        key={u.id}
                        className={`ag-row-interactive transition-colors ${
                          isSelected ? "bg-[var(--accent-soft)]" : "hover:bg-[var(--bg-elevated)]/50"
                        }`}
                      >
                        <td className="py-3 px-4">
                          <button
                            type="button"
                            onClick={() => setSelectedUserId(isSelected ? "" : u.id)}
                            className="text-left group cursor-pointer"
                          >
                            <div className="font-semibold text-[var(--text-primary)] group-hover:text-[var(--accent-primary)] transition-colors">
                              {u.display_name || u.email.split("@")[0]}
                            </div>
                            <div className="text-[11px] font-mono text-[var(--text-secondary)]">
                              {u.email}
                            </div>
                          </button>
                        </td>
                        <td className="py-3 px-4">
                          <div className="flex items-center gap-1.5">
                            <Badge variant={u.role === "admin" ? "primary" : "secondary"}>
                              {u.role}
                            </Badge>
                            <Badge variant={u.is_active ? "success" : "critical"}>
                              {u.is_active ? "Active" : "Suspended"}
                            </Badge>
                          </div>
                        </td>
                        <td className="py-3 px-4 tabular-nums font-medium">{u.projects_count}</td>
                        <td className="py-3 px-4 tabular-nums font-medium">{u.scans_count}</td>
                        <td className="py-3 px-4 tabular-nums font-semibold text-[var(--accent-primary)]">
                          {u.searches_count}
                        </td>
                        <td className="py-3 px-4 tabular-nums font-medium">
                          {u.assistant_queries_count}
                        </td>
                        <td className="py-3 px-4 text-[var(--text-secondary)]">
                          {u.last_active_at
                            ? new Date(u.last_active_at).toLocaleString()
                            : "No actions yet"}
                        </td>
                        <td className="py-3 px-4 text-right space-x-2 whitespace-nowrap">
                          <Button
                            variant="outline"
                            size="sm"
                            onClick={() => setSelectedUserId(isSelected ? "" : u.id)}
                          >
                            {isSelected ? "Showing Logs" : "Filter Logs"}
                          </Button>
                          {!isSelf && (
                            <Button
                              variant={u.is_active ? "destructive" : "success"}
                              size="sm"
                              disabled={toggleStatusMutation.isPending}
                              onClick={() =>
                                toggleStatusMutation.mutate({
                                  targetUserId: u.id,
                                  nextActive: !u.is_active,
                                })
                              }
                            >
                              {u.is_active ? (
                                <>
                                  <UserX className="h-3.5 w-3.5" />
                                  <span>Suspend</span>
                                </>
                              ) : (
                                <>
                                  <UserCheck className="h-3.5 w-3.5" />
                                  <span>Activate</span>
                                </>
                              )}
                            </Button>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Filterable Cross-User Search & Action Feed */}
      <Card className="overflow-hidden">
        <CardHeader>
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
            <div>
              <CardTitle>Live Cross-User Search & Activity Audit Log</CardTitle>
              <CardDescription>
                Every search query, AI assistant prompt, website scan, and remediation event.
              </CardDescription>
            </div>
            <div className="flex flex-wrap items-center gap-2.5">
              <div className="relative">
                <Search className="h-3.5 w-3.5 text-[var(--text-secondary)] absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={searchFilter}
                  onChange={(e) => setSearchFilter(e.target.value)}
                  placeholder="Filter by query or user email..."
                  aria-label="Filter user activities by search query or email"
                  className="h-9 rounded-lg border border-[var(--border-graphite)] bg-[var(--bg-input)] pl-8 pr-3 text-xs text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none focus:ring-2 focus:ring-[var(--accent-primary)]"
                />
              </div>
              <select
                value={selectedActionType}
                onChange={(e) => setSelectedActionType(e.target.value)}
                aria-label="Filter activities by action type"
                className="h-9 rounded-lg border border-[var(--border-graphite)] bg-[var(--bg-input)] px-3 text-xs text-[var(--text-primary)] focus:outline-none focus:ring-2 focus:ring-[var(--accent-primary)]"
              >
                <option value="">All Action Types</option>
                {Object.entries(ACTION_BADGE_MAP).map(([key, cfg]) => (
                  <option key={key} value={key}>
                    {cfg.label}
                  </option>
                ))}
              </select>
            </div>
          </div>
        </CardHeader>
        <CardContent className="p-0">
          {loadingActivities ? (
            <div className="p-6 space-y-3">
              <Skeleton className="h-12 w-full" />
              <Skeleton className="h-12 w-full" />
            </div>
          ) : activities.length === 0 ? (
            <div className="p-10 text-center text-sm text-[var(--text-secondary)] flex flex-col items-center gap-2">
              <Activity className="h-6 w-6 text-[var(--text-secondary)]" />
              <span>No user activity records match the active filters.</span>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-y border-[var(--border-graphite)] bg-[var(--bg-elevated)]/60 text-[var(--text-secondary)] uppercase font-semibold">
                    <th className="py-3 px-4">Timestamp</th>
                    <th className="py-3 px-4">User</th>
                    <th className="py-3 px-4">Action</th>
                    <th className="py-3 px-4">Searched Query / Target</th>
                    <th className="py-3 px-4">Details</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--border-graphite)]">
                  {activities.map((item) => {
                    const badge = ACTION_BADGE_MAP[item.action_type] || {
                      label: item.action_type,
                      variant: "secondary" as const,
                    };
                    return (
                      <tr
                        key={item.id}
                        className="ag-row-interactive hover:bg-[var(--bg-elevated)]/40 transition-colors"
                      >
                        <td className="py-3 px-4 whitespace-nowrap text-[var(--text-secondary)] tabular-nums">
                          {new Date(item.created_at).toLocaleString()}
                        </td>
                        <td className="py-3 px-4 font-mono text-[var(--text-primary)]">
                          {item.user_email}
                        </td>
                        <td className="py-3 px-4">
                          <Badge variant={badge.variant}>{badge.label}</Badge>
                        </td>
                        <td className="py-3 px-4 max-w-xs">
                          {item.search_query ? (
                            <span className="inline-flex items-center gap-1.5 font-mono text-[var(--accent-primary)] bg-[var(--accent-soft)] px-2 py-0.5 rounded-md break-all">
                              <CheckCircle2 className="h-3 w-3 shrink-0" />
                              {item.search_query}
                            </span>
                          ) : (
                            <span className="text-[var(--text-secondary)]">—</span>
                          )}
                        </td>
                        <td className="py-3 px-4 text-[var(--text-primary)]">{item.summary}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
