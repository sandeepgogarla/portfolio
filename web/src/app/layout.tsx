import "./globals.css";

import type { Viewport } from "next";
import localFont from "next/font/local";
import type { CSSProperties } from "react";

import { InlineScript } from "@/components/inline-script";
import { accents } from "@/lib/accents";
import { getSite } from "@/lib/content";
import { themeScript } from "@/lib/year";

const hanken = localFont({
  src: "../assets/HankenGrotesk.woff2",
  weight: "400 700",
  variable: "--font-hanken",
});

export const viewport: Viewport = {
  colorScheme: "light dark",
  // Up to the edges of the screen. globals.css keeps the content out of the corners.
  viewportFit: "cover",
};

export default async function RootLayout({ children }: LayoutProps<"/">) {
  const { profile } = await getSite();
  const { hue, chroma } = accents[profile.accent];
  return (
    // The script below changes attributes of this element before React sees it.
    <html
      lang="en"
      className={hanken.variable}
      style={{ "--hue": hue, "--chroma": chroma } as CSSProperties}
      suppressHydrationWarning
    >
      <body>
        <InlineScript>{themeScript}</InlineScript>
        {children}
      </body>
    </html>
  );
}
