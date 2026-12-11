import Link from "next/link";
import { SiteNav } from "@/components/site-nav";

/**
 * The header of both pages: the brand at the left as a link home, the site's two links at the
 * far right, with the same padding, rule and height on each, so the nav never moves between
 * pages. `lead` sits before the brand (the demo's parameters toggle) and `info` between the
 * brand and the nav (the demo's library line). Below 1024 px `info` drops to a line of its own,
 * and the nav stays in the first row, last.
 */
export function SiteHeader({
  lead,
  info,
}: {
  lead?: React.ReactNode;
  info?: React.ReactNode;
}) {
  return (
    <header className="border-border flex flex-wrap items-center gap-x-6 gap-y-1 border-b px-6 py-4">
      <div className="flex items-center gap-2">
        {lead}
        <Link
          href="/"
          className="focus-visible:ring-ring rounded-sm text-lg font-medium tracking-tight focus-visible:ring-2 focus-visible:outline-none"
        >
          LayerWise
        </Link>
      </div>
      {info ? (
        <div className="order-last flex basis-full justify-start lg:order-none lg:basis-auto lg:flex-1 lg:justify-end">
          {info}
        </div>
      ) : null}
      <SiteNav className="ml-auto" />
    </header>
  );
}
