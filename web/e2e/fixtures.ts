import { randomInt } from "node:crypto";

import { expect, type Page, test as base } from "@playwright/test";

import { PASSWORD } from "./settings";

type Fixtures = {
  /** Every test is a different visitor, so the limits on how often somebody can write do not add up. */
  visitor: string;
  /** Fails the test when the page logs an error or a warning. */
  quietConsole: void;
  /** The same browser, signed in to the admin. */
  admin: Page;
};

export const test = base.extend<Fixtures>({
  visitor: async ({}, provide) => {
    await provide([10, randomInt(256), randomInt(256), randomInt(1, 255)].join("."));
  },

  extraHTTPHeaders: async ({ visitor }, provide) => {
    await provide({ "x-real-ip": visitor });
  },

  quietConsole: [
    async ({ page }, provide) => {
      const problems: string[] = [];
      page.on("pageerror", (error) => problems.push(String(error)));
      page.on("console", (message) => {
        if (message.type() !== "error" && message.type() !== "warning") return;
        // The browser reports the address of a page that does not exist. Some tests go there on purpose.
        if (message.text().includes("status of 404")) return;
        problems.push(message.text());
      });
      await provide();
      expect(problems).toEqual([]);
    },
    { auto: true },
  ],

  admin: async ({ page }, provide) => {
    await page.goto("/admin");
    await page.getByLabel("Password").fill(PASSWORD);
    await page.getByRole("button", { name: "Sign in" }).click();
    await expect(page.getByRole("heading", { name: "Today" })).toBeVisible();
    await provide(page);
  },
});

export { expect };

/** Next.js keeps pages you left in the document, hidden. This finds the field on the page you see. */
export const field = (page: Page, label: string) => page.getByLabel(label).filter({ visible: true });

/**
 * How often a text is on a page, opened again and again until it is right. A page that was being made
 * while something was saved can stay old for a few seconds (see lib/publish.ts), and here many tests save
 * things at the same time.
 */
export const timesOn = (page: Page, address: string, text: string) =>
  expect.poll(
    async () => {
      await page.goto(address);
      return page.getByText(text).filter({ visible: true }).count();
    },
    { timeout: 10_000 },
  );

/** A title nobody else uses, because the tests share a database. */
export const unique = (words: string) => `${words} ${randomInt(1_000_000)}`;
