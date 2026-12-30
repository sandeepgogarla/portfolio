import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";

import { JsonLd } from "@/components/json-ld";
import { Outline } from "@/components/outline";
import { Picture } from "@/components/picture";
import { renderMarkdown } from "@/components/prose";
import { Views } from "@/components/views";
import { getPost, getSite } from "@/lib/content";
import { formatDate, readingTime } from "@/lib/format";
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
  const { content, headings } = await renderMarkdown(post.body);

  return (
    <article className="relative [--column:41rem]">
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
      {headings.length > 1 && (
        // In the left margin, where there is room for it.
        <aside className="absolute inset-y-0 right-full mr-10 hidden w-44 xl:block">
          <div className="sticky top-32">
            <Outline headings={headings} />
          </div>
        </aside>
      )}
      <p className="text-sm text-muted">
        <Link href="/writing" prefetch className="plain-link">
          <span aria-hidden="true">← </span>
          All writing
        </Link>
      </p>
      <h1 className="mt-4 text-[clamp(1.875rem,8vw,2.25rem)] leading-[1.12] font-bold tracking-[-0.028em]">
        {post.title}
      </h1>
      <p className="mt-3 text-sm text-muted">
        <time dateTime={post.published_on}>{formatDate(post.published_on)}</time>
        {` · ${readingTime(post.body)}`}
        <Views slug={slug} count={post.view_count} />
      </p>
      <p className="mt-6 text-lg text-muted">{post.summary}</p>
      {post.cover && (
        <div className="mt-8">
          <Picture src={post.cover} alt={post.cover_alt} cover />
        </div>
      )}
      <div className="prose mt-8 text-lg leading-[1.75]">{content}</div>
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
      <span className="block text-sm text-muted">{label}</span>
      <Link href={`/writing/${post.slug}`} prefetch className="link">
        {post.title}
      </Link>
    </p>
  );
}
