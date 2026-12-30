/** Pro invoice & estimate branding (owner request 2026-12-30): Pro only, enforced in the database. */
import { describe, expect, it } from "vitest";
import { adminClient, anonClient, businessIdFor, createUser } from "./helpers";

async function pro() {
  const u = await createUser({ role: "provider", business_name: `Brand Pro ${Date.now()}`, marketplace_enabled: false });
  return { ...u, businessId: await businessIdFor(u.id) };
}
async function basic() {
  const u = await createUser({ role: "provider", business_name: `Brand Basic ${Date.now()}`, plan: "basic" });
  const businessId = await businessIdFor(u.id);
  expect((await adminClient().rpc("set_business_plan_by_lookup_key", { p_business_id: businessId, p_lookup_key: "donezo_basic_monthly" })).error).toBeNull();
  return { ...u, businessId };
}
const branding = { doc_display_name: "Lee & Sons Landscaping", doc_signer_name: "Marcus Lee", doc_signer_title: "Owner" };

describe("invoice branding", () => {
  it("Pro can brand; customers' invoice links show it; Basic is refused", async () => {
    const p = await pro();
    expect((await p.client.from("businesses").update(branding).eq("id", p.businessId)).error).toBeNull();

    // A sent invoice's public link carries the branding.
    const { data: cust } = await p.client.from("crm_customers").insert({ business_id: p.businessId, full_name: "Dana Customer" }).select("id").single();
    const { data: inv } = await p.client.from("invoices").insert({ business_id: p.businessId, customer_id: cust!.id }).select("id").single();
    await p.client.from("invoice_line_items").insert({ invoice_id: inv!.id, business_id: p.businessId, description: "Mowing", quantity: 1, unit_price_cents: 5000 });
    const { data: sent } = await p.client.rpc("send_invoice", { p_invoice_id: inv!.id });
    const { data: pub } = await anonClient().rpc("get_public_invoice", { p_token: (sent as { public_token: string }).public_token });
    expect((pub as { business: { branding: Record<string, string> } }).business.branding).toMatchObject({ display_name: "Lee & Sons Landscaping", signer_name: "Marcus Lee", signer_title: "Owner" });

    const b = await basic();
    const { error } = await b.client.from("businesses").update(branding).eq("id", b.businessId);
    expect(error?.message).toMatch(/HomeHire Pro/);
    expect((await b.client.rpc("document_branding", { p_business_id: b.businessId })).data).toBeNull();
    // Basic can still edit its normal details.
    expect((await b.client.from("businesses").update({ phone: "512-555-0100" }).eq("id", b.businessId)).error).toBeNull();
    // Another pro can't read this pro's settings directly (only through a sent invoice link).
    expect((await b.client.rpc("document_branding", { p_business_id: p.businessId })).data).toBeNull();
    expect((await p.client.rpc("document_branding", { p_business_id: p.businessId })).data).toMatchObject({ signer_name: "Marcus Lee" });
    // Branding functions aren't open to visitors.
    expect((await anonClient().rpc("document_branding", { p_business_id: p.businessId })).error).not.toBeNull();
  });
});
