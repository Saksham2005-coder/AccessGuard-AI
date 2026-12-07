import { useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  AlertCircle,
  Check,
  Code,
  Copy,
  ExternalLink,
  Sparkles,
} from "lucide-react";
import { Dialog } from "../ui/Dialog";
import { Button } from "../ui/Button";
import { Badge } from "../ui/Badge";
import { FindingDetail } from "../../api/findings";
import { generateRemediationApi } from "../../api/remediations";
import { extractApiErrorMessage } from "../../api/client";

export interface FindingDetailDrawerProps {
  finding: FindingDetail | null;
  isOpen: boolean;
  onClose: () => void;
  onRequestRemediation?: (findingId: string) => void;
}

export function FindingDetailDrawer({
  finding,
  isOpen,
  onClose,
  onRequestRemediation,
}: FindingDetailDrawerProps) {
  const navigate = useNavigate();
  const [copiedSelector, setCopiedSelector] = useState<string | null>(null);
  const [isGenerating, setIsGenerating] = useState(false);
  const [remediateError, setRemediateError] = useState<string | null>(null);

  if (!finding) return null;

  const handleCopySelector = (selectorText?: string) => {
    const targetText = selectorText ?? finding.selector;
    if (targetText) {
      navigator.clipboard?.writeText(targetText);
      setCopiedSelector(targetText);
      setTimeout(() => setCopiedSelector(null), 2000);
    }
  };

  const handleRemediate = async () => {
    if (onRequestRemediation) {
      onRequestRemediation(finding.id);
      onClose();
      return;
    }
    setIsGenerating(true);
    setRemediateError(null);
    try {
      await generateRemediationApi(finding.id);
      onClose();
      navigate(`/app/remediations?finding_id=${finding.id}`);
    } catch (err: unknown) {
      setRemediateError(
        extractApiErrorMessage(err, "Failed to generate AI remediation proposal.")
      );
    } finally {
      setIsGenerating(false);
    }
  };

  const getImpactBadgeVariant = (impact?: string | null) => {
    switch (impact) {
      case "critical":
        return "critical";
      case "serious":
        return "serious";
      case "moderate":
        return "moderate";
      case "minor":
        return "minor";
      default:
        return "default";
    }
  };

  return (
    <Dialog
      isOpen={isOpen}
      onClose={onClose}
      title={`Finding: ${finding.axe_rule_id}`}
      description={finding.description}
      className="max-w-2xl"
    >
      <div className="space-y-4 pt-2">
        {/* Severity & Criteria Header Banner */}
        <div className="flex flex-wrap items-center justify-between gap-3 p-3.5 rounded-xl border border-[var(--border-graphite)] bg-[var(--bg-elevated)]/60">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs text-[var(--text-secondary)] font-medium">
              Impact Severity:
            </span>
            <Badge
              variant={getImpactBadgeVariant(finding.impact)}
              className="capitalize font-semibold text-xs"
            >
              {finding.impact || "unspecified"}
            </Badge>
          </div>

          {finding.help_url && (
            <a
              href={finding.help_url}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1.5 text-xs font-medium text-[var(--accent-primary)] hover:underline"
            >
              <span>axe-core Rule Guidance</span>
              <ExternalLink className="h-3.5 w-3.5" />
            </a>
          )}
        </div>

        {/* WCAG Tags Pill Row */}
        {finding.wcag_tags && finding.wcag_tags.length > 0 && (
          <div className="space-y-1.5">
            <span className="text-xs font-semibold uppercase tracking-wider text-[var(--text-secondary)]">
              WCAG Standard Mapping
            </span>
            <div className="flex flex-wrap gap-1.5 pt-1">
              {finding.wcag_tags.map((tag) => (
                <span
                  key={tag}
                  className="px-2 py-0.5 rounded-md bg-[var(--bg-elevated)] border border-[var(--border-graphite)] text-[11px] font-mono text-[var(--text-primary)]"
                >
                  {tag}
                </span>
              ))}
            </div>
          </div>
        )}

        {/* Primary Target DOM Element Selector */}
        {finding.selector && (
          <div className="space-y-1.5">
            <div className="flex items-center justify-between text-xs">
              <span className="font-semibold uppercase tracking-wider text-[var(--text-secondary)]">
                DOM Element Selector
              </span>
              <button
                type="button"
                onClick={() => handleCopySelector(finding.selector!)}
                className="text-[var(--accent-primary)] hover:underline inline-flex items-center gap-1 text-xs transition-colors cursor-pointer"
                aria-label="Copy element selector"
              >
                {copiedSelector === finding.selector ? (
                  <Check className="h-3 w-3" />
                ) : (
                  <Copy className="h-3 w-3" />
                )}
                <span>
                  {copiedSelector === finding.selector ? "Copied" : "Copy Selector"}
                </span>
              </button>
            </div>
            <div className="p-2.5 rounded-lg border border-[var(--border-graphite)] bg-[var(--bg-input)] font-mono text-xs text-[var(--accent-primary)] break-all select-all">
              {finding.selector}
            </div>
          </div>
        )}

        {/* Offending HTML Snippet */}
        {finding.html_snippet && (
          <div className="space-y-1.5">
            <div className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-[var(--text-secondary)]">
              <Code className="h-3.5 w-3.5 text-[var(--accent-primary)]" />
              <span>Target HTML Snippet</span>
            </div>
            <pre className="p-3 rounded-xl border border-[var(--border-graphite)] bg-[var(--bg-input)] text-[var(--text-primary)] text-xs font-mono overflow-x-auto whitespace-pre-wrap break-all select-all">
              {finding.html_snippet}
            </pre>
          </div>
        )}

        {/* Failure Summary */}
        {finding.failure_summary && (
          <div className="p-3.5 rounded-xl border border-rose-500/30 bg-rose-500/10 text-xs">
            <div className="font-semibold text-[#FB7185] flex items-center gap-1.5 mb-1">
              <AlertCircle className="h-3.5 w-3.5" />
              <span>axe-core Failure Diagnostics</span>
            </div>
            <p className="text-[var(--text-primary)] leading-relaxed whitespace-pre-wrap">
              {finding.failure_summary}
            </p>
          </div>
        )}

        {remediateError && (
          <div
            role="alert"
            className="flex items-center gap-2 rounded-lg border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-xs text-[#FB7185]"
          >
            <AlertCircle className="h-3.5 w-3.5 shrink-0" />
            <span>{remediateError}</span>
          </div>
        )}

        {/* Action Controls */}
        <div className="flex items-center justify-between pt-4 border-t border-[var(--border-graphite)]">
          <Button type="button" variant="outline" size="sm" onClick={onClose} className="text-xs">
            Close
          </Button>

          <Button
            type="button"
            size="sm"
            onClick={handleRemediate}
            isLoading={isGenerating}
            className="text-xs gap-2 font-semibold shadow-sm"
          >
            <Sparkles className="h-3.5 w-3.5 fill-current" />
            <span>Generate AI Remediation</span>
          </Button>
        </div>
      </div>
    </Dialog>
  );
}
