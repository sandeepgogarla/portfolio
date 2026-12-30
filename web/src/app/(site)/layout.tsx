import type { Metadata } from "next";

import { SiteChrome } from "@/components/site-chrome";
import { getSite } from "@/lib/content";
import { firstParagraph } from "@/lib/format";
import { siteUrl } from "@/lib/site-url";

/**
 * Every page in this folder is a finished file: nothing is rendered while a visitor waits. If a
 * change breaks that, the build fails and says where.
 */
export const ensureStatic = "navigation";

export async function generateMetadata(): Promise<Metadata> {
  const { profile } = await getSite();
  return {
    metadataBase: new URL(siteUrl),
    title: { default: `${profile.name}, ${profile.role}`, template: `%s | ${profile.name}` },
    description: firstParagraph(profile.intro),
    applicationName: profile.name,
    authors: [{ name: profile.name, url: siteUrl }],
    // Sample content has no business in search results.
    robots: profile.is_sample ? { index: false, follow: false } : undefined,
    alternates: { types: { "application/rss+xml": "/rss.xml" } },
  };
}

export default function SiteLayout({ children }: LayoutProps<"/">) {
  return <SiteChrome>{children}</SiteChrome>;
}
