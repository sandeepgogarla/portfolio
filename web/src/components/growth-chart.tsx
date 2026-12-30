"use client";

import { type PointerEvent, useState } from "react";

import { niceTicks, placePoints } from "@/lib/chart";
import type { YearReport } from "@/lib/content";
import { formatAmount, formatDate, formatDayAndMonth } from "@/lib/format";

type Metric = YearReport["metrics"][number];

/** One number over time. It needs at least two points to be a line. */
export function GrowthChart({ metric }: { metric: Metric }) {
  const { label, points } = metric;
  const [selected, setSelected] = useState<number | null>(null);

  const ticks = niceTicks(points.map((point) => point.value));
  const places = placePoints(points, ticks);
  const line = places.map(({ x, y }, index) => `${index ? "L" : "M"}${x * 100} ${100 - y * 100}`).join("");
  const last = points.length - 1;
  const first = points[0]!;
  const latest = points[last]!;
  const change = latest.value - first.value;

  function select(event: PointerEvent<HTMLElement>) {
    const { left, width } = event.currentTarget.getBoundingClientRect();
    const at = (event.clientX - left) / width;
    const distances = places.map(({ x }) => Math.abs(x - at));
    setSelected(distances.indexOf(Math.min(...distances)));
  }

  const shown = selected ?? last;
  const point = points[shown]!;
  const place = places[shown]!;

  return (
    <figure>
      <figcaption className="flex flex-wrap items-baseline justify-between gap-x-6">
        <span className="font-medium">{label}</span>
        <span className="text-muted">
          <span className="text-ink">{formatAmount(latest.value, metric)}</span>
          {`, ${change < 0 ? "" : "+"}${formatAmount(change, metric)} since ${formatDayAndMonth(first.day)}`}
        </span>
      </figcaption>

      <div className="mt-3 flex gap-3">
        <div
          className="relative h-36 grow touch-pan-y rounded-xs has-focus-visible:outline-2 has-focus-visible:outline-offset-8 has-focus-visible:outline-accent"
          onPointerMove={select}
          onPointerDown={select}
          onPointerLeave={() => setSelected(null)}
        >
          {/* Reads the points one by one with the arrow keys. */}
          <input
            type="range"
            className="sr-only"
            min={0}
            max={last}
            value={shown}
            onChange={(event) => setSelected(event.target.valueAsNumber)}
            onBlur={() => setSelected(null)}
            aria-label={`${label} over time`}
            aria-valuetext={`${formatAmount(point.value, metric)} on ${formatDate(point.day)}`}
          />
          <svg
            viewBox="0 0 100 100"
            preserveAspectRatio="none"
            className="absolute inset-0 size-full overflow-visible"
            aria-hidden="true"
          >
            {ticks.map((_, index) => {
              const y = (index / (ticks.length - 1)) * 100;
              return (
                <path key={y} d={`M0 ${y}H100`} vectorEffect="non-scaling-stroke" className="stroke-faint" />
              );
            })}
            {selected !== null && (
              <path d={`M${place.x * 100} 0V100`} vectorEffect="non-scaling-stroke" className="stroke-muted" />
            )}
            <path
              d={line}
              fill="none"
              strokeWidth="2"
              strokeLinejoin="round"
              strokeLinecap="round"
              vectorEffect="non-scaling-stroke"
              className="stroke-accent"
            />
          </svg>
          <span
            aria-hidden="true"
            className="absolute size-2 -translate-1/2 rounded-full bg-accent ring-2 ring-paper"
            style={{ left: `${place.x * 100}%`, top: `${100 - place.y * 100}%` }}
          />
          {selected !== null && (
            <span
              aria-hidden="true"
              className="pointer-events-none absolute bottom-full mb-2 whitespace-nowrap rounded-sm bg-ink px-2 py-0.5 text-sm text-paper"
              style={{ left: `${place.x * 100}%`, transform: `translateX(${place.x * -100}%)` }}
            >
              {`${formatAmount(point.value, metric)} on ${formatDayAndMonth(point.day)}`}
            </span>
          )}
        </div>
        <div aria-hidden="true" className="flex h-36 flex-col-reverse justify-between text-xs text-muted">
          {ticks.map((value) => (
            <span key={value} className="-my-2 leading-4">
              {formatAmount(value, metric)}
            </span>
          ))}
        </div>
      </div>

      <details className="mt-3 text-sm text-muted">
        <summary className="link w-fit cursor-pointer">Show {label.toLowerCase()} as a table</summary>
        <table className="mt-3 tabular-nums">
          <thead className="text-left">
            <tr>
              <th className="pr-8 font-medium">Day</th>
              <th className="font-medium">{label}</th>
            </tr>
          </thead>
          <tbody>
            {points.toReversed().map(({ day, value }) => (
              <tr key={day}>
                <td className="pr-8">{formatDate(day)}</td>
                <td className="text-ink">{formatAmount(value, metric)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </details>
    </figure>
  );
}
