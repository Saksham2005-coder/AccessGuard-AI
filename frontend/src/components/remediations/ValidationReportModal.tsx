import { useState } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  HelpCircle,
  History,
  Shield,
  Sparkles,
  UserCheck,
  XCircle,
} from "lucide-react";
import { Remediation, ValidationResult } from "../../api/remediations";
import { Badge } from "../ui/Badge";
import { Button } from "../ui/Button";
import { Dialog } from "../ui/Dialog";

export interface ValidationReportModalProps {
  remediation: Remediation | null;
  isOpen: boolean;
  onClose: () => void;
  onRerunValidation?: (remediationId: string) => void;
  isRerunning?: boolean;
}

function resolveOutcome(vr: ValidationResult): "PASSED" | "FAILED" | "INCONCLUSIVE" {
  const raw = (vr.outcome || (vr.passed ? "PASSED" : "FAILED")).toUpperCase();
  if (raw === "PASSED" || raw === "INCONCLUSIVE" || raw === "FAILED") {
    return raw;
  }
  return vr.passed ? "PASSED" : "FAILED";
}

function getOutcomeBadge(outcome: "PASSED" | "FAILED" | "INCONCLUSIVE") {
  if (outcome === "PASSED") {
    return {
      variant: "success" as const,
      label: "PASSED (Isolated Snapshot)",
      Icon: CheckCircle2,
    };
  }
  if (outcome === "INCONCLUSIVE") {
    return {
      variant: "warning" as const,
      label: "INCONCLUSIVE",
      Icon: HelpCircle,
    };
  }
  return {
    variant: "critical" as const,
    label: "FAILED",
    Icon: XCircle,
  };
}

export function ValidationReportModal({
  remediation,
  isOpen,
  onClose,
  onRerunValidation,
  isRerunning = false,
}: ValidationReportModalProps) {
  const [selectedIndex, setSelectedIndex] = useState<number>(0);

  if (!remediation) return null;

  const history = remediation.validation_results || [];
  const safeIndex = selectedIndex < history.length ? selectedIndex : 0;
  const activeResult = history[safeIndex] || null;
  const latestApproval = remediation.approvals?.[0] || null;
  const isApprovedOrValidated = [
    "approved",
    "validated",
    "validation_failed",
    "validation_inconclusive",
  ].includes(remediation.status);

  const outcome = activeResult ? resolveOutcome(activeResult) : null;
  const outcomeMeta = outcome ? getOutcomeBadge(outcome) : null;

  const beforeHtml = activeResult?.before_html || remediation.before_snippet || "";
  const afterHtml = activeResult?.after_html || remediation.after_snippet || "";
  const envDetails = (activeResult?.environment_details || {}) as Record<string, unknown>;

  return (
    <Dialog
      isOpen={isOpen}
      onClose={onClose}
      title="Isolated Snapshot Validation Report & History"
      description="Verification telemetry within an isolated HTML fixture — kept distinct from live website accessibility guarantees."
      className="max-w-4xl"
    >
      <div className="space-y-5 pt-2 text-xs">
        {/* Provenance Stage Distinction Strip */}
        <div className="grid grid-cols-1 sm:grid-cols-4 gap-2.5">
          <div className="p-3 rounded-xl border border-[var(--border-graphite)] bg-[var(--bg-sidebar)] space-y-1">
            <div className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider text-[var(--text-secondary)]">
              <Sparkles className="h-3.5 w-3.5 text-amber-500" />
              <span>1. AI Suggestion</span>
            </div>
            <div className="font-mono text-[11px] text-[var(--text-primary)] truncate">
              {remediation.model_provider || "llm"} / {remediation.patch_format}
            </div>
          </div>

          <div className="p-3 rounded-xl border border-[var(--border-graphite)] bg-[var(--bg-sidebar)] space-y-1">
            <div className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider text-[var(--text-secondary)]">
              <UserCheck className="h-3.5 w-3.5 text-[var(--accent-primary)]" />
              <span>2. Human Approval</span>
            </div>
            <div className="font-semibold text-[11px] text-[var(--text-primary)] capitalize">
              {latestApproval ? latestApproval.decision : "Awaiting reviewer decision"}
            </div>
          </div>

          <div className="p-3 rounded-xl border border-[var(--border-graphite)] bg-[var(--bg-sidebar)] space-y-1">
            <div className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider text-[var(--text-secondary)]">
              <Shield className="h-3.5 w-3.5 text-[var(--accent-primary)]" />
              <span>3. Snapshot Sandbox</span>
            </div>
            <div className="font-mono text-[11px] text-[var(--text-primary)]">
              {String(envDetails.network_egress || "aborted") === "aborted"
                ? "Network Egress Blocked"
                : String(envDetails.network_egress)}
            </div>
          </div>

          <div className="p-3 rounded-xl border border-[var(--border-graphite)] bg-[var(--bg-sidebar)] space-y-1">
            <div className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider text-[var(--text-secondary)]">
              <Clock className="h-3.5 w-3.5 text-[var(--accent-primary)]" />
              <span>4. Tested Scope Result</span>
            </div>
            {outcomeMeta ? (
              <Badge variant={outcomeMeta.variant} className="text-[10px]">
                {outcomeMeta.label}
              </Badge>
            ) : (
              <span className="text-[11px] text-[var(--text-secondary)]">Not validated yet</span>
            )}
          </div>
        </div>

        {/* Tested-Scope Disclaimer */}
        <div className="p-3 rounded-xl border border-amber-500/30 bg-amber-500/10 text-[var(--text-primary)] flex items-start gap-2.5">
          <AlertTriangle className="h-4 w-4 text-amber-500 shrink-0 mt-0.5" />
          <p className="leading-relaxed">
            <strong>Isolated Tested Scope Notice:</strong> Snapshot validation evaluates only the
            sanitized HTML fixture using allowlisted attributes. A passing result confirms the
            targeted rule cleared inside this fixture and never guarantees the full live production
            website is accessible.
          </p>
        </div>

        {/* History Attempt Selector */}
        {history.length > 0 && (
          <div className="space-y-2">
            <div className="flex items-center gap-1.5 font-semibold uppercase tracking-wider text-[11px] text-[var(--text-secondary)]">
              <History className="h-3.5 w-3.5 text-[var(--accent-primary)]" />
              <span>Validation Attempts History ({history.length})</span>
            </div>
            <div className="flex flex-wrap gap-2">
              {history.map((vr, idx) => {
                const vrOutcome = resolveOutcome(vr);
                const meta = getOutcomeBadge(vrOutcome);
                const isSelected = safeIndex === idx;
                return (
                  <button
                    key={vr.id}
                    type="button"
                    onClick={() => setSelectedIndex(idx)}
                    className={`inline-flex items-center gap-2 px-3 py-1.5 rounded-lg border text-xs transition-colors cursor-pointer ${
                      isSelected
                        ? "bg-[var(--accent-soft)] border-[var(--accent-primary)] text-[var(--text-primary)] font-semibold"
                        : "bg-[var(--bg-card)] border-[var(--border-graphite)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                    }`}
                  >
                    <span>Attempt #{history.length - idx}</span>
                    <Badge variant={meta.variant} className="text-[10px]">
                      {vrOutcome}
                    </Badge>
                    <span className="font-mono text-[10px]">
                      {new Date(vr.created_at).toLocaleTimeString()}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* Active Attempt Detail */}
        {activeResult ? (
          <div className="space-y-4">
            <div className="p-4 rounded-xl border border-[var(--border-graphite)] bg-[var(--bg-card)] space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  {outcomeMeta && (
                    <Badge variant={outcomeMeta.variant} className="gap-1">
                      <outcomeMeta.Icon className="h-3.5 w-3.5" />
                      <span>{outcomeMeta.label}</span>
                    </Badge>
                  )}
                  <Badge variant="outline" className="font-mono text-[11px]">
                    Targeted Rule:{" "}
                    {activeResult.targeted_rule_status ||
                      (activeResult.original_rule_resolved ? "resolved" : "persists")}
                  </Badge>
                  {activeResult.patch_version && (
                    <Badge variant="outline" className="font-mono text-[11px]">
                      Patch #{activeResult.patch_version}
                    </Badge>
                  )}
                </div>
                <span className="text-[11px] text-[var(--text-secondary)] tabular-nums">
                  {new Date(activeResult.created_at).toLocaleString()}
                </span>
              </div>

              <p className="text-[var(--text-primary)] leading-relaxed">
                {activeResult.reason_summary ||
                  String((activeResult.details || {}).label || "Validation complete.")}
              </p>

              {activeResult.inconclusive_reason && (
                <div className="p-2.5 rounded-lg border border-amber-500/30 bg-amber-500/10 text-amber-400 font-mono text-[11px]">
                  Inconclusive Classification: {activeResult.inconclusive_reason}
                </div>
              )}

              <div className="flex flex-wrap gap-4 text-[11px] font-mono text-[var(--text-secondary)] pt-1">
                <span>Mode: {activeResult.validation_mode}</span>
                {Boolean(envDetails.axe_version) && (
                  <span>Engine: axe-core {String(envDetails.axe_version)}</span>
                )}
                {envDetails.duration_ms !== undefined && (
                  <span>Duration: {String(envDetails.duration_ms)} ms</span>
                )}
              </div>
            </div>

            {/* Regressions / Newly Introduced Violations */}
            <div className="space-y-1.5">
              <span className="font-semibold uppercase tracking-wider text-[11px] text-[var(--text-secondary)] block">
                Newly Introduced / Remaining Non-Target Violations ({activeResult.new_violations.length})
              </span>
              {activeResult.new_violations.length === 0 ? (
                <div className="p-3 rounded-lg border border-emerald-500/25 bg-emerald-500/10 text-emerald-400 text-xs">
                  Zero newly introduced accessibility violations detected in the tested snapshot.
                </div>
              ) : (
                <div className="space-y-1.5">
                  {activeResult.new_violations.map((nv, idx) => (
                    <div
                      key={idx}
                      className="p-3 rounded-lg border border-rose-500/30 bg-rose-500/10 text-xs flex flex-wrap items-center justify-between gap-2"
                    >
                      <div>
                        <span className="font-mono font-bold text-[#FB7185]">
                          {String(nv.rule_id || "violation")}
                        </span>
                        <span className="text-[var(--text-primary)] ml-2">
                          {String(nv.description || "")}
                        </span>
                      </div>
                      {Boolean(nv.primary_selector) && (
                        <code className="font-mono text-[11px] text-[var(--text-secondary)]">
                          {String(nv.primary_selector)}
                        </code>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Escaped Original & Updated HTML Evidence */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              <div className="space-y-1">
                <span className="font-semibold uppercase tracking-wider text-[11px] text-[var(--text-secondary)] block">
                  Original HTML Snapshot
                </span>
                <pre className="p-3 rounded-lg border border-[var(--border-graphite)] bg-[var(--bg-input)] font-mono text-[11px] text-[var(--text-secondary)] overflow-x-auto whitespace-pre-wrap break-all max-h-48">
                  <code>{beforeHtml || "Not available"}</code>
                </pre>
              </div>
              <div className="space-y-1">
                <span className="font-semibold uppercase tracking-wider text-[11px] text-[var(--text-secondary)] block">
                  Updated Patched HTML
                </span>
                <pre className="p-3 rounded-lg border border-[var(--accent-primary)]/30 bg-[var(--bg-input)] font-mono text-[11px] text-[var(--accent-primary)] overflow-x-auto whitespace-pre-wrap break-all max-h-48">
                  <code>{afterHtml || "No patched HTML generated"}</code>
                </pre>
              </div>
            </div>

            {/* Reviewer Approval Audit Note */}
            {latestApproval && (
              <div className="p-3 rounded-xl border border-[var(--border-graphite)] bg-[var(--bg-sidebar)] space-y-1">
                <span className="font-semibold uppercase tracking-wider text-[10px] text-[var(--text-secondary)] block">
                  Reviewer Decision Record
                </span>
                <div className="text-[var(--text-primary)]">
                  Decision:{" "}
                  <strong className="capitalize">{latestApproval.decision}</strong>{" "}
                  on {new Date(latestApproval.created_at).toLocaleString()}
                </div>
                {latestApproval.comments && (
                  <p className="text-[var(--text-secondary)]">
                    Notes: {latestApproval.comments}
                  </p>
                )}
              </div>
            )}
          </div>
        ) : (
          <div className="p-6 rounded-xl border border-dashed border-[var(--border-graphite)] text-center text-[var(--text-secondary)]">
            No snapshot validation runs have been executed yet. Human approval is mandatory before
            running snapshot validation.
          </div>
        )}

        <div className="flex items-center justify-between pt-3 border-t border-[var(--border-graphite)]">
          <Button type="button" variant="outline" size="sm" onClick={onClose}>
            Close Report
          </Button>
          {isApprovedOrValidated && onRerunValidation && (
            <Button
              type="button"
              variant="default"
              size="sm"
              isLoading={isRerunning}
              onClick={() => onRerunValidation(remediation.id)}
            >
              Re-Run Snapshot Validation
            </Button>
          )}
        </div>
      </div>
    </Dialog>
  );
}
