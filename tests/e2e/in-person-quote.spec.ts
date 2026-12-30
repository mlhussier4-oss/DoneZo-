/**
 * In-person quotes (owner request 2026-12-29), clicked through as a homeowner and a pro:
 * the homeowner asks for an in-person quote on an Artificial turf job (turf only); the pro sees the banner, can't bid, offers a visit;
 * the homeowner invites them, a chat opens, and after the "visit" the pro sends a sealed price.
 */
import { expect, test, type Page } from "@playwright/test";
import { randomUUID } from "node:crypto";
import { createCustomer, serviceClient, uniqueEmail } from "./helpers";
import { PAYMENT_TERMS_VERSION } from "../../src/config/legal";

const PNG = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==", "base64");
const ZIP = "78653";

async function makeTurfPro() {
  const db = serviceClient();
  const email = uniqueEmail("turf-pro"), password = `Pw-${randomUUID()}1`;
  const name = `Green ${randomUUID().slice(0, 4)} Turf`;
  // Priority, so the 5-minute head start never delays this test.
  const { data, error } = await db.auth.admin.createUser({ email, password, email_confirm: true,
    user_metadata: { role: "provider", business_name: name, full_name: "Pat", marketplace_enabled: true, plan: "priority", payment_terms_version: PAYMENT_TERMS_VERSION } });
  if (error) throw error;
  const { data: m } = await db.from("business_members").select("business_id").eq("user_id", data.user.id).single();
  await db.from("business_subscriptions").upsert({ business_id: m!.business_id, status: "active" });
  await db.from("businesses").update({ home_zip: ZIP, service_radius_miles: 5 }).eq("id", m!.business_id);
  const { data: cat } = await db.from("service_categories").select("id").eq("slug", "turf-installation").single();
  await db.from("provider_categories").upsert({ business_id: m!.business_id, category_id: cat!.id }, { ignoreDuplicates: true });
  return { email, password, name };
}

async function signIn(page: Page, who: { email: string; password: string }, tab: "Customer" | "Provider or admin") {
  await page.goto("/login");
  await page.getByRole("tab", { name: tab }).click();
  await page.getByLabel("Email").fill(who.email);
  await page.getByLabel("Password").fill(who.password);
  await page.getByRole("button", { name: "Sign in" }).click();
  await page.waitForURL((u) => !u.pathname.startsWith("/login"));
}

test("in-person quote: banner for pros, visit offer, homeowner invite, private chat, then a sealed price", async ({ browser }) => {
  test.setTimeout(120_000);
  const painter = await makeTurfPro();
  const homeowner = await createCustomer(uniqueEmail("paint-cust"), "Jordan");
  const description = `Whole backyard and side yard turf ${randomUUID().slice(0, 6)}`;

  // Homeowner posts a turf job and asks for an in-person quote.
  const home = await (await browser.newContext()).newPage();
  await signIn(home, homeowner, "Customer");
  await home.goto("/post-job");
  const tile = home.getByRole("button", { name: /^Artificial turf/ });
  await tile.click();
  await home.getByTestId("request-photos").setInputFiles({ name: "room.png", mimeType: "image/png", buffer: PNG });
  await expect(home.getByRole("button", { name: "Continue" })).toBeEnabled({ timeout: 20_000 });
  await home.getByRole("button", { name: "Continue" }).click();
  await home.getByLabel(/^(What needs to be done\?|Describe the specific job)/).fill(description);
  await home.getByRole("button", { name: "Over 1,500 sq ft" }).click();
  await home.getByRole("button", { name: "Grass", exact: true }).click();
  await home.getByRole("radio", { name: "Request an in-person quote" }).click();
  await expect(home.getByRole("radio", { name: "Request an in-person quote" })).toHaveAttribute("aria-checked", "true");
  await home.getByRole("button", { name: "Continue" }).click();
  await home.getByRole("radio", { name: "Later this week" }).click();
  await home.getByRole("button", { name: "Continue" }).click();
  await home.getByLabel("ZIP code", { exact: true }).fill(ZIP);
  await home.getByRole("button", { name: "Continue" }).click();
  await expect(home.getByText("In-person quote: pros offer to come look first")).toBeVisible();
  await home.getByRole("button", { name: "Post job" }).click();
  await expect(home.getByTestId("quote-visits")).toBeVisible({ timeout: 15_000 });
  await expect(home.getByText("Waiting for pros.")).toBeVisible();

  // The pro sees the banner on the job board and can only offer a visit.
  const pro = await (await browser.newContext()).newPage();
  await signIn(pro, painter, "Provider or admin");
  await pro.goto("/provider/marketplace");
  const card = pro.getByRole("listitem").filter({ hasText: description });
  await expect(card.getByTestId("in-person-banner")).toContainText("In-person quote requested");
  await expect(card.getByTestId("head-start")).toContainText("head start on your quote visit offer!");
  await pro.goto((await card.getByRole("link").first().getAttribute("href"))!);
  await expect(pro.getByRole("heading", { name: "Offer a quote visit" })).toBeVisible();
  await expect(pro.getByLabel("Your price ($)")).toHaveCount(0);
  await pro.getByLabel("Weekday evenings").check();
  await pro.getByLabel("Saturdays").check();
  await expect(pro.locator("form textarea")).toHaveCount(0);
  await pro.getByRole("button", { name: "Offer a quote visit" }).click();
  await expect(pro.getByText("Offer sent.")).toBeVisible();

  // The homeowner sees the offer (with Quick look) and invites the pro out; a private chat opens.
  await home.reload();
  const offer = home.getByTestId("quote-visit-card").filter({ hasText: painter.name });
  await expect(offer).toContainText("Weekday evenings, Saturdays");
  await expect(offer.getByTestId("quick-look")).toBeVisible();
  await offer.getByRole("button", { name: `Invite ${painter.name} out` }).click();
  const homeChat = home.getByTestId("quote-chat");
  await expect(homeChat).toBeVisible();
  await homeChat.getByPlaceholder(`Message ${painter.name}`).fill("Could you come Tuesday at 6?");
  await homeChat.getByRole("button", { name: "Send" }).click();
  await expect(homeChat.getByText("Could you come Tuesday at 6?")).toBeVisible();

  // The pro gets the chat, replies, and after the visit sends a sealed price.
  await pro.reload();
  const proChat = pro.getByTestId("quote-chat");
  await expect(proChat.getByText("Could you come Tuesday at 6?")).toBeVisible();
  await proChat.getByPlaceholder("Message Jordan").fill("Tuesday at 6 works. See you then!");
  await proChat.getByRole("button", { name: "Send" }).click();
  await expect(proChat.getByText("Tuesday at 6 works. See you then!")).toBeVisible();
  await expect(pro.getByRole("heading", { name: "Send your price after the visit" })).toBeVisible();
  await pro.getByLabel("Your price ($)").fill("8400");
  const d = new Date(); d.setDate(d.getDate() + 5);
  await pro.getByLabel("Day you can do it").fill(d.toLocaleDateString("en-CA"));
  await pro.getByLabel("Morning (8am–12pm)").check();
  await pro.getByRole("button", { name: "Send bid" }).click();
  await expect(pro.getByText(/Bid sent/)).toBeVisible();

  // The homeowner sees the reply and the price, ready to choose.
  await home.reload();
  await expect(home.getByText("Tuesday at 6 works. See you then!")).toBeVisible();
  await expect(home.getByText("Prices after the visit (1)")).toBeVisible();
  await expect(home.getByTestId("bid-card").filter({ hasText: "$8,400" })).toBeVisible();
});

test("painting takes regular bids only: no in-person quote option", async ({ page }) => {
  const who = await createCustomer(uniqueEmail("paint-only"));
  await signIn(page, who, "Customer");
  await page.goto("/post-job");
  const tile = page.getByRole("button", { name: /^Painting/ });
  await expect(tile).toContainText("Rooms, ceilings, trim");
  await tile.click();
  await page.getByTestId("request-photos").setInputFiles({ name: "room.png", mimeType: "image/png", buffer: PNG });
  await expect(page.getByRole("button", { name: "Continue" })).toBeEnabled({ timeout: 20_000 });
  await page.getByRole("button", { name: "Continue" }).click();
  await expect(page.getByRole("button", { name: "Interior", exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Walls" }).click();
  await expect(page.getByRole("button", { name: "Walls" })).toHaveAttribute("aria-pressed", "true");
  // Room by room, so pros know how much interior there is.
  await page.getByRole("button", { name: "Living room" }).click();
  await page.getByRole("button", { name: "Kitchen", exact: true }).click();
  await page.getByRole("button", { name: "Bedrooms", exact: true }).click();
  await expect(page.getByRole("button", { name: "Kitchen", exact: true })).toHaveAttribute("aria-pressed", "true");
  await expect(page.getByText("How many bedrooms to paint?")).toBeVisible();
  await expect(page.getByText("How many bathrooms to paint?")).toBeVisible();
  await expect(page.getByText("How do you want prices?")).toHaveCount(0);
  await expect(page.getByRole("radio", { name: "Request an in-person quote" })).toHaveCount(0);
  // Every question answered still posts fine, and the pro sees the rooms spelled out.
  await page.getByRole("button", { name: "Ceilings" }).click();
  await page.getByRole("button", { name: "3", exact: true }).first().click();
  await page.getByRole("button", { name: "2", exact: true }).nth(1).click();
  await page.getByRole("button", { name: "1,500–2,500 sq ft" }).click();
  await page.getByRole("button", { name: "1 story" }).click();
  await page.getByRole("button", { name: "Painter supplies paint" }).click();
  await page.getByLabel(/^(What needs to be done\?|Describe the specific job)/).fill("Repaint the main living areas and three bedrooms");
  await page.getByRole("button", { name: "Continue" }).click();
  await page.getByRole("radio", { name: "Later this week" }).click();
  await page.getByRole("button", { name: "Continue" }).click();
  await page.getByLabel("ZIP code", { exact: true }).fill("78745");
  await page.getByRole("button", { name: "Continue" }).click();
  await expect(page.getByText(/Rooms: Living room, Kitchen, Bedrooms/)).toHaveCount(0); // review shows plain answers
  await expect(page.getByText(/Living room, Kitchen, Bedrooms/)).toBeVisible();
  await page.getByRole("button", { name: "Post job" }).click();
  await expect(page.getByText("Your job is posted.")).toBeVisible({ timeout: 15_000 });
});
