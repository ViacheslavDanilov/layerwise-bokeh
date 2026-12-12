import { ArrowRight, type LucideIcon } from "lucide-react";
import Link from "next/link";
import * as React from "react";
import { cn } from "@/lib/utils";

/**
 * The site's one action button, for the project page. A pill with a small circle at the left
 * that holds an arrow. When the pointer is over it, or the keyboard is on it, the circle grows
 * to fill the pill, the arrow leaves to the right, the button's own icon comes in from the
 * left and the label takes the other tone. Only CSS moves, so there is no state and no
 * script, and with reduced motion the change is instant.
 *
 * Adapted from 21st.dev's glossy slider call button, in Obsidian and Pure White with no
 * gloss and no shadow: a white pill with a dark circle, the same on every button. A press
 * dips the button's opacity to 0.8 and moves nothing. Tailwind reads class names as written,
 * so each hover pair is spelled out for both `group-hover` and `group-focus-visible`.
 *
 * The pill is 44 px tall, the touch target. The circle is 36 px and sits 3 px inside the
 * 1 px border, so the pill's inner edge is 3 px beyond it all round; the clip path grows
 * from that circle to the whole inside.
 */
const ROOT =
  "group/action relative inline-flex h-11 cursor-pointer shrink-0 items-center overflow-hidden rounded-full border pr-5 pl-[3.25rem] text-sm font-medium whitespace-nowrap focus-visible:outline-hidden select-none transition-colors duration-300 focus-visible:ring-3 focus-visible:ring-ring/50 active:opacity-80 motion-reduce:transition-none";

const FILL =
  "absolute inset-0 rounded-full transition-[clip-path] duration-300 ease-[cubic-bezier(0.23,1,0.32,1)] [clip-path:inset(3px_calc(100%_-_39px)_3px_3px_round_9999px)] group-hover/action:[clip-path:inset(0_0_0_0_round_9999px)] group-focus-visible/action:[clip-path:inset(0_0_0_0_round_9999px)] motion-reduce:transition-none";

/** A 36 px box over the circle, in which an icon is centered. */
const ICON_BOX =
  "pointer-events-none absolute inset-y-0 left-[3px] grid w-9 place-items-center transition-transform duration-300 ease-[cubic-bezier(0.23,1,0.32,1)] motion-reduce:transition-none";

/** The arrow leaves past the pill's right edge, which clips it; the button's own icon starts left of the left edge. */
const ARROW =
  "group-hover/action:translate-x-[10rem] group-focus-visible/action:translate-x-[10rem]";
const OWN_ICON =
  "-translate-x-12 group-hover/action:translate-x-0 group-focus-visible/action:translate-x-0";

/** Pure White pill, Hairline border, Obsidian circle: the one look of every action button. */
const STYLE = {
  root: "border-border bg-card text-foreground hover:border-foreground focus-visible:border-foreground",
  fill: "bg-primary",
  icon: "text-primary-foreground",
  label:
    "group-hover/action:text-primary-foreground group-focus-visible/action:text-primary-foreground",
} as const;

type FaceProps = {
  /** What the button is about: it replaces the arrow while the pill is filled. */
  icon: LucideIcon;
  children: React.ReactNode;
};

function Face({ icon: Icon, children }: FaceProps) {
  return (
    <>
      <span aria-hidden className={cn(FILL, STYLE.fill)} />
      <span aria-hidden className={cn(ICON_BOX, STYLE.icon, ARROW)}>
        <ArrowRight className="size-4" />
      </span>
      <span aria-hidden className={cn(ICON_BOX, STYLE.icon, OWN_ICON)}>
        <Icon className="size-4" />
      </span>
      <span
        className={cn(
          "relative transition-colors duration-300 motion-reduce:transition-none",
          STYLE.label,
        )}
      >
        {children}
      </span>
    </>
  );
}

type Shared = {
  icon: LucideIcon;
};

/**
 * The place of a button that is not available yet, such as Paper before the paper has an
 * address: the same pill and the same 44 px, in muted tones, with its own icon in a Hairline
 * circle and a quiet "Soon" tag after the label. Nothing moves and the pointer stays an arrow.
 * It is not a link: a `button` that is `disabled`, so it is not in the tab order and does
 * nothing, and a screen reader says its name and then its description, "Paper", "Coming
 * soon". The tag is for the eye, so it is hidden from them.
 */
export function ActionSoon({
  icon: Icon,
  className,
  children,
}: Shared & { className?: string; children: React.ReactNode }) {
  const note = React.useId();
  return (
    <>
      <button
        type="button"
        disabled
        aria-describedby={note}
        className={cn(
          "border-border bg-card text-muted-foreground relative inline-flex h-11 shrink-0 cursor-default items-center overflow-hidden rounded-full border pr-2 pl-[3.25rem] text-sm font-medium whitespace-nowrap select-none",
          className,
        )}
      >
        <span
          aria-hidden
          className="bg-muted absolute top-[3px] left-[3px] size-9 rounded-full"
        />
        <span aria-hidden className={cn(ICON_BOX, "text-muted-foreground")}>
          <Icon className="size-4" />
        </span>
        <span className="relative">{children}</span>
        <span
          aria-hidden
          className="bg-muted relative ml-2 rounded-full px-2.5 py-1 text-xs leading-none"
        >
          Soon
        </span>
      </button>
      <span id={note} hidden>
        Coming soon
      </span>
    </>
  );
}

/** A button that does something on the page, such as copy. */
export function ActionButton({
  icon,
  className,
  children,
  type = "button",
  ...props
}: Shared & React.ComponentProps<"button">) {
  return (
    <button type={type} className={cn(ROOT, STYLE.root, className)} {...props}>
      <Face icon={icon}>{children}</Face>
    </button>
  );
}

/**
 * A link that looks the same. One inside the site stays in its tab; any other opens a new
 * one, and says so to a screen reader.
 */
export function ActionLink({
  icon,
  href,
  className,
  children,
  ...props
}: Shared & { href: string } & Omit<React.ComponentProps<"a">, "href">) {
  const classes = cn(ROOT, STYLE.root, className);
  if (href.startsWith("/")) {
    return (
      <Link href={href} className={classes} {...props}>
        <Face icon={icon}>{children}</Face>
      </Link>
    );
  }
  return (
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      className={classes}
      {...props}
    >
      <Face icon={icon}>{children}</Face>
      <span className="sr-only"> (opens in a new tab)</span>
    </a>
  );
}
