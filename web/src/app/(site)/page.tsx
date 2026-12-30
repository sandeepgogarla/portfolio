import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";

import { Goals } from "@/components/goals";
import { JsonLd } from "@/components/json-ld";
import { PostList, WorkList } from "@/components/lists";
import { Pronunciation } from "@/components/pronunciation";
import { Prose } from "@/components/prose";
import { Section } from "@/components/section";
import { availabilityNote } from "@/lib/availability";
import { getSite, getYear, type Profile } from "@/lib/content";
import { absolute, siteUrl } from "@/lib/site-url";

export const metadata: Metadata = { alternates: { canonical: "/" } };

const SHOWN = 5;

export default async function Home() {
  const { profile, links, work, posts } = await getSite();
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
      <Introduction profile={profile} />

      {work.length > 0 && (
        <Section title="Work" more={{ href: "/work", label: "All work" }}>
          <WorkList work={(featured.length > 0 ? featured : work).slice(0, SHOWN)} />
        </Section>
      )}
      {posts.length > 0 && (
        <Section title="Writing" more={{ href: "/writing", label: "All posts" }}>
          <PostList posts={posts.slice(0, SHOWN)} />
        </Section>
      )}
      {report && report.goals.length > 0 && (
        <Section
          title={`Goals for ${report.year}`}
          more={{ href: `/${report.year}`, label: `Follow ${report.year}` }}
        >
          <Goals goals={report.goals.slice(0, SHOWN)} />
        </Section>
      )}
    </>
  );
}

function Introduction({ profile }: { profile: Profile }) {
  const { name, handle, photo, role, location, pronunciation, pronunciation_audio, resume } = profile;
  const isLooking = profile.availability !== "closed";
  return (
    <section>
      {photo && (
        <Image
          src={photo}
          alt={`${name}, looking at you`}
          width={88}
          height={88}
          loading="eager"
          unoptimized={!photo.startsWith("/")}
          className="mb-6 size-22 rounded-full object-cover"
        />
      )}
      <h1 className="-ml-[0.04em] text-[clamp(2.75rem,12vw,4.25rem)] leading-[0.95] font-semibold tracking-[-0.05em]">
        {name}
      </h1>
      {(handle || pronunciation || pronunciation_audio) && (
        <p className="mt-4 flex flex-wrap gap-x-4 text-muted">
          {handle && <span>{handle}</span>}
          {(pronunciation || pronunciation_audio) && (
            <span>
              <Pronunciation text={pronunciation} audio={pronunciation_audio} />
            </span>
          )}
        </p>
      )}
      <p className="mt-8 font-medium">
        {role}
        {location && ` in ${location}`}
      </p>
      <div className="mt-2">
        <Prose>{profile.intro}</Prose>
      </div>
      <div className="mt-7 flex flex-wrap items-center gap-x-5 gap-y-3">
        {isLooking && (
          <Link href="/hire" className="button">
            Hire me
          </Link>
        )}
        <a href={`mailto:${profile.email}`} className="link">
          {profile.email}
        </a>
        {resume && (
          <a href={resume} className="link">
            Résumé
          </a>
        )}
      </div>
      {isLooking && <p className="mt-3 text-[0.9375rem] text-muted">{availabilityNote(profile)}.</p>}
    </section>
  );
}
