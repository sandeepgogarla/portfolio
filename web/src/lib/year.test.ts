import assert from "node:assert/strict";
import { test } from "node:test";
import { runInNewContext } from "node:vm";

import {
  dayFromNumber,
  dayOfYear,
  daysElapsed,
  daysIn,
  elapsedScript,
  hueOf,
  localDay,
  standing,
  standingScript,
  themeScript,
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
  runInNewContext(script, {
    Date: Clock,
    document: {
      documentElement: {
        dataset,
        style: { setProperty: (name: string, value: unknown) => styles.set(name, String(value)) },
      },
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
    assert.equal(runOn(day, themeScript).styles.get("--hue"), String(hueOf(day)), day);
    assert.equal(
      runOn(day, elapsedScript(YEAR)).styles.get("--elapsed"),
      String(daysElapsed(YEAR, day) / daysIn(YEAR)),
      day,
    );
    assert.equal(runOn(day, standingScript(YEAR, "caption")).caption, standing(YEAR, day), day);
  }
});

test("a chosen theme is used, and anything else in its place is ignored", () => {
  assert.equal(runOn("2027-01-01", themeScript, { theme: "dark" }).dataset.theme, "dark");
  assert.equal(runOn("2027-01-01", themeScript, { theme: "pink" }).dataset.theme, undefined);
  assert.equal(runOn("2027-01-01", themeScript, {}).dataset.theme, undefined);
  const blocked = runOn("2027-01-01", themeScript, null);
  assert.equal(blocked.styles.get("--hue"), "250");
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

test("the colour goes once around the wheel, in small steps", () => {
  assert.equal(hueOf("2027-01-01"), 250);
  for (const [index, day] of everyDay.entries()) {
    const next = everyDay[index + 1];
    if (!next) break;
    const step = (hueOf(day) - hueOf(next) + 360) % 360;
    assert.ok(step <= 2, `${day} to ${next} jumps by ${step}`);
  }
});

test("numbers and dates turn into each other", () => {
  for (const day of everyDay) assert.equal(dayFromNumber(yearOf(day), dayOfYear(day)), day);
  assert.equal(localDay(new Date(2027, 0, 5, 23, 59)), "2027-01-05");
});
