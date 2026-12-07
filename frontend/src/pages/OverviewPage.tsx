import { useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import {
  Activity,
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  ExternalLink,
  FolderKanban,
  Globe,
  Radio,
  Shield,
  ShieldAlert,
  Sparkles,
} from "lucide-react";
import {
  AreaChart,
  Area,
  BarChart,
  Bar,
  CartesianGrid,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
  Cell,
} from "recharts";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "../components/ui/Card";
import { Badge } from "../components/ui/Badge";
import { Button } from "../components/ui/Button";
import { Skeleton } from "../components/ui/Skeleton";
import { listProjectsApi } from "../api/projects";
import { listProjectScansApi } from "../api/scans";
import { listFindingsApi } from "../api/findings";
import { listRemediationsApi } from "../api/remediations";

interface CustomTooltipProps {
  active?: boolean;
  label?: string;
  payload?: Array<{
    name?: string;
    value: number;
    payload: { name?: string; count?: number; color?: string; label?: string };
  }>;
}

function EditorialChartTooltip({ active, payload, label }: CustomTooltipProps) {
  if (active && payload && payload.length) {
    const first = payload[0];
    return (
      <div className="rounded-xl border border-[var(--border-graphite)] bg-[var(--bg-card)] px-3 py-2 shadow-xl text-xs text-[var(--text-primary)]">
        {label && <div className="font-semibold mb-1 text-[var(--text-primary)]">{label}</div>}
        {payload.map((entry, idx) => (
          <div key={idx} className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-1.5">
              <span
                className="h-2 w-2 rounded-full"
                style={{ backgroundColor: entry.payload?.color || "var(--accent-primary)" }}
              />
              <span className="text-[var(--text-secondary)]">
                {entry.name && entry.name !== "count" ? entry.name : entry.payload?.name}:
              </span>
            </div>
            <span className="text-[var(--accent-primary)] font-mono font-bold tabular-nums">
              {entry.value}
            </span>
          </div>
        ))}
        {!label && first?.payload?.name && !first.name && (
          <span className="font-semibold">{first.payload.name}</span>
        )}
      </div>
    );
  }
  return null;
}

export function OverviewPage() {
  // Query Projects
  const { data: projectsData, isLoading: projectsLoading } = useQuery({
    queryKey: ["projects"],
    queryFn: listProjectsApi,
  });

  const projects = projectsData?.items || [];
  const activeProject = projects[0];

  // Query Findings
  const { data: findingsData, isLoading: findingsLoading } = useQuery({
    queryKey: ["findings"],
    queryFn: () => listFindingsApi(),
  });

  const findings = useMemo(() => findingsData?.items || [], [findingsData?.items]);

  // Query Scans for the active project
  const { data: scansData, isLoading: scansLoading } = useQuery({
    queryKey: ["scans", activeProject?.id],
    queryFn: () => (activeProject ? listProjectScansApi(activeProject.id) : null),
    enabled: Boolean(activeProject?.id),
  });

  const scans = useMemo(() => scansData?.items || [], [scansData?.items]);

  // Query Remediations
  const { data: remediations = [], isLoading: remediationsLoading } = useQuery({
    queryKey: ["remediations"],
    queryFn: () => listRemediationsApi(),
  });

  // Calculate Metrics
  const verifiedProjectsCount = projects.filter((p) => p.is_verified).length;
  const criticalCount = findings.filter((f) => f.impact === "critical").length;
  const seriousCount = findings.filter((f) => f.impact === "serious").length;
  const moderateCount = findings.filter((f) => f.impact === "moderate").length;
  const minorCount = findings.filter((f) => f.impact === "minor").length;
  const validatedCount = remediations.filter((r) => r.status === "validated").length;

  const totalPagesAudited = scans.reduce((acc, s) => acc + (s.pages_succeeded || 0), 0);

  // Chart Data: Findings Severity Distribution
  const severityData = useMemo(() => [
    { name: "Critical", count: criticalCount, color: "#E11D48" },
    { name: "Serious", count: seriousCount, color: "#EA580C" },
    { name: "Moderate", count: moderateCount, color: "#D97706" },
    { name: "Minor", count: minorCount, color: "#10B981" },
  ], [criticalCount, seriousCount, moderateCount, minorCount]);

  // Chart Data: Recent Scans Trend (Violations & Pages over time)
  const scanTrendData = useMemo(() => {
    return scans
      .slice(0, 8)
      .reverse()
      .map((s, idx) => ({
        name: `Scan #${idx + 1}`,
        violations: s.total_violations ?? 0,
        pages: s.pages_succeeded ?? 0,
        color: "#10B981",
      }));
  }, [scans]);

  // Top Failing WCAG / axe Rules
  const topRules = useMemo(() => {
    const map = new Map<string, number>();
    findings.forEach((f) => {
      map.set(f.axe_rule_id, (map.get(f.axe_rule_id) || 0) + 1);
    });
    const maxVal = Math.max(1, ...Array.from(map.values()));
    return Array.from(map.entries())
      .sort((a, b) => b[1] - a[1])
      .slice(0, 5)
      .map(([rule, count]) => ({
        rule,
        count,
        pct: Math.round((count / maxVal) * 100),
      }));
  }, [findings]);

  // Weighted Health Score
  const weightedPenalty = criticalCount * 15 + seriousCount * 8 + moderateCount * 3 + minorCount;
  const computedHealthScore = scans.some((s) => s.status === "completed")
    ? Math.max(0, 100 - weightedPenalty)
    : null;

  const isLoading = projectsLoading || findingsLoading || scansLoading;

  return (
    <div className="space-y-6">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-[#F3F4F6]">
            Accessibility Overview
          </h1>
          <p className="text-sm text-[#9CA3AF] mt-1">
            Automated accessibility observability, continuous scan telemetry, and validated AI remediations.
          </p>
        </div>
        <div className="flex items-center gap-3">
          <Link to="/app/scans">
            <Button className="gap-2">
              <Activity className="h-4 w-4" />
              <span>Launch Scan</span>
            </Button>
          </Link>
        </div>
      </div>

      {/* KPI Cards Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {/* Projects Card */}
        <Card className="ag-card-interactive animate-fade-up group">
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-xs font-semibold text-[#9CA3AF] uppercase tracking-wider">
              Monitored Projects
            </CardTitle>
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#252C35] text-[#38BDF8]">
              <FolderKanban className="h-4 w-4" />
            </div>
          </CardHeader>
          <CardContent>
            {isLoading ? (
              <Skeleton className="h-8 w-16" />
            ) : (
              <>
                <div className="text-2xl font-bold text-[#F3F4F6] font-mono">
                  {projects.length}
                </div>
                <div className="flex items-center gap-1.5 mt-1.5 text-xs text-[#9CA3AF]">
                  <Globe className="h-3.5 w-3.5 text-[#34D399]" />
                  <span>{verifiedProjectsCount} verified domains</span>
                </div>
              </>
            )}
          </CardContent>
        </Card>

        {/* Scans Completed Card */}
        <Card className="ag-card-interactive animate-fade-up group">
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-xs font-semibold text-[#9CA3AF] uppercase tracking-wider">
              Audits Executed
            </CardTitle>
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#252C35] text-[#34D399]">
              <Activity className="h-4 w-4" />
            </div>
          </CardHeader>
          <CardContent>
            {isLoading ? (
              <Skeleton className="h-8 w-16" />
            ) : (
              <>
                <div className="text-2xl font-bold text-[#F3F4F6] font-mono">
                  {scans.length}
                </div>
                <div className="flex items-center gap-1.5 mt-1.5 text-xs text-[#9CA3AF]">
                  <CheckCircle2 className="h-3.5 w-3.5 text-[#38BDF8]" />
                  <span>{totalPagesAudited} pages crawled</span>
                </div>
              </>
            )}
          </CardContent>
        </Card>

        {/* Critical / Serious Findings Card */}
        <Card className="ag-card-interactive animate-fade-up ag-delay-2 group hover:border-rose-500/45">
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-xs font-semibold text-[#9CA3AF] uppercase tracking-wider">
              Open Findings
            </CardTitle>
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-rose-500/15 text-[#FB7185]">
              <AlertTriangle className="h-4 w-4" />
            </div>
          </CardHeader>
          <CardContent>
            {isLoading ? (
              <Skeleton className="h-8 w-16" />
            ) : (
              <>
                <div className="text-2xl font-bold text-[#F3F4F6] font-mono">
                  {findings.length}
                </div>
                <div className="flex items-center gap-2 mt-1.5 text-xs text-[#9CA3AF]">
                  <span className="text-[#FB7185] font-semibold">{criticalCount} Critical</span>
                  <span>•</span>
                  <span className="text-orange-400 font-semibold">{seriousCount} Serious</span>
                </div>
              </>
            )}
          </CardContent>
        </Card>

        {/* Remediations Validated Card */}
        <Card className="ag-card-interactive animate-fade-up group">
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-xs font-semibold text-[#9CA3AF] uppercase tracking-wider">
              Snapshot Validated
            </CardTitle>
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#38BDF8]/15 text-[#38BDF8]">
              <Sparkles className="h-4 w-4" />
            </div>
          </CardHeader>
          <CardContent>
            {remediationsLoading ? (
              <Skeleton className="h-8 w-16" />
            ) : (
              <>
                <div className="text-2xl font-bold text-[#F3F4F6] font-mono">
                  {validatedCount}
                </div>
                <div className="flex items-center gap-1.5 mt-1.5 text-xs text-[#9CA3AF]">
                  <Shield className="h-3.5 w-3.5 text-[#34D399]" />
                  <span>Verified in Chromium sandbox</span>
                </div>
              </>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Two-Column Analytics & Insights Section */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Left Column: Severity Distribution Chart */}
        <Card className="lg:col-span-2">
          <CardHeader>
            <div className="flex items-center justify-between">
              <div>
                <CardTitle>Findings Severity Distribution</CardTitle>
                <CardDescription>
                  Automated axe-core accessibility violations classified by WCAG impact level.
                </CardDescription>
              </div>
              <Badge variant="outline" className="whitespace-nowrap shrink-0">axe-core 4.14.0</Badge>
            </div>
          </CardHeader>
          <CardContent>
            {findings.length === 0 ? (
              <div className="h-56 flex flex-col items-center justify-center text-center text-[#9CA3AF]">
                <ShieldAlert className="h-10 w-10 text-[#9CA3AF] mb-2 stroke-[1.5]" />
                <p className="text-sm font-medium">No accessibility violations detected</p>
                <p className="text-xs text-[#9CA3AF] mt-1">Audit scans will populate this breakdown</p>
              </div>
            ) : (
              <div className="h-60 w-full pt-2">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={severityData} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="var(--border-graphite)" opacity={0.45} vertical={false} />
                    <XAxis
                      dataKey="name"
                      stroke="var(--text-secondary)"
                      fontSize={12}
                      tickLine={false}
                      axisLine={{ stroke: "var(--border-graphite)" }}
                    />
                    <YAxis
                      stroke="var(--text-secondary)"
                      fontSize={12}
                      tickLine={false}
                      axisLine={{ stroke: "var(--border-graphite)" }}
                      allowDecimals={false}
                    />
                    <Tooltip content={<EditorialChartTooltip />} cursor={{ fill: "var(--accent-soft)" }} />
                    <Bar dataKey="count" radius={[6, 6, 0, 0]} isAnimationActive={false}>
                      {severityData.map((entry, index) => (
                        <Cell key={`cell-${index}`} fill={entry.color} />
                      ))}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </div>
            )}
          </CardContent>
        </Card>

        {/* Right Column: Engine Architecture & Standards */}
        <Card className="flex flex-col justify-between">
          <div>
            <CardHeader>
              <div className="flex items-center gap-2">
                <Radio className="h-4 w-4 text-[#38BDF8]" />
                <CardTitle>Audit Engine Status</CardTitle>
              </div>
              <CardDescription>
                Deterministic multi-stage WCAG evaluation pipeline
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-3.5 text-xs">
              <div className="flex items-center justify-between p-2.5 rounded-lg bg-[#171C23] border border-[#303741]">
                <span className="text-[#9CA3AF]">Audit Standards</span>
                <span className="font-semibold text-[#F3F4F6]">WCAG 2.1 & 2.2 (A/AA)</span>
              </div>
              <div className="flex items-center justify-between p-2.5 rounded-lg bg-[#171C23] border border-[#303741]">
                <span className="text-[#9CA3AF]">Core Engine</span>
                <span className="font-semibold text-[#F3F4F6]">axe-core 4.14.0 (Offline)</span>
              </div>
              <div className="flex items-center justify-between p-2.5 rounded-lg bg-[#171C23] border border-[#303741]">
                <span className="text-[#9CA3AF]">RAG Retriever</span>
                <span className="font-semibold text-[#38BDF8]">Hybrid Dense + BM25</span>
              </div>
              <div className="flex items-center justify-between p-2.5 rounded-lg bg-[#171C23] border border-[#303741]">
                <span className="text-[#9CA3AF]">Snapshot Sandbox</span>
                <span className="font-semibold text-[#34D399]">Network Egress Aborted</span>
              </div>
            </CardContent>
          </div>
          <div className="p-5 pt-0">
            <Link to="/app/findings">
              <Button variant="outline" className="w-full justify-between text-xs">
                <span>Explore All Findings</span>
                <ArrowRight className="h-3.5 w-3.5" />
              </Button>
            </Link>
          </div>
        </Card>
      </div>

      {/* Multi-Scan Trend AreaChart + Compliance Gauge & Top Rules */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <Card className="lg:col-span-2">
          <CardHeader>
            <div className="flex items-center justify-between gap-2">
              <div>
                <CardTitle>Violation & Crawl Trend Across Recent Scans</CardTitle>
                <CardDescription>
                  Historical trajectory of detected barriers alongside pages audited per run.
                </CardDescription>
              </div>
              <Badge variant="outline" className="whitespace-nowrap shrink-0">
                {scans.length} scan{scans.length === 1 ? "" : "s"}
              </Badge>
            </div>
          </CardHeader>
          <CardContent>
            {scanTrendData.length === 0 ? (
              <div className="h-52 flex flex-col items-center justify-center text-center text-[var(--text-secondary)]">
                <Activity className="h-8 w-8 mb-2 opacity-60" />
                <p className="text-sm font-medium">Run a scan to plot multi-run trend telemetry</p>
              </div>
            ) : (
              <div className="h-52 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart data={scanTrendData} margin={{ top: 10, right: 12, left: -20, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="var(--border-graphite)" opacity={0.45} />
                    <XAxis dataKey="name" stroke="var(--text-secondary)" fontSize={11} />
                    <YAxis stroke="var(--text-secondary)" fontSize={11} allowDecimals={false} />
                    <Tooltip content={<EditorialChartTooltip />} />
                    <Area
                      type="monotone"
                      dataKey="violations"
                      name="Violations"
                      stroke="#E11D48"
                      fill="#E11D48"
                      fillOpacity={0.16}
                      strokeWidth={2}
                      isAnimationActive={false}
                    />
                    <Area
                      type="monotone"
                      dataKey="pages"
                      name="Pages Audited"
                      stroke="#10B981"
                      fill="#10B981"
                      fillOpacity={0.2}
                      strokeWidth={2}
                      isAnimationActive={false}
                    />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <div className="flex items-center justify-between">
              <CardTitle>Compliance Posture & Top Rules</CardTitle>
              <span className="text-sm font-mono font-bold text-[var(--accent-primary)]">
                {computedHealthScore !== null ? `${computedHealthScore}/100` : "N/A"}
              </span>
            </div>
            <CardDescription>Most frequent axe-core barrier triggers</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            {computedHealthScore !== null && (
              <div className="space-y-1.5">
                <div className="flex justify-between text-[11px] font-medium">
                  <span className="text-[var(--text-secondary)]">Overall Score Gauge</span>
                  <span className="text-[var(--text-primary)] font-mono tabular-nums">
                    {computedHealthScore}%
                  </span>
                </div>
                <div className="h-2.5 w-full rounded-full bg-[var(--bg-elevated)] overflow-hidden">
                  <div
                    className="h-full rounded-full transition-all duration-500"
                    style={{
                      width: `${computedHealthScore}%`,
                      backgroundColor:
                        computedHealthScore >= 80
                          ? "#10B981"
                          : computedHealthScore >= 50
                          ? "#D97706"
                          : "#E11D48",
                    }}
                  />
                </div>
              </div>
            )}

            {topRules.length === 0 ? (
              <div className="py-6 text-center text-xs text-[var(--text-secondary)]">
                Top failing WCAG rule frequencies will appear after scan execution.
              </div>
            ) : (
              <div className="space-y-2.5 pt-1">
                {topRules.map((item) => (
                  <div key={item.rule} className="space-y-1">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-mono text-[var(--text-primary)] truncate">
                        {item.rule}
                      </span>
                      <span className="font-mono font-semibold text-[var(--accent-primary)] tabular-nums">
                        {item.count}
                      </span>
                    </div>
                    <div className="h-1.5 w-full rounded-full bg-[var(--bg-elevated)] overflow-hidden">
                      <div
                        className="h-full rounded-full bg-[var(--accent-primary)]"
                        style={{ width: `${item.pct}%` }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Recent Scans Activity Section */}
      <Card>
        <CardHeader className="flex flex-row items-center justify-between">
          <div>
            <CardTitle>Recent Audit Scans</CardTitle>
            <CardDescription>
              Execution log of multi-page accessibility crawls and axe evaluations.
            </CardDescription>
          </div>
          <Link to="/app/scans">
            <Button variant="ghost" size="sm" className="gap-1.5 text-xs text-[#38BDF8] hover:text-[#0EA5E9]">
              <span>View All Scans</span>
              <ExternalLink className="h-3.5 w-3.5" />
            </Button>
          </Link>
        </CardHeader>
        <CardContent>
          {scans.length === 0 ? (
            <div className="py-8 text-center text-sm text-[#9CA3AF]">
              No scans executed yet. Launch a scan on a verified project domain.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-[#303741] text-[#9CA3AF] uppercase font-semibold">
                    <th className="pb-3 pr-4 font-semibold">Target URL</th>
                    <th className="pb-3 pr-4 font-semibold">Status</th>
                    <th className="pb-3 pr-4 font-semibold">Pages</th>
                    <th className="pb-3 pr-4 font-semibold">Violations</th>
                    <th className="pb-3 font-semibold">Date</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#303741]">
                  {scans.slice(0, 5).map((scan) => (
                    <tr key={scan.id} className="ag-row-interactive hover:bg-[#252C35]/60 transition-colors">
                      <td className="py-3 font-mono text-[#F3F4F6] font-medium max-w-xs truncate">
                        {scan.target_url}
                      </td>
                      <td className="py-3">
                        <Badge
                          variant={
                            scan.status === "completed"
                              ? "success"
                              : scan.status === "failed" || scan.status === "cancelled"
                              ? "critical"
                              : "primary"
                          }
                          className="capitalize text-[11px]"
                        >
                          {scan.status}
                        </Badge>
                      </td>
                      <td className="py-3 text-[#9CA3AF] font-mono">
                        {scan.pages_succeeded} / {scan.total_pages || scan.config?.max_pages || 1}
                      </td>
                      <td className="py-3 font-semibold font-mono text-[#FB7185]">
                        {scan.total_violations}
                      </td>
                      <td className="py-3 text-[#9CA3AF]">
                        {new Date(scan.created_at).toLocaleDateString()}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Observability Disclaimer Notice Banner */}
      <div className="rounded-xl border border-[#303741] bg-[#171A1F] p-4 shadow-sm">
        <div className="flex items-start gap-3">
          <Shield className="h-5 w-5 text-[#38BDF8] shrink-0 mt-0.5" />
          <div>
            <h2 className="text-xs font-semibold text-[#F3F4F6] uppercase tracking-wider">
              Observability Scope Notice
            </h2>
            <p className="text-xs text-[#9CA3AF] mt-1 leading-relaxed">
              Automated scans report automated accessibility findings detected via axe-core. Automated scans do not certify complete WCAG compliance. Assistive technology testing, manual keyboard navigation, and expert design reviews remain essential for complete conformance.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
