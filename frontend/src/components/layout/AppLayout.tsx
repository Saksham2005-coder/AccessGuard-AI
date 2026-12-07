import { Suspense, useEffect, useMemo, useState } from "react";
import { Link, NavLink, Outlet, useLocation } from "react-router-dom";
import {
  Activity,
  BookOpen,
  ChevronRight,
  ClipboardCheck,
  FileText,
  FolderKanban,
  LayoutDashboard,
  LogOut,
  Menu,
  PanelLeftClose,
  PanelLeftOpen,
  Settings,
  Shield,
  ShieldAlert,
  Sparkles,
  UserCog,
  X,
} from "lucide-react";
import { cn } from "../../lib/utils";
import { useAuthStore } from "../../store/authStore";
import { ThemeToggle } from "../ui/ThemeToggle";

export interface NavItem {
  title: string;
  href: string;
  icon: React.ComponentType<{ className?: string }>;
  section: "workspace" | "intelligence" | "system";
}

const baseNavItems: NavItem[] = [
  { title: "Overview", href: "/app/overview", icon: LayoutDashboard, section: "workspace" },
  { title: "Projects", href: "/app/projects", icon: FolderKanban, section: "workspace" },
  { title: "Scans", href: "/app/scans", icon: Activity, section: "workspace" },
  { title: "Findings", href: "/app/findings", icon: ShieldAlert, section: "workspace" },
  { title: "Manual Audit", href: "/app/manual-audit", icon: ClipboardCheck, section: "intelligence" },
  { title: "AI Remediation", href: "/app/remediations", icon: Sparkles, section: "intelligence" },
  { title: "Reports", href: "/app/reports", icon: FileText, section: "intelligence" },
  { title: "Knowledge Base", href: "/app/knowledge", icon: BookOpen, section: "intelligence" },
  { title: "Settings", href: "/app/settings", icon: Settings, section: "system" },
];

export interface AppLayoutProps {
  user?: {
    email?: string;
    display_name?: string;
    role?: string;
  } | null;
  onLogout?: () => void;
}

export function AppLayout({ user: userProp, onLogout: onLogoutProp }: AppLayoutProps) {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [sidebarCollapsed, setSidebarCollapsed] = useState<boolean>(() => {
    try {
      return localStorage.getItem("ag-sidebar-collapsed") === "true";
    } catch {
      return false;
    }
  });
  const location = useLocation();
  const store = useAuthStore();

  const user = userProp !== undefined ? userProp : store.user;
  const onLogout = onLogoutProp !== undefined ? onLogoutProp : store.logout;
  const isAdmin = user?.role === "admin";

  const navItems = useMemo(() => {
    if (!isAdmin) return baseNavItems;
    return [
      ...baseNavItems,
      { title: "Admin Console", href: "/app/admin", icon: UserCog, section: "system" as const },
    ];
  }, [isAdmin]);

  useEffect(() => {
    try {
      localStorage.setItem("ag-sidebar-collapsed", String(sidebarCollapsed));
    } catch {
      // Ignore storage failures in sandboxed environments
    }
  }, [sidebarCollapsed]);

  const displayName = user?.display_name || user?.email?.split("@")[0] || "User";
  const userEmail = user?.email || "user@accessguard.ai";
  const currentNav =
    navItems.find((item) => location.pathname.startsWith(item.href)) || navItems[0];

  const groupedSections: Array<{ key: NavItem["section"]; label: string }> = [
    { key: "workspace", label: "Workspace" },
    { key: "intelligence", label: "Compliance & AI" },
    { key: "system", label: isAdmin ? "Governance & System" : "Account" },
  ];

  const mobileQuickItems = navItems.slice(0, 4);

  return (
    <div className="min-h-screen bg-[var(--bg-app)] text-[var(--text-primary)] flex flex-col md:flex-row antialiased selection:bg-[var(--accent-soft)] selection:text-[var(--text-primary)]">
      {/* Accessible Skip Link */}
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-50 focus:px-4 focus:py-2 focus:bg-[var(--accent-primary)] focus:text-[var(--accent-contrast-fg)] focus:font-semibold focus:rounded-lg focus:shadow-xl focus:outline-none focus:ring-2 focus:ring-white"
      >
        Skip to main content
      </a>

      {/* Mobile Top Header */}
      <header className="md:hidden flex items-center justify-between px-4 py-3 bg-[var(--bg-sidebar)] border-b border-[var(--border-graphite)] sticky top-0 z-40">
        <Link to="/app/overview" className="flex items-center gap-2.5">
          <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-[var(--accent-soft)] border border-[var(--accent-primary)]/30 text-[var(--accent-primary)]">
            <Shield className="h-5 w-5" />
          </div>
          <div className="flex flex-col">
            <span className="font-semibold text-sm tracking-tight text-[var(--text-primary)] leading-tight">
              AccessGuard AI
            </span>
            <span className="text-[10px] text-[var(--text-secondary)] font-medium">
              {currentNav.title}
            </span>
          </div>
        </Link>
        <div className="flex items-center gap-2">
          <ThemeToggle />
          <button
            type="button"
            onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
            className="p-2 rounded-lg text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-elevated)] border border-[var(--border-graphite)] focus:outline-none focus:ring-2 focus:ring-[var(--accent-primary)] transition-colors"
            aria-label={mobileMenuOpen ? "Close navigation menu" : "Open navigation menu"}
            aria-expanded={mobileMenuOpen}
          >
            {mobileMenuOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>
        </div>
      </header>

      {/* Desktop Swiss Editorial Collapsible Sidebar */}
      <aside
        className={cn(
          "hidden md:flex md:flex-col md:fixed md:inset-y-0 z-30 bg-[var(--bg-sidebar)] border-r border-[var(--border-graphite)] transition-[width] duration-200 ease-out",
          sidebarCollapsed ? "md:w-[74px]" : "md:w-64"
        )}
      >
        {/* Brand Identity + Collapse Control */}
        <div
          className={cn(
            "flex h-16 items-center border-b border-[var(--border-graphite)] shrink-0",
            sidebarCollapsed ? "justify-center px-2" : "justify-between px-4"
          )}
        >
          <Link
            to="/app/overview"
            className={cn(
              "flex items-center gap-2.5 min-w-0 group",
              sidebarCollapsed && "justify-center"
            )}
            title="AccessGuard AI Overview"
          >
            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[var(--accent-soft)] border border-[var(--accent-primary)]/35 text-[var(--accent-primary)] shadow-xs transition-transform duration-200 group-hover:scale-105">
              <Shield className="h-4.5 w-4.5" />
            </div>
            {!sidebarCollapsed && (
              <div className="flex flex-col min-w-0">
                <div className="flex items-center gap-1.5">
                  <span className="font-bold text-sm tracking-tight text-[var(--text-primary)] leading-tight truncate">
                    AccessGuard
                  </span>
                  <span className="inline-block h-1.5 w-1.5 rounded-full bg-[var(--accent-primary)] shrink-0" />
                </div>
                <span className="text-[10px] text-[var(--text-secondary)] font-semibold uppercase tracking-wider truncate">
                  Editorial Suite
                </span>
              </div>
            )}
          </Link>

          {!sidebarCollapsed && (
            <button
              type="button"
              onClick={() => setSidebarCollapsed(true)}
              className="p-1.5 rounded-lg text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-elevated)] border border-transparent hover:border-[var(--border-graphite)] transition-all cursor-pointer"
              aria-label="Collapse navigation sidebar"
              title="Collapse sidebar"
            >
              <PanelLeftClose className="h-4 w-4" />
            </button>
          )}
        </div>

        {sidebarCollapsed && (
          <div className="flex justify-center pt-3">
            <button
              type="button"
              onClick={() => setSidebarCollapsed(false)}
              className="p-2 rounded-lg text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-elevated)] border border-[var(--border-graphite)] transition-all cursor-pointer"
              aria-label="Expand navigation sidebar"
              title="Expand sidebar"
            >
              <PanelLeftOpen className="h-4 w-4" />
            </button>
          </div>
        )}

        {/* Grouped Navigation List */}
        <nav
          className="flex-1 px-2.5 py-4 space-y-5 overflow-y-auto"
          aria-label="Main Navigation"
        >
          {groupedSections.map((section) => {
            const items = navItems.filter((item) => item.section === section.key);
            if (items.length === 0) return null;
            return (
              <div key={section.key} className="space-y-1">
                {!sidebarCollapsed ? (
                  <div className="px-3 pb-1 text-[10px] font-bold tracking-widest uppercase text-[var(--text-muted)]">
                    {section.label}
                  </div>
                ) : (
                  <div className="mx-3 my-2 h-px bg-[var(--border-graphite)]" aria-hidden="true" />
                )}
                {items.map((item) => {
                  const Icon = item.icon;
                  const isActive = location.pathname.startsWith(item.href);
                  return (
                    <NavLink
                      key={item.href}
                      to={item.href}
                      title={sidebarCollapsed ? item.title : undefined}
                      className={({ isActive: linkActive }) =>
                        cn(
                          "flex items-center rounded-lg text-sm font-medium transition-all duration-200 group relative",
                          sidebarCollapsed
                            ? "justify-center p-2.5"
                            : "gap-3 px-3 py-2",
                          linkActive || isActive
                            ? "bg-[var(--accent-soft)] text-[var(--accent-primary)] font-semibold border border-[var(--accent-primary)]/25 shadow-xs"
                            : "text-[var(--text-secondary)] hover:bg-[var(--bg-elevated)] hover:text-[var(--text-primary)] border border-transparent"
                        )
                      }
                    >
                      <Icon
                        className={cn(
                          "h-4 w-4 shrink-0 transition-transform duration-200 group-hover:scale-110",
                          isActive
                            ? "text-[var(--accent-primary)]"
                            : "text-[var(--text-secondary)] group-hover:text-[var(--accent-primary)]"
                        )}
                      />
                      {!sidebarCollapsed && <span className="truncate">{item.title}</span>}
                    </NavLink>
                  );
                })}
              </div>
            );
          })}
        </nav>

        {/* User Profile & Account Footer */}
        <div className="p-3 border-t border-[var(--border-graphite)] shrink-0">
          {sidebarCollapsed ? (
            <div className="flex flex-col items-center gap-2">
              <div
                className="flex h-9 w-9 items-center justify-center rounded-lg bg-[var(--accent-soft)] border border-[var(--accent-primary)]/35 text-[var(--accent-primary)] font-semibold text-xs"
                title={`${displayName} (${userEmail})`}
              >
                {displayName.charAt(0).toUpperCase()}
              </div>
              {onLogout && (
                <button
                  type="button"
                  onClick={onLogout}
                  className="p-2 rounded-lg text-[var(--text-secondary)] hover:text-[#FB7185] hover:bg-[var(--bg-elevated)] focus:outline-none focus:ring-2 focus:ring-[var(--accent-primary)] transition-colors cursor-pointer"
                  title="Sign out"
                  aria-label="Sign out of account"
                >
                  <LogOut className="h-4 w-4" />
                </button>
              )}
            </div>
          ) : (
            <div className="flex items-center justify-between p-2.5 rounded-xl bg-[var(--bg-card)] border border-[var(--border-graphite)] hover:border-[var(--accent-primary)]/35 transition-colors">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[var(--accent-soft)] border border-[var(--accent-primary)]/35 text-[var(--accent-primary)] font-semibold text-xs">
                  {displayName.charAt(0).toUpperCase()}
                </div>
                <div className="flex flex-col min-w-0">
                  <div className="flex items-center gap-1.5">
                    <span className="text-xs font-semibold text-[var(--text-primary)] truncate">
                      {displayName}
                    </span>
                    {isAdmin && (
                      <span className="px-1.5 py-0.2 rounded bg-[var(--accent-soft)] text-[var(--accent-primary)] text-[9px] font-bold uppercase tracking-wider">
                        Admin
                      </span>
                    )}
                  </div>
                  <span className="text-[11px] text-[var(--text-secondary)] truncate">
                    {userEmail}
                  </span>
                </div>
              </div>
              {onLogout && (
                <button
                  type="button"
                  onClick={onLogout}
                  className="p-1.5 rounded-lg text-[var(--text-secondary)] hover:text-[#FB7185] hover:bg-[var(--bg-elevated)] focus:outline-none focus:ring-2 focus:ring-[var(--accent-primary)] transition-colors cursor-pointer"
                  title="Sign out"
                  aria-label="Sign out of account"
                >
                  <LogOut className="h-4 w-4" />
                </button>
              )}
            </div>
          )}
        </div>
      </aside>

      {/* Mobile Navigation Drawer */}
      {mobileMenuOpen && (
        <div className="md:hidden fixed inset-0 z-50 flex">
          <div
            className="fixed inset-0 bg-black/60 backdrop-blur-xs animate-fade-in"
            onClick={() => setMobileMenuOpen(false)}
            aria-hidden="true"
          />
          <div className="relative flex flex-col w-72 max-w-[85vw] bg-[var(--bg-sidebar)] border-r border-[var(--border-graphite)] py-4 shadow-2xl z-10 animate-drawer-in">
            <div className="flex items-center justify-between px-5 pb-4 border-b border-[var(--border-graphite)]">
              <div className="flex items-center gap-2.5">
                <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-[var(--accent-soft)] border border-[var(--accent-primary)]/30 text-[var(--accent-primary)]">
                  <Shield className="h-4 w-4" />
                </div>
                <span className="font-semibold text-sm text-[var(--text-primary)]">
                  AccessGuard AI
                </span>
              </div>
              <button
                type="button"
                onClick={() => setMobileMenuOpen(false)}
                className="p-1.5 rounded-lg text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-elevated)]"
                aria-label="Close navigation drawer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <nav
              className="flex-1 px-3 py-4 space-y-4 overflow-y-auto"
              aria-label="Mobile Navigation"
            >
              {groupedSections.map((section) => {
                const items = navItems.filter((item) => item.section === section.key);
                if (items.length === 0) return null;
                return (
                  <div key={section.key} className="space-y-1">
                    <div className="px-3 pb-1 text-[10px] font-bold tracking-widest uppercase text-[var(--text-muted)]">
                      {section.label}
                    </div>
                    {items.map((item) => {
                      const Icon = item.icon;
                      const isActive = location.pathname.startsWith(item.href);
                      return (
                        <NavLink
                          key={item.href}
                          to={item.href}
                          onClick={() => setMobileMenuOpen(false)}
                          className={cn(
                            "flex items-center gap-3 px-3 py-2 text-sm font-medium rounded-lg transition-colors",
                            isActive
                              ? "bg-[var(--accent-soft)] text-[var(--accent-primary)] font-semibold border border-[var(--accent-primary)]/25"
                              : "text-[var(--text-secondary)] hover:bg-[var(--bg-elevated)] hover:text-[var(--text-primary)]"
                          )}
                        >
                          <Icon className="h-4 w-4 shrink-0" />
                          <span>{item.title}</span>
                        </NavLink>
                      );
                    })}
                  </div>
                );
              })}
            </nav>
            <div className="px-4 pt-3 border-t border-[var(--border-graphite)] space-y-2">
              <div className="px-2 py-1 text-xs text-[var(--text-secondary)] truncate">
                Signed in as <strong className="text-[var(--text-primary)]">{displayName}</strong>
              </div>
              {onLogout && (
                <button
                  type="button"
                  onClick={() => {
                    setMobileMenuOpen(false);
                    onLogout();
                  }}
                  className="flex w-full items-center gap-2.5 px-3 py-2 text-sm font-medium text-[#FB7185] rounded-lg hover:bg-rose-500/10"
                >
                  <LogOut className="h-4 w-4" />
                  <span>Sign out</span>
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Main Content Area with Top Header */}
      <div
        className={cn(
          "flex-1 flex flex-col min-w-0 bg-[var(--bg-app)] transition-[padding-left] duration-200 ease-out",
          sidebarCollapsed ? "md:pl-[74px]" : "md:pl-64"
        )}
      >
        {/* Desktop Top Navigation Bar (Every control performs a real action) */}
        <header className="hidden md:flex h-14 items-center justify-between px-8 bg-[var(--bg-sidebar)]/85 backdrop-blur-md border-b border-[var(--border-graphite)] sticky top-0 z-20">
          <div className="flex items-center gap-2 text-xs text-[var(--text-secondary)]">
            <Link to="/app/overview" className="hover:text-[var(--text-primary)] transition-colors">
              Workspace
            </Link>
            <ChevronRight className="h-3.5 w-3.5 text-[var(--text-secondary)]" />
            <span className="text-[var(--accent-primary)] font-semibold">{currentNav.title}</span>
          </div>

          <div className="flex items-center gap-2.5">
            {isAdmin && (
              <Link
                to="/app/admin"
                className="flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[var(--accent-soft)] border border-[var(--accent-primary)]/30 text-[11px] font-semibold text-[var(--accent-primary)] hover:brightness-110 transition-all"
              >
                <UserCog className="h-3.5 w-3.5" />
                <span>Admin Console</span>
              </Link>
            )}
            <Link
              to="/app/scans"
              className="flex items-center gap-2 px-2.5 py-1 rounded-full bg-[var(--bg-card)] border border-[var(--border-graphite)] hover:border-[var(--accent-primary)]/45 text-[11px] text-[var(--text-secondary)] hover:text-[var(--text-primary)] transition-colors"
              title="View active scans & axe-core engine runs"
            >
              <span className="relative flex h-2 w-2">
                <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-[var(--accent-primary)] opacity-75" />
                <span className="relative inline-flex rounded-full h-2 w-2 bg-[var(--accent-primary)]" />
              </span>
              <span>Scanner Ready</span>
            </Link>
            <ThemeToggle />
          </div>
        </header>

        {/* Main Workspace */}
        <main
          id="main-content"
          className="flex-1 p-4 pb-20 sm:p-6 sm:pb-20 md:p-8 md:pb-8 max-w-7xl mx-auto w-full min-w-0"
        >
          <Suspense
            fallback={
              <div className="flex min-h-[50vh] w-full items-center justify-center p-8">
                <div className="flex flex-col items-center gap-3">
                  <div className="h-8 w-8 animate-spin rounded-full border-2 border-[var(--accent-primary)] border-t-transparent" />
                  <span className="text-xs text-[var(--text-secondary)]">Loading module...</span>
                </div>
              </div>
            }
          >
            <div key={location.pathname} className="animate-fade-up">
              <Outlet />
            </div>
          </Suspense>
        </main>
      </div>

      {/* Mobile Bottom Quick-Navigation Bar */}
      <nav
        className="md:hidden fixed bottom-0 inset-x-0 z-30 bg-[var(--bg-sidebar)]/95 backdrop-blur-md border-t border-[var(--border-graphite)] grid grid-cols-5 h-14"
        aria-label="Mobile Quick Navigation"
      >
        {mobileQuickItems.map((item) => {
          const Icon = item.icon;
          const isActive = location.pathname.startsWith(item.href);
          return (
            <NavLink
              key={item.href}
              to={item.href}
              className={cn(
                "flex flex-col items-center justify-center gap-0.5 text-[10px] font-medium transition-colors",
                isActive ? "text-[var(--accent-primary)] font-semibold" : "text-[var(--text-secondary)]"
              )}
            >
              <Icon className="h-4 w-4" />
              <span className="truncate max-w-full px-1">{item.title}</span>
            </NavLink>
          );
        })}
        <button
          type="button"
          onClick={() => setMobileMenuOpen(true)}
          className="flex flex-col items-center justify-center gap-0.5 text-[10px] font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
          aria-label="Open full navigation drawer"
        >
          <Menu className="h-4 w-4" />
          <span>More</span>
        </button>
      </nav>
    </div>
  );
}
