"use client";

import {
  type CSSProperties,
  type KeyboardEvent,
  type PointerEvent,
  type RefObject,
  useEffect,
  useEffectEvent,
  useRef,
  useState,
} from "react";
import { useReducedMotion } from "./use-reduced-motion";
import {
  DOUBLE_TAP_ZOOM,
  MAX_ZOOM,
  MIN_ZOOM,
  panBy,
  type View,
  viewTransform,
  WHOLE_FRAME,
  ZOOM_STEP,
  zoomAbout,
  zoomLabel,
} from "./zoom-math";

/** How a button, a key or a double tap moves the picture: a short ease out, transform only. */
const SMOOTH = "transform 180ms cubic-bezier(0.23, 1, 0.32, 1)";

/** `will-change` is on while the picture moves and this long after, not for as long as it is zoomed. */
const BUSY_MS = 300;

/** The zoom is announced once it has rested this long, so a pinch is one announcement. */
const ANNOUNCE_MS = 300;

/** A wheel step of 100 px with Ctrl or Cmd held is one zoom step. Firefox counts in lines. */
const WHEEL_ZOOM_PER_PX = 1 / 200;
const WHEEL_LINE_PX = 100 / 3;

/** How far an arrow key moves the picture, in fractions of the frame, and with Shift. */
const PAN_STEP = 0.1;
const PAN_LARGE_STEP = 0.3;

/** A tap is a press that moves less than this many pixels and is over within this long. */
const TAP_PX = 8;
const TAP_MS = 400;
/** Two taps this close in time and place are a double tap. */
const DOUBLE_MS = 350;
const DOUBLE_PX = 30;

/** Safari's own event for a trackpad's pinch, which no standard types. */
type GestureEvent = UIEvent & {
  scale: number;
  clientX: number;
  clientY: number;
};

type State = View & {
  /** Whether this change eases in, as a button's does, or follows a hand, as a drag does. */
  smooth: boolean;
};

type Pointers = {
  onPointerDown: (event: PointerEvent<HTMLDivElement>) => void;
  onPointerMove: (event: PointerEvent<HTMLDivElement>) => void;
  onPointerUp: (event: PointerEvent<HTMLDivElement>) => void;
  onPointerCancel: (event: PointerEvent<HTMLDivElement>) => void;
  onLostPointerCapture: (event: PointerEvent<HTMLDivElement>) => void;
};

type Gesture =
  | { kind: "pan"; id: number; x: number; y: number }
  | {
      kind: "pinch";
      ids: [number, number];
      distance: number;
      x: number;
      y: number;
    };

/**
 * The zoom of the compare frame: one view, a scale and a pan, that the caller puts on every
 * layer through `layerStyle`, so the layers stay one picture. Its pieces, which `CompareVideo`
 * wires in:
 *
 * - `route(divider)` takes the frame's pointer handlers. A drag pans while zoomed, except on
 *   the divider, which `route` leaves to the handlers it was given; at the whole frame
 *   every press goes to them, so the divider's drag is as it was. Two fingers pinch at any
 *   zoom, and take the first finger from the divider. A double click or double tap goes
 *   between the whole frame and `DOUBLE_TAP_ZOOM`, about the point.
 * - A wheel with Ctrl or Cmd held, which a trackpad's pinch also arrives as, zooms about the
 *   pointer. The plain wheel is never touched, so it scrolls the page. Safari reports a
 *   pinch as gesture events of its own, which are handled the same way.
 * - `onKeyDown` takes `+`, `-` and `0` from anywhere in the frame, and the arrows from the
 *   zoom buttons while zoomed.
 * - `zoomIn`, `zoomOut` and `reset` are the buttons'.
 *
 * `resetOn` sends the view back to the whole frame whenever it changes: the frame's size
 * changes with it, and the old view would land on another part of the picture. A new clip
 * remounts the frame, which resets it too.
 */
export function useZoom(
  frame: RefObject<HTMLElement | null>,
  {
    resetOn,
    cancelDivider,
  }: {
    resetOn: unknown;
    /** Lets go of a divider drag, for a second finger that turns it into a pinch. */
    cancelDivider: () => void;
  },
) {
  const reduced = useReducedMotion();
  const [state, setState] = useState<State>({ ...WHOLE_FRAME, smooth: false });
  const [busy, setBusy] = useState(false);
  const busyTimer = useRef(0);
  const [resetKey, setResetKey] = useState(resetOn);
  if (resetKey !== resetOn) {
    setResetKey(resetOn);
    setState({ ...WHOLE_FRAME, smooth: false });
  }
  useEffect(() => () => window.clearTimeout(busyTimer.current), []);

  const zoomed = state.zoom > MIN_ZOOM;

  /** Applies `update` to the latest view, so a burst of events between two renders adds up. */
  function change(update: (view: View) => View, smooth = false) {
    setState((was) => ({ ...update(was), smooth }));
    setBusy(true);
    window.clearTimeout(busyTimer.current);
    busyTimer.current = window.setTimeout(() => setBusy(false), BUSY_MS);
  }

  /** A client point as fractions of the frame inside its border, where the layers are. */
  function pointIn(clientX: number, clientY: number) {
    const element = frame.current;
    if (!element || element.clientWidth === 0) return { x: 0.5, y: 0.5 };
    const box = element.getBoundingClientRect();
    return {
      x: (clientX - box.left - element.clientLeft) / element.clientWidth,
      y: (clientY - box.top - element.clientTop) / element.clientHeight,
    };
  }

  function zoomIn() {
    change((view) => zoomAbout(view, view.zoom * ZOOM_STEP), true);
  }
  function zoomOut() {
    change((view) => zoomAbout(view, view.zoom / ZOOM_STEP), true);
  }
  function reset() {
    change(() => WHOLE_FRAME, true);
  }

  // The wheel and a trackpad's pinch. Listeners of our own, not React's, which are passive and
  // could not keep the page from zooming with the pinch.
  const pinch = useRef<number | null>(null);
  const onWheel = useEffectEvent((event: WheelEvent) => {
    // The plain wheel scrolls the page, zoomed or not.
    if (!event.ctrlKey && !event.metaKey) return;
    event.preventDefault();
    // A pinch Safari also reports as the wheel is its gesture's to zoom, once.
    if (pinch.current !== null) return;
    const at = pointIn(event.clientX, event.clientY);
    const lines = event.deltaMode === WheelEvent.DOM_DELTA_LINE;
    const by =
      2 ** (-event.deltaY * (lines ? WHEEL_LINE_PX : 1) * WHEEL_ZOOM_PER_PX);
    change((view) => zoomAbout(view, view.zoom * by, at.x, at.y));
  });
  const onGesture = useEffectEvent((event: Event) => {
    event.preventDefault();
    // Safari on a phone or tablet sends these for fingers too, which the pointers already pinch.
    if ([...pointers.current.values()].some((pointer) => pointer.touch)) {
      pinch.current = null;
      return;
    }
    const { scale, clientX, clientY } = event as GestureEvent;
    if (event.type === "gesturestart") pinch.current = state.zoom;
    else if (event.type === "gesturechange" && pinch.current !== null) {
      const from = pinch.current;
      const at = pointIn(clientX, clientY);
      change((view) => zoomAbout(view, from * scale, at.x, at.y));
    } else if (event.type === "gestureend") pinch.current = null;
  });
  useEffect(() => {
    const element = frame.current;
    if (!element) return;
    const wheel = (event: WheelEvent) => onWheel(event);
    const gesture = (event: Event) => onGesture(event);
    const gestures = ["gesturestart", "gesturechange", "gestureend"];
    element.addEventListener("wheel", wheel, { passive: false });
    for (const name of gestures) element.addEventListener(name, gesture);
    return () => {
      element.removeEventListener("wheel", wheel);
      for (const name of gestures) element.removeEventListener(name, gesture);
    };
  }, [frame]);

  // Pointers on the frame: where each is, what they are doing, and the press and tap that may
  // become a double tap.
  const pointers = useRef(
    new Map<number, { x: number; y: number; touch: boolean }>(),
  );
  const gesture = useRef<Gesture | null>(null);
  const press = useRef<{
    id: number;
    x: number;
    y: number;
    time: number;
    moved: boolean;
    /** Zoomed in, a press on the divider is the divider's, never half of a double tap. */
    divider: boolean;
  } | null>(null);
  const lastTap = useRef<{ x: number; y: number; time: number } | null>(null);

  const onDivider = (event: PointerEvent) =>
    (event.target as Element).closest("[data-divider], [data-divider-zone]") !==
    null;

  function startPan(event: PointerEvent<HTMLDivElement>) {
    gesture.current = {
      kind: "pan",
      id: event.pointerId,
      x: event.clientX,
      y: event.clientY,
    };
    // As the divider's press does: the mouse keeps the page from taking focus, and the handle
    // takes it, so the keys go on from here.
    if (event.pointerType === "mouse") event.preventDefault();
    event.currentTarget.setPointerCapture(event.pointerId);
    frame.current
      ?.querySelector<HTMLElement>("[data-divider]")
      ?.focus({ preventScroll: true });
  }

  function startPinch(event: PointerEvent<HTMLDivElement>) {
    const [first, second] = [...pointers.current.entries()].filter(
      ([, pointer]) => pointer.touch,
    );
    const a = first[1];
    const b = second[1];
    gesture.current = {
      kind: "pinch",
      ids: [first[0], second[0]],
      distance: Math.hypot(a.x - b.x, a.y - b.y),
      x: (a.x + b.x) / 2,
      y: (a.y + b.y) / 2,
    };
    press.current = null;
    lastTap.current = null;
    cancelDivider();
    event.currentTarget.setPointerCapture(event.pointerId);
  }

  function pinchMove(g: Extract<Gesture, { kind: "pinch" }>) {
    const a = pointers.current.get(g.ids[0]);
    const b = pointers.current.get(g.ids[1]);
    if (!a || !b) return;
    const distance = Math.hypot(a.x - b.x, a.y - b.y);
    const x = (a.x + b.x) / 2;
    const y = (a.y + b.y) / 2;
    const ratio = g.distance > 0 && distance > 0 ? distance / g.distance : 1;
    // About the middle as it was, then moved with it, so the picture point that was between
    // the fingers is between them still.
    const at = pointIn(g.x, g.y);
    const box = frame.current;
    const width = box?.clientWidth || 1;
    const height = box?.clientHeight || 1;
    const dx = (x - g.x) / width;
    const dy = (y - g.y) / height;
    g.distance = distance;
    g.x = x;
    g.y = y;
    change((view) =>
      panBy(zoomAbout(view, view.zoom * ratio, at.x, at.y), dx, dy),
    );
  }

  /** A press and release that moved little and quickly is a tap; two close together, a double. */
  function endPress(event: PointerEvent<HTMLDivElement>) {
    const was = press.current;
    if (was?.id !== event.pointerId) return false;
    press.current = null;
    // Asked at the press: the release goes to whatever captured the pointer, the frame.
    if (was.moved || was.divider || event.timeStamp - was.time > TAP_MS) {
      return false;
    }
    const before = lastTap.current;
    const double =
      before !== null &&
      event.timeStamp - before.time < DOUBLE_MS &&
      Math.hypot(event.clientX - before.x, event.clientY - before.y) <
        DOUBLE_PX;
    lastTap.current = double
      ? null
      : { x: event.clientX, y: event.clientY, time: event.timeStamp };
    return double;
  }

  function forget(event: PointerEvent<HTMLDivElement>) {
    pointers.current.delete(event.pointerId);
    const g = gesture.current;
    if (
      g &&
      (g.kind === "pan"
        ? g.id === event.pointerId
        : g.ids.includes(event.pointerId))
    ) {
      gesture.current = null;
    }
    if (press.current?.id === event.pointerId) press.current = null;
  }

  /**
   * The frame's pointer handlers, with the zoom's gestures in front of `divider`'s: a press,
   * move or release the zoom takes is not passed on.
   */
  function route(divider: Pointers): Pointers {
    return {
      onPointerDown(event) {
        // Only the primary mouse button presses: two right clicks are not a double click.
        if (event.pointerType === "mouse" && event.button !== 0) return;
        pointers.current.set(event.pointerId, {
          x: event.clientX,
          y: event.clientY,
          touch: event.pointerType === "touch",
        });
        const touches = [...pointers.current.values()].filter((p) => p.touch);
        if (event.pointerType === "touch" && touches.length === 2) {
          startPinch(event);
          return;
        }
        // A second pointer of any other kind, or a third finger, is nobody's.
        if (pointers.current.size > 1) return;
        press.current = {
          id: event.pointerId,
          x: event.clientX,
          y: event.clientY,
          time: event.timeStamp,
          moved: false,
          divider: zoomed && onDivider(event),
        };
        const primary = event.pointerType !== "mouse" || event.button === 0;
        if (zoomed && primary && !onDivider(event)) {
          startPan(event);
          return;
        }
        divider.onPointerDown(event);
      },
      onPointerMove(event) {
        const pointer = pointers.current.get(event.pointerId);
        if (pointer) {
          pointer.x = event.clientX;
          pointer.y = event.clientY;
        }
        const was = press.current;
        if (
          was?.id === event.pointerId &&
          Math.hypot(event.clientX - was.x, event.clientY - was.y) > TAP_PX
        ) {
          was.moved = true;
        }
        const g = gesture.current;
        if (g?.kind === "pinch") {
          if (g.ids.includes(event.pointerId)) pinchMove(g);
          return;
        }
        if (g?.kind === "pan") {
          if (g.id !== event.pointerId) return;
          const box = frame.current;
          const dx = (event.clientX - g.x) / (box?.clientWidth || 1);
          const dy = (event.clientY - g.y) / (box?.clientHeight || 1);
          g.x = event.clientX;
          g.y = event.clientY;
          change((view) => panBy(view, dx, dy));
          return;
        }
        divider.onPointerMove(event);
      },
      onPointerUp(event) {
        if (event.pointerType === "mouse" && event.button !== 0) return;
        const double = endPress(event);
        const g = gesture.current;
        pointers.current.delete(event.pointerId);
        if (g?.kind === "pinch") {
          if (!g.ids.includes(event.pointerId)) return;
          // The finger that stays carries on as a pan, which at the whole frame moves nothing.
          gesture.current = null;
          const [id, rest] = [...pointers.current.entries()][0] ?? [];
          if (id !== undefined && rest) {
            gesture.current = { kind: "pan", id, x: rest.x, y: rest.y };
          }
          return;
        }
        if (g?.kind === "pan") {
          if (g.id !== event.pointerId) return;
          gesture.current = null;
        } else {
          divider.onPointerUp(event);
        }
        if (double) {
          const at = pointIn(event.clientX, event.clientY);
          change(
            (view) =>
              view.zoom > MIN_ZOOM
                ? WHOLE_FRAME
                : zoomAbout(view, DOUBLE_TAP_ZOOM, at.x, at.y),
            true,
          );
        }
      },
      onPointerCancel(event) {
        forget(event);
        divider.onPointerCancel(event);
      },
      onLostPointerCapture(event) {
        forget(event);
        divider.onLostPointerCapture(event);
      },
    };
  }

  /**
   * `+` and `-` zoom and `0` goes back to the whole frame, from anywhere in the frame; the
   * arrows move the picture, but only from a zoom button while zoomed, where they move
   * nothing else: on the divider they move the divider, and elsewhere they seek. True if the
   * key was the zoom's.
   */
  function onKeyDown(event: KeyboardEvent<HTMLElement>) {
    if (event.altKey || event.ctrlKey || event.metaKey) return false;
    const arrows: Record<string, [number, number]> = {
      ArrowLeft: [1, 0],
      ArrowRight: [-1, 0],
      ArrowUp: [0, 1],
      ArrowDown: [0, -1],
    };
    const arrow = arrows[event.key];
    if (arrow) {
      const target = event.target as Element;
      if (!zoomed || !target.closest("[data-zoom-controls]")) return false;
      const step = event.shiftKey ? PAN_LARGE_STEP : PAN_STEP;
      change((view) => panBy(view, arrow[0] * step, arrow[1] * step), true);
    } else if (event.key === "+" || event.key === "=") zoomIn();
    else if (event.key === "-" || event.key === "_") zoomOut();
    else if (event.key === "0") reset();
    else return false;
    event.preventDefault();
    event.stopPropagation();
    return true;
  }

  // Said once the zoom has settled, and never for the zoom the page opens with.
  const [announcement, setAnnouncement] = useState("");
  const announced = useRef<number>(MIN_ZOOM);
  useEffect(() => {
    const timer = window.setTimeout(() => {
      if (state.zoom === announced.current) return;
      announced.current = state.zoom;
      setAnnouncement(
        state.zoom === MIN_ZOOM
          ? "Zoom 1×, the whole frame"
          : `Zoom ${zoomLabel(state.zoom)}`,
      );
    }, ANNOUNCE_MS);
    return () => window.clearTimeout(timer);
  }, [state.zoom]);

  const layerStyle: CSSProperties = {
    transform: viewTransform(state),
    transition: state.smooth && !reduced ? SMOOTH : "none",
    willChange: busy ? "transform" : undefined,
  };

  return {
    zoomed,
    label: zoomLabel(state.zoom),
    canZoomIn: state.zoom < MAX_ZOOM,
    layerStyle,
    announcement,
    zoomIn,
    zoomOut,
    reset,
    route,
    onKeyDown,
  };
}
