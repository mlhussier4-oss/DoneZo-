"use client";

import Link from "next/link";
import { useEffect, useId, useRef, useState } from "react";
import { BadgeCheck, Clock, ExternalLink, Zap } from "lucide-react";
import { ProviderAvatar } from "@/components/marketplace/provider-avatar";
import { Rating } from "@/components/marketplace/stars";
import { Badge } from "@/components/ui/badge";
import { InsuredBadge } from "./insured-badge";
import { RespondsFastBadge } from "./fast-badge";
import { paymentMethodName } from "@/config/marketplace";
import { formatMoney } from "@/lib/format";
import { publicMediaUrl } from "@/lib/marketplace/public-media";
import { reviewPhotoUrl } from "@/lib/review-photos";
import type { BidCardData } from "@/lib/marketplace/types";

/** "4 min", "1 hr 5 min", "2 days". */
export function minutesLabel(ms: number): string {
  const min = Math.max(0, Math.floor(ms / 60000));
  if (min < 1) return "under a minute";
  if (min < 60) return `${min} min`;
  const h = Math.floor(min / 60);
  if (h < 24) return `${h} hr${min % 60 ? ` ${min % 60} min` : ""}`;
  const d = Math.floor(h / 24);
  return `${d} ${d === 1 ? "day" : "days"}`;
}

/** The current time, ticking every 30 seconds so "sent 4 min ago" stays true. */
function useNow(): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 30_000);
    return () => clearInterval(t);
  }, []);
  return now;
}

/**
 * The homeowner's bid board (owner request 2026-12-30): a clean line-up, earliest bid first. Each row shows the
 * pro's picture and name, the price, when they can do it and how long ago the bid was sent (and how soon after
 * the job was posted), so homeowners can weigh who bid fastest. Hovering (or tapping) the picture pops up the
 * pro's profile. `actions` holds each bid's Choose button, keyed by bid id.
 */
export function BidLineup({ bids, postedAt, actions }: { bids: BidCardData[]; postedAt: string; actions?: Record<string, React.ReactNode> }) {
  const now = useNow();
  const sorted = [...bids].sort((a, b) => a.created_at.localeCompare(b.created_at));
  const posted = new Date(postedAt).getTime();
  return (
    <ol className="divide-y divide-border overflow-visible rounded-xl border border-border bg-card" data-testid="bid-lineup">
      {sorted.map((b, i) => {
        const sent = new Date(b.created_at).getTime();
        return (
          <li key={b.id} className="grid grid-cols-[auto_minmax(0,1fr)] items-center gap-x-3 gap-y-3 p-3 sm:grid-cols-[auto_minmax(0,1fr)_auto_auto] sm:p-4" data-testid="bid-card">
            <ProfileBubble business={b.business} />
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                <span className="truncate font-semibold">{b.business.name}</span>
                {i === 0 && sorted.length > 1 ? <Badge tone="accent"><Zap className="size-3.5" aria-hidden />First bid</Badge> : null}
              </div>
              <Rating rating={b.business.stats.rating} count={b.business.stats.review_count} />
              <p className="text-sm text-muted-foreground">Can do it: <span className="text-foreground">{b.availability}</span></p>
              <p className="flex items-center gap-1 text-sm text-muted-foreground" data-testid="bid-age">
                <Clock className="size-3.5 shrink-0" aria-hidden />
                <span suppressHydrationWarning>
                  Sent {minutesLabel(now - sent)} ago · {minutesLabel(sent - posted)} after you posted
                </span>
              </p>
            </div>
            <p className="col-start-2 text-2xl font-bold tabular-nums text-primary sm:col-start-auto sm:text-right">{formatMoney(b.price_cents)}</p>
            {actions?.[b.id] ? <div className="col-span-2 sm:col-span-1 sm:w-44">{actions[b.id]}</div> : null}
          </li>
        );
      })}
    </ol>
  );
}

/** The pro's picture. Hover it on a computer, or tap it on a phone, to see their profile. */
function ProfileBubble({ business: biz }: { business: BidCardData["business"] }) {
  const [open, setOpen] = useState(false);
  const wrap = useRef<HTMLDivElement>(null);
  const hide = useRef<ReturnType<typeof setTimeout> | null>(null);
  const id = useId();

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    const onDown = (e: PointerEvent) => { if (!wrap.current?.contains(e.target as Node)) setOpen(false); };
    document.addEventListener("keydown", onKey);
    document.addEventListener("pointerdown", onDown);
    return () => { document.removeEventListener("keydown", onKey); document.removeEventListener("pointerdown", onDown); };
  }, [open]);

  const show = () => { if (hide.current) clearTimeout(hide.current); setOpen(true); };
  const later = () => { hide.current = setTimeout(() => setOpen(false), 150); };
  const reviews = biz.recent_reviews ?? [];

  return (
    <div ref={wrap} className="relative row-span-2 self-start sm:row-span-1 sm:self-center"
      onPointerEnter={(e) => e.pointerType === "mouse" && show()} onPointerLeave={(e) => e.pointerType === "mouse" && later()}>
      <button type="button" onClick={() => setOpen((o) => !o)} aria-expanded={open} aria-controls={id}
        aria-label={`See ${biz.name}'s profile`} className="block rounded-full ring-offset-2 transition hover:ring-2 hover:ring-cta focus-visible:ring-2 focus-visible:ring-primary"
        data-testid="profile-bubble">
        <ProviderAvatar name={biz.name} logoPath={biz.logo_path} />
      </button>
      {open ? (
        <div id={id} role="dialog" aria-label={`${biz.name}'s profile`} data-testid="profile-popup"
          className="absolute top-full left-0 z-30 mt-2 w-[min(22rem,calc(100vw-2.5rem))] space-y-3 rounded-xl border border-border bg-card p-4 text-sm shadow-xl">
          <div className="flex items-start gap-3">
            <ProviderAvatar name={biz.name} logoPath={biz.logo_path} />
            <div className="min-w-0">
              <p className="font-semibold">{biz.name}</p>
              <Rating rating={biz.stats.rating} count={biz.stats.review_count} />
              <p className="text-muted-foreground">
                {biz.stats.completed_jobs} {biz.stats.completed_jobs === 1 ? "job" : "jobs"} on HomeHire
                {biz.years_experience ? ` · ${biz.years_experience} yrs experience` : ""}
              </p>
            </div>
          </div>
          {biz.verified || biz.insured || biz.stats?.responds_fast ? (
            <div className="flex flex-wrap gap-2">
              {biz.verified ? <Badge tone="success"><BadgeCheck className="size-3.5" aria-hidden />Verified</Badge> : null}
              {biz.insured ? <InsuredBadge /> : null}
              {biz.stats?.responds_fast ? <RespondsFastBadge /> : null}
            </div>
          ) : null}
          {biz.description ? <p className="line-clamp-4 whitespace-pre-wrap">{biz.description}</p> : null}
          {biz.portfolio.length ? (
            <div className="grid grid-cols-4 gap-2">
              {biz.portfolio.slice(0, 4).map((p) => (
                // eslint-disable-next-line @next/next/no-img-element -- public portfolio photo
                <img key={p} src={publicMediaUrl(p)!} alt={`Past work by ${biz.name}`} className="aspect-square w-full rounded-lg object-cover" loading="lazy" />
              ))}
            </div>
          ) : null}
          {reviews.length ? (
            <ul className="space-y-2">
              {reviews.slice(0, 2).map((r, i) => (
                <li key={i} className="rounded-lg bg-muted p-2.5">
                  <div className="flex items-center justify-between gap-2"><Rating rating={r.rating} count={1} /><span className="text-xs text-muted-foreground">{r.author}</span></div>
                  {r.comment ? <p className="mt-1 line-clamp-3">{r.comment}</p> : null}
                  {r.photos?.length ? (
                    <div className="mt-1.5 flex gap-1.5">
                      {r.photos.map((ph, j) => (
                        // eslint-disable-next-line @next/next/no-img-element -- public review photo
                        <img key={ph} src={reviewPhotoUrl(ph)} alt={`Photo ${j + 1} from ${r.author}'s review`} className="size-12 rounded-md object-cover" loading="lazy" />
                      ))}
                    </div>
                  ) : null}
                </li>
              ))}
            </ul>
          ) : <p className="text-muted-foreground">No reviews yet. {biz.name} is new to HomeHire.</p>}
          {biz.accepted_payment_methods.length ? (
            <p className="text-xs text-muted-foreground">Accepts: {biz.accepted_payment_methods.map(paymentMethodName).join(", ")}</p>
          ) : null}
          <Link href={`/pros/${biz.id}`} target="_blank" className="inline-flex items-center gap-1 font-medium text-primary hover:underline">
            See full profile <ExternalLink className="size-3.5" aria-hidden />
          </Link>
        </div>
      ) : null}
    </div>
  );
}
