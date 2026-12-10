import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "LayerWise demo",
  description:
    "Generate a synthetic sequence from the mounted asset library and compare its streams.",
};

export default function DemoLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return children;
}
