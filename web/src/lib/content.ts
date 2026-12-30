import "server-only";

import { cacheLife, cacheTag } from "next/cache";

import snapshot from "@/content/snapshot.json";

import { callApi, type Schemas } from "./api";

export type Site = Schemas["Site"];
export type Profile = Schemas["PublicProfile"];
export type Work = Schemas["WorkSummary"];
export type WorkDetail = Schemas["WorkDetail"];
export type Post = Schemas["PostSummary"];
export type PostDetail = Schemas["PostDetail"];
export type YearReport = Schemas["YearReport"];
export type GuestbookEntry = Schemas["GuestbookEntry"];

// Written by `npm run content`, and before a build on Vercel by scripts/live-content.mjs. JSON has no
// literal types, so TypeScript needs to be told what it is.
const bundled = snapshot as unknown as Schemas["Snapshot"];

/** Everything written in content/ or in the admin. */
export const CONTENT = "content";
export const GUESTBOOK = "guestbook";

/**
 * Where content comes from, in this order:
 *
 * 1. While the site is being built, the snapshot. The API may not be running yet, and a deploy should
 *    not depend on it. Pages built this way ask the API on their first visit.
 * 2. The API, at most once an hour for each page, or straight away when something was changed.
 * 3. The snapshot again, if there is no database.
 *
 * Anything else that goes wrong throws, and that is on purpose: Next.js then keeps serving the last
 * page that worked. Falling back to the snapshot instead would replace it with something older.
 */
async function load<T>(path: string, fallback: T, whileBuilding = fallback): Promise<T> {
  if (process.env.NEXT_PHASE === "phase-production-build") {
    cacheLife({ stale: 300, revalidate: 1, expire: YEAR });
    return whileBuilding;
  }
  cacheLife({ stale: 300, revalidate: HOUR, expire: YEAR });
  const result = await callApi<T>(path);
  if (result.ok) return result.data;
  if (result.problem.code === "NOT_CONFIGURED") return fallback;
  throw new Error(`Could not load ${path}: ${result.problem.code}`, { cause: result.problem.code });
}

/** The same, for one page that may have been removed a moment ago. */
async function loadOne<T>(path: string, fallback: T | undefined): Promise<T | null> {
  try {
    return await load<T | null>(path, fallback ?? null);
  } catch (error) {
    if (error instanceof Error && error.cause === "NOT_FOUND") return null;
    throw error;
  }
}

const HOUR = 3_600;
const YEAR = 31_536_000;

export async function getSite(): Promise<Site> {
  "use cache";
  cacheTag(CONTENT);
  return load("/v1/site", bundled.site);
}

export async function getYear(year: number): Promise<YearReport | null> {
  const { years } = await getSite();
  return years.includes(year) ? loadYear(year) : null;
}

async function loadYear(year: number): Promise<YearReport | null> {
  "use cache";
  cacheTag(CONTENT);
  return loadOne(`/v1/years/${year}`, bundled.years.find((report) => report.year === year));
}

// Both of these look at the list first. It is already cached, so an address that does not exist never
// reaches the API or the database.

export async function getWork(slug: string): Promise<WorkDetail | null> {
  const { work } = await getSite();
  return work.some((item) => item.slug === slug) ? loadWork(slug) : null;
}

async function loadWork(slug: string): Promise<WorkDetail | null> {
  "use cache";
  cacheTag(CONTENT);
  return loadOne(`/v1/work/${slug}`, bundled.work.find((item) => item.slug === slug));
}

export async function getPost(slug: string): Promise<PostDetail | null> {
  const { posts } = await getSite();
  return posts.some((post) => post.slug === slug) ? loadPost(slug) : null;
}

async function loadPost(slug: string): Promise<PostDetail | null> {
  "use cache";
  cacheTag(CONTENT);
  return loadOne(`/v1/posts/${slug}`, bundled.posts.find((post) => post.slug === slug));
}

/** The approved messages, or null when there is no database to keep them in. */
export async function getGuestbook(): Promise<GuestbookEntry[] | null> {
  "use cache";
  cacheTag(GUESTBOOK, CONTENT);
  return load("/v1/guestbook", null, bundled.guestbook ?? (willHaveDatabase() ? [] : null));
}

/** Can somebody send a form here? If not, the site offers an email address instead. */
export async function canReceiveMessages(): Promise<boolean> {
  return (await getGuestbook()) !== null;
}

const willHaveDatabase = () => Boolean(process.env.API_URL || process.env.DATABASE_URL);
