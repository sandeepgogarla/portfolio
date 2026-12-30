import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";

import { type Accent, accents } from "./accents.ts";
import { hex, lightOf } from "./color.ts";

const css = readFileSync(new URL("../app/globals.css", import.meta.url), "utf8");

type Theme = "light" | "dark";
type Color = (accent: Accent, theme: Theme) => number;

/**
 * Finds "light-dark(oklch(...), oklch(...))" after a name in globals.css, and returns how much light it
 * gives off. Knows only what the file uses: numbers, the variables of the accent, min() and calc().
 */
function read(name: string): Color {
  const found = css.match(new RegExp(String.raw`${name}: light-dark\(\s*oklch\((.+)\),\s*oklch\((.+)\)\s*\);`));
  assert.ok(found, `There is no ${name} in globals.css`);
  return (accent, theme) => {
    const { hue, chroma } = accents[accent];
    const values = found[theme === "light" ? 1 : 2]!
      .replaceAll("var(--hue)", String(hue))
      .replaceAll("var(--chroma)", String(chroma))
      .replace(/min\(([\d.]+), ([\d.]+)\)/, (_, a, b) => String(Math.min(Number(a), Number(b))))
      .replace(/calc\(([\d.]+) \+ ([\d.]+)\)/, (_, a, b) => String(Number(a) + Number(b)))
      .split(" ")
      .map(Number) as [number, number, number];
    assert.ok(values.length === 3 && values.every(Number.isFinite), `${name} is written in a new way`);
    const [red, green, blue] = lightOf(...values);
    return 0.2126 * red! + 0.7152 * green! + 0.0722 * blue!;
  };
}

/** The lowest contrast among all accents, by the formula in WCAG 2. */
function worst(front: Color, back: Color, theme: Theme) {
  const ratios = (Object.keys(accents) as Accent[]).map((accent) => {
    const [low, high] = [front(accent, theme), back(accent, theme)].sort((a, b) => a - b);
    return (high! + 0.05) / (low! + 0.05);
  });
  return Math.min(...ratios);
}

const [paper, panel] = [read("--paper"), read("--panel")];

for (const theme of ["light", "dark"] as const) {
  test(`text is readable with every accent, ${theme}`, () => {
    for (const [name, least] of Object.entries({ ink: 7, muted: 4.5, accent: 4.5, alarm: 4.5 })) {
      for (const [place, back] of Object.entries({ paper, panel })) {
        const ratio = worst(read(`--${name}`), back, theme);
        assert.ok(ratio >= least, `${name} on ${place} has a contrast of ${ratio.toFixed(2)}`);
      }
    }
    // These are only used for very large text.
    for (const name of ["--bright", "--bright-end"]) {
      const ratio = worst(read(name), paper, theme);
      assert.ok(ratio >= 3, `${name} on paper has a contrast of ${ratio.toFixed(2)}`);
    }
  });

  test(`the squares of the year can be told apart with every accent, ${theme}`, () => {
    const steps = ["--panel", "--empty", "--day-1", "--day-2", "--day-3"].map(read);
    const least = [1.25, 1.9, 1.5, 1.5];
    for (const [index, step] of steps.slice(1).entries()) {
      const ratio = worst(step, steps[index]!, theme);
      assert.ok(ratio >= least[index]!, `Step ${index} has a contrast of ${ratio.toFixed(2)}`);
    }
    const ratio = worst(read("--day-1"), panel, theme);
    assert.ok(ratio >= 3, `A day on which something happened has a contrast of ${ratio.toFixed(2)}`);
  });
}

test("colours for places that do not know oklch()", () => {
  assert.equal(hex(1, 0, 0), "#ffffff");
  assert.equal(hex(0, 0, 0), "#000000");
  assert.equal(hex(0.628, 0.2577, 29.23), "#ff0000");
  assert.equal(hex(0.452, 0.3132, 264.05), "#0000ff");
});
