/**
 * Owner decision 2026-12-29: a bid is only a price plus a day and time of day, chosen from fixed options,
 * and a turf quote-visit offer is only fixed time choices. Tested as real signed-in pros against the local
 * database, including pros who go around the app and write to the database directly.
 */
import { describe, expect, it } from "vitest";
import { anonClient, businessIdFor, createUser, type TestUser } from "./helpers";

type Provider = TestUser & { businessId: string };
const day = (n: number) => new Date(Date.now() + n * 86400000).toISOString().slice(0, 10);

async function categoryId(slug: string) {
  const { data } = await anonClient().from("service_categories").select("id").eq("slug", slug).single();
  return data!.id as string;
}

async function provider(slug: string): Promise<Provider> {
  const user = await createUser({ role: "provider", business_name: `Bid Pro ${Date.now()}`, marketplace_enabled: true });
  const businessId = await businessIdFor(user.id);
  await user.client.from("businesses").update({ home_zip: "78704", service_radius_miles: 15 }).eq("id", businessId);
  await user.client.from("provider_categories").insert({ business_id: businessId, category_id: await categoryId(slug) });
  return { ...user, businessId };
}

async function postJob(slug: string, inPerson = false) {
  const c = await createUser({ role: "customer", full_name: "Casey Homeowner" });
  const { data, error } = await c.client.from("service_requests")
    .insert({ category_id: await categoryId(slug), description: "Front and back yard", timing: "this_week", zip: "78745", in_person_quote: inPerson })
    .select().single();
  if (error) throw error;
  return data;
}

describe("bids: price and when only", () => {
  it("a bid is a price plus a day and time of day; the 'when' text is built by HomeHire", async () => {
    const p = await provider("lawn-mowing");
    const r = await postJob("lawn-mowing");
    const { data, error } = await p.client.from("bids")
      .insert({ request_id: r.id, business_id: p.businessId, price_cents: 6500, available_on: day(2), available_window: "afternoon" })
      .select("availability, included, exclusions, message").single();
    expect(error).toBeNull();
    expect(data!.availability).toMatch(/· Afternoon \(12–5pm\)$/);
    expect(data).toMatchObject({ included: null, exclusions: null, message: null });
  });

  it("pros can't write any text into a bid, even by going around the app", async () => {
    const p = await provider("lawn-mowing");
    const r = await postJob("lawn-mowing");
    const base = { request_id: r.id, business_id: p.businessId, price_cents: 6500, available_on: day(1), available_window: "morning" };
    for (const extra of [{ included: "Call me at 512-555-0100" }, { message: "Text me" }, { exclusions: "x" }, { availability: "Meet at my shop" }]) {
      expect((await p.client.from("bids").insert({ ...base, ...extra })).error, JSON.stringify(extra)).not.toBeNull();
    }
    const { data: bid } = await p.client.from("bids").insert(base).select("id").single();
    expect((await p.client.from("bids").update({ message: "Call me" }).eq("id", bid!.id)).error).not.toBeNull();
    expect((await p.client.from("bids").update({ availability: "Call me" }).eq("id", bid!.id)).error).not.toBeNull();
  });

  it("the day must be picked, and be between today and 60 days out", async () => {
    const p = await provider("lawn-mowing");
    const r = await postJob("lawn-mowing");
    const base = { request_id: r.id, business_id: p.businessId, price_cents: 6500 };
    expect((await p.client.from("bids").insert({ ...base, available_window: "morning" })).error?.message).toMatch(/Pick the day/);
    expect((await p.client.from("bids").insert({ ...base, available_on: day(-3), available_window: "morning" })).error?.message).toMatch(/between today/);
    expect((await p.client.from("bids").insert({ ...base, available_on: day(90), available_window: "morning" })).error?.message).toMatch(/between today/);
    expect((await p.client.from("bids").insert({ ...base, available_on: day(1), available_window: "midnight" })).error).not.toBeNull();
  });

  it("turf quote-visit offers take only the fixed time choices and never a note", async () => {
    const p = await provider("turf-installation");
    const r = await postJob("turf-installation", true);
    const offer = (availability: string, note = "") =>
      p.client.rpc("offer_quote_visit", { p_request_id: r.id, p_business_id: p.businessId, p_availability: availability, p_note: note });
    expect((await offer("Call me at 512-555-0100")).error?.message).toMatch(/Pick when you can come out/);
    expect((await offer("Saturdays, my place")).error).not.toBeNull();
    const { data, error } = await offer("Weekday evenings, Saturdays", "Call me at 512-555-0100");
    expect(error).toBeNull();
    expect(data).toMatchObject({ availability: "Weekday evenings, Saturdays", note: null });
  });
});
