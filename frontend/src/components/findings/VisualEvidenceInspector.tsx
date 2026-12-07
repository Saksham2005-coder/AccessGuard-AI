import { useState } from "react";
import { Link } from "react-router-dom";
import {
  AlertTriangle,
  BookOpen,
  Check,
  Code2,
  Copy,
  ExternalLink,
  Image as ImageIcon,
  Info,
  Maximize2,
  Minimize2,
  MousePointerClick,
  Sparkles,
} from "lucide-react";
import { FindingDetail, FindingEvidence } from "../../api/findings";
import { useAuthorizedImage } from "../../hooks/useAuthorizedImage";
import { Badge } from "../ui/Badge";
import { Button } from "../ui/Button";
import { Skeleton } from "../ui/Skeleton";

export interface VisualEvidenceInspectorProps {
  finding: FindingDetail;
  evidence?: FindingEvidence | null;
  isLoading?: boolean;
  isError?: boolean;
  onCopySelector: (selector: string) => void;
  copiedSelector: string | null;
  onGenerateRemediation?: () => void;
  isGeneratingRemediation?: boolean;
}

type EvidenceTab = "visual" | "dom" | "explanation" | "wcag";

function getMarkerColors(impact?: string | null): {
  border: string;
  bg: string;
  badgeBg: string;
} {
  switch ((impact || "").toLowerCase()) {
    case "critical":
      return {
        border: "#E11D48",
        bg: "rgba(225, 29, 72, 0.14)",
        badgeBg: "#E11D48",
      };
    case "serious":
      return {
        border: "#EA580C",
        bg: "rgba(234, 88, 12, 0.14)",
        badgeBg: "#EA580C",
      };
    case "moderate":
      return {
        border: "#B45309",
        bg: "rgba(180, 83, 9, 0.14)",
        badgeBg: "#B45309",
      };
    default:
      return {
        border: "#065F46",
        bg: "rgba(6, 95, 70, 0.14)",
        badgeBg: "#065F46",
      };
  }
}

export function VisualEvidenceInspector({
  finding,
  evidence,
  isLoading = false,
  isError = false,
  onCopySelector,
  copiedSelector,
  onGenerateRemediation,
  isGeneratingRemediation = false,
}: VisualEvidenceInspectorProps) {
  const [activeTab, setActiveTab] = useState<EvidenceTab>("visual");
  const [selectedNodeId, setSelectedNodeId] = useState<string | null>(null);
  const [isZoomed, setIsZoomed] = useState<boolean>(false);

  const authorizedScreenshotUrl = useAuthorizedImage(
    evidence?.screenshot_available ? evidence.screenshot_url : null
  );

  const nodes = evidence?.nodes || [];
  const activeNode =
    nodes.find((n) => n.id === selectedNodeId) || nodes[0] || null;
  const locatedNodes = nodes.filter(
    (n) =>
      n.geometry_status === "located" &&
      n.bounding_box &&
      n.bounding_box.width > 0 &&
      n.bounding_box.height > 0
  );

  const viewportW = Math.max(evidence?.viewport?.width || 1280, 1);
  const viewportH = Math.max(evidence?.viewport?.height || 800, 1);
  const markerStyle = getMarkerColors(finding.impact);

  const displaySelector = activeNode?.selector || finding.selector || "";
  const displayHtml = activeNode?.html_snippet || finding.html_snippet || "";
  const displayAttributes =
    (activeNode?.attributes && Object.keys(activeNode.attributes).length > 0
      ? activeNode.attributes
      : evidence?.element_attributes) || {};
  const displayFailureSummary =
    activeNode?.failure_summary || finding.failure_summary || "";

  const tabs: Array<{
    id: EvidenceTab;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
  }> = [
    { id: "visual", label: "Visual Screenshot", icon: ImageIcon },
    { id: "dom", label: "DOM Evidence", icon: Code2 },
    { id: "explanation", label: "Explanation", icon: Info },
    { id: "wcag", label: "WCAG Reference", icon: BookOpen },
  ];

  return (
    <div className="space-y-4">
      {/* Context Metadata Bar */}
      {evidence && (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 p-3 rounded-xl border border-[var(--border-graphite)] bg-[var(--bg-elevated)]/60 text-xs">
          <div className="min-w-0">
            <span className="text-[10px] font-bold uppercase tracking-wider text-[var(--text-secondary)] block">
              Audited Page
            </span>
            <span className="font-mono text-[var(--text-primary)] truncate block">
              {evidence.page_url}
            </span>
          </div>
          <div className="flex flex-wrap items-center sm:justify-end gap-2">
            <Badge variant="outline" className="font-mono text-[11px]">
              {evidence.viewport.width}×{evidence.viewport.height}
            </Badge>
            <Badge variant="outline" className="font-mono text-[11px]">
              {nodes.length || 1} element{(nodes.length || 1) === 1 ? "" : "s"}
            </Badge>
            {evidence.capture_timestamp && (
              <span className="text-[11px] text-[var(--text-secondary)]">
                {new Date(evidence.capture_timestamp).toLocaleString()}
              </span>
            )}
          </div>
        </div>
      )}

      {/* Evidence Switcher Tabs */}
      <div
        role="tablist"
        aria-label="Visual evidence sections"
        className="flex flex-wrap items-center gap-1.5 p-1 rounded-xl border border-[var(--border-graphite)] bg-[var(--bg-sidebar)]"
      >
        {tabs.map((tab) => {
          const Icon = tab.icon;
          const isSelected = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={isSelected}
              onClick={() => setActiveTab(tab.id)}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium transition-colors cursor-pointer ${
                isSelected
                  ? "bg-[var(--accent-primary)] text-[var(--accent-contrast-fg)] font-semibold shadow-xs"
                  : "text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-elevated)]"
              }`}
            >
              <Icon className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>

      {/* Loading State */}
      {isLoading && (
        <div className="space-y-3" aria-busy="true">
          <Skeleton className="h-64 w-full rounded-xl" />
          <Skeleton className="h-16 w-full rounded-xl" />
        </div>
      )}

      {isError && !isLoading && (
        <div
          role="alert"
          className="rounded-xl border border-rose-500/30 bg-rose-500/10 p-4 text-xs text-[#FB7185] flex items-center gap-2"
        >
          <AlertTriangle className="h-4 w-4 shrink-0" />
          <span>
            Unable to load full page evidence package. Displaying stored finding metadata instead.
          </span>
        </div>
      )}

      {/* Multi-Element Picker when more than 1 affected node exists */}
      {!isLoading && nodes.length > 1 && (
        <div className="flex flex-wrap items-center gap-1.5 text-xs">
          <span className="font-semibold text-[var(--text-secondary)] mr-1">
            Affected Nodes ({nodes.length}):
          </span>
          {nodes.map((node) => {
            const isSelected = activeNode?.id === node.id;
            return (
              <button
                key={node.id}
                type="button"
                onClick={() => setSelectedNodeId(node.id)}
                className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md border font-mono text-[11px] transition-colors cursor-pointer ${
                  isSelected
                    ? "bg-[var(--accent-soft)] border-[var(--accent-primary)] text-[var(--accent-primary)] font-semibold"
                    : "bg-[var(--bg-card)] border-[var(--border-graphite)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                }`}
              >
                <span>#{node.node_index}</span>
                {node.bounding_box ? (
                  <span aria-hidden="true">•</span>
                ) : (
                  <span className="text-[10px]">(unlocated)</span>
                )}
              </button>
            );
          })}
        </div>
      )}

      {/* TAB 1: Visual Screenshot */}
      {!isLoading && activeTab === "visual" && (
        <div className="space-y-3">
          {!evidence?.screenshot_available || !authorizedScreenshotUrl ? (
            <div className="rounded-xl border border-dashed border-[var(--border-graphite)] bg-[var(--bg-sidebar)]/60 p-8 text-center space-y-2">
              <ImageIcon className="h-8 w-8 mx-auto text-[var(--text-secondary)] opacity-70" />
              <div className="text-sm font-semibold text-[var(--text-primary)]">
                Screenshot Evidence Not Available
              </div>
              <p className="text-xs text-[var(--text-secondary)] max-w-md mx-auto leading-relaxed">
                No captured page PNG is attached to this scan page (or the artifact has not been
                persisted). Switch to <strong>DOM Evidence</strong> to inspect the exact CSS selector
                and escaped HTML snippet.
              </p>
            </div>
          ) : (
            <div className="space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                <div className="flex items-center gap-2 text-[var(--text-secondary)]">
                  <MousePointerClick className="h-3.5 w-3.5 text-[var(--accent-primary)]" />
                  {locatedNodes.length > 0 ? (
                    <span>
                      Showing{" "}
                      <strong className="text-[var(--text-primary)]">
                        {locatedNodes.length}
                      </strong>{" "}
                      measured element bounding box{locatedNodes.length === 1 ? "" : "es"}. Click
                      a numbered marker to inspect its selector.
                    </span>
                  ) : (
                    <span>
                      Coordinates could not be mapped reliably; displaying captured page screenshot
                      without fabricated marker placement.
                    </span>
                  )}
                </div>

                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => setIsZoomed(!isZoomed)}
                  aria-label={isZoomed ? "Exit zoomed screenshot" : "Zoom screenshot"}
                >
                  {isZoomed ? (
                    <>
                      <Minimize2 className="h-3.5 w-3.5" />
                      <span>Compact View</span>
                    </>
                  ) : (
                    <>
                      <Maximize2 className="h-3.5 w-3.5" />
                      <span>Expand View</span>
                    </>
                  )}
                </Button>
              </div>

              <div
                className={`relative rounded-xl border border-[var(--border-graphite)] bg-[var(--bg-input)] overflow-auto ${
                  isZoomed ? "max-h-[72vh]" : "max-h-[380px]"
                }`}
              >
                <div
                  className="relative w-full mx-auto"
                  style={{
                    minWidth: isZoomed ? "920px" : undefined,
                  }}
                >
                  <img
                    src={authorizedScreenshotUrl}
                    alt={`Screenshot of ${evidence.page_url} showing accessibility evidence`}
                    className="block w-full h-auto select-none"
                  />

                  {locatedNodes.map((node) => {
                    const box = node.bounding_box!;
                    const leftPct = Math.max(0, Math.min(99, (box.x / viewportW) * 100));
                    const topPct = Math.max(0, Math.min(99, (box.y / viewportH) * 100));
                    const widthPct = Math.max(1.2, Math.min(100 - leftPct, (box.width / viewportW) * 100));
                    const heightPct = Math.max(1.2, Math.min(100 - topPct, (box.height / viewportH) * 100));
                    const isActive = activeNode?.id === node.id;

                    return (
                      <button
                        key={node.id}
                        type="button"
                        onClick={() => setSelectedNodeId(node.id)}
                        aria-label={`Select violation marker #${node.node_index}${
                          node.selector ? ` for ${node.selector}` : ""
                        }`}
                        style={{
                          left: `${leftPct}%`,
                          top: `${topPct}%`,
                          width: `${widthPct}%`,
                          height: `${heightPct}%`,
                          borderColor: markerStyle.border,
                          backgroundColor: isActive ? markerStyle.bg : "transparent",
                          boxShadow: isActive
                            ? `0 0 0 2px #FAF8F4, 0 0 0 4px ${markerStyle.border}`
                            : undefined,
                        }}
                        className="absolute border-2 rounded-xs transition-all cursor-pointer focus:outline-none"
                      >
                        <span
                          style={{ backgroundColor: markerStyle.badgeBg }}
                          className="absolute -top-2.5 -left-2.5 flex h-5 min-w-5 px-1 items-center justify-center rounded-full text-[10px] font-bold text-white shadow-sm tabular-nums"
                        >
                          {node.node_index}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {activeNode && (
                <div className="p-3 rounded-xl border border-[var(--border-graphite)] bg-[var(--bg-card)] space-y-1.5 text-xs">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold text-[var(--text-primary)]">
                      Selected Element #{activeNode.node_index}
                      {activeNode.geometry_status !== "located" && " (Coordinates Unavailable)"}
                    </span>
                    {activeNode.selector && (
                      <button
                        type="button"
                        onClick={() => onCopySelector(activeNode.selector!)}
                        className="inline-flex items-center gap-1 text-[var(--accent-primary)] hover:underline cursor-pointer"
                      >
                        {copiedSelector === activeNode.selector ? (
                          <Check className="h-3 w-3" />
                        ) : (
                          <Copy className="h-3 w-3" />
                        )}
                        <span>
                          {copiedSelector === activeNode.selector ? "Copied" : "Copy Selector"}
                        </span>
                      </button>
                    )}
                  </div>
                  {activeNode.selector && (
                    <div className="font-mono text-[11px] text-[var(--accent-primary)] break-all">
                      {activeNode.selector}
                    </div>
                  )}
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* TAB 2: DOM Evidence */}
      {!isLoading && activeTab === "dom" && (
        <div className="space-y-4">
          {displaySelector && (
            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-xs">
                <span className="font-semibold uppercase tracking-wider text-[var(--text-secondary)]">
                  CSS Target Selector
                </span>
                <button
                  type="button"
                  onClick={() => onCopySelector(displaySelector)}
                  className="text-[var(--accent-primary)] hover:underline inline-flex items-center gap-1 text-xs cursor-pointer"
                  aria-label="Copy element selector"
                >
                  {copiedSelector === displaySelector ? (
                    <Check className="h-3 w-3" />
                  ) : (
                    <Copy className="h-3 w-3" />
                  )}
                  <span>{copiedSelector === displaySelector ? "Copied" : "Copy Selector"}</span>
                </button>
              </div>
              <div className="p-2.5 rounded-lg border border-[var(--border-graphite)] bg-[var(--bg-input)] font-mono text-xs text-[var(--accent-primary)] break-all select-all">
                {displaySelector}
              </div>
            </div>
          )}

          {/* Escaped HTML Snippet (Never dangerouslySetInnerHTML) */}
          <div className="space-y-1.5">
            <span className="text-xs font-semibold uppercase tracking-wider text-[var(--text-secondary)] block">
              Sanitized HTML Evidence (Escaped Text)
            </span>
            {displayHtml ? (
              <pre className="p-3 rounded-lg border border-[var(--border-graphite)] bg-[var(--bg-input)] font-mono text-xs text-[var(--text-primary)] overflow-x-auto leading-relaxed whitespace-pre-wrap break-all">
                <code>{displayHtml}</code>
              </pre>
            ) : (
              <div className="p-3 rounded-lg border border-dashed border-[var(--border-graphite)] text-xs text-[var(--text-secondary)]">
                No HTML snippet recorded for this element.
              </div>
            )}
          </div>

          {/* Parsed Attributes Table */}
          <div className="space-y-1.5">
            <span className="text-xs font-semibold uppercase tracking-wider text-[var(--text-secondary)] block">
              Captured Element Attributes
            </span>
            {Object.keys(displayAttributes).length === 0 ? (
              <div className="p-3 rounded-lg border border-dashed border-[var(--border-graphite)] text-xs text-[var(--text-secondary)]">
                No element attributes extracted from snippet.
              </div>
            ) : (
              <div className="rounded-lg border border-[var(--border-graphite)] overflow-hidden">
                <table className="w-full text-left text-xs">
                  <thead className="bg-[var(--bg-elevated)] text-[var(--text-secondary)] uppercase font-semibold">
                    <tr>
                      <th className="py-2 px-3">Attribute</th>
                      <th className="py-2 px-3">Captured Value</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--border-graphite)] bg-[var(--bg-card)]">
                    {Object.entries(displayAttributes).map(([attr, val]) => (
                      <tr key={attr}>
                        <td className="py-2 px-3 font-mono font-semibold text-[var(--accent-primary)]">
                          {attr}
                        </td>
                        <td className="py-2 px-3 font-mono text-[var(--text-primary)] break-all">
                          {val || '""'}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          {displayFailureSummary && (
            <div className="space-y-1.5">
              <span className="text-xs font-semibold uppercase tracking-wider text-[var(--text-secondary)] block">
                axe-core Diagnostic Summary
              </span>
              <div className="p-3 rounded-lg border border-amber-500/30 bg-amber-500/10 text-xs text-[var(--text-primary)] leading-relaxed whitespace-pre-wrap">
                {displayFailureSummary}
              </div>
            </div>
          )}
        </div>
      )}

      {/* TAB 3: Finding Explanation */}
      {!isLoading && activeTab === "explanation" && (
        <div className="space-y-4 text-xs">
          <div className="p-4 rounded-xl border border-[var(--border-graphite)] bg-[var(--bg-card)] space-y-2.5">
            <div className="flex flex-wrap items-center gap-2">
              <Badge variant={finding.is_incomplete ? "warning" : "critical"}>
                {finding.is_incomplete
                  ? "Automated Incomplete Check (Human Review Needed)"
                  : "Automated axe-core Violation"}
              </Badge>
              <Badge variant="outline" className="font-mono">
                {finding.axe_rule_id}
              </Badge>
            </div>
            <p className="text-sm text-[var(--text-primary)] leading-relaxed font-medium">
              {finding.description}
            </p>
            {finding.help && (
              <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
                {finding.help}
              </p>
            )}
          </div>

          {finding.is_incomplete && evidence?.project_id && (
            <div className="p-3.5 rounded-xl border border-amber-500/30 bg-amber-500/10 flex flex-wrap items-center justify-between gap-3">
              <span className="text-xs text-[var(--text-primary)]">
                Automated testing flagged this check as incomplete. Complete the guided human review
                to record your final verification status.
              </span>
              <Link to={`/app/manual-audit?project_id=${evidence.project_id}`}>
                <Button variant="secondary" size="sm">
                  Open Manual Audit
                </Button>
              </Link>
            </div>
          )}

          {onGenerateRemediation && (
            <div className="flex justify-end">
              <Button
                type="button"
                variant="default"
                size="sm"
                onClick={onGenerateRemediation}
                isLoading={isGeneratingRemediation}
              >
                <Sparkles className="h-3.5 w-3.5" />
                <span>Generate AI Remediation Proposal</span>
              </Button>
            </div>
          )}
        </div>
      )}

      {/* TAB 4: WCAG Reference */}
      {!isLoading && activeTab === "wcag" && (
        <div className="space-y-3 text-xs">
          {finding.help_url && (
            <div className="p-3.5 rounded-xl border border-[var(--border-graphite)] bg-[var(--bg-card)] flex flex-wrap items-center justify-between gap-2">
              <div>
                <div className="font-semibold text-[var(--text-primary)]">
                  Official axe-core Rule Specification
                </div>
                <div className="font-mono text-[11px] text-[var(--text-secondary)] mt-0.5 break-all">
                  {finding.help_url}
                </div>
              </div>
              <a
                href={finding.help_url}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1 font-semibold text-[var(--accent-primary)] hover:underline"
              >
                <span>Open Rule Docs</span>
                <ExternalLink className="h-3.5 w-3.5" />
              </a>
            </div>
          )}

          {evidence?.wcag_references && evidence.wcag_references.length > 0 ? (
            <div className="space-y-2.5">
              <span className="text-[11px] font-bold uppercase tracking-wider text-[var(--text-secondary)] block">
                Stored Official WCAG Knowledge Citations
              </span>
              {evidence.wcag_references.map((ref, idx) => (
                <div
                  key={`${ref.criterion_id}-${idx}`}
                  className="p-3.5 rounded-xl border border-[var(--border-graphite)] bg-[var(--bg-card)] space-y-1.5"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      {ref.criterion_id && (
                        <Badge variant="primary" className="font-mono text-[10px]">
                          WCAG {ref.criterion_id}
                        </Badge>
                      )}
                      {ref.criterion_level && (
                        <Badge variant="outline" className="text-[10px]">
                          Level {ref.criterion_level}
                        </Badge>
                      )}
                      <span className="font-semibold text-[var(--text-primary)]">{ref.title}</span>
                    </div>
                    <a
                      href={ref.source_url}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1 text-[var(--accent-primary)] hover:underline"
                    >
                      <span>{ref.source_title}</span>
                      <ExternalLink className="h-3 w-3" />
                    </a>
                  </div>
                  <p className="text-[var(--text-secondary)] leading-relaxed">{ref.excerpt}</p>
                </div>
              ))}
            </div>
          ) : (
            <div className="p-5 rounded-xl border border-dashed border-[var(--border-graphite)] text-center text-[var(--text-secondary)]">
              No stored WCAG knowledge chunks matched tags for rule{" "}
              <span className="font-mono text-[var(--text-primary)]">{finding.axe_rule_id}</span>.
              Use the axe-core specification link above or search the Knowledge Base.
            </div>
          )}
        </div>
      )}
    </div>
  );
}
