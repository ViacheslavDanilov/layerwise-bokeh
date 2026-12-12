"use client";

import { ZoomIn, ZoomOut } from "lucide-react";
import { useEffect, useRef } from "react";
import { cn } from "@/lib/utils";

/** What the group says on hover, since the gestures have no button. */
const HINT =
  "Zoom: Ctrl or Cmd with the wheel, or a pinch, zooms about the pointer; a double click or double tap zooms in or back. Zoomed in, drag the picture to move it, or drag the divider to move that. The + and - keys zoom and 0 shows the whole frame; with a zoom button focused, the arrow keys move the picture.";

/**
 * The level at the right of the chip, a button when zoomed and plain text at the whole frame.
 * One width for both and for every label ("1×" to "2.8×"), so nothing in the chip moves.
 */
const LEVEL =
  "text-primary-foreground/80 inline-flex h-7 w-[2.375rem] items-center justify-center rounded-full text-[11px] font-medium tabular-nums transition-colors duration-150 select-none motion-reduce:transition-none";

/**
 * A small round button of the zoom chip, 28 px to look at. On a coarse pointer it has a 44 px
 * target, made by an invisible box centered on it, which the chip's wider gap keeps clear of
 * the next button's; a mouse has the 28 px it sees. A button at its limit is `aria-disabled`,
 * not `disabled`, so the focus stays on it when the press that reached the limit was its own,
 * and a screen reader still finds it. The focus ring is white, which a dark chip shows, and
 * the transparent outline under it is what forced colors draws instead.
 */
function ZoomButton({
  label,
  limit,
  onClick,
  buttonRef,
  className,
  children,
}: {
  label: string;
  /** True at the end of this button's way: it does nothing and is dimmed. */
  limit?: boolean;
  onClick: () => void;
  buttonRef?: React.Ref<HTMLButtonElement>;
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <button
      ref={buttonRef}
      type="button"
      aria-label={label}
      aria-disabled={limit ? true : undefined}
      onClick={() => {
        if (!limit) onClick();
      }}
      className={cn(
        "relative inline-flex h-7 min-w-7 items-center justify-center rounded-full text-[11px] font-medium tabular-nums transition-colors duration-150 select-none hover:bg-white/15 focus-visible:ring-2 focus-visible:ring-white focus-visible:outline-hidden motion-reduce:transition-none",
        "aria-disabled:cursor-default aria-disabled:opacity-40 aria-disabled:hover:bg-transparent",
        "pointer-coarse:after:absolute pointer-coarse:after:top-1/2 pointer-coarse:after:left-1/2 pointer-coarse:after:size-11 pointer-coarse:after:-translate-x-1/2 pointer-coarse:after:-translate-y-1/2 pointer-coarse:after:content-['']",
        className,
      )}
    >
      {children}
    </button>
  );
}

/**
 * The zoom of the compare frame, kept small and quiet: a dark translucent chip of round icon
 * buttons in the frame's bottom right corner, a zoom out and a zoom in, and a level at the
 * right in small muted text. The level has one fixed width, so the chip and its two buttons
 * stay where they are at every zoom: a press never moves the button under the pointer. Zoomed
 * in, the level is a button that takes the frame back to the whole one; at the whole frame it
 * is plain text, so no stop in the keyboard order is dead.
 * The chip rests at 60 percent and is whole while the pointer is over the frame or the focus is
 * in it. A press on it is its own, not the divider's or a pan's.
 *
 * The chip is Obsidian at 55 percent over a light blur, which reads on a bright frame and a dark
 * one. Forced colors give it a border, since its fill is gone there.
 */
export function ZoomControls({
  label,
  zoomed,
  canZoomIn,
  onZoomIn,
  onZoomOut,
  onReset,
  className,
}: {
  /** The zoom as it reads, such as `2.5×`. */
  label: string;
  zoomed: boolean;
  canZoomIn: boolean;
  onZoomIn: () => void;
  onZoomOut: () => void;
  onReset: () => void;
  className?: string;
}) {
  const zoomInButton = useRef<HTMLButtonElement>(null);
  // The reset button goes when the zoom does, and the focus on it would go to the page: it goes
  // to zoom in, the button beside it, instead.
  const resetFocused = useRef(false);
  useEffect(() => {
    if (!zoomed && resetFocused.current) {
      resetFocused.current = false;
      zoomInButton.current?.focus();
    }
  }, [zoomed]);
  return (
    <div
      role="group"
      aria-label="Zoom"
      title={HINT}
      data-zoom-controls
      onPointerDown={(event) => event.stopPropagation()}
      className={cn(
        "bg-primary/55 text-primary-foreground flex items-center rounded-full p-0.5 opacity-60 backdrop-blur-sm transition-opacity duration-150 group-focus-within/frame:opacity-100 group-hover/frame:opacity-100 hover:opacity-100 focus-within:opacity-100 pointer-coarse:gap-4 motion-reduce:transition-none forced-colors:border forced-colors:border-[CanvasText] forced-colors:opacity-100",
        className,
      )}
    >
      <ZoomButton label="Zoom out" limit={!zoomed} onClick={onZoomOut}>
        <ZoomOut aria-hidden className="size-3.5" />
      </ZoomButton>
      <ZoomButton
        label="Zoom in"
        limit={!canZoomIn}
        onClick={onZoomIn}
        buttonRef={zoomInButton}
      >
        <ZoomIn aria-hidden className="size-3.5" />
      </ZoomButton>
      {zoomed ? (
        <button
          type="button"
          aria-label={`Show the whole frame, zoom now ${label}`}
          onClick={onReset}
          onFocus={() => {
            resetFocused.current = true;
          }}
          onBlur={() => {
            resetFocused.current = false;
          }}
          className={cn(
            LEVEL,
            "relative hover:bg-white/15 focus-visible:ring-2 focus-visible:ring-white focus-visible:outline-hidden pointer-coarse:after:absolute pointer-coarse:after:top-1/2 pointer-coarse:after:left-1/2 pointer-coarse:after:size-11 pointer-coarse:after:-translate-x-1/2 pointer-coarse:after:-translate-y-1/2 pointer-coarse:after:content-['']",
          )}
        >
          {label}
        </button>
      ) : (
        <span aria-hidden className={cn(LEVEL, "text-primary-foreground/60")}>
          {label}
        </span>
      )}
    </div>
  );
}
