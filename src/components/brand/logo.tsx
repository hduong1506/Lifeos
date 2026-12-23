"use client";

import { cn } from "@/lib/utils";

interface LifeOSLogoProps {
  size?: number;
  showWordmark?: boolean;
  className?: string;
}

/**
 * Vector rendition of the official LIFEOS geometric emblem:
 * interlocking L + inverted-L frame with a warm bronze core dot (#A47C54).
 */
export function LifeOSLogo({ size = 28, showWordmark = true, className }: LifeOSLogoProps) {
  return (
    <span className={cn("inline-flex items-center gap-2.5 select-none", className)}>
      <svg
        width={size}
        height={size}
        viewBox="0 0 100 100"
        fill="none"
        aria-hidden="true"
        className="shrink-0 drop-shadow-[0_1px_2px_rgba(0,0,0,0.08)]"
      >
        <path d="M12 12H33V67H88V88H12V12Z" className="fill-fg" />
        <path d="M42 12H88V58H67V33H42V12Z" className="fill-fg" />
        <circle cx="50" cy="50" r="12" className="fill-accent" />
      </svg>
      {showWordmark && (
        <span className="text-[13px] font-bold tracking-[0.22em] uppercase text-fg">
          LIFEOS
        </span>
      )}
    </span>
  );
}
