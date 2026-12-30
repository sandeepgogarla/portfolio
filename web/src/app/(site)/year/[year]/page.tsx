import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";

import { Goals } from "@/components/goals";
import { GrowthChart } from "@/components/growth-chart";
import { Log } from "@/components/log";
import { Section } from "@/components/section";
import { getSite, getYear, type YearReport } from "@/lib/content";
import { inWords, plural } from "@/lib/format";
import { describe } from "@/lib/metadata";

// Visitors see /2027. next.config.ts sends that here.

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
      <h1 className="-ml-[0.04em] text-[clamp(2.75rem,12vw,4.25rem)] leading-[0.95] font-semibold tracking-[-0.05em]">
        {year}
      </h1>
      <p className="mt-4 text-muted">{summary(report)}</p>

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
              <Link href={`/${other}`} className="link text-ink">
                {other}
              </Link>
            </span>
          ))}
        </p>
      )}
    </>
  );
}

/** "2 products and 5 posts so far." */
function summary({ counts }: YearReport) {
  const parts = [
    counts.products && plural(counts.products, "product"),
    counts.clients && plural(counts.clients, "client project"),
    counts.projects && plural(counts.projects, "side project"),
    counts.writing && plural(counts.writing, "post"),
  ].filter((part) => part !== 0);
  return parts.length > 0 ? `${inWords(parts)}.` : "What I plan to make, and what I made.";
}
