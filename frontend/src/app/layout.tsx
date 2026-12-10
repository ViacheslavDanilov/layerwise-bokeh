import type { Metadata } from "next";
import { GeistSans } from "geist/font/sans";
import { GeistMono } from "geist/font/mono";
import "./globals.css";

// Geist Sans and Geist Mono, per DESIGN.md. The `geist` package is Vercel's own and
// ships the fonts only, and there is no public Vercel component library, so the look
// comes from the tokens in globals.css rather than from anything installed.

export const metadata: Metadata = {
  title: "LayerWise",
  description:
    "Composing layered video for depth-aware bokeh training: a pipeline, a dataset and a demo.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="en"
      className={`${GeistSans.variable} ${GeistMono.variable} h-full antialiased`}
      suppressHydrationWarning
    >
      <body className="flex min-h-full flex-col" suppressHydrationWarning>
        {children}
      </body>
    </html>
  );
}
