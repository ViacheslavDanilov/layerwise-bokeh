"use client";

import {
  type KeyboardEvent,
  type PointerEvent,
  type RefObject,
  useRef,
  useState,
} from "react";
import { ChevronsLeftRight } from "lucide-react";

const clamp = (value: number) => Math.min(100, Math.max(0, value));

/** Keyboard steps, in percent of the width: arrows, and Shift or Page keys for a larger one. */
const STEP = 2;
const LARGE_STEP = 10;

/** Half of the handle's 44 px hit area, so the handle stays whole at either end. */
const HANDLE_INSET = "22px";

/** The frame of a compare video: a hairline box that takes a drag anywhere on it. */
export const DIVIDER_FRAME =
  "border-border relative w-full cursor-ew-resize touch-pan-y overflow-hidden rounded-md border bg-white select-none";

/**
 * The divider's position and its handlers, for a frame in which one video lies over another
 * and is clipped at a vertical line. Drag anywhere on the frame, or focus the handle and use
 * the keyboard. Put `frameRef` and `frameHandlers` on the frame, and give `Divider` the
 * handle's `handleRef` and `onHandleKeyDown`.
 *
 * The divider follows the pointer with no easing, because a delay between a hand and what it
 * moves reads as lag. `touch-action: pan-y` leaves a vertical swipe to the page, which then
 * cancels the pointer, so a swipe that began on the frame never moves the divider.
 */
export function useDivider() {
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

  function onPointerDown(event: PointerEvent<HTMLDivElement>) {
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

  function onPointerMove(event: PointerEvent<HTMLDivElement>) {
    if (drag.current?.id !== event.pointerId) return;
    drag.current.moved = true;
    moveTo(event.clientX);
  }

  function onPointerUp(event: PointerEvent<HTMLDivElement>) {
    if (drag.current?.id !== event.pointerId) return;
    if (event.pointerType === "touch" && !drag.current.moved) {
      moveTo(event.clientX);
    }
    drag.current = null;
  }

  function onPointerEnd(event: PointerEvent<HTMLDivElement>) {
    if (drag.current?.id === event.pointerId) drag.current = null;
  }

  /** Lets go of a drag, for a second finger that has made it a pinch. */
  function cancel() {
    drag.current = null;
  }

  function onKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    // Alt or Cmd with an arrow is the browser's Back and Forward.
    if (event.altKey || event.ctrlKey || event.metaKey) return;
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

  return {
    position,
    frameRef: frame,
    frameHandlers: {
      onPointerDown,
      onPointerMove,
      onPointerUp,
      onPointerCancel: onPointerEnd,
      onLostPointerCapture: onPointerEnd,
    },
    cancel,
    handleRef: handle,
    onHandleKeyDown: onKeyDown,
  };
}

/**
 * A white "Sharp" label top left of a frame and "Bokeh" top right, for any frame that shows
 * both. The bokeh's strength, where there is one, reads beside the tag.
 */
function FrameLabels({ strength }: { strength?: number }) {
  return (
    <>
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
        {strength === undefined ? null : (
          <span className="text-muted-foreground ml-1.5 tabular-nums">
            strength {strength}
          </span>
        )}
      </span>
    </>
  );
}

/**
 * The part of a compare frame that does not move with the videos: the two labels, the 4 px
 * divider line, and the handle that carries `role="slider"`. The clip itself is the
 * caller's, from `position`.
 */
export function Divider({
  position,
  handleRef,
  onKeyDown,
  label,
  strength,
}: {
  position: number;
  handleRef: RefObject<HTMLDivElement | null>;
  onKeyDown: (event: KeyboardEvent<HTMLDivElement>) => void;
  /** Names the handle. */
  label: string;
  /** The strength of the bokeh on show, written beside its tag. */
  strength?: number;
}) {
  const value = Math.round(position);
  return (
    <>
      <FrameLabels strength={strength} />
      <div
        aria-hidden
        className="pointer-events-none absolute inset-y-0 w-1 -translate-x-1/2 border-x border-black/20 bg-white"
        style={{ left: `${position}%` }}
      />
      <div
        ref={handleRef}
        role="slider"
        data-divider
        tabIndex={0}
        aria-label={label}
        aria-orientation="horizontal"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={value}
        aria-valuetext={`Sharp ${value} percent, bokeh ${100 - value} percent`}
        onKeyDown={onKeyDown}
        className="group absolute top-1/2 grid size-11 -translate-x-1/2 -translate-y-1/2 place-items-center focus-visible:outline-hidden"
        style={{
          left: `clamp(${HANDLE_INSET}, ${position}%, calc(100% - ${HANDLE_INSET}))`,
        }}
      >
        <span className="border-border bg-background text-foreground group-focus-visible:ring-ring grid size-9 place-items-center rounded-full border group-focus-visible:ring-2 group-focus-visible:ring-offset-2 group-focus-visible:ring-offset-white">
          <ChevronsLeftRight aria-hidden className="size-[18px]" />
        </span>
      </div>
    </>
  );
}
