"use client";

import { useRef, useState } from "react";
import { ChevronsLeftRight } from "lucide-react";
import { cn } from "@/lib/utils";

const clamp = (value: number) => Math.min(100, Math.max(0, value));

/** Keyboard steps, in percent of the width: arrows, and Shift or Page keys for a larger one. */
const STEP = 2;
const LARGE_STEP = 10;

/** Half of the handle's 44 px hit area, so the handle stays whole at either end. */
const HANDLE_INSET = "22px";

type Props = {
  /** The sharp frame, under the other, visible left of the divider. */
  sharp: string;
  /** The same frame with bokeh, visible right of the divider. */
  bokeh: string;
  /** Describes the pair for a screen reader; the bokeh copy adds nothing to it. */
  alt: string;
  /** Names the handle, so two sliders on a page do not sound the same. */
  label: string;
  width: number;
  height: number;
  className?: string;
};

/**
 * A before and after slider: the bokeh frame lies over the sharp one and is clipped at a
 * vertical divider. Drag anywhere on the frame, or focus the handle and use the keyboard.
 *
 * The divider follows the pointer with no easing, because a delay between a hand and what it
 * moves reads as lag. `touch-action: pan-y` leaves a vertical swipe to the page, which then
 * cancels the pointer, so a swipe that began on the slider never moves the divider.
 */
export function CompareSlider({
  sharp,
  bokeh,
  alt,
  label,
  width,
  height,
  className,
}: Props) {
  const [position, setPosition] = useState(50);
  const frame = useRef<HTMLDivElement>(null);
  const handle = useRef<HTMLDivElement>(null);
  /** The pointer that holds the divider, so a second finger cannot take it. */
  const drag = useRef<{ id: number; moved: boolean } | null>(null);

  function moveTo(clientX: number) {
    const box = frame.current?.getBoundingClientRect();
    if (!box || box.width === 0) return;
    setPosition(clamp(((clientX - box.left) / box.width) * 100));
  }

  function onPointerDown(event: React.PointerEvent<HTMLDivElement>) {
    if (drag.current) return;
    if (event.pointerType === "mouse" && event.button !== 0) return;
    // Without this, the mousedown that follows moves focus off the handle to the page.
    if (event.pointerType === "mouse") event.preventDefault();
    drag.current = { id: event.pointerId, moved: false };
    event.currentTarget.setPointerCapture(event.pointerId);
    handle.current?.focus({ preventScroll: true });
    // A finger may be starting a vertical scroll, so it moves nothing until it moves.
    if (event.pointerType !== "touch") moveTo(event.clientX);
  }

  function onPointerMove(event: React.PointerEvent<HTMLDivElement>) {
    if (drag.current?.id !== event.pointerId) return;
    drag.current.moved = true;
    moveTo(event.clientX);
  }

  function onPointerUp(event: React.PointerEvent<HTMLDivElement>) {
    if (drag.current?.id !== event.pointerId) return;
    if (event.pointerType === "touch" && !drag.current.moved) {
      moveTo(event.clientX);
    }
    drag.current = null;
  }

  function onPointerEnd(event: React.PointerEvent<HTMLDivElement>) {
    if (drag.current?.id === event.pointerId) drag.current = null;
  }

  function onKeyDown(event: React.KeyboardEvent<HTMLDivElement>) {
    const step = event.shiftKey ? LARGE_STEP : STEP;
    let next: number;
    switch (event.key) {
      case "ArrowLeft":
      case "ArrowDown":
        next = position - step;
        break;
      case "ArrowRight":
      case "ArrowUp":
        next = position + step;
        break;
      case "PageDown":
        next = position - LARGE_STEP;
        break;
      case "PageUp":
        next = position + LARGE_STEP;
        break;
      case "Home":
        next = 0;
        break;
      case "End":
        next = 100;
        break;
      default:
        return;
    }
    event.preventDefault();
    setPosition(clamp(next));
  }

  const value = Math.round(position);

  return (
    <div
      ref={frame}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onPointerCancel={onPointerEnd}
      onLostPointerCapture={onPointerEnd}
      className={cn(
        "border-border relative w-full cursor-ew-resize touch-pan-y overflow-hidden rounded-md border bg-white select-none",
        className,
      )}
      style={{ aspectRatio: `${width} / ${height}` }}
    >
      {/* eslint-disable @next/next/no-img-element -- the files are already sized WebP */}
      <img
        src={sharp}
        alt={alt}
        width={width}
        height={height}
        loading="lazy"
        decoding="async"
        draggable={false}
        className="absolute inset-0 size-full object-cover"
      />
      <img
        src={bokeh}
        alt=""
        width={width}
        height={height}
        loading="lazy"
        decoding="async"
        draggable={false}
        className="absolute inset-0 size-full object-cover"
        style={{ clipPath: `inset(0 0 0 ${position}%)` }}
      />
      {/* eslint-enable @next/next/no-img-element */}
      <span
        aria-hidden
        className="bg-background/90 text-foreground pointer-events-none absolute top-3 left-3 rounded-sm px-2 py-0.5 text-xs font-medium"
      >
        Sharp
      </span>
      <span
        aria-hidden
        className="bg-background/90 text-foreground pointer-events-none absolute top-3 right-3 rounded-sm px-2 py-0.5 text-xs font-medium"
      >
        Bokeh
      </span>
      <div
        aria-hidden
        className="pointer-events-none absolute inset-y-0 w-1 -translate-x-1/2 border-x border-black/20 bg-white"
        style={{ left: `${position}%` }}
      />
      <div
        ref={handle}
        role="slider"
        tabIndex={0}
        aria-label={label}
        aria-orientation="horizontal"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={value}
        aria-valuetext={`Sharp ${value} percent, bokeh ${100 - value} percent`}
        onKeyDown={onKeyDown}
        className="group absolute top-1/2 grid size-11 -translate-x-1/2 -translate-y-1/2 place-items-center outline-none"
        style={{
          left: `clamp(${HANDLE_INSET}, ${position}%, calc(100% - ${HANDLE_INSET}))`,
        }}
      >
        <span className="border-border bg-background text-foreground group-focus-visible:ring-ring grid size-9 place-items-center rounded-full border group-focus-visible:ring-2 group-focus-visible:ring-offset-2 group-focus-visible:ring-offset-white">
          <ChevronsLeftRight aria-hidden className="size-[18px]" />
        </span>
      </div>
    </div>
  );
}
