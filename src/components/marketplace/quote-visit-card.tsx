import Link from "next/link";
import { BadgeCheck, CalendarClock } from "lucide-react";
import { ProviderAvatar } from "@/components/marketplace/provider-avatar";
import { Rating } from "@/components/marketplace/stars";
import { Badge } from "@/components/ui/badge";
import { QuickLook } from "./bid-card";
import { InsuredBadge } from "./insured-badge";
import { RespondsFastBadge } from "./fast-badge";
import type { QuoteVisitData } from "@/lib/marketplace/types";

/** A pro's offer to come out for an in-person quote, as the homeowner sees it. The invite button or chat goes in `children`. */
export function QuoteVisitCard({ visit: v, children }: { visit: QuoteVisitData; children?: React.ReactNode }) {
  const b = v.business;
  return (
    <div className="space-y-4 rounded-lg border border-border bg-card p-4 shadow-sm sm:p-5" data-testid="quote-visit-card">
      <div className="flex items-start gap-3">
        <ProviderAvatar name={b.name} logoPath={b.logo_path} />
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <Link href={`/pros/${b.id}`} className="font-semibold hover:text-primary hover:underline">{b.name}</Link>
            {b.verified ? <Badge tone="success"><BadgeCheck className="size-3.5" aria-hidden />Verified</Badge> : null}
            {b.insured ? <InsuredBadge /> : null}
            {b.stats?.responds_fast ? <RespondsFastBadge /> : null}
          </div>
          <Rating rating={b.stats.rating} count={b.stats.review_count} />
          <p className="text-sm text-muted-foreground">
            {b.stats.completed_jobs} {b.stats.completed_jobs === 1 ? "job" : "jobs"} on HomeHire
            {b.years_experience ? ` · ${b.years_experience} yrs experience` : ""}
          </p>
        </div>
        {v.status === "invited" ? <Badge tone="success">{v.has_bid ? "Price sent" : "Invited"}</Badge> : <Badge tone="primary">Offered a visit</Badge>}
      </div>
      <div className="flex items-start gap-2 text-sm">
        <CalendarClock className="mt-0.5 size-4 shrink-0 text-primary" aria-hidden />
        <p><span className="font-medium">Can come out:</span> {v.availability}</p>
      </div>
      {v.note ? <p className="rounded-lg bg-muted p-3 text-sm">&ldquo;{v.note}&rdquo;</p> : null}
      <QuickLook business={b} />
      {children}
    </div>
  );
}
