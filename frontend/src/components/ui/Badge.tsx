import React from "react";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "../../lib/utils";

const badgeVariants = cva(
  "inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium transition-all duration-200 select-none hover:brightness-105",
  {
    variants: {
      variant: {
        default: "bg-[var(--bg-elevated)] text-[var(--text-secondary)] border border-[var(--border-graphite)]",
        primary: "bg-[var(--accent-soft)] text-[var(--accent-primary)] border border-[var(--accent-primary)]/30 font-semibold",
        secondary: "bg-[var(--bg-elevated)] text-[var(--text-primary)] border border-[var(--border-graphite)]",
        success: "bg-emerald-500/15 text-[#34D399] border border-emerald-500/30 font-medium",
        warning: "bg-amber-500/15 text-[#FBBF24] border border-amber-500/30 font-medium",
        critical: "bg-rose-500/15 text-[#FB7185] border border-rose-500/30 font-semibold",
        serious: "bg-orange-500/15 text-orange-400 border border-orange-500/30 font-semibold",
        moderate: "bg-amber-500/15 text-[#FBBF24] border border-amber-500/30 font-medium",
        minor: "bg-stone-500/15 text-stone-300 border border-stone-500/30 [[data-theme=light]_&]:text-stone-700 font-medium",
        outline: "border border-[var(--border-graphite)] text-[var(--text-secondary)]",
      },
    },
    defaultVariants: {
      variant: "default",
    },
  }
);

export interface BadgeProps
  extends React.HTMLAttributes<HTMLSpanElement>,
    VariantProps<typeof badgeVariants> {}

export function Badge({ className, variant, ...props }: BadgeProps) {
  return <span className={cn(badgeVariants({ variant }), className)} {...props} />;
}
