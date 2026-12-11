"use client";

import { BookOpen, SlidersHorizontal } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "@/lib/utils";

const PAGES = [
  { href: "/", label: "Project", icon: BookOpen },
  { href: "/demo", label: "Demo", icon: SlidersHorizontal },
] as const;

/**
 * The site's two links, in the header the root layout renders once: a segmented pill whose
 * indicator slides to the current page. Two equal columns keep the indicator's offset at one
 * column, and the indicator is drawn from the path the server rendered, so nothing jumps. The
 * links are 36 px tall, and 44 px where the pointer is coarse, so a touch screen keeps its
 * touch target and a mouse keeps the header low.
 */
export function SiteNav() {
  const pathname = usePathname();
  const current = PAGES.findIndex(({ href }) => href === pathname);
  return (
    <nav
      aria-label="Site"
      className="border-border bg-muted relative grid shrink-0 grid-cols-2 rounded-[8px] border p-1"
    >
      <span
        aria-hidden
        className={cn(
          "border-border bg-background pointer-events-none absolute inset-y-1 left-1 w-[calc(50%-0.25rem)] rounded-[6px] border transition-transform duration-200 ease-out motion-reduce:transition-none",
          current === 1 && "translate-x-full",
          // A route outside the two, such as a missing page, marks neither.
          current < 0 && "opacity-0",
        )}
      />
      {PAGES.map(({ href, label, icon: Icon }, index) => (
        <Link
          key={href}
          href={href}
          aria-current={index === current ? "page" : undefined}
          className={cn(
            "focus-visible:outline-ring relative z-10 inline-flex min-h-9 pointer-coarse:min-h-11 items-center justify-center gap-1.5 rounded-[6px] px-4 text-sm font-medium whitespace-nowrap transition-colors duration-200 focus-visible:outline-2 focus-visible:outline-offset-2 motion-reduce:transition-none",
            index === current
              ? "text-foreground"
              : "text-muted-foreground hover:text-foreground",
          )}
        >
          <Icon aria-hidden="true" className="size-4 shrink-0" />
          <span className="max-[360px]:sr-only">{label}</span>
        </Link>
      ))}
    </nav>
  );
}
