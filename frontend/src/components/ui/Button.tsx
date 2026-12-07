import React from "react";
import { cva, type VariantProps } from "class-variance-authority";
import { Loader2 } from "lucide-react";
import { cn } from "../../lib/utils";

const buttonVariants = cva(
  "inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-lg text-sm font-medium transition-all duration-200 ease-out focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-primary)] focus-visible:ring-offset-2 focus-visible:ring-offset-[var(--bg-app)] disabled:pointer-events-none disabled:opacity-50 select-none cursor-pointer",
  {
    variants: {
      variant: {
        default:
          "bg-[var(--accent-primary)] text-[var(--accent-contrast-fg)] font-semibold hover:bg-[var(--accent-hover)] hover:-translate-y-[1px] shadow-sm hover:shadow-[0_8px_20px_-6px_rgba(16,185,129,0.45)] active:translate-y-0 active:scale-[0.98]",
        secondary:
          "bg-[var(--bg-elevated)] text-[var(--text-primary)] hover:brightness-95 border border-[var(--border-graphite)] hover:border-[var(--accent-primary)]/45 hover:-translate-y-[1px] shadow-xs active:translate-y-0 active:scale-[0.98]",
        outline:
          "border border-[var(--border-graphite)] bg-[var(--bg-input)] text-[var(--text-primary)] hover:bg-[var(--bg-elevated)] hover:border-[var(--accent-primary)]/50 hover:text-[var(--accent-primary)] hover:-translate-y-[1px] active:translate-y-0 active:scale-[0.98]",
        ghost:
          "text-[var(--text-secondary)] hover:bg-[var(--bg-elevated)] hover:text-[var(--text-primary)] active:scale-[0.98]",
        destructive:
          "bg-rose-500/15 text-[#FB7185] hover:bg-rose-500/25 border border-rose-500/30 hover:border-rose-400/50 hover:-translate-y-[1px] active:translate-y-0 active:scale-[0.98] focus-visible:ring-rose-500",
        link:
          "text-[var(--accent-primary)] underline-offset-4 hover:underline p-0 h-auto hover:text-[var(--accent-hover)]",
        success:
          "bg-emerald-500/15 text-[#34D399] hover:bg-emerald-500/25 border border-emerald-500/30 hover:border-emerald-400/50 hover:-translate-y-[1px] active:translate-y-0 active:scale-[0.98]",
      },
      size: {
        sm: "h-8 px-3 text-xs rounded-md",
        md: "h-9 px-4 py-2",
        lg: "h-10 px-5 text-base rounded-lg",
        icon: "h-9 w-9",
      },
    },
    defaultVariants: {
      variant: "default",
      size: "md",
    },
  }
);

export interface ButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement>,
    VariantProps<typeof buttonVariants> {
  isLoading?: boolean;
}

export const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant, size, isLoading, children, disabled, ...props }, ref) => {
    return (
      <button
        ref={ref}
        className={cn(buttonVariants({ variant, size, className }))}
        disabled={disabled || isLoading}
        aria-busy={isLoading ? "true" : undefined}
        {...props}
      >
        {isLoading && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}
        {children}
      </button>
    );
  }
);

Button.displayName = "Button";
