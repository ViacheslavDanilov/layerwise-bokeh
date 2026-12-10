import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "LayerWise",
  description:
    "Generate a synthetic sequence from the mounted asset library and compare its streams.",
  alternates: { canonical: "/demo" },
};

export default function DemoLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return children;
}
