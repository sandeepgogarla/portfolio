import { revalidateTag } from "next/cache";
import { after } from "next/server";

import sitemap from "@/app/sitemap";
import { callApi } from "@/lib/api";
import { hasBearer, refuse } from "@/lib/bearer";
import { CONTENT, GUESTBOOK } from "@/lib/content";
import { absolute } from "@/lib/site-url";

/** Makes every page again. `npm run content` asks for this, and so does the admin after a change. */
export async function POST(request: Request) {
  if (!hasBearer(request, process.env.API_SECRET)) return refuse();

  // This throws the old pages away. First make sure that there will be new ones.
  const site = await callApi("/v1/site");
  if (!site.ok) return Response.json({ error: site.problem }, { status: 503 });

  revalidateTag(CONTENT, { expire: 0 });
  revalidateTag(GUESTBOOK, { expire: 0 });
  after(openEveryPage);
  return Response.json({ ok: true });
}

/** So that no visitor has to wait for a page, and the site stays up on a day the database does not. */
async function openEveryPage() {
  const addresses = [...(await sitemap()).map(({ url }) => url), absolute("/rss.xml")];
  const AT_ONCE = 4;
  for (let start = 0; start < addresses.length; start += AT_ONCE) {
    const some = addresses.slice(start, start + AT_ONCE);
    await Promise.allSettled(some.map(async (address) => (await fetch(address)).arrayBuffer()));
  }
}
