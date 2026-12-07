import { Moon, Sun } from "lucide-react";
import { useTheme } from "../../context/ThemeContext";

export function ThemeToggle({ className = "" }: { className?: string }) {
  const { theme, resolvedTheme, toggleTheme } = useTheme();

  return (
    <button
      type="button"
      onClick={toggleTheme}
      className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-elevated)] border border-[var(--border-graphite)] transition-all focus:outline-none focus:ring-2 focus:ring-[var(--accent-primary)] ${className}`}
      aria-label={`Current theme is ${theme}. Click to switch to ${resolvedTheme === "dark" ? "light" : "dark"} mode.`}
      title={`Switch to ${resolvedTheme === "dark" ? "Warm Stone Light" : "Obsidian Dark"} theme`}
    >
      {resolvedTheme === "dark" ? (
        <>
          <Sun className="h-3.5 w-3.5 text-amber-400" />
          <span className="hidden xl:inline">Light</span>
        </>
      ) : (
        <>
          <Moon className="h-3.5 w-3.5 text-[var(--accent-primary)]" />
          <span className="hidden xl:inline">Dark</span>
        </>
      )}
    </button>
  );
}
