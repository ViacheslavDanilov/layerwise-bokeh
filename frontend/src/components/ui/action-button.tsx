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
 * gloss and no shadow. `filled` is a dark pill with a light circle, `outline` a white pill
 * with a dark circle. Tailwind reads class names as written, so each hover pair is spelled out
 * for both `group-hover` and `group-focus-visible`.
 *
 * The pill is 44 px tall, the touch target. The circle is 36 px and sits 3 px inside the
 * 1 px border, so the pill's inner edge is 3 px beyond it all round; the clip path grows
 * from that circle to the whole inside.
 */
const ROOT =
  "group/action relative inline-flex h-11 shrink-0 items-center overflow-hidden rounded-full border pr-5 pl-[3.25rem] text-sm font-medium whitespace-nowrap outline-none select-none transition-colors duration-300 focus-visible:ring-3 focus-visible:ring-ring/50 active:translate-y-px motion-reduce:transition-none motion-reduce:active:translate-y-0";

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

const VARIANTS = {
  filled: {
    root: "border-primary bg-primary text-primary-foreground",
    fill: "bg-card",
    icon: "text-foreground",
    label:
      "group-hover/action:text-foreground group-focus-visible/action:text-foreground",
  },
  outline: {
    root: "border-border bg-card text-foreground hover:border-foreground focus-visible:border-foreground",
    fill: "bg-primary",
    icon: "text-primary-foreground",
    label:
      "group-hover/action:text-primary-foreground group-focus-visible/action:text-primary-foreground",
  },
} as const;

type Variant = keyof typeof VARIANTS;

type FaceProps = {
  variant: Variant;
  /** What the button is about: it replaces the arrow while the pill is filled. */
  icon: LucideIcon;
  children: React.ReactNode;
};

function Face({ variant, icon: Icon, children }: FaceProps) {
  const style = VARIANTS[variant];
  return (
    <>
      <span aria-hidden className={cn(FILL, style.fill)} />
      <span aria-hidden className={cn(ICON_BOX, style.icon, ARROW)}>
        <ArrowRight className="size-4" />
      </span>
      <span aria-hidden className={cn(ICON_BOX, style.icon, OWN_ICON)}>
        <Icon className="size-4" />
      </span>
      <span
        className={cn(
          "relative transition-colors duration-300 motion-reduce:transition-none",
          style.label,
        )}
      >
        {children}
      </span>
    </>
  );
}

type Shared = {
  variant?: Variant;
  icon: LucideIcon;
};

/** A button that does something on the page, such as copy. */
export function ActionButton({
  variant = "filled",
  icon,
  className,
  children,
  type = "button",
  ...props
}: Shared & React.ComponentProps<"button">) {
  return (
    <button
      type={type}
      className={cn(ROOT, VARIANTS[variant].root, className)}
      {...props}
    >
      <Face variant={variant} icon={icon}>
        {children}
      </Face>
    </button>
  );
}

/**
 * A link that looks the same. One inside the site stays in its tab; any other opens a new
 * one, and says so to a screen reader.
 */
export function ActionLink({
  variant = "filled",
  icon,
  href,
  className,
  children,
  ...props
}: Shared & { href: string } & Omit<React.ComponentProps<"a">, "href">) {
  const classes = cn(ROOT, VARIANTS[variant].root, className);
  if (href.startsWith("/")) {
    return (
      <Link href={href} className={classes} {...props}>
        <Face variant={variant} icon={icon}>
          {children}
        </Face>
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
      <Face variant={variant} icon={icon}>
        {children}
      </Face>
      <span className="sr-only"> (opens in a new tab)</span>
    </a>
  );
}
