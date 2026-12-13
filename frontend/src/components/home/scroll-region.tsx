import { cn } from "@/lib/utils";

/**
 * A box that scrolls sideways when its content is wider than the screen. It is focusable
 * and named, so a keyboard user can scroll it with the arrow keys and a screen reader says
 * what it holds.
 */
export function ScrollRegion({
  label,
  className,
  children,
}: {
  label: string;
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <div
      role="region"
      aria-label={label}
      tabIndex={0}
      className={cn(
        // `relative`, so a visually hidden label inside is clipped with the rest and does not
        // widen the page.
        "focus-visible:ring-ring relative overflow-x-auto focus-visible:ring-2 focus-visible:outline-hidden",
        className,
      )}
    >
      {children}
    </div>
  );
}
