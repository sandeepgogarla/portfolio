import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";

import { Goals } from "@/components/goals";
import { GrowthChart } from "@/components/growth-chart";
import { Log } from "@/components/log";
import { Section } from "@/components/section";
import { YearClock, YearGrid } from "@/components/year-grid";
import { getSite, getYear } from "@/lib/content";
import { describe } from "@/lib/metadata";
import { summarize } from "@/lib/summary";

// Visitors see /2027. next.config.ts sends that here.

/** Links load these pages ahead. One that nobody opened before is made first, so an unknown address is a real 404. */
export const instant = false;

export async function generateStaticParams() {
  const { years } = await getSite();
  return years.map((year) => ({ year: String(year) }));
}

export async function generateMetadata({ params }: PageProps<"/year/[year]">): Promise<Metadata> {
  const { year } = await params;
  const { profile } = await getSite();
  return describe({
    title: year,
    description: `What ${profile.name} is making in ${year}: goals, numbers and what happened when.`,
    path: `/${year}`,
  });
}

export default async function YearPage({ params }: PageProps<"/year/[year]">) {
  const year = Number((await params).year);
  const report = await getYear(year);
  if (!report) notFound();
  const { profile, years } = await getSite();
  const isCurrent = year === profile.focus_year;
  const charts = report.metrics.filter((metric) => metric.points.length > 1);
  const others = years.filter((other) => other !== year);

  return (
    <>
      <h1 className="text-5xl leading-none font-bold tracking-[-0.03em]">{year}</h1>
      <p className="mt-3 text-muted">{summarize(report)}</p>

      <YearClock year={year}>
        <div className="mt-8">
          <YearGrid year={year} events={report.events} />
        </div>
        {report.goals.length > 0 && (
          <Section title="Goals">
            <Goals goals={report.goals} pace={isCurrent} />
            {isCurrent && (
              <p className="mt-6 text-sm text-muted">
                The mark below each row moves with the calendar. A row that is filled up to its mark is on time.
              </p>
            )}
          </Section>
        )}
      </YearClock>

      {charts.length > 0 && (
        <Section title="Growth">
          <div className="grid gap-12">
            {charts.map((metric) => (
              <GrowthChart key={metric.slug} metric={metric} />
            ))}
          </div>
        </Section>
      )}

      <Section title="Log">
        {report.events.length > 0 ? (
          <Log events={report.events} />
        ) : (
          <p className="text-muted">Nothing here yet. The first thing to ship in {year} starts this list.</p>
        )}
      </Section>

      {others.length > 0 && (
        <p className="mt-16 border-t border-faint pt-6 text-muted">
          Other years:{" "}
          {others.map((other, index) => (
            <span key={other}>
              {index > 0 && ", "}
              <Link href={`/${other}`} prefetch className="link text-ink">
                {other}
              </Link>
            </span>
          ))}
        </p>
      )}
    </>
  );
}
