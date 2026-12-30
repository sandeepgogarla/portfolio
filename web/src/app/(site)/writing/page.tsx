import type { Metadata } from "next";

import { PostList } from "@/components/lists";
import { PageTitle, Section } from "@/components/section";
import { getSite } from "@/lib/content";
import { describe } from "@/lib/metadata";
import { yearOf } from "@/lib/year";

export async function generateMetadata(): Promise<Metadata> {
  const { profile } = await getSite();
  return describe({ title: "Writing", description: `Posts by ${profile.name}.`, path: "/writing" });
}

export default async function WritingPage() {
  const { posts } = await getSite();
  const years = Map.groupBy(posts, (post) => yearOf(post.published_on));
  return (
    <>
      <PageTitle>Writing</PageTitle>
      {posts.length === 0 && (
        <p className="mt-6 text-muted">
          No posts yet. Follow the{" "}
          <a href="/rss.xml" className="link text-ink">
            RSS feed
          </a>{" "}
          to get the first one.
        </p>
      )}
      {[...years].map(([year, items]) => (
        <Section key={year} title={String(year)}>
          <PostList posts={items} />
        </Section>
      ))}
    </>
  );
}
