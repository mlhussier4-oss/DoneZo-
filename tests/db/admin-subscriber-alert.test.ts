/** Owner request 2026-12-30: every admin gets a notification (and phone push) when a pro subscribes. */
import { describe, expect, it } from "vitest";
import { adminClient, businessIdFor, createAdmin, createUser } from "./helpers";

describe("admin alert when a pro subscribes", () => {
  it("alerts once per subscription, not on sign-up, duplicate webhooks or the free month turning paid", async () => {
    const admin = await createAdmin();
    const name = `Alert Lawn ${Date.now()}`;
    const pro = await createUser({ role: "provider", business_name: name, full_name: "Jordan Pro" }, { subscribed: false });
    const businessId = await businessIdFor(pro.id);
    const db = adminClient();
    const tag = Date.now().toString(36);
    const alerts = async () => (await admin.client.from("notifications").select("title, body, link").eq("kind", "admin_new_subscriber").eq("title", `New subscriber: ${name}`)).data ?? [];

    expect(await alerts()).toHaveLength(0); // signing up alone isn't subscribing

    await db.from("business_subscriptions").upsert({ business_id: businessId, stripe_customer_id: `cus_alert_${tag}`, status: "incomplete" });
    expect(await alerts()).toHaveLength(0); // checkout started, not finished

    await db.from("business_subscriptions").update({ status: "trialing", stripe_subscription_id: `sub_alert_1_${tag}` }).eq("business_id", businessId);
    let got = await alerts();
    expect(got).toHaveLength(1);
    expect(got[0].body).toContain("Jordan Pro");
    expect(got[0].body).toContain("Free month started");
    expect(got[0].link).toBe("/admin/businesses");

    await db.from("business_subscriptions").update({ status: "trialing" }).eq("business_id", businessId); // duplicate webhook
    await db.from("business_subscriptions").update({ status: "active" }).eq("business_id", businessId); // free month → paid
    expect(await alerts()).toHaveLength(1);

    // Cancels, then comes back with a new subscription: a new alert.
    await db.from("business_subscriptions").update({ status: "canceled" }).eq("business_id", businessId);
    await db.from("business_subscriptions").update({ status: "active", stripe_subscription_id: `sub_alert_2_${tag}` }).eq("business_id", businessId);
    got = await alerts();
    expect(got).toHaveLength(2);

    // Pros never see admin alerts.
    expect((await pro.client.from("notifications").select("id").eq("kind", "admin_new_subscriber")).data).toHaveLength(0);
  });
});
