import type { MetadataRoute } from "next";

import { getSite } from "@/lib/content";
import { absolute } from "@/lib/site-url";

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const { profile, work, posts, years } = await getSite();
  return [
    "/",
    "/work",
    ...work.map(({ slug }) => `/work/${slug}`),
    "/writing",
    ...years.map((year) => `/${year}`),
    "/guestbook",
    ...(profile.availability === "closed" ? [] : ["/hire"]),
  ]
    .map((path): MetadataRoute.Sitemap[number] => ({ url: absolute(path) }))
    .concat(
      posts.map((post) => ({ url: absolute(`/writing/${post.slug}`), lastModified: post.published_on })),
    );
}
