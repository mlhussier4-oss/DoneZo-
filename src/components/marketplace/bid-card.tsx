import Link from "next/link";
import { BadgeCheck, ChevronDown, ExternalLink, Globe } from "lucide-react";
import { reviewPhotoUrl } from "@/lib/review-photos";
import { ProviderAvatar } from "@/components/marketplace/provider-avatar";
import { Rating } from "@/components/marketplace/stars";
import { Badge } from "@/components/ui/badge";
import { InsuredBadge } from "./insured-badge";
import { RespondsFastBadge } from "./fast-badge";
import { paymentMethodName } from "@/config/marketplace";
import { formatMoney } from "@/lib/format";
import { publicMediaUrl } from "@/lib/marketplace/queries";
import type { BidCardData } from "@/lib/marketplace/types";

/** One provider's sealed bid, as the customer sees it. The "choose" button goes in `children`. */
export function BidCard({ bid: b, children }: { bid: BidCardData; children?: React.ReactNode }) {
  return (
    <div className="space-y-4 rounded-lg border border-border bg-card p-4 shadow-sm sm:p-5" data-testid="bid-card">
      <div className="flex items-start gap-3">
        <ProviderAvatar name={b.business.name} logoPath={b.business.logo_path} />
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <Link href={`/pros/${b.business.id}`} className="font-semibold hover:text-primary hover:underline">{b.business.name}</Link>
            {b.business.verified ? <Badge tone="success"><BadgeCheck className="size-3.5" aria-hidden />Verified</Badge> : null}
            {b.business.insured ? <InsuredBadge /> : null}
            {b.business.stats?.responds_fast ? <RespondsFastBadge /> : null}
          </div>
          <Rating rating={b.business.stats.rating} count={b.business.stats.review_count} />
          <p className="text-sm text-muted-foreground">
            {b.business.stats.completed_jobs} {b.business.stats.completed_jobs === 1 ? "job" : "jobs"} on HomeHire
            {b.business.years_experience ? ` · ${b.business.years_experience} yrs experience` : ""}
          </p>
        </div>
        <p className="text-2xl font-bold tabular-nums text-primary">{formatMoney(b.price_cents)}</p>
      </div>
      <dl className="grid gap-3 text-sm sm:grid-cols-2">
        {b.included ? <div><dt className="text-xs font-medium uppercase tracking-wide text-muted-foreground">Included</dt><dd className="whitespace-pre-wrap">{b.included}</dd></div> : null}
        <div><dt className="text-xs font-medium uppercase tracking-wide text-muted-foreground">Can do it</dt><dd>{b.availability}</dd></div>
        {b.exclusions ? <div><dt className="text-xs font-medium uppercase tracking-wide text-muted-foreground">Not included</dt><dd>{b.exclusions}</dd></div> : null}
        {b.additional_charges ? <div><dt className="text-xs font-medium uppercase tracking-wide text-muted-foreground">Possible extra charges</dt><dd>{b.additional_charges}</dd></div> : null}
      </dl>
      {b.message ? <p className="rounded-lg bg-muted p-3 text-sm">&ldquo;{b.message}&rdquo;</p> : null}
      {b.business.portfolio.length ? (
        <div className="flex gap-2">
          {b.business.portfolio.slice(0, 3).map((p) => (
            // eslint-disable-next-line @next/next/no-img-element -- public portfolio photo
            <img key={p} src={publicMediaUrl(p)!} alt={`Past work by ${b.business.name}`} className="size-16 rounded-lg object-cover" />
          ))}
        </div>
      ) : null}
      {b.business.accepted_payment_methods.length ? (
        <p className="text-xs text-muted-foreground">Accepts: {b.business.accepted_payment_methods.map(paymentMethodName).join(", ")}</p>
      ) : null}
      <QuickLook business={b.business} />
      {children}
    </div>
  );
}

/**
 * "Quick look" (owner request 2026-12-05): the pro's profile right on the bid, so homeowners can decide without
 * leaving the page: about, website, work photos and their latest reviews (with photos).
 */
export function QuickLook({ business: biz }: { business: BidCardData["business"] }) {
  const reviews = biz.recent_reviews ?? [];
  const hasMore = Boolean(biz.description || biz.website || biz.portfolio.length > 3 || reviews.length);
  return (
    <details className="group rounded-lg border border-border" data-testid="quick-look">
      <summary className="flex cursor-pointer list-none items-center justify-between gap-2 px-3 py-2.5 text-sm font-semibold text-primary marker:hidden">
        <span>Quick look: {reviews.length ? "reviews, " : ""}photos and more about {biz.name}</span>
        <ChevronDown className="size-4 shrink-0 transition-transform group-open:rotate-180" aria-hidden />
      </summary>
      <div className="space-y-4 border-t border-border p-3 text-sm">
        {biz.description ? <p className="whitespace-pre-wrap">{biz.description}</p> : null}
        {biz.website ? (
          <a href={biz.website} target="_blank" rel="nofollow ugc noopener noreferrer" className="inline-flex items-center gap-1 font-medium text-primary hover:underline">
            <Globe className="size-4" aria-hidden />{siteLabel(biz.website)}
          </a>
        ) : null}
        {biz.portfolio.length > 3 ? (
          <div className="grid grid-cols-3 gap-2 sm:grid-cols-6">
            {biz.portfolio.map((p) => (
              // eslint-disable-next-line @next/next/no-img-element -- public portfolio photo
              <img key={p} src={publicMediaUrl(p)!} alt={`Past work by ${biz.name}`} className="aspect-square w-full rounded-lg object-cover" loading="lazy" />
            ))}
          </div>
        ) : null}
        {reviews.length ? (
          <ul className="space-y-3">
            {reviews.map((r, i) => (
              <li key={i} className="space-y-1 rounded-lg bg-muted p-3">
                <div className="flex items-center justify-between gap-2"><Rating rating={r.rating} count={1} /><span className="text-xs text-muted-foreground">{r.author}</span></div>
                {r.comment ? <p>{r.comment}</p> : null}
                {r.photos?.length ? (
                  <div className="flex gap-2">
                    {r.photos.map((ph, j) => (
                      // eslint-disable-next-line @next/next/no-img-element -- public review photo
                      <img key={ph} src={reviewPhotoUrl(ph)} alt={`Photo ${j + 1} from ${r.author}'s review`} className="size-16 rounded-lg object-cover" loading="lazy" />
                    ))}
                  </div>
                ) : null}
              </li>
            ))}
          </ul>
        ) : <p className="text-muted-foreground">No reviews yet. {biz.name} is new to HomeHire.</p>}
        {!hasMore ? <p className="text-muted-foreground">This pro hasn&apos;t added more details yet.</p> : null}
        <Link href={`/pros/${biz.id}`} target="_blank" className="inline-flex items-center gap-1 font-medium text-primary hover:underline">
          See full profile <ExternalLink className="size-3.5" aria-hidden />
        </Link>
      </div>
    </details>
  );
}

const siteLabel = (url: string) => { try { return new URL(url).hostname.replace(/^www\./, ""); } catch { return "Website"; } };
