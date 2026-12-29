"use client";

import { useState, useTransition } from "react";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Form, useFormAction } from "@/components/ui/form";
import { FormAlert } from "@/components/ui/form-alert";
import { Field, Input } from "@/components/ui/input";
import { SubmitButton } from "@/components/ui/submit-button";
import { centsToInput } from "@/lib/format";
import { idle } from "@/lib/forms";
import { BID_MAX_DAYS_AHEAD, BID_WINDOW_LABELS, BID_WINDOWS, VISIT_TIMES } from "@/lib/marketplace/bid-options";
import { offerQuoteVisit, saveBid, withdrawBid, withdrawQuoteVisit } from "../../actions";

export type ExistingBid = {
  id: string;
  price_cents: number;
  included: string | null;
  availability: string;
  available_on: string | null;
  available_window: string | null;
  exclusions: string | null;
  additional_charges: string | null;
  message: string | null;
};

export function BidForm({ requestId, bid, afterVisit = false }: { requestId: string; bid: ExistingBid | null; afterVisit?: boolean }) {
  const [state, form] = useFormAction(saveBid.bind(null, requestId, bid?.id ?? null), idle);
  const e = state.fieldErrors ?? {};
  return (
    <Form form={form} className="space-y-4" noValidate>
      <Field label="Your price ($)" htmlFor="price" hint="The total the customer pays. It can only change later if the customer approves." error={e.price}>
        <Input id="price" name="price" inputMode="decimal" defaultValue={bid ? centsToInput(bid.price_cents) : ""} className="text-lg font-semibold" />
      </Field>
      <Field label="Day you can do it" htmlFor="available_on" error={e.available_on}>
        <Input id="available_on" name="available_on" type="date" min={dayFromToday(0)} max={dayFromToday(BID_MAX_DAYS_AHEAD)}
          defaultValue={bid?.available_on ?? ""} className="text-base" />
      </Field>
      <fieldset className="space-y-2">
        <legend className="text-sm font-medium">Time of day</legend>
        <div className="grid grid-cols-2 gap-2">
          {BID_WINDOWS.map((w) => (
            <label key={w} className="flex cursor-pointer items-center gap-2 rounded-lg border border-input bg-card px-3 py-2.5 text-sm has-checked:border-primary has-checked:bg-primary/5">
              <input type="radio" name="available_window" value={w} defaultChecked={bid?.available_window === w} className="accent-primary" />
              {BID_WINDOW_LABELS[w]}
            </label>
          ))}
        </div>
        {e.available_window ? <p className="text-sm text-destructive">{e.available_window}</p> : null}
      </fieldset>
      <FormAlert state={state} />
      <SubmitButton size="lg">{bid ? "Update bid" : "Send bid"}</SubmitButton>
      <p className="text-xs text-muted-foreground">{afterVisit
        ? "Your bid is just your price and when you can do it. Other providers never see it. The homeowner compares the prices from every pro they invited and picks one."
        : "Your bid is just your price and when you can do it. Other providers never see it. You can message the customer once they pick you and you confirm."}</p>
    </Form>
  );
}

export function WithdrawBidButton({ bidId }: { bidId: string }) {
  const [pending, start] = useTransition();
  const [error, setError] = useState<string>();
  return (
    <>
      <Button variant="ghost" size="sm" disabled={pending}
        onClick={() => confirm("Withdraw your bid?") && start(async () => setError((await withdrawBid(bidId)).error))}>
        Withdraw bid
      </Button>
      {error ? <Alert tone="error">{error}</Alert> : null}
    </>
  );
}

/** In-person quotes: offer to come out and look, picking the times you can come (no text, owner decision 2026-12-29). */
export function VisitOfferForm({ requestId, visit }: { requestId: string; visit: { availability: string } | null }) {
  const [state, form] = useFormAction(offerQuoteVisit.bind(null, requestId), idle);
  const e = state.fieldErrors ?? {};
  const chosen = new Set((visit?.availability ?? "").split(", "));
  return (
    <Form form={form} className="space-y-4" noValidate>
      <fieldset className="space-y-2">
        <legend className="text-sm font-medium">When you can come out to look</legend>
        <div className="grid grid-cols-2 gap-2">
          {VISIT_TIMES.map((t) => (
            <label key={t} className="flex cursor-pointer items-center gap-2 rounded-lg border border-input bg-card px-3 py-2.5 text-sm has-checked:border-primary has-checked:bg-primary/5">
              <input type="checkbox" name="times" value={t} defaultChecked={chosen.has(t)} className="accent-primary" />
              {t}
            </label>
          ))}
        </div>
        {e.times ? <p className="text-sm text-destructive">{e.times}</p> : null}
      </fieldset>
      <FormAlert state={state} />
      <SubmitButton size="lg">{visit ? "Update offer" : "Offer a quote visit"}</SubmitButton>
      <p className="text-xs text-muted-foreground">You can message the homeowner once they invite you out. Their address stays private until they share it.</p>
    </Form>
  );
}

export function WithdrawVisitButton({ visitId }: { visitId: string }) {
  const [pending, start] = useTransition();
  const [error, setError] = useState<string>();
  return (
    <>
      <Button variant="ghost" size="sm" disabled={pending}
        onClick={() => confirm("Take back your offer to come out?") && start(async () => setError((await withdrawQuoteVisit(visitId)).error))}>
        Take back offer
      </Button>
      {error ? <Alert tone="error">{error}</Alert> : null}
    </>
  );
}

/** A yyyy-mm-dd date N days from today, for the date picker's limits. */
function dayFromToday(days: number): string {
  const d = new Date();
  d.setDate(d.getDate() + days);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}
