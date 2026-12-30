/**
 * Admin "Who's using HomeHire" (owner request 2026-12-30), as real signed-in users against the local database:
 * each person is counted once a day; only admins can read the counts; nobody reads the raw table.
 */
import { describe, expect, it } from "vitest";
import { anonClient, createAdmin, createUser } from "./helpers";

type Activity = {
  today: string; providers_total: number; customers_total: number; providers_today: number; customers_today: number;
  providers_ever: number; customers_ever: number; daily: { day: string; providers: number; customers: number }[];
};

describe("daily activity", () => {
  it("counts each provider and homeowner once a day, next to the totals, for admins only", async () => {
    const admin = await createAdmin();
    const read = async () => (await admin.client.rpc("admin_activity", { p_days: 30 })).data as unknown as Activity;
    const before = await read();

    const pro = await createUser({ role: "provider", business_name: `Activity Pro ${Date.now()}` });
    const home = await createUser({ role: "customer", full_name: "Avery Homeowner" });
    const afterSignup = await read();
    expect(afterSignup.providers_total).toBe(before.providers_total + 1);
    expect(afterSignup.customers_total).toBe(before.customers_total + 1);

    for (const u of [pro, pro, home]) expect((await u.client.rpc("note_activity")).error).toBeNull();
    const after = await read();
    expect(after.providers_today).toBe(afterSignup.providers_today + 1);
    expect(after.customers_today).toBe(afterSignup.customers_today + 1);
    expect(after.providers_ever).toBe(afterSignup.providers_ever + 1);
    expect(after.daily).toHaveLength(30);
    expect(after.daily[0]).toMatchObject({ day: after.today, providers: after.providers_today, customers: after.customers_today });

    // Not for non-admins, and the raw table is closed to everyone.
    expect((await pro.client.rpc("admin_activity", { p_days: 30 })).error).not.toBeNull();
    expect((await anonClient().rpc("admin_activity", { p_days: 30 })).error).not.toBeNull();
    expect((await anonClient().rpc("note_activity")).error).not.toBeNull();
    const peek = await pro.client.from("user_daily_activity" as never).select("*");
    expect(peek.error ?? (peek.data as unknown[]).length === 0).toBeTruthy();
  });
});
