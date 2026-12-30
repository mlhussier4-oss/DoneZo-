"use client";

import { useEffect, useRef, useState } from "react";
import { createBrowserSupabase } from "@/lib/supabase/client";

type Counts = { pros: number; pros_today: number; pros_30d: number; homeowners: number; homeowners_today: number; homeowners_30d: number };
type Period = "today" | "30d";
const PERIODS: { id: Period; label: string }[] = [{ id: "today", label: "Today" }, { id: "30d", label: "Last 30 days" }];

/** Big number that briefly lights up when a new account arrives. */
function Counter({ label, value, total, grew, period, tone, testId }: { label: string; value: number; total: number; grew: boolean; period: Period; tone: "navy" | "yellow"; testId: string }) {
  const navy = tone === "navy";
  return (
    <div
      data-testid={testId}
      className={`rounded-2xl p-6 transition-shadow ${navy ? "bg-[#14213d] text-white" : "bg-[#f5c21b] text-[#14213d]"} ${grew ? "ring-4 ring-green-500" : ""}`}
    >
      <p className="text-base font-semibold">{label}</p>
      <p className={`text-sm ${navy ? "text-white/80" : "text-[#14213d]/80"}`}>{period === "today" ? "created today" : "created in the last 30 days"}</p>
      <p className="mt-2 text-6xl font-extrabold tabular-nums leading-none sm:text-7xl" data-testid={`${testId}-value`} aria-live="polite">{value.toLocaleString("en-US")}</p>
      <p className={`mt-3 text-sm font-medium ${navy ? "text-white/80" : "text-[#14213d]/80"}`}>
        <span className="font-bold">{total.toLocaleString("en-US")}</span> all time
      </p>
      {grew && <p className="mt-3 inline-block rounded-full bg-green-700 px-3 py-1 text-sm font-bold text-white" role="status">New sign-up just now!</p>}
    </div>
  );
}

/** True for 2.5 seconds after the number goes up. */
function useGrew(total: number) {
  const last = useRef(total);
  const [grew, setGrew] = useState(false);
  useEffect(() => {
    const up = total > last.current;
    last.current = total;
    if (!up) return;
    setGrew(true);
    const t = setTimeout(() => setGrew(false), 2500);
    return () => clearTimeout(t);
  }, [total]);
  return grew;
}

/**
 * Owner request 2026-12-30: live count of every pro and every homeowner who has created an account (with an email),
 * side by side at the top of the admin dashboard, with Today / Last 30 days filters (Austin time). Checks every
 * 5 seconds and when the tab comes back into view.
 */
export function AccountCounts({ initial }: { initial: Counts }) {
  const [c, setC] = useState(initial);
  const [period, setPeriod] = useState<Period>("today");
  const prosGrew = useGrew(c.pros);
  const homeGrew = useGrew(c.homeowners);
  useEffect(() => {
    const supabase = createBrowserSupabase();
    let alive = true;
    const load = async () => {
      if (document.visibilityState !== "visible") return;
      const { data } = await supabase.rpc("admin_account_counts");
      if (alive && data) setC(data as unknown as Counts);
    };
    const id = setInterval(load, 5000);
    document.addEventListener("visibilitychange", load);
    return () => { alive = false; clearInterval(id); document.removeEventListener("visibilitychange", load); };
  }, []);
  const today = period === "today";
  return (
    <section aria-label="Accounts created" className="mb-4" data-testid="account-counts">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2 text-sm font-semibold text-muted-foreground">
          <span className="relative flex size-2.5"><span className="absolute inline-flex size-full animate-ping rounded-full bg-green-500 opacity-75 motion-reduce:animate-none" /><span className="relative inline-flex size-2.5 rounded-full bg-green-500" /></span>
          Live · accounts created with an email
        </div>
        <div role="group" aria-label="Time period" className="inline-flex rounded-full border border-border bg-card p-1">
          {PERIODS.map((p) => (
            <button
              key={p.id}
              type="button"
              aria-pressed={period === p.id}
              onClick={() => setPeriod(p.id)}
              className={`min-h-10 rounded-full px-4 text-sm font-semibold ${period === p.id ? "bg-[#14213d] text-white" : "text-foreground hover:bg-muted"}`}
            >
              {p.label}
            </button>
          ))}
        </div>
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <Counter label="Pro accounts" value={today ? c.pros_today : c.pros_30d} total={c.pros} grew={prosGrew} period={period} tone="navy" testId="count-pros" />
        <Counter label="Homeowner accounts" value={today ? c.homeowners_today : c.homeowners_30d} total={c.homeowners} grew={homeGrew} period={period} tone="yellow" testId="count-homeowners" />
      </div>
    </section>
  );
}
