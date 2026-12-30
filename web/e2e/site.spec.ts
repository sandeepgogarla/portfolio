import { expect, test } from "./fixtures";

test("the home page introduces you and shows the best work, the latest posts and the goals", async ({ page }) => {
  await page.goto("/");
  await expect(page).toHaveTitle("Ada Lovelace, Programmer");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("I teach machines to count well.");
  await expect(page.locator("h1 em")).toHaveText(["machines", "count well"]);
  await expect(page.getByText("Ada Lovelace · Programmer in London")).toBeVisible();
  await expect(page.getByText("I have room for one more project.")).toBeVisible();

  const main = page.getByRole("main");
  await expect(main.getByRole("listitem").filter({ hasText: "came next, with twenty-five steps." })).toBeVisible();
  for (const [name, address] of [
    ["GitHub", "https://github.com/ada"],
    ["My letters", "https://letters.example.com"],
    ["Email", "mailto:ada@example.com"],
  ] as const) {
    await expect(main.getByRole("link", { name, exact: true })).toHaveAttribute("href", address);
  }

  await expect(main.getByRole("link", { name: "The engine" })).toHaveCount(2); // in the story and in the list
  await expect(main.getByRole("link", { name: "First notes" })).toHaveCount(0); // it is not featured
  await expect(main.getByText("Unfinished thoughts")).toHaveCount(0);
  await expect(main.getByText("1 of 3")).toBeVisible();

  await main.getByRole("link", { name: "The first program" }).click();
  await expect(page).toHaveURL("/writing/first-program");
});

test("the menu goes everywhere and says where you are", async ({ page }) => {
  await page.goto("/");
  const menu = page.getByRole("navigation", { name: "Pages" });
  for (const [name, address, title] of [
    ["Work", "/work", "Work"],
    ["Writing", "/writing", "Writing"],
    ["2026", "/2026", "2026"],
    ["Guestbook", "/guestbook", "Sign my guestbook"],
    ["Hire me", "/hire", "Hire me"],
    ["Home", "/", "I teach machines to count well."],
  ] as const) {
    await menu.getByRole("link", { name }).click();
    await expect(page).toHaveURL(address);
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(title);
    await expect(menu.locator("[aria-current=page]")).toHaveText(name);
  }
});

test("a piece of work leads with what changed because of it", async ({ page }) => {
  await page.goto("/work/engine");
  await expect(page.getByText("A week of sums now takes an afternoon.")).toBeVisible();
  await expect(page.getByText("Live since 18 June 2026")).toBeVisible();
  await expect(page.getByText("Brass, Steam and Cards")).toBeVisible();
  await expect(page.getByRole("link", { name: "Visit The engine" })).toHaveAttribute(
    "href",
    "https://example.com/engine",
  );
  await expect(page.getByRole("heading", { name: "How it works" })).toBeVisible();
});

test("a post renders its Markdown", async ({ page }) => {
  await page.goto("/writing/first-program");
  await expect(page.getByText("10 August 2026")).toBeVisible();
  await expect(page.locator("pre code span").filter({ hasText: "def" }).first()).toBeVisible();
  await expect(page.getByRole("cell", { name: "Multiply" })).toBeVisible();
  await expect(page.getByRole("checkbox")).toHaveCount(2);
  await page.getByRole("link", { name: "1", exact: true }).click();
  await expect(page.getByText("The engine was never finished.")).toBeInViewport();
});

test("a post counts a visitor once", async ({ page }) => {
  const visit = async () => {
    const answer = page.waitForResponse("**/api/views/on-loops");
    await page.goto("/writing/on-loops");
    const { view_count: views } = await (await answer).json();
    await expect(page.getByText(`14 February 2026 · 1 min read · ${views} view`)).toBeVisible();
    return views;
  };
  // Another test can open the post between two visits, but not every time.
  await expect(async () => expect(await visit()).toBe(await visit())).toPass();
});

test("a wide screen shows the headings of a post, and how far you are", async ({ page }) => {
  await page.goto("/writing/first-program");
  const outline = page.getByRole("navigation", { name: "In this text" });
  await expect(outline.getByRole("link")).toHaveText(["The steps", "What is left to do"]);
  await expect(outline.locator("[aria-current]")).toHaveCount(0);

  await outline.getByRole("link", { name: "What is left to do" }).click();
  await expect(page.getByRole("heading", { name: "What is left to do" })).toBeInViewport();
  await page.mouse.wheel(0, 5_000);
  await expect(outline.locator("[aria-current]")).toHaveText("What is left to do");

  await page.setViewportSize({ width: 1100, height: 800 });
  await expect(outline).toBeHidden();
});

test("the year page adds up what happened", async ({ page }) => {
  await page.goto("/2026");
  await expect(page.getByText("1 product, 1 client project and 2 posts.")).toBeVisible();
  await expect(page.getByText("702 of 1,000")).toBeVisible();
  const log = page.getByRole("region", { name: "June" });
  await expect(log.getByRole("listitem")).toHaveText([/got its first user/, /Shipped The engine/]);
  await expect(page.getByRole("figure", { name: "Subscribers" })).toHaveCount(0); // one point is no chart

  await page.getByRole("link", { name: "2025" }).click();
  await expect(page).toHaveURL("/2025");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("2025");
});

test("a chart answers the mouse, the keyboard and people who prefer a table", async ({ page }) => {
  await page.goto("/2026");
  const chart = page.getByRole("figure", { name: "Readers" });
  await expect(chart).toContainText("702");

  const plot = chart.locator("svg").first();
  const { x, y, width, height } = (await plot.boundingBox())!;
  await page.mouse.move(x + 1, y + height / 2);
  await expect(chart).toContainText("120");
  await expect(chart).toContainText("5 January");

  await chart.getByRole("slider").focus();
  await page.keyboard.press("End");
  await page.keyboard.press("ArrowLeft");
  await expect(chart.getByRole("slider")).toHaveAttribute("aria-valuetext", /520.*1 June/);

  await chart.getByText("Show readers as a table").click();
  await expect(chart.getByRole("row")).toHaveCount(8);
  expect(width).toBeGreaterThan(400);
});

test("the year grid shows today, and what happened on the day under the mouse", async ({ page }) => {
  await page.clock.setFixedTime(new Date("2026-08-19T10:00:00"));
  await page.goto("/2026");
  const grid = page.getByRole("figure").first();
  await expect(grid).toContainText("Day 231 of 365");

  // Two things happened on 18 June. It is the first such day of the year.
  await grid.locator('[data-amount="2"]').first().hover();
  await expect(grid).toContainText("18 June: The engine got its first user · Shipped The engine");
  await grid.locator(".today").last().hover({ force: true });
  await expect(grid).toContainText("19 August");
  await page.getByRole("heading", { level: 1 }).hover();
  await expect(grid).toContainText("Day 231 of 365");
});

test("the site wears the colour from the profile", async ({ page }) => {
  await page.goto("/");
  const name = page.getByRole("link", { name: "The first program" });
  await name.hover();
  await expect(name).toHaveCSS("color", /^oklch\(0\.52 0\.13 152/);
});

test("the theme follows the system until somebody chooses", async ({ page }) => {
  const paper = () => page.evaluate(() => getComputedStyle(document.documentElement).backgroundColor);
  await page.emulateMedia({ colorScheme: "light" });
  await page.goto("/");
  const light = await paper();
  await page.getByRole("button", { name: "Switch to dark" }).click();
  await expect.poll(paper).not.toBe(light);

  await page.reload();
  expect(await paper()).not.toBe(light);
  await page.getByRole("button", { name: "Switch to light" }).click();
  await expect.poll(paper).toBe(light);
  // That is what the system wants anyway, so from here on the site follows it again.
  await page.emulateMedia({ colorScheme: "dark" });
  await expect.poll(paper).not.toBe(light);
});

test("addresses that do not exist answer with a real 404", async ({ page }) => {
  for (const address of ["/nope", "/work/nope", "/writing/unfinished", "/1999"]) {
    const response = await page.goto(address);
    expect(response?.status(), address).toBe(404);
    await expect(page.getByRole("heading", { name: "There is no page here" })).toBeVisible();
  }
});

test("every page has a title, a description and a picture for link previews", async ({ page, request }) => {
  const seen = new Set<string>();
  for (const address of ["/", "/work", "/work/engine", "/writing", "/writing/on-loops", "/2026", "/guestbook", "/hire"]) {
    await page.goto(address);
    const content = (name: string) =>
      page.locator(`meta[property="${name}"], meta[name="${name}"]`).getAttribute("content");
    const description = await content("description");
    expect(description, address).toBeTruthy();
    expect(description, address).not.toMatch(/[[\]*_`]/);
    expect(seen, address).not.toContain(description);
    seen.add(description!);
    expect(await page.title(), address).toContain("Ada Lovelace");
    expect(await content("twitter:card"), address).toBe("summary_large_image");
    const canonical = page.locator("link[rel=canonical]");
    expect(new URL((await canonical.getAttribute("href"))!).pathname).toBe(address);

    const picture = await request.get((await content("og:image"))!);
    expect(picture.status(), address).toBe(200);
    expect(picture.headers()["content-type"], address).toBe("image/png");
  }
});

test("feeds and maps list what is public, and nothing else", async ({ request }) => {
  const feed = await (await request.get("/rss.xml")).text();
  expect(feed).toContain("<title>The first program</title>");
  expect(feed).not.toContain("Unfinished");
  const map = await (await request.get("/sitemap.xml")).text();
  expect(map).toContain("/writing/on-loops</loc>");
  expect(map).not.toMatch(/unfinished|admin/);
  expect(await (await request.get("/robots.txt")).text()).toContain("Disallow: /admin");
});

test.describe("without JavaScript", () => {
  test.use({ javaScriptEnabled: false });

  test("everything can still be read", async ({ page }) => {
    await page.goto("/2026");
    await expect(page.getByText("702 of 1,000")).toBeVisible();
    await expect(page.getByRole("button", { name: /Switch to/ })).toBeHidden();
    await page.getByRole("link", { name: "The engine", exact: true }).click();
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("The engine");
  });
});
