import { randomUUID } from "node:crypto";
/**
 * Phase 3 marketplace rules, tested as real signed-in users against the local database.
 */
import { describe, expect, it } from "vitest";
import { adminClient, anonClient, businessIdFor, createAdmin, createUser, type TestUser } from "./helpers";

type Provider = TestUser & { businessId: string };

let categoryCache: Record<string, string> | null = null;
async function categoryId(slug: string) {
  if (!categoryCache) {
    const { data } = await anonClient().from("service_categories").select("id, slug");
    categoryCache = Object.fromEntries(data!.map((c) => [c.slug, c.id]));
  }
  return categoryCache![slug];
}

/** A marketplace provider based in a ZIP, serving a radius, offering some categories. */
async function provider(opts: { zip?: string; radius?: number; categories?: string[]; marketplace?: boolean; name?: string } = {}): Promise<Provider> {
  const user = await createUser({
    role: "provider",
    business_name: `${opts.name ?? "Pro"} ${Date.now()}`,
    marketplace_enabled: opts.marketplace ?? true,
  });
  const businessId = await businessIdFor(user.id);
  await user.client.from("businesses").update({ home_zip: opts.zip ?? "78704", service_radius_miles: opts.radius ?? 15 }).eq("id", businessId);
  for (const slug of opts.categories ?? ["lawn-mowing"]) {
    await user.client.from("provider_categories").insert({ business_id: businessId, category_id: await categoryId(slug) });
  }
  return { ...user, businessId };
}

async function postJob(customer: TestUser, opts: { zip?: string; category?: string } = {}) {
  const { data, error } = await customer.client
    .from("service_requests")
    .insert({ category_id: await categoryId(opts.category ?? "lawn-mowing"), description: "Front and back yard, about a quarter acre", timing: "this_week", zip: opts.zip ?? "78745" })
    .select()
    .single();
  if (error) throw error;
  const loc = await customer.client
    .from("service_request_locations")
    .insert({ request_id: data.id, line1: "1100 Secret Lane", city: "Austin", state: "TX", phone: "512-555-0199" });
  if (loc.error) throw loc.error;
  return data;
}

async function bid(p: Provider, requestId: string, priceCents = 6000) {
  const { data, error } = await p.client
    .from("bids")
    .insert({ request_id: requestId, business_id: p.businessId, price_cents: priceCents, available_on: new Date(Date.now() + 86400000).toISOString().slice(0, 10), available_window: "morning" })
    .select()
    .single();
  if (error) throw error;
  return data;
}

/** Customer picks the bid, then the provider confirms with an arrival time (owner decision 2026-11-12). */
async function hire(c: TestUser, p: Provider, bidId: string) {
  const { data: pending, error } = await c.client.rpc("accept_bid", { p_bid_id: bidId });
  if (error) throw error;
  const { data: booking, error: confirmError } = await p.client.rpc("confirm_booking", { p_booking_id: pending.id, p_arrival_at: new Date(Date.now() + 86_400_000).toISOString() });
  if (confirmError) throw confirmError;
  return booking;
}

async function feedIds(p: Provider) {
  const { data, error } = await p.client.rpc("marketplace_feed");
  if (error) throw error;
  return (data ?? []).map((r: { id: string }) => r.id);
}

const customer = () => createUser({ role: "customer", full_name: "Casey Homeowner" });

describe("posting a job", () => {
  it("a customer posts a job in Austin with no card and it starts open for 7 days", async () => {
    const c = await customer();
    const r = await postJob(c);
    expect(r.status).toBe("open");
    const days = (new Date(r.expires_at).getTime() - Date.now()) / 86_400_000;
    expect(days).toBeGreaterThan(6.9);
    expect(days).toBeLessThan(7.1);
  });

  it("a ZIP outside the service area is turned away with a clear message", async () => {
    const c = await customer();
    const { error } = await c.client
      .from("service_requests")
      .insert({ category_id: await categoryId("lawn-mowing"), description: "x", timing: "asap", zip: "75201" });
    expect(error?.message).toMatch(/Austin/);
  });

  it("provider accounts cannot post jobs, and customers cannot fake status or expiry", async () => {
    const p = await provider();
    const { error } = await p.client
      .from("service_requests")
      .insert({ category_id: await categoryId("lawn-mowing"), description: "x", timing: "asap", zip: "78745" });
    expect(error).not.toBeNull();

    const c = await customer();
    const fake = await c.client
      .from("service_requests")
      .insert({ category_id: await categoryId("lawn-mowing"), description: "x", timing: "asap", zip: "78745", status: "booked" });
    expect(fake.error).not.toBeNull();
  });

  it("a customer cannot see other customers' jobs", async () => {
    const a = await customer();
    const b = await customer();
    const r = await postJob(a);
    expect((await b.client.from("service_requests").select("id").eq("id", r.id)).data).toEqual([]);
    expect((await b.client.from("service_request_locations").select("line1").eq("request_id", r.id)).data).toEqual([]);
  });
});

describe("who sees a job", () => {
  it("only nearby marketplace providers offering the service see it, without the customer's identity or address", async () => {
    const near = await provider({ zip: "78704", radius: 15 });
    const far = await provider({ zip: "78660", radius: 5 }); // Pflugerville, small radius
    const otherService = await provider({ zip: "78704", categories: ["house-cleaning"] });
    const crmOnly = await provider({ zip: "78704", marketplace: false });
    const c = await customer();
    const r = await postJob(c);

    expect(await feedIds(near)).toContain(r.id);
    expect(await feedIds(far)).not.toContain(r.id);
    expect(await feedIds(otherService)).not.toContain(r.id);
    expect(await feedIds(crmOnly)).not.toContain(r.id);

    const { data: feed } = await near.client.rpc("marketplace_feed");
    const row = feed!.find((x: { id: string }) => x.id === r.id)!;
    expect(row.zip).toBe("78745");
    expect(JSON.stringify(row)).not.toContain("Secret Lane");
    expect(JSON.stringify(row)).not.toContain(c.id);
    expect(JSON.stringify(row)).not.toContain("512-555-0199");

    // Direct table access is blocked for providers.
    expect((await near.client.from("service_requests").select("id").eq("id", r.id)).data).toEqual([]);
    expect((await near.client.from("service_request_locations").select("line1").eq("request_id", r.id)).data).toEqual([]);
  });

  it("only matching providers are notified about a new job", async () => {
    const near = await provider({ zip: "78704" });
    const crmOnly = await provider({ zip: "78704", marketplace: false });
    const c = await customer();
    const r = await postJob(c);
    const link = `/provider/marketplace/requests/${r.id}`;
    expect((await near.client.from("notifications").select("link").eq("link", link)).data).toHaveLength(1);
    expect((await crmOnly.client.from("notifications").select("link").eq("link", link)).data).toHaveLength(0);
  });

  it("a CRM-only provider cannot bid even with the job's id", async () => {
    const crmOnly = await provider({ marketplace: false });
    const r = await postJob(await customer());
    await expect(bid(crmOnly, r.id)).rejects.toBeTruthy();
  });

  it("an eligible provider can view the job's photos; others cannot", async () => {
    const near = await provider({ zip: "78704" });
    const far = await provider({ zip: "78660", radius: 5 });
    const c = await customer();
    const r = await postJob(c);
    const path = `${c.id}/${r.id}/${crypto.randomUUID()}.png`;
    const png = new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10]);
    expect((await c.client.storage.from("request-photos").upload(path, png, { contentType: "image/png" })).error).toBeNull();
    expect((await c.client.from("request_photos").insert({ request_id: r.id, storage_path: path })).error).toBeNull();

    expect((await near.client.storage.from("request-photos").createSignedUrl(path, 60)).error).toBeNull();
    expect((await far.client.storage.from("request-photos").createSignedUrl(path, 60)).error).not.toBeNull();
  });
});

describe("sealed bids", () => {
  it("providers never see each other's bids; the customer sees all of them with provider cards", async () => {
    const a = await provider({ name: "Alpha" });
    const b = await provider({ name: "Bravo" });
    const c = await customer();
    const r = await postJob(c);
    const bidA = await bid(a, r.id, 6000);
    await bid(b, r.id, 5500);

    expect((await b.client.from("bids").select("id").eq("id", bidA.id)).data).toEqual([]);
    expect((await b.client.from("bids").select("price_cents").eq("request_id", r.id)).data).toEqual([{ price_cents: 5500 }]);

    const { data: bids } = await c.client.rpc("request_bids", { p_request_id: r.id });
    expect(bids.map((x: { price_cents: number }) => x.price_cents)).toEqual([5500, 6000]);
    expect(bids[0].business.stats).toEqual({ rating: null, review_count: 0, completed_jobs: 0, responds_fast: false });

    // Another customer can't read them.
    const other = await customer();
    expect((await other.client.rpc("request_bids", { p_request_id: r.id })).data).toEqual([]);

    // Owner request 2026-12-30: a pro learns nothing about who else bid. Their job board shows only their own bid,
    // they can't open the customer's bid list, and when another pro is chosen they aren't told who.
    const { data: feedB } = await b.client.rpc("marketplace_feed");
    const row = (feedB as { id: string; my_bid_cents: number }[]).find((x) => x.id === r.id)!;
    expect(row.my_bid_cents).toBe(5500);
    expect(JSON.stringify(row)).not.toContain("Alpha");
    expect((await b.client.rpc("request_bids", { p_request_id: r.id })).data ?? []).toEqual([]);
    await hire(c, a, bidA.id);
    const { data: told } = await b.client.from("notifications").select("title, body").eq("kind", "bid_closed");
    expect(told!.length).toBeGreaterThan(0);
    expect(JSON.stringify(told)).not.toContain("Alpha");
  });

  it("one bid per provider per job; a provider can edit or withdraw its own bid while the job is open", async () => {
    const p = await provider();
    const r = await postJob(await customer());
    const first = await bid(p, r.id, 6000);
    await expect(bid(p, r.id, 5000)).rejects.toBeTruthy();
    expect((await p.client.from("bids").update({ price_cents: 5800 }).eq("id", first.id)).error).toBeNull();
    expect((await p.client.from("bids").update({ status: "accepted" }).eq("id", first.id)).error).not.toBeNull();
    expect((await p.client.from("bids").update({ status: "withdrawn" }).eq("id", first.id)).error).toBeNull();
  });
});

describe("accepting a bid", () => {
  it("picking a bid starts a 5-minute confirmation; confirming books it, closes other bids and adds the customer to the winner's CRM only", async () => {
    const winner = await provider({ name: "Winner" });
    const loser = await provider({ name: "Loser" });
    const c = await customer();
    const r = await postJob(c);
    const winning = await bid(winner, r.id, 6500);
    const losing = await bid(loser, r.id, 7000);

    // Someone else can't accept on the customer's behalf.
    expect((await loser.client.rpc("accept_bid", { p_bid_id: losing.id })).error).not.toBeNull();

    const { data: pending, error } = await c.client.rpc("accept_bid", { p_bid_id: winning.id });
    expect(error).toBeNull();
    expect(pending.status).toBe("pending");
    expect(pending.agreed_price_cents).toBe(6500);
    expect(pending.scope).toMatch(/^Availability: .* · Morning \(8am–12pm\)$/);
    const secondsLeft = (Date.parse(pending.confirm_by) - Date.now()) / 1000;
    expect(secondsLeft).toBeGreaterThan(280);
    expect(secondsLeft).toBeLessThanOrEqual(301);
    expect((await c.client.from("service_requests").select("status").eq("id", r.id).single()).data?.status).toBe("pending");
    // While pending: the other bid stays open, the job leaves the feed, and nobody gets the address yet.
    expect((await loser.client.from("bids").select("status").eq("id", losing.id).single()).data?.status).toBe("submitted");
    const bystander = await provider({ name: "Bystander" });
    expect(await feedIds(bystander)).not.toContain(r.id);
    expect((await winner.client.from("crm_customers").select("id").eq("profile_id", c.id)).data).toEqual([]);
    expect((await c.client.rpc("accept_bid", { p_bid_id: losing.id })).error?.message).toMatch(/waiting for a provider/);
    // Only the chosen provider can confirm.
    expect((await loser.client.rpc("confirm_booking", { p_booking_id: pending.id, p_arrival_at: new Date(Date.now() + 3_600_000).toISOString() })).error).not.toBeNull();

    const arrival = new Date(Date.now() + 2 * 3_600_000).toISOString();
    const { data: booking, error: confirmError } = await winner.client.rpc("confirm_booking", { p_booking_id: pending.id, p_arrival_at: arrival });
    expect(confirmError).toBeNull();
    expect(booking.status).toBe("active");
    expect((await c.client.from("service_requests").select("status").eq("id", r.id).single()).data?.status).toBe("booked");
    expect((await loser.client.from("bids").select("status").eq("id", losing.id).single()).data?.status).toBe("closed");

    // Winner's CRM now has the customer (first name only: no email, phone or address, which the customer shares in
    // the chat; owner decision 2026-11-13) and a scheduled marketplace job at the agreed price and arrival time.
    const { data: crm } = await winner.client
      .from("crm_customers")
      .select("full_name, phone, email, source, crm_customer_addresses(line1, postal_code), jobs(price_cents, source, status, scheduled_start, address_id)")
      .eq("profile_id", c.id)
      .single();
    expect(crm?.full_name).toBe("Casey");
    expect(crm?.phone).toBeNull();
    expect(crm?.email).toBeNull();
    expect(crm?.source).toBe("marketplace");
    expect(crm?.crm_customer_addresses).toEqual([]);
    expect(crm?.jobs[0]?.address_id).toBeNull();
    expect(crm?.jobs).toHaveLength(1);
    expect(crm?.jobs[0]).toMatchObject({ price_cents: 6500, source: "marketplace", status: "scheduled" });
    expect(Date.parse(crm!.jobs[0].scheduled_start!)).toBe(Date.parse(arrival));

    // The losing provider learns nothing about the customer.
    expect((await loser.client.from("crm_customers").select("id").eq("profile_id", c.id)).data).toEqual([]);
    expect((await loser.client.from("bookings").select("id").eq("id", booking.id)).data).toEqual([]);
  });

  it("no new bids once a job is booked", async () => {
    const a = await provider();
    const late = await provider();
    const c = await customer();
    const r = await postJob(c);
    await hire(c, a, (await bid(a, r.id)).id);
    await expect(bid(late, r.id)).rejects.toBeTruthy();
    expect(await feedIds(late)).not.toContain(r.id);
  });

  it("canceling an open request closes its bids", async () => {
    const p = await provider();
    const c = await customer();
    const r = await postJob(c);
    const b = await bid(p, r.id);
    expect((await c.client.rpc("cancel_request", { p_request_id: r.id })).error).toBeNull();
    expect((await p.client.from("bids").select("status").eq("id", b.id).single()).data?.status).toBe("closed");
  });
});

describe("messaging", () => {
  it("opens only once the chosen provider confirms, and only between the customer and that provider", async () => {
    const winner = await provider();
    const loser = await provider();
    const c = await customer();
    const r = await postJob(c);
    const winning = await bid(winner, r.id);
    await bid(loser, r.id);

    // Before acceptance there is no booking to message on.
    expect((await c.client.from("bookings").select("id").eq("request_id", r.id)).data).toEqual([]);

    const { data: booking } = await c.client.rpc("accept_bid", { p_bid_id: winning.id });
    // Picked but not confirmed yet: no chat in either direction (owner decision 2026-11-12).
    expect((await c.client.from("messages").insert({ booking_id: booking.id, body: "Gate code is 1234" })).error?.message).toMatch(/once the provider confirms/);
    expect((await winner.client.from("messages").insert({ booking_id: booking.id, body: "Hi!" })).error).not.toBeNull();
    expect((await winner.client.rpc("confirm_booking", { p_booking_id: booking.id, p_arrival_at: new Date(Date.now() + 86_400_000).toISOString() })).error).toBeNull();
    expect((await c.client.from("messages").insert({ booking_id: booking.id, body: "Gate code is 1234" })).error).toBeNull();
    expect((await winner.client.from("messages").insert({ booking_id: booking.id, body: "Thanks, see you Thursday" })).error).toBeNull();
    expect((await loser.client.from("messages").insert({ booking_id: booking.id, body: "Pick me instead" })).error).not.toBeNull();
    expect((await loser.client.from("messages").select("id").eq("booking_id", booking.id)).data).toEqual([]);

    // Nobody can send as someone else.
    expect((await c.client.from("messages").insert({ booking_id: booking.id, body: "x", sender_id: winner.id })).error).not.toBeNull();

    const { data: thread } = await winner.client.from("messages").select("body").eq("booking_id", booking.id).order("created_at");
    expect(thread?.map((m) => m.body)).toEqual(["Gate code is 1234", "Thanks, see you Thursday"]);
  });
});

describe("the agreed price only changes with the customer's approval", () => {
  async function booked() {
    const p = await provider();
    const c = await customer();
    const r = await postJob(c);
    const booking = await hire(c, p, (await bid(p, r.id, 6000)).id);
    return { p, c, r, booking };
  }

  it("a provider cannot edit the job price or the invoice lines directly", async () => {
    const { p, booking } = await booked();
    expect((await p.client.from("jobs").update({ price_cents: 9000 }).eq("id", booking.job_id)).error?.message).toMatch(/change order/);
    const { data: inv } = await p.client.rpc("create_invoice_for_job", { p_job_id: booking.job_id });
    expect(inv.total_cents).toBe(6000);
    const add = await p.client.from("invoice_line_items").insert({ business_id: p.businessId, invoice_id: inv.id, description: "Extra", quantity: 1, unit_price_cents: 5000 });
    expect(add.error).not.toBeNull();
    const replace = await p.client.rpc("replace_document_lines", { p_kind: "invoice", p_document_id: inv.id, p_lines: [{ position: 0, description: "x", quantity: 1, unit_price_cents: 99999 }] });
    expect(replace.error).not.toBeNull();
    // Tax can't be added on top of the agreed price either.
    await p.client.from("invoices").update({ tax_rate_bps: 825 }).eq("id", inv.id);
    expect((await p.client.from("invoices").select("total_cents").eq("id", inv.id).single()).data?.total_cents).toBe(6000);
  });

  it("an approved change order updates the booking, the job and the unpaid invoice", async () => {
    const { p, c, booking } = await booked();
    const { data: inv } = await p.client.rpc("create_invoice_for_job", { p_job_id: booking.job_id });
    const { data: co, error } = await p.client
      .from("change_orders")
      .insert({ booking_id: booking.id, new_price_cents: 7500, description: "Also trim the hedges" })
      .select()
      .single();
    expect(error).toBeNull();

    // Only the customer decides.
    expect((await p.client.rpc("decide_change_order", { p_change_order_id: co!.id, p_approve: true })).error).not.toBeNull();
    expect((await c.client.rpc("decide_change_order", { p_change_order_id: co!.id, p_approve: true })).error).toBeNull();

    expect((await p.client.from("bookings").select("agreed_price_cents, original_price_cents").eq("id", booking.id).single()).data)
      .toEqual({ agreed_price_cents: 7500, original_price_cents: 6000 });
    expect((await p.client.from("jobs").select("price_cents").eq("id", booking.job_id).single()).data?.price_cents).toBe(7500);
    expect((await p.client.from("invoices").select("total_cents").eq("id", inv.id).single()).data?.total_cents).toBe(7500);
  });

  it("a declined change order leaves the price as agreed", async () => {
    const { p, c, booking } = await booked();
    const { data: co } = await p.client.from("change_orders").insert({ booking_id: booking.id, new_price_cents: 9000, description: "More work" }).select().single();
    await c.client.rpc("decide_change_order", { p_change_order_id: co!.id, p_approve: false });
    expect((await c.client.from("bookings").select("agreed_price_cents").eq("id", booking.id).single()).data?.agreed_price_cents).toBe(6000);
  });

  it("a customer cannot propose a change order", async () => {
    const { c, booking } = await booked();
    // Customers are participants but not business members; the insert trigger refuses.
    expect((await c.client.from("change_orders").insert({ booking_id: booking.id, new_price_cents: 100, description: "cheaper" })).error).not.toBeNull();
  });
});

describe("reviews", () => {
  it("only the customer can review, only once, and only after the job is completed", async () => {
    const p = await provider();
    const c = await customer();
    const r = await postJob(c);
    const booking = await hire(c, p, (await bid(p, r.id)).id);

    expect((await c.client.from("reviews").insert({ booking_id: booking.id, rating: 5 })).error).not.toBeNull();

    await p.client.from("jobs").update({ status: "completed" }).eq("id", booking.job_id);
    expect((await c.client.from("bookings").select("status").eq("id", booking.id).single()).data?.status).toBe("completed");

    expect((await p.client.from("reviews").insert({ booking_id: booking.id, rating: 5 })).error).not.toBeNull(); // provider can't self-review
    expect((await c.client.from("reviews").insert({ booking_id: booking.id, rating: 5, comment: "Great job" })).error).toBeNull();
    expect((await c.client.from("reviews").insert({ booking_id: booking.id, rating: 1 })).error).not.toBeNull(); // only once

    const { data: profile } = await anonClient().rpc("get_provider_profile", { p_business_id: p.businessId });
    expect(profile.stats).toEqual({ rating: 5, review_count: 1, completed_jobs: 1, responds_fast: false });
    expect(profile.reviews[0]).toMatchObject({ rating: 5, comment: "Great job", author: "Casey" });
  });
});

describe("bidders keep seeing the job they bid on, never the customer", () => {
  it("a bidder can read the request row but not the customer's location or profile", async () => {
    const p = await provider();
    const outsider = await provider();
    const c = await customer();
    const r = await postJob(c);
    await bid(p, r.id);
    const { data } = await p.client.from("service_requests").select("description, zip").eq("id", r.id).single();
    expect(data?.zip).toBe("78745");
    expect((await p.client.from("service_request_locations").select("line1").eq("request_id", r.id)).data).toEqual([]);
    expect((await p.client.from("profiles").select("full_name").eq("id", c.id)).data).toEqual([]);
    expect((await outsider.client.from("service_requests").select("id").eq("id", r.id)).data).toEqual([]);
  });
});

describe("reviews can't be pointed at another business", () => {
  it("the business on a review always comes from the booking", async () => {
    const p = await provider();
    const other = await provider();
    const c = await customer();
    const r = await postJob(c);
    const booking = await hire(c, p, (await bid(p, r.id)).id);
    await p.client.from("jobs").update({ status: "completed" }).eq("id", booking.job_id);
    const { data } = await c.client
      .from("reviews")
      .insert({ booking_id: booking.id, business_id: other.businessId, rating: 1 })
      .select("business_id")
      .single();
    expect(data?.business_id).toBe(p.businessId);
  });
});

describe("public provider profiles", () => {
  it("are visible for marketplace providers and hidden for CRM-only businesses", async () => {
    const mkt = await provider();
    const crmOnly = await provider({ marketplace: false });
    expect((await anonClient().rpc("get_provider_profile", { p_business_id: mkt.businessId })).data?.id).toBe(mkt.businessId);
    expect((await anonClient().rpc("get_provider_profile", { p_business_id: crmOnly.businessId })).data).toBeNull();
  });

  it("verification can only be granted by an admin", async () => {
    const p = await provider();
    expect((await p.client.from("businesses").update({ verified_at: new Date().toISOString() }).eq("id", p.businessId)).error).not.toBeNull();
    expect((await p.client.rpc("admin_set_business_verified", { p_business_id: p.businessId, p_verified: true, p_note: "" })).error).not.toBeNull();
    const { data } = await adminClient().from("businesses").select("verified_at").eq("id", p.businessId).single();
    expect(data?.verified_at).toBeNull();
  });
});

describe("live booking: the 5-minute confirmation window (owner decision 2026-11-12)", () => {
  async function picked() {
    const chosen = await provider({ name: "Chosen" });
    const backup = await provider({ name: "Backup" });
    const c = await customer();
    const r = await postJob(c);
    const first = await bid(chosen, r.id, 6000);
    const second = await bid(backup, r.id, 6500);
    const { data: booking } = await c.client.rpc("accept_bid", { p_bid_id: first.id });
    return { chosen, backup, c, r, first, second, booking };
  }
  const setSecondsLeft = (bookingId: string, seconds: number) =>
    adminClient().from("bookings").update({ confirm_by: new Date(Date.now() + seconds * 1000).toISOString() }).eq("id", bookingId);

  it("the customer can add 10 minutes only once 2:00 or less is left, and again later", async () => {
    const { c, chosen, booking } = await picked();
    expect((await c.client.rpc("extend_booking", { p_booking_id: booking.id })).error?.message).toMatch(/2 minutes or less/);
    expect((await chosen.client.rpc("extend_booking", { p_booking_id: booking.id })).error).not.toBeNull(); // provider can't extend
    await setSecondsLeft(booking.id, 90);
    const { data: once, error } = await c.client.rpc("extend_booking", { p_booking_id: booking.id });
    expect(error).toBeNull();
    expect(once.extensions).toBe(1);
    expect((Date.parse(once.confirm_by) - Date.now()) / 1000).toBeGreaterThan(680); // 1:30 + 10:00
    await setSecondsLeft(booking.id, 30);
    expect((await c.client.rpc("extend_booking", { p_booking_id: booking.id })).data.extensions).toBe(2);
  });

  it("time running out: the provider loses the job, never got the customer's details, and the customer picks another bid", async () => {
    const { c, chosen, backup, r, second, booking } = await picked();
    // Nothing can be shared while waiting.
    expect((await c.client.from("messages").insert({ booking_id: booking.id, body: "Gate code 1234" })).error).not.toBeNull();
    await setSecondsLeft(booking.id, -5);
    // Confirming late fails and lapses the booking.
    const late = await chosen.client.rpc("confirm_booking", { p_booking_id: booking.id, p_arrival_at: new Date(Date.now() + 3_600_000).toISOString() });
    expect(late.error).toBeNull();
    expect(late.data.status).toBe("lapsed");
    expect((await c.client.from("bookings").select("status").eq("id", booking.id).single()).data?.status).toBe("lapsed");
    expect((await c.client.from("service_requests").select("status").eq("id", r.id).single()).data?.status).toBe("open");
    // The lapsed provider has no chat and no customer record.
    expect((await chosen.client.from("messages").select("id").eq("booking_id", booking.id)).data).toEqual([]);
    expect((await chosen.client.from("messages").insert({ booking_id: booking.id, body: "Wait!" })).error).not.toBeNull();
    expect((await chosen.client.from("crm_customers").select("id").eq("profile_id", c.id)).data).toEqual([]);
    // The customer moves on to the next bid.
    const next = await hire(c, backup, second.id);
    expect(next.status).toBe("active");
    expect((await c.client.rpc("customer_booking", { p_request_id: r.id })).data.business.name).toMatch(/^Backup/);
  });

  it("the customer can drop a provider who hasn't confirmed; the minute job lapses forgotten ones", async () => {
    const { c, chosen, backup, booking } = await picked();
    expect((await backup.client.rpc("drop_pending_booking", { p_booking_id: booking.id })).error).not.toBeNull();
    expect((await c.client.rpc("drop_pending_booking", { p_booking_id: booking.id })).error).toBeNull();
    expect((await chosen.client.from("bids").select("status").eq("id", booking.bid_id).single()).data?.status).toBe("lapsed");
    const { data: notes } = await chosen.client.from("notifications").select("kind").eq("kind", "booking_lapsed");
    expect(notes?.length).toBeGreaterThan(0);

    const other = await picked();
    await setSecondsLeft(other.booking.id, -60);
    expect((await adminClient().rpc("expire_pending_bookings")).error).toBeNull();
    expect((await other.c.client.from("bookings").select("status").eq("id", other.booking.id).single()).data?.status).toBe("lapsed");
  });

  it("guest (anonymous) sessions can no longer post jobs: an account comes first (owner decision 2026-11-13)", async () => {
    const anon = anonClient();
    const { data: auth, error } = await anon.auth.signInAnonymously();
    expect(error).toBeNull();
    const { error: postError } = await anon.from("service_requests")
      .insert({ category_id: await categoryId("lawn-mowing"), description: "x", timing: "asap", zip: "78745" });
    expect(postError).not.toBeNull();
    expect((await anon.from("service_requests").select("id").eq("customer_id", auth.user!.id)).data).toEqual([]);
  });
});

describe("hiding jobs on the board (owner request 2026-11-12)", () => {
  it("a business can hide and unhide a job; it's private to that business", async () => {
    const p = await provider({ name: "Hider" });
    const other = await provider({ name: "Other" });
    const c = await customer();
    const r = await postJob(c);
    expect((await p.client.from("hidden_requests").insert({ business_id: p.businessId, request_id: r.id })).error).toBeNull();
    expect((await p.client.from("hidden_requests").select("request_id").eq("business_id", p.businessId)).data).toEqual([{ request_id: r.id }]);
    // Nobody else sees it or can hide jobs for another business.
    expect((await other.client.from("hidden_requests").select("request_id").eq("business_id", p.businessId)).data).toEqual([]);
    expect((await other.client.from("hidden_requests").insert({ business_id: p.businessId, request_id: r.id })).error).not.toBeNull();
    expect((await c.client.from("hidden_requests").select("request_id")).data).toEqual([]);
    // The other provider still sees the job; the hider can unhide it.
    expect(await feedIds(other)).toContain(r.id);
    expect((await p.client.from("hidden_requests").delete().eq("business_id", p.businessId).eq("request_id", r.id)).error).toBeNull();
    expect((await p.client.from("hidden_requests").select("request_id").eq("business_id", p.businessId)).data).toEqual([]);
  });
});

describe("repeat visits with the same provider (owner decision 2026-11-12)", () => {
  async function invoiced() {
    const p = await provider({ name: "Repeat Co" });
    const c = await customer();
    const r = await postJob(c);
    const booking = await hire(c, p, (await bid(p, r.id, 7000)).id);
    return { p, c, r, booking };
  }
  const inDays = (n: number) => new Date(Date.now() + n * 86_400_000).toISOString().slice(0, 10);

  it("can be asked only after the invoice is sent, and only by that customer", async () => {
    const { p, c, booking } = await invoiced();
    expect((await c.client.rpc("request_repeat", { p_booking_id: booking.id, p_frequency: "weekly", p_visits: 4, p_first_date: inDays(7) })).error?.message).toMatch(/once the provider has sent your invoice/);
    const { data: inv } = await p.client.rpc("create_invoice_for_job", { p_job_id: booking.job_id });
    await p.client.rpc("send_invoice", { p_invoice_id: inv.id });
    const stranger = await customer();
    expect((await stranger.client.rpc("request_repeat", { p_booking_id: booking.id, p_frequency: "weekly", p_visits: 4, p_first_date: inDays(7) })).error).not.toBeNull();
    expect((await c.client.rpc("request_repeat", { p_booking_id: booking.id, p_frequency: "weekly", p_visits: 13, p_first_date: inDays(7) })).error?.message).toMatch(/between 2 and 12/);
    const { data: req, error } = await c.client.rpc("request_repeat", { p_booking_id: booking.id, p_frequency: "biweekly", p_visits: 3, p_first_date: inDays(7) });
    expect(error).toBeNull();
    expect(req).toMatchObject({ status: "pending", visits: 3, price_cents: 7000 });
    expect((await c.client.rpc("request_repeat", { p_booking_id: booking.id, p_frequency: "weekly", p_visits: 2, p_first_date: inDays(7) })).error?.message).toMatch(/already asked/);
  });

  it("the provider accepts: every visit is scheduled at the same price and place; or declines", async () => {
    const { p, c, r, booking } = await invoiced();
    const { data: inv } = await p.client.rpc("create_invoice_for_job", { p_job_id: booking.job_id });
    await p.client.rpc("send_invoice", { p_invoice_id: inv.id });
    const { data: first } = await c.client.rpc("request_repeat", { p_booking_id: booking.id, p_frequency: "weekly", p_visits: 2, p_first_date: inDays(5) });
    expect((await c.client.rpc("decide_repeat", { p_request_id: first.id, p_accept: true })).error).not.toBeNull(); // customer can't accept
    expect((await p.client.rpc("decide_repeat", { p_request_id: first.id, p_accept: false })).data.status).toBe("declined");

    const { data: req } = await c.client.rpc("request_repeat", { p_booking_id: booking.id, p_frequency: "biweekly", p_visits: 3, p_first_date: inDays(7) });
    const other = await provider({ name: "Not Them" });
    expect((await other.client.rpc("decide_repeat", { p_request_id: req.id, p_accept: true })).error).not.toBeNull();
    expect((await p.client.rpc("decide_repeat", { p_request_id: req.id, p_accept: true })).data.status).toBe("accepted");

    const { data: visitRows } = await p.client.from("bookings").select("status, agreed_price_cents, jobs(scheduled_start, status, price_cents, address_id)").eq("parent_booking_id", booking.id);
    const visits = visitRows as unknown as { status: string; agreed_price_cents: number; jobs: { scheduled_start: string; status: string; price_cents: number; address_id: string } }[];
    expect(visits).toHaveLength(3);
    const starts = visits!.map((v) => Date.parse(v.jobs!.scheduled_start!)).sort();
    expect(Math.round((starts[1] - starts[0]) / 86_400_000)).toBe(14);
    expect(Math.round((starts[2] - starts[1]) / 86_400_000)).toBe(14);
    for (const v of visits!) expect(v).toMatchObject({ status: "active", agreed_price_cents: 7000, jobs: { status: "scheduled", price_cents: 7000 } });
    const { data: original } = await p.client.from("jobs").select("address_id").eq("id", booking.job_id).single();
    expect(visits!.every((v) => v.jobs!.address_id === original!.address_id)).toBe(true);

    // The customer still sees their original booking, with the visits listed.
    const { data: view } = await c.client.rpc("customer_booking", { p_request_id: r.id });
    expect(view.id).toBe(booking.id);
    expect(view.visits).toHaveLength(3);
    expect(view.repeat_request.status).toBe("accepted");
  });
});

describe("card payments are mandatory", () => {
  it("every provider accepts card and can't remove it", async () => {
    const pro = await provider({ name: "Card" });
    const { data } = await pro.client.from("businesses").select("accepted_payment_methods").eq("id", pro.businessId).single();
    expect(data!.accepted_payment_methods).toContain("card");
    const { error } = await pro.client.from("businesses").update({ accepted_payment_methods: ["cash"] }).eq("id", pro.businessId);
    expect(error).not.toBeNull();
    const ok = await pro.client.from("businesses").update({ accepted_payment_methods: ["card", "cash"] }).eq("id", pro.businessId);
    expect(ok.error).toBeNull();
  });
});

describe("provider payment terms", () => {
  it("records acceptance at sign-up, lets only the owner accept, and can't be faked with a direct update", async () => {
    const signedUp = await createUser({ role: "provider", business_name: `Terms ${Date.now()}`, payment_terms_version: "2026-11-12" });
    const b1 = await businessIdFor(signedUp.id);
    const { data: rec } = await signedUp.client.from("businesses").select("payment_terms_version, payment_terms_accepted_at, payment_terms_accepted_by").eq("id", b1).single();
    expect(rec).toMatchObject({ payment_terms_version: "2026-11-12", payment_terms_accepted_by: signedUp.id });
    expect(rec!.payment_terms_accepted_at).not.toBeNull();

    const older = await provider({ name: "Older" });
    const { data: before } = await older.client.from("businesses").select("payment_terms_version").eq("id", older.businessId).single();
    expect(before!.payment_terms_version).toBeNull();
    // Not allowed to write the columns directly.
    const direct = await older.client.from("businesses").update({ payment_terms_version: "2026-11-12" } as never).eq("id", older.businessId);
    expect(direct.error).not.toBeNull();
    // Another provider can't accept on this business's behalf.
    const other = await provider({ name: "Other" });
    const forged = await other.client.rpc("accept_payment_terms", { p_business_id: older.businessId, p_version: "2026-11-12" });
    expect(forged.error).not.toBeNull();
    // The owner can.
    const ok = await older.client.rpc("accept_payment_terms", { p_business_id: older.businessId, p_version: "2026-11-12" });
    expect(ok.error).toBeNull();
    const { data: after } = await older.client.from("businesses").select("payment_terms_version, payment_terms_accepted_by").eq("id", older.businessId).single();
    expect(after).toMatchObject({ payment_terms_version: "2026-11-12", payment_terms_accepted_by: older.id });
  });
});

describe("removing a provider from the marketplace (fake bids)", () => {
  it("only an admin can remove; open bids are withdrawn; the provider can't see or bid on jobs until restored", async () => {
    const pro = await provider({ name: "Faker" });
    const cust = await customer();
    const req = await postJob(cust);
    const first = await bid(pro, req.id);

    // A provider can't remove anyone (not even themselves).
    const notAdmin = await pro.client.rpc("admin_set_marketplace_removed", { p_business_id: pro.businessId, p_removed: true, p_reason: "x" });
    expect(notAdmin.error).not.toBeNull();

    const admin = await createAdmin();
    const removed = await admin.client.rpc("admin_set_marketplace_removed", { p_business_id: pro.businessId, p_removed: true, p_reason: "Fake bids" });
    expect(removed.error).toBeNull();
    const { data: after } = await adminClient().from("bids").select("status").eq("id", first.id).single();
    expect(after!.status).toBe("withdrawn");

    const req2 = await postJob(cust);
    const blocked = await pro.client.from("bids").insert({ request_id: req2.id, business_id: pro.businessId, price_cents: 6000, available_on: new Date(Date.now() + 86400000).toISOString().slice(0, 10), available_window: "morning" });
    expect(blocked.error).not.toBeNull();
    const { data: feed } = await pro.client.rpc("marketplace_feed");
    expect(feed ?? []).toHaveLength(0);

    await admin.client.rpc("admin_set_marketplace_removed", { p_business_id: pro.businessId, p_removed: false, p_reason: "" });
    await bid(pro, req2.id);
  });
});

describe("marketplace removal keeps business tools", () => {
  it("removing a provider from the marketplace keeps their business tools (paid access) working", async () => {
    const pro = await provider({ name: "Keeps CRM" });
    const admin = await createAdmin();
    await admin.client.rpc("admin_set_marketplace_removed", { p_business_id: pro.businessId, p_removed: true, p_reason: "test" });
    expect((await pro.client.rpc("business_has_access", { p_business_id: pro.businessId })).data).toBe(true);
  });
});

describe("customer privacy and profile photo", () => {
  it("providers see only the first name and photo on the job board and job page", async () => {
    const pro = await provider({ name: "Viewer" });
    const c = await customer();
    const photo = `${c.id}/${randomUUID()}.jpg`;
    expect((await c.client.storage.from("avatars").upload(photo, new Blob([new Uint8Array([255, 216, 255])], { type: "image/jpeg" }), { contentType: "image/jpeg" })).error).toBeNull();
    expect((await c.client.from("profiles").update({ avatar_path: photo }).eq("id", c.id)).error).toBeNull();
    const r = await postJob(c);
    const { data: feed } = await pro.client.rpc("marketplace_feed");
    const row = (feed ?? []).find((j: { id: string }) => j.id === r.id);
    expect(row?.customer).toEqual({ first_name: "Casey", avatar_path: photo });
    const { data: detail } = await pro.client.rpc("marketplace_request_detail", { p_request_id: r.id });
    expect((detail as { customer: unknown }).customer).toEqual({ first_name: "Casey", avatar_path: photo });
    expect(JSON.stringify(detail)).not.toContain("Homeowner");
  });

  it("a photo can only go in your own folder, and only you can point your profile at it", async () => {
    const a = await customer();
    const b = await customer();
    const blob = () => new Blob([new Uint8Array([255, 216, 255])], { type: "image/jpeg" });
    expect((await b.client.storage.from("avatars").upload(`${a.id}/${randomUUID()}.jpg`, blob(), { contentType: "image/jpeg" })).error).not.toBeNull();
    expect((await a.client.from("profiles").update({ avatar_path: `${b.id}/${randomUUID()}.jpg` }).eq("id", a.id)).error).not.toBeNull();
    expect((await a.client.from("profiles").update({ avatar_path: "../../etc/passwd" }).eq("id", a.id)).error).not.toBeNull();
  });
});

describe("misc / other jobs (owner request 2026-11-13)", () => {
  it("every provider gets misc jobs in their radius by default, and can turn them off", async () => {
    const pro = await provider({ name: "Handy", categories: ["lawn-mowing"] }); // never picked misc
    const far = await provider({ name: "Far", zip: "78613", radius: 1 });
    const c = await customer();
    const misc = await categoryId("misc");
    const { data: r, error } = await c.client.from("service_requests")
      .insert({ category_id: misc, description: "Hang two shelves", timing: "asap", zip: "78745" }).select().single();
    expect(error).toBeNull();
    const sees = async (p: Provider) => ((await p.client.rpc("marketplace_feed")).data ?? []).some((j: { id: string }) => j.id === r!.id);
    expect(await sees(pro)).toBe(true);
    expect(await sees(far)).toBe(false); // outside their radius
    // Turned off: no longer on their board.
    expect((await pro.client.from("provider_categories").delete().eq("business_id", pro.businessId).eq("category_id", misc)).error).toBeNull();
    expect(await sees(pro)).toBe(false);
  });
});

describe("admin dashboard (owner request 2026-11-14)", () => {
  it("only the admin sees the business dashboard and every job with every bid", async () => {
    const p = await provider({ name: "Live Bidder" });
    const c = await customer();
    const r = await postJob(c);
    await bid(p, r.id, 7300);
    const admin = await createAdmin();
    const { data: dash, error } = await admin.client.rpc("admin_dashboard");
    expect(error).toBeNull();
    expect((dash as { jobs_total: number }).jobs_total).toBeGreaterThan(0);
    expect((dash as { daily: unknown[] }).daily).toHaveLength(30);
    const { data: live } = await admin.client.rpc("admin_marketplace_live", { p_status: "open" });
    const job = (live as { id: string; bids: { price_cents: number; business: string }[] }[]).find((j) => j.id === r.id);
    expect(job?.bids).toEqual([expect.objectContaining({ price_cents: 7300 })]);
    // Nobody else can.
    expect((await p.client.rpc("admin_dashboard")).error).not.toBeNull();
    expect((await c.client.rpc("admin_marketplace_live", { p_status: "all" })).error).not.toBeNull();
  });
});

describe("insured badge (owner request 2026-11-14)", () => {
  it("a provider who ticks Insured at sign-up shows it on bids and their profile, and can change it", async () => {
    const u = await createUser({ role: "provider", business_name: `Insured ${Date.now()}`, marketplace_enabled: true, insured: true });
    const businessId = await businessIdFor(u.id);
    await u.client.from("businesses").update({ home_zip: "78704", service_radius_miles: 15 }).eq("id", businessId);
    await u.client.from("provider_categories").insert({ business_id: businessId, category_id: await categoryId("lawn-mowing") });
    const p = { ...u, businessId };
    const plain = await provider({ name: "Uninsured" });
    const c = await customer();
    const r = await postJob(c);
    await bid(p, r.id, 7000);
    await bid(plain, r.id, 7100);
    const { data } = await c.client.rpc("request_bids", { p_request_id: r.id });
    const byName = Object.fromEntries((data as { business: { id: string; insured: boolean } }[]).map((b) => [b.business.id, b.business.insured]));
    expect(byName[businessId]).toBe(true);
    expect(byName[plain.businessId]).toBe(false);
    expect(((await anonClient().rpc("get_provider_profile", { p_business_id: businessId })).data as { insured: boolean }).insured).toBe(true);
    expect((await u.client.from("businesses").update({ insured: false }).eq("id", businessId)).error).toBeNull();
    expect(((await anonClient().rpc("get_provider_profile", { p_business_id: businessId })).data as { insured: boolean }).insured).toBe(false);
  });
});

describe("cancellation meter (owner decision 2026-11-14)", () => {
  async function confirmedBooking(c: TestUser, p: Provider) {
    const r = await postJob(c);
    const b = await bid(p, r.id);
    return hire(c, p, b.id);
  }
  const record = async (u: TestUser) => (await u.client.rpc("my_cancellation_record")).data as { customer: { count: number; blocked: boolean }; business: { count: number; removed: boolean } | null };

  it("a customer's 3rd cancellation within 6 months pauses their marketplace access until an admin restores it", async () => {
    const c = await customer();
    const p = await provider({ name: "Cancelled On" });
    for (let i = 1; i <= 3; i++) {
      const bk = await confirmedBooking(c, p);
      expect((await c.client.rpc("cancel_booking", { p_booking_id: bk.id, p_reason: "changed my mind" })).error).toBeNull();
      expect((await record(c)).customer.count).toBe(i);
    }
    expect((await record(c)).customer.blocked).toBe(true);
    const { data: kinds } = await c.client.from("notifications").select("kind").like("kind", "cancellations_%");
    expect(new Set(kinds!.map((k) => k.kind))).toEqual(new Set(["cancellations_yellow", "cancellations_orange", "cancellations_red"]));
    // Can't post any more.
    const { error } = await c.client.from("service_requests").insert({ category_id: await categoryId("lawn-mowing"), description: "x", timing: "asap", zip: "78745" });
    expect(error?.message).toMatch(/paused/);
    // Only an admin can restore, and that clears the meter.
    expect((await c.client.rpc("admin_restore_customer_marketplace", { p_user_id: c.id })).error).not.toBeNull();
    const admin = await createAdmin();
    expect((await admin.client.rpc("admin_restore_customer_marketplace", { p_user_id: c.id })).error).toBeNull();
    expect(await record(c)).toMatchObject({ customer: { count: 0, blocked: false } });
    await postJob(c);
  });

  it("a provider's 3rd cancellation removes them from the marketplace; restoring clears the meter", async () => {
    const p = await provider({ name: "Flaky Pro" });
    for (let i = 0; i < 3; i++) {
      const bk = await confirmedBooking(await customer(), p);
      expect((await p.client.rpc("cancel_booking", { p_booking_id: bk.id, p_reason: "double booked" })).error).toBeNull();
    }
    expect((await record(p)).business).toMatchObject({ count: 3, removed: true });
    expect(await feedIds(p)).toEqual([]);
    const admin = await createAdmin();
    await admin.client.rpc("admin_set_marketplace_removed", { p_business_id: p.businessId, p_removed: false, p_reason: "" });
    expect((await record(p)).business).toMatchObject({ count: 0, removed: false });
  });

  it("'Provider cancelled' reports count only when an admin confirms them", async () => {
    const c = await customer();
    const p = await provider({ name: "Reported" });
    const bk = await confirmedBooking(c, p);
    const { data: report, error } = await c.client.from("support_reports")
      .insert({ booking_id: bk.id, category: "provider_cancelled", message: "They texted that they won't come" }).select("id").single();
    expect(error).toBeNull();
    expect((await record(p)).business!.count).toBe(0);
    expect((await p.client.rpc("admin_strike_from_report", { p_report_id: report!.id })).error).not.toBeNull();
    const admin = await createAdmin();
    expect((await admin.client.rpc("admin_strike_from_report", { p_report_id: report!.id })).error).toBeNull();
    await admin.client.rpc("admin_strike_from_report", { p_report_id: report!.id }); // counted once only
    expect((await record(p)).business!.count).toBe(1);
  });
});

describe("celebrations, book again and annual plans (owner requests 2026-11-14)", () => {
  it("finishing a job thanks the customer and congratulates the pro; Book again invites the same pro", async () => {
    const c = await customer();
    const p = await provider({ name: "Cheerful" });
    const r = await postJob(c);
    const b = await bid(p, r.id);
    const { data: chosen } = await p.client.from("notifications").select("title").eq("kind", "booking_pending");
    const bk = await hire(c, p, b.id);
    expect(chosen).toBeDefined();
    expect((await p.client.from("notifications").select("title").eq("kind", "booking_pending")).data![0].title).toMatch(/^Congrats on winning your bid!/);
    await adminClient().from("bookings").update({ status: "completed", completed_at: new Date().toISOString() }).eq("id", bk.id);
    expect((await p.client.from("notifications").select("title").eq("kind", "job_celebration")).data).toEqual([{ title: "Great job completing this job!" }]);
    expect((await c.client.from("notifications").select("title").eq("kind", "thank_you")).data).toEqual([{ title: "Thank you for being a great customer!" }]);

    const again = await postJob(c);
    expect((await c.client.rpc("invite_past_provider", { p_new_request: again.id, p_past_request: r.id })).data).toBe(true);
    expect((await p.client.from("notifications").select("title").eq("kind", "book_again")).data![0].title).toBe("Casey wants to book you again");
    // Someone else can't use another customer's history.
    const other = await customer();
    expect((await other.client.rpc("invite_past_provider", { p_new_request: again.id, p_past_request: r.id })).error).not.toBeNull();
  });

  it("a yearly price sets the same plan as the monthly one", async () => {
    const p = await provider({ name: "Yearly" });
    expect((await adminClient().rpc("set_business_plan_by_lookup_key", { p_business_id: p.businessId, p_lookup_key: "donezo_basic_yearly" })).error).toBeNull();
    const { data } = await p.client.from("businesses").select("plans(code)").eq("id", p.businessId).single();
    expect((data!.plans as unknown as { code: string }).code).toBe("basic");
  });
});

describe("delete my account (owner request 2026-11-15)", () => {
  it("a customer's personal details are removed but the provider keeps the job record; nothing in progress may be left", async () => {
    const c = await customer();
    const p = await provider({ name: "Keeps Records" });
    const r = await postJob(c);
    const b = await bid(p, r.id);
    const bk = await hire(c, p, b.id);
    // A job in progress blocks deletion.
    expect((await c.client.rpc("delete_my_account")).error?.message).toMatch(/in progress/);
    await adminClient().from("bookings").update({ status: "completed", completed_at: new Date().toISOString() }).eq("id", bk.id);
    const open = await postJob(c);
    expect((await c.client.rpc("delete_my_account")).error).toBeNull();
    const { data: prof } = await adminClient().from("profiles").select("full_name, phone, avatar_path, deleted_at").eq("id", c.id).single();
    expect(prof).toMatchObject({ full_name: "Deleted user", phone: null, avatar_path: null });
    expect(prof!.deleted_at).not.toBeNull();
    expect((await adminClient().from("service_requests").select("status").eq("id", open.id).single()).data!.status).toBe("canceled");
    // The provider's booking record is still there.
    expect((await p.client.from("bookings").select("id").eq("id", bk.id)).data).toHaveLength(1);
  });

  it("a business owner with team members must remove them first; otherwise the business leaves the marketplace", async () => {
    const p = await provider({ name: "Closing Down" });
    const r = await postJob(await customer());
    const b = await bid(p, r.id);
    expect((await p.client.rpc("delete_my_account")).error).toBeNull();
    const { data: biz } = await adminClient().from("businesses").select("is_suspended, marketplace_enabled, name, deleted_at").eq("id", p.businessId).single();
    expect(biz).toMatchObject({ is_suspended: true, marketplace_enabled: false, name: "Deleted business" });
    expect((await adminClient().from("bids").select("status").eq("id", b.id).single()).data!.status).toBe("withdrawn");
    expect((await p.client.rpc("delete_my_account")).error).not.toBeNull(); // only once
  });
});

describe("save my home, review photos, responds fast (owner requests 2026-11-15)", () => {
  it("a customer's saved home is private to them", async () => {
    const a = await customer();
    const b = await customer();
    expect((await a.client.from("customer_homes").upsert({ customer_id: a.id, zip: "78745", details: { yard_size: "Small: under 3,000 sq ft" } })).error).toBeNull();
    expect((await b.client.from("customer_homes").select("zip").eq("customer_id", a.id)).data).toEqual([]);
    expect((await b.client.from("customer_homes").upsert({ customer_id: a.id, zip: "78704", details: {} })).error).not.toBeNull();
  });

  it("review photos must be the reviewer's own uploads and show on the pro's profile; fast confirmers get the badge", async () => {
    const c = await customer();
    const p = await provider({ name: "Speedy" });
    const bookings = [];
    for (let i = 0; i < 3; i++) {
      const r = await postJob(c);
      const b = await bid(p, r.id);
      bookings.push(await hire(c, p, b.id)); // confirmed straight away
    }
    const stats = ((await anonClient().rpc("get_provider_profile", { p_business_id: p.businessId })).data as { stats: { responds_fast: boolean } }).stats;
    expect(stats.responds_fast).toBe(true);

    await adminClient().from("bookings").update({ status: "completed", completed_at: new Date().toISOString() }).eq("id", bookings[0].id);
    const other = await customer();
    const bad = await c.client.from("reviews").insert({ booking_id: bookings[0].id, business_id: p.businessId, rating: 5, photo_paths: [`${other.id}/${randomUUID()}.jpg`] });
    expect(bad.error).not.toBeNull();
    const photo = `${c.id}/${randomUUID()}.jpg`;
    expect((await c.client.storage.from("review-photos").upload(photo, new Blob([new Uint8Array([255, 216, 255])], { type: "image/jpeg" }), { contentType: "image/jpeg" })).error).toBeNull();
    expect((await c.client.from("reviews").insert({ booking_id: bookings[0].id, business_id: p.businessId, rating: 5, comment: "Great", photo_paths: [photo] })).error).toBeNull();
    const reviews = ((await anonClient().rpc("get_provider_profile", { p_business_id: p.businessId })).data as { reviews: { photos: string[] }[] }).reviews;
    expect(reviews[0].photos).toEqual([photo]);
  });
});

describe("app reviewer accounts (owner request 2026-11-20)", () => {
  async function flag(userId: string, businessId?: string) {
    expect((await adminClient().from("profiles").update({ is_review_account: true }).eq("id", userId)).error).toBeNull();
    if (businessId) expect((await adminClient().from("businesses").update({ is_review_account: true }).eq("id", businessId)).error).toBeNull();
  }
  const post = async (c: TestUser) =>
    (await c.client.from("service_requests").insert({ category_id: await categoryId("lawn-mowing"), description: "Review isolation", timing: "this_week", zip: "78745" }).select().single()).data!;

  it("keeps review jobs and real jobs apart, both on the job board and in new-job alerts", async () => {
    const realPro = await provider();
    const reviewPro = await provider();
    await flag(reviewPro.id, reviewPro.businessId);
    const realCustomer = await customer();
    const reviewCustomer = await customer();
    await flag(reviewCustomer.id);

    const realJob = await post(realCustomer);
    const reviewJob = await post(reviewCustomer);

    expect(await feedIds(realPro)).toContain(realJob.id);
    expect(await feedIds(realPro)).not.toContain(reviewJob.id);
    expect(await feedIds(reviewPro)).toContain(reviewJob.id);
    expect(await feedIds(reviewPro)).not.toContain(realJob.id);

    // A review pro can't bid on a real job (and the other way round).
    expect((await reviewPro.client.from("bids").insert({ request_id: realJob.id, business_id: reviewPro.businessId, price_cents: 5000 })).error).not.toBeNull();
    expect((await realPro.client.from("bids").insert({ request_id: reviewJob.id, business_id: realPro.businessId, price_cents: 5000 })).error).not.toBeNull();

    const alerts = async (p: Provider) =>
      ((await p.client.from("notifications").select("link").eq("kind", "new_request")).data ?? []).map((n) => n.link);
    expect(await alerts(realPro)).not.toContain(`/provider/marketplace/requests/${reviewJob.id}`);
    expect(await alerts(reviewPro)).toContain(`/provider/marketplace/requests/${reviewJob.id}`);
    expect(await alerts(reviewPro)).not.toContain(`/provider/marketplace/requests/${realJob.id}`);
  });

  it("only the service role can mark an account as a review account", async () => {
    const pro = await provider();
    await pro.client.from("profiles").update({ is_review_account: true }).eq("id", pro.id);
    await pro.client.from("businesses").update({ is_review_account: true }).eq("id", pro.businessId);
    const { data: prof } = await adminClient().from("profiles").select("is_review_account").eq("id", pro.id).single();
    const { data: biz } = await adminClient().from("businesses").select("is_review_account").eq("id", pro.businessId).single();
    expect(prof?.is_review_account).toBe(false);
    expect(biz?.is_review_account).toBe(false);
  });

  it("leaves review accounts out of the admin dashboard numbers", async () => {
    const admin = await createAdmin();
    const before = (await admin.client.rpc("admin_dashboard")).data as Record<string, number>;
    const reviewPro = await provider();
    await flag(reviewPro.id, reviewPro.businessId);
    const reviewCustomer = await customer();
    await flag(reviewCustomer.id);
    const job = await post(reviewCustomer);
    const after = (await admin.client.rpc("admin_dashboard")).data as Record<string, number>;
    for (const k of ["customers", "providers", "subscribed", "mrr_cents", "jobs_total"]) expect(after[k]).toBe(before[k]);
    const live = (await admin.client.rpc("admin_marketplace_live", { p_status: "all" })).data as { id: string }[];
    expect(live.map((j) => j.id)).not.toContain(job.id);
  });
});

describe("HomeHire Priority: 5-minute head start (owner decision 2026-11-21)", () => {
  async function makePriority(p: Provider) {
    const { data: plan } = await adminClient().from("plans").select("id").eq("code", "priority").single();
    expect((await adminClient().from("businesses").update({ plan_id: plan!.id }).eq("id", p.businessId)).error).toBeNull();
  }
  // A ZIP far from the other tests' pros, so only this test's pros serve it.
  const zip = "78717";
  const post = async (c: TestUser, category = "car-detailing") =>
    (await c.client.from("service_requests").insert({ category_id: await categoryId(category), description: "Head start", timing: "this_week", zip }).select().single()).data!;
  const alerts = async (p: Provider, requestId: string) =>
    ((await p.client.from("notifications").select("body, link").eq("kind", "new_request")).data ?? []).filter((n) => n.link.endsWith(requestId));

  it("Priority pros see and bid first; everyone else gets the job when the head start ends", async () => {
    const fast = await provider({ zip, radius: 10, categories: ["car-detailing"] });
    await makePriority(fast);
    const regular = await provider({ zip, radius: 10, categories: ["car-detailing"] });
    const c = await customer();
    const job = await post(c);
    expect(job.head_start_until).not.toBeNull();

    expect(await feedIds(fast)).toContain(job.id);
    expect(await feedIds(regular)).not.toContain(job.id);
    expect((await regular.client.from("bids").insert({ request_id: job.id, business_id: regular.businessId, price_cents: 9000, available_on: new Date(Date.now() + 86400000).toISOString().slice(0, 10), available_window: "morning" })).error).not.toBeNull();
    expect((await fast.client.from("bids").insert({ request_id: job.id, business_id: fast.businessId, price_cents: 9500, available_on: new Date(Date.now() + 86400000).toISOString().slice(0, 10), available_window: "morning" })).error).toBeNull();

    expect((await alerts(fast, job.id))[0]?.body).toMatch(/5-minute head start/);
    expect(await alerts(regular, job.id)).toHaveLength(0);

    // The customer can't shorten or remove the head start themselves.
    await c.client.from("service_requests").update({ head_start_until: null }).eq("id", job.id);
    expect((await adminClient().from("service_requests").select("head_start_until").eq("id", job.id).single()).data?.head_start_until).not.toBeNull();

    // Five minutes pass.
    await adminClient().from("service_requests").update({ head_start_until: new Date(Date.now() - 1000).toISOString() }).eq("id", job.id);
    expect(await feedIds(regular)).toContain(job.id);
    expect((await adminClient().rpc("notify_after_head_start")).error).toBeNull();
    expect(await alerts(regular, job.id)).toHaveLength(1);
    expect(await alerts(fast, job.id)).toHaveLength(1); // no second alert for the Priority pro
  });

  it("no wait at all when no Priority pro serves the job", async () => {
    const regular = await provider({ zip: "78660", radius: 5, categories: ["pet-waste-pickup"] });
    const c = await customer();
    const job = (await c.client.from("service_requests").insert({ category_id: await categoryId("pet-waste-pickup"), description: "No priority", timing: "this_week", zip: "78660" }).select().single()).data!;
    expect(job.head_start_until).toBeNull();
    expect(await feedIds(regular)).toContain(job.id);
    expect(await alerts(regular, job.id)).toHaveLength(1);
  });
});

describe("provider website link (owner request 2026-11-28)", () => {
  it("only accepts a plain http(s) link, and only the business itself can set it", async () => {
    const pro = await provider();
    const other = await provider();
    expect((await pro.client.from("businesses").update({ website: "javascript:alert(1)" }).eq("id", pro.businessId)).error).not.toBeNull();
    expect((await pro.client.from("businesses").update({ website: "https://example-lawn.com" }).eq("id", pro.businessId)).error).toBeNull();
    await other.client.from("businesses").update({ website: "https://hijack.example" }).eq("id", pro.businessId);
    const { data } = await anonClient().rpc("get_provider_profile", { p_business_id: pro.businessId });
    expect((data as { website: string }).website).toBe("https://example-lawn.com");
  });
});

describe("bid Quick look (owner request 2026-12-05)", () => {
  it("shows the homeowner the pro's about, website and latest reviews on each bid", async () => {
    const pro = await provider();
    await pro.client.from("businesses").update({ description: "Family lawn crew since 2015.", website: "https://quicklook-lawn.example" }).eq("id", pro.businessId);
    const c = await customer();
    const job = (await c.client.from("service_requests").insert({ category_id: await categoryId("lawn-mowing"), description: "Quick look", timing: "this_week", zip: "78745" }).select().single()).data!;
    await bid(pro, job.id);
    const { data } = await c.client.rpc("request_bids", { p_request_id: job.id });
    const biz = (data as { business: { description: string; website: string; recent_reviews: unknown[] } }[])[0].business;
    expect(biz).toMatchObject({ description: "Family lawn crew since 2015.", website: "https://quicklook-lawn.example" });
    expect(Array.isArray(biz.recent_reviews)).toBe(true);
    // Someone else's job: no bids visible.
    const other = await customer();
    expect(((await other.client.rpc("request_bids", { p_request_id: job.id })).data as unknown[]) ?? []).toEqual([]);
  });
});

describe("paid receipt (owner request 2026-12-30)", () => {
  it("when the invoice is fully paid, the homeowner gets a receipt message in the chat and one notification", async () => {
    const c = await customer();
    const p = await provider({ name: "Receipt Lawn" });
    const r = await postJob(c);
    const b = await bid(p, r.id, 6500);
    const booking = await hire(c, p, b.id);
    const { data: bk } = await p.client.from("bookings").select("job_id").eq("id", booking.id).single();
    const { data: inv, error } = await p.client.rpc("create_invoice_for_job", { p_job_id: bk!.job_id });
    expect(error).toBeNull();
    await p.client.rpc("send_invoice", { p_invoice_id: inv.id });
    const { data: full } = await p.client.from("invoices").select("total_cents, customer_id, number, public_token").eq("id", inv.id).single();

    // A partial payment doesn't send a receipt yet.
    await p.client.from("payment_records").insert({ business_id: p.businessId, customer_id: full!.customer_id, invoice_id: inv.id, amount_cents: 1000, method: "cash" });
    const receipts = async () => (await c.client.from("notifications").select("title, body, link").eq("kind", "payment_receipt")).data ?? [];
    expect(await receipts()).toHaveLength(0);

    // Paying the rest does: one notification linking to the paid invoice, and a chat message from the pro.
    expect((await p.client.from("payment_records").insert({ business_id: p.businessId, customer_id: full!.customer_id, invoice_id: inv.id, amount_cents: full!.total_cents - 1000, method: "venmo" })).error).toBeNull();
    const got = await receipts();
    expect(got).toHaveLength(1);
    expect(got[0]).toMatchObject({ title: "Paid, thank you!", link: `/i/${full!.public_token}` });
    const { data: msgs } = await c.client.from("messages").select("body, sender_id").eq("booking_id", booking.id);
    const receipt = msgs!.find((m) => m.body?.startsWith("Payment received"));
    expect(receipt?.body).toContain(`Invoice #${full!.number}`);
    expect(receipt?.body).toContain(`/i/${full!.public_token}`);
    expect(receipt?.sender_id).toBe(p.id);
    // No extra "New message from your provider" alert for the receipt itself.
    const { data: msgAlerts } = await c.client.from("notifications").select("body").eq("kind", "message").like("body", "Payment received%");
    expect(msgAlerts).toHaveLength(0);
  });
});
