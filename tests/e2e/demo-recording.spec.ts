/**
 * Not a test: drives the real app like a person (visible mouse pointer, clicks, typing) and records each step,
 * for the provider and homeowner demo videos (owner request 2026-12-31). Runs only with DEMO_REC=<folder>.
 * Everything here is a made-up demo business on the local test database.
 *   DEMO_REC=/path DEMO_LOGO=logo.png DEMO_ROOM1=a.jpg DEMO_ROOM2=b.jpg npx playwright test tests/e2e/demo-recording.spec.ts --project=desktop --trace off
 * Then: node scripts/demo-video/make-recording.js /path <output dir>
 */
import fs from "fs";
import { expect, test, type Browser, type Locator, type Page } from "@playwright/test";
import { activateSubscriptionFor, businessIdForEmail, extractConfirmLink, latestEmail, serviceClient, signUpCustomer, uniqueEmail } from "./helpers";

const OUT = process.env.DEMO_REC;
test.skip(!OUT, "Only for making the demo videos");
const VP = { width: 1440, height: 900 };

// A drawn mouse pointer, a ring on every click and a caption pill, carried across page loads.
const OVERLAY = `(() => {
  try { localStorage.setItem("donezo-push-dismissed", "1"); } catch {}
  let x = +(sessionStorage.getItem("__cx") || 720), y = +(sessionStorage.getItem("__cy") || 450), cur, cap;
  const mk = () => {
    if (document.getElementById("__cur")) return;
    cur = document.createElement("div"); cur.id = "__cur";
    cur.innerHTML = '<svg width="30" height="30" viewBox="0 0 24 24"><path d="M4 2 L4 20 L9 15.5 L12.4 22.5 L15.6 21 L12.3 14.2 L19 14 Z" fill="#111" stroke="#fff" stroke-width="1.5" stroke-linejoin="round"/></svg>';
    Object.assign(cur.style, { position: "fixed", left: "0", top: "0", zIndex: "2147483647", pointerEvents: "none", filter: "drop-shadow(0 2px 3px rgba(0,0,0,.4))", transform: "translate(" + (x - 4) + "px," + (y - 2) + "px)" });
    cap = document.createElement("div"); cap.id = "__cap";
    Object.assign(cap.style, { position: "fixed", left: "50%", bottom: "26px", transform: "translateX(-50%)", zIndex: "2147483646", pointerEvents: "none", background: "#14213d", color: "#fff", font: "700 25px Inter, system-ui, sans-serif", padding: "14px 30px", borderRadius: "999px", border: "3px solid #f5c21b", boxShadow: "0 12px 30px rgba(0,0,0,.35)", maxWidth: "1150px", textAlign: "center", display: "none" });
    document.documentElement.append(cur, cap);
    window.__say(sessionStorage.getItem("__cap") || "");
  };
  window.__say = (t) => { sessionStorage.setItem("__cap", t); if (cap) { cap.textContent = t; cap.style.display = t ? "block" : "none"; } };
  addEventListener("mousemove", (e) => { x = e.clientX; y = e.clientY; sessionStorage.setItem("__cx", x); sessionStorage.setItem("__cy", y); if (cur) cur.style.transform = "translate(" + (x - 4) + "px," + (y - 2) + "px)"; }, true);
  addEventListener("mousedown", () => {
    const r = document.createElement("div");
    Object.assign(r.style, { position: "fixed", left: x - 22 + "px", top: y - 22 + "px", width: "44px", height: "44px", borderRadius: "50%", border: "4px solid #f5c21b", background: "rgba(245,194,27,.25)", zIndex: "2147483646", pointerEvents: "none" });
    document.documentElement.append(r);
    r.animate([{ transform: "scale(.3)", opacity: 1 }, { transform: "scale(1.5)", opacity: 0 }], { duration: 500, easing: "ease-out" }).onfinish = () => r.remove();
  }, true);
  if (document.readyState === "loading") addEventListener("DOMContentLoaded", mk); else mk();
})();`;

/** A person-like driver for one page: glide to things, click, type. */
function human(p: Page) {
  const pos = { x: 720, y: 450 };
  const glide = async (tx: number, ty: number) => {
    const dist = Math.hypot(tx - pos.x, ty - pos.y);
    const steps = Math.max(10, Math.min(45, Math.round(dist / 14)));
    for (let i = 1; i <= steps; i++) {
      const t = i / steps, e = t < 0.5 ? 2 * t * t : 1 - (-2 * t + 2) ** 2 / 2;
      await p.mouse.move(pos.x + (tx - pos.x) * e, pos.y + (ty - pos.y) * e);
      await p.waitForTimeout(12);
    }
    pos.x = tx; pos.y = ty;
  };
  const to = async (loc: Locator) => {
    await loc.waitFor({ state: "visible", timeout: 20_000 });
    const inView = await loc.evaluate((el) => { const r = el.getBoundingClientRect(); return r.top > 70 && r.bottom < innerHeight - 110; });
    if (!inView) { await loc.evaluate((el) => el.scrollIntoView({ behavior: "smooth", block: "center" })); await p.waitForTimeout(800); }
    const b = (await loc.boundingBox())!;
    await glide(b.x + Math.min(b.width / 2, 60), b.y + b.height / 2);
    await p.waitForTimeout(220);
  };
  const click = async (loc: Locator) => { await to(loc); await loc.click(); await p.waitForTimeout(450); };
  return {
    to, click,
    type: async (loc: Locator, text: string) => { await click(loc); await loc.pressSequentially(text, { delay: 32 }); await p.waitForTimeout(300); },
    fill: async (loc: Locator, text: string) => { await click(loc); await loc.fill(text); await p.waitForTimeout(300); },
    upload: async (loc: Locator, files: string[]) => {
      await to(loc);
      const [fc] = await Promise.all([p.waitForEvent("filechooser"), loc.click()]);
      await fc.setFiles(files);
      await p.waitForTimeout(600);
    },
    scroll: async (dy: number) => { const n = Math.ceil(Math.abs(dy) / 40); for (let i = 0; i < n; i++) { await p.mouse.wheel(0, Math.sign(dy) * 40); await p.waitForTimeout(16); } await p.waitForTimeout(500); },
    say: async (text: string) => { await p.evaluate((t) => (window as unknown as { __say: (s: string) => void }).__say(t), text); await p.waitForTimeout(300); },
    wait: (ms: number) => p.waitForTimeout(ms),
  };
}

const chicagoDay = (offset: number) => new Intl.DateTimeFormat("en-CA", { timeZone: "America/Chicago" }).format(new Date(Date.now() + offset * 86400000));

test("demo recordings", async ({ browser }) => {
  test.setTimeout(1_800_000);
  fs.mkdirSync(`${OUT}/raw`, { recursive: true });
  const trims: Record<string, number> = {};

  /** Records one clip in a fresh window (signed in with `state`), saved as <name>.webm. */
  const clip = async (b: Browser, name: string, state: string | undefined, fn: (p: Page, h: ReturnType<typeof human>, ready: () => Promise<void>) => Promise<void>) => {
    const ctx = await b.newContext({ viewport: VP, recordVideo: { dir: `${OUT}/raw`, size: VP }, storageState: state });
    await ctx.addInitScript(OVERLAY);
    const p = await ctx.newPage();
    const t0 = Date.now();
    const ready = async () => { await p.waitForLoadState("networkidle"); await p.evaluate(() => document.fonts.ready); await p.waitForTimeout(300); trims[name] = (Date.now() - t0) / 1000; };
    await fn(p, human(p), ready);
    await p.waitForTimeout(1400);
    const v = p.video()!;
    await ctx.close();
    await v.saveAs(`${OUT}/${name}.webm`);
    fs.writeFileSync(`${OUT}/trims.json`, JSON.stringify(trims, null, 1));
  };
  const state = (n: string) => `${OUT}/raw/${n}.json`;

  const tag = Date.now().toString(36).slice(-4);
  const email = `maria.${tag}@sparkleshine.example`;
  const password = "Correct-horse-9";
  const db = serviceClient();

  // ---------- PRO: sign up ----------
  await clip(browser, "p01-signup", undefined, async (p, h, ready) => {
    await p.goto("/signup/provider");
    await ready();
    await h.say("Sign up in about a minute");
    await h.click(p.getByText("HomeHire Pro · $19.99/month, with marketplace"));
    await h.type(p.getByLabel("Business name"), "Sparkle & Shine Home Cleaning");
    await h.type(p.getByLabel("Your name"), "Maria Lopez");
    await h.type(p.getByLabel("Email"), email);
    await h.type(p.getByLabel("Password"), password);
    await h.click(p.getByLabel(/My business is insured/));
    await h.click(p.getByLabel(/I agree to the Provider terms/));
    await h.click(p.getByRole("button", { name: "Create provider account" }));
    await expect(p.getByText("Check your email")).toBeVisible();
  });
  const setup = await (await browser.newContext({ viewport: VP })).newPage();
  await setup.goto(extractConfirmLink((await latestEmail(email)).html));
  await setup.waitForLoadState("networkidle");
  await activateSubscriptionFor(email);
  const businessId = await businessIdForEmail(email);
  await db.from("businesses").update({ timezone: "America/Chicago", phone: "(512) 555-0142" }).eq("id", businessId);
  await setup.context().storageState({ path: state("pro") });

  // ---------- PRO: first look + marketplace profile ----------
  await clip(browser, "p02-dashboard", state("pro"), async (p, h, ready) => {
    await p.goto("/provider");
    await ready();
    await h.say("Your dashboard on day one");
    await h.to(p.getByText("Your progress").first());
    await h.wait(800);
    await h.scroll(380);
    await h.wait(900);
    await h.scroll(-380);
    await h.say("Set up where you work and what you do");
    await h.click(p.getByRole("link", { name: "Marketplace", exact: true }).first());
    await h.click(p.getByRole("link", { name: /Marketplace profile/ }).first());
    await h.type(p.getByLabel("Home ZIP code"), "78704");
    await h.fill(p.getByLabel("Service radius (miles)"), "20");
    await h.click(p.getByLabel("House cleaning"));
    await h.click(p.getByLabel("Cash", { exact: true }));
    await h.click(p.getByLabel("Venmo"));
    await h.click(p.getByRole("button", { name: "Save profile" }));
    await expect(p.getByText("Profile saved")).toBeVisible();
  });

  // Two other local pros (off camera), so the homeowner has bids to compare.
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

  // ---------- HOMEOWNER: home page, then post a job ----------
  await clip(browser, "h01-home", undefined, async (p, h, ready) => {
    await p.goto("/");
    await ready();
    await h.say("Need help at home? Start at homehire.us");
    await h.to(p.getByRole("heading", { level: 1 }));
    await h.wait(700);
    await h.scroll(500);
    await h.wait(700);
    await h.scroll(-500);
    await h.to(p.getByRole("link", { name: "Post a job" }).first());
    await h.wait(500);
  });
  const homeEmail = uniqueEmail("demo-home");
  const homeSetup = await (await browser.newContext({ viewport: VP })).newPage();
  await signUpCustomer(homeSetup, homeEmail, { firstName: "Taylor", startAt: "/post-job?category=house-cleaning" });
  await homeSetup.waitForLoadState("networkidle");
  await homeSetup.context().storageState({ path: state("home") });

  await clip(browser, "h02-post", state("home"), async (p, h, ready) => {
    await p.goto("/post-job?category=house-cleaning");
    await ready();
    await h.say("Snap a few photos of the job");
    await h.upload(p.getByText("Take or choose photos", { exact: true }).first(), [process.env.DEMO_ROOM1!, process.env.DEMO_ROOM2!]);
    await expect(p.getByRole("img", { name: "Photo 2" })).toBeVisible();
    await h.wait(900);
    await h.click(p.getByRole("button", { name: "Continue" }));
    await h.say("Tell pros what you need");
    await h.type(p.getByLabel(/^(What needs to be done\?|Describe the specific job)/), "Deep clean before family visits next week. Kitchen and bathrooms need the most attention.");
    const tap = async (name: string, nth = 0) => { const b = p.getByRole("button", { name, exact: true }).nth(nth); if (await b.count()) await h.click(b); };
    await tap("House"); await tap("1,500–2,500 sq ft"); await tap("3"); await tap("2", 1); await tap("Kitchen"); await tap("Bathrooms"); await tap("Deep clean");
    await h.click(p.getByRole("button", { name: "Continue" }));
    await h.say("Pick when");
    await h.click(p.getByRole("radio", { name: "Later this week" }));
    await h.click(p.getByRole("button", { name: "Continue" }));
    await h.say("Pros only see your ZIP code");
    await h.type(p.getByLabel("ZIP code", { exact: true }), "78745");
    await h.click(p.getByRole("button", { name: "Continue" }));
    await expect(p.getByRole("heading", { name: "Review and post" })).toBeVisible();
    await h.say("Free to post. No card needed.");
    await h.wait(900);
    await h.click(p.getByRole("button", { name: "Post job" }));
    await expect(p.getByText("Your job is posted.")).toBeVisible({ timeout: 15_000 });
    await h.say("Done! Bids show up here as pros send them");
    await h.wait(1500);
  });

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

  // ---------- PRO: find the job and bid ----------
  await clip(browser, "p03-bid", state("pro"), async (p, h, ready) => {
    await p.goto("/provider/marketplace");
    await ready();
    await h.say("New jobs near you show up on your job board");
    await h.wait(700);
    await h.click(p.getByRole("link", { name: /Deep clean before family visits/ }).first());
    await h.say("See the photos and details before you bid");
    await h.to(p.getByRole("img").filter({ visible: true }).nth(1));
    await h.wait(1200);
    await h.say("Send your price. Bids are sealed: other pros never see yours.");
    await h.type(p.getByLabel("Your price ($)"), "235");
    await h.fill(p.getByLabel("Day you can do it"), chicagoDay(2));
    await h.click(p.getByLabel("Morning (8am–12pm)"));
    await h.click(p.getByRole("button", { name: "Send bid" }));
    await expect(p.getByText("Bid sent")).toBeVisible();
    await h.wait(800);
  });

  // ---------- HOMEOWNER: compare bids and choose ----------
  await clip(browser, "h03-choose", state("home"), async (p, h, ready) => {
    await p.goto("/customer");
    await ready();
    const lineup = p.getByTestId("bid-lineup").first();
    await h.say("Compare prices from local pros");
    await h.to(lineup);
    await h.wait(900);
    await h.say("Tap a picture to see reviews, badges and photos");
    await h.to(lineup.getByTestId("profile-bubble").first());
    await expect(lineup.getByTestId("profile-popup").first()).toBeVisible();
    await h.wait(1800);
    await h.to(lineup.getByText("$235.00").first());
    await h.say("Pick the one you like");
    p.once("dialog", (d) => d.accept());
    await h.click(p.getByRole("button", { name: "Choose Sparkle & Shine Home Cleaning" }));
    await expect(p.getByTestId("waiting-panel")).toBeVisible();
    await h.say("Your pro has 5 minutes to confirm");
    await h.wait(1500);
  });

  // ---------- PRO: get picked and confirm ----------
  await clip(browser, "p04-confirm", state("pro"), async (p, h, ready) => {
    await p.goto("/provider/marketplace?tab=bids");
    const alert = p.getByTestId("pending-alert");
    await expect(alert).toBeVisible({ timeout: 15_000 });
    await ready();
    await h.say("You got picked! You're alerted right away");
    await h.wait(900);
    await h.click(alert.getByRole("link").first());
    await expect(p.getByTestId("confirm-panel")).toBeVisible();
    await h.say("Confirm the job with your arrival time");
    await h.wait(700);
    await h.click(p.getByTestId("confirm-panel").getByRole("button", { name: "Confirm job" }));
    await expect(p.getByTestId("confirm-panel")).toHaveCount(0);
    await h.say("The job is yours. A chat opens with your customer.");
    await h.wait(1500);
  });

  // ---------- HOMEOWNER: chat ----------
  const homeMsg = "Hi Maria! It's 6200 Menchaca Rd. We have a friendly cat, supplies are under the sink.";
  await clip(browser, "h04-chat", state("home"), async (p, h, ready) => {
    await p.goto("/customer");
    await expect(p.getByText(/Sparkle & Shine Home Cleaning confirmed/)).toBeVisible({ timeout: 15_000 });
    await ready();
    await h.say("Your pro confirmed. Now you can chat.");
    await h.to(p.getByText(/Sparkle & Shine Home Cleaning confirmed/));
    await h.wait(700);
    await h.say("Share your address only when you're ready");
    await h.type(p.getByLabel("Message", { exact: true }), homeMsg);
    await h.click(p.getByRole("button", { name: "Send", exact: true }));
    await expect(p.getByText(homeMsg)).toBeVisible();
    await h.wait(900);
  });

  let bookingUrl = "";
  await clip(browser, "p05-chat", state("pro"), async (p, h, ready) => {
    await p.goto("/provider/marketplace?tab=bookings");
    await ready();
    await h.say("Chat with your customer");
    await h.click(p.getByRole("link", { name: /House cleaning/ }).first());
    await expect(p.getByText(homeMsg)).toBeVisible({ timeout: 15_000 });
    bookingUrl = p.url();
    await h.to(p.getByText(homeMsg));
    await h.wait(1000);
    await h.type(p.getByLabel("Message", { exact: true }), "Thanks Taylor! We'll be there Thursday morning around 9. See you then.");
    await h.click(p.getByRole("button", { name: "Send", exact: true }));
    await expect(p.getByText(/We'll be there Thursday morning/)).toBeVisible();
    await h.wait(900);
  });

  await clip(browser, "h05-reply", state("home"), async (p, h, ready) => {
    await p.goto("/customer");
    await expect(p.getByText(/We'll be there Thursday morning/)).toBeVisible({ timeout: 15_000 });
    await ready();
    await h.say("Your pro replies right in the chat");
    await h.to(p.getByText(/We'll be there Thursday morning/));
    await h.wait(1800);
  });

  // ---------- PRO: finish and get paid ----------
  await clip(browser, "p06-finish", state("pro"), async (p, h, ready) => {
    await p.goto(bookingUrl);
    await ready();
    await h.say("Job done? Finish and get paid in one step");
    const finish = p.getByTestId("finish-job");
    await h.click(finish.getByRole("button", { name: "Mark job completed" }));
    await h.click(finish.getByRole("radio", { name: /^Cash Paid in person/ }));
    await h.say("No HomeHire fee on cash, Venmo, Cash App or check");
    await h.wait(900);
    await h.click(finish.getByRole("button", { name: "Mark paid & complete job" }));
    await expect(p.getByTestId("job-completed")).toBeVisible();
    await p.reload();
    await h.say("A paid receipt goes to your customer automatically");
    await h.to(p.getByText(/The job is done!/).first());
    await h.wait(1800);
  });

  await clip(browser, "h06-done", state("home"), async (p, h, ready) => {
    await p.goto("/customer");
    await ready();
    await h.say("Job done. Your receipt is in the chat.");
    await h.to(p.getByText(/The job is done!/).first());
    await h.wait(1200);
    await h.say("Rate your pro, or book them again in one tap");
    await h.to(p.getByText(/Book .* again|Book again/).first());
    await h.wait(1800);
  });

  // ---------- Off camera: a few weeks of real business data in the CRM ----------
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
  const pro = await (await browser.newContext({ viewport: VP, storageState: state("pro") })).newPage();
  for (const [k, id] of [jobIds[9], jobIds[10], jobIds[11]].entries()) {
    await pro.goto(`/provider/jobs/${id}`);
    await pro.getByRole("button", { name: "Start job" }).click();
    await pro.getByRole("button", { name: "Mark complete" }).click();
    await pro.getByRole("button", { name: "Create invoice" }).click();
    await expect(pro.getByRole("heading", { level: 1, name: /Invoice #/ })).toBeVisible();
    await pro.getByRole("button", { name: "Mark as sent" }).click();
    if (k === 0) continue;
    await pro.getByLabel("Method").selectOption(k === 1 ? "cash" : "venmo");
    await pro.getByRole("button", { name: "Record payment" }).click();
    await expect(pro.getByRole("button", { name: "Record payment" }).filter({ visible: true })).toHaveCount(0);
  }
  await pro.goto("/provider/employees");
  const crewEmail = uniqueEmail("demo-crew");
  await pro.getByLabel("Email").fill(crewEmail);
  await pro.getByLabel("Name (optional)").fill("Riley Torres");
  await pro.getByRole("button", { name: "Send invite" }).click();
  await expect(pro.getByText(`Invitation sent to ${crewEmail}.`)).toBeVisible();
  const link = (await latestEmail(crewEmail)).html.match(/href="([^"]*\/auth\/confirm\?[^"]*)"/)![1].replaceAll("&amp;", "&");
  const crew = await (await browser.newContext()).newPage();
  await crew.goto(link);
  await crew.getByLabel("New password", { exact: true }).fill("Crew-password-9");
  await crew.getByLabel("Confirm new password").fill("Crew-password-9");
  await crew.getByRole("button", { name: /password/i }).click();
  await crew.waitForLoadState("networkidle");
  for (const id of [jobIds[0], jobIds[3]]) {
    await pro.goto(`/provider/jobs/${id}`);
    await pro.getByRole("checkbox", { name: /Riley Torres/ }).check();
    await pro.getByRole("button", { name: "Save", exact: true }).click();
    await expect(pro.getByText("Saved", { exact: true })).toBeVisible();
  }

  // ---------- PRO: the business tools ----------
  const nav = (p: Page, name: string) => p.getByRole("link", { name, exact: true }).first();
  await clip(browser, "p07-crm", state("pro"), async (p, h, ready) => {
    await p.goto("/provider");
    await ready();
    await h.say("HomeHire Pro: your whole business in one place");
    await h.to(p.getByText("Revenue this month").first());
    await h.wait(1200);
    await h.say("Every customer, address and job history");
    await h.click(nav(p, "Customers"));
    await h.wait(700);
    await h.click(p.getByRole("link", { name: /Dana Whitfield/ }).first());
    await h.wait(1300);
    await h.say("Your week, planned");
    await h.click(nav(p, "Calendar"));
    await h.to(p.getByText("Riley Torres").first());
    await h.wait(1600);
  });

  await clip(browser, "p08-branding", state("pro"), async (p, h, ready) => {
    await p.goto("/provider");
    await ready();
    await h.say("Put your logo and signature on every invoice");
    await h.click(nav(p, "Business settings"));
    const brand = p.getByTestId("branding");
    await h.to(brand);
    await h.upload(brand.getByText(/Upload logo|Replace logo/).first(), [process.env.DEMO_LOGO!]);
    await expect(brand.getByRole("img", { name: "Your logo" })).toBeVisible({ timeout: 15_000 });
    await h.type(brand.getByLabel("Signature: your name"), "Maria Lopez");
    await h.type(brand.getByLabel("Your title (optional)"), "Owner");
    await h.click(brand.getByRole("button", { name: "Save branding" }));
    await expect(brand.getByText("Saved. Your invoices and estimates now show this.")).toBeVisible();
    await h.to(brand.getByTestId("doc-signature").or(brand.getByText("PREVIEW", { exact: false })).first());
    await h.wait(1500);
  });

  await clip(browser, "p09-invoice", state("pro"), async (p, h, ready) => {
    await p.goto("/provider/invoices");
    await ready();
    await h.say("Professional invoices in a couple of clicks");
    await h.click(p.getByRole("link", { name: /^#\d+ ·/ }).first());
    await expect(p.getByRole("heading", { level: 1, name: /Invoice #/ })).toBeVisible();
    await h.wait(1000);
    const customerLink = await p.getByLabel("Customer link").inputValue();
    await h.say("Send the link. This is what your customer sees.");
    await h.click(p.getByRole("button", { name: "Copy" }).first());
    await p.goto(customerLink);
    await p.waitForLoadState("networkidle");
    await h.to(p.getByRole("heading", { level: 1 }).first());
    await h.wait(900);
    await h.scroll(420);
    await h.to(p.getByTestId("doc-signature"));
    await h.wait(1800);
  });

  await clip(browser, "p10-estimate", state("pro"), async (p, h, ready) => {
    await p.goto(`/provider/invoices/new?kind=estimate&customer=${custIds[5]}`);
    await ready();
    await h.say("Estimates with line items and tax");
    await h.type(p.getByLabel("Line 1 description"), "Deep clean, 4 bed / 3 bath");
    await h.fill(p.getByLabel("Line 1 price"), "340");
    await h.click(p.getByRole("button", { name: "Add line" }));
    await h.type(p.getByLabel("Line 2 description"), "Inside oven and fridge");
    await h.fill(p.getByLabel("Line 2 price"), "60");
    await h.fill(p.getByLabel("Tax (%)"), "8.25");
    await h.click(p.getByRole("button", { name: "Save estimate" }));
    await expect(p.getByRole("heading", { level: 1, name: /Estimate #1/ })).toBeVisible();
    await h.wait(1500);
  });

  await clip(browser, "p11-team", state("pro"), async (p, h, ready) => {
    await p.goto("/provider");
    await ready();
    await h.say("Bring your crew. They see only their own jobs.");
    await h.click(nav(p, "Team"));
    await h.type(p.getByLabel("Email"), `sam.${tag}@sparkleshine.example`);
    await h.type(p.getByLabel("Name (optional)"), "Sam Patel");
    await h.click(p.getByRole("button", { name: "Send invite" }));
    await expect(p.getByText(/Invitation sent to/)).toBeVisible();
    await h.to(p.getByText("Riley Torres").first());
    await h.wait(900);
    await h.say("Assign jobs to anyone on your team");
    await p.goto(`/provider/jobs/${jobIds[5]}`);
    await p.waitForLoadState("networkidle");
    await h.click(p.getByRole("checkbox", { name: /Riley Torres/ }));
    await h.click(p.getByRole("button", { name: "Save", exact: true }));
    await expect(p.getByText("Saved", { exact: true })).toBeVisible();
    await h.wait(1200);
  });

  await clip(browser, "p12-money", state("pro"), async (p, h, ready) => {
    await p.goto("/provider");
    await ready();
    await h.say("Every payment in one list");
    await h.click(nav(p, "Payments"));
    await h.scroll(380);
    await h.wait(1200);
    await h.say("Know your numbers");
    await h.click(nav(p, "Reports"));
    await h.wait(900);
    await h.scroll(500);
    await h.wait(1600);
  });
});
