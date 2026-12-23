"use client";

import { forwardRef, type ButtonHTMLAttributes } from "react";
import { Loader2 } from "lucide-react";
import { cn } from "@/lib/utils";

type Variant = "primary" | "secondary" | "ghost" | "danger" | "subtle";
type Size = "xs" | "sm" | "md" | "icon";

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: Variant;
  size?: Size;
  loading?: boolean;
}

const VARIANT: Record<Variant, string> = {
  primary:
    "bg-fg text-bg hover:opacity-92 active:scale-[0.96] border border-transparent shadow-[0_2px_10px_-2px_rgba(0,0,0,0.22)]",
  secondary:
    "bg-surface/85 backdrop-blur-md text-fg border border-line hover:border-line-strong hover:bg-surface active:scale-[0.97] shadow-[0_1px_2px_rgba(0,0,0,0.04)]",
  subtle:
    "bg-accent/14 text-accent border border-accent/25 hover:bg-accent/22 active:scale-[0.97]",
  ghost:
    "bg-transparent text-muted hover:text-fg hover:bg-sunken/70 active:scale-[0.96] border border-transparent",
  danger:
    "bg-danger text-white hover:opacity-92 active:scale-[0.96] border border-transparent shadow-sm",
};

const SIZE: Record<Size, string> = {
  xs: "h-7 px-2.5 text-xs gap-1.5 rounded-lg",
  sm: "h-9 px-3.5 text-sm gap-1.5 rounded-xl",
  md: "h-10 px-4 text-sm gap-2 rounded-xl",
  icon: "h-9 w-9 p-0 rounded-xl",
};

export const Button = forwardRef<HTMLButtonElement, ButtonProps>(function Button(
  { className, variant = "secondary", size = "md", loading, disabled, children, type = "button", ...props },
  ref,
) {
  return (
    <button
      ref={ref}
      type={type}
      disabled={disabled || loading}
      className={cn(
        "inline-flex items-center justify-center font-medium transition-all duration-150 ease-out",
        "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/40 focus-visible:ring-offset-1 focus-visible:ring-offset-bg",
        "disabled:opacity-45 disabled:pointer-events-none select-none whitespace-nowrap",
        VARIANT[variant],
        SIZE[size],
        className,
      )}
      {...props}
    >
      {loading && <Loader2 className="h-3.5 w-3.5 animate-spin shrink-0" />}
      {children}
    </button>
  );
});
