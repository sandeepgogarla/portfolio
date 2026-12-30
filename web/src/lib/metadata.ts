import type { Metadata } from "next";

/** What search engines and link previews show for one page. */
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
    openGraph: article
      ? { type: "article", title, description, url: path, ...article }
      : { type: "website", title, description, url: path },
    twitter: { card: "summary_large_image", title, description },
  };
}
