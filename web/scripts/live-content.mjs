// Runs before every build on Vercel. Pages are made during the build, and what you wrote in the admin
// exists only in the database, which a build cannot reach. So the build asks the site that is live
// right now for its content. Without this, the first visitor after a deploy would see whatever was in
// content/ when you last ran `npm run content`.

import { readFile, writeFile } from "node:fs/promises";

const file = new URL("../src/content/snapshot.json", import.meta.url);

const { VERCEL, API_SECRET, SITE_URL, VERCEL_PROJECT_PRODUCTION_URL } = process.env;
const site = SITE_URL || `https://${VERCEL_PROJECT_PRODUCTION_URL}`;

async function fetchLive() {
  if (!API_SECRET) throw new Error("there is no API_SECRET");
  if (!site.startsWith("https://")) throw new Error(`${site} does not start with https://`);
  const response = await fetch(new URL("/api/snapshot", site), {
    headers: { authorization: `Bearer ${API_SECRET}` },
    signal: AbortSignal.timeout(20_000),
  }).catch(() => {
    throw new Error(`${site} did not answer`);
  });
  if (!response.ok) throw new Error(`${site} answered ${response.status}`);
  const live = await response.json();
  const { shape } = JSON.parse(await readFile(file, "utf8"));
  if (live.shape !== shape) throw new Error(`${site} runs an older version of the code`);
  return live;
}

if (VERCEL) {
  try {
    await writeFile(file, `${JSON.stringify(await fetchLive(), null, 2)}\n`);
    console.log(`Building with the content that is live on ${site}`);
  } catch (error) {
    // Nothing is wrong on the first deploy, or without a database. The site refreshes itself anyway.
    console.log(`Building with the content in the repository, because ${error.message}`);
  }
}
