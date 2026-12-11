/**
 * The math of the compare frame's zoom, with no React in it, so it can be tested alone.
 *
 * A view is how far the frame is zoomed in, from 1, the whole frame, to `MAX_ZOOM`, and which
 * point of the picture is in the middle of the frame, in fractions of the picture's width and
 * height. Fractions, so a frame of any size shows the same region.
 */

/** From the whole frame to four times that. */
export const MIN_ZOOM = 1;
export const MAX_ZOOM = 4;

/** What a zoom button or key multiplies the zoom by: two steps double it, four reach the end. */
export const ZOOM_STEP = Math.SQRT2;

/** Where a double click or a double tap takes the whole frame. */
export const DOUBLE_TAP_ZOOM = 2.5;

export type View = { zoom: number; x: number; y: number };

export const WHOLE_FRAME: View = { zoom: MIN_ZOOM, x: 0.5, y: 0.5 };

/** How near an end a zoom is taken as that end: a step in and the same step out lose a bit. */
const END_SNAP = 1e-9;

/** `view` held inside the picture, so that zoomed in, the frame is always filled. */
export function clampView({ zoom, x, y }: View): View {
  let to = Math.min(Math.max(zoom, MIN_ZOOM), MAX_ZOOM);
  if (to - MIN_ZOOM < END_SNAP) to = MIN_ZOOM;
  if (MAX_ZOOM - to < END_SNAP) to = MAX_ZOOM;
  const half = 0.5 / to;
  return {
    zoom: to,
    x: Math.min(Math.max(x, half), 1 - half),
    y: Math.min(Math.max(y, half), 1 - half),
  };
}

/**
 * `view` zoomed to `zoom`, with the picture point under (`px`, `py`) of the frame, in
 * fractions, left where it is, as far as the picture's edges allow. The middle of the frame
 * by default.
 */
export function zoomAbout(view: View, zoom: number, px = 0.5, py = 0.5): View {
  const to = Math.min(Math.max(zoom, MIN_ZOOM), MAX_ZOOM);
  const by = 1 / view.zoom - 1 / to;
  return clampView({
    zoom: to,
    x: view.x + (px - 0.5) * by,
    y: view.y + (py - 0.5) * by,
  });
}

/** `view` with the picture moved by (`dx`, `dy`), in fractions of the frame. */
export function panBy(view: View, dx: number, dy: number): View {
  return clampView({
    ...view,
    x: view.x - dx / view.zoom,
    y: view.y - dy / view.zoom,
  });
}

/**
 * The transform that shows `view` in a layer the size of the frame: scaled about its top-left
 * corner, then moved so that the view's point lands in the middle of the frame. A translation
 * in percent is of the layer's own size, so one transform serves a frame of any size. The whole
 * frame is no transform at all, so the picture is drawn as it was before there was a zoom.
 */
export function viewTransform({ zoom, x, y }: View) {
  if (zoom === MIN_ZOOM) return "none";
  const tx = (0.5 - x * zoom) * 100;
  const ty = (0.5 - y * zoom) * 100;
  return `translate3d(${tx}%, ${ty}%, 0) scale(${zoom})`;
}

/** The zoom as the frame shows it: short of either end, it never reads as that end. */
export function zoomLabel(zoom: number) {
  const shown = Number(zoom.toFixed(1));
  const inside =
    zoom > MIN_ZOOM && zoom < MAX_ZOOM
      ? Math.min(Math.max(shown, MIN_ZOOM + 0.1), MAX_ZOOM - 0.1)
      : shown;
  return `${inside}×`;
}
