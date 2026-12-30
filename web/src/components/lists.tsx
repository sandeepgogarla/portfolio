import Link from "next/link";

import type { Post, Work } from "@/lib/content";
import { formatMonthAndYear } from "@/lib/format";
import { workStatuses } from "@/lib/labels";

/** One word for where it stands, or the month it shipped. */
const stage = ({ status, shipped_on }: Work) =>
  status === "live" && shipped_on ? formatMonthAndYear(shipped_on) : workStatuses[status];

export function WorkList({ work }: { work: Work[] }) {
  return (
    <ul className="grid gap-y-5">
      {work.map((item) => (
        <li key={item.slug} className="row">
          <div className="flex items-baseline justify-between gap-6">
            <Link href={`/work/${item.slug}`} prefetch className="font-medium">
              {item.title}
            </Link>
            <span className="shrink-0 text-[0.9375rem] text-muted">{stage(item)}</span>
          </div>
          <p className="text-muted">{item.summary}</p>
        </li>
      ))}
    </ul>
  );
}

export function PostList({ posts }: { posts: Post[] }) {
  return (
    <ul className="grid gap-y-4">
      {posts.map((post) => (
        <li key={post.slug} className="row flex items-baseline justify-between gap-6">
          <Link href={`/writing/${post.slug}`} prefetch className="font-medium">
            {post.title}
          </Link>
          <time dateTime={post.published_on} className="shrink-0 text-[0.9375rem] text-muted">
            {formatMonthAndYear(post.published_on)}
          </time>
        </li>
      ))}
    </ul>
  );
}
