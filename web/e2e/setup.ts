import { expect, request } from "@playwright/test";

import { API_SECRET, SITE } from "./settings";

/** A fresh build shows the content it was built with, which is your own. This brings in the test content. */
export default async function setup() {
  const site = await request.newContext({ baseURL: SITE });
  const refreshed = await site.post("/api/revalidate", { headers: { authorization: `Bearer ${API_SECRET}` } });
  expect(refreshed.ok()).toBe(true);
  await site.dispose();
}
