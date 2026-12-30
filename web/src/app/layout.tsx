import "./globals.css";

import { GeistSans } from "geist/font/sans";
import type { Viewport } from "next";

import { InlineScript } from "@/components/inline-script";
import { themeScript } from "@/lib/year";

export const viewport: Viewport = {
  colorScheme: "light dark",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    // The script below changes attributes of this element before React sees it.
    <html lang="en" className={GeistSans.variable} suppressHydrationWarning>
      <body>
        <InlineScript>{themeScript}</InlineScript>
        {children}
      </body>
    </html>
  );
}
