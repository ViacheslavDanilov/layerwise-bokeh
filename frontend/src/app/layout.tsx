import type { Metadata } from "next";
import localFont from "next/font/local";
import { SiteHeader } from "@/components/site-header";
import { SITE_URL } from "@/lib/site-url";
import "./globals.css";

// Geist Sans, per DESIGN.md. The `geist` package is Vercel's own and
// ships the fonts only, and there is no public Vercel component library, so the look
// comes from the tokens in globals.css rather than from anything installed. The package's own
// `GeistSans` is this same file with `display: swap`, which shows a stand-in and then changes
// it; here the text waits for the preloaded file instead. The invisible text is still laid out
// with the fallback's glyph widths, so a file that arrives late rewraps the paragraphs once and
// moves the sections below them; when it is there at the first layout the page does not move.
const geistSans = localFont({
  src: "../../node_modules/geist/dist/fonts/geist-sans/Geist-Variable.woff2",
  variable: "--font-geist-sans",
  weight: "100 900",
  display: "block",
});

const DESCRIPTION =
  "Composing layered video for depth-aware bokeh training: a pipeline, a dataset and a demo.";

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: "LayerWise",
  description: DESCRIPTION,
  openGraph: {
    type: "website",
    siteName: "LayerWise",
    title: "LayerWise",
    description: DESCRIPTION,
    images: [
      {
        url: "/og.jpg",
        width: 2400,
        height: 1260,
        alt: "Four glass layers in depth: a face, sharp on the first and blurring farther back",
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
    title: "LayerWise",
    description: DESCRIPTION,
    images: [
      {
        url: "/og.jpg",
        alt: "Four glass layers in depth: a face, sharp on the first and blurring farther back",
      },
    ],
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="en"
      className={`${geistSans.variable} h-full antialiased`}
      suppressHydrationWarning
    >
      <body className="flex min-h-full flex-col" suppressHydrationWarning>
        <SiteHeader />
        {children}
      </body>
    </html>
  );
}
