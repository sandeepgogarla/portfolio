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

// The year as a grid: a column for each week, from Monday at the top to Sunday at the bottom.

/** How many squares of the first column belong to the year before. */
const missing = (year: number) => (new Date(Date.UTC(year, 0, 1)).getUTCDay() + 6) % 7;

export const weeksIn = (year: number) => Math.ceil((missing(year) + daysIn(year)) / 7);

function placeOfNumber(year: number, number: number) {
  const index = missing(year) + number - 1;
  return { week: Math.floor(index / 7), weekday: ((index % 7) + 7) % 7 };
}

export const placeOf = (day: Day) => placeOfNumber(yearOf(day), dayOfYear(day));

/** The day in a square of the grid, if there is one. */
export function dayAt(year: number, week: number, weekday: number): Day | null {
  const number = week * 7 + weekday - missing(year) + 1;
  return number >= 1 && number <= daysIn(year) ? dayFromNumber(year, number) : null;
}

/** How many days of the year have started. 0 before it begins, and all of them once it is over. */
export function daysElapsed(year: number, today: Day) {
  const number = (utc(today) - Date.UTC(year, 0, 1)) / DAY + 1;
  return Math.min(Math.max(number, 0), daysIn(year));
}

/** How far the year is, for CSS: the share that has passed, and the last square that has started. */
export function clock(year: number, today: Day) {
  const elapsed = daysElapsed(year, today);
  const { week, weekday } = placeOfNumber(year, elapsed);
  return { "--elapsed": elapsed / daysIn(year), "--week": week, "--weekday": weekday };
}

/** Where the year stands, in words. */
export function standing(year: number, today: Day): string {
  if (yearOf(today) > year) return `${year} is over`;
  if (yearOf(today) === year) return `Day ${dayOfYear(today)} of ${daysIn(year)}`;
  const left = (Date.UTC(year, 0, 1) - utc(today)) / DAY;
  return left === 1 ? `${year} starts tomorrow` : `${year} starts in ${left} days`;
}

// The scripts below run in the page before anything is drawn, so nobody sees the wrong theme or date
// flash by. They repeat the sums above in plain JavaScript, and year.test.ts checks that both always
// agree.

export const themeScript = `(() => {
  try {
    const theme = localStorage.getItem("theme");
    if (theme === "light" || theme === "dark") document.documentElement.dataset.theme = theme;
  } catch {}
})()`;

/** `number` is 1 on 1 January of `year`, 0 on the day before, and so on. */
const numberOfToday = (year: number) => `
  const now = new Date();
  const today = Date.UTC(now.getFullYear(), now.getMonth(), now.getDate());
  const number = (today - ${Date.UTC(year, 0, 1)}) / ${DAY} + 1;`;

/** Gives the values of clock() to the element that this script is in. */
export const clockScript = (year: number) => `(() => {${numberOfToday(year)}
  const elapsed = Math.min(Math.max(number, 0), ${daysIn(year)});
  const index = ${missing(year)} + elapsed - 1;
  const { style } = document.currentScript.parentElement;
  style.setProperty("--elapsed", elapsed / ${daysIn(year)});
  style.setProperty("--week", Math.floor(index / 7));
  style.setProperty("--weekday", (index + 7) % 7);
})()`;

export const standingScript = (year: number, id: string) => `(() => {${numberOfToday(year)}
  document.getElementById(${JSON.stringify(id)}).textContent =
    number > ${daysIn(year)} ? "${year} is over"
    : number > 0 ? "Day " + number + " of ${daysIn(year)}"
    : number === 0 ? "${year} starts tomorrow"
    : "${year} starts in " + (1 - number) + " days";
})()`;
