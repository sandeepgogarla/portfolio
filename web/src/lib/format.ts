import type { Day } from "./year.ts";

const dateFormat = (options: Intl.DateTimeFormatOptions) =>
  new Intl.DateTimeFormat("en-GB", { timeZone: "UTC", ...options });

const longDate = dateFormat({ day: "numeric", month: "long", year: "numeric" });
const monthAndYear = dateFormat({ month: "short", year: "numeric" });
const dayAndMonth = dateFormat({ day: "numeric", month: "long" });
const month = dateFormat({ month: "long" });
const number = new Intl.NumberFormat("en-US", { maximumFractionDigits: 2 });
const cents = new Intl.NumberFormat("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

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
  // Something in front of a number is a currency, and nobody writes $12.5.
  const format = prefix && !Number.isInteger(value) ? cents : number;
  return `${sign}${prefix}${format.format(Math.abs(value))}${space}${suffix}`;
}

/** "3 posts", "1 post" */
export const plural = (count: number, one: string, many = `${one}s`) =>
  `${formatNumber(count)} ${count === 1 ? one : many}`;

/** "design, code and hosting" */
export const inWords = (items: string[]) =>
  new Intl.ListFormat("en-GB", { type: "conjunction" }).format(items);

/** Text without its Markdown. */
export const plainText = (markdown: string) =>
  markdown
    .replace(/!?\[([^\]]*)\]\([^)]*\)/g, "$1")
    .replace(/[*_`]/g, "")
    .replace(/\s+/g, " ")
    .trim();

export const firstParagraph = (markdown: string) => plainText(markdown.trim().split(/\n\s*\n/)[0]!);

/** "I build *websites*." in parts. Every second one was between stars or underscores. */
export const highlighted = (text: string) => text.split(/[*_]([^*_]+)[*_]/);

/** "3 min read", for people who read 220 words a minute. */
export const readingTime = (text: string) =>
  `${Math.max(1, Math.round(text.trim().split(/\s+/).length / 220))} min read`;
