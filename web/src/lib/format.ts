import type { Day } from "./year.ts";

const dateFormat = (options: Intl.DateTimeFormatOptions) =>
  new Intl.DateTimeFormat("en-GB", { timeZone: "UTC", ...options });

const longDate = dateFormat({ day: "numeric", month: "long", year: "numeric" });
const monthAndYear = dateFormat({ month: "short", year: "numeric" });
const dayAndMonth = dateFormat({ day: "numeric", month: "long" });
const month = dateFormat({ month: "long" });
const number = new Intl.NumberFormat("en-US", { maximumFractionDigits: 2 });

const at = (day: Day) => new Date(`${day}T00:00:00Z`);

/** 31 January 2027 */
export const formatDate = (day: Day) => longDate.format(at(day));

/** Jan 2027 */
export const formatMonthAndYear = (day: Day) => monthAndYear.format(at(day));

/** 31 January */
export const formatDayAndMonth = (day: Day) => dayAndMonth.format(at(day));

/** January */
export const formatMonth = (day: Day) => month.format(at(day));

export const formatNumber = (value: number) => number.format(value);

type Affixes = { prefix: string; suffix: string };

/** "$1,200", "12%", "120 stars": words after a number need a space, signs and single letters do not. */
export function formatAmount(value: number, { prefix, suffix }: Affixes) {
  const space = /^\p{Letter}{2,}/u.test(suffix) ? " " : "";
  const sign = value < 0 ? "-" : "";
  return `${sign}${prefix}${formatNumber(Math.abs(value))}${space}${suffix}`;
}

/** "3 posts", "1 post" */
export const plural = (count: number, one: string, many = `${one}s`) =>
  `${formatNumber(count)} ${count === 1 ? one : many}`;

/** "design, code and hosting" */
export const inWords = (items: string[]) =>
  new Intl.ListFormat("en-GB", { type: "conjunction" }).format(items);
