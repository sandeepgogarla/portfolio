import { expect, field, test, timesOn, unique } from "./fixtures";

test("nobody gets in without the password", async ({ page }) => {
  await page.goto("/admin/leads");
  await expect(page).toHaveURL("/admin/login");
  await page.getByLabel("Password").fill("not the password");
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page.getByText("That password is not right.")).toBeVisible();
  await expect(page.getByLabel("Password")).toBeFocused();
});

test("a made-up session is worth nothing", async ({ page, context, baseURL }) => {
  await context.addCookies([{ name: "session", value: "made-up", url: `${baseURL}/admin` }]);
  await page.goto("/admin/leads");
  await expect(page).toHaveURL("/admin/login");
});

test("signing out ends the session itself, and leaves nothing behind in the browser", async ({
  admin: page,
  context,
}) => {
  const [session] = (await context.cookies()).filter((cookie) => cookie.name === "session");
  expect(session).toMatchObject({ httpOnly: true, secure: true, sameSite: "Lax", path: "/admin" });

  await page.getByRole("link", { name: "Enquiries", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Enquiries" })).toBeVisible();
  await page.getByRole("button", { name: "Sign out" }).click();
  await expect(page).toHaveURL("/");
  await page.goBack();
  await expect(page).toHaveURL("/admin/login");

  await context.addCookies([session!]);
  await page.goto("/admin");
  await expect(page).toHaveURL("/admin/login");
});

test("a post goes from draft to published to deleted", async ({ admin: page }) => {
  const title = unique("Notes on cards");
  const address = `/writing/${title.toLowerCase().replaceAll(" ", "-")}`;
  const status = async () => (await page.request.get(address)).status();

  await page.getByRole("link", { name: "Writing", exact: true }).click();
  await page.getByRole("link", { name: "Add a post" }).click();
  await field(page, "Title").fill(title);
  await field(page, "In one sentence").fill("How to stack them.");
  await field(page, "Text").fill("Stack them **neatly**.");
  await field(page, "Tags").fill("cards, , brass");
  await page.getByRole("button", { name: "Add post" }).click();
  await expect(page).toHaveURL("/admin/posts");
  await expect(page.getByRole("listitem").filter({ hasText: title })).toContainText("Draft");
  expect(await status()).toBe(404);

  await page.getByRole("link", { name: title }).click();
  await expect(page.locator("strong", { hasText: "neatly" })).toBeVisible(); // the preview
  await expect(field(page, "Tags")).toHaveValue("cards, brass");
  // Not in 2026, because another test counts the posts of that year.
  await field(page, "Published on").fill("2025-11-05");
  await page.getByRole("button", { name: "Save" }).click();
  await page.getByRole("link", { name: "See it on the site" }).click();
  await expect(page).toHaveURL(address);

  // It is everywhere it should be.
  await timesOn(page, address, "Stack them neatly").toBe(1);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(title);
  await timesOn(page, "/writing", title).toBe(1);
  await timesOn(page, "/2025", title).toBe(1);
  await timesOn(page, "/", title).toBe(1);

  await page.goto("/admin/posts");
  await page.getByRole("link", { name: title }).click();
  await page.getByText("Delete", { exact: true }).click();
  await page.getByRole("button", { name: "Delete this post" }).click();
  await expect(page).toHaveURL("/admin/posts");
  await expect(page.getByRole("link", { name: title })).toHaveCount(0);
  await expect.poll(status, { timeout: 10_000 }).toBe(404);
});

test("a link opens a form as it is now, and Back brings back what you typed", async ({ admin: page }) => {
  const add = page.getByRole("link", { name: "Add a log entry" });
  await page.goto("/admin/log");
  await add.click();
  await field(page, "What happened").fill(unique("Oiled the gears"));
  await field(page, "Day").fill("2026-10-08");
  await page.getByRole("button", { name: "Add log entry" }).click();
  await expect(page).toHaveURL("/admin/log");

  await add.click();
  await expect(field(page, "What happened")).toHaveValue("");
  await field(page, "What happened").fill("Half a thought");
  await page.getByRole("link", { name: "Enquiries", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Enquiries" })).toBeVisible();
  await page.goBack();
  await expect(field(page, "What happened")).toHaveValue("Half a thought");
});

test("a mistake is explained next to the field, and nothing typed is lost", async ({ admin: page }) => {
  await page.goto("/admin/work/new");
  await page.getByLabel("Title").fill("Something");
  await page.getByLabel("In one sentence").fill("It exists.");
  await page.getByLabel("Address", { exact: true }).fill("Not An Address");
  await page.getByLabel("The story").fill("Long story.");
  await page.getByLabel("Show this on the home page").check();
  await page.getByRole("button", { name: "Add piece of work" }).click();
  await expect(page.getByText("Use lowercase letters, digits and single hyphens")).toBeVisible();
  await expect(page.getByLabel("Address", { exact: true })).toBeFocused();
  await expect(page.getByLabel("The story")).toHaveValue("Long story.");
  await expect(page.getByLabel("Show this on the home page")).toBeChecked();
});

test("a session that ran out does not cost you your text", async ({ admin: page, context }) => {
  await page.goto("/admin/posts/new");
  await page.getByLabel("Title").fill("A long evening of writing");
  await page.getByLabel("In one sentence").fill("Very long.");
  await context.clearCookies();
  await page.getByRole("button", { name: "Add post" }).click();
  await expect(page.getByText("You were signed out. Sign in again in another tab")).toBeVisible();
  await expect(page.getByLabel("Title")).toHaveValue("A long evening of writing");
});

test("the first page takes a log entry and today's numbers", async ({ admin: page }) => {
  const entry = unique("Fixed the crank");
  await page.getByLabel("What happened").fill(entry);
  await page.getByLabel("Day").first().fill("2026-10-07");
  await page.getByRole("button", { name: "Add to the log" }).click();
  await expect(page.getByText("Added to the log")).toBeVisible();
  await expect(page.getByLabel("What happened")).toHaveValue("");

  const numbers = page.locator("form").filter({ hasText: "Save numbers" });
  await numbers.getByLabel("Income").fill("a lot");
  await numbers.getByRole("button").click();
  await expect(numbers.getByText("Use a plain number, without commas or symbols.")).toBeVisible();
  await numbers.getByLabel("Income").fill("1250.5");
  await numbers.getByLabel("Day").fill("2026-10-07");
  await numbers.getByRole("button").click();
  await expect(numbers.getByText("Saved for 7 October 2026")).toBeVisible();
  await expect(numbers.getByText("$1,250.50 on 7 October 2026")).toBeVisible();

  // Two things were saved. The page can have been made in between, so it is opened again until it has both.
  await expect(async () => {
    await page.goto("/2026");
    const soon = { timeout: 500 };
    await expect(page.getByRole("region", { name: "October" })).toContainText(entry, soon);
    await expect(page.getByRole("figure", { name: "Income" })).toContainText("$1,250.50", soon);
  }).toPass({ timeout: 10_000 });
});

test("every list opens, and everything in it can be saved as it is", async ({ admin: page }) => {
  test.slow();
  for (const name of ["log", "work", "posts", "goals", "metrics", "services", "testimonials", "links"]) {
    await page.goto(`/admin/${name}`);
    await page.getByRole("main").getByRole("listitem").first().getByRole("link").click();
    await expect(page).toHaveURL(new RegExp(`/admin/${name}/\\d+$`));
    await page.getByRole("button", { name: "Save", exact: true }).click();
    await expect(page.getByText(/^Saved\./), name).toBeVisible();
  }
  await page.goto("/admin/profile");
  await page.getByRole("button", { name: "Save profile" }).click();
  await expect(page.getByText(/^Saved\./)).toBeVisible();
});

test("a number that a goal follows cannot be deleted by accident", async ({ admin: page }) => {
  await page.goto("/admin/metrics");
  await page.getByRole("link", { name: "Readers", exact: true }).click();
  await page.getByText("Delete", { exact: true }).last().click();
  await page.getByRole("button", { name: "Delete this number" }).click();
  await expect(page.getByText("A goal follows this number.")).toBeVisible();
});

test("the password can be changed only by somebody who knows it", async ({ admin: page }) => {
  await page.getByRole("link", { name: "Change password" }).click();
  await page.getByLabel("Password you use now").fill("a wrong guess");
  await page.getByLabel("New password").fill("something new and long");
  await page.getByRole("button", { name: "Change password" }).click();
  await expect(page.getByText("That password is not right.")).toBeVisible();

  // Next.js keeps this page in the background. A password should not stay there with it.
  await page.getByRole("link", { name: "Enquiries", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Enquiries" })).toBeVisible();
  await expect(page.locator("input[type=password]").first()).toHaveValue("");
});
