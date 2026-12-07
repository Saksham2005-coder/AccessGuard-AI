import { Link } from "react-router-dom";
import {
  Shield,
  ArrowRight,
  Lock,
  CheckCircle2,
  BarChart3,
} from "lucide-react";
import { useAuthStore } from "../store/authStore";
import { ThemeToggle } from "../components/ui/ThemeToggle";

export function LandingPage() {
  const { isAuthenticated } = useAuthStore();

  return (
    <div className="min-h-screen bg-[var(--bg-app)] text-[var(--text-primary)] flex flex-col selection:bg-[var(--accent-soft)] selection:text-[var(--text-primary)]">
      {/* Navigation Header */}
      <header className="sticky top-0 z-40 w-full border-b border-[var(--border-graphite)] bg-[var(--bg-sidebar)]/90 backdrop-blur-md">
        <div className="max-w-7xl mx-auto px-3 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 sm:gap-3 min-w-0">
            <div className="flex h-8 w-8 sm:h-9 sm:w-9 shrink-0 items-center justify-center rounded-xl bg-[var(--accent-soft)] border border-[var(--accent-primary)]/30 text-[var(--accent-primary)] shadow-xs">
              <Shield className="h-4 w-4 sm:h-5 sm:w-5" />
            </div>
            <span className="font-bold text-base sm:text-lg tracking-tight text-[var(--text-primary)] whitespace-nowrap">
              AccessGuard <span className="text-[var(--accent-primary)]">AI</span>
            </span>
          </div>

          <div className="flex items-center gap-1.5 sm:gap-3 shrink-0">
            <ThemeToggle />
            {isAuthenticated ? (
              <Link
                to="/app/overview"
                className="inline-flex items-center gap-1.5 sm:gap-2 px-3 sm:px-4 py-1.5 sm:py-2 text-xs sm:text-sm font-semibold text-[var(--accent-contrast-fg)] bg-[var(--accent-primary)] hover:bg-[var(--accent-hover)] rounded-lg shadow-xs transition-colors whitespace-nowrap"
              >
                Go to Dashboard
                <ArrowRight className="h-4 w-4" />
              </Link>
            ) : (
              <>
                <Link
                  to="/login"
                  className="px-2 sm:px-3.5 py-1.5 text-xs sm:text-sm font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] transition-colors whitespace-nowrap"
                >
                  Sign In
                </Link>
                <Link
                  to="/register"
                  className="inline-flex items-center gap-1.5 sm:gap-2 px-2.5 sm:px-4 py-1.5 sm:py-2 text-xs sm:text-sm font-semibold text-[var(--accent-contrast-fg)] bg-[var(--accent-primary)] hover:bg-[var(--accent-hover)] rounded-lg shadow-xs transition-colors whitespace-nowrap"
                >
                  Get Started
                  <ArrowRight className="h-3.5 w-3.5 sm:h-4 sm:w-4" />
                </Link>
              </>
            )}
          </div>
        </div>
      </header>

      <main id="main-content" className="overflow-x-clip">
        {/* Swiss Editorial Split Hero Section */}
        <section className="relative py-16 sm:py-24 px-4 sm:px-6 lg:px-8 max-w-7xl mx-auto">
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -inset-x-24 -top-16 -bottom-8 -z-10 ag-hero-grid opacity-80"
          />
          <div
            aria-hidden="true"
            className="pointer-events-none absolute top-0 left-1/2 -translate-x-1/2 -z-10 h-72 w-full max-w-2xl rounded-full bg-[radial-gradient(ellipse_at_center,rgba(16,185,129,0.12)_0%,transparent_72%)] blur-2xl"
          />

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-center">
            <div className="lg:col-span-7 text-center lg:text-left">
              <div className="animate-fade-up inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full border border-[var(--border-graphite)] bg-[var(--bg-card)] text-xs text-[var(--text-secondary)] mb-6 shadow-xs">
                <span className="relative flex h-2 w-2">
                  <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-[var(--accent-primary)] opacity-75" />
                  <span className="relative inline-flex rounded-full h-2 w-2 bg-[var(--accent-primary)]" />
                </span>
                <span>WCAG 2.2 AA & Section 508 Compliance Instrument</span>
              </div>

              <h1 className="text-4xl sm:text-5xl lg:text-[54px] font-extrabold tracking-tight text-[var(--text-primary)] leading-[1.12]">
                Automated Web Accessibility{" "}
                <span className="text-[var(--accent-primary)]">
                  Scanning & AI-Assisted Remediation
                </span>
              </h1>

              <p className="mt-5 text-base sm:text-lg text-[var(--text-secondary)] max-w-2xl mx-auto lg:mx-0 leading-relaxed">
                AccessGuard AI audits verified web applications using Playwright and axe-core,
                retrieves normative W3C guidance via RAG, and validates human-reviewed code
                patches inside sandboxed headless browser snapshots.
              </p>

              <div className="animate-fade-up ag-delay-2 mt-8 flex flex-col sm:flex-row items-center lg:justify-start justify-center gap-3.5">
                <Link
                  to={isAuthenticated ? "/app/overview" : "/register"}
                  className="group w-full sm:w-auto inline-flex items-center justify-center gap-2 px-6 py-3.5 text-sm sm:text-base font-semibold text-[var(--accent-contrast-fg)] bg-[var(--accent-primary)] hover:bg-[var(--accent-hover)] rounded-xl shadow-md hover:-translate-y-0.5 active:translate-y-0 transition-all duration-200"
                >
                  {isAuthenticated ? "Launch Dashboard" : "Start Free Audit"}
                  <ArrowRight className="h-4 w-4 sm:h-5 sm:w-5 transition-transform duration-200 group-hover:translate-x-1" />
                </Link>
                <Link
                  to={isAuthenticated ? "/app/scans" : "/login"}
                  className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-6 py-3.5 text-sm sm:text-base font-semibold text-[var(--text-primary)] bg-[var(--bg-card)] hover:bg-[var(--bg-elevated)] border border-[var(--border-graphite)] hover:border-[var(--accent-primary)]/50 hover:-translate-y-0.5 active:translate-y-0 rounded-xl transition-all duration-200"
                >
                  {isAuthenticated ? "View Active Scans" : "Sign In to Account"}
                </Link>
              </div>

              <div className="mt-6 text-xs text-[var(--text-secondary)] flex flex-wrap items-center justify-center lg:justify-start gap-x-4 gap-y-1.5">
                <span className="inline-flex items-center gap-1.5">
                  <CheckCircle2 className="h-3.5 w-3.5 text-[var(--accent-primary)]" />
                  Cryptographic DNS TXT verification
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <CheckCircle2 className="h-3.5 w-3.5 text-[var(--accent-primary)]" />
                  Strict SSRF defense
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <CheckCircle2 className="h-3.5 w-3.5 text-[var(--accent-primary)]" />
                  Isolated DOM snapshots
                </span>
              </div>
            </div>

            {/* Editorial Telemetry Specimen Card */}
            <div className="lg:col-span-5 animate-fade-up ag-delay-3">
              <div
                style={{ boxShadow: "var(--card-shadow)" }}
                className="rounded-2xl border border-[var(--border-graphite)] bg-[var(--bg-card)] p-5 sm:p-6 space-y-5 text-left"
              >
                <div className="flex items-center justify-between border-b border-[var(--border-graphite)] pb-3.5">
                  <div className="flex items-center gap-2">
                    <BarChart3 className="h-4 w-4 text-[var(--accent-primary)]" />
                    <span className="text-xs font-bold uppercase tracking-wider text-[var(--text-primary)]">
                      Audit Telemetry Preview
                    </span>
                  </div>
                  <span className="text-[11px] font-mono px-2 py-0.5 rounded-full bg-[var(--bg-elevated)] text-[var(--text-secondary)] border border-[var(--border-graphite)]">
                    Sample Specimen
                  </span>
                </div>

                <div className="flex items-center justify-between gap-4 rounded-xl bg-[var(--bg-elevated)]/65 border border-[var(--border-graphite)] p-4">
                  <div>
                    <div className="text-xs text-[var(--text-secondary)] font-medium">
                      WCAG 2.2 AA Health Index
                    </div>
                    <div className="text-3xl font-extrabold font-mono tabular-nums text-[var(--accent-primary)] mt-0.5">
                      92<span className="text-sm font-normal text-[var(--text-secondary)]">/100</span>
                    </div>
                  </div>
                  <div className="grid grid-cols-4 gap-1.5 items-end h-12" aria-hidden="true">
                    <div className="w-2.5 h-5 rounded-sm bg-rose-500/80" />
                    <div className="w-2.5 h-7 rounded-sm bg-amber-500/80" />
                    <div className="w-2.5 h-9 rounded-sm bg-teal-500/80" />
                    <div className="w-2.5 h-12 rounded-sm bg-[var(--accent-primary)]" />
                  </div>
                </div>

                <div className="space-y-3 text-xs">
                  <div>
                    <div className="flex justify-between mb-1">
                      <span className="text-[var(--text-secondary)]">Perceivable (Contrast & Alt)</span>
                      <span className="font-mono font-semibold text-[var(--text-primary)]">96%</span>
                    </div>
                    <div className="h-2 rounded-full bg-[var(--bg-elevated)] overflow-hidden">
                      <div className="h-full w-[96%] rounded-full bg-[var(--accent-primary)]" />
                    </div>
                  </div>
                  <div>
                    <div className="flex justify-between mb-1">
                      <span className="text-[var(--text-secondary)]">Operable (Keyboard & Focus)</span>
                      <span className="font-mono font-semibold text-[var(--text-primary)]">89%</span>
                    </div>
                    <div className="h-2 rounded-full bg-[var(--bg-elevated)] overflow-hidden">
                      <div className="h-full w-[89%] rounded-full bg-teal-500" />
                    </div>
                  </div>
                  <div>
                    <div className="flex justify-between mb-1">
                      <span className="text-[var(--text-secondary)]">Understandable & Robust ARIA</span>
                      <span className="font-mono font-semibold text-[var(--text-primary)]">94%</span>
                    </div>
                    <div className="h-2 rounded-full bg-[var(--bg-elevated)] overflow-hidden">
                      <div className="h-full w-[94%] rounded-full bg-amber-500" />
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>

      {/* 5-Step Workflow Section */}
      <section className="py-16 bg-[var(--bg-card)]/50 border-y border-[var(--border-graphite)]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="text-center max-w-3xl mx-auto mb-14">
            <h2 className="text-2xl sm:text-3xl font-bold tracking-tight text-[var(--text-primary)]">
              The 5-Step Remediation Lifecycle
            </h2>
            <p className="mt-3 text-sm sm:text-base text-[var(--text-secondary)]">
              From automated headless browser detection to post-remediation regression testing.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-5 gap-6">
            <div className="ag-card-interactive group rounded-xl border border-[var(--border-graphite)] bg-[var(--bg-card)] p-5 flex flex-col hover:bg-[var(--bg-elevated)]/40">
              <div className="h-8 w-8 rounded-lg bg-sky-500/15 border border-sky-500/30 text-sky-400 flex items-center justify-center font-bold text-sm mb-4">
                1
              </div>
              <h3 className="font-semibold text-base text-[var(--text-primary)] mb-2">Scan</h3>
              <p className="text-xs text-[var(--text-secondary)] leading-relaxed flex-1">
                Playwright and locally bundled axe-core crawl authorized domains within strict depth and rate bounds.
              </p>
            </div>

            <div className="ag-card-interactive group rounded-xl border border-[var(--border-graphite)] bg-[var(--bg-card)] p-5 flex flex-col hover:bg-[var(--bg-elevated)]/40">
              <div className="h-8 w-8 rounded-lg bg-cyan-500/15 border border-cyan-500/30 text-cyan-400 flex items-center justify-center font-bold text-sm mb-4">
                2
              </div>
              <h3 className="font-semibold text-base text-[var(--text-primary)] mb-2">Understand</h3>
              <p className="text-xs text-[var(--text-secondary)] leading-relaxed flex-1">
                The RAG system retrieves dense and lexical citations from official W3C WCAG 2.2 standards and techniques.
              </p>
            </div>

            <div className="ag-card-interactive group rounded-xl border border-[var(--border-graphite)] bg-[var(--bg-card)] p-5 flex flex-col hover:bg-[var(--bg-elevated)]/40">
              <div className="h-8 w-8 rounded-lg bg-indigo-500/15 border border-indigo-500/30 text-indigo-400 flex items-center justify-center font-bold text-sm mb-4">
                3
              </div>
              <h3 className="font-semibold text-base text-[var(--text-primary)] mb-2">Propose</h3>
              <p className="text-xs text-[var(--text-secondary)] leading-relaxed flex-1">
                AI generates grounded code patches and HTML modifications adhering to strict patch allowlists.
              </p>
            </div>

            <div className="ag-card-interactive group rounded-xl border border-[var(--border-graphite)] bg-[var(--bg-card)] p-5 flex flex-col hover:bg-[var(--bg-elevated)]/40">
              <div className="h-8 w-8 rounded-lg bg-emerald-500/15 border border-emerald-500/30 text-emerald-400 flex items-center justify-center font-bold text-sm mb-4">
                4
              </div>
              <h3 className="font-semibold text-base text-[var(--text-primary)] mb-2">Review</h3>
              <p className="text-xs text-[var(--text-secondary)] leading-relaxed flex-1">
                Humans-in-the-loop inspect side-by-side diffs, accept proposals, or provide mandatory rejection feedback.
              </p>
            </div>

            <div className="ag-card-interactive group rounded-xl border border-[var(--border-graphite)] bg-[var(--bg-card)] p-5 flex flex-col hover:bg-[var(--bg-elevated)]/40">
              <div className="h-8 w-8 rounded-lg bg-purple-500/15 border border-purple-500/30 text-purple-400 flex items-center justify-center font-bold text-sm mb-4">
                5
              </div>
              <h3 className="font-semibold text-base text-[var(--text-primary)] mb-2">Validate</h3>
              <p className="text-xs text-[var(--text-secondary)] leading-relaxed flex-1">
                Patches are applied only to an isolated snapshot and re-audited to report resolved and remaining issues.
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* Security & Isolation Callout */}
      <section className="py-16 px-4 sm:px-6 lg:px-8 max-w-5xl mx-auto">
        <div className="rounded-2xl border border-[var(--border-graphite)] bg-[var(--bg-sidebar)] p-8 sm:p-12 relative overflow-hidden">
          <div className="flex flex-col md:flex-row items-start md:items-center justify-between gap-6">
            <div className="max-w-2xl">
              <div className="inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-[var(--electric-blue)] mb-3">
                <Lock className="h-4 w-4" />
                <span>Enterprise Security Safeguards</span>
              </div>
              <h2 className="text-xl sm:text-2xl font-bold text-[var(--text-primary)]">
                Built with Zero-Trust Domain Authorization & Sandbox Isolation
              </h2>
              <p className="mt-3 text-sm text-[var(--text-secondary)] leading-relaxed">
                We strictly enforce DNS TXT ownership challenge validation before any crawler execution begins.
                Snapshot re-audits execute within sandboxed headless browser sessions that prohibit external network egress,
                ensuring production code and customer data are never exposed or compromised.
              </p>
            </div>

            <Link
              to={isAuthenticated ? "/app/overview" : "/register"}
              className="shrink-0 inline-flex items-center gap-2 px-5 py-3 text-sm font-semibold text-[var(--accent-contrast-fg)] bg-[var(--accent-primary)] hover:bg-[var(--accent-hover)] rounded-xl transition-colors"
            >
              Get Started Now
              <ArrowRight className="h-4 w-4" />
            </Link>
          </div>
        </div>
      </section>

      {/* Honest Compliance Notice */}
      <section className="py-8 px-4 sm:px-6 lg:px-8 max-w-4xl mx-auto text-center border-t border-[var(--border-graphite)]/50">
        <div className="rounded-lg bg-[var(--bg-elevated)] p-4 border border-[var(--border-graphite)] text-xs text-[var(--text-secondary)] leading-relaxed">
          <strong className="text-[var(--text-primary)]">Important Compliance Transparency Notice:</strong> Automated accessibility tools evaluate a subset of measurable WCAG success criteria (such as contrast, form labeling, image text alternatives, and landmark semantics). Automated scanning does not constitute full legal certification under the Americans with Disabilities Act (ADA), Section 508, or European Standard EN 301 549, and should be paired with human assistive technology evaluation.
        </div>
      </section>
      </main>

      {/* Footer */}
      <footer className="mt-auto border-t border-[var(--border-graphite)] bg-[var(--bg-sidebar)] py-8 px-4 sm:px-6 lg:px-8">
        <div className="max-w-7xl mx-auto flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-[var(--text-secondary)]">
          <div className="flex items-center gap-2">
            <Shield className="h-4 w-4 text-[var(--electric-blue)]" />
            <span>AccessGuard AI © 2026. All rights reserved.</span>
          </div>
          <div className="flex items-center gap-6">
            <Link to="/login" className="hover:text-[var(--text-primary)] transition-colors">
              Sign In
            </Link>
            <Link to="/register" className="hover:text-[var(--text-primary)] transition-colors">
              Create Account
            </Link>
            <a
              href="https://www.w3.org/WAI/standards-guidelines/wcag/"
              target="_blank"
              rel="noreferrer"
              className="hover:text-[var(--text-primary)] transition-colors"
            >
              W3C WCAG 2.2
            </a>
          </div>
        </div>
      </footer>
    </div>
  );
}
