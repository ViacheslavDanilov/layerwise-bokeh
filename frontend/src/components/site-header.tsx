import Link from "next/link";
import { SiteNav } from "@/components/site-nav";

/**
 * The project's mark: a hexagon in a circle, drawn from `app/icon.svg` in the text color so it
 * follows the link. Decorative, because the link beside it carries the name.
 */
function LogoMark() {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 32 32"
      fill="none"
      stroke="currentColor"
      className="size-6 shrink-0"
    >
      <circle cx="16" cy="16" r="15.004" strokeWidth="0.992" />
      <circle cx="16" cy="16" r="13.648" strokeWidth="0.511" />
      <path
        d="M16 7.746L23.148 11.873L23.148 20.127L16 24.254L8.852 20.127L8.852 11.873Z"
        fill="currentColor"
        stroke="none"
      />
      <path
        d="M16.412 8.211L9.304 4.108M22.951 12.463L22.951 4.255M22.539 20.251L29.647 16.148M15.588 23.789L22.696 27.892M9.049 19.537L9.049 27.745M9.461 11.749L2.353 15.852"
        strokeWidth="0.393"
      />
    </svg>
  );
}

/** The header of both pages, rendered once by the root layout so it cannot differ between them. */
export function SiteHeader() {
  return (
    <header className="border-border flex flex-wrap items-center justify-between gap-2 border-b px-6 py-2">
      <Link
        href="/"
        className="focus-visible:outline-ring inline-flex shrink-0 items-center gap-2 rounded-sm text-lg font-medium tracking-tight focus-visible:outline-2 focus-visible:outline-offset-2"
      >
        <LogoMark />
        LayerWise
      </Link>
      <SiteNav />
    </header>
  );
}
