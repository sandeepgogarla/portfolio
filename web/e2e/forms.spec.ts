import { expect, test, timesOn, unique } from "./fixtures";

test("an enquiry reaches the admin, where it can be followed up", async ({ page, admin }) => {
  const name = unique("Grace Hopper");
  await page.goto("/hire");
  await expect(page.getByText("From $900")).toBeVisible();
  await expect(page.getByText("She understood the engine better than I did")).toBeVisible();

  await page.getByLabel("Your name").fill(name);
  await page.getByLabel("Your email").fill("grace@example.com");
  await page.getByLabel("What you need").selectOption("Programs");
  await page.getByLabel("Budget").selectOption("$1,000 to $5,000");
  await page.getByLabel("Your project").fill("A compiler.\nBy spring.");
  await page.getByRole("button", { name: "Send enquiry" }).click();
  await expect(page.getByText("I will write back to grace@example.com.")).toBeVisible();

  await admin.goto("/admin");
  await expect(admin.getByRole("link", { name: /new enquir/ })).toBeVisible();
  await admin.getByRole("link", { name: /new enquir/ }).click();
  const enquiry = admin.getByRole("article", { name: `Enquiry from ${name}` });
  await expect(enquiry).toContainText("A compiler.");
  await expect(enquiry).toContainText("$1,000 to $5,000");
  await enquiry.getByLabel("Status").selectOption("Won");
  await enquiry.getByLabel("Your notes").fill("Starts in March");
  await enquiry.getByRole("button", { name: "Save" }).click();
  await expect(enquiry).toHaveCount(0); // it is no longer a new one

  await admin.getByRole("link", { name: "Won", exact: true }).click();
  await expect(enquiry.getByLabel("Your notes")).toHaveValue("Starts in March");
  await enquiry.getByText("Delete", { exact: true }).click();
  await enquiry.getByRole("button", { name: "Delete this enquiry" }).click();
  await expect(enquiry).toHaveCount(0);
});

test("a mistake in the form costs nobody what they typed", async ({ page }) => {
  await page.goto("/hire");
  await page.getByLabel("Your name").fill("Grace Hopper");
  // The browser accepts this address, the API does not.
  await page.getByLabel("Your email").fill("grace@example");
  await page.getByLabel("Budget").selectOption("Over $15,000");
  await page.getByLabel("Your project").fill("A long explanation.");
  await page.getByRole("button", { name: "Send enquiry" }).click();

  await expect(page.getByText("Use an address like name@example.com")).toBeVisible();
  await expect(page.getByLabel("Your email")).toBeFocused();
  await expect(page.getByLabel("Your name")).toHaveValue("Grace Hopper");
  await expect(page.getByLabel("Budget")).toHaveValue("over-15k");
  await expect(page.getByLabel("Your project")).toHaveValue("A long explanation.");

  await page.getByLabel("Your email").fill("grace@example.com");
  await page.getByRole("button", { name: "Send enquiry" }).click();
  await expect(page.getByText("Enquiry sent")).toBeVisible();
});

test("somebody who writes too often is told when to come back", async ({ page }) => {
  for (let attempt = 1; attempt <= 4; attempt++) {
    await page.goto("/guestbook");
    await page.getByLabel("Your name").fill("Eager");
    await page.getByLabel("Your message").fill(`Hello number ${attempt}`);
    await page.getByRole("button", { name: "Sign the guestbook" }).click();
    await expect(page.getByText(attempt <= 3 ? "Thank you, Eager" : "Try again in an hour")).toBeVisible();
  }
});

test("a guestbook message appears once it is approved, and goes when it is hidden", async ({ page, admin }) => {
  const message = unique("Lovely ruler");
  await page.goto("/guestbook");
  await page.getByLabel("Your name").fill("Mary");
  await page.getByLabel("Your message").fill(message);
  await page.getByRole("button", { name: "Sign the guestbook" }).click();
  await expect(page.getByText("Your message appears here once I have read it.")).toBeVisible();
  await page.reload();
  await expect(page.getByText(message)).toHaveCount(0);

  await admin.goto("/admin/guestbook");
  const entry = admin.getByRole("listitem").filter({ hasText: message });
  await entry.getByRole("button", { name: "Put on the site" }).click();
  await expect(entry).toHaveCount(0);
  await timesOn(page, "/guestbook", message).toBe(1);

  await admin.goto("/admin/guestbook?status=approved");
  await entry.getByRole("button", { name: "Hide" }).click();
  await expect(entry).toHaveCount(0);
  await timesOn(page, "/guestbook", message).toBe(0);
});

test.describe("without JavaScript", () => {
  test.use({ javaScriptEnabled: false });

  test("enquiries still arrive, and mistakes are still explained", async ({ page }) => {
    await page.goto("/hire");
    await page.getByLabel("Your name").fill("Grace Hopper");
    await page.getByLabel("Your email").fill("grace@example");
    await page.getByLabel("Your project").fill("Works everywhere.");
    await page.getByRole("button", { name: "Send enquiry" }).click();
    await expect(page.getByText("Use an address like name@example.com")).toBeVisible();
    await expect(page.getByLabel("Your project")).toHaveValue("Works everywhere.");

    await page.getByLabel("Your email").fill("grace@example.com");
    await page.getByRole("button", { name: "Send enquiry" }).click();
    await expect(page.getByText("I will write back to grace@example.com.")).toBeVisible();
  });
});
