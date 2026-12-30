// Everything that depends on which day of the year it is. The pages are static, so none of this runs
// on the server at a time that matters: a visitor's browser decides what "today" is.

const DAY = 86_400_000;

/** A calendar date, written as 2027-01-31. */
export type Day = string;

const utc = (day: Day) => Date.parse(`${day}T00:00:00Z`);

export const yearOf = (day: Day) => Number(day.slice(0, 4));

export const daysIn = (year: number) => (Date.UTC(year + 1, 0, 1) - Date.UTC(year, 0, 1)) / DAY;

/** 1 on 1 January. */
export const dayOfYear = (day: Day) => (utc(day) - Date.UTC(yearOf(day), 0, 1)) / DAY + 1;

export const dayFromNumber = (year: number, number: number): Day =>
  new Date(Date.UTC(year, 0, number)).toISOString().slice(0, 10);

/** The date on the wall, wherever this runs. */
export function localDay(now: Date): Day {
  const two = (value: number) => String(value).padStart(2, "0");
  return `${now.getFullYear()}-${two(now.getMonth() + 1)}-${two(now.getDate())}`;
}

/**
 * The colour of a day. The year goes once around the colour wheel: blue in January, green in April,
 * yellow in July, red in October and back to blue.
 */
export const hueOf = (day: Day) =>
  Math.round((610 - (360 * (dayOfYear(day) - 1)) / daysIn(yearOf(day))) % 360);

/** How many days of the year have started. 0 before it begins, and all of them once it is over. */
export function daysElapsed(year: number, today: Day) {
  const number = (utc(today) - Date.UTC(year, 0, 1)) / DAY + 1;
  return Math.min(Math.max(number, 0), daysIn(year));
}

/** Where the year stands, in words. */
export function standing(year: number, today: Day): string {
  if (yearOf(today) > year) return `${year} is over`;
  if (yearOf(today) === year) return `Day ${dayOfYear(today)} of ${daysIn(year)}`;
  const left = (Date.UTC(year, 0, 1) - utc(today)) / DAY;
  return left === 1 ? `${year} starts tomorrow` : `${year} starts in ${left} days`;
}

// The scripts below run in the page before anything is drawn, so nobody sees the wrong colour, theme or
// date flash by. They repeat the sums above in plain JavaScript, and year.test.ts checks that both
// always agree.

export const themeScript = `(() => {
  const root = document.documentElement;
  const now = new Date();
  const year = now.getFullYear();
  const start = Date.UTC(year, 0, 1);
  const passed = Date.UTC(year, now.getMonth(), now.getDate()) - start;
  const turn = passed / (Date.UTC(year + 1, 0, 1) - start);
  root.style.setProperty("--hue", Math.round((610 - 360 * turn) % 360));
  try {
    const theme = localStorage.getItem("theme");
    if (theme === "light" || theme === "dark") root.dataset.theme = theme;
  } catch {}
})()`;

/** `number` is 1 on 1 January of `year`, 0 on the day before, and so on. */
const numberOfToday = (year: number) => `
  const now = new Date();
  const today = Date.UTC(now.getFullYear(), now.getMonth(), now.getDate());
  const number = (today - ${Date.UTC(year, 0, 1)}) / ${DAY} + 1;`;

export const elapsedScript = (year: number) => `(() => {${numberOfToday(year)}
  const elapsed = Math.min(Math.max(number, 0), ${daysIn(year)});
  document.documentElement.style.setProperty("--elapsed", elapsed / ${daysIn(year)});
})()`;

export const standingScript = (year: number, id: string) => `(() => {${numberOfToday(year)}
  document.getElementById(${JSON.stringify(id)}).textContent =
    number > ${daysIn(year)} ? "${year} is over"
    : number > 0 ? "Day " + number + " of ${daysIn(year)}"
    : number === 0 ? "${year} starts tomorrow"
    : "${year} starts in " + (1 - number) + " days";
})()`;
