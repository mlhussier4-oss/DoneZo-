"use client";

import { useState, useTransition } from "react";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Form, useFormAction } from "@/components/ui/form";
import { FormAlert } from "@/components/ui/form-alert";
import { Field, Input, Textarea } from "@/components/ui/input";
import { SubmitButton } from "@/components/ui/submit-button";
import { centsToInput } from "@/lib/format";
import { idle } from "@/lib/forms";
import { offerQuoteVisit, saveBid, withdrawBid, withdrawQuoteVisit } from "../../actions";

export type ExistingBid = {
  id: string;
  price_cents: number;
  included: string;
  availability: string;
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
      <Field label="What's included" htmlFor="included" error={e.included}>
        <Textarea id="included" name="included" defaultValue={bid?.included ?? ""} maxLength={2000} className="min-h-20" placeholder="E.g. mow, edge and blow front and back" />
      </Field>
      <Field label="When you can do it" htmlFor="availability" error={e.availability}>
        <Input id="availability" name="availability" defaultValue={bid?.availability ?? ""} maxLength={300} placeholder="E.g. Thursday or Friday morning" />
      </Field>
      <Field label="Not included (optional)" htmlFor="exclusions" error={e.exclusions}>
        <Textarea id="exclusions" name="exclusions" defaultValue={bid?.exclusions ?? ""} maxLength={1000} className="min-h-16" />
      </Field>
      <Field label="Message to the customer (optional)" htmlFor="message" error={e.message}>
        <Textarea id="message" name="message" defaultValue={bid?.message ?? ""} maxLength={1000} className="min-h-16" />
      </Field>
      <FormAlert state={state} />
      <SubmitButton size="lg">{bid ? "Update bid" : "Send bid"}</SubmitButton>
      <p className="text-xs text-muted-foreground">{afterVisit
        ? "Other providers never see your price. The homeowner compares the prices from every pro they invited and picks one."
        : "Other providers never see your price. You can't message the customer until they accept your bid."}</p>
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

/** In-person quotes: offer to come out and look, with the times you can come. */
export function VisitOfferForm({ requestId, visit }: { requestId: string; visit: { availability: string; note: string | null } | null }) {
  const [state, form] = useFormAction(offerQuoteVisit.bind(null, requestId), idle);
  const e = state.fieldErrors ?? {};
  return (
    <Form form={form} className="space-y-4" noValidate>
      <Field label="When you can come out to look" htmlFor="availability" error={e.availability}>
        <Input id="availability" name="availability" defaultValue={visit?.availability ?? ""} maxLength={300} placeholder="E.g. weekday evenings after 5, or Saturday morning" />
      </Field>
      <Field label="Note to the homeowner (optional)" htmlFor="note" error={e.note}>
        <Textarea id="note" name="note" defaultValue={visit?.note ?? ""} maxLength={1000} className="min-h-16" placeholder="E.g. free estimate, takes about 30 minutes" />
      </Field>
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
