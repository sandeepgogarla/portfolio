import { getSite } from "@/lib/content";
import { absolute, siteUrl } from "@/lib/site-url";

const escapes: Record<string, string> = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&apos;" };
const xml = (text: string) => text.replace(/[&<>"']/g, (character) => escapes[character]!);

export async function GET() {
  const { profile, posts } = await getSite();
  const items = posts.map(
    (post) => `
    <item>
      <title>${xml(post.title)}</title>
      <link>${xml(absolute(`/writing/${post.slug}`))}</link>
      <guid isPermaLink="true">${xml(absolute(`/writing/${post.slug}`))}</guid>
      <pubDate>${new Date(post.published_on).toUTCString()}</pubDate>
      <description>${xml(post.summary)}</description>${post.tags
        .map((tag) => `\n      <category>${xml(tag)}</category>`)
        .join("")}
    </item>`,
  );
  const feed = `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom">
  <channel>
    <title>${xml(profile.name)}</title>
    <link>${xml(siteUrl)}</link>
    <description>${xml(`Posts by ${profile.name}`)}</description>
    <language>en</language>
    <atom:link href="${xml(absolute("/rss.xml"))}" rel="self" type="application/rss+xml"/>${items.join("")}
  </channel>
</rss>
`;
  return new Response(feed, { headers: { "content-type": "application/rss+xml; charset=utf-8" } });
}
