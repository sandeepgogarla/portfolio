"use client";

import Link from "next/link";
import { type CSSProperties, type PointerEvent, useEffect, useState } from "react";

import { formatDayAndMonth } from "@/lib/format";
import {
  type Day,
  dayFromNumber,
  dayOfYear,
  daysElapsed,
  daysIn,
  elapsedScript,
  hueOf,
} from "@/lib/year";

import { InlineScript } from "./inline-script";
import { Standing, useToday } from "./standing";

/** A day on which something happened, and what. */
export type Mark = { day: Day; titles: string[] };

const HEIGHT = 28;
const QUIET = 7;
const MONTH = 13;

const tick = (number: number, length: number) => `M${number - 0.5} 0V${length}`;

const monthStarts = (year: number) =>
  Array.from({ length: 12 }, (_, month) => dayOfYear(`${year}-${String(month + 1).padStart(2, "0")}-01`));

function dayTicks(year: number) {
  const months = new Set(monthStarts(year));
  return Array.from({ length: daysIn(year) }, (_, index) =>
    tick(index + 1, months.has(index + 1) ? MONTH : QUIET),
  ).join("");
}

function weekTicks(year: number) {
  const months = new Set(monthStarts(year).map((number) => Math.round((number - 1) / 7)));
  return Array.from({ length: 53 }, (_, week) =>
    tick(week * 7 + 1, months.has(week) ? MONTH : QUIET),
  ).join("");
}

/** The top edge of every page: the whole year, one tick for each day. */
export function Ruler({ year, marks }: { year: number; marks: Mark[] }) {
  const days = daysIn(year);
  const today = useToday();
  const [pointed, setPointed] = useState<number | null>(null);

  useEffect(() => {
    if (!today) return;
    const { style } = document.documentElement;
    style.setProperty("--hue", String(hueOf(today)));
    style.setProperty("--elapsed", String(daysElapsed(year, today) / days));
  }, [today, year, days]);

  function point(event: PointerEvent<HTMLElement>) {
    if (event.pointerType !== "mouse") return;
    const { left, width } = event.currentTarget.getBoundingClientRect();
    const number = Math.ceil(((event.clientX - left) / width) * days);
    setPointed(Math.min(Math.max(number, 1), days));
  }

  const day = pointed === null ? null : dayFromNumber(year, pointed);
  const titles = marks.find((mark) => mark.day === day)?.titles;

  return (
    <>
      <InlineScript>{elapsedScript(year)}</InlineScript>
      <Link
        href={`/${year}`}
        prefetch
        className="ruler"
        style={pointed === null ? undefined : ({ "--at": (pointed - 0.5) / days } as CSSProperties)}
        onPointerMove={point}
        onPointerLeave={() => setPointed(null)}
      >
        <svg viewBox={`0 0 ${days} ${HEIGHT}`} preserveAspectRatio="none" aria-hidden="true">
          <defs>
            <path id="ruler-days" d={dayTicks(year)} vectorEffect="non-scaling-stroke" />
            <path id="ruler-weeks" d={weekTicks(year)} vectorEffect="non-scaling-stroke" />
          </defs>
          <g className="stroke-faint">
            <use href="#ruler-days" className="ruler-days" />
            <use href="#ruler-weeks" className="ruler-weeks" />
          </g>
        </svg>
        <svg
          className="ruler-past"
          viewBox={`0 0 ${days} ${HEIGHT}`}
          preserveAspectRatio="none"
          aria-hidden="true"
        >
          <linearGradient id="ruler-colors" gradientUnits="userSpaceOnUse" x1="0" x2={days}>
            {monthStarts(year).map((number) => (
              <stop
                key={number}
                className="day-stop"
                offset={(number - 0.5) / days}
                style={{ "--day-hue": hueOf(dayFromNumber(year, number)) } as CSSProperties}
              />
            ))}
          </linearGradient>
          <g stroke="url(#ruler-colors)">
            <use href="#ruler-days" className="ruler-days" />
            <use href="#ruler-weeks" className="ruler-weeks" />
          </g>
          {marks.map((mark) => (
            <path
              key={mark.day}
              className="day-color"
              style={{ "--day-hue": hueOf(mark.day) } as CSSProperties}
              d={tick(dayOfYear(mark.day), Math.min(18 + 3 * mark.titles.length, HEIGHT))}
              stroke="currentColor"
              strokeWidth="2.5"
              vectorEffect="non-scaling-stroke"
            />
          ))}
        </svg>
        <span className="ruler-pointer" />
        <span className="ruler-caption">
          {day ? (
            <>
              {formatDayAndMonth(day)}
              {titles && <span className="text-muted">{`. ${titles.join(", ")}`}</span>}
            </>
          ) : (
            <Standing year={year} />
          )}
          <span className="sr-only">{`. See ${year}`}</span>
        </span>
      </Link>
    </>
  );
}
