"use client";

import {
  createContext,
  type KeyboardEvent,
  type PointerEvent,
  type ReactNode,
  useCallback,
  useContext,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
} from "react";
import {
  ChevronLeft,
  ChevronRight,
  Maximize2,
  X,
  ZoomIn,
  ZoomOut,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { useReducedMotion } from "./use-reduced-motion";
import { CHIP } from "./video-controls";

/** One picture the viewer can show: the file it opens, which is the large one. */
export type ZoomItem = {
  src: string;
  alt: string;
  caption?: string;
  /** The small file the page already shows, put up while the large one arrives. */
  preview?: string;
  /** The size of the file at `src`, in pixels. */
  width: number;
  height: number;
};

type Entry = { group: string; items: ZoomItem[]; element: HTMLElement };
type Session = {
  id: number;
  items: ZoomItem[];
  index: number;
  trigger: HTMLElement;
};
type Viewer = {
  register: (id: string, entry: Entry) => () => void;
  open: (id: string) => void;
};

const ViewerContext = createContext<Viewer | null>(null);

/** Zoom is from the whole picture, fitted to the screen, to sixteen times that, as in the demo. */
const MAX_ZOOM = 16;
const ZOOM_STEP = 2;
/** A double-click goes to the picture's own pixels, or three times the whole picture, if more. */
const DOUBLE_CLICK_ZOOM = 3;
/** Air kept around the whole picture, in pixels. */
const PAD = 16;
/** The longest gap between two taps that make a double tap, and how far apart they may land. */
const DOUBLE_TAP_MS = 320;
const DOUBLE_TAP_PX = 30;
/** A drag shorter than this is a tap; a horizontal one longer than SWIPE_PX pages. */
const TAP_SLOP_PX = 4;
const SWIPE_PX = 60;
const EASE = "ease-[cubic-bezier(0.23,1,0.32,1)]";

type View = { zoom: number; x: number; y: number; smooth: boolean };
type Point = { x: number; y: number };
type Gesture =
  | { kind: "pan"; origin: Point; view: Point; moved: boolean; at: number }
  | { kind: "pinch"; distance: number; zoom: number; mid: Point; view: Point };

const between = (value: number, low: number, high: number) =>
  Math.min(Math.max(value, low), high);
const distance = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y);

/** Keeps the picture over the stage: no panning past an edge, and centered where it fits. */
function clampView(
  view: View,
  fit: number,
  item: ZoomItem,
  size: { w: number; h: number },
): View {
  const zoom = between(view.zoom, 1, MAX_ZOOM);
  const overW = Math.max(0, (item.width * fit * zoom - size.w) / 2);
  const overH = Math.max(0, (item.height * fit * zoom - size.h) / 2);
  return {
    zoom,
    x: between(view.x, -overW, overW),
    y: between(view.y, -overH, overH),
    smooth: view.smooth,
  };
}

function zoomLabel(zoom: number) {
  return `${Number(zoom.toFixed(zoom < 10 ? 1 : 0))}×`;
}

/** An icon button on the viewer's dark stage: Paper White ink, a ring that shows on Obsidian. */
const STAGE_BUTTON =
  "text-background/90 hover:bg-background/15 focus-visible:ring-background relative inline-flex size-9 shrink-0 items-center justify-center rounded-md transition-[background-color,scale] duration-150 select-none active:scale-[0.97] focus-visible:ring-2 focus-visible:outline-none aria-disabled:opacity-35 aria-disabled:hover:bg-transparent aria-disabled:active:scale-100 motion-reduce:transition-none after:absolute after:-inset-1 after:content-['']";

/**
 * The stage inside the dialog: a header with the counter and the zoom, the picture between
 * two arrows, and its caption. The picture is the stage's whole area, clipped at its edges.
 */
function Stage({
  session,
  onClose,
}: {
  session: Session;
  onClose: () => void;
}) {
  const { items } = session;
  const [index, setIndex] = useState(session.index);
  const item = items[index];
  const [size, setSize] = useState({ w: 0, h: 0 });
  const [view, setView] = useState<View>({
    zoom: 1,
    x: 0,
    y: 0,
    smooth: false,
  });
  const [dragging, setDragging] = useState(false);
  const reduced = useReducedMotion();
  const stage = useRef<HTMLDivElement>(null);
  const box = useRef<HTMLDivElement>(null);
  const pointers = useRef(new Map<number, Point>());
  const gesture = useRef<Gesture | null>(null);
  const lastTap = useRef<(Point & { at: number }) | null>(null);

  const fit =
    size.w > 0
      ? Math.max(
          0.01,
          Math.min(
            1,
            (size.w - 2 * PAD) / item.width,
            (size.h - 2 * PAD) / item.height,
          ),
        )
      : 0;
  const shown = clampView(view, fit, item, size);
  // The handlers read the latest of these, since a gesture outlives the render it began in.
  const latest = useRef({ shown, fit, size, item });
  useEffect(() => {
    latest.current = { shown, fit, size, item };
  });

  useEffect(() => {
    const element = stage.current;
    if (!element) return;
    const observer = new ResizeObserver(() =>
      setSize({ w: element.clientWidth, h: element.clientHeight }),
    );
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  /** Zooms to `zoom`, keeping the point `at` (from the stage's center) where it is. */
  const zoomTo = useCallback((zoom: number, at: Point, smooth: boolean) => {
    const { shown, fit, size, item } = latest.current;
    const next = between(zoom, 1, MAX_ZOOM);
    const ratio = next / shown.zoom;
    setView(
      clampView(
        {
          zoom: next,
          x: at.x - (at.x - shown.x) * ratio,
          y: at.y - (at.y - shown.y) * ratio,
          smooth,
        },
        fit,
        item,
        size,
      ),
    );
  }, []);

  /** Where a pointer is, from the stage's center. */
  const fromCenter = (event: { clientX: number; clientY: number }): Point => {
    const rect = stage.current!.getBoundingClientRect();
    return {
      x: event.clientX - rect.left - rect.width / 2,
      y: event.clientY - rect.top - rect.height / 2,
    };
  };

  // The wheel zooms about the pointer. React listens to it passively, which cannot stop the
  // page from scrolling, so this listener is the browser's own.
  useEffect(() => {
    const element = stage.current;
    if (!element) return;
    const onWheel = (event: WheelEvent) => {
      event.preventDefault();
      const lines =
        event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? 100 : 1;
      // A trackpad pinch arrives as a wheel with Ctrl held and small deltas.
      const rate = event.ctrlKey ? 0.01 : 0.002;
      const rect = element.getBoundingClientRect();
      zoomTo(
        latest.current.shown.zoom * Math.exp(-event.deltaY * lines * rate),
        {
          x: event.clientX - rect.left - rect.width / 2,
          y: event.clientY - rect.top - rect.height / 2,
        },
        false,
      );
    };
    element.addEventListener("wheel", onWheel, { passive: false });
    return () => element.removeEventListener("wheel", onWheel);
  }, [zoomTo]);

  const page = (by: number) =>
    setIndex((current) => between(current + by, 0, items.length - 1));

  function toggleZoom(at: Point) {
    const { shown, fit } = latest.current;
    if (shown.zoom > 1.01) zoomTo(1, at, true);
    else zoomTo(Math.max(DOUBLE_CLICK_ZOOM, 1 / fit), at, true);
  }

  function onPointerDown(event: PointerEvent<HTMLDivElement>) {
    if (event.pointerType === "mouse" && event.button !== 0) return;
    // The arrows are inside the stage; a press on one is theirs.
    if ((event.target as Element).closest("button")) return;
    try {
      event.currentTarget.setPointerCapture(event.pointerId);
    } catch {
      // A pointer the browser has already dropped; the gesture still works without capture.
    }
    pointers.current.set(event.pointerId, fromCenter(event));
    const points = [...pointers.current.values()];
    const { shown } = latest.current;
    if (points.length === 1) {
      gesture.current = {
        kind: "pan",
        origin: points[0],
        view: { x: shown.x, y: shown.y },
        moved: false,
        at: event.timeStamp,
      };
    } else if (points.length === 2) {
      gesture.current = {
        kind: "pinch",
        distance: distance(points[0], points[1]) || 1,
        zoom: shown.zoom,
        mid: {
          x: (points[0].x + points[1].x) / 2,
          y: (points[0].y + points[1].y) / 2,
        },
        view: { x: shown.x, y: shown.y },
      };
    }
  }

  function onPointerMove(event: PointerEvent<HTMLDivElement>) {
    if (!pointers.current.has(event.pointerId)) return;
    pointers.current.set(event.pointerId, fromCenter(event));
    const current = gesture.current;
    if (!current) return;
    const points = [...pointers.current.values()];
    const { shown, fit, size, item } = latest.current;
    if (current.kind === "pan" && points.length === 1) {
      const dx = points[0].x - current.origin.x;
      const dy = points[0].y - current.origin.y;
      if (!current.moved && Math.hypot(dx, dy) < TAP_SLOP_PX) return;
      current.moved = true;
      setDragging(true);
      setView(
        clampView(
          {
            ...shown,
            x: current.view.x + dx,
            y: current.view.y + dy,
            smooth: false,
          },
          fit,
          item,
          size,
        ),
      );
    } else if (current.kind === "pinch" && points.length === 2) {
      const zoom = between(
        (current.zoom * distance(points[0], points[1])) / current.distance,
        1,
        MAX_ZOOM,
      );
      const mid = {
        x: (points[0].x + points[1].x) / 2,
        y: (points[0].y + points[1].y) / 2,
      };
      // The point of the picture that was under the fingers stays under them.
      const ratio = zoom / current.zoom;
      setView(
        clampView(
          {
            zoom,
            x: mid.x - (current.mid.x - current.view.x) * ratio,
            y: mid.y - (current.mid.y - current.view.y) * ratio,
            smooth: false,
          },
          fit,
          item,
          size,
        ),
      );
    }
  }

  function onPointerEnd(event: PointerEvent<HTMLDivElement>) {
    const ended = gesture.current;
    if (!pointers.current.delete(event.pointerId)) return;
    const remaining = [...pointers.current.values()];
    if (remaining.length === 0) {
      setDragging(false);
      gesture.current = null;
    } else {
      // A pinch that lets go of one finger carries on as a pan with the other.
      const { shown } = latest.current;
      gesture.current = {
        kind: "pan",
        origin: remaining[0],
        view: { x: shown.x, y: shown.y },
        moved: true,
        at: event.timeStamp,
      };
    }
    if (
      event.type !== "pointerup" ||
      ended?.kind !== "pan" ||
      remaining.length > 0
    ) {
      return;
    }
    const end = fromCenter(event);
    const { shown } = latest.current;
    if (ended.moved) {
      // A flick sideways over the whole picture pages, as on a phone's gallery.
      const dx = end.x - ended.origin.x;
      const dy = end.y - ended.origin.y;
      if (
        shown.zoom <= 1.01 &&
        Math.abs(dx) > SWIPE_PX &&
        Math.abs(dx) > 1.5 * Math.abs(dy)
      ) {
        page(dx < 0 ? 1 : -1);
      }
      return;
    }
    if (event.timeStamp - ended.at > 500) return;
    const rect = box.current?.getBoundingClientRect();
    const onPicture =
      rect !== undefined &&
      event.clientX >= rect.left &&
      event.clientX <= rect.right &&
      event.clientY >= rect.top &&
      event.clientY <= rect.bottom;
    // A tap beside the picture closes the viewer, as it does in a lightbox.
    if (!onPicture) {
      onClose();
      return;
    }
    const before = lastTap.current;
    if (
      before &&
      event.timeStamp - before.at < DOUBLE_TAP_MS &&
      distance(before, end) < DOUBLE_TAP_PX
    ) {
      lastTap.current = null;
      toggleZoom(end);
    } else {
      lastTap.current = { ...end, at: event.timeStamp };
    }
  }

  function onKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    if (event.altKey || event.ctrlKey || event.metaKey) return;
    const center = { x: 0, y: 0 };
    const { shown } = latest.current;
    switch (event.key) {
      case "ArrowLeft":
        page(-1);
        break;
      case "ArrowRight":
        page(1);
        break;
      case "+":
      case "=":
        zoomTo(shown.zoom * ZOOM_STEP, center, false);
        break;
      case "-":
      case "_":
        zoomTo(shown.zoom / ZOOM_STEP, center, false);
        break;
      case "0":
        zoomTo(1, center, false);
        break;
      case "Tab": {
        // The page behind the dialog is inert, but the browser would hand the key to its own
        // chrome; keep it in the dialog.
        const controls = [
          ...event.currentTarget.querySelectorAll<HTMLElement>("button"),
        ];
        const first = controls[0];
        const last = controls[controls.length - 1];
        const active = document.activeElement;
        if (
          event.shiftKey &&
          (active === first || !controls.includes(active as HTMLElement))
        ) {
          last.focus();
        } else if (!event.shiftKey && active === last) {
          first.focus();
        } else {
          return;
        }
        break;
      }
      default:
        return;
    }
    event.preventDefault();
  }

  const label = zoomLabel(shown.zoom);
  const scale = fit * shown.zoom;
  const multiple = items.length > 1;
  const caption = item.caption ?? item.alt;

  return (
    <div className="contents" onKeyDown={onKeyDown}>
      <header className="flex h-14 items-center justify-between gap-3 px-3 sm:px-4">
        <span
          aria-hidden
          className="text-background/70 font-mono text-xs tabular-nums"
        >
          {multiple ? `${index + 1} / ${items.length}` : null}
        </span>
        <div className="flex items-center gap-1">
          <div
            role="group"
            aria-label="Zoom"
            title="Scroll or pinch to zoom, double-click to zoom in or back. Zoomed in, drag to look around. The + and - keys zoom, 0 shows the whole picture."
            className="flex items-center gap-1"
          >
            <button
              type="button"
              aria-label="Zoom out"
              aria-disabled={shown.zoom <= 1}
              onClick={() =>
                shown.zoom > 1 &&
                zoomTo(shown.zoom / ZOOM_STEP, { x: 0, y: 0 }, true)
              }
              className={STAGE_BUTTON}
            >
              <ZoomOut aria-hidden className="size-4" />
            </button>
            <button
              type="button"
              aria-label={`Zoom ${label}, show the whole picture`}
              aria-disabled={shown.zoom <= 1}
              onClick={() => shown.zoom > 1 && zoomTo(1, { x: 0, y: 0 }, true)}
              className={cn(
                STAGE_BUTTON,
                "w-12 font-mono text-xs tabular-nums",
              )}
            >
              {label}
            </button>
            <button
              type="button"
              aria-label="Zoom in"
              aria-disabled={shown.zoom >= MAX_ZOOM}
              onClick={() =>
                shown.zoom < MAX_ZOOM &&
                zoomTo(shown.zoom * ZOOM_STEP, { x: 0, y: 0 }, true)
              }
              className={STAGE_BUTTON}
            >
              <ZoomIn aria-hidden className="size-4" />
            </button>
          </div>
          <button
            type="button"
            aria-label="Close"
            data-autofocus
            onClick={onClose}
            className={cn(STAGE_BUTTON, "ml-2")}
          >
            <X aria-hidden className="size-5" />
          </button>
        </div>
      </header>

      <div
        ref={stage}
        tabIndex={-1}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerEnd}
        onPointerCancel={onPointerEnd}
        data-dragging={dragging ? "" : undefined}
        className="relative min-h-0 touch-none overflow-hidden outline-none select-none"
      >
        {size.w > 0 ? (
          <div
            ref={box}
            data-viewer-image
            data-smooth={shown.smooth && !reduced ? "" : undefined}
            className={cn(
              "absolute top-1/2 left-1/2 data-smooth:transition-transform data-smooth:duration-200",
              EASE,
              dragging
                ? "cursor-grabbing"
                : shown.zoom > 1
                  ? "cursor-grab"
                  : "cursor-zoom-in",
            )}
            style={{
              width: item.width,
              height: item.height,
              marginLeft: -item.width / 2,
              marginTop: -item.height / 2,
              transform: `translate(${shown.x}px, ${shown.y}px) scale(${scale})`,
            }}
          >
            <StageImage
              key={item.src}
              item={item}
              pixelated={scale >= 3}
              onLoaded={() => {
                // The next picture of the set, so paging does not wait for the network.
                for (const near of [items[index - 1], items[index + 1]]) {
                  if (near) new Image().src = near.src;
                }
              }}
            />
          </div>
        ) : null}
        {multiple ? (
          <>
            <button
              type="button"
              aria-label="Previous picture"
              aria-disabled={index === 0}
              onClick={() => page(-1)}
              className={cn(
                STAGE_BUTTON,
                "bg-foreground/60 absolute top-1/2 left-2 size-11 -translate-y-1/2 sm:left-4",
              )}
            >
              <ChevronLeft aria-hidden className="size-6" />
            </button>
            <button
              type="button"
              aria-label="Next picture"
              aria-disabled={index === items.length - 1}
              onClick={() => page(1)}
              className={cn(
                STAGE_BUTTON,
                "bg-foreground/60 absolute top-1/2 right-2 size-11 -translate-y-1/2 sm:right-4",
              )}
            >
              <ChevronRight aria-hidden className="size-6" />
            </button>
          </>
        ) : null}
      </div>

      <footer className="text-background/85 flex min-h-[4.5rem] items-center justify-center px-6 py-3 text-center text-sm text-pretty">
        <p>{caption}</p>
        <p role="status" className="sr-only">
          {multiple ? `Picture ${index + 1} of ${items.length}. ` : ""}
          {caption}
        </p>
      </footer>
    </div>
  );
}

function StageImage({
  item,
  pixelated,
  onLoaded,
}: {
  item: ZoomItem;
  pixelated: boolean;
  onLoaded: () => void;
}) {
  const [loaded, setLoaded] = useState(false);
  return (
    <>
      {item.preview && !loaded ? (
        // eslint-disable-next-line @next/next/no-img-element -- the page's own small file
        <img
          src={item.preview}
          alt=""
          draggable={false}
          className="absolute inset-0 size-full"
        />
      ) : null}
      {/* eslint-disable-next-line @next/next/no-img-element -- already sized WebP */}
      <img
        src={item.src}
        alt={item.alt}
        width={item.width}
        height={item.height}
        draggable={false}
        onLoad={() => {
          setLoaded(true);
          onLoaded();
        }}
        className={cn(
          "absolute inset-0 size-full",
          item.preview && !loaded && "opacity-0",
          pixelated && "[image-rendering:pixelated]",
        )}
      />
    </>
  );
}

/**
 * Mount once, around the page. Any `Zoomable` or `ZoomButton` below it opens a full-screen
 * viewer on its own set of pictures, a group, paged in the order they come on the page.
 *
 * The viewer is a modal `<dialog>`, so the browser inerts the page behind it and Escape
 * closes it; the dialog moves focus to Close on opening and gives it back to the control that
 * opened it. The picture zooms with the wheel, a pinch or +/-, pans by drag and goes between
 * the whole picture and a closer look on a double click or tap. The arrows, the buttons or a
 * sideways flick page through the group, and the zoom is kept from one picture to the next so
 * two frames can be compared in place.
 */
export function ViewerProvider({ children }: { children: ReactNode }) {
  const entries = useRef(new Map<string, Entry>());
  const opened = useRef(0);
  const dialog = useRef<HTMLDialogElement>(null);
  const [session, setSession] = useState<Session | null>(null);

  const viewer = useMemo<Viewer>(
    () => ({
      register(id, entry) {
        entries.current.set(id, entry);
        return () => {
          entries.current.delete(id);
        };
      },
      open(id) {
        const entry = entries.current.get(id);
        if (!entry) return;
        // The group in page order, however its members registered.
        const group = [...entries.current.values()]
          .filter((other) => other.group === entry.group)
          .sort((a, b) =>
            a.element.compareDocumentPosition(b.element) &
            Node.DOCUMENT_POSITION_FOLLOWING
              ? -1
              : 1,
          );
        opened.current += 1;
        setSession({
          id: opened.current,
          items: group.flatMap((other) => other.items),
          index: group
            .slice(0, group.indexOf(entry))
            .reduce((count, other) => count + other.items.length, 0),
          trigger: entry.element,
        });
      },
    }),
    [],
  );

  useEffect(() => {
    const element = dialog.current;
    if (!session || !element || element.open) return;
    element.showModal();
    element.querySelector<HTMLElement>("[data-autofocus]")?.focus();
  }, [session]);

  // No page scroll behind it. The dialog is opaque, so the page widening by its scrollbar's
  // width is not seen.
  const isOpen = session !== null;
  useEffect(() => {
    if (!isOpen) return;
    const root = document.documentElement;
    const was = root.style.overflow;
    root.style.overflow = "hidden";
    return () => {
      root.style.overflow = was;
    };
  }, [isOpen]);

  return (
    <ViewerContext.Provider value={viewer}>
      {children}
      <dialog
        ref={dialog}
        aria-label="Picture viewer"
        onClose={() => {
          const trigger = session?.trigger;
          setSession(null);
          trigger?.focus({ preventScroll: true });
        }}
        className="bg-foreground text-background fixed inset-0 m-0 h-dvh max-h-none w-dvw max-w-none grid-rows-[auto_minmax(0,1fr)_auto] overscroll-contain border-0 p-0 open:grid open:animate-in open:duration-150 open:fade-in-0 open:motion-reduce:animate-none"
      >
        {session ? (
          <Stage
            key={session.id}
            session={session}
            onClose={() => dialog.current?.close()}
          />
        ) : null}
      </dialog>
    </ViewerContext.Provider>
  );
}

/** Puts a control into a group, and returns what it needs to open the viewer. */
function useZoom(group: string, items: ZoomItem[]) {
  const viewer = useContext(ViewerContext);
  const id = useId();
  const element = useRef<HTMLButtonElement>(null);
  const key = JSON.stringify(items);
  useEffect(() => {
    const target = element.current;
    if (!viewer || !target) return;
    return viewer.register(id, {
      group,
      items: JSON.parse(key) as ZoomItem[],
      element: target,
    });
  }, [viewer, id, group, key]);
  return {
    ref: element,
    enabled: viewer !== null,
    open: () => viewer?.open(id),
  };
}

type ZoomableProps = {
  /** Pictures with the same group page together, in page order. */
  group: string;
  /** The large file the viewer opens. */
  src: string;
  alt: string;
  caption?: string;
  /** The small file the child shows, put up in the viewer until `src` arrives. */
  preview?: string;
  /** The size of `src`, in pixels. */
  width: number;
  height: number;
  className?: string;
  /** The thumbnail: an `img`. */
  children: ReactNode;
};

/**
 * Wraps a picture in a button that opens it in the viewer. The button is named by the
 * picture's alt text, and a small corner mark shows on hover and focus, and always on a
 * touch screen, where there is no hover to show it.
 */
export function Zoomable({
  group,
  src,
  alt,
  caption,
  preview,
  width,
  height,
  className,
  children,
}: ZoomableProps) {
  const { ref, enabled, open } = useZoom(group, [
    { src, alt, caption, preview, width, height },
  ]);
  if (!enabled) return <>{children}</>;
  return (
    <button
      ref={ref}
      type="button"
      aria-haspopup="dialog"
      aria-label={`Open full size: ${alt}`}
      onClick={open}
      className={cn(
        "group/zoom focus-visible:ring-ring relative block w-full cursor-zoom-in rounded-md focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-offset-white focus-visible:outline-none",
        className,
      )}
    >
      {children}
      <span
        aria-hidden
        className="bg-background/90 text-foreground pointer-events-none absolute right-2 bottom-2 grid size-7 place-items-center rounded-sm opacity-0 transition-opacity duration-150 group-hover/zoom:opacity-100 group-focus-visible/zoom:opacity-100 motion-reduce:transition-none [@media(hover:none)]:opacity-100"
      >
        <Maximize2 className="size-3.5" />
      </span>
    </button>
  );
}

/**
 * A chip over a picture that opens a set of pictures, for a frame that cannot be a button
 * itself, such as a slider. It stops a press from reaching the frame beneath it.
 */
export function ZoomButton({
  group,
  items,
  label,
  className,
}: {
  group: string;
  items: ZoomItem[];
  label: string;
  className?: string;
}) {
  const { ref, enabled, open } = useZoom(group, items);
  if (!enabled) return null;
  return (
    <button
      ref={ref}
      type="button"
      aria-haspopup="dialog"
      aria-label={label}
      title={label}
      onClick={open}
      onPointerDown={(event) => event.stopPropagation()}
      className={cn(CHIP, "size-9 cursor-pointer", className)}
    >
      <Maximize2 aria-hidden className="size-4" />
    </button>
  );
}
