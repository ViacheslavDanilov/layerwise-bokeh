import Link from "next/link";
import { SiteNav } from "@/components/site-nav";

/** The header of both pages, rendered once by the root layout so it cannot differ between them. */
export function SiteHeader() {
  return (
    <header className="border-border flex items-center justify-between gap-2 border-b px-6 py-2">
      <Link
        href="/"
        className="focus-visible:outline-ring shrink-0 rounded-sm text-lg font-medium tracking-tight focus-visible:outline-2 focus-visible:outline-offset-2"
      >
        LayerWise
      </Link>
      <SiteNav />
    </header>
  );
}
