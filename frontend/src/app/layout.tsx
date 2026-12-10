import type { Metadata } from "next";
import { GeistSans } from "geist/font/sans";
import { GeistMono } from "geist/font/mono";
import { SITE_URL } from "@/lib/site-url";
import "./globals.css";

// Geist Sans and Geist Mono, per DESIGN.md. The `geist` package is Vercel's own and
// ships the fonts only, and there is no public Vercel component library, so the look
// comes from the tokens in globals.css rather than from anything installed.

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
    images: ["/og.jpg"],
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
      className={`${GeistSans.variable} ${GeistMono.variable} h-full antialiased`}
      suppressHydrationWarning
    >
      <body className="flex min-h-full flex-col" suppressHydrationWarning>
        {children}
      </body>
    </html>
  );
}
