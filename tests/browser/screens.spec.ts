import { test, expect } from "@playwright/test";
import { mkdirSync } from "node:fs";
test("entrance, invalid invite and responsive sizes", async ({ page }) => {
  mkdirSync("docs/screens", { recursive: true });
  await page.goto("/");
  await page.evaluate(() => document.fonts.ready);
  const front = page.locator(".sample .front");
  await expect(front).toHaveText("");
  await expect(front.locator(".heart")).toBeVisible();
  await expect(front.locator("img")).not.toHaveAttribute(
    "alt",
    /Kamakura|Tokyo/i,
  );
  for (const [width, height] of [
    [1440, 900],
    [320, 568],
    [375, 667],
    [390, 844],
    [430, 932],
    [768, 1024],
    [1024, 768],
    [1920, 1080],
    [844, 390],
  ]) {
    await page.setViewportSize({ width, height });
    await expect(page.getByRole("heading")).toBeVisible();
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth),
    ).toBeLessThanOrEqual(width);
    await page
      .locator(".sample img")
      .evaluate((img: HTMLImageElement) => img.decode());
    await page.screenshot({
      path: "docs/screens/entrance-" + width + ".png",
      fullPage: true,
    });
  }
  await page.setViewportSize({ width: 390, height: 844 });
  await page.getByRole("button", { name: "Flip sample print" }).click();
  await expect(
    page.getByRole("button", { name: "Flip sample print" }),
  ).toHaveAttribute("aria-pressed", "true");
  await page.getByText("How it works").click();
  await expect(page.getByRole("dialog")).toBeVisible();
  await page.keyboard.press("Escape");
  await page.getByText("Join your person’s booth").click();
  await page.getByRole("textbox").fill("https://example.org/other");
  await page.getByRole("button", { name: "Join the booth" }).click();
  await expect(page.locator("dialog [role=alert]")).toContainText(
    "complete invitation",
  );
  await page.goto("about:blank");
  await page.goto("/#invite=B.invalid");
  await expect(page.locator("dialog [role=alert]")).toContainText("incomplete");
  await page.screenshot({ path: "docs/screens/error.png" });
});
