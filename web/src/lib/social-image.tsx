import "server-only";

import { readFile } from "node:fs/promises";
import { join } from "node:path";

import { ImageResponse } from "next/og";

import { accents } from "./accents";
import { hex } from "./color";
import { getSite } from "./content";
import { highlighted } from "./format";
import { type Day, dayFromNumber, daysIn, placeOf, weeksIn, yearOf } from "./year";

const font = (weight: string) => readFile(join(process.cwd(), `src/assets/HankenGrotesk-${weight}.ttf`));
const [medium, bold] = await Promise.all([font("Medium"), font("Bold")]);

const fonts = [
  { name: "Hanken Grotesk", data: medium, weight: 500 as const },
  { name: "Hanken Grotesk", data: bold, weight: 700 as const },
];

export const size = { width: 1200, height: 630 };
const PADDING = 68;

// The same colours as in globals.css, for something that does not know CSS.
const paper = hex(0.988, 0.003, 107);
const ink = hex(0.21, 0.012, 264);
const muted = hex(0.53, 0.02, 264);
const empty = hex(0.905, 0.004, 107);

/** The year as a grid, like on the site. */
function grid(year: number, days: Set<Day>, color: string) {
  const squares = Array.from({ length: daysIn(year) }, (_, index) => {
    const day = dayFromNumber(year, index + 1);
    const { week, weekday } = placeOf(day);
    const fill = days.has(day) ? color : empty;
    return `<rect x="${week}" y="${weekday}" width="0.78" height="0.78" rx="0.2" fill="${fill}"/>`;
  });
  const view = `0 0 ${weeksIn(year) - 0.22} 6.78`;
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${view}">${squares.join("")}</svg>`;
  return `data:image/svg+xml;base64,${Buffer.from(svg).toString("base64")}`;
}

/** What people see when somebody shares a link. Words between stars in the title are in colour. */
export async function socialImage({
  title,
  text,
  year,
  days = [],
}: {
  title: string;
  text: string;
  year?: number;
  /** Days on which something happened. */
  days?: Day[];
}) {
  const { profile } = await getSite();
  const { hue, chroma } = accents[profile.accent];
  const shownYear = year ?? profile.focus_year;
  const width = size.width - 2 * PADDING;
  const fontSize = title.length > 90 ? 54 : title.length > 48 ? 66 : title.length > 18 ? 88 : 120;

  return new ImageResponse(
    <div
      style={{
        display: "flex",
        flexDirection: "column",
        justifyContent: "space-between",
        width: "100%",
        height: "100%",
        padding: PADDING,
        background: paper,
        color: ink,
        fontFamily: "Hanken Grotesk",
        fontWeight: 500,
      }}
    >
      <div style={{ display: "flex", flexDirection: "column" }}>
        <div style={{ color: muted, fontSize: 34 }}>{profile.name}</div>
        <div
          style={{
            display: "flex",
            flexWrap: "wrap",
            columnGap: "0.24em",
            marginTop: 14,
            fontSize,
            fontWeight: 700,
            letterSpacing: "-0.03em",
            lineHeight: 1.06,
          }}
        >
          {wordsOf(title).map((parts, index) => (
            <div key={index} style={{ display: "flex" }}>
              {parts.map(({ text, isBright }, index) => (
                <div key={index} style={{ color: isBright ? hex(0.56, chroma, hue) : ink }}>
                  {text}
                </div>
              ))}
            </div>
          ))}
        </div>
        <div
          style={{
            display: "block",
            lineClamp: title.length > 48 ? 1 : 2,
            marginTop: 20,
            color: muted,
            fontSize: 34,
            lineHeight: 1.35,
          }}
        >
          {text}
        </div>
      </div>
      {/* eslint-disable-next-line @next/next/no-img-element, jsx-a11y/alt-text */}
      <img
        src={grid(shownYear, new Set(days), hex(0.56, chroma, hue))}
        width={width}
        height={(width * 6.78) / (weeksIn(shownYear) - 0.22)}
      />
    </div>,
    { ...size, fonts },
  );
}

/** The words of a title, so that they can wrap. A word has parts if only some of it is in colour. */
function wordsOf(title: string) {
  const words: { text: string; isBright: boolean }[][] = [[]];
  for (const [index, part] of highlighted(title).entries()) {
    for (const [position, text] of part.split(/\s+/).entries()) {
      if (position > 0) words.push([]);
      if (text) words.at(-1)!.push({ text, isBright: index % 2 === 1 });
    }
  }
  return words.filter((word) => word.length > 0);
}

/** The first letter of your name, in the colour of the site. */
export async function letterIcon({ side, round }: { side: number; round: boolean }) {
  const { profile } = await getSite();
  const { hue, chroma } = accents[profile.accent];
  return new ImageResponse(
    <div
      style={{
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        width: "100%",
        height: "100%",
        borderRadius: round ? side * 0.24 : 0,
        background: hex(0.52, chroma, hue),
        color: "#fff",
        fontFamily: "Hanken Grotesk",
        fontSize: side * 0.68,
        fontWeight: 700,
      }}
    >
      {[...profile.name][0]?.toUpperCase()}
    </div>,
    { width: side, height: side, fonts },
  );
}

/** The year and the day a page belongs to. */
export const at = (day: Day | null | undefined) => (day ? { year: yearOf(day), days: [day] } : {});
