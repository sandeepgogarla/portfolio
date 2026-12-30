import assert from "node:assert/strict";
import { test } from "node:test";
import { runInNewContext } from "node:vm";

import {
  clock,
  clockScript,
  dayAt,
  dayFromNumber,
  dayOfYear,
  daysElapsed,
  daysIn,
  localDay,
  placeOf,
  standing,
  standingScript,
  themeScript,
  weeksIn,
  yearOf,
} from "./year.ts";

const YEAR = 2027;

/** Every day from the year before to the year after the next leap year. */
const everyDay = [2026, 2027, 2028, 2029].flatMap((year) =>
  Array.from({ length: daysIn(year) }, (_, index) => dayFromNumber(year, index + 1)),
);

/** Runs a script the way a browser would on that day, and reports what it changed. */
function runOn(day: string, script: string, storage: Record<string, string> | null = {}) {
  const [year, month, date] = day.split("-").map(Number);
  const now = new Date(year!, month! - 1, date, 23, 59);
  class Clock extends Date {
    constructor() {
      super(now);
    }
  }
  const styles = new Map<string, string>();
  const dataset: Record<string, string> = {};
  const caption = { textContent: "" };
  const setProperty = (name: string, value: unknown) => styles.set(name, String(value));
  runInNewContext(script, {
    Date: Clock,
    document: {
      documentElement: { dataset },
      currentScript: { parentElement: { style: { setProperty } } },
      getElementById: (id: string) => (id === "caption" ? caption : null),
    },
    localStorage: {
      getItem: (key: string) => {
        if (!storage) throw new Error("Storage is blocked");
        return storage[key] ?? null;
      },
    },
  });
  return { styles, dataset, caption: caption.textContent };
}

test("the scripts in the page agree with the site on every day", () => {
  for (const day of everyDay) {
    const styles = Object.fromEntries(runOn(day, clockScript(YEAR)).styles);
    const expected = Object.entries(clock(YEAR, day)).map(([name, value]) => [name, String(value)]);
    assert.deepEqual(styles, Object.fromEntries(expected), day);
    assert.equal(runOn(day, standingScript(YEAR, "caption")).caption, standing(YEAR, day), day);
  }
});

test("a chosen theme is used, and anything else in its place is ignored", () => {
  assert.equal(runOn("2027-01-01", themeScript, { theme: "dark" }).dataset.theme, "dark");
  assert.equal(runOn("2027-01-01", themeScript, { theme: "pink" }).dataset.theme, undefined);
  assert.equal(runOn("2027-01-01", themeScript, {}).dataset.theme, undefined);
  assert.equal(runOn("2027-01-01", themeScript, null).dataset.theme, undefined); // and nothing breaks
});

test("the year in words", () => {
  assert.equal(standing(2027, "2026-12-30"), "2027 starts in 2 days");
  assert.equal(standing(2027, "2026-12-31"), "2027 starts tomorrow");
  assert.equal(standing(2027, "2027-01-01"), "Day 1 of 365");
  assert.equal(standing(2028, "2028-12-31"), "Day 366 of 366");
  assert.equal(standing(2027, "2028-01-01"), "2027 is over");
});

test("the elapsed days stay inside the year", () => {
  assert.equal(daysElapsed(2027, "2026-06-01"), 0);
  assert.equal(daysElapsed(2027, "2027-02-01"), 32);
  assert.equal(daysElapsed(2027, "2030-06-01"), 365);
});

test("every day has its own square in the grid, and weeks start on Monday", () => {
  assert.deepEqual(placeOf("2027-01-01"), { week: 0, weekday: 4 }); // a Friday
  assert.deepEqual(placeOf("2027-01-04"), { week: 1, weekday: 0 });
  for (const day of everyDay) {
    const { week, weekday } = placeOf(day);
    assert.ok(week >= 0 && week < weeksIn(yearOf(day)), day);
    assert.equal(dayAt(yearOf(day), week, weekday), day);
  }
  assert.equal(dayAt(2027, 0, 3), null); // still 2026
  assert.equal(dayAt(2027, 52, 5), null); // already 2028
  assert.equal(weeksIn(2040), 54); // a leap year that starts on a Sunday
});

test("the clock stops at the edges of the year", () => {
  assert.deepEqual(clock(2027, "2026-12-30"), { "--elapsed": 0, "--week": 0, "--weekday": 3 });
  assert.equal(dayAt(2027, 0, 3), null); // the square before 1 January, so no day has started
  // 2029 starts on a Monday, so there is no square before it.
  assert.deepEqual(clock(2029, "2028-06-01"), { "--elapsed": 0, "--week": -1, "--weekday": 6 });
  assert.deepEqual(clock(2027, "2030-01-01"), { "--elapsed": 1, "--week": 52, "--weekday": 4 });
});

test("numbers and dates turn into each other", () => {
  for (const day of everyDay) assert.equal(dayFromNumber(yearOf(day), dayOfYear(day)), day);
  assert.equal(localDay(new Date(2027, 0, 5, 23, 59)), "2027-01-05");
});
