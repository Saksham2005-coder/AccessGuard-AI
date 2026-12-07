import { useMemo, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  AlertCircle,
  BookOpen,
  CheckCircle2,
  ClipboardCheck,
  Clock,
  ExternalLink,
  FileUp,
  History,
  Paperclip,
  Shield,
} from "lucide-react";
import { apiClient, extractApiErrorMessage } from "../api/client";
import { listProjectsApi } from "../api/projects";
import { listProjectScansApi } from "../api/scans";
import {
  getManualAuditChecklistApi,
  ManualAuditItem,
  ManualAuditStatus,
  submitManualReviewApi,
  uploadManualEvidenceApi,
} from "../api/manualAudits";
import { Badge } from "../components/ui/Badge";
import { Button } from "../components/ui/Button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "../components/ui/Card";
import { EmptyState } from "../components/ui/EmptyState";
import { Skeleton } from "../components/ui/Skeleton";

const STATUS_META: Record<
  ManualAuditStatus,
  { label: string; variant: "default" | "warning" | "success" | "critical" | "secondary" }
> = {
  not_started: { label: "Not started", variant: "secondary" },
  needs_review: { label: "Needs review", variant: "warning" },
  passed: { label: "Passed", variant: "success" },
  failed: { label: "Failed", variant: "critical" },
  not_applicable: { label: "Not applicable", variant: "default" },
};

const CATEGORY_LABELS: Record<string, string> = {
  keyboard: "Keyboard Accessibility",
  screen_reader: "Screen-Reader Review Guidance",
  content_context: "Content & Context Review",
};

export function ManualAuditPage() {
  const [searchParams] = useSearchParams();
  const queryClient = useQueryClient();

  const [selectedProjectId, setSelectedProjectId] = useState<string>(
    searchParams.get("project_id") || ""
  );
  const [selectedScanId, setSelectedScanId] = useState<string>("");
  const [categoryFilter, setCategoryFilter] = useState<string>("");
  const [statusFilter, setStatusFilter] = useState<string>("");
  const [activeItemId, setActiveItemId] = useState<string | null>(null);

  const [draftReviews, setDraftReviews] = useState<
    Record<string, { status: ManualAuditStatus; notes: string }>
  >({});
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  const { data: projectsData, isLoading: loadingProjects } = useQuery({
    queryKey: ["projects"],
    queryFn: listProjectsApi,
  });

  const projects = useMemo(() => projectsData?.items || [], [projectsData?.items]);
  const activeProjectId = selectedProjectId || projects[0]?.id || "";

  const { data: scansData } = useQuery({
    queryKey: ["scans", activeProjectId],
    queryFn: () => listProjectScansApi(activeProjectId),
    enabled: Boolean(activeProjectId),
  });
  const scans = useMemo(() => scansData?.items || [], [scansData?.items]);

  const {
    data: checklist,
    isLoading: loadingChecklist,
    isError: checklistError,
  } = useQuery({
    queryKey: ["manualAudit", activeProjectId, selectedScanId, categoryFilter, statusFilter],
    queryFn: () =>
      getManualAuditChecklistApi({
        project_id: activeProjectId,
        scan_id: selectedScanId || undefined,
        category: categoryFilter || undefined,
        status_filter: statusFilter || undefined,
      }),
    enabled: Boolean(activeProjectId),
  });

  const items = useMemo(() => checklist?.items || [], [checklist?.items]);
  const activeItem: ManualAuditItem | null = useMemo(
    () => items.find((i) => i.id === activeItemId) || items[0] || null,
    [items, activeItemId]
  );

  const activeDraft = activeItem ? draftReviews[activeItem.id] : undefined;
  const reviewStatus: ManualAuditStatus = activeDraft?.status ?? activeItem?.status ?? "not_started";
  const reviewNotes: string = activeDraft?.notes ?? activeItem?.reviewer_notes ?? "";

  const updateActiveDraft = (patch: Partial<{ status: ManualAuditStatus; notes: string }>) => {
    if (!activeItem) return;
    setDraftReviews((prev) => ({
      ...prev,
      [activeItem.id]: {
        status: patch.status ?? prev[activeItem.id]?.status ?? activeItem.status,
        notes: patch.notes ?? prev[activeItem.id]?.notes ?? activeItem.reviewer_notes ?? "",
      },
    }));
  };

  const saveReviewMutation = useMutation({
    mutationFn: () =>
      submitManualReviewApi({
        project_id: activeProjectId,
        item_id: activeItem!.id,
        status: reviewStatus,
        notes: reviewNotes,
        scan_id: selectedScanId || undefined,
      }),
    onSuccess: (updated) => {
      setDraftReviews((prev) => {
        const next = { ...prev };
        delete next[updated.id];
        return next;
      });
      setStatusMessage(`Saved manual evaluation for "${updated.title}" as "${STATUS_META[updated.status]?.label || updated.status}".`);
      setActionError(null);
      queryClient.invalidateQueries({ queryKey: ["manualAudit", activeProjectId] });
    },
    onError: (err) => {
      setStatusMessage(null);
      setActionError(extractApiErrorMessage(err, "Failed to save manual audit decision."));
    },
  });

  const uploadEvidenceMutation = useMutation({
    mutationFn: (file: File) =>
      uploadManualEvidenceApi({
        project_id: activeProjectId,
        item_id: activeItem!.id,
        file,
      }),
    onSuccess: (uploaded) => {
      setStatusMessage(`Uploaded supporting evidence "${uploaded.filename}".`);
      setActionError(null);
      queryClient.invalidateQueries({ queryKey: ["manualAudit", activeProjectId] });
    },
    onError: (err) => {
      setStatusMessage(null);
      setActionError(extractApiErrorMessage(err, "Failed to upload evidence file."));
    },
  });

  const handleOpenEvidence = async (downloadUrl: string, filename: string) => {
    try {
      const apiPath = downloadUrl.replace(/^\/api\/v1/, "");
      const res = await apiClient.get(apiPath, { responseType: "blob" });
      const blobUrl = URL.createObjectURL(res.data);
      const a = document.createElement("a");
      a.href = blobUrl;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(blobUrl), 1000);
    } catch (err) {
      setActionError(extractApiErrorMessage(err, "Unable to download evidence file."));
    }
  };

  return (
    <div className="space-y-6">
      {/* Header & Project/Scan Selector */}
      <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4 border-b border-[var(--border-graphite)] pb-5">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-[var(--text-primary)]">
            Guided Manual Accessibility Audit
          </h1>
          <p className="text-sm text-[var(--text-secondary)] mt-1">
            Structured human verification for keyboard operability, screen-reader semantics, and content clarity that automated scanners cannot establish.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {projects.length > 0 && (
            <select
              value={activeProjectId}
              onChange={(e) => {
                setSelectedProjectId(e.target.value);
                setSelectedScanId("");
                setActiveItemId(null);
              }}
              aria-label="Select project for manual audit"
              className="h-9 rounded-lg border border-[var(--border-graphite)] bg-[var(--bg-input)] px-3 text-xs font-medium text-[var(--text-primary)] focus:outline-none focus:ring-2 focus:ring-[var(--accent-primary)]"
            >
              {projects.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name} ({p.base_domain})
                </option>
              ))}
            </select>
          )}

          {scans.length > 0 && (
            <select
              value={selectedScanId}
              onChange={(e) => setSelectedScanId(e.target.value)}
              aria-label="Filter manual audit by scan"
              className="h-9 rounded-lg border border-[var(--border-graphite)] bg-[var(--bg-input)] px-3 text-xs font-medium text-[var(--text-primary)] focus:outline-none focus:ring-2 focus:ring-[var(--accent-primary)]"
            >
              <option value="">All Project Scans</option>
              {scans.map((s) => (
                <option key={s.id} value={s.id}>
                  Scan {s.id.slice(0, 8)} — {new Date(s.created_at).toLocaleDateString()}
                </option>
              ))}
            </select>
          )}
        </div>
      </div>

      {/* Distinct Evidence Boundary Notice */}
      <div className="rounded-xl border border-[var(--border-graphite)] bg-[var(--bg-sidebar)] p-4 text-xs flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-start gap-3">
          <Shield className="h-5 w-5 text-[var(--accent-primary)] shrink-0 mt-0.5" />
          <div>
            <span className="font-semibold text-[var(--text-primary)] uppercase tracking-wider text-[11px]">
              Human Evaluation Complement Boundary
            </span>
            <p className="text-[var(--text-secondary)] mt-0.5 leading-relaxed">
              <strong>Manual review items</strong> and <strong>human-verified results</strong> remain strictly separate from{" "}
              <strong>automated axe-core violations</strong> and <strong>automated incomplete checks</strong>. Linked incomplete checks never auto-mark manual items as passed.
            </p>
          </div>
        </div>
        {checklist && checklist.automated_incomplete_count > 0 && (
          <Badge variant="warning" className="shrink-0">
            {checklist.automated_incomplete_count} Automated Incomplete Check
            {checklist.automated_incomplete_count === 1 ? "" : "s"} Linked
          </Badge>
        )}
      </div>

      {/* Category Completion Counts (Zero fabricated percentages) */}
      {checklist && (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {checklist.category_summaries.map((cat) => (
            <Card key={cat.category} className="p-4 space-y-2">
              <div className="flex items-center justify-between">
                <h2 className="text-sm font-semibold text-[var(--text-primary)]">{cat.label}</h2>
                <span className="font-mono text-xs font-bold text-[var(--accent-primary)] tabular-nums">
                  {cat.reviewed_count} / {cat.total} reviewed
                </span>
              </div>
              <div className="flex flex-wrap gap-2 text-[11px] font-mono">
                <span className="text-[var(--accent-primary)] font-medium">Passed: {cat.passed}</span>
                <span className="text-[#FB7185] [[data-theme=light]_&]:text-rose-700 font-medium">Failed: {cat.failed}</span>
                <span className="text-[var(--accent-secondary)] font-medium">Needs review: {cat.needs_review}</span>
                <span className="text-[var(--text-secondary)]">Pending: {cat.not_started}</span>
              </div>
            </Card>
          ))}
        </div>
      )}

      {!loadingProjects && projects.length === 0 && (
        <EmptyState
          icon={ClipboardCheck}
          title="No Projects Available"
          description="Create a verified project first to initialize its Guided Manual Accessibility Audit checklist."
          action={
            <Link to="/app/projects">
              <Button variant="default">Go to Projects</Button>
            </Link>
          }
        />
      )}

      {loadingChecklist && activeProjectId && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6" aria-busy="true">
          <div className="lg:col-span-5 space-y-3">
            {[1, 2, 3, 4].map((i) => (
              <Skeleton key={i} className="h-20 w-full rounded-xl" />
            ))}
          </div>
          <div className="lg:col-span-7">
            <Skeleton className="h-96 w-full rounded-xl" />
          </div>
        </div>
      )}

      {checklistError && (
        <div
          role="alert"
          className="rounded-xl border border-rose-500/30 bg-rose-500/10 p-4 text-xs text-[#FB7185]"
        >
          Unable to load manual audit checklist for the selected project.
        </div>
      )}

      {/* Main Split Checklist + Workbench */}
      {!loadingChecklist && !checklistError && checklist && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Left Column: Filterable Checklist */}
          <div className="lg:col-span-5 space-y-3">
            <div className="flex flex-wrap items-center gap-2">
              <select
                value={categoryFilter}
                onChange={(e) => setCategoryFilter(e.target.value)}
                aria-label="Filter manual audit items by category"
                className="h-9 flex-1 min-w-[140px] rounded-lg border border-[var(--border-graphite)] bg-[var(--bg-input)] px-3 text-xs font-medium text-[var(--text-primary)] focus:outline-none focus:ring-2 focus:ring-[var(--accent-primary)]"
              >
                <option value="">All Categories</option>
                <option value="keyboard">Keyboard Accessibility</option>
                <option value="screen_reader">Screen-Reader Guidance</option>
                <option value="content_context">Content & Context</option>
              </select>

              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
                aria-label="Filter manual audit items by status"
                className="h-9 flex-1 min-w-[140px] rounded-lg border border-[var(--border-graphite)] bg-[var(--bg-input)] px-3 text-xs font-medium text-[var(--text-primary)] focus:outline-none focus:ring-2 focus:ring-[var(--accent-primary)]"
              >
                <option value="">All Statuses</option>
                <option value="incomplete_or_failed">Needs Action (Incomplete & Failed)</option>
                <option value="not_started">Not started</option>
                <option value="needs_review">Needs review</option>
                <option value="passed">Passed</option>
                <option value="failed">Failed</option>
                <option value="not_applicable">Not applicable</option>
              </select>
            </div>

            {items.length === 0 ? (
              <Card className="p-6 text-center text-xs text-[var(--text-secondary)]">
                No manual audit checklist items match the active filters.
              </Card>
            ) : (
              <div className="space-y-2 max-h-[70vh] overflow-y-auto pr-1">
                {items.map((item) => {
                  const isSelected = activeItem?.id === item.id;
                  const meta = STATUS_META[item.status] || STATUS_META.not_started;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => {
                        setActiveItemId(item.id);
                        setStatusMessage(null);
                        setActionError(null);
                      }}
                      className={`w-full text-left p-3.5 rounded-xl border transition-all cursor-pointer space-y-1.5 ${
                        isSelected
                          ? "bg-[var(--accent-soft)] border-[var(--accent-primary)] shadow-xs"
                          : "bg-[var(--bg-card)] border-[var(--border-graphite)] hover:border-[var(--accent-primary)]/40"
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <span className="text-xs font-semibold text-[var(--text-primary)] leading-snug">
                          {item.title}
                        </span>
                        <Badge variant={meta.variant} className="shrink-0 text-[10px]">
                          {meta.label}
                        </Badge>
                      </div>
                      <div className="flex flex-wrap items-center gap-2 text-[11px] text-[var(--text-secondary)]">
                        <span className="font-mono text-[var(--accent-primary)]">
                          WCAG {item.wcag_criterion}
                        </span>
                        <span>•</span>
                        <span>{CATEGORY_LABELS[item.category] || item.category}</span>
                        {item.linked_incomplete_findings.length > 0 && (
                          <>
                            <span>•</span>
                            <span className="text-[var(--accent-secondary)] font-medium">
                              {item.linked_incomplete_findings.length} incomplete check linked
                            </span>
                          </>
                        )}
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {/* Right Column: Active Review Workbench */}
          <div className="lg:col-span-7">
            {activeItem ? (
              <Card className="p-5 sm:p-6 space-y-5">
                <CardHeader className="p-0 pb-4 border-b border-[var(--border-graphite)]">
                  <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <Badge variant="primary" className="font-mono text-[11px]">
                        WCAG {activeItem.wcag_criterion} — {activeItem.wcag_title}
                      </Badge>
                      <Badge variant="outline" className="text-[11px]">
                        Manual Review Item
                      </Badge>
                    </div>
                    <Badge variant={STATUS_META[activeItem.status]?.variant || "default"}>
                      {STATUS_META[activeItem.status]?.label || activeItem.status}
                    </Badge>
                  </div>
                  <CardTitle className="text-lg font-bold text-[var(--text-primary)]">
                    {activeItem.title}
                  </CardTitle>
                  <CardDescription className="text-xs text-[var(--text-secondary)] mt-1 leading-relaxed">
                    {activeItem.description}
                  </CardDescription>
                </CardHeader>

                <CardContent className="p-0 space-y-5 text-xs">
                  {statusMessage && (
                    <div
                      role="status"
                      className="rounded-lg border border-emerald-500/30 bg-emerald-500/10 p-3 text-emerald-400 flex items-center gap-2"
                    >
                      <CheckCircle2 className="h-4 w-4 shrink-0" />
                      <span>{statusMessage}</span>
                    </div>
                  )}

                  {actionError && (
                    <div
                      role="alert"
                      className="rounded-lg border border-rose-500/30 bg-rose-500/10 p-3 text-[#FB7185] flex items-center gap-2"
                    >
                      <AlertCircle className="h-4 w-4 shrink-0" />
                      <span>{actionError}</span>
                    </div>
                  )}

                  {/* Step-by-Step Testing Guidance */}
                  <div className="p-3.5 rounded-xl border border-[var(--border-graphite)] bg-[var(--bg-elevated)]/60 space-y-1.5">
                    <div className="font-semibold uppercase tracking-wider text-[11px] text-[var(--text-primary)]">
                      Human Evaluation Instructions
                    </div>
                    <p className="text-[var(--text-secondary)] leading-relaxed">
                      {activeItem.instructions}
                    </p>
                  </div>

                  {/* Linked Automated Incomplete Checks */}
                  {activeItem.linked_incomplete_findings.length > 0 && (
                    <div className="p-3.5 rounded-xl border border-amber-500/30 bg-amber-500/10 space-y-2">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-semibold text-amber-400 uppercase tracking-wider text-[11px]">
                          Linked Automated Incomplete Checks ({activeItem.linked_incomplete_findings.length})
                        </span>
                        <Badge variant="warning" className="text-[10px]">
                          Automated Incomplete — Requires Human Decision
                        </Badge>
                      </div>
                      <ul className="space-y-1.5">
                        {activeItem.linked_incomplete_findings.map((lf) => (
                          <li
                            key={lf.finding_id}
                            className="p-2 rounded-lg bg-[var(--bg-card)] border border-[var(--border-graphite)] flex flex-wrap items-center justify-between gap-2"
                          >
                            <div className="min-w-0">
                              <span className="font-mono font-semibold text-[var(--text-primary)]">
                                {lf.axe_rule_id}
                              </span>
                              <span className="text-[var(--text-secondary)] ml-2">
                                {lf.description}
                              </span>
                            </div>
                            <Link
                              to={`/app/findings?finding_id=${lf.finding_id}`}
                              className="text-[var(--accent-primary)] hover:underline font-medium shrink-0"
                            >
                              Inspect Finding
                            </Link>
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}

                  {/* Official Grounded WCAG References */}
                  {activeItem.wcag_guidance.length > 0 && (
                    <div className="space-y-2">
                      <div className="flex items-center gap-1.5 font-semibold uppercase tracking-wider text-[11px] text-[var(--text-secondary)]">
                        <BookOpen className="h-3.5 w-3.5 text-[var(--accent-primary)]" />
                        <span>Official WCAG Guidance References</span>
                      </div>
                      {activeItem.wcag_guidance.map((g, idx) => (
                        <div
                          key={idx}
                          className="p-3 rounded-xl border border-[var(--border-graphite)] bg-[var(--bg-sidebar)] space-y-1"
                        >
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <span className="font-semibold text-[var(--text-primary)]">
                              {g.title}
                            </span>
                            <a
                              href={g.source_url}
                              target="_blank"
                              rel="noreferrer"
                              className="inline-flex items-center gap-1 text-[var(--accent-primary)] hover:underline"
                            >
                              <span>{g.source_title}</span>
                              <ExternalLink className="h-3 w-3" />
                            </a>
                          </div>
                          <p className="text-[var(--text-secondary)] leading-relaxed">{g.excerpt}</p>
                        </div>
                      ))}
                    </div>
                  )}

                  {/* Review Form */}
                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      saveReviewMutation.mutate();
                    }}
                    className="space-y-4 pt-2 border-t border-[var(--border-graphite)]"
                  >
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <div>
                        <label
                          htmlFor="manual-review-status"
                          className="block text-xs font-semibold text-[var(--text-primary)] uppercase tracking-wider mb-1.5"
                        >
                          Human-Verified Conclusion
                        </label>
                        <select
                          id="manual-review-status"
                          value={reviewStatus}
                          onChange={(e) =>
                            updateActiveDraft({ status: e.target.value as ManualAuditStatus })
                          }
                          className="h-9 w-full rounded-lg border border-[var(--border-graphite)] bg-[var(--bg-input)] px-3 text-xs font-medium text-[var(--text-primary)] focus:outline-none focus:ring-2 focus:ring-[var(--accent-primary)]"
                        >
                          <option value="not_started">Not started</option>
                          <option value="needs_review">Needs review</option>
                          <option value="passed">Passed (Human Verified)</option>
                          <option value="failed">Failed (Barrier Confirmed)</option>
                          <option value="not_applicable">Not applicable</option>
                        </select>
                      </div>

                      <div>
                        <label
                          htmlFor="manual-evidence-upload"
                          className="block text-xs font-semibold text-[var(--text-primary)] uppercase tracking-wider mb-1.5"
                        >
                          Attach Supporting Evidence
                        </label>
                        <label
                          htmlFor="manual-evidence-upload"
                          className="h-9 px-3 rounded-lg border border-dashed border-[var(--border-graphite)] bg-[var(--bg-input)] hover:border-[var(--accent-primary)] flex items-center justify-center gap-2 text-xs text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer transition-colors"
                        >
                          <FileUp className="h-3.5 w-3.5 text-[var(--accent-primary)]" />
                          <span>
                            {uploadEvidenceMutation.isPending
                              ? "Uploading..."
                              : "Upload PNG, JPG, WEBP, TXT or JSON"}
                          </span>
                          <input
                            id="manual-evidence-upload"
                            type="file"
                            accept=".png,.jpg,.jpeg,.webp,.txt,.json"
                            className="sr-only"
                            onChange={(e) => {
                              const file = e.target.files?.[0];
                              if (file) {
                                uploadEvidenceMutation.mutate(file);
                                e.target.value = "";
                              }
                            }}
                          />
                        </label>
                      </div>
                    </div>

                    <div>
                      <label
                        htmlFor="manual-review-notes"
                        className="block text-xs font-semibold text-[var(--text-primary)] uppercase tracking-wider mb-1.5"
                      >
                        Reviewer Notes & Observations
                      </label>
                      <textarea
                        id="manual-review-notes"
                        rows={3}
                        value={reviewNotes}
                        onChange={(e) => updateActiveDraft({ notes: e.target.value })}
                        placeholder="Record observed keyboard focus behavior, screen reader announcement verbatim, or contextual rationale..."
                        className="w-full rounded-lg border border-[var(--border-graphite)] bg-[var(--bg-input)] p-3 text-xs text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none focus:ring-2 focus:ring-[var(--accent-primary)]"
                      />
                    </div>

                    <div className="flex justify-end">
                      <Button
                        type="submit"
                        variant="default"
                        size="sm"
                        isLoading={saveReviewMutation.isPending}
                      >
                        Save Review Decision
                      </Button>
                    </div>
                  </form>

                  {/* Attached Evidence Files */}
                  {activeItem.evidence_files.length > 0 && (
                    <div className="space-y-2 pt-2 border-t border-[var(--border-graphite)]">
                      <div className="flex items-center gap-1.5 font-semibold uppercase tracking-wider text-[11px] text-[var(--text-secondary)]">
                        <Paperclip className="h-3.5 w-3.5 text-[var(--accent-primary)]" />
                        <span>Uploaded Evidence Artifacts ({activeItem.evidence_files.length})</span>
                      </div>
                      <div className="flex flex-wrap gap-2">
                        {activeItem.evidence_files.map((ev) => (
                          <button
                            key={ev.id}
                            type="button"
                            onClick={() => handleOpenEvidence(ev.download_url, ev.filename)}
                            className="inline-flex items-center gap-2 px-3 py-1.5 rounded-lg border border-[var(--border-graphite)] bg-[var(--bg-sidebar)] hover:border-[var(--accent-primary)] text-xs text-[var(--text-primary)] cursor-pointer transition-colors"
                          >
                            <Paperclip className="h-3 w-3 text-[var(--accent-primary)]" />
                            <span className="font-mono">{ev.filename}</span>
                            <span className="text-[10px] text-[var(--text-secondary)]">
                              ({Math.max(1, Math.round(ev.byte_size / 1024))} KB)
                            </span>
                          </button>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* Preserved Chronological Review History */}
                  <div className="space-y-2 pt-2 border-t border-[var(--border-graphite)]">
                    <div className="flex items-center gap-1.5 font-semibold uppercase tracking-wider text-[11px] text-[var(--text-secondary)]">
                      <History className="h-3.5 w-3.5 text-[var(--accent-primary)]" />
                      <span>Audit Decision History ({activeItem.revisions.length})</span>
                    </div>
                    {activeItem.revisions.length === 0 ? (
                      <div className="text-xs text-[var(--text-secondary)] flex items-center gap-1.5 py-2">
                        <Clock className="h-3.5 w-3.5" />
                        <span>No reviewer decisions saved for this check yet.</span>
                      </div>
                    ) : (
                      <div className="space-y-2 max-h-56 overflow-y-auto pr-1">
                        {activeItem.revisions.map((rev) => (
                          <div
                            key={rev.id}
                            className="p-3 rounded-lg border border-[var(--border-graphite)] bg-[var(--bg-sidebar)] space-y-1"
                          >
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <div className="flex items-center gap-2">
                                <Badge variant={STATUS_META[rev.new_status as ManualAuditStatus]?.variant || "default"}>
                                  {STATUS_META[rev.new_status as ManualAuditStatus]?.label || rev.new_status}
                                </Badge>
                                <span className="font-mono text-[11px] text-[var(--text-primary)]">
                                  {rev.reviewer_email}
                                </span>
                              </div>
                              <span className="text-[11px] text-[var(--text-secondary)] tabular-nums">
                                {new Date(rev.created_at).toLocaleString()}
                              </span>
                            </div>
                            {rev.notes && (
                              <p className="text-[var(--text-secondary)] leading-relaxed pt-0.5">
                                {rev.notes}
                              </p>
                            )}
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </CardContent>
              </Card>
            ) : (
              <Card className="p-8 text-center text-xs text-[var(--text-secondary)]">
                Select a checklist item on the left to inspect its guidance and record a manual review decision.
              </Card>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
