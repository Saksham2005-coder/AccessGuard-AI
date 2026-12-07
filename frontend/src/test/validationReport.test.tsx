import { describe, it, expect, vi } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import { ValidationReportModal } from "../components/remediations/ValidationReportModal";
import type { Remediation } from "../api/remediations";

const sampleRemediation: Remediation = {
  id: "rem-1",
  finding_id: "find-1",
  status: "validated",
  root_cause: "Hero image is missing alternative text",
  recommendation: "Add meaningful alt text attribute",
  patch_format: "dom_operations",
  patch_payload: {},
  before_snippet: '<img src="/hero.jpg" class="hero">',
  after_snippet: '<img src="/hero.jpg" class="hero" alt="Product Preview">',
  confidence: 0.95,
  model_provider: "gemini",
  model_name: "gemini-3.5-flash",
  prompt_version: "1.0.0",
  approvals: [
    {
      id: "app-1",
      remediation_id: "rem-1",
      reviewer_id: "user-1",
      decision: "approved",
      comments: "Safe descriptive alt attribute approved",
      created_at: "2026-12-08T01:00:00Z",
    },
  ],
  validation_results: [
    {
      id: "val-latest",
      remediation_id: "rem-1",
      validation_mode: "dom_snapshot",
      passed: true,
      original_rule_resolved: true,
      outcome: "PASSED",
      inconclusive_reason: null,
      reason_summary: "Targeted rule 'image-alt' cleared with zero new violations.",
      targeted_rule_status: "resolved",
      before_html: '<img src="/hero.jpg" class="hero">',
      after_html: '<img src="/hero.jpg" class="hero" alt="Product Preview">',
      environment_details: {
        mode: "isolated_dom_snapshot",
        network_egress: "aborted",
        axe_version: "4.14.0",
        duration_ms: 312,
      },
      patch_version: "abc123def456",
      new_violations: [],
      details: {},
      created_at: "2026-12-08T01:05:00Z",
    },
    {
      id: "val-earlier",
      remediation_id: "rem-1",
      validation_mode: "dom_snapshot",
      passed: false,
      original_rule_resolved: false,
      outcome: "INCONCLUSIVE",
      inconclusive_reason: "unreliable_matching",
      reason_summary: "Patch selector matched zero elements in prior attempt.",
      targeted_rule_status: "inconclusive",
      before_html: "<div>missing</div>",
      after_html: "<div>missing</div>",
      environment_details: { network_egress: "aborted", axe_version: "4.14.0" },
      patch_version: "000111222333",
      new_violations: [],
      details: {},
      created_at: "2026-12-08T01:02:00Z",
    },
  ],
  created_at: "2026-12-08T00:55:00Z",
  updated_at: "2026-12-08T01:05:00Z",
};

describe("ValidationReportModal", () => {
  it("renders tested-scope distinction, multi-attempt history, and inconclusive fallback cleanly", () => {
    const onRerun = vi.fn();
    render(
      <ValidationReportModal
        remediation={sampleRemediation}
        isOpen={true}
        onClose={vi.fn()}
        onRerunValidation={onRerun}
      />
    );

    expect(
      screen.getByText(/Isolated Tested Scope Notice/i)
    ).toBeInTheDocument();
    expect(
      screen.getByText("Targeted rule 'image-alt' cleared with zero new violations.")
    ).toBeInTheDocument();
    expect(screen.getByText("Patch #abc123def456")).toBeInTheDocument();
    expect(
      screen.getByText("Notes: Safe descriptive alt attribute approved")
    ).toBeInTheDocument();

    // Switch to historical INCONCLUSIVE attempt (#1)
    fireEvent.click(screen.getByRole("button", { name: /Attempt #1/i }));
    expect(
      screen.getByText("Patch selector matched zero elements in prior attempt.")
    ).toBeInTheDocument();
    expect(
      screen.getByText(/Inconclusive Classification: unreliable_matching/i)
    ).toBeInTheDocument();

    // Re-run button invokes callback
    fireEvent.click(screen.getByRole("button", { name: /Re-Run Snapshot Validation/i }));
    expect(onRerun).toHaveBeenCalledWith("rem-1");
  });
});
