import "server-only";

import { readFile } from "node:fs/promises";
import { join } from "node:path";

import { ImageResponse } from "next/og";

import { hex } from "./color";
import { getSite } from "./content";
import { formatDate } from "./format";
import { type Day, dayFromNumber, dayOfYear, daysIn, hueOf, yearOf } from "./year";

const WIDTH = 1200;
const HEIGHT = 630;

const regular = await readFile(join(process.cwd(), "src/assets/Geist-Regular.ttf"));
const semiBold = await readFile(join(process.cwd(), "src/assets/Geist-SemiBold.ttf"));

const place = (day: Day) => ((dayOfYear(day) - 0.5) / daysIn(yearOf(day))) * WIDTH;

/** The year along the top edge, like on the site, with the light falling from one day. */
function background(year: number, from: Day, marks: Set<Day>) {
  const ticks = Array.from({ length: daysIn(year) }, (_, index) => {
    const day = dayFromNumber(year, index + 1);
    const isMark = marks.has(day);
    const length = isMark ? 72 : day.endsWith("-01") ? 44 : 26;
    const color = isMark ? hex(0.6, 0.15, hueOf(day)) : hex(0.72, 0.11, hueOf(day));
    return `<path d="M${place(day)} 0V${length}" stroke="${color}" stroke-width="${isMark ? 6 : 1.5}"/>`;
  });
  const wash = hex(0.92, 0.07, hueOf(from));
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${WIDTH}" height="${HEIGHT}">
    <radialGradient id="glow" gradientUnits="userSpaceOnUse" cx="0" cy="0" r="1"
      gradientTransform="translate(${place(from)} -130) scale(1000 560)">
      <stop stop-color="${wash}"/><stop offset="1" stop-color="${wash}" stop-opacity="0"/>
    </radialGradient>
    <rect width="${WIDTH}" height="${HEIGHT}" fill="#fff"/>
    <rect width="${WIDTH}" height="${HEIGHT}" fill="url(#glow)"/>
    ${ticks.join("")}
  </svg>`;
  return `data:image/svg+xml;base64,${Buffer.from(svg).toString("base64")}`;
}

/** What people see when somebody shares a link. */
export async function socialImage({
  title,
  text,
  day,
  marks = [],
}: {
  title: string;
  text: string;
  /** The day this came out. The picture then points at it. */
  day?: Day | null;
  /** Days on which something happened. */
  marks?: Day[];
}) {
  const { profile } = await getSite();
  const year = day ? yearOf(day) : profile.focus_year;
  const from = day ?? `${year}-01-01`;
  const ink = hex(0.22, 0.015, hueOf(from));
  const muted = hex(0.49, 0.015, hueOf(from));
  const isLate = place(from) > WIDTH / 2;

  return new ImageResponse(
    <div
      style={{
        display: "flex",
        flexDirection: "column",
        justifyContent: "space-between",
        width: "100%",
        height: "100%",
        padding: "210px 80px 68px",
        color: ink,
        fontFamily: "Geist",
      }}
    >
      {/* eslint-disable-next-line @next/next/no-img-element, jsx-a11y/alt-text */}
      <img
        src={background(year, from, new Set(marks))}
        width={WIDTH}
        height={HEIGHT}
        style={{ position: "absolute", top: 0, left: 0 }}
      />
      {day && (
        <div style={{ position: "absolute", top: 0, left: place(day) - 3, width: 6, height: 104, background: ink }} />
      )}
      {day && (
        <div
          style={{
            position: "absolute",
            top: 66,
            ...(isLate ? { right: WIDTH - place(day) + 18 } : { left: place(day) + 18 }),
            fontSize: 30,
          }}
        >
          {formatDate(day)}
        </div>
      )}
      <div style={{ display: "flex", flexDirection: "column" }}>
        <div
          style={{
            display: "block",
            lineClamp: 2,
            fontSize: title.length > 24 ? 84 : 124,
            fontWeight: 600,
            letterSpacing: "-0.035em",
            lineHeight: 1.04,
          }}
        >
          {title}
        </div>
        <div
          style={{ display: "block", lineClamp: 2, marginTop: 26, color: muted, fontSize: 38, lineHeight: 1.35 }}
        >
          {text}
        </div>
      </div>
      {title !== profile.name && <div style={{ fontSize: 34, fontWeight: 600 }}>{profile.name}</div>}
    </div>,
    {
      width: WIDTH,
      height: HEIGHT,
      fonts: [
        { name: "Geist", data: regular, weight: 400 },
        { name: "Geist", data: semiBold, weight: 600 },
      ],
    },
  );
}
