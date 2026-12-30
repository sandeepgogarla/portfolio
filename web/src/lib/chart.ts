import type { Day } from "./year.ts";

export type Point = { day: Day; value: number };

/** Three to five round numbers that enclose every value: 0, 500, 1,000. */
export function niceTicks(values: number[]): number[] {
  const low = Math.min(...values);
  const high = Math.max(...values);
  const range = high - low || Math.abs(high) || 1;
  const rough = range / 3;
  const power = 10 ** Math.floor(Math.log10(rough));
  const step = [1, 2, 2.5, 5, 10].map((factor) => factor * power).find((size) => size >= rough)!;
  const first = Math.floor(low / step);
  // A flat line sits in the middle, not on an edge.
  const last = Math.max(Math.ceil(high / step), first + 2);
  // Whole steps are added up as integers, so 0.1 + 0.2 never shows up on an axis.
  return Array.from({ length: last - first + 1 }, (_, index) =>
    Number(((first + index) * step).toPrecision(12)),
  );
}

const time = (day: Day) => Date.parse(day);

/** Where each point goes, from 0 to 1: left to right, and bottom to top. */
export function placePoints(points: Point[], ticks: number[]) {
  const start = time(points[0]!.day);
  const length = time(points.at(-1)!.day) - start || 1;
  const bottom = ticks[0]!;
  const height = ticks.at(-1)! - bottom;
  return points.map(({ day, value }) => ({
    x: (time(day) - start) / length,
    y: (value - bottom) / height,
  }));
}
