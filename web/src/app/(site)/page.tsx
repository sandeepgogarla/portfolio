import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import type { ReactNode } from "react";

import { BrandIcon } from "@/components/brand-icon";
import { Goals } from "@/components/goals";
import { Icon } from "@/components/icons";
import { JsonLd } from "@/components/json-ld";
import { PostList, WorkList } from "@/components/lists";
import { Pronunciation } from "@/components/pronunciation";
import { Inline, Prose } from "@/components/prose";
import { Section } from "@/components/section";
import { YearClock, YearGrid } from "@/components/year-grid";
import { availabilityNote } from "@/lib/availability";
import { brandOf } from "@/lib/brands";
import { getSite, getYear, type Site } from "@/lib/content";
import { highlighted } from "@/lib/format";
import { absolute, siteUrl } from "@/lib/site-url";
import { summarize } from "@/lib/summary";

export const metadata: Metadata = { alternates: { canonical: "/" } };

const SHOWN = 5;

export default async function Home() {
  const site = await getSite();
  const { profile, links, work, posts } = site;
  const report = await getYear(profile.focus_year);
  const featured = work.filter((item) => item.featured);

  return (
    <>
      <JsonLd
        data={{
          "@type": "Person",
          name: profile.name,
          alternateName: profile.handle || undefined,
          jobTitle: profile.role,
          url: siteUrl,
          image: profile.photo ? absolute(profile.photo) : undefined,
          sameAs: links.map((link) => link.url).filter((url) => url.startsWith("https://")),
        }}
      />
      <Introduction site={site} />

      {profile.story.length > 0 && (
        <ul className="mt-12 grid list-disc gap-y-2.5 pl-5 marker:text-muted">
          {profile.story.map((line) => (
            <li key={line}>
              <Inline>{line}</Inline>
            </li>
          ))}
        </ul>
      )}
      {work.length > 0 && (
        <Section title="Work" more={{ href: "/work", label: "All work" }}>
          <WorkList work={(featured.length > 0 ? featured : work).slice(0, SHOWN)} />
        </Section>
      )}
      {posts.length > 0 && (
        <Section title="Writing" more={{ href: "/writing", label: "All writing" }}>
          <PostList posts={posts.slice(0, SHOWN)} />
        </Section>
      )}
      {report && (
        <Section title={String(report.year)} more={{ href: `/${report.year}`, label: `All of ${report.year}` }}>
          <YearClock year={report.year}>
            <YearGrid year={report.year} events={report.events} note={summarize(report)} />
            {report.goals.length > 0 && (
              <div className="mt-8">
                <Goals goals={report.goals.slice(0, SHOWN)} />
              </div>
            )}
          </YearClock>
        </Section>
      )}
    </>
  );
}

function Introduction({ site: { profile, links } }: { site: Site }) {
  const { name, photo, role, location, headline, pronunciation, pronunciation_audio, resume } = profile;
  const isLooking = profile.availability !== "closed";
  return (
    <section>
      {photo && (
        <Image
          src={photo}
          alt={name}
          width={72}
          height={72}
          loading="eager"
          unoptimized={!photo.startsWith("/")}
          className="mb-5 size-18 rounded-full object-cover"
        />
      )}
      <p className="font-medium text-muted">
        {headline && `${name} · `}
        {role}
        {location && ` in ${location}`}
      </p>
      <h1 className="mt-2 text-[clamp(2.25rem,10vw,3rem)] leading-none font-bold tracking-[-0.03em]">
        {headline
          ? highlighted(headline).map((words, index) =>
              index % 2 ? (
                <em key={index} className="bright not-italic">
                  {words}
                </em>
              ) : (
                words
              ),
            )
          : name}
      </h1>
      {(pronunciation || pronunciation_audio) && (
        <p className="mt-2 text-sm text-muted">
          <Pronunciation text={pronunciation} audio={pronunciation_audio} />
        </p>
      )}
      <div className="mt-4 text-lg leading-[1.625]">
        <Prose>{profile.intro}</Prose>
      </div>
      <div className="mt-6 flex flex-wrap items-center gap-x-6 gap-y-4">
        {isLooking && (
          <Link href="/hire" className="button">
            Hire me
          </Link>
        )}
        <ul className="flex flex-wrap items-center gap-4">
          {links.map(({ label, url }) => (
            <li key={url}>
              <IconLink href={url} label={label}>
                <BrandIcon path={brandOf(url)} />
              </IconLink>
            </li>
          ))}
          <li>
            <IconLink href={`mailto:${profile.email}`} label="Email">
              <Icon name="email" className="size-[1.375rem]" />
            </IconLink>
          </li>
        </ul>
        {resume && (
          <a href={resume} className="link">
            Résumé
          </a>
        )}
      </div>
      {isLooking && <p className="mt-4 text-[0.9375rem] text-muted">{availabilityNote(profile)}.</p>}
    </section>
  );
}

function IconLink({ href, label, children }: { href: string; label: string; children: ReactNode }) {
  return (
    <a
      href={href}
      aria-label={label}
      title={label}
      className="-m-2 grid place-items-center rounded-full p-2 text-muted transition-colors hover:text-ink"
    >
      {children}
    </a>
  );
}
