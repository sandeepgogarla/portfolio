"use client";

import { type CSSProperties, type PointerEvent, type ReactNode, useState } from "react";

import type { YearReport } from "@/lib/content";
import { formatDayAndMonth } from "@/lib/format";
import { eventVerbs } from "@/lib/labels";
import {
  clock,
  clockScript,
  type Day,
  dayAt,
  dayFromNumber,
  daysIn,
  placeOf,
  weeksIn,
  yearOf,
} from "@/lib/year";

import { InlineScript } from "./inline-script";
import { Standing, useToday } from "./standing";

type Event = YearReport["events"][number];

/** Tells everything inside it how far the year is, before anything is drawn. */
export function YearClock({ year, children }: { year: number; children: ReactNode }) {
  const today = useToday();
  return (
    <div style={today ? (clock(year, today) as CSSProperties) : undefined} suppressHydrationWarning>
      <InlineScript>{clockScript(year)}</InlineScript>
      {children}
    </div>
  );
}

/** On a phone the year is cut in two, so that the squares do not get too small. */
const HALF = 27;
const MOST = 3;
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

/**
 * The year as a grid, one square for each day. It has colour where something happened, and the line below
 * says what. The note is what that line says after "Day 43 of 365".
 */
export function YearGrid({ year, events, note }: { year: number; events: Event[]; note?: string }) {
  const today = useToday();
  const [pointed, setPointed] = useState<Day | null>(null);

  const news = new Map<Day, string[]>();
  for (const { day, kind, title } of events) news.set(day, [...(news.get(day) ?? []), eventVerbs[kind] + title]);

  const weeks = weeksIn(year);
  const columns = (from: number) => Math.min(weeks - from, HALF);
  const days = Array.from({ length: daysIn(year) }, (_, index) => dayFromNumber(year, index + 1));

  function under(event: PointerEvent<SVGSVGElement>, from: number) {
    const { left, top, width, height } = event.currentTarget.getBoundingClientRect();
    const week = Math.floor(((event.clientX - left) / width) * columns(from)) + from;
    return dayAt(year, week, Math.floor(((event.clientY - top) / height) * 7));
  }

  return (
    <figure>
      <div className="card p-4 sm:p-5">
        <div className="year" aria-hidden="true">
          {[0, HALF].map((from) => (
            <div
              key={from}
              className="year-half"
              style={{ "--from": from, "--weeks": columns(from) } as CSSProperties}
            >
              {MONTHS.map((name, month) => {
                const { week } = placeOf(`${year}-${String(month + 1).padStart(2, "0")}-01`);
                const left = (week - from) / columns(from);
                return left >= 0 && left < 1 && <span key={name} style={{ left: `${left * 100}%` }}>{name}</span>;
              })}
              <svg
                viewBox={`-0.11 -0.11 ${columns(from)} 7`}
                className="touch-pan-y"
                onPointerMove={(event) => setPointed(under(event, from))}
                onPointerDown={(event) => setPointed(under(event, from))}
                // A finger leaves as soon as it is lifted. What it chose then stays, to be read.
                onPointerLeave={(event) => event.pointerType === "mouse" && setPointed(null)}
              >
                {days.map((day) => {
                  const { week, weekday } = placeOf(day);
                  if (week < from || week >= from + HALF) return null;
                  const amount = Math.min(news.get(day)?.length ?? 0, MOST);
                  return (
                    <rect
                      key={day}
                      className="day"
                      x={week - from}
                      y={weekday}
                      data-amount={amount || undefined}
                    />
                  );
                })}
                {[pointed, today].map((day, index) => {
                  if (!day || yearOf(day) !== year) return null;
                  const { week, weekday } = placeOf(day);
                  return <rect key={index} className="today" x={week - from + 0.065} y={weekday + 0.065} />;
                })}
              </svg>
            </div>
          ))}
        </div>
      </div>
      <figcaption className="mt-3 text-sm text-muted">
        {pointed ? (
          <>
            {formatDayAndMonth(pointed)}
            {news.has(pointed) && ": "}
            <span className="text-ink">{news.get(pointed)?.join(" · ")}</span>
          </>
        ) : (
          <>
            <Standing year={year} />
            {note && `. ${note}`}
          </>
        )}
      </figcaption>
    </figure>
  );
}
