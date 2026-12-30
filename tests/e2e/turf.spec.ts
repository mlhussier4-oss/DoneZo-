/**
 * Artificial turf (owner request 2026-12-05): back as a service with a few quick questions.
 */
import { expect, test } from "@playwright/test";
import { createCustomer, uniqueEmail } from "./helpers";

const PNG = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==", "base64");

test("homeowners can post an artificial turf job with a few taps", async ({ page }) => {
  const who = await createCustomer(uniqueEmail("turf"));
  await page.goto("/login");
  await page.getByRole("tab", { name: "Customer" }).click();
  await page.getByLabel("Email").fill(who.email);
  await page.getByLabel("Password").fill(who.password);
  await page.getByRole("button", { name: "Sign in" }).click();
  await page.waitForURL((u) => !u.pathname.startsWith("/login"));

  await page.goto("/post-job");
  const tile = page.getByRole("button", { name: /^Artificial turf/ });
  await expect(tile).toContainText("Backyards, pet areas, putting greens");
  await tile.click();
  await page.locator('input[type="file"]').setInputFiles({ name: "yard.png", mimeType: "image/png", buffer: PNG });
  await expect(page.getByRole("button", { name: "Continue" })).toBeEnabled({ timeout: 20_000 });
  await page.getByRole("button", { name: "Continue" }).click();

  await page.getByLabel(/^(What needs to be done\?|Describe the specific job)/).fill("Replace the backyard grass with pet-friendly turf.");
  await page.getByRole("button", { name: "300–800 sq ft" }).click();
  await page.getByRole("button", { name: "Grass", exact: true }).click();
  await page.getByRole("button", { name: "Pets" }).click();
  await page.getByRole("button", { name: "Yard" }).click();
  await expect(page.getByRole("button", { name: "Pets" })).toHaveAttribute("aria-pressed", "true");
  await expect(page.getByRole("button", { name: "Yard" })).toHaveAttribute("aria-pressed", "true");
  await page.getByRole("button", { name: "Continue" }).click();
  await expect(page.getByRole("heading", { name: "When do you need it?" })).toBeVisible();
});
