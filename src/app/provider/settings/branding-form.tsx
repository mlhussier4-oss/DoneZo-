"use client";

import { useState } from "react";
import { Form, useFormAction } from "@/components/ui/form";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Field, Input } from "@/components/ui/input";
import { Signature } from "@/components/crm/document-view";
import { MediaUploader } from "@/app/provider/marketplace/profile/profile-forms";
import { publicMediaUrl } from "@/lib/marketplace/public-media";
import { updateDocumentBranding, type SettingsState } from "./actions";

/**
 * Pro invoice & estimate branding (owner request 2026-12-30): business name to print, logo and signature,
 * with a live preview of the top and bottom of an invoice.
 */
export function BrandingForm({ businessId, businessName, phone, email, initial }: {
  businessId: string; businessName: string; phone: string | null; email: string | null;
  initial: { displayName: string | null; logoPath: string | null; signerName: string | null; signerTitle: string | null };
}) {
  const [state, action] = useFormAction<SettingsState>(updateDocumentBranding, { status: "idle" });
  const [displayName, setDisplayName] = useState(initial.displayName ?? businessName);
  const [signerName, setSignerName] = useState(initial.signerName ?? "");
  const [signerTitle, setSignerTitle] = useState(initial.signerTitle ?? "");
  const logo = initial.logoPath ? publicMediaUrl(initial.logoPath) : null;

  return (
    <div className="grid gap-6 lg:grid-cols-2">
      <div className="space-y-5">
        <div className="space-y-2">
          <p className="text-sm font-medium">Logo</p>
          <div className="flex items-center gap-3">
            {/* eslint-disable-next-line @next/next/no-img-element -- the pro's public logo */}
            {logo ? <img src={logo} alt="Your logo" className="max-h-14 max-w-28 rounded-md border border-border object-contain p-1" /> : <span className="text-sm text-muted-foreground">No logo yet.</span>}
            <MediaUploader businessId={businessId} kind="logo" label={logo ? "Replace logo" : "Upload logo"} />
          </div>
          <p className="text-xs text-muted-foreground">JPG, PNG or WebP under 5 MB. Also shown on your marketplace profile.</p>
        </div>
        <Form form={action} className="space-y-4" noValidate>
          <Field label="Business name on invoices" htmlFor="displayName" hint="Leave as is to use your business name." error={state.fieldErrors?.displayName}>
            <Input id="displayName" name="displayName" value={displayName} onChange={(e) => setDisplayName(e.target.value)} maxLength={80} />
          </Field>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Signature: your name" htmlFor="signerName" hint="Leave empty for no signature." error={state.fieldErrors?.signerName}>
              <Input id="signerName" name="signerName" value={signerName} onChange={(e) => setSignerName(e.target.value)} maxLength={80} placeholder="e.g. Marcus Lee" />
            </Field>
            <Field label="Your title (optional)" htmlFor="signerTitle" error={state.fieldErrors?.signerTitle}>
              <Input id="signerTitle" name="signerTitle" value={signerTitle} onChange={(e) => setSignerTitle(e.target.value)} maxLength={60} placeholder="e.g. Owner" />
            </Field>
          </div>
          {state.message ? <Alert tone={state.status === "error" ? "error" : "success"}>{state.message}</Alert> : null}
          <Button type="submit" disabled={action.pending}>{action.pending ? "Saving…" : "Save branding"}</Button>
        </Form>
      </div>

      <div aria-label="Preview" data-testid="branding-preview" className="space-y-4 rounded-xl border border-border bg-card p-5 shadow-sm">
        <p className="text-xs font-semibold tracking-wide text-muted-foreground uppercase">Preview</p>
        <div className="flex items-start justify-between gap-4">
          <div className="flex items-center gap-3">
            {/* eslint-disable-next-line @next/next/no-img-element -- the pro's public logo */}
            {logo ? <img src={logo} alt="" className="max-h-14 max-w-28 rounded-md object-contain" /> : null}
            <div>
              <p className="text-lg font-semibold">{displayName.trim() || businessName}</p>
              <p className="text-sm text-muted-foreground">{[phone, email].filter(Boolean).join(" · ")}</p>
            </div>
          </div>
          <div className="text-right text-sm">
            <p className="text-lg font-semibold">Invoice #1001</p>
            <p className="text-muted-foreground">Sample</p>
          </div>
        </div>
        <div className="space-y-1.5 border-y border-border py-3 text-sm">
          <div className="flex justify-between"><span>Sample service</span><span className="tabular-nums">$150.00</span></div>
          <div className="flex justify-between font-semibold"><span>Total</span><span className="tabular-nums">$150.00</span></div>
        </div>
        {signerName.trim() ? <Signature name={signerName.trim()} title={signerTitle.trim() || null} /> : <p className="text-right text-xs text-muted-foreground">No signature</p>}
      </div>
    </div>
  );
}
