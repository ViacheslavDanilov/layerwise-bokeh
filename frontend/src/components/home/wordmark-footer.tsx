import Link from "next/link";
import { type ReactNode, useId } from "react";
import { cn } from "@/lib/utils";

/**
 * The project page's footer: the name with a line about it, two columns of links, the copyright
 * line, and the name again, set as wide as the content and fading into the canvas.
 *
 * Adapted from 21st.dev's wordmark footer. It stays a server component: the columns are plain
 * lists on every width, so there is nothing to fold and no script. The original folded each
 * column into a `details` on phones; two columns of short links fit there, and a fold would put
 * every link behind a tap. It sits here, not in `components/ui/`, because it belongs to this
 * page, as the other pieces in this folder do.
 *
 * `DESIGN.md`, **Footer**, says how it looks.
 */

/** The page's content width, the same as `WIDE` in `app/page.tsx`. */
const WIDE = "mx-auto w-full max-w-[68rem] px-6";

/**
 * The width of the ink of "LayerWise" in Newsreader at the wordmark's weight and tracking, in
 * em, so a font size of 100cqw over this makes the word's edges meet its container's. Another
 * name or weight needs its own measurement. The word starts 0.034em right of its origin, which
 * the paragraph's negative indent takes back.
 */
const WORDMARK_EM = 4.38;

export type FooterLink = {
  label: string;
  /**
   * `/path` stays in the tab, `#id` scrolls the page, and any other address opens a new tab.
   * `null` is an inactive link with no address yet: a muted entry with a "Soon" tag.
   */
  href: string | null;
};

export type FooterColumn = { title: string; links: FooterLink[] };

/**
 * A link is plain text, 32px tall, and 44px tall and as wide as its column where the pointer
 * is coarse. Its focus is a 2px ring, and `outline-hidden` leaves a transparent outline that
 * forced colors draws.
 */
const ITEM =
  "inline-flex items-center py-1.5 text-sm pointer-coarse:flex pointer-coarse:min-h-11 pointer-coarse:py-0";

const LINK = cn(
  ITEM,
  "text-muted-foreground hover:text-foreground focus-visible:ring-ring -mx-1 rounded-sm px-1 underline-offset-4 hover:underline focus-visible:ring-2 focus-visible:outline-hidden",
);

/**
 * A link with no address yet: a screen reader hears its name, then "Coming soon", as it does
 * for the hero's Paper button, while the eye sees the "Soon" tag.
 */
function PendingLink({ label }: { label: string }) {
  const note = useId();
  return (
    <>
      <span
        role="link"
        aria-disabled="true"
        aria-describedby={note}
        className={cn(
          ITEM,
          "text-muted-foreground cursor-default gap-2 select-none",
        )}
      >
        {label}
        <span
          aria-hidden
          className="bg-muted rounded-full px-2 py-1 text-xs leading-none"
        >
          Soon
        </span>
      </span>
      <span id={note} hidden>
        Coming soon
      </span>
    </>
  );
}

function FooterAnchor({ link }: { link: FooterLink }) {
  const { label, href } = link;
  if (href === null) return <PendingLink label={label} />;
  if (href.startsWith("/")) {
    return (
      <Link href={href} className={LINK}>
        {label}
      </Link>
    );
  }
  if (href.startsWith("#")) {
    return (
      <a href={href} className={LINK}>
        {label}
      </a>
    );
  }
  return (
    <a href={href} target="_blank" rel="noopener noreferrer" className={LINK}>
      {label}
      <span className="sr-only"> (opens in a new tab)</span>
    </a>
  );
}

function Column({ title, links }: FooterColumn) {
  const heading = useId();
  return (
    <div>
      <p id={heading} className="text-foreground text-sm leading-5 font-medium">
        {title}
      </p>
      <ul aria-labelledby={heading} className="mt-3 pointer-coarse:mt-1">
        {links.map((link) => (
          <li key={link.label}>
            <FooterAnchor link={link} />
          </li>
        ))}
      </ul>
    </div>
  );
}

export function WordmarkFooter({
  name,
  year,
  description,
  columns,
}: {
  /** The project's name: set small at the top left, in the © line and large at the bottom. */
  name: string;
  year: number;
  /** What the project is, in a line or two. */
  description?: ReactNode;
  columns: FooterColumn[];
}) {
  return (
    <footer className="relative overflow-hidden">
      <div className={WIDE}>
        <div className="border-border border-t pt-12 sm:pt-16">
          <div className="grid gap-10 pb-6 md:grid-cols-12 md:gap-x-6 md:pb-10">
            <div className="md:col-span-5 md:col-start-1 md:row-start-1 md:self-start">
              <p className="font-display text-2xl leading-none tracking-[-0.01em]">
                {name}
              </p>
              {description ? (
                <p className="text-muted-foreground mt-3 max-w-[20rem] text-sm text-balance">
                  {description}
                </p>
              ) : null}
            </div>
            <nav
              aria-label="Footer"
              className="grid grid-cols-2 gap-x-6 md:col-span-6 md:col-start-7 md:row-start-1"
            >
              {columns.map((column) => (
                <Column key={column.title} {...column} />
              ))}
            </nav>
            <p className="text-muted-foreground text-sm tabular-nums max-md:-mt-2 md:col-span-5 md:col-start-1 md:row-start-1 md:self-end md:pb-1.5 md:pointer-coarse:pb-3">
              © {year} {name}
            </p>
          </div>
        </div>
        {/* Decoration: the name again, as wide as the content and fading from the top.
            Forced colors paint a clipped gradient as a solid block or not at all, so they
            hide it. */}
        <div className="@container forced-colors:hidden">
          <p
            aria-hidden
            className="font-display pointer-events-none block bg-linear-to-b from-primary/22 to-transparent to-95% bg-clip-text indent-[-0.034em] leading-none font-normal tracking-[-0.03em] whitespace-nowrap text-transparent select-none"
            style={{ fontSize: `calc(100cqw / ${WORDMARK_EM})` }}
          >
            {name}
          </p>
        </div>
      </div>
    </footer>
  );
}
