import { cn } from "@/lib/utils";
import { YoraitoLockup } from "./YoraitoLockup";

export type BrandMarkProps = {
  className?: string;
  compact?: boolean;
  wordmark?: string;
  /** Show the "yoraitowork" lockup instead of the glyph and the typed name; the name stays for screen readers. */
  lockup?: boolean;
};

export function BrandMark({ className, compact = false, wordmark = "Yoraito", lockup = false }: BrandMarkProps) {
  if (lockup && !compact) {
    return (
      <span className={cn("yp-brand-mark yp-brand-mark--lockup", className)} aria-label={wordmark} data-testid="brand-mark">
        <YoraitoLockup className="yp-brand-lockup" />
        <span className="sr-only">{wordmark}</span>
      </span>
    );
  }
  return (
    <span
      className={cn("yp-brand-mark", compact && "yp-brand-mark--compact", className)}
      aria-label={wordmark}
      data-testid="brand-mark"
    >
      <span className="yp-brand-mark__glyph" aria-hidden="true">
        {/* The Yoraito Labs mark (lockups v2): a gold ring and arc with a paper check, strokes thickened for 18 px. */}
        <svg viewBox="0 0 100 100" width="18" height="18" fill="none">
          <circle cx="50" cy="50" r="38.5" stroke="currentColor" strokeWidth="6" />
          <path d="M50,18.2 A31.8,31.8 0 0 1 81.8,50" stroke="currentColor" strokeWidth="6" strokeLinecap="round" />
          <path d="M33.5,50.3 L45.3,62 L70.4,36.9" stroke="#FAF8F3" strokeWidth="10" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      </span>
      {compact ? null : <span className="yp-brand-mark__word">{wordmark}</span>}
    </span>
  );
}
