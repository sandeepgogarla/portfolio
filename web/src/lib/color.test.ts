import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";

import { hex, lightOf } from "./color.ts";

const css = readFileSync(new URL("../app/globals.css", import.meta.url), "utf8");

type Theme = "light" | "dark";
type Color = (hue: number, theme: Theme) => { chroma: number; light: number };

/** Finds "light-dark(oklch(...), oklch(...))" after a name and returns how much light it gives off. */
function read(name: string): Color {
  const one = String.raw`oklch\(([\d.]+) ([\d.]+) (var\(--[\w-]+\)|[\d.]+)\)`;
  const found = css.match(new RegExp(String.raw`${name}: light-dark\(${one}, ${one}\)`));
  assert.ok(found, `There is no ${name} in globals.css`);
  return (hue, theme) => {
    const [lightness, chroma, angle] = found.slice(theme === "light" ? 1 : 4);
    const [red, green, blue] = lightOf(
      Number(lightness),
      Number(chroma),
      angle!.startsWith("var") ? hue : Number(angle),
    );
    return { chroma: Number(chroma), light: 0.2126 * red! + 0.7152 * green! + 0.0722 * blue! };
  };
}

const [paper, ink, muted, faint, accent, wash, alarm] = [
  "paper",
  "ink",
  "muted",
  "faint",
  "accent",
  "wash",
  "alarm",
].map((name) => read(`--${name}`)) as [Color, Color, Color, Color, Color, Color, Color];

/** The lowest contrast of the year, by the formula in WCAG 2. */
function worst(front: Color, back: Color, theme: Theme) {
  const ratios = Array.from({ length: 360 }, (_, hue) => {
    const [low, high] = [front(hue, theme).light, back(hue, theme).light].sort((a, b) => a - b);
    return (high! + 0.05) / (low! + 0.05);
  });
  return Math.min(...ratios);
}

for (const theme of ["light", "dark"] as const) {
  test(`text is readable on every day of the year, ${theme}`, () => {
    const pairs = { ink, muted, accent, alarm };
    for (const [name, color] of Object.entries(pairs)) {
      const least = name === "ink" ? 7 : 4.5;
      const ratio = worst(color, paper, theme);
      assert.ok(ratio >= least, `${name} on paper has a contrast of ${ratio.toFixed(2)}`);
    }
    // The menu lies on the light that falls from the ruler. There, only lines have the accent colour.
    for (const [name, color] of Object.entries({ ink, muted, accent })) {
      const least = name === "accent" ? 3 : 4.5;
      const ratio = worst(color, wash, theme);
      assert.ok(ratio >= least, `${name} on the light has a contrast of ${ratio.toFixed(2)}`);
    }
  });

  test(`marks stand out on every day of the year, ${theme}`, () => {
    const ratio = worst(read("color"), paper, theme);
    assert.ok(ratio >= 3, `A day on the ruler has a contrast of ${ratio.toFixed(2)}`);
    assert.ok(worst(faint, paper, theme) > 1.25);
  });
}

test("colours for places that do not know oklch()", () => {
  assert.equal(hex(1, 0, 0), "#ffffff");
  assert.equal(hex(0, 0, 0), "#000000");
  assert.equal(hex(0.628, 0.2577, 29.23), "#ff0000");
  assert.equal(hex(0.452, 0.3132, 264.05), "#0000ff");
});
