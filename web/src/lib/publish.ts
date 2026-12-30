import "server-only";

import { setTimeout } from "node:timers/promises";

import { updateTag } from "next/cache";
import { after } from "next/server";

import { log } from "./api";
import { siteUrl } from "./site-url";

/**
 * Puts a change on the site: whoever opens a page next gets the new one. For server actions only.
 *
 * A few seconds later every page is made once more. Next.js remembers when a page was finished, not
 * when its text was read. So a page that was being made at the very moment you saved can hold the old
 * text and still count as new for an hour.
 */
export function publish(tag: string) {
  updateTag(tag);
  after(async () => {
    await setTimeout(5_000);
    await fetch(`${siteUrl}/api/revalidate`, {
      method: "POST",
      headers: { authorization: `Bearer ${process.env.API_SECRET}` },
    }).catch((error) => log("refresh.failed", { address: siteUrl, reason: String(error) }));
  });
}
