import type { Metadata } from "next";
import { share } from "@/lib/share";

const DESCRIPTION =
  "Generate a synthetic sequence from an asset library and compare its streams.";

export const metadata: Metadata = {
  title: "LayerWise demo",
  description: DESCRIPTION,
  alternates: { canonical: "/demo" },
  ...share("LayerWise demo", "/demo", DESCRIPTION),
};

export default function DemoLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return children;
}
