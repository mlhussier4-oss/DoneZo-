/**
 * Not a test: drives the real app to capture screenshots for the provider demo video (owner request 2026-12-31).
 * Runs only with DEMO_SHOTS=<folder>. Everything here is a made-up demo business on the local test database.
 *   DEMO_SHOTS=/path DEMO_LOGO=/path/logo.png npx playwright test tests/e2e/demo-video.spec.ts --project=desktop --trace off
 */
import { expect, test, type Page } from "@playwright/test";
import { activateSubscriptionFor, businessIdForEmail, extractConfirmLink, latestEmail, serviceClient, signUpCustomer, uniqueEmail } from "./helpers";

const OUT = process.env.DEMO_SHOTS;
test.skip(!OUT, "Only for making the demo video");
test.use({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2 });

const shot = async (page: Page, name: string, opts: { full?: boolean } = {}) => {
  await page.waitForLoadState("networkidle");
  await page.evaluate(() => document.fonts.ready);
  await page.waitForTimeout(400);
  await page.screenshot({ path: `${OUT}/${name}.png`, fullPage: opts.full ?? false });
};
const chicagoDay = (offset: number) => {
  const d = new Date(Date.now() + offset * 86400000);
  return new Intl.DateTimeFormat("en-CA", { timeZone: "America/Chicago" }).format(d);
};

test("demo video screenshots", async ({ page, browser }) => {
  test.setTimeout(1_200_000);
  const email = uniqueEmail("demo-owner");
  const password = "Correct-horse-9";

  // 1. Sign up: pick a plan, business name, your name.
  await page.goto("/signup/provider");
  await page.getByText("HomeHire Pro · $19.99/month, with marketplace").click();
  await page.getByLabel("Business name").fill("Sparkle & Shine Home Cleaning");
  await page.getByLabel("Your name").fill("Maria Lopez");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password").fill(password);
  await page.getByLabel(/I agree to the Provider terms/).check();
  await page.getByLabel(/My business is insured/).check();
  await shot(page, "01-signup");
  await page.getByRole("button", { name: "Create provider account" }).click();
  await expect(page.getByText("Check your email")).toBeVisible();
  await page.goto(extractConfirmLink((await latestEmail(email)).html));
  await activateSubscriptionFor(email);
  const db = serviceClient();
  const businessId = await businessIdForEmail(email);
  await db.from("businesses").update({ timezone: "America/Chicago", phone: "(512) 555-0142" }).eq("id", businessId);

  // 2. The brand-new dashboard.
  await page.goto("/provider");
  await shot(page, "02-new-dashboard");

  // 3. Marketplace profile (ZIP, radius, services, payment methods).
  await page.goto("/provider/marketplace/profile");
  await page.getByLabel("Home ZIP code").fill("78704");
  await page.getByLabel("Service radius (miles)").fill("20");
  await page.getByLabel("House cleaning").check();
  await page.getByLabel("Cash", { exact: true }).check();
  await page.getByLabel("Venmo").check();
  await page.getByRole("button", { name: "Save profile" }).click();
  await expect(page.getByText("Profile saved")).toBeVisible();

  // 4. Branding: logo, name on invoices, signature.
  await page.goto("/provider/settings");
  await page.waitForLoadState("networkidle");
  const brand = page.getByTestId("branding");
  await brand.getByTestId("logo-input").setInputFiles(process.env.DEMO_LOGO!);
  await expect(brand.getByRole("img", { name: "Your logo" })).toBeVisible({ timeout: 15_000 });
  await brand.getByLabel("Signature: your name").fill("Maria Lopez");
  await brand.getByLabel("Your title (optional)").fill("Owner");
  await brand.getByRole("button", { name: "Save branding" }).click();
  await expect(brand.getByText("Saved. Your invoices and estimates now show this.")).toBeVisible();
  await brand.scrollIntoViewIfNeeded();
  await brand.screenshot({ path: `${OUT}/06-branding.png` });

  // Demo customers and a week of jobs.
  const people = [
    ["Dana Whitfield", "2401 S Lamar Blvd", "78704"], ["Carlos Romero", "1100 Barton Hills Dr", "78704"],
    ["Priya Shah", "4507 Avenue F", "78751"], ["Jordan Hayes", "6200 Menchaca Rd", "78745"],
    ["Emily Tran", "1802 E 6th St", "78702"], ["Mike O'Neal", "9500 Brodie Ln", "78748"],
  ] as const;
  const jobs = [
    [0, "Biweekly standard clean", 14000, 0, 14], [1, "Deep clean, 3 bed / 2 bath", 26000, 0, 17], [2, "Kitchen + bathrooms", 12000, 0, 20],
    [3, "Move-out clean", 38000, 1, 14], [4, "Biweekly standard clean", 14000, 1, 18], [5, "Deep clean, 4 bed / 3 bath", 34000, 2, 14],
    [0, "Weekly standard clean", 12500, 3, 14], [1, "Biweekly standard clean", 14000, 3, 18], [2, "Post-party clean", 18000, 4, 15],
    [3, "Deep clean, 2 bed / 2 bath", 22000, -1, 15], [4, "Biweekly standard clean", 14000, -2, 14], [5, "Weekly standard clean", 12500, -3, 16],
  ] as const;
  const custIds: string[] = [];
  const addrIds: string[] = [];
  for (const [name, street, zip] of people) {
    const { data: c } = await db.from("crm_customers").insert({ business_id: businessId, full_name: name, phone: "512-555-0101", email: `${name.split(" ")[0].toLowerCase()}@example.com` }).select().single();
    const { data: a } = await db.from("crm_customer_addresses").insert({ business_id: businessId, customer_id: c!.id, line1: street, city: "Austin", state: "TX", postal_code: zip, is_primary: true }).select().single();
    custIds.push(c!.id); addrIds.push(a!.id);
  }
  const jobIds: string[] = [];
  for (const [ci, title, cents, offset, hourUtc] of jobs) {
    const day = chicagoDay(offset);
    const { data: j, error } = await db.from("jobs").insert({
      business_id: businessId, customer_id: custIds[ci], address_id: addrIds[ci], title, price_cents: cents, status: "scheduled",
      scheduled_start: `${day}T${hourUtc}:00:00Z`, scheduled_end: `${day}T${hourUtc + 1}:30:00Z`,
    }).select().single();
    if (error) throw error;
    jobIds.push(j!.id);
  }

  // 5. Finish the past jobs and invoice them; record a cash and a Venmo payment.
  let invoiceUrl = "";
  let customerLink = "";
  for (const [k, id] of [jobIds[9], jobIds[10], jobIds[11]].entries()) {
    await page.goto(`/provider/jobs/${id}`);
    await page.getByRole("button", { name: "Start job" }).click();
    await page.getByRole("button", { name: "Mark complete" }).click();
    await page.getByRole("button", { name: "Create invoice" }).click();
    await expect(page.getByRole("heading", { level: 1, name: /Invoice #/ })).toBeVisible();
    await page.getByRole("button", { name: "Mark as sent" }).click();
    if (k === 0) { invoiceUrl = page.url(); customerLink = await page.getByLabel("Customer link").inputValue(); continue; }
    await page.getByLabel("Method").selectOption(k === 1 ? "cash" : "venmo");
    await page.getByRole("button", { name: "Record payment" }).click();
    await expect(page.getByRole("button", { name: "Record payment" }).filter({ visible: true })).toHaveCount(0);
  }
  await page.goto(invoiceUrl);
  await shot(page, "07-invoice-pro");

  // 6. What the customer opens: logo + signature.
  const customerView = await (await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2 })).newPage();
  await customerView.goto(customerLink);
  await expect(customerView.getByTestId("doc-signature")).toContainText("Maria Lopez");
  await shot(customerView, "08-invoice-customer", { full: true });
  const phone = await (await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true })).newPage();
  await phone.goto(customerLink);
  await phone.evaluate(() => document.fonts.ready);
  await phone.waitForTimeout(400);
  await phone.screenshot({ path: `${OUT}/08b-invoice-phone.png`, fullPage: true });

  // 7. An estimate with line items.
  await page.goto(`/provider/invoices/new?kind=estimate&customer=${custIds[5]}`);
  await page.getByLabel("Line 1 description").fill("Deep clean, 4 bed / 3 bath (2,600 sq ft)");
  await page.getByLabel("Line 1 price").fill("340");
  await page.getByRole("button", { name: "Add line" }).click();
  await page.getByLabel("Line 2 description").fill("Inside oven and fridge");
  await page.getByLabel("Line 2 price").fill("60");
  await page.getByLabel("Tax (%)").fill("8.25");
  await shot(page, "09-estimate");
  await page.getByRole("button", { name: "Save estimate" }).click();
  await expect(page.getByRole("heading", { level: 1, name: /Estimate #1/ })).toBeVisible();

  // 8. Team: one crew member joins, one invite pending; assign a job.
  await page.goto("/provider/employees");
  const crewEmail = uniqueEmail("demo-crew");
  await page.getByLabel("Email").fill(crewEmail);
  await page.getByLabel("Name (optional)").fill("Riley Torres");
  await page.getByRole("button", { name: "Send invite" }).click();
  await expect(page.getByText(`Invitation sent to ${crewEmail}.`)).toBeVisible();
  const mail = await latestEmail(crewEmail);
  const link = mail.html.match(/href="([^"]*\/auth\/confirm\?[^"]*)"/)![1].replaceAll("&amp;", "&");
  const crew = await (await browser.newContext()).newPage();
  await crew.goto(link);
  await crew.getByLabel("New password", { exact: true }).fill("Crew-password-9");
  await crew.getByLabel("Confirm new password").fill("Crew-password-9");
  await crew.getByRole("button", { name: /password/i }).click();
  await crew.waitForLoadState("networkidle");
  await page.getByLabel("Email").fill(uniqueEmail("demo-crew2"));
  await page.getByLabel("Name (optional)").fill("Sam Patel");
  await page.getByRole("button", { name: "Send invite" }).click();
  await expect(page.getByText(/Invitation sent to/)).toBeVisible();
  for (const id of [jobIds[0], jobIds[3], jobIds[5]]) {
    await page.goto(`/provider/jobs/${id}`);
    await page.getByRole("checkbox", { name: /Riley Torres/ }).check();
    await page.getByRole("button", { name: "Save", exact: true }).click();
    await expect(page.getByText("Saved", { exact: true })).toBeVisible();
  }
  await page.goto("/provider/employees");
  await shot(page, "10-team");

  // 9. Calendar, customers, dashboard, payments, reports.
  await page.goto("/provider/calendar?view=week");
  await shot(page, "05-calendar");
  await page.goto("/provider/customers");
  await shot(page, "04-customers");
  await page.goto("/provider");
  await shot(page, "03-dashboard");
  await page.goto("/provider/payments");
  await shot(page, "11-payments");
  await page.goto("/provider/reports");
  await shot(page, "12-reports");

  // 10. Two other local pros, so the homeowner has bids to compare.
  const others: Page[] = [];
  for (const [name, insured] of [["Fresh Nest Cleaning", true], ["Hill Country Maids", false]] as const) {
    const p = await (await browser.newContext()).newPage();
    const e = uniqueEmail("demo-pro");
    await p.goto("/signup/provider");
    await p.getByText("HomeHire Basic · $9.99/month").click();
    await p.getByLabel("Business name").fill(name);
    await p.getByLabel("Your name").fill("Demo Owner");
    await p.getByLabel("Email").fill(e);
    await p.getByLabel("Password").fill(password);
    await p.getByLabel(/I agree to the Provider terms/).check();
    if (insured) await p.getByLabel(/My business is insured/).check();
    await p.getByRole("button", { name: "Create provider account" }).click();
    await expect(p.getByText("Check your email")).toBeVisible();
    await p.goto(extractConfirmLink((await latestEmail(e)).html));
    await p.waitForLoadState("networkidle");
    await activateSubscriptionFor(e);
    await p.goto("/provider/marketplace/profile");
    await expect(p.getByLabel("Home ZIP code")).toBeVisible();
    await p.getByLabel("Home ZIP code").fill("78745");
    await p.getByLabel("Service radius (miles)").fill("20");
    await p.getByLabel("House cleaning").check();
    await p.getByLabel("Cash", { exact: true }).check();
    await p.getByRole("button", { name: "Save profile" }).click();
    await expect(p.getByText("Profile saved")).toBeVisible();
    others.push(p);
  }

  // 11. Homeowner side: home page, sign up, post a job step by step.
  const home = await (await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2 })).newPage();
  await home.goto("/");
  await shot(home, "h01-homepage");
  await signUpCustomer(home, uniqueEmail("demo-home"), { firstName: "Taylor", startAt: "/post-job?category=house-cleaning" });
  await home.waitForLoadState("networkidle");
  await home.getByTestId("request-photos").setInputFiles([process.env.DEMO_ROOM1!, process.env.DEMO_ROOM2!]);
  await expect(home.getByRole("img", { name: "Photo 2" })).toBeVisible();
  await shot(home, "h02-post-photos");
  await home.getByRole("button", { name: "Continue" }).click();
  await home.getByLabel(/^(What needs to be done\?|Describe the specific job)/).fill("Deep clean before family visits next week. Kitchen and both bathrooms need the most attention.");
  const tap = (name: string, nth = 0) => home.getByRole("button", { name, exact: true }).nth(nth).click({ timeout: 5000 }).catch(() => {});
  await tap("House"); await tap("1,500–2,500 sq ft"); await tap("3"); await tap("2", 1); await tap("Kitchen"); await tap("Bathrooms"); await tap("Deep clean");
  await shot(home, "h03-post-describe");
  await home.getByRole("button", { name: "Continue" }).click();
  await home.getByRole("radio", { name: "Later this week" }).click();
  await shot(home, "h04-post-when");
  await home.getByRole("button", { name: "Continue" }).click();
  await home.getByLabel("ZIP code", { exact: true }).fill("78745");
  await home.getByRole("button", { name: "Continue" }).click();
  await expect(home.getByRole("heading", { name: "Review and post" })).toBeVisible();
  await shot(home, "h05-post-review");
  await home.getByRole("button", { name: "Post job" }).click();
  await expect(home.getByText("Your job is posted.")).toBeVisible({ timeout: 15_000 });
  await shot(home, "h06-posted");

  for (const [i, price] of [[0, "260"], [1, "245"]] as const) {
    const p = others[i];
    await p.goto("/provider/marketplace");
    await p.getByRole("link", { name: /Deep clean before family visits/ }).click();
    await p.getByLabel("Your price ($)").fill(price);
    await p.getByLabel("Day you can do it").fill(chicagoDay(3));
    await p.getByLabel("Afternoon (12–5pm)").check();
    await p.getByRole("button", { name: "Send bid" }).click();
    await expect(p.getByText("Bid sent")).toBeVisible();
  }

  await page.goto("/provider/marketplace");
  await shot(page, "13-job-board");
  await page.getByRole("link", { name: /Deep clean before family visits/ }).click();
  await page.getByLabel("Your price ($)").fill("235");
  await page.getByLabel("Day you can do it").fill(chicagoDay(2));
  await page.getByLabel("Morning (8am–12pm)").check();
  await shot(page, "14-bid");
  await page.getByRole("button", { name: "Send bid" }).click();
  await expect(page.getByText("Bid sent")).toBeVisible();

  await home.goto("/customer");
  await home.waitForLoadState("networkidle");
  const lineup = home.getByTestId("bid-lineup").first();
  await lineup.scrollIntoViewIfNeeded();
  await shot(home, "15-homeowner-bids");
  await lineup.getByTestId("profile-bubble").first().hover();
  await expect(lineup.getByTestId("profile-popup").first()).toBeVisible();
  await shot(home, "h07-bid-profile");
  await home.mouse.move(0, 0);

  // 11. The homeowner chooses the bid; the pro is alerted and confirms with an arrival time.
  home.once("dialog", (d) => d.accept());
  await home.getByRole("button", { name: "Choose Sparkle & Shine Home Cleaning" }).click();
  await expect(home.getByTestId("waiting-panel")).toBeVisible();
  await shot(home, "h08-waiting");
  await page.goto("/provider/marketplace?tab=bids");
  const alert = page.getByTestId("pending-alert");
  await expect(alert).toBeVisible({ timeout: 15_000 });
  await shot(page, "16-you-were-chosen");
  await alert.getByRole("link").first().click();
  await expect(page.getByTestId("confirm-panel")).toBeVisible();
  await shot(page, "17-confirm");
  await page.getByTestId("confirm-panel").getByRole("button", { name: "Confirm job" }).click();
  await expect(page.getByTestId("confirm-panel")).toHaveCount(0);

  // 12. Chat opens for both sides.
  await expect(home.getByText(/Sparkle & Shine Home Cleaning confirmed/)).toBeVisible({ timeout: 15_000 });
  const homeMsg = "Hi Maria! It's 6200 Menchaca Rd. We have a friendly cat, supplies are under the sink.";
  await home.getByLabel("Message", { exact: true }).fill(homeMsg);
  await home.getByRole("button", { name: "Send", exact: true }).click();
  await expect(page.getByText(homeMsg)).toBeVisible({ timeout: 15_000 });
  await page.getByLabel("Message", { exact: true }).fill("Thanks Taylor! We'll be there Thursday morning around 9. See you then.");
  await page.getByRole("button", { name: "Send", exact: true }).click();
  await expect(home.getByText(/We'll be there Thursday morning/)).toBeVisible({ timeout: 15_000 });
  const bookingUrl = page.url();
  await page.reload();
  await shot(page, "18-booking-chat");
  await home.reload();
  await home.waitForLoadState("networkidle");
  await home.getByText(/We'll be there Thursday morning/).scrollIntoViewIfNeeded();
  await shot(home, "19-homeowner-chat");

  // 13. Finish the job and get paid in one step.
  await page.goto(bookingUrl);
  const finish = page.getByTestId("finish-job");
  await finish.getByRole("button", { name: "Mark job completed" }).click();
  await finish.getByRole("radio", { name: /^Cash Paid in person/ }).click();
  await finish.scrollIntoViewIfNeeded();
  await shot(page, "20-finish");
  await finish.getByRole("button", { name: "Mark paid & complete job" }).click();
  await expect(page.getByTestId("job-completed")).toBeVisible();
  await page.reload();
  await page.getByText(/The job is done!/).first().scrollIntoViewIfNeeded();
  await shot(page, "21-done");
  await home.reload();
  await home.waitForLoadState("networkidle");
  await home.getByText(/Paid, thank you|Your paid receipt|The job is done/).first().scrollIntoViewIfNeeded().catch(() => {});
  await shot(home, "h10-done");
});
