import AxeBuilder from "@axe-core/playwright";

import { expect, test } from "./fixtures";

const PUBLIC = [
  "/",
  "/work",
  "/work/engine",
  "/writing",
  "/writing/first-program",
  "/2026",
  "/guestbook",
  "/hire",
  "/nope",
  "/admin/login",
];
const ADMIN = ["/admin", "/admin/leads", "/admin/guestbook", "/admin/posts/new", "/admin/metrics", "/admin/profile"];

for (const colorScheme of ["light", "dark"] as const) {
  test.describe(`in ${colorScheme} mode`, () => {
    test.use({ colorScheme, contextOptions: { reducedMotion: "reduce" } });

    for (const path of PUBLIC) {
      test(`${path} has no accessibility problems`, async ({ page }) => {
        await page.goto(path);
        const { violations } = await new AxeBuilder({ page }).analyze();
        expect(violations).toEqual([]);
      });
    }

    test("the admin has no accessibility problems", async ({ admin: page }) => {
      test.slow();
      for (const path of ADMIN) {
        await page.goto(path);
        await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
        const { violations } = await new AxeBuilder({ page }).analyze();
        expect(violations, path).toEqual([]);
      }
    });
  });
}

test("nothing is wider than the screen", async ({ page }) => {
  for (const width of [320, 390, 768, 1280]) {
    await page.setViewportSize({ width, height: 800 });
    for (const path of PUBLIC) {
      await page.goto(path);
      const extra = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
      expect(extra, `${path} at ${width}px`).toBeLessThanOrEqual(0);
    }
  }
});

test("the menu at the bottom of a phone never covers what has the focus", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 700 });
  await page.goto("/");
  const top = (await page.getByRole("banner").boundingBox())!.y;
  expect(top).toBeGreaterThan(600);

  await page.getByRole("main").focus();
  const last = page.getByRole("button", { name: /Switch to/ });
  while (!(await last.evaluate((button) => button === document.activeElement))) {
    await page.keyboard.press("Tab");
    const { bottom, text } = await page.evaluate(() => {
      const { bottom } = document.activeElement!.getBoundingClientRect();
      return { bottom, text: document.activeElement!.textContent };
    });
    expect(bottom, text).toBeLessThanOrEqual(top);
  }
});

test("a keyboard is enough", async ({ page }) => {
  await page.goto("/");
  await page.keyboard.press("Tab");
  await expect(page.getByRole("link", { name: "Skip to the text" })).toBeFocused();
  await expect(page.getByRole("link", { name: "Skip to the text" })).toBeInViewport();
  await page.keyboard.press("Enter");
  await expect(page.getByRole("main")).toBeFocused();
  await page.keyboard.press("Tab");
  await expect(page.getByRole("main").getByRole("link").first()).toBeFocused();
});
