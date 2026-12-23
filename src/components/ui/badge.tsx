import { cn } from "@/lib/utils";
import { PALETTE_BADGE } from "@/lib/palette";
import type { PaletteColor } from "@/types/models";

export function Badge({
  children,
  color = "neutral",
  className,
}: {
  children: React.ReactNode;
  color?: PaletteColor;
  className?: string;
}) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 px-2 py-0.5 text-2xs font-medium rounded border whitespace-nowrap",
        PALETTE_BADGE[color],
        className,
      )}
    >
      {children}
    </span>
  );
}
