import { expect, test, type Browser, type Page } from "@playwright/test";
import { atPath, createAdminUser, createCustomer, serviceClient, signInAsAdmin, signUpCustomer, signUpProvider, uniqueEmail } from "./helpers";

const PNG = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==",
  "base64",
);

async function marketplaceProvider(browser: Browser, name: string, zip = "78704", insured = false) {
  const ctx = await browser.newContext();
  const page = await ctx.newPage();
  await signUpProvider(page, { usage: "marketplace", businessName: name, email: uniqueEmail("pro"), insured });
  await page.goto("/provider/marketplace/profile");
  await page.getByLabel("Home ZIP code").fill(zip);
  await page.getByLabel("Service radius (miles)").fill("20");
  await page.getByLabel("Landscaping").check();
  await expect(page.getByRole("checkbox", { name: /Misc \/ other/ })).toBeChecked(); // on for everyone by default
  const card = page.getByRole("checkbox", { name: /Card \(through HomeHire\)/ });
  await expect(card).toBeChecked();
  await expect(card).toBeDisabled(); // mandatory, can't be unticked
  await page.getByLabel("Cash", { exact: true }).check();
  await page.getByLabel("Venmo").check();
  await page.getByRole("button", { name: "Save profile" }).click();
  await expect(page.getByText("Profile saved")).toBeVisible();
  return page;
}

/** A first-time visitor creates their account first (owner decision 2026-11-13), then posts a job. No card. */
let lastCustomerEmail = "";
async function postJobAsNewCustomer(page: Page, description: string) {
  lastCustomerEmail = uniqueEmail("cust");
  await signUpCustomer(page, lastCustomerEmail, { firstName: "Riley", startAt: "/post-job?category=lawn-mowing" });
  await expect(page).toHaveURL(/\/post-job\?category=lawn-mowing/);
  await page.waitForLoadState("networkidle"); // the wizard must be interactive before a file is attached
  await page.getByTestId("request-photos").setInputFiles({ name: "yard.png", mimeType: "image/png", buffer: PNG });
  await expect(page.getByRole("img", { name: "Photo 1" })).toBeVisible();
  await page.getByRole("button", { name: "Continue" }).click();
  await page.getByLabel(/^(What needs to be done\?|Describe the specific job)/).fill(description);
  await page.getByRole("button", { name: /^Medium:/ }).click();
  await page.getByRole("button", { name: "Continue" }).click();
  await page.getByRole("radio", { name: "Later this week" }).click();
  await page.getByRole("button", { name: "Continue" }).click();
  await page.getByLabel("ZIP code", { exact: true }).fill("78745");
  await page.getByRole("button", { name: "Continue" }).click();
  await expect(page.getByRole("heading", { name: "Review and post" })).toBeVisible();
  await expect(page.getByText("Where", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Post job" }).click();
  await expect(page.getByText("Your job is posted.")).toBeVisible({ timeout: 15_000 });
  await expect(page).toHaveURL(/\/customer\?posted=/);
  return new URL(page.url()).searchParams.get("posted")!;
}

/** An existing customer signs in with email and password. */
async function signedInCustomer(page: Page) {
  const { email, password } = await createCustomer(uniqueEmail("cust"));
  await page.goto("/login");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password").fill(password);
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page).toHaveURL(atPath("/customer"));
}

/** A yyyy-mm-dd date N days from today. */
const inDays = (n: number) => { const d = new Date(); d.setDate(d.getDate() + n); return d.toLocaleDateString("en-CA"); };

// Owner decision 2026-12-29: a bid is only the price, a day and a time of day. No text boxes.
async function sendBid(pro: Page, description: string, price: string, daysAhead = 1, timeOfDay = "Morning (8am–12pm)") {
  await pro.goto("/provider/marketplace");
  await pro.getByRole("link", { name: new RegExp(description) }).click();
  await pro.getByLabel("Your price ($)").fill(price);
  await expect(pro.locator("form textarea")).toHaveCount(0);
  await pro.getByLabel("Day you can do it").fill(inDays(daysAhead));
  await pro.getByLabel(timeOfDay).check();
  await pro.getByRole("button", { name: "Send bid" }).click();
  await expect(pro.getByText("Bid sent")).toBeVisible();
}

test.describe("marketplace: post → bid → accept → message → change → complete → review", () => {
  test("the whole customer-to-provider booking works with every privacy rule intact", async ({ page, browser }) => {
    test.setTimeout(180_000);
    const alpha = await marketplaceProvider(browser, "Alpha Lawn Co", "78704", true); // ticked "insured" at sign-up
    const bravo = await marketplaceProvider(browser, "Bravo Yard Pros");

    // 1. A new customer creates an account (first name, email, password), posts a job with no card, and lands on their dashboard.
    const description = `Front and back yard, quarter acre, ref ${Date.now()}`;
    const requestId = await postJobAsNewCustomer(page, description);
    const requestPath = `/customer/requests/${requestId}`;
    await expect(page.getByText("Waiting for bids.")).toBeVisible();

    // A red "new jobs" badge appears on Marketplace by itself (no reload) while the provider is on another page.
    await expect(alpha.getByTestId("new-jobs-badge")).toHaveText("1", { timeout: 20_000 });

    // 2. Both providers see it on their job board with the photo and the customer's first name, and nothing else about them.
    for (const pro of [alpha, bravo]) {
      await pro.goto("/provider/marketplace");
      await pro.getByRole("link", { name: new RegExp(description) }).click();
      await expect(pro.getByText(description)).toBeVisible();
      await expect(pro.getByRole("img", { name: "Customer photo 1" })).toBeVisible();
      await expect(pro.getByText("ZIP 78745")).toBeVisible();
      await expect(pro.getByText("Posted by Riley")).toBeVisible();
      await expect(pro.getByText(lastCustomerEmail)).toHaveCount(0);
    }
    // Having opened the job board, the badge is cleared.
    await alpha.goto("/provider/marketplace");
    await expect(alpha.getByTestId("new-jobs-badge")).toHaveCount(0, { timeout: 15_000 });

    // 3. Sealed bids.
    await sendBid(alpha, description, "65", 2, "Morning (8am–12pm)");
    await sendBid(bravo, description, "70", 3, "Afternoon (12–5pm)");
    await bravo.reload();
    await expect(bravo.getByText("$65.00")).toHaveCount(0); // never sees Alpha's price

    // The owner's "Marketplace live" view shows the job with both bids side by side.
    const adminCtx = await browser.newContext();
    const admin = await adminCtx.newPage();
    await signInAsAdmin(admin, await createAdminUser());
    await admin.goto("/admin/marketplace?status=open");
    const liveJob = admin.getByTestId("live-jobs").locator("li").filter({ hasText: description });
    await expect(liveJob).toContainText("Alpha Lawn Co");
    await expect(liveJob).toContainText("$65.00");
    await expect(liveJob).toContainText("Bravo Yard Pros");
    await expect(liveJob).toContainText("$70.00");
    await adminCtx.close();

    // 4. Bids appear live in the drop-down under the job, without reloading. The customer picks one.
    await expect(page.getByText("Bids (2)")).toBeVisible({ timeout: 15_000 });
    await expect(page.getByTestId("pick-note")).toContainText("that provider has 5 minutes to confirm your job");
    // The bid line-up (owner request 2026-12-30): earliest bid first, with how long ago each was sent.
    const lineup = page.getByTestId("bid-lineup");
    const rows = lineup.getByTestId("bid-card");
    await expect(rows.first()).toContainText("Alpha Lawn Co");
    await expect(rows.first()).toContainText("First bid");
    await expect(rows.nth(1)).toContainText("Bravo Yard Pros");
    await expect(rows.first().getByTestId("bid-age")).toContainText(/Sent .* ago · .* after you posted/);
    // Hovering a pro's picture pops up their profile; only Alpha said they're insured.
    await lineup.scrollIntoViewIfNeeded();
    await page.mouse.wheel(0, 250);
    if (process.env.LINEUP_SHOT) await page.screenshot({ path: process.env.LINEUP_SHOT.replace(".png", "-clean.png") });
    await rows.first().getByTestId("profile-bubble").hover();
    await expect(rows.first().getByTestId("profile-popup")).toContainText("Insured");
    if (process.env.LINEUP_SHOT) await page.screenshot({ path: process.env.LINEUP_SHOT, fullPage: false });
    await rows.nth(1).getByTestId("profile-bubble").hover();
    await expect(rows.nth(1).getByTestId("profile-popup")).toBeVisible();
    await expect(rows.nth(1).getByTestId("profile-popup")).not.toContainText("Insured");
    await page.mouse.move(0, 0);
    page.once("dialog", (d) => d.accept());
    await page.getByRole("button", { name: "Choose Alpha Lawn Co" }).click();
    const waiting = page.getByTestId("waiting-panel");
    await expect(waiting.getByText("Waiting for Alpha Lawn Co to confirm")).toBeVisible();
    await expect(waiting.getByRole("timer")).toHaveText(/^[45]:\d\d$/);
    // No chat yet: it opens only once the provider commits (owner decision 2026-11-12).
    await expect(page.getByLabel("Message", { exact: true })).toHaveCount(0);

    // 5. Alpha is alerted on any page and confirms the job and price with an arrival time.
    await alpha.goto("/provider/marketplace?tab=bids");
    const alert = alpha.getByTestId("pending-alert");
    await expect(alert).toBeVisible({ timeout: 15_000 });
    await alert.getByRole("link").first().click();
    const confirmPanel = alpha.getByTestId("confirm-panel");
    await expect(confirmPanel.getByRole("timer")).toHaveText(/^[45]:\d\d$/);
    await expect(alpha.getByLabel("Message", { exact: true })).toHaveCount(0); // no chat before confirming
    await confirmPanel.getByRole("button", { name: "Confirm job" }).click();
    const alphaBookingUrl = alpha.url();
    // HomeHire shares no address, phone or email: only the first name. The customer sends what they choose in the chat.
    await expect(alpha.getByText("Your customer will send the address in the chat.")).toBeVisible();
    await expect(alpha.getByText(lastCustomerEmail)).toHaveCount(0);
    await expect(alpha.getByTestId("confirm-panel")).toHaveCount(0);
    await bravo.goto("/provider/marketplace?tab=bids");
    await expect(bravo.getByText("Not chosen")).toBeVisible();

    // 6. The customer sees the confirmation live, and the chat opens under the job for both sides.
    await expect(page.getByText("Alpha Lawn Co confirmed · $65.00")).toBeVisible({ timeout: 15_000 });
    await expect(page.getByText(/^Arriving /)).toBeVisible();
    await page.getByLabel("Message", { exact: true }).fill("Hi, I'm Riley. Address is 1100 Bluebonnet Ln, gate code 4512");
    await page.getByRole("button", { name: "Send", exact: true }).click();
    await expect(page.getByText("Hi, I'm Riley. Address is 1100 Bluebonnet Ln, gate code 4512")).toBeVisible();
    await expect(alpha.getByText("Hi, I'm Riley. Address is 1100 Bluebonnet Ln, gate code 4512")).toBeVisible({ timeout: 15_000 });
    await alpha.getByLabel("Message", { exact: true }).fill("Thanks Riley, see you then!");
    await alpha.getByRole("button", { name: "Send", exact: true }).click();
    await expect(page.getByText("Thanks Riley, see you then!")).toBeVisible({ timeout: 15_000 });
    await page.goto(requestPath);
    await expect(page.getByText("Agreed price")).toBeVisible();

    // 7. A price change needs the customer's approval.
    await alpha.getByLabel("New total price ($)").fill("80");
    await alpha.getByLabel("What changed?").fill("Back yard also needs weed-eating along the fence");
    await alpha.getByRole("button", { name: "Send to customer for approval" }).click();
    await expect(alpha.getByText("Waiting for the customer: $80.00")).toBeVisible();
    await page.reload();
    await expect(page.getByText("Your provider proposed a change")).toBeVisible();
    await page.getByRole("button", { name: "Approve new price" }).click();
    await expect(page.getByText("Originally $65.00")).toBeVisible();
    await expect(page.getByText("$80.00").first()).toBeVisible();

    // 8. One step to finish (owner request 2026-11-12): "Mark job completed" → form of payment → Cash.
    await alpha.reload();
    const finish = alpha.getByTestId("finish-job");
    await finish.getByRole("button", { name: "Mark job completed" }).click();
    await expect(finish.getByRole("radiogroup", { name: "Form of payment" })).toBeVisible();
    await finish.getByRole("radio", { name: /^Cash Paid in person/ }).click();
    await finish.getByRole("button", { name: "Mark paid & complete job" }).click();
    await expect(alpha.getByTestId("finish-job")).toHaveCount(0); // the page refreshes into its completed state
    await expect(alpha.getByTestId("job-completed")).toBeVisible();
    // The paid invoice and a thank-you went to the customer in the chat; the job is completed and paid.
    await alpha.reload();
    await expect(alpha.getByText(/The job is done! Paid \$80\.00 by cash/)).toBeVisible();
    await expect(alpha.getByText("completed", { exact: true }).first()).toBeVisible();
    // Their progress card: 1 job done toward Bronze, with profile tips and a clean cancellation record.
    await alpha.goto("/provider/marketplace");
    const progress = alpha.getByTestId("provider-progress");
    await expect(progress.getByTestId("rank-meter")).toContainText("1 job done");
    await expect(progress.getByTestId("rank-meter")).toContainText("4 more jobs to reach Bronze");
    await expect(progress.getByTestId("profile-strength")).toContainText("Strong profiles win more jobs and happier customers.");
    await expect(progress.getByTestId("cancellation-meter")).toContainText("No cancellations");

    // 9. The homeowner's dashboard asks them to rate the provider; the public profile reflects it.
    await page.goto("/customer");
    const rate = page.getByTestId("rate-provider");
    await expect(rate.getByText("Thank you for being a great customer!")).toBeVisible();
    await expect(rate.getByText("Your job is complete. How did Alpha Lawn Co do?")).toBeVisible();
    await rate.getByRole("radio", { name: "5 stars" }).click();
    await rate.getByLabel("Comments (optional)").fill("On time and did a great job.");
    await rate.getByTestId("review-photos").setInputFiles({ name: "done.png", mimeType: "image/png", buffer: PNG });
    await expect(rate.getByRole("img", { name: "Review photo 1" })).toBeVisible();
    await rate.getByRole("button", { name: "Post review" }).click();
    await expect(page.getByTestId("rate-provider")).toHaveCount(0);
    await page.goto(requestPath);
    await expect(page.getByRole("heading", { name: "Your review" })).toBeVisible();
    // Save my home: the ZIP and yard size from this job are remembered for next time.
    await page.goto("/customer/account");
    await expect(page.getByTestId("my-home")).toContainText("ZIP 78745");
    await expect(page.getByTestId("my-home")).toContainText("Yard: Medium");
    await page.goto(requestPath);
    // Book again: the same answers come back, ready to post (the pro who did it gets invited).
    await expect(page.getByTestId("book-again").getByRole("link", { name: "Book Alpha Lawn Co again" })).toBeVisible();
    await page.getByTestId("book-again").getByRole("link", { name: "Book Alpha Lawn Co again" }).click();
    await expect(page).toHaveURL(/\/post-job\?again=/);
    await page.goto(requestPath);

    // 10. Repeat visits (owner decision 2026-11-12): the homeowner asks, the provider accepts, visits are scheduled.
    await page.getByRole("button", { name: "Make it recurring with Alpha Lawn Co" }).click();
    const repeat = page.getByTestId("repeat-form");
    await repeat.getByRole("radio", { name: "Every 2 weeks" }).click();
    await repeat.getByLabel("Number of visits").selectOption("3");
    await repeat.getByLabel("First visit").fill(new Date(Date.now() + 7 * 86_400_000).toISOString().slice(0, 10));
    await expect(repeat.getByText("Total if all visits happen: $240.00")).toBeVisible();
    await repeat.getByRole("button", { name: "Send request to Alpha Lawn Co" }).click();
    await expect(page.getByTestId("repeat-pending")).toContainText("Every 2 weeks · 3 visits");
    await alpha.goto(alphaBookingUrl);
    await alpha.waitForLoadState("networkidle"); // let the page finish loading before tapping
    await alpha.getByTestId("repeat-request").getByRole("button", { name: "Accept and schedule visits" }).click();
    await expect(alpha.getByTestId("repeat-schedule").getByRole("link")).toHaveCount(3, { timeout: 20_000 });
    await alpha.goto("/provider/jobs");
    await expect(alpha.getByText(/repeat visit 1 of 3/)).toBeVisible();
    await page.reload();
    await expect(page.getByTestId("repeat-visits").getByRole("listitem")).toHaveCount(3);
    await page.getByRole("link", { name: "Alpha Lawn Co" }).first().click();
    // Previous pages stay mounted (hidden) for instant back-navigation, so look at visible text only.
    await expect(page.getByText("5.0").filter({ visible: true }).first()).toBeVisible();
    await expect(page.getByText("On time and did a great job.").filter({ visible: true })).toBeVisible();
    await expect(page.getByText(/1 job completed on HomeHire/).filter({ visible: true })).toBeVisible();
  });

  test("the customer can give the chosen provider 10 more minutes, or drop them and pick another bid", async ({ page, browser }) => {
    test.setTimeout(150_000);
    const slow = await marketplaceProvider(browser, "Slow Mow Co");
    const backup = await marketplaceProvider(browser, "Backup Lawn Co");
    const description = `Countdown test yard, ref ${Date.now()}`;
    const requestId = await postJobAsNewCustomer(page, description);
    await sendBid(slow, description, "60", 0, "Any time that day");
    await sendBid(backup, description, "62", 1, "Evening (5–8pm)");
    await expect(page.getByText("Bids (2)")).toBeVisible({ timeout: 15_000 });
    page.once("dialog", (d) => d.accept());
    await page.getByRole("button", { name: "Choose Slow Mow Co" }).click();
    const waiting = page.getByTestId("waiting-panel");
    await expect(waiting).toBeVisible();
    await expect(waiting.getByRole("button", { name: "Give them 10 more minutes" })).toHaveCount(0); // not before 2:00

    // Fast-forward: only 1:30 left. The options appear.
    await serviceClient().from("bookings").update({ confirm_by: new Date(Date.now() + 90_000).toISOString() }).eq("request_id", requestId).eq("status", "pending");
    await page.reload();
    await waiting.getByRole("button", { name: "Give them 10 more minutes" }).click();
    await expect(waiting.getByRole("timer")).toHaveText(/^1[01]:\d\d$/);

    await serviceClient().from("bookings").update({ confirm_by: new Date(Date.now() + 60_000).toISOString() }).eq("request_id", requestId).eq("status", "pending");
    await page.reload();
    page.once("dialog", (d) => d.accept());
    await waiting.getByRole("button", { name: "Drop provider" }).click();
    // Back to the bids: only Backup's is left; the dropped provider is told.
    await expect(page.getByText("Bids (1)")).toBeVisible();
    await expect(page.getByRole("button", { name: "Choose Backup Lawn Co" })).toBeVisible();
    await slow.goto("/provider/marketplace?tab=bids");
    await expect(slow.getByText("Not confirmed in time")).toBeVisible();
  });

  test("house cleaning asks type of home, size, bathrooms and which rooms (several allowed)", async ({ page }) => {
    await signedInCustomer(page);
    await page.goto("/post-job?category=house-cleaning");
    await page.waitForLoadState("networkidle");
    await page.getByTestId("request-photos").setInputFiles({ name: "room.png", mimeType: "image/png", buffer: PNG });
    await page.getByRole("button", { name: "Continue" }).click();
    await page.getByLabel(/^(What needs to be done\?|Describe the specific job)/).fill("Two-bedroom apartment, regular clean");
    await page.getByRole("button", { name: "Apartment" }).click();
    await page.getByRole("button", { name: "1,000–1,500 sq ft" }).click();
    await page.getByRole("group", { name: /^Bathrooms/ }).getByRole("button", { name: "2", exact: true }).click();
    await page.getByRole("button", { name: "Kitchen" }).click();
    await page.getByRole("button", { name: "Living room" }).click();
    await page.getByRole("button", { name: "Bathrooms", exact: true }).click();
    await expect(page.getByRole("button", { name: "Kitchen" })).toHaveAttribute("aria-pressed", "true");
    await expect(page.getByRole("button", { name: "Living room" })).toHaveAttribute("aria-pressed", "true");
    await page.getByRole("button", { name: "Living room" }).click(); // tap again to unselect
    await expect(page.getByRole("button", { name: "Living room" })).toHaveAttribute("aria-pressed", "false");
    await page.getByRole("button", { name: "Continue" }).click();
    await page.getByRole("radio", { name: "Tomorrow" }).click();
    await page.getByRole("button", { name: "Continue" }).click();
    await page.getByLabel("ZIP code", { exact: true }).fill("78745");
    await page.getByRole("button", { name: "Continue" }).click();
    await expect(page.getByText(/Apartment · 1,000–1,500 sq ft · 2 · Kitchen, Bathrooms/)).toBeVisible();
  });

  test("a provider can hide a job from their board and unhide it", async ({ page, browser }) => {
    test.setTimeout(120_000);
    const pro = await marketplaceProvider(browser, "Picky Lawn Co");
    const description = `Hide test yard, ref ${Date.now()}`;
    await postJobAsNewCustomer(page, description);
    await pro.goto("/provider/marketplace");
    const card = pro.locator("li").filter({ hasText: description });
    await expect(card).toBeVisible();
    await card.getByRole("button", { name: "Hide this job" }).click();
    await expect(pro.locator("li").filter({ hasText: description })).toHaveCount(0);
    await pro.getByRole("link", { name: /^Hidden jobs \(\d+\)$/ }).click();
    const hidden = pro.locator("li").filter({ hasText: description });
    await expect(hidden).toBeVisible();
    await hidden.getByRole("button", { name: "Show this job again" }).click();
    await expect(pro.locator("li").filter({ hasText: description })).toHaveCount(0);
    await pro.getByRole("link", { name: "← Back to jobs near you" }).click();
    await expect(pro.locator("li").filter({ hasText: description })).toBeVisible();
  });

  test("lawn dimensions show the square footage, and car detailing asks its own questions", async ({ page }) => {
    await signedInCustomer(page);
    await page.goto("/post-job?category=lawn-mowing");
    await page.waitForLoadState("networkidle");
    await page.getByTestId("request-photos").setInputFiles({ name: "yard.png", mimeType: "image/png", buffer: PNG });
    await page.getByRole("button", { name: "Continue" }).click();
    // Landscaping (owner request 2026-12-30): common jobs to pick from, then a box for the specific job.
    await page.getByRole("button", { name: "Lawn mowing", exact: true }).click();
    await page.getByRole("button", { name: "Hedge and shrub trimming" }).click();
    await expect(page.getByRole("button", { name: "Hedge and shrub trimming" })).toHaveAttribute("aria-pressed", "true");
    await page.getByLabel("Describe the specific job").fill("Mow the back yard, trim the hedges by the fence");
    if (process.env.LANDSCAPE_SHOT) await page.screenshot({ path: process.env.LANDSCAPE_SHOT, fullPage: true });
    await page.getByRole("button", { name: "Small: under 3,000 sq ft" }).click();
    await page.getByLabel("Yard dimensions in feet, if you know them (optional)").fill("40x60");
    await expect(page.getByText("≈ 2,400 sq ft")).toBeVisible();
    await page.getByRole("button", { name: "Continue" }).click();
    await page.getByRole("radio", { name: "Tomorrow" }).click();
    await page.getByRole("button", { name: "Continue" }).click();
    await page.getByLabel("ZIP code", { exact: true }).fill("78745");
    await page.getByRole("button", { name: "Continue" }).click();
    await expect(page.getByText(/Small: under 3,000 sq ft · 40x60/)).toBeVisible();

    await page.goto("/post-job?category=car-detailing");
    await page.waitForLoadState("networkidle");
    await page.getByTestId("request-photos").setInputFiles({ name: "car.png", mimeType: "image/png", buffer: PNG });
    await page.getByRole("button", { name: "Continue" }).click();
    await page.getByLabel(/^(What needs to be done\?|Describe the specific job)/).fill("Full detail on the family SUV");
    await page.getByRole("button", { name: "SUV or crossover" }).click();
    await page.getByRole("button", { name: "Both", exact: true }).click();
    await page.getByRole("button", { name: "Water and power" }).click();
    await page.getByRole("button", { name: "Continue" }).click();
    await page.getByRole("radio", { name: "Tomorrow" }).click();
    await page.getByRole("button", { name: "Continue" }).click();
    await page.getByLabel("ZIP code", { exact: true }).fill("78745");
    await page.getByRole("button", { name: "Continue" }).click();
    await expect(page.getByText(/SUV or crossover · Both · Water and power/)).toBeVisible();
  });

  test("movers: number of items, stairs at both ends, and pickup and delivery ZIP codes", async ({ page }) => {
    await signedInCustomer(page);
    await page.goto("/post-job?category=moving");
    await page.waitForLoadState("networkidle");
    await page.getByTestId("request-photos").setInputFiles({ name: "boxes.png", mimeType: "image/png", buffer: PNG });
    await page.getByRole("button", { name: "Continue" }).click();
    await page.getByLabel(/^(What needs to be done\?|Describe the specific job)/).fill("Move a 2-bedroom apartment");
    await page.getByRole("button", { name: "16–30 items" }).click();
    await page.getByRole("group", { name: "Stairs at pickup" }).getByRole("button", { name: "2 flights" }).click();
    await page.getByRole("group", { name: "Stairs at delivery" }).getByRole("button", { name: "Ground floor or elevator" }).click();
    await page.getByLabel("Pickup ZIP code (optional)").fill("787a04"); // letters are ignored
    await expect(page.getByLabel("Pickup ZIP code (optional)")).toHaveValue("78704");
    await page.getByLabel("Delivery ZIP code (optional)").fill("7874");
    await expect(page.getByRole("button", { name: "Continue" })).toBeDisabled(); // incomplete ZIP
    await page.getByLabel("Delivery ZIP code (optional)").fill("78745");
    await page.getByRole("button", { name: "Continue" }).click();
    await page.getByRole("radio", { name: "Tomorrow" }).click();
    await page.getByRole("button", { name: "Continue" }).click();
    await page.getByLabel("ZIP code", { exact: true }).fill("78704");
    await page.getByRole("button", { name: "Continue" }).click();
    await expect(page.getByText(/16–30 items · 2 flights · Ground floor or elevator · 78704 · 78745/)).toBeVisible();
  });

  test("ZIP codes outside the Austin area are turned away", async ({ page }) => {
    await signedInCustomer(page);
    await page.goto("/post-job?category=lawn-mowing");
    await page.waitForLoadState("networkidle");
    // Photos are required: no way past this step without one (owner decision 2026-11-12).
    await expect(page.getByRole("button", { name: "Add a photo to continue" })).toBeDisabled();
    await page.getByTestId("request-photos").setInputFiles({ name: "yard.png", mimeType: "image/png", buffer: PNG });
    await page.getByRole("button", { name: "Continue" }).click();
    await page.getByLabel(/^(What needs to be done\?|Describe the specific job)/).fill("Mow the lawn");
    await page.getByRole("button", { name: "Continue" }).click();
    await page.getByRole("radio", { name: "As soon as possible" }).click();
    await page.getByRole("button", { name: "Continue" }).click();
    await page.getByLabel("ZIP code", { exact: true }).fill("75201");
    await page.getByRole("button", { name: "Continue" }).click();
    await expect(page.getByText("We're starting in the Austin, TX area")).toBeVisible();
  });

  test("a CRM-only provider never sees the marketplace", async ({ page }) => {
    await signUpProvider(page, { usage: "crm", businessName: "Quiet CRM Co", email: uniqueEmail("quiet") });
    const nav = page.getByRole("navigation", { name: "Business navigation" }).first();
    await expect(nav.getByRole("link", { name: "Marketplace" })).toHaveCount(0);
    for (const path of ["/provider/marketplace", "/provider/marketplace/profile"]) {
      await page.goto(path);
      await expect(page).toHaveURL(atPath("/provider/settings"));
    }
  });
});

test.describe("posting a job on a phone @mobile", () => {
  test("the wizard fits the screen and starts with large service buttons @mobile", async ({ page }) => {
    await signedInCustomer(page);
    await page.goto("/post-job");
    await expect(page.getByRole("heading", { name: "What do you need done?" })).toBeVisible();
    await expect(page.getByRole("button", { name: "Landscaping" })).toBeVisible();
    const box = await page.getByRole("button", { name: "Landscaping" }).boundingBox();
    expect(box!.height).toBeGreaterThanOrEqual(44);
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    expect(overflow).toBeLessThanOrEqual(0);
  });
});
