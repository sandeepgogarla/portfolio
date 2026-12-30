import type { Metadata } from "next";

/**
 * What search engines and link previews show for one page. Next.js copies the title and the description
 * into the preview by itself. A page that adds its own `openGraph` loses the picture it would inherit
 * from (site)/opengraph-image.tsx, so only posts have one: they bring their own picture.
 */
export function describe({
  title,
  description,
  path,
  article,
}: {
  title: string;
  description: string;
  path: string;
  article?: { publishedTime: string; tags: string[] };
}): Metadata {
  return {
    title,
    description,
    alternates: { canonical: path },
    ...(article && { openGraph: { type: "article", title, description, url: path, ...article } }),
  };
}
