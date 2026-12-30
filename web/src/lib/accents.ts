import type { Schemas } from "./api";

export type Accent = Schemas["PublicProfile"]["accent"];

/**
 * The colours you can choose in profile.yaml. Lightness is not here: it is the same for all of them, in
 * globals.css, so that text stays readable whichever you pick. color.test.ts checks every one.
 */
export const accents: Record<Accent, { hue: number; chroma: number }> = {
  blue: { hue: 262, chroma: 0.22 },
  violet: { hue: 293, chroma: 0.24 },
  pink: { hue: 355, chroma: 0.21 },
  red: { hue: 27, chroma: 0.2 },
  orange: { hue: 47, chroma: 0.14 },
  green: { hue: 152, chroma: 0.13 },
  teal: { hue: 200, chroma: 0.09 },
};
