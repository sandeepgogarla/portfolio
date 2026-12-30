import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";

import { JsonLd } from "@/components/json-ld";
import { Picture } from "@/components/picture";
import { Prose } from "@/components/prose";
import { PageTitle } from "@/components/section";
import { Views } from "@/components/views";
import { getPost, getSite } from "@/lib/content";
import { formatDate } from "@/lib/format";
import { describe } from "@/lib/metadata";
import { atLeastOne } from "@/lib/params";
import { absolute, siteUrl } from "@/lib/site-url";

/** Links load these pages ahead. One that nobody opened before is made first, so an unknown address is a real 404. */
export const instant = false;

export async function generateStaticParams() {
  const { posts } = await getSite();
  return atLeastOne(posts.map(({ slug }) => ({ slug })));
}

export async function generateMetadata({ params }: PageProps<"/writing/[slug]">): Promise<Metadata> {
  const { slug } = await params;
  const post = await getPost(slug);
  if (!post) return {};
  return describe({
    title: post.title,
    description: post.summary,
    path: `/writing/${slug}`,
    article: { publishedTime: post.published_on, tags: post.tags },
  });
}

export default async function PostPage({ params }: PageProps<"/writing/[slug]">) {
  const { slug } = await params;
  const post = await getPost(slug);
  if (!post) notFound();
  const { profile, posts } = await getSite();
  const index = posts.findIndex((item) => item.slug === slug);
  const newer = posts[index - 1];
  const older = posts[index + 1];

  return (
    <article>
      <JsonLd
        data={{
          "@type": "BlogPosting",
          headline: post.title,
          description: post.summary,
          datePublished: post.published_on,
          keywords: post.tags,
          image: post.cover ? absolute(post.cover) : undefined,
          url: absolute(`/writing/${slug}`),
          author: { "@type": "Person", name: profile.name, url: siteUrl },
        }}
      />
      <PageTitle>{post.title}</PageTitle>
      <p className="mt-3 flex flex-wrap gap-x-4 text-muted">
        <time dateTime={post.published_on}>{formatDate(post.published_on)}</time>
        <Views slug={slug} count={post.view_count} />
      </p>
      {post.cover && (
        <div className="mt-10">
          <Picture src={post.cover} alt={post.cover_alt} cover />
        </div>
      )}
      <div className="mt-10">
        <Prose>{post.body}</Prose>
      </div>
      {(older || newer) && (
        <nav aria-label="Other posts" className="mt-16 grid gap-6 border-t border-faint pt-6 sm:grid-cols-2">
          {older && <Neighbour label="Written before this" post={older} />}
          {newer && <Neighbour label="Written after this" post={newer} />}
        </nav>
      )}
    </article>
  );
}

function Neighbour({ label, post }: { label: string; post: { slug: string; title: string } }) {
  return (
    <p>
      <span className="block text-[0.9375rem] text-muted">{label}</span>
      <Link href={`/writing/${post.slug}`} prefetch className="link">
        {post.title}
      </Link>
    </p>
  );
}
