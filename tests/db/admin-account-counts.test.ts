/** Owner request 2026-12-30: live counts of pro and homeowner accounts on the admin dashboard. */
import { describe, expect, it } from "vitest";
import { anonClient, createAdmin, createUser } from "./helpers";

type Counts = { pros: number; pros_today: number; pros_30d: number; homeowners: number; homeowners_today: number; homeowners_30d: number };

describe("admin account counts", () => {
  it("counts new pro and homeowner accounts, skips guests without an email, and only admins can read it", async () => {
    const admin = await createAdmin();
    const read = async () => (await admin.client.rpc("admin_account_counts")).data as unknown as Counts;
    const before = await read();

    const pro = await createUser({ role: "provider", business_name: `Count Co ${Date.now()}` });
    await createUser({ role: "customer", full_name: "Casey" });
    const guest = anonClient();
    await guest.auth.signInAnonymously();

    const after = await read();
    expect(after.pros).toBe(before.pros + 1);
    expect(after.pros_today).toBe(before.pros_today + 1);
    expect(after.homeowners).toBe(before.homeowners + 1);
    expect(after.homeowners_today).toBe(before.homeowners_today + 1);
    expect(after.pros_30d).toBe(before.pros_30d + 1);
    expect(after.homeowners_30d).toBe(before.homeowners_30d + 1);

    expect((await pro.client.rpc("admin_account_counts")).error).not.toBeNull();
    expect((await anonClient().rpc("admin_account_counts")).error).not.toBeNull();
  });
});
