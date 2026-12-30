import Link from "next/link";

import { brandOf } from "@/lib/brands";
import type { Post, Work } from "@/lib/content";
import { formatMonthAndYear } from "@/lib/format";
import { workKinds, workStatuses } from "@/lib/labels";

import { BrandIcon } from "./brand-icon";
import { Logo } from "./logo";

/** One word for where it stands, or the month it shipped. */
const stage = ({ status, shipped_on }: Work) =>
  status === "live" && shipped_on ? formatMonthAndYear(shipped_on) : workStatuses[status];

/** The work you are proudest of. */
export function WorkCards({ work }: { work: Work[] }) {
  return (
    <ul className="grid gap-4 sm:grid-cols-2">
      {work.map((item) => (
        // The last one fills its row if it would be alone in it.
        <li
          key={item.slug}
          className="row card flex flex-col p-5 transition-colors hover:border-muted/50 sm:last:odd:col-span-2"
        >
          <div className="flex items-center gap-3">
            <Logo src={item.logo} name={item.title} />
            <Link href={`/work/${item.slug}`} prefetch className="text-lg leading-6 font-semibold">
              {item.title}
            </Link>
          </div>
          <p className="mt-3 mb-4 text-[0.9375rem] leading-6 text-muted">{item.summary}</p>
          <p className="mt-auto flex flex-wrap gap-1.5">
            <span className="pill">{workKinds[item.kind]}</span>
            <span className={`pill ${item.status === "live" ? "border-accent/30 bg-tint text-accent" : ""}`}>
              {stage(item)}
            </span>
          </p>
        </li>
      ))}
    </ul>
  );
}

/** Everything else: "Name — what it is", and where it stands. */
export function WorkList({ work, detailed = false }: { work: Work[]; detailed?: boolean }) {
  return (
    <ul className={detailed ? "divide-y divide-faint" : "grid gap-y-4"}>
      {work.map((item) => (
        <li
          key={item.slug}
          className={`row ${detailed ? "flex items-baseline justify-between gap-6 py-3.5 first:pt-0" : ""}`}
        >
          <p className="leading-6 text-muted">
            <Link href={`/work/${item.slug}`} prefetch className="font-semibold text-ink">
              {item.title}
            </Link>
            {detailed && item.repo && (
              <a
                href={item.repo}
                aria-label={`Code of ${item.title}`}
                className="relative mx-1.5 inline-block align-[-0.125em] transition-colors hover:text-ink"
              >
                <BrandIcon path={brandOf(item.repo)} className="size-4" />
              </a>
            )}
            {` — ${item.summary}`}
          </p>
          {detailed && <span className="shrink-0 text-[0.8125rem] text-muted">{stage(item)}</span>}
        </li>
      ))}
    </ul>
  );
}

export function PostList({ posts }: { posts: Post[] }) {
  return (
    <ul className="grid gap-y-4">
      {posts.map((post) => (
        <li key={post.slug} className="row flex items-baseline justify-between gap-6 leading-6">
          <Link href={`/writing/${post.slug}`} prefetch>
            {post.title}
          </Link>
          <time dateTime={post.published_on} className="shrink-0 text-sm text-muted">
            {formatMonthAndYear(post.published_on)}
          </time>
        </li>
      ))}
    </ul>
  );
}
