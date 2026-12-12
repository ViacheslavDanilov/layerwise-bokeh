"use client";

import { LazyMotion, m, useReducedMotion } from "framer-motion";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { ICONS } from "@/components/site-icons";
import { loadFeatures, slideTransition } from "@/components/slide-motion";
import { cn } from "@/lib/utils";

const PAGES = [
  { href: "/", label: "Project", icon: ICONS.project },
  { href: "/demo", label: "Demo", icon: ICONS.demo },
] as const;

/**
 * The site's two links, in the header the root layout renders once: a pill with a background
 * that slides to the current link. The links are real
 * `next/link` links with `aria-current`, and the background is drawn from the path the server
 * rendered, so nothing jumps. Both labels are always on screen, so the pill is the same
 * width and in the same place on both pages. The two columns are equal for the same reason.
 * Links are 36 px tall, and 44 px where the pointer is coarse, so a touch screen keeps its
 * touch target and a mouse keeps the header low. Reduced motion moves the background at
 * once. The pill has no entrance: it is in the server's HTML as it stays, so a reload shows
 * it still, before the motion chunk arrives and without script.
 */
export function SiteNav() {
  const pathname = usePathname();
  const spring = slideTransition(useReducedMotion());
  return (
    <LazyMotion features={loadFeatures} strict>
      <nav
        aria-label="Site"
        className="border-border bg-card grid shrink-0 grid-cols-2 rounded-full border p-1"
      >
        {PAGES.map(({ href, label, icon: Icon }) => {
          const current = href === pathname;
          return (
            <Link
              key={href}
              href={href}
              aria-current={current ? "page" : undefined}
              className={cn(
                "focus-visible:outline-ring relative inline-flex min-h-9 pointer-coarse:min-h-11 items-center justify-center rounded-full px-2.5 text-sm font-medium whitespace-nowrap transition-colors duration-200 focus-visible:outline-2 focus-visible:outline-offset-2 motion-reduce:transition-none sm:px-4",
                current
                  ? "text-foreground forced-colors:text-[HighlightText]"
                  : "text-muted-foreground hover:text-foreground",
              )}
            >
              {/* A route outside the two, such as a missing page, marks neither. */}
              {current ? (
                <m.span
                  aria-hidden
                  layoutId="site-nav-current"
                  transition={spring}
                  className="bg-muted absolute inset-0 rounded-full forced-colors:bg-[Highlight]"
                />
              ) : null}
              <span className="relative inline-flex items-center gap-1 sm:gap-1.5">
                <Icon aria-hidden="true" className="size-4 shrink-0" />
                <span
                  className={cn(
                    "max-[359px]:sr-only",
                    // Forced colors draw a backplate behind text, which would hide it on the pill.
                    current &&
                      "forced-colors:text-[HighlightText] forced-colors:forced-color-adjust-none",
                  )}
                >
                  {label}
                </span>
              </span>
            </Link>
          );
        })}
      </nav>
    </LazyMotion>
  );
}
