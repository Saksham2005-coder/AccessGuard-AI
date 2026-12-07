import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { ManualAuditPage } from "../pages/ManualAuditPage";
import * as projectsApi from "../api/projects";
import * as scansApi from "../api/scans";
import * as manualAuditApi from "../api/manualAudits";

vi.mock("../api/projects");
vi.mock("../api/scans");
vi.mock("../api/manualAudits");

function renderManualAudit() {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(
    <QueryClientProvider client={client}>
      <MemoryRouter>
        <ManualAuditPage />
      </MemoryRouter>
    </QueryClientProvider>
  );
}

describe("ManualAuditPage", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(projectsApi.listProjectsApi).mockResolvedValue({
      items: [
        {
          id: "proj-1",
          name: "Portal Alpha",
          base_domain: "alpha.example.com",
          is_verified: true,
          latest_verification: null,
          created_at: "2026-12-08T00:00:00Z",
          updated_at: "2026-12-08T00:00:00Z",
          archived_at: null,
        },
      ],
      total: 1,
    });
    vi.mocked(scansApi.listProjectScansApi).mockResolvedValue({
      items: [],
      total: 0,
    });
  });

  it("loads checklist, preserves manual vs automated distinction, and submits review decision", async () => {
    const sampleItem: manualAuditApi.ManualAuditItem = {
      id: "item-1",
      project_id: "proj-1",
      scan_id: null,
      linked_finding_id: "find-inc-1",
      check_key: "kb_focus_visible",
      category: "keyboard",
      wcag_criterion: "2.4.7",
      wcag_title: "Focus Visible (Level AA)",
      title: "Keyboard focus indicator is clearly visible",
      description: "Ensure active focus outlines are clearly visible.",
      instructions: "Press Tab through all interactive buttons and verify focus outline.",
      status: "needs_review",
      reviewer_notes: null,
      evidence_references: [],
      reviewer_id: null,
      reviewer_email: null,
      last_reviewed_at: null,
      created_at: "2026-12-08T00:00:00Z",
      updated_at: "2026-12-08T00:00:00Z",
      revisions: [
        {
          id: "rev-0",
          audit_item_id: "item-1",
          scan_id: null,
          reviewer_id: "user-1",
          reviewer_email: "reviewer@example.com",
          previous_status: "not_started",
          new_status: "needs_review",
          notes: "Initial automated incomplete check linked.",
          evidence_references: [],
          created_at: "2026-12-08T00:00:00Z",
        },
      ],
      evidence_files: [],
      linked_incomplete_findings: [
        {
          finding_id: "find-inc-1",
          axe_rule_id: "focus-visible",
          description: "Focus ring requires human contrast confirmation",
          selector: "button.nav-item",
          impact: "serious",
          is_incomplete: true,
        },
      ],
      wcag_guidance: [],
    };

    vi.mocked(manualAuditApi.getManualAuditChecklistApi).mockResolvedValue({
      project_id: "proj-1",
      scan_id: null,
      items: [sampleItem],
      category_summaries: [
        {
          category: "keyboard",
          label: "Keyboard Accessibility",
          total: 8,
          not_started: 7,
          needs_review: 1,
          passed: 0,
          failed: 0,
          not_applicable: 0,
          reviewed_count: 0,
        },
      ],
      automated_incomplete_count: 1,
    });

    vi.mocked(manualAuditApi.submitManualReviewApi).mockResolvedValue({
      ...sampleItem,
      status: "failed",
      reviewer_notes: "Top header button missing visible focus ring",
    });

    renderManualAudit();

    expect(
      await screen.findByText(/Guided Manual Accessibility Audit/i)
    ).toBeInTheDocument();
    expect(await screen.findByText("0 / 8 reviewed")).toBeInTheDocument();
    expect(screen.getByText(/Linked Automated Incomplete Checks/i)).toBeInTheDocument();
    expect(screen.getByText("Initial automated incomplete check linked.")).toBeInTheDocument();

    const statusSelect = screen.getByLabelText(/Human-Verified Conclusion/i);
    fireEvent.change(statusSelect, { target: { value: "failed" } });

    const notesBox = screen.getByLabelText(/Reviewer Notes & Observations/i);
    fireEvent.change(notesBox, {
      target: { value: "Top header button missing visible focus ring" },
    });

    fireEvent.click(screen.getByRole("button", { name: /Save Review Decision/i }));

    await waitFor(() => {
      expect(manualAuditApi.submitManualReviewApi).toHaveBeenCalledWith({
        project_id: "proj-1",
        item_id: "item-1",
        status: "failed",
        notes: "Top header button missing visible focus ring",
        scan_id: undefined,
      });
    });
  });
});
