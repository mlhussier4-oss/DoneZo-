/**
 * In-person quotes (owner request 2026-12-29), tested as real signed-in users against the local database:
 * pros offer a visit instead of bidding; the homeowner invites as many as they like; a chat opens only with
 * invited pros; invited pros then send a sealed price; once the chosen pro confirms, the job closes and every
 * other pro hears "another provider was selected" (that last part applies to all jobs).
 */
import { describe, expect, it } from "vitest";
import { anonClient, businessIdFor, createUser, type TestUser } from "./helpers";

type Provider = TestUser & { businessId: string };

async function categoryId(slug: string) {
  const { data } = await anonClient().from("service_categories").select("id").eq("slug", slug).single();
  return data!.id as string;
}

async function provider(categories = ["turf-installation"]): Promise<Provider> {
  const user = await createUser({ role: "provider", business_name: `Turf Pro ${Date.now()}`, marketplace_enabled: true });
  const businessId = await businessIdFor(user.id);
  await user.client.from("businesses").update({ home_zip: "78704", service_radius_miles: 15 }).eq("id", businessId);
  for (const slug of categories) await user.client.from("provider_categories").insert({ business_id: businessId, category_id: await categoryId(slug) });
  return { ...user, businessId };
}

const customer = () => createUser({ role: "customer", full_name: "Casey Homeowner" });

async function postJob(c: TestUser, opts: { category?: string; inPerson?: boolean } = {}) {
  const { data, error } = await c.client.from("service_requests")
    .insert({ category_id: await categoryId(opts.category ?? "turf-installation"), description: "Whole backyard, about 40 x 60 ft",
      timing: "this_week", zip: "78745", in_person_quote: opts.inPerson ?? true })
    .select().single();
  if (error) throw error;
  return data;
}

const bidRow = (p: Provider, requestId: string, price = 650000) =>
  ({ request_id: requestId, business_id: p.businessId, price_cents: price, available_on: new Date(Date.now() + 86400000).toISOString().slice(0, 10), available_window: "morning" });

async function offer(p: Provider, requestId: string) {
  const { data, error } = await p.client.rpc("offer_quote_visit", { p_request_id: requestId, p_business_id: p.businessId, p_availability: "Weekday evenings", p_note: "Free estimate" });
  if (error) throw error;
  return data as { id: string; status: string };
}

async function notes(u: TestUser) {
  const { data } = await u.client.from("notifications").select("kind, title, body").order("created_at");
  return data ?? [];
}

describe("in-person quotes", () => {
  it("only turf offers it, and those jobs stay open 14 days", async () => {
    const c = await customer();
    const { error } = await c.client.from("service_requests")
      .insert({ category_id: await categoryId("lawn-mowing"), description: "Yard", timing: "this_week", zip: "78745", in_person_quote: true });
    expect(error?.message).toMatch(/aren't available/);
    const r = await postJob(c);
    expect(r.in_person_quote).toBe(true);
    expect((new Date(r.expires_at).getTime() - Date.now()) / 86_400_000).toBeGreaterThan(13.9);
    // The customer can't switch it off later to let bids in.
    const { error: upd } = await c.client.from("service_requests").update({ in_person_quote: false }).eq("id", r.id);
    expect(upd).not.toBeNull();
  });

  it("pros see the banner flag and can't bid from photos; they offer a visit instead", async () => {
    const c = await customer();
    const p = await provider();
    const r = await postJob(c);
    const { data: feed } = await p.client.rpc("marketplace_feed");
    expect(feed!.find((j: { id: string }) => j.id === r.id)?.in_person_quote).toBe(true);
    const { error } = await p.client.from("bids").insert(bidRow(p, r.id));
    expect(error?.message).toMatch(/in-person quote/);
    const v = await offer(p, r.id);
    expect(v.status).toBe("offered");
    expect((await notes(c)).some((n) => n.kind === "quote_visit")).toBe(true);
    // Still no bid and no chat until invited.
    expect((await p.client.from("bids").insert(bidRow(p, r.id))).error).not.toBeNull();
    expect((await p.client.from("quote_messages").insert({ visit_id: v.id, body: "Hi!" })).error).not.toBeNull();
  });

  it("regular jobs can't take visit offers", async () => {
    const c = await customer();
    const p = await provider();
    const r = await postJob(c, { inPerson: false });
    const { error } = await p.client.rpc("offer_quote_visit", { p_request_id: r.id, p_business_id: p.businessId, p_availability: "Monday", p_note: "" });
    expect(error?.message).toMatch(/regular bids/);
  });

  it("the homeowner invites as many pros as they like; a private chat opens with each invited pro only", async () => {
    const c = await customer();
    const [a, b, d] = [await provider(), await provider(), await provider()];
    const r = await postJob(c);
    const [va, vb, vd] = [await offer(a, r.id), await offer(b, r.id), await offer(d, r.id)];

    const { data: list } = await c.client.rpc("request_quote_visits", { p_request_id: r.id });
    expect((list as unknown[]).length).toBe(3);
    // Another customer and another pro can't read the offers.
    const other = await customer();
    expect(await other.client.rpc("request_quote_visits", { p_request_id: r.id }).then((x) => x.data)).toEqual([]);
    expect((await a.client.from("quote_visits").select("id").eq("request_id", r.id)).data!.map((x) => x.id)).toEqual([va.id]);
    // Pros can't invite themselves.
    expect((await a.client.rpc("invite_quote_visit", { p_visit_id: va.id })).error).not.toBeNull();

    for (const v of [va, vb]) expect((await c.client.rpc("invite_quote_visit", { p_visit_id: v.id })).error).toBeNull();
    expect((await notes(a)).some((n) => n.kind === "quote_visit_invited")).toBe(true);

    expect((await c.client.from("quote_messages").insert({ visit_id: va.id, body: "Can you come Tuesday at 5?" })).error).toBeNull();
    expect((await a.client.from("quote_messages").insert({ visit_id: va.id, body: "Tuesday at 5 works." })).error).toBeNull();
    // Not invited: no chat. Other pros can't read or post in someone else's chat.
    expect((await d.client.from("quote_messages").insert({ visit_id: vd.id, body: "Hello?" })).error).not.toBeNull();
    expect((await b.client.from("quote_messages").select("id").eq("visit_id", va.id)).data).toEqual([]);
    expect((await b.client.from("quote_messages").insert({ visit_id: va.id, body: "Pick me" })).error).not.toBeNull();
    expect((await c.client.from("quote_messages").select("body").eq("visit_id", va.id)).data!.length).toBe(2);
    expect((await notes(a)).some((n) => n.kind === "message")).toBe(true);
  });

  it("invited pros send a sealed price; once the homeowner approves one and they confirm, the job closes for everyone", async () => {
    const c = await customer();
    const [a, b, d] = [await provider(), await provider(), await provider()];
    const r = await postJob(c);
    const [va, vb] = [await offer(a, r.id), await offer(b, r.id)];
    await offer(d, r.id); // offered, never invited
    await c.client.rpc("invite_quote_visit", { p_visit_id: va.id });
    await c.client.rpc("invite_quote_visit", { p_visit_id: vb.id });

    const { data: bidA, error } = await a.client.from("bids").insert(bidRow(a, r.id, 640000)).select().single();
    expect(error).toBeNull();
    expect((await b.client.from("bids").insert(bidRow(b, r.id, 700000))).error).toBeNull();

    const { data: pending } = await c.client.rpc("accept_bid", { p_bid_id: bidA!.id });
    const { error: confirmError } = await a.client.rpc("confirm_booking", { p_booking_id: pending.id, p_arrival_at: new Date(Date.now() + 86_400_000).toISOString() });
    expect(confirmError).toBeNull();

    // Closed: no new offers, no more quote chat, off everyone's board.
    const late = await provider();
    expect((await late.client.rpc("offer_quote_visit", { p_request_id: r.id, p_business_id: late.businessId, p_availability: "Any", p_note: "" })).error).not.toBeNull();
    expect((await c.client.from("quote_messages").insert({ visit_id: vb.id, body: "Still there?" })).error).not.toBeNull();
    const { data: feedD } = await d.client.rpc("marketplace_feed");
    expect(feedD!.some((j: { id: string }) => j.id === r.id)).toBe(false);

    // Everyone else hears the news.
    for (const p of [b, d]) {
      const n = (await notes(p)).find((x) => x.kind === "bid_closed");
      expect(n?.body).toMatch(/another provider was selected/);
    }
    expect((await notes(a)).some((x) => x.kind === "bid_closed")).toBe(false);
  });
});

describe("all jobs: losing bidders are told", () => {
  it("says thanks for your bid, another provider was selected", async () => {
    const c = await customer();
    const [a, b] = [await provider(["lawn-mowing"]), await provider(["lawn-mowing"])];
    const r = await postJob(c, { category: "lawn-mowing", inPerson: false });
    const { data: bidA } = await a.client.from("bids").insert({ ...bidRow(a, r.id, 6000) }).select().single();
    await b.client.from("bids").insert(bidRow(b, r.id, 7000));
    const { data: pending } = await c.client.rpc("accept_bid", { p_bid_id: bidA!.id });
    // Not yet: the chosen pro hasn't confirmed.
    expect((await notes(b)).some((x) => x.kind === "bid_closed")).toBe(false);
    await a.client.rpc("confirm_booking", { p_booking_id: pending.id, p_arrival_at: new Date(Date.now() + 86_400_000).toISOString() });
    const n = (await notes(b)).find((x) => x.kind === "bid_closed");
    expect(n?.title).toBe("Thanks for your bid");
    expect(n?.body).toMatch(/^Unfortunately, another provider was selected for this job/);
  });
});

describe("painting (owner request 2026-12-29)", () => {
  it("is a live service with regular bids only (in-person quotes are turf-only)", async () => {
    const { data } = await anonClient().from("service_categories").select("name, is_active, allows_in_person_quote").eq("slug", "painting").single();
    expect(data).toEqual({ name: "Painting", is_active: true, allows_in_person_quote: false });
    const c = await customer();
    const { error } = await c.client.from("service_requests")
      .insert({ category_id: await categoryId("painting"), description: "Repaint", timing: "this_week", zip: "78745", in_person_quote: true });
    expect(error?.message).toMatch(/aren't available/);
    const r = await postJob(c, { category: "painting", inPerson: false });
    expect(r.in_person_quote).toBe(false);
  });
});
