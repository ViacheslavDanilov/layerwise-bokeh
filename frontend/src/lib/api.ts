/**
 * Client for the sequence API.
 *
 * Everything the interface knows about streams comes from what the server lists
 * rather than from constants here, so a stream that appears later (bokeh, added to a
 * sequence that had none) shows in the interface without a change on this side.
 */

const SAME_ORIGIN = process.env.NEXT_PUBLIC_LAYERWISE_SAME_ORIGIN === "1";
const BASE = SAME_ORIGIN
  ? "/api"
  : (process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:8000");

export type LibraryInfo = {
  id: string;
  /** The library's directory. Two libraries built by one estimator differ only here. */
  name: string;
  n_foregrounds: number;
  n_backgrounds: number;
  depth_estimator: string | null;
  asset_size: number | null;
};

export type StreamInfo = {
  url: string;
  /** The colormaps the stream can be shown in, empty when it has one rendering. */
  colormaps: string[];
  /** Which of `colormaps` `url` already renders. */
  default: string | null;
  /** The stream drawn over the frames it describes, for the occlusion mask, or null. */
  overlay: string | null;
  /** The same motion the other way, for the optical flow and the occlusion mask: where
   *  each pixel came from rather than where it goes, and what the previous frame does not
   *  show rather than the next. Null for every other stream. */
  backward: string | null;
  /** The backward stream drawn over the frames, as `overlay` is the forward one: for the
   *  occlusion mask, or null. */
  overlay_backward: string | null;
};

/** Where a sequence's downloads are, relative to the API like `StreamInfo.url`. Both are
 *  attachments. */
type Downloads = {
  /** One video of every stream, in the Hub card's layout. */
  grid: string;
  /** A zip of every stream's video and the grid. */
  archive: string;
};

export type Sequence = {
  id: string;
  /** The id of the library it came from, which the picker may since have left. */
  library: string;
  cached: boolean;
  seed: number;
  frames: number;
  size: number;
  /** k, the blur radius the bokeh stream is rendered at: in pixels at a 1024 px width, one
   *  unit of disparity from the focus. Named whether or not the sequence has bokeh yet. */
  bokeh_strength: number;
  n_objects: number;
  /** One hex color per object, in alpha page order. The mask legend reads these
   *  rather than keeping a copy of the palette, so it cannot drift from the video. */
  object_colors: string[];
  streams: Record<string, StreamInfo>;
  downloads: Downloads;
};

/** One step of a generation as the API reports it, and how far it has got. */
export type GenerationStep = {
  /** `sampling`, `frames`, `flow` or `bokeh`; a later API may add more. */
  step: string;
  done: number;
  total: number;
};

export type SequenceParams = {
  /** A library id from `fetchLibraries`. */
  library: string;
  seed: number;
  frames: number;
  size: number;
  n_objects_min: number;
  n_objects_max: number;
  /** k, the bokeh's blur radius in pixels at a 1024 px width, one unit of disparity from
   *  the focus. It names the sequence, as the seed does. */
  bokeh_strength: number;
};

/** An error the interface can show verbatim. The API puts its reason in `detail`. */
export class ApiError extends Error {
  /** The server could not be reached or dropped the connection, as against refusing a request. */
  readonly down: boolean;

  constructor(message: string, down = false) {
    super(message);
    this.name = "ApiError";
    this.down = down;
  }
}

/** What a visitor reads when the server is down behind the proxy, which answers for it. */
const NOT_ANSWERING =
  "The demo server is not answering. Try again in a minute.";

async function readError(response: Response): Promise<never> {
  let detail: string | undefined;
  try {
    const body = await response.json();
    if (typeof body?.detail === "string") {
      detail = body.detail;
    } else if (Array.isArray(body?.detail) && body.detail[0]?.msg) {
      // FastAPI's validation errors arrive as a list of per-field objects.
      detail = body.detail.map((e: { msg: string }) => e.msg).join("; ");
    }
  } catch {
    // A response with no JSON body, such as a proxy's Bad Gateway page, has no reason of
    // the API's own: the status decides below.
  }
  // 502 to 504 are a gateway speaking for a server that is not there.
  const gateway = [502, 503, 504].includes(response.status);
  if (detail === undefined) {
    detail = gateway
      ? NOT_ANSWERING
      : response.statusText || `The request failed (${response.status}).`;
  }
  throw new ApiError(detail, gateway && detail === NOT_ANSWERING);
}

/** Turn a failed connection into the one thing the person can act on. */
function unreachable(cause: unknown): never {
  if (SAME_ORIGIN) {
    throw new ApiError(NOT_ANSWERING, true);
  }
  throw new ApiError(
    `Cannot reach the API at ${BASE}. Start it with "uv run uvicorn layerwise_bokeh.api.main:app" ` +
      `from backend/, or set NEXT_PUBLIC_API_URL. (${String(cause)})`,
    true,
  );
}

/** A library's depth estimator, readable even when Stage A recorded none or the library
 *  is no longer mounted. */
export function estimatorName(library: LibraryInfo | null): string {
  return library?.depth_estimator ?? "unknown estimator";
}

/** A library's directory, when it says more than its estimator: a directory is often
 *  named after its estimator, and then naming both says nothing. */
export function libraryDirectory(library: LibraryInfo | null): string | null {
  return library && library.name !== estimatorName(library)
    ? library.name
    : null;
}

/** How the page names a library outside the picker, so two libraries from one estimator
 *  are told apart. */
export function libraryLabel(library: LibraryInfo | null): string {
  const directory = libraryDirectory(library);
  return directory
    ? `${estimatorName(library)}, ${directory}`
    : estimatorName(library);
}

/** Every mounted library, in the order the picker lists them. */
export async function fetchLibraries(
  signal?: AbortSignal,
): Promise<LibraryInfo[]> {
  let response: Response;
  try {
    response = await fetch(`${BASE}/libraries`, { signal });
  } catch (cause) {
    if (cause instanceof DOMException && cause.name === "AbortError")
      throw cause;
    unreachable(cause);
  }
  if (!response.ok) await readError(response);
  return response.json();
}

const NDJSON = "application/x-ndjson";

/**
 * Generate a sequence, hearing how it goes.
 *
 * The API streams one JSON object a line when asked for NDJSON: the steps it will take,
 * progress, then the sequence or an error. `onSteps` hears all the steps each time one
 * moves, each at its latest count, the ones still to come at zero.
 *
 * A busy demo answers at once and sends `queued` lines first, while the request waits for
 * a free slot. `onQueue` hears how many visitors are ahead, 0 for the next one to start,
 * and then `null` when the generation begins, which the first steps or progress line says.
 * `signal` ends the request: a visitor who leaves the page does not keep a place in the line.
 */
export async function createSequence(
  params: SequenceParams,
  onSteps?: (steps: GenerationStep[]) => void,
  onQueue?: (ahead: number | null) => void,
  signal?: AbortSignal,
): Promise<Sequence> {
  let response: Response;
  try {
    response = await fetch(`${BASE}/sequences`, {
      signal,
      method: "POST",
      headers: {
        "content-type": "application/json",
        accept: `${NDJSON}, application/json`,
      },
      body: JSON.stringify(params),
    });
  } catch (cause) {
    if (cause instanceof DOMException && cause.name === "AbortError")
      throw cause;
    unreachable(cause);
  }
  if (!response.ok) await readError(response);
  return readGeneration(response.body!, onSteps, onQueue);
}

async function readGeneration(
  body: ReadableStream<Uint8Array>,
  onSteps?: (steps: GenerationStep[]) => void,
  onQueue?: (ahead: number | null) => void,
): Promise<Sequence> {
  const reader = body.getReader();
  const decoder = new TextDecoder();
  let buffered = "";
  let steps: GenerationStep[] = [];
  let waiting = false;
  for (;;) {
    let chunk: ReadableStreamReadResult<Uint8Array>;
    try {
      chunk = await reader.read();
    } catch (cause) {
      if (cause instanceof DOMException && cause.name === "AbortError")
        throw cause;
      // The connection dropped mid-generation: the API stopped, or the network did.
      throw new ApiError(
        SAME_ORIGIN
          ? "The connection to the demo server dropped while it generated. Try again."
          : `Lost the API at ${BASE} while it generated. (${String(cause)})`,
        true,
      );
    }
    const { value, done } = chunk;
    buffered += decoder.decode(value, { stream: !done });
    const lines = buffered.split("\n");
    // The last piece may be a line still arriving.
    buffered = done ? "" : (lines.pop() ?? "");
    for (const line of lines) {
      if (!line.trim()) continue;
      const event = JSON.parse(line);
      if ("sequence" in event) return event.sequence;
      if ("error" in event) throw new ApiError(event.error.detail);
      if ("queued" in event) {
        // Where the request stands in the line, not progress: the steps stay as they are.
        waiting = true;
        onQueue?.(event.queued.ahead);
        continue;
      }
      if (waiting) {
        waiting = false;
        onQueue?.(null);
      }
      if ("steps" in event) {
        steps = event.steps.map((planned: Omit<GenerationStep, "done">) => ({
          ...planned,
          done: 0,
        }));
      } else {
        steps = steps.map((s) => (s.step === event.step ? event : s));
      }
      onSteps?.(steps);
    }
    if (done) break;
  }
  throw new ApiError(
    "The API closed the stream before the sequence was ready.",
  );
}

/**
 * Absolute URL for a path the API listed, such as `/sequences/<id>/bokeh.mp4`, or for a URL
 * this module already made absolute. `new URL` refuses the relative `/api` as a base, and
 * would drop it before a path that starts with a slash, so the same-origin mode joins the
 * two itself.
 */
function apiUrl(url: string): URL {
  if (!SAME_ORIGIN) return new URL(url, BASE);
  return new URL(
    url.startsWith("/") ? `${BASE}${url}` : url,
    window.location.origin,
  );
}

/**
 * Absolute URL for a stream's video: in `colormap` when the stream takes it and it is not
 * the one the server renders anyway, drawn over the frames when `overlay` is asked for and
 * the stream has one, and the other way when `backward` is asked for and the stream has it.
 * Both together give the backward stream drawn over the frames.
 *
 * The server caches one file per rendering, so switching is a fetch the first time and a
 * file read after that.
 */
export function streamUrl(
  stream: StreamInfo,
  {
    colormap,
    overlay,
    backward,
  }: { colormap?: string; overlay?: boolean; backward?: boolean } = {},
): string {
  if (backward && stream.backward) {
    const direction =
      overlay && stream.overlay_backward
        ? stream.overlay_backward
        : stream.backward;
    return apiUrl(direction).toString();
  }
  if (overlay && stream.overlay) return apiUrl(stream.overlay).toString();
  const url = apiUrl(stream.url);
  if (
    colormap &&
    colormap !== stream.default &&
    stream.colormaps.includes(colormap)
  ) {
    url.searchParams.set("colormap", colormap);
  }
  return url.toString();
}

/**
 * `url` as an attachment: asked with `download=true`, the API names the file and sends it
 * with `Content-Disposition: attachment`, which a link to another origin cannot ask for
 * with its `download` attribute, since a browser ignores that across origins.
 */
export function downloadUrl(url: string): string {
  const attachment = apiUrl(url);
  attachment.searchParams.set("download", "true");
  return attachment.toString();
}

// How long a saved file's object URL is kept after the click, rather than revoked at once:
// a browser may start reading the file a moment after the click returns.
const OBJECT_URL_MS = 40_000;

/** The file name in a response's `Content-Disposition`, if the browser lets the page see it. */
function attachmentName(response: Response): string | null {
  const header = response.headers.get("content-disposition") ?? "";
  const encoded = /filename\*\s*=\s*UTF-8''([^;]+)/i.exec(header)?.[1];
  if (encoded) {
    try {
      return decodeURIComponent(encoded);
    } catch {
      // Not valid percent-encoding: the plain name, if there is one, is the next best.
    }
  }
  return /filename\s*=\s*"?([^";]+)"?/i.exec(header)?.[1] ?? null;
}

/**
 * Save what the API sends at `url` as a file: a path the API listed, such as
 * `Sequence.downloads`, or an absolute URL from `downloadUrl`.
 *
 * The first request for a grid or a zip waits while the server encodes it, up to tens of
 * seconds. A plain link would leave the person to guess whether anything happened, and a
 * failure would replace the page with the API's JSON. So the file is fetched here: the
 * caller can show that it is under way and say why it failed, and the name is the API's.
 */
export async function saveDownload(url: string): Promise<void> {
  const target = apiUrl(url);
  let response: Response;
  try {
    response = await fetch(target);
  } catch (cause) {
    unreachable(cause);
  }
  if (!response.ok) await readError(response);
  let file: Blob;
  try {
    file = await response.blob();
  } catch (cause) {
    throw new ApiError(
      SAME_ORIGIN
        ? "The connection to the demo server dropped while it sent the file. Try again."
        : `Lost the API at ${BASE} while it sent the file. (${String(cause)})`,
      true,
    );
  }
  const href = URL.createObjectURL(file);
  const link = document.createElement("a");
  link.href = href;
  // The URL's own last segment when the header is hidden from the page or missing.
  link.download =
    attachmentName(response) ?? target.pathname.split("/").pop() ?? "download";
  // In the document, which Firefox needs to follow the click.
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(href), OBJECT_URL_MS);
}
