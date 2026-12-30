"use server";

import { refresh } from "next/cache";
import { z } from "zod";
import { requireManager } from "@/lib/auth";
import { parsePercentToBps } from "@/lib/format";
import { createClient } from "@/lib/supabase/server";
import { US_TIMEZONES } from "./timezones";

export type SettingsState = { status: "idle" | "success" | "error"; message?: string; fieldErrors?: Record<string, string> };

const detailsSchema = z.object({
  name: z.string().trim().min(1, "Enter your business name.").max(120),
  email: z.union([z.literal(""), z.string().trim().email("Enter a valid email.").max(254)]),
  phone: z.string().trim().max(30, "Too long."),
  description: z.string().trim().max(2000, "Keep it under 2,000 characters."),
  timezone: z.enum(US_TIMEZONES.map((t) => t.value) as [string, ...string[]], { message: "Choose a time zone." }),
  defaultTax: z.string().trim(),
});

export async function updateBusinessDetails(_prev: SettingsState, formData: FormData): Promise<SettingsState> {
  const { business } = await requireManager();
  if (business.memberRole === "employee") return { status: "error", message: "Only the owner or a manager can change these details." };

  const parsed = detailsSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) {
    const fieldErrors: Record<string, string> = {};
    for (const issue of parsed.error.issues) fieldErrors[String(issue.path[0])] ??= issue.message;
    return { status: "error", fieldErrors };
  }
  const v = parsed.data;
  const taxBps = parsePercentToBps(v.defaultTax);
  if (taxBps === null) return { status: "error", fieldErrors: { defaultTax: "Enter a rate like 8.25, or leave it empty." } };
  const supabase = await createClient();
  const { error } = await supabase
    .from("businesses")
    .update({
      name: v.name,
      email: v.email || null,
      phone: v.phone || null,
      description: v.description || null,
      timezone: v.timezone,
      default_tax_rate_bps: taxBps,
    })
    .eq("id", business.id);
  if (error) return { status: "error", message: "Could not save your changes. Please try again." };
  refresh();
  return { status: "success", message: "Saved." };
}

export async function setMarketplaceEnabled(_prev: SettingsState, formData: FormData): Promise<SettingsState> {
  const { business } = await requireManager();
  const enabled = formData.get("enabled") === "true";
  const supabase = await createClient();
  // The database function re-checks that this user is an owner/manager of this business.
  const { error } = await supabase.rpc("set_marketplace_enabled", { p_business_id: business.id, p_enabled: enabled });
  if (error) return { status: "error", message: "Could not change marketplace access. Only the owner or a manager can do this." };
  refresh();
  return {
    status: "success",
    message: enabled ? "Marketplace access is on." : "Marketplace access is off. Your customers, jobs and invoices are unchanged.",
  };
}

const brandingSchema = z.object({
  displayName: z.string().trim().max(80, "Keep it under 80 characters."),
  signerName: z.string().trim().max(80, "Keep it under 80 characters."),
  signerTitle: z.string().trim().max(60, "Keep it under 60 characters."),
});

/** Pro invoice & estimate branding (owner request 2026-12-30). The database also refuses it on Basic. */
export async function updateDocumentBranding(_prev: SettingsState, formData: FormData): Promise<SettingsState> {
  const { business } = await requireManager();
  if (business.memberRole === "employee") return { status: "error", message: "Only the owner or a manager can change this." };
  if (!business.hasCrm) return { status: "error", message: "Invoice branding is part of HomeHire Pro." };
  const parsed = brandingSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) {
    const fieldErrors: Record<string, string> = {};
    for (const issue of parsed.error.issues) fieldErrors[String(issue.path[0])] ??= issue.message;
    return { status: "error", fieldErrors };
  }
  const v = parsed.data;
  const { error } = await (await createClient()).from("businesses").update({
    doc_display_name: v.displayName && v.displayName !== business.name ? v.displayName : null,
    doc_signer_name: v.signerName || null,
    doc_signer_title: v.signerName && v.signerTitle ? v.signerTitle : null,
  }).eq("id", business.id);
  if (error) return { status: "error", message: error.message.includes("HomeHire Pro") ? "Invoice branding is part of HomeHire Pro." : "Could not save. Please try again." };
  refresh();
  return { status: "success", message: "Saved. Your invoices and estimates now show this." };
}
