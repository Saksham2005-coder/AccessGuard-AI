import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { VisualEvidenceInspector } from "../components/findings/VisualEvidenceInspector";
import type { FindingDetail, FindingEvidence } from "../api/findings";

vi.mock("../hooks/useAuthorizedImage", () => ({
  useAuthorizedImage: (url?: string | null) =>
    url ? "blob:mock-authorized-screenshot" : null,
}));

const baseFinding: FindingDetail = {
  id: "find-1",
  scan_page_id: "page-1",
  axe_rule_id: "image-alt",
  impact: "critical",
  description: "Images must have alternate text",
  help: "Ensure images have descriptive alt text",
  help_url: "https://dequeuniversity.com/rules/axe/4.14/image-alt",
  wcag_tags: ["wcag2a", "wcag111"],
  selector: "img.hero-banner",
  html_snippet: '<img src="/hero.png" onerror="alert(1)">',
  failure_summary: "Fix any of the following: Element does not have an alt attribute",
  fingerprint: "fp-1",
  is_incomplete: false,
  nodes: [],
  created_at: "2026-12-08T00:00:00Z",
  updated_at: "2026-12-08T00:00:00Z",
};

const fullEvidence: FindingEvidence = {
  finding_id: "find-1",
  scan_id: "scan-1",
  project_id: "proj-1",
  scan_page_id: "page-1",
  page_url: "https://example.com/pricing",
  page_title: "Pricing",
  capture_timestamp: "2026-12-08T00:05:00Z",
  axe_rule_id: "image-alt",
  impact: "critical",
  description: "Images must have alternate text",
  help: "Ensure images have descriptive alt text",
  help_url: "https://dequeuniversity.com/rules/axe/4.14/image-alt",
  failure_summary: "Missing alt attribute",
  wcag_tags: ["wcag2a", "wcag111"],
  is_incomplete: false,
  selector: "img.hero-banner",
  html_snippet: '<img src="/hero.png" onerror="alert(1)">',
  element_attributes: { src: "/hero.png" },
  screenshot_available: true,
  screenshot_url: "/api/v1/findings/find-1/evidence/screenshot",
  viewport: { width: 1280, height: 800, device_pixel_ratio: 1 },
  geometry_status: "located",
  located_nodes_count: 2,
  unlocated_nodes_count: 0,
  nodes: [
    {
      id: "node-1",
      node_index: 1,
      selector: "img.hero-banner",
      target: ["img.hero-banner"],
      html_snippet: '<img src="/hero.png" onerror="alert(1)">',
      attributes: { src: "/hero.png" },
      failure_summary: "Missing alt on hero banner",
      bounding_box: { x: 100, y: 120, width: 320, height: 140 },
      geometry_status: "located",
    },
    {
      id: "node-2",
      node_index: 2,
      selector: "img.footer-badge",
      target: ["img.footer-badge"],
      html_snippet: '<img src="/badge.png" class="footer-badge">',
      attributes: { src: "/badge.png", class: "footer-badge" },
      failure_summary: "Missing alt on footer badge",
      bounding_box: { x: 500, y: 600, width: 120, height: 48 },
      geometry_status: "located",
    },
  ],
  wcag_references: [
    {
      criterion_id: "1.1.1",
      criterion_level: "A",
      title: "Non-text Content",
      source_title: "W3C WCAG 2.2 Recommendation",
      source_url: "https://www.w3.org/WAI/WCAG22/Understanding/non-text-content.html",
      excerpt: "All non-text content must have an equivalent text alternative.",
    },
  ],
};

describe("VisualEvidenceInspector", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("renders authenticated screenshot with numbered markers and switches selected element", () => {
    const onCopy = vi.fn();
    render(
      <MemoryRouter>
        <VisualEvidenceInspector
          finding={baseFinding}
          evidence={fullEvidence}
          onCopySelector={onCopy}
          copiedSelector={null}
        />
      </MemoryRouter>
    );

    const img = screen.getByAltText(/Screenshot of https:\/\/example\.com\/pricing/i);
    expect(img).toHaveAttribute("src", "blob:mock-authorized-screenshot");

    // Click marker #2
    const marker2 = screen.getByRole("button", { name: /Select violation marker #2/i });
    fireEvent.click(marker2);
    expect(screen.getByText("img.footer-badge")).toBeInTheDocument();

    // Toggle zoom button
    const zoomBtn = screen.getByRole("button", { name: /Zoom screenshot/i });
    fireEvent.click(zoomBtn);
    expect(screen.getByRole("button", { name: /Exit zoomed screenshot/i })).toBeInTheDocument();
  });

  it("displays empty state when screenshot is missing and escapes HTML snippets safely", () => {
    const missingShotEvidence: FindingEvidence = {
      ...fullEvidence,
      screenshot_available: false,
      screenshot_url: null,
      located_nodes_count: 0,
      nodes: [{ ...fullEvidence.nodes[0], bounding_box: null, geometry_status: "not_located" }],
    };

    const { container } = render(
      <MemoryRouter>
        <VisualEvidenceInspector
          finding={baseFinding}
          evidence={missingShotEvidence}
          onCopySelector={vi.fn()}
          copiedSelector={null}
        />
      </MemoryRouter>
    );

    expect(screen.getByText(/Screenshot Evidence Not Available/i)).toBeInTheDocument();

    // Switch to DOM Evidence tab and verify HTML snippet is escaped as plain text
    fireEvent.click(screen.getByRole("tab", { name: /DOM Evidence/i }));
    expect(screen.getByText(/<img src="\/hero\.png" onerror="alert\(1\)">/i)).toBeInTheDocument();
    expect(container.querySelector('img[src="/hero.png"]')).toBeNull();
    expect(screen.getByText("/hero.png")).toBeInTheDocument();

    // Switch to WCAG Reference tab
    fireEvent.click(screen.getByRole("tab", { name: /WCAG Reference/i }));
    expect(screen.getByText(/WCAG 1\.1\.1/i)).toBeInTheDocument();
    expect(screen.getByText("Non-text Content")).toBeInTheDocument();
  });
});
