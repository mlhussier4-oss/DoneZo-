import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { createClient } from "@/lib/supabase/server";

type Day = { day: string; providers: number; customers: number };
type Activity = {
  today: string;
  providers_total: number; customers_total: number;
  providers_today: number; customers_today: number;
  providers_ever: number; customers_ever: number;
  daily: Day[];
};

const dayLabel = (iso: string, today: string) =>
  iso === today ? "Today" : new Date(`${iso}T12:00:00Z`).toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric", timeZone: "UTC" });

/** "X of Y" with the bigger number and a plain label underneath. */
function Count({ label, active, total, of }: { label: string; active: number; total: number; of: string }) {
  return (
    <div className="rounded-lg bg-muted/60 p-4">
      <p className="text-sm font-medium text-muted-foreground">{label}</p>
      <p className="mt-1 text-3xl font-bold tabular-nums">
        {active}<span className="text-lg font-semibold text-muted-foreground"> / {total}</span>
      </p>
      <p className="text-xs text-muted-foreground">{of}</p>
    </div>
  );
}

/**
 * Who's using HomeHire (owner request 2026-12-30): providers and homeowners who used the site signed in,
 * today and over all time, next to how many there are, plus a per-day feed. The dashboard refreshes every
 * 15 seconds, so these numbers are live.
 */
export async function ActivityCard() {
  const { data, error } = await (await createClient()).rpc("admin_activity", { p_days: 30 });
  if (error || !data) throw new Error("Could not load activity.");
  const d = data as unknown as Activity;
  const max = Math.max(1, ...d.daily.map((x) => Math.max(x.providers, x.customers)));

  return (
    <Card className="mt-4" data-testid="activity">
      <CardHeader>
        <CardTitle>Who&apos;s using HomeHire</CardTitle>
        <CardDescription>People who used the site while signed in (Austin time). Live: updates every 15 seconds.</CardDescription>
      </CardHeader>
      <CardContent className="space-y-6">
        <div className="grid gap-4 md:grid-cols-2">
          <section aria-labelledby="act-today" className="rounded-xl border border-border p-4">
            <h3 id="act-today" className="mb-3 font-semibold">Today</h3>
            <div className="grid grid-cols-2 gap-3" data-testid="activity-today">
              <Count label="Providers logged in" active={d.providers_today} total={d.providers_total} of="of all providers" />
              <Count label="Homeowners logged in" active={d.customers_today} total={d.customers_total} of="of all homeowners" />
            </div>
          </section>
          <section aria-labelledby="act-all" className="rounded-xl border border-border p-4">
            <h3 id="act-all" className="mb-3 font-semibold">All time</h3>
            <div className="grid grid-cols-2 gap-3" data-testid="activity-all-time">
              <Count label="Providers who have logged in" active={d.providers_ever} total={d.providers_total} of="of all providers" />
              <Count label="Homeowners who have logged in" active={d.customers_ever} total={d.customers_total} of="of all homeowners" />
            </div>
          </section>
        </div>

        <section aria-labelledby="act-feed">
          <div className="mb-2 flex flex-wrap items-baseline justify-between gap-2">
            <h3 id="act-feed" className="font-semibold">Per day, last 30 days</h3>
            <p className="flex gap-4 text-xs text-muted-foreground">
              <span className="flex items-center gap-1.5"><span className="size-2.5 rounded-sm bg-cta" aria-hidden />Homeowners</span>
              <span className="flex items-center gap-1.5"><span className="size-2.5 rounded-sm bg-primary" aria-hidden />Providers</span>
            </p>
          </div>
          <ul className="max-h-96 divide-y divide-border overflow-y-auto rounded-xl border border-border text-sm" data-testid="activity-feed">
            {d.daily.map((x) => (
              <li key={x.day} className={x.day === d.today ? "bg-accent-soft/60" : undefined}>
                <div className="grid grid-cols-[6.5rem_minmax(0,1fr)] items-center gap-3 px-3 py-2 sm:grid-cols-[8rem_minmax(0,1fr)]">
                  <span className="font-medium">{dayLabel(x.day, d.today)}</span>
                  <div className="space-y-1">
                    <Bar value={x.customers} max={max} className="bg-cta" label={x.customers === 1 ? "homeowner" : "homeowners"} />
                    <Bar value={x.providers} max={max} className="bg-primary" label={x.providers === 1 ? "provider" : "providers"} />
                  </div>
                </div>
              </li>
            ))}
          </ul>
          <p className="mt-2 text-xs text-muted-foreground">Counting started on December 29, 2026. Earlier days show each account&apos;s most recent sign-in only.</p>
        </section>
      </CardContent>
    </Card>
  );
}

function Bar({ value, max, className, label }: { value: number; max: number; className: string; label: string }) {
  return (
    <div className="flex items-center gap-2">
      <div className="h-2.5 flex-1 rounded-full bg-muted">
        <div className={`h-2.5 rounded-full ${className}`} style={{ width: `${(value / max) * 100}%` }} />
      </div>
      <span className="w-24 shrink-0 text-xs tabular-nums text-muted-foreground"><b className="text-foreground">{value}</b> {label}</span>
    </div>
  );
}
