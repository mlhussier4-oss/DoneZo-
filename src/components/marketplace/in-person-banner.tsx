import { Footprints } from "lucide-react";
import { cn } from "@/lib/utils";

/** Shown above in-person quote jobs on the pro's job board and job page (owner request 2026-12-29). */
export function InPersonBanner({ className, compact = false }: { className?: string; compact?: boolean }) {
  return (
    <div className={cn("flex items-start gap-2 rounded-lg bg-cta px-3 py-2 text-sm font-semibold text-cta-foreground", className)} data-testid="in-person-banner">
      <Footprints className="mt-0.5 size-4 shrink-0" aria-hidden />
      <span>
        In-person quote requested
        {compact ? null : <span className="block font-normal">No bids from photos. Offer a quote visit; if the homeowner invites you out, a chat opens to set a time, then you send your price.</span>}
      </span>
    </div>
  );
}
