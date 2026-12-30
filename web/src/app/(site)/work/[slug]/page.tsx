import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import type { ReactNode } from "react";

import { Logo } from "@/components/logo";
import { Picture } from "@/components/picture";
import { Prose } from "@/components/prose";
import { PageTitle } from "@/components/section";
import { getSite, getWork, type WorkDetail } from "@/lib/content";
import { formatDate, inWords } from "@/lib/format";
import { describe } from "@/lib/metadata";
import { atLeastOne } from "@/lib/params";

/** Links load these pages ahead. One that nobody opened before is made first, so an unknown address is a real 404. */
export const instant = false;

export async function generateStaticParams() {
  const { work } = await getSite();
  return atLeastOne(work.map(({ slug }) => ({ slug })));
}

export async function generateMetadata({ params }: PageProps<"/work/[slug]">): Promise<Metadata> {
  const { slug } = await params;
  const work = await getWork(slug);
  if (!work) return {};
  return describe({ title: work.title, description: work.outcome || work.summary, path: `/work/${slug}` });
}

export default async function WorkDetailPage({ params }: PageProps<"/work/[slug]">) {
  const work = await getWork((await params).slug);
  if (!work) notFound();
  const { profile } = await getSite();

  return (
    <article className="[--column:41rem]">
      {work.logo && (
        <div className="mb-4">
          <Logo src={work.logo} name={work.title} />
        </div>
      )}
      <PageTitle note={work.summary}>{work.title}</PageTitle>
      {work.outcome && <p className="mt-5 text-lg">{work.outcome}</p>}
      {(work.url || work.repo) && (
        <p className="mt-6 flex flex-wrap items-center gap-x-5 gap-y-3">
          {work.url && (
            <a href={work.url} className="button">
              Visit {work.title}
            </a>
          )}
          {work.repo && (
            <a href={work.repo} className="link">
              Read the code
            </a>
          )}
        </p>
      )}
      {work.cover && (
        <div className="mt-10">
          <Picture src={work.cover} alt={work.cover_alt} cover />
        </div>
      )}
      <dl className="card mt-10 grid grid-cols-[auto_1fr] gap-x-8 gap-y-1.5 px-5 py-4 text-[0.9375rem]">
        <Fact name="Status">{status(work)}</Fact>
        {work.client && <Fact name="Client">{work.client}</Fact>}
        {work.role && <Fact name="My part">{work.role}</Fact>}
        {work.stack.length > 0 && <Fact name="Made with">{inWords(work.stack)}</Fact>}
      </dl>
      {work.body && (
        <div className="mt-10 text-lg leading-[1.75]">
          <Prose>{work.body}</Prose>
        </div>
      )}
      {profile.availability !== "closed" && (
        <p className="card mt-16 flex flex-wrap items-center justify-between gap-4 p-5 font-medium">
          Need something like this?
          <Link href="/hire" className="button">
            Hire me
          </Link>
        </p>
      )}
    </article>
  );
}

function Fact({ name, children }: { name: string; children: ReactNode }) {
  return (
    <>
      <dt className="text-muted">{name}</dt>
      <dd>{children}</dd>
    </>
  );
}

function status({ status, started_on, shipped_on }: WorkDetail) {
  const shipped = shipped_on ? formatDate(shipped_on) : null;
  switch (status) {
    case "idea":
      return "An idea, not started yet";
    case "building":
      return started_on ? `In progress since ${formatDate(started_on)}` : "In progress";
    case "live":
      return `Live since ${shipped}`;
    case "paused":
      return "On hold";
    case "retired":
      return shipped ? `Retired. Shipped on ${shipped}` : "Retired";
  }
}
