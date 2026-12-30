import { expect, test } from "@playwright/test";
import { atPath, createAdminUser, deleteTestCategories, signInAsAdmin, signInWithCode, signUpCustomer, createCustomer, businessIdForEmail, serviceClient, signUpProvider, uniqueEmail } from "./helpers";

const PNG = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==", "base64");

test.describe("public site", () => {
  test("homepage shows the promise and every service", async ({ page }) => {
    await page.goto("/");
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Post a job. Receive bids. Choose your provider.");
    for (const name of ["Junk removal", "Landscaping", "Pet waste pickup", "Pressure washing", "House cleaning", "Car detailing", "Movers", "Misc / other"]) {
      await expect(page.getByRole("link", { name: new RegExp(name) })).toBeVisible();
    }
    await expect(page.getByRole("link", { name: /Turf installation/ })).toHaveCount(0);
  });

  test("FAQ and cancellation policy pages are linked from every page's footer", async ({ page }) => {
    await page.goto("/");
    await page.getByRole("navigation", { name: "Footer" }).getByRole("link", { name: "FAQ" }).click();
    await expect(page.getByRole("heading", { name: "Questions & answers" })).toBeVisible();
    await expect(page.getByTestId("faq-homeowners")).toContainText("Who can see my information?");
    await expect(page.getByTestId("faq-pros")).toContainText("How does the free month work?");
    await page.getByRole("navigation", { name: "Footer" }).getByRole("link", { name: "Cancellations" }).click();
    await expect(page.getByRole("heading", { name: "Cancellation & no-show policy" })).toBeVisible();
    await expect(page.getByTestId("policy-levels")).toContainText("3 cancellations: Red.");
  });

  test("protected areas send signed-out visitors to log in", async ({ page }) => {
    for (const path of ["/provider", "/customer", "/admin", "/provider/settings"]) {
      await page.goto(path);
      await expect(page).toHaveURL((url) => url.pathname === "/login" && url.searchParams.get("next") === path);
    }
  });
});

test.describe("provider accounts", () => {
  test("payment terms: required at sign-up, and an existing owner must accept before continuing", async ({ page }) => {
    await page.goto("/signup/provider");
    await page.getByText("HomeHire Basic · $9.99/month").click();
    await page.getByLabel("Business name").fill("No Terms Co");
    await page.getByLabel("Your name").fill("Test Owner");
    await page.getByLabel("Email").fill(uniqueEmail("noterms"));
    await page.getByLabel("Password").fill("Correct-horse-9");
    await page.getByRole("button", { name: "Create provider account" }).click();
    await expect(page.getByText("Please read and accept the Provider terms.")).toBeVisible();

    const email = uniqueEmail("terms");
    await signUpProvider(page, { usage: "crm", businessName: "Terms Co", email });
    await expect(page.getByTestId("accept-payment-terms")).toHaveCount(0); // accepted at sign-up
    // An owner who signed up before the terms existed is asked once.
    await serviceClient().from("businesses").update({ payment_terms_version: null }).eq("id", await businessIdForEmail(email));
    await page.reload();
    const gate = page.getByTestId("accept-payment-terms");
    await expect(gate).toBeVisible();
    await gate.getByLabel(/I agree to the Provider terms/).check();
    await gate.getByRole("button", { name: "Accept and continue" }).click();
    await expect(gate).toHaveCount(0);
    await expect(page.getByText("Terms Co · HomeHire Pro", { exact: true })).toBeVisible();
  });

  test("CRM-only provider: signs up, never sees the marketplace, and can switch it on later", async ({ page }) => {
    const email = uniqueEmail("crm");
    await signUpProvider(page, { usage: "crm", businessName: "Green Blade Lawn Care", email });

    await expect(page.getByText("Green Blade Lawn Care · HomeHire Pro", { exact: true })).toBeVisible();
    const nav = page.getByRole("navigation", { name: "Business navigation" }).first();
    await expect(nav.getByRole("link", { name: "Customers" })).toBeVisible();
    await expect(nav.getByRole("link", { name: "Marketplace" })).toHaveCount(0);

    // Typing the marketplace URL directly is blocked on the server.
    await page.goto("/provider/marketplace");
    await expect(page).toHaveURL(atPath("/provider/settings"));

    // Turn the marketplace on: same account, nothing moved.
    await page.getByRole("button", { name: "Turn on marketplace access" }).click();
    await expect(page.getByText("Marketplace access is on.")).toBeVisible();
    await expect(nav.getByRole("link", { name: "Marketplace" })).toBeVisible();
    await nav.getByRole("link", { name: "Marketplace" }).click();
    await expect(page.getByRole("heading", { name: "Marketplace" })).toBeVisible();

    // And off again.
    await page.goto("/provider/settings");
    await page.getByRole("button", { name: "Turn off marketplace access" }).click();
    await expect(page.getByText(/Marketplace access is off/)).toBeVisible();
    await expect(nav.getByRole("link", { name: "Marketplace" })).toHaveCount(0);
  });

  test("Marketplace provider: signs up with the marketplace already on", async ({ page }) => {
    await signUpProvider(page, { usage: "marketplace", businessName: "Shine Pressure Washing", email: uniqueEmail("mkt") });
    await expect(page.getByText("Shine Pressure Washing · HomeHire Pro with the marketplace")).toBeVisible();
    const nav = page.getByRole("navigation", { name: "Business navigation" }).first();
    await expect(nav.getByRole("link", { name: "Marketplace" })).toBeVisible();
  });

  test("provider can edit business details, sign out and sign back in with a password", async ({ page }) => {
    const email = uniqueEmail("edit");
    const { password } = await signUpProvider(page, { usage: "crm", businessName: "Old Name LLC", email });

    await page.goto("/provider/settings");
    await page.getByLabel("Business name", { exact: true }).fill("New Name LLC");
    await page.getByLabel("Business phone").fill("555-0142");
    await page.getByRole("button", { name: "Save changes" }).click();
    await expect(page.getByText("Saved.")).toBeVisible();

    await page.getByRole("button", { name: "Sign out" }).first().click();
    await expect(page).toHaveURL(atPath("/"));
    await page.goto("/provider");
    await expect(page).toHaveURL(/\/login/);

    await page.getByRole("tab", { name: "Provider or admin" }).click();
    await page.getByLabel("Email").fill(email);
    await page.getByLabel("Password").fill(password);
    await page.getByRole("button", { name: "Sign in" }).click();
    await expect(page).toHaveURL(atPath("/provider"));
    await expect(page.getByText("New Name LLC · HomeHire Pro", { exact: true })).toBeVisible();
  });

  test("wrong password shows a clear error", async ({ page }) => {
    const email = uniqueEmail("wrong");
    await signUpProvider(page, { usage: "crm", businessName: "Wrong Pw Co", email });
    await page.getByRole("button", { name: "Sign out" }).first().click();
    await page.goto("/login?next=/provider");
    await page.getByLabel("Email").fill(email);
    await page.getByLabel("Password").fill("not-the-password");
    await page.getByRole("button", { name: "Sign in" }).click();
    await expect(page.getByText("That email and password don't match")).toBeVisible();
  });

  test("a provider cannot open customer or admin areas", async ({ page }) => {
    await signUpProvider(page, { usage: "crm", businessName: "Nosy Co", email: uniqueEmail("nosy") });
    await page.goto("/admin");
    await expect(page).toHaveURL(atPath("/provider"));
    await page.goto("/customer");
    await expect(page).toHaveURL(atPath("/provider"));
  });
});

test.describe("customer accounts", () => {
  test("posting needs an account first; customers sign up with first name, email and password and set a photo", async ({ page }) => {
    // Signed out, "Post a job" leads to sign-up, which shows why HomeHire is worth it.
    await page.goto("/post-job?category=lawn-mowing");
    await expect(page).toHaveURL(/\/signup\/customer\?next=/);
    const benefits = page.getByTestId("customer-benefits");
    for (const t of ["Quick", "No stuffed inbox", "Easy to choose", "Your info stays private"]) await expect(benefits.getByText(t, { exact: true })).toBeVisible();

    // A first and last name is turned away: first name only.
    await page.getByLabel("First name").fill("Casey Homeowner");
    await page.getByLabel("Email").fill(uniqueEmail("x"));
    await page.getByLabel("Password").fill("Correct-horse-9");
    await page.getByRole("button", { name: "Create account" }).click();
    await expect(page.getByText("Just your first name, please (no last name).")).toBeVisible();

    const email = uniqueEmail("cust");
    await signUpCustomer(page, email, { firstName: "Casey", startAt: "/post-job?category=lawn-mowing" });
    await expect(page).toHaveURL(/\/post-job\?category=lawn-mowing/); // straight back to posting
    await page.goto("/customer");
    await expect(page.getByRole("heading", { name: "Hi, Casey" })).toBeVisible();

    await page.getByRole("navigation", { name: "My account navigation" }).first().getByRole("link", { name: "Profile" }).click();
    await page.getByTestId("avatar-input").setInputFiles({ name: "me.png", mimeType: "image/png", buffer: PNG });
    await expect(page.getByRole("img", { name: "Casey's photo" })).toBeVisible({ timeout: 15_000 });
    await page.getByLabel("First name").fill("Cassie");
    await page.getByRole("button", { name: "Save" }).click();
    await expect(page.getByText("Saved.")).toBeVisible();

    // "Keep me signed in" (ticked by default) keeps the login across visits: the login cookie has an expiry date.
    const authCookies = async () => (await page.context().cookies()).filter((c) => c.name.startsWith("sb-") && c.name.includes("auth-token"));
    expect((await authCookies()).every((c) => c.expires > Date.now() / 1000 + 86_400)).toBe(true);

    // On a shared computer they untick it: the login then ends when the browser closes (no expiry date).
    await page.context().clearCookies();
    await page.goto("/login");
    await page.getByLabel("Email").fill(email);
    await page.getByLabel("Password").fill("Correct-horse-9");
    const remember = page.getByLabel(/Keep me signed in/);
    await expect(remember).toBeChecked();
    await remember.uncheck();
    await page.getByRole("button", { name: "Sign in" }).click();
    await expect(page.getByRole("heading", { name: "Hi, Cassie" })).toBeVisible();
    expect((await authCookies()).length).toBeGreaterThan(0);
    expect((await authCookies()).every((c) => c.expires === -1)).toBe(true);
  });

  test("a customer can delete their account from Profile and can't sign in with it afterwards", async ({ page }) => {
    const email = uniqueEmail("leaver");
    const { password } = await createCustomer(email, "Dana");
    await page.goto("/login");
    await page.getByLabel("Email").fill(email);
    await page.getByLabel("Password").fill(password);
    await page.getByRole("button", { name: "Sign in" }).click();
    await expect(page.getByRole("heading", { name: "Hi, Dana" })).toBeVisible();
    await page.goto("/customer/account");
    await page.getByRole("button", { name: "Delete my account" }).click();
    const box = page.getByTestId("delete-account");
    await box.getByLabel("Type DELETE to confirm").fill("delete");
    await box.getByRole("button", { name: "Delete my account" }).click();
    await expect(page.getByRole("heading", { name: "Your account has been deleted" })).toBeVisible({ timeout: 15_000 });
    await page.goto("/login");
    await page.getByLabel("Email").fill(email);
    await page.getByLabel("Password").fill(password);
    await page.getByRole("button", { name: "Sign in" }).click();
    await expect(page.getByText("That email and password don't match. Please try again.")).toBeVisible(); // the old login no longer works
  });

  test("a wrong code is rejected", async ({ page }) => {
    const email = uniqueEmail("badcode");
    await createCustomer(email);
    await page.goto("/login");
    await page.getByRole("button", { name: "Email me a sign-in code instead" }).click();
    await page.getByLabel("Email").fill(email);
    await page.getByRole("button", { name: "Email me a code" }).click();
    await page.getByLabel("Code").fill("000000");
    await page.getByRole("button", { name: "Continue" }).click();
    await expect(page.getByText("That code is incorrect or has expired")).toBeVisible();
  });

  test("a customer cannot open provider or admin areas", async ({ page }) => {
    await signInWithCode(page, uniqueEmail("cust2"));
    await expect(page).toHaveURL(atPath("/customer"));
    for (const path of ["/provider", "/provider/settings", "/admin", "/admin/users"]) {
      await page.goto(path);
      await expect(page).toHaveURL(atPath("/customer"));
    }
  });
});

test.describe("administrators", () => {
  test.afterEach(deleteTestCategories);

  test("admin signs in, manages a category (shown on the homepage) and sees it in the audit log", async ({ page }) => {
    await signInAsAdmin(page, await createAdminUser());
    await expect(page.getByRole("heading", { name: "Business dashboard" })).toBeVisible();
    // Live account counters (owner request 2026-12-30): pro and homeowner accounts, going up by themselves.
    const homeowners = page.getByTestId("count-homeowners");
    await expect(page.getByTestId("count-pros")).toContainText("Pro accounts");
    await expect(homeowners).toContainText("Homeowner accounts");
    const value = page.getByTestId("count-homeowners-value");
    const before = Number((await value.innerText()).replace(/,/g, ""));
    await createCustomer(uniqueEmail("counter"));
    await expect(value).toHaveText((before + 1).toLocaleString("en-US"), { timeout: 15_000 });
    await expect(homeowners).toContainText("New sign-up just now!");
    await page.getByRole("button", { name: "Last 30 days" }).click();
    await expect(homeowners).toContainText("created in the last 30 days");
    await expect(page.getByRole("button", { name: "Last 30 days" })).toHaveAttribute("aria-pressed", "true");
    if (process.env.COUNTS_SHOT) await page.getByTestId("account-counts").screenshot({ path: process.env.COUNTS_SHOT });
    await expect(page.getByTestId("admin-kpis")).toContainText("Customers (with logins)");
    await expect(page.getByTestId("admin-kpis")).toContainText("Subscribed providers");
    // Who's using HomeHire (owner request 2026-12-30): today and all time, next to the totals, plus a daily feed.
    await expect(page.getByTestId("activity-today")).toContainText("Providers logged in");
    await expect(page.getByTestId("activity-all-time")).toContainText("Homeowners who have logged in");
    await expect(page.getByTestId("activity-feed").locator("li")).toHaveCount(30);
    // Admin notifications (owner request 2026-12-30): new pro sign-ups show up here and on the admin's phone.
    await page.getByRole("link", { name: "Notifications" }).first().click();
    await expect(page.getByRole("heading", { name: "Notifications" })).toBeVisible();
    await expect(page.getByText("A new one appears every time a pro subscribes.")).toBeVisible();
    if (process.env.ALERT_SHOT) await page.screenshot({ path: process.env.ALERT_SHOT });
    await page.goto("/admin");
    if (process.env.ACTIVITY_SHOT) await page.getByTestId("activity").screenshot({ path: process.env.ACTIVITY_SHOT });

    const name = `Gutter cleaning ${Date.now()}`;
    const slug = `e2e-gutter-cleaning-${Date.now()}`;
    await page.goto("/admin/categories");
    const addForm = page.locator("form").filter({ has: page.getByRole("button", { name: "Add category" }) });
    await addForm.getByLabel("Name").fill(name);
    await addForm.getByLabel("Slug (used in links)").fill(slug);
    await addForm.getByLabel("Order").fill("50");
    await addForm.getByRole("button", { name: "Add category" }).click();
    await expect(page.getByText("Category added.")).toBeVisible();

    await page.goto("/");
    await expect(page.getByRole("link", { name: new RegExp(name) })).toBeVisible();

    await page.goto("/admin/audit-log");
    await expect(page.getByText("service_category.create").first()).toBeVisible();
    await expect(page.getByText(slug)).toBeVisible();
  });

  test("admin can suspend a user, who is then locked out", async ({ page, browser }) => {
    const email = uniqueEmail("suspendme");
    const custContext = await browser.newContext();
    const custPage = await custContext.newPage();
    await signInWithCode(custPage, email);
    await expect(custPage).toHaveURL(atPath("/customer"));

    await signInAsAdmin(page, await createAdminUser());
    await page.goto("/admin/users");
    page.once("dialog", (d) => d.accept());
    await page.getByRole("row", { name: new RegExp(email) }).getByRole("button", { name: "Suspend" }).click();
    await expect(page.getByRole("row", { name: new RegExp(email) }).getByText("Suspended")).toBeVisible();

    await custPage.goto("/customer");
    await expect(custPage).toHaveURL(/\/login\?error=suspended/);
    await expect(custPage.getByText("This account has been suspended")).toBeVisible();
    await custContext.close();
  });
});

test.describe("phone layout @mobile", () => {
  test("homepage and provider sign-up work on a phone without sideways scrolling @mobile", async ({ page }) => {
    await page.goto("/");
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    expect(overflow).toBeLessThanOrEqual(0);
    await expect(page.getByRole("link", { name: "Post a job" }).first()).toBeVisible();

    await signUpProvider(page, { usage: "crm", businessName: "Phone Co", email: uniqueEmail("phone") });
    await page.getByRole("button", { name: "Open menu" }).click();
    const drawer = page.getByRole("dialog", { name: "Menu" });
    await expect(drawer.getByRole("link", { name: "Business settings" })).toBeVisible();
    await drawer.getByRole("link", { name: "Business settings" }).click();
    await expect(page.getByRole("heading", { name: "Business settings" })).toBeVisible();
    const overflow2 = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    expect(overflow2).toBeLessThanOrEqual(0);
  });
});
