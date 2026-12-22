"""The HTTP surface: which libraries are mounted, and sequences generated on demand.

Decision 7 of the 2026-09-18 design. Generation is synchronous because Stage B is
CPU work measured in seconds, and the sequence id is a hash of the request and the
library, so the cache is the directory on disk and there is no database.

A generated sequence comes with its optical flow and occlusion mask, each forward and
backward, written in the same request.

It comes with its bokeh too, rendered in the same request by the layered renderer, when
torch is installed and ``LAYERWISE_BOKEH_RENDER_BOKEH`` does not turn it off. Without torch,
as in the browser smoke test's install, sequences come without bokeh, and a bokeh stream
written into one later is served once it is there. The layered renderer cannot write it
there, because the API writes no ``layers/``; only a renderer of one's own that needs none
could.
"""

from __future__ import annotations

import importlib.util
import json
import logging
import os
import queue
import re
import tempfile
import threading
import zipfile
from collections.abc import Callable, Iterator
from pathlib import Path
from typing import Annotated, Any, Self

from fastapi import APIRouter, FastAPI, HTTPException, Query, Request
from fastapi import Path as PathParam
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse, Response, StreamingResponse
from pydantic import (
    BaseModel,
    Field,
    TypeAdapter,
    ValidationError,
    field_validator,
    model_validator,
)

from layerwise_bokeh.api._downloads import GridError, build_grid, grid_streams
from layerwise_bokeh.api._library import (
    DuplicateLibraryError,
    LibrarySummary,
    summarize_all,
)
from layerwise_bokeh.api._sequences import (
    FLOW,
    FLOW_BACK,
    OCCLUSION,
    OCCLUSION_BACK,
    OPTIONAL_STREAMS,
    VIDEO_STREAMS,
    Plan,
    Progress,
    SequenceRequest,
    SequenceResult,
    SequenceUnsatisfiableError,
    ensure_sequence,
    rendered_strength,
    video_streams,
)
from layerwise_bokeh.api._settings import (
    LibraryUnavailableError,
    Settings,
    find_libraries,
    load_settings,
)
from layerwise_bokeh.core._streams import BOKEH_STRENGTH
from layerwise_bokeh.preview._colormap import COLORMAPS
from layerwise_bokeh.preview._masks import object_color_hex
from layerwise_bokeh.preview.pack import encode_stream, list_stream_frames

#: Matches the defaults of `layerwise_bokeh.preview.pack`, so a stream looks the same
#: whether it was packed on the command line or served from here.
_FPS = 24
_QUALITY = 10
DEFAULT_COLORMAP = "spectral_r"

#: Each forward motion stream and its backward one, which the demo offers as the other
#: direction of the forward stream rather than as a stream of its own.
_BACKWARD = {FLOW: FLOW_BACK, OCCLUSION: OCCLUSION_BACK}

#: The overlay's cached file is named after its look. Earlier versions cached a red
#: overlay as `occlusion.overlay.mp4` and an orange one as `occlusion.overlay-orange.mp4`,
#: and nothing about the frames would make either file stale, so a new look needs a new
#: name.
_OVERLAY_SUFFIX = ".overlay-cyan"

#: Reads `?overlay=` the way FastAPI reads a boolean parameter: true, 1, yes, on and
#: their opposites.
_YES_OR_NO = TypeAdapter(bool)

#: The endpoint blocks while it generates, so the request has to be bounded. 240
#: frames is three times the 80 every measurement so far has used.
_MAX_FRAMES = 240

#: Total pixels a single request may ask for, frames times area.
#:
#: Each limit alone is harmless and the product was not: generation held every
#: frame of the sequence in memory at once, so cost grew with the area and with the
#: count together. Measured on an Apple M3 Pro on 2026-09-24, before bokeh, with the
#: object count not recorded:
#:
#:     80 frames at 512   =  21.0 Mpx    2.6 to 3.3 s     modest
#:     80 frames at 1024  =  83.9 Mpx   11.2 s            2.9 GB peak
#:    240 frames at 1024  = 251.7 Mpx   97 s              9.7 GB peak, machine swaps
#:
#: On 2026-10-10, with four objects, the second took 31 s and peaked at 3.3 GiB without
#: bokeh, and 69 s and 4.9 GiB with it, on the same machine: the bokeh pass renders the
#: frames again a few at a time, after the first pass's are freed.
#:
#: On 2026-10-11 the optical flow every sequence now carries, eight bytes a pixel held with
#: each frame, raised the second's peak from 3.18 to 3.85 GiB without bokeh, and its time
#: from 21.8 to 30.4 s, each pair measured back to back on the same machine. Timings move
#: by a third between sessions, hence the 31 s above. With bokeh, the peak went from 4.67
#: to 4.68 GiB: it is the bokeh pass's, after the frames are freed.
#:
#: On 2026-10-20 the backward flow and occlusion mask, another eight bytes and one a
#: pixel, raised the second's peak from 3.90 to 4.51 and 4.61 GiB without bokeh, and its
#: time from 40 to 54 s, two seeds with four objects each measured back to back.
#:
#: The last one took the whole machine down with it, which a synchronous endpoint
#: must not let a caller do. The cap admits the second and refuses the third.
#:
#: Since `_generate_into` writes each frame as Stage B composes it, instead of collecting
#: them in a list, the frames are no longer held: 80 frames at 1024 without bokeh peak at
#: 0.41 GiB instead of 4.65 GiB, at 512 at 0.23 GiB instead of 1.31 GiB, and 240 frames
#: at 1024, the third above, at 0.58 GiB (Apple M3 Pro, ru_maxrss, four objects). With
#: bokeh the peak is the bokeh pass's, 4.86 GiB at 1024 and 1.32 GiB at 512. That pass
#: renders eight frames at a time, so its peak follows the size and not the count: at
#: 512, 240 frames peak 2 % above 80. The product now sets how long a call blocks more
#: than what it holds: 240 frames at 512 with bokeh took 63 s, three times 80. The cap
#: is left as it was.
_MAX_PIXELS = 96_000_000

#: The strongest bokeh a request may ask for: four times the default. The renderer's cost
#: grows with the widest blur radius, through more radius bins and wider windows around
#: each object, and the endpoint blocks while it renders.
_MAX_BOKEH_STRENGTH = 64

#: Rendering bokeh takes torch, which the API's own install leaves out.
_BOKEH_AVAILABLE = importlib.util.find_spec("torch") is not None

router = APIRouter()


def create_app(settings: Settings | None = None) -> FastAPI:
    """Build the application.

    CORS is the one setting read here rather than per request, because middleware is
    installed when the app object is built. Taking `settings` as an argument is what
    makes that testable: patching `load_settings` after import cannot reach middleware
    that was already installed, so a test that tried would pass or fail on whatever
    happened to be in the environment at import time.
    """
    settings = settings or load_settings()
    application = FastAPI(
        title="LayerWise",
        description=(
            "Depth-aware synthetic bokeh pipeline for video, with a FastAPI backend "
            "and Next.js frontend."
        ),
        version="0.1.0",
    )
    # The page always runs on a different port from the API, so without a matching
    # origin here the browser refuses every request before it reaches a route.
    application.add_middleware(
        CORSMiddleware,
        allow_origins=list(settings.cors_origins),
        allow_methods=["GET", "POST", "OPTIONS"],
        allow_headers=["content-type"],
        # A page on another origin can read the saved file's name only if it is exposed.
        expose_headers=["content-disposition"],
    )
    application.include_router(router)
    return application


class SequenceParams(BaseModel):
    #: The id of the library to generate from. Optional while only one is mounted.
    library: str | None = None
    seed: int = 0
    frames: int = Field(default=80, ge=1, le=_MAX_FRAMES)
    size: int = Field(default=512, ge=64, le=2048)
    n_objects_min: int = Field(default=1, ge=1, le=16)
    n_objects_max: int = Field(default=5, ge=1, le=16)
    #: The bokeh's strength, k: the blur radius in pixels, at a 1024-pixel width, one unit
    #: of disparity from the focus. It names the sequence, as the seed does.
    bokeh_strength: float = Field(default=BOKEH_STRENGTH, ge=0, le=_MAX_BOKEH_STRENGTH)

    @field_validator("bokeh_strength")
    @classmethod
    def _zero_has_one_sign(cls, strength: float) -> float:
        """-0.0 passes the range and renders as 0 does, but would hash and read back as
        a sequence of its own. Adding 0.0 turns it into 0.0 and leaves every other value.
        """
        return strength + 0.0

    @model_validator(mode="after")
    def _range_is_ordered(self) -> Self:
        if self.n_objects_min > self.n_objects_max:
            raise ValueError("n_objects_min must not exceed n_objects_max")
        return self

    @model_validator(mode="after")
    def _fits_in_memory(self) -> Self:
        pixels = self.frames * self.size * self.size
        if pixels > _MAX_PIXELS:
            affordable = _MAX_PIXELS // (self.size * self.size)
            raise ValueError(
                f"{self.frames} frames at {self.size} px is "
                f"{pixels / 1e6:.0f} megapixels, over the {_MAX_PIXELS / 1e6:.0f} "
                f"a single request may hold in memory. At {self.size} px, ask for "
                f"{affordable} frames or fewer, or drop the size.",
            )
        return self


class LibraryResponse(BaseModel):
    id: str
    name: str
    n_foregrounds: int
    n_backgrounds: int
    depth_estimator: str | None
    asset_size: int | None


class StreamInfo(BaseModel):
    """How one stream of a sequence can be displayed.

    The client renders whatever stream info a sequence lists rather than knowing the
    stream names itself, so a stream that appears later -- `bokeh`, added to a sequence
    that had none -- shows up in the interface without a frontend change.
    """

    url: str
    #: Colormaps this stream accepts, empty when it has one rendering and the parameter
    #: would do nothing.
    colormaps: list[str]
    #: Which of them the url above already renders. Named rather than left to the
    #: order of `colormaps`, so adding one whose name sorts last cannot silently
    #: change what a client shows.
    default: str | None
    #: The stream drawn over the frames it describes, for the occlusion mask, or null.
    overlay: str | None
    #: The same motion the other way, for the optical flow and the occlusion mask: where
    #: each pixel came from in the previous frame, and what the previous frame does not
    #: show, rather than where it goes and what the next one hides. Null for every other
    #: stream, and the backward streams are not listed as streams of their own.
    backward: str | None
    #: The backward mask drawn over the frames it describes, for the occlusion mask, or null.
    overlay_backward: str | None


class Downloads(BaseModel):
    """Where a sequence's downloads are, so a client builds no URL of its own."""

    #: One video of every stream, as the Hub card lays them out.
    grid: str
    #: A zip of every stream's video and the grid.
    archive: str


class SequenceResponse(BaseModel):
    id: str
    #: The library it was generated from, so a client can label what is on screen
    #: after the person has picked another one.
    library: str
    cached: bool
    seed: int
    frames: int
    size: int
    #: The strength the sequence's bokeh was rendered at, as its record names it; before
    #: it has one, the strength it will be rendered at, which the request named.
    bokeh_strength: float
    n_objects: int
    #: One hex color per object, in the order the alpha pages carry them, so a legend
    #: cannot drift from what the alpha video actually paints.
    object_colors: list[str]
    streams: dict[str, StreamInfo]
    downloads: Downloads


def _mounted_libraries(settings: Settings) -> list[LibrarySummary]:
    """The libraries, or a 503 naming the path. Unavailable is a deployment state, not
    a bad request: the volume may simply not be populated yet, or two libraries that
    cannot be told apart were mounted together.
    """
    try:
        return summarize_all(find_libraries(settings))
    except (LibraryUnavailableError, DuplicateLibraryError) as exc:
        raise HTTPException(status_code=503, detail=str(exc)) from exc


def _pick_library(
    libraries: list[LibrarySummary],
    wanted: str | None,
) -> LibrarySummary:
    """The library a request names, or the only one when it names none."""
    if wanted is None and len(libraries) == 1:
        return libraries[0]
    for library in libraries:
        if library.id == wanted:
            return library
    known = ", ".join(f"{lib.id} ({lib.name})" for lib in libraries)
    reason = (
        f"no library {wanted!r}"
        if wanted is not None
        else f"{len(libraries)} libraries are mounted, so name one"
    )
    raise HTTPException(status_code=422, detail=f"{reason}. Mounted: {known}")


@router.get("/health")
async def health_check() -> dict[str, str]:
    """Health check endpoint."""
    return {"status": "healthy"}


@router.get("/libraries")
def read_libraries() -> list[LibraryResponse]:
    return [
        LibraryResponse.model_validate(lib, from_attributes=True)
        for lib in _mounted_libraries(load_settings())
    ]


#: What a client sends in ``Accept`` to hear a generation's progress as it goes.
NDJSON = "application/x-ndjson"


@router.post("/sequences", response_model=SequenceResponse)
def create_sequence(
    params: SequenceParams,
    request: Request,
) -> Response | SequenceResponse:
    """Generate a sequence, or hand back the one this request already produced.

    Plain `def`, not `async def`: generation is seconds of CPU work, and FastAPI runs
    a sync endpoint in a threadpool instead of blocking the event loop with it.

    A client that accepts NDJSON hears the generation as it goes instead, one JSON object
    a line: ``{"steps": [{"step", "total"}, ...]}``, every step it will take, then
    ``{"step", "done", "total"}`` for each step, then ``{"sequence": ...}``, the body the
    JSON answer would have had, or ``{"error": {"status", "detail"}}``. A
    request that is invalid, or names no mounted library, answers before the stream
    begins and as it would without it.
    """
    settings = load_settings()
    library = _pick_library(_mounted_libraries(settings), params.library)

    def generate(
        progress: Progress = lambda step, done, total: None,
        plan: Plan = lambda steps: None,
    ) -> SequenceResponse:
        result = ensure_sequence(
            library.root,
            library.id,
            settings.sequences,
            SequenceRequest(
                seed=params.seed,
                frames=params.frames,
                size=params.size,
                n_objects_min=params.n_objects_min,
                n_objects_max=params.n_objects_max,
                bokeh_strength=params.bokeh_strength,
            ),
            bokeh=settings.render_bokeh and _BOKEH_AVAILABLE,
            progress=progress,
            plan=plan,
            workers=settings.workers,
        )
        return _sequence_response(result, library.id, params)

    if _accepts(request.headers.get("accept", ""), NDJSON):
        return StreamingResponse(_streamed(generate), media_type=NDJSON)
    try:
        return generate()
    except SequenceUnsatisfiableError as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from exc


#: A quality of zero, "not acceptable", in any of the spellings RFC 9110 allows for it.
_ZERO_QUALITY = re.compile(r"q=0(\.0{0,3})?")


def _accepts(accept: str, media_type: str) -> bool:
    """Whether an ``Accept`` header names ``media_type``, other than at a zero quality.

    Media types and parameter names are case-insensitive, and ``q=0.0`` is ``q=0``.
    """
    for item in accept.lower().split(","):
        name, *params = (part.strip() for part in item.split(";"))
        if name == media_type and not any(_ZERO_QUALITY.fullmatch(p) for p in params):
            return True
    return False


def _sequence_response(
    result: SequenceResult,
    library_id: str,
    params: SequenceParams,
) -> SequenceResponse:
    streams = video_streams(result.path)
    rendered = rendered_strength(result.path)
    return SequenceResponse(
        id=result.id,
        library=library_id,
        cached=result.cached,
        seed=params.seed,
        frames=params.frames,
        size=params.size,
        bokeh_strength=params.bokeh_strength if rendered is None else rendered,
        n_objects=result.n_objects,
        object_colors=[object_color_hex(i) for i in range(result.n_objects)],
        streams={
            stream: StreamInfo(
                url=f"/sequences/{result.id}/{stream}.mp4",
                colormaps=sorted(COLORMAPS) if stream == "disparity" else [],
                default=DEFAULT_COLORMAP if stream == "disparity" else None,
                overlay=(
                    f"/sequences/{result.id}/{stream}.mp4?overlay=true"
                    if stream == OCCLUSION
                    else None
                ),
                backward=(
                    f"/sequences/{result.id}/{_BACKWARD[stream]}.mp4"
                    if _BACKWARD.get(stream) in streams
                    else None
                ),
                overlay_backward=(
                    f"/sequences/{result.id}/{OCCLUSION_BACK}.mp4?overlay=true"
                    if stream == OCCLUSION and OCCLUSION_BACK in streams
                    else None
                ),
            )
            # A backward stream is its forward one's other direction, offered as
            # `backward`.
            for stream in streams
            if stream not in _BACKWARD.values()
        },
        downloads=Downloads(
            grid=f"/sequences/{result.id}/grid.mp4?download=true",
            archive=f"/sequences/{result.id}/videos.zip",
        ),
    )


def _streamed(
    generate: Callable[[Progress, Plan], SequenceResponse],
) -> Iterator[bytes]:
    """Run ``generate`` in a thread of its own and pass on what it reports, a line each.

    The thread finishes even if the client goes away, so the sequence it was making is
    in the cache for the next ask. Every failure ends the stream with an error line: a
    stream that never closed would leave the page waiting.
    """
    events: queue.Queue[dict[str, Any] | None] = queue.Queue()

    def work() -> None:
        try:
            body = generate(
                lambda step, done, total: events.put(
                    {"step": step, "done": done, "total": total},
                ),
                lambda steps: events.put(
                    {"steps": [{"step": s, "total": t} for s, t in steps]},
                ),
            )
            events.put({"sequence": body.model_dump(mode="json")})
        except SequenceUnsatisfiableError as exc:
            events.put({"error": {"status": 422, "detail": str(exc)}})
        except Exception as exc:
            logging.getLogger(__name__).exception("generation failed")
            events.put(
                {"error": {"status": 500, "detail": f"generation failed: {exc}"}},
            )
        finally:
            events.put(None)

    threading.Thread(target=work, daemon=True).start()
    while (event := events.get()) is not None:
        yield (json.dumps(event) + "\n").encode()


def _sequence_dir(sequence_id: str) -> Path:
    """The directory of a sequence, or a 404 when there is none."""
    sequence_dir = load_settings().sequences / sequence_id
    if not (sequence_dir / "sequence.json").is_file():
        raise HTTPException(status_code=404, detail=f"no sequence {sequence_id}")
    return sequence_dir


def _stale(target: Path, sources: list[Path]) -> bool:
    """Whether any of ``sources`` changed after ``target`` was written.

    A directory counts by its ctime too, because the renderer renames ``bokeh/`` into
    place and a rename moves only that.
    """
    if not target.is_file():
        return True
    made = target.stat().st_mtime
    return any(
        max(changed.st_mtime, changed.st_ctime) > made
        for changed in (path.stat() for path in sources if path.exists())
    )


_BUILD_LOCKS: dict[Path, threading.Lock] = {}
_BUILD_LOCKS_GUARD = threading.Lock()


def _ensure_file(
    target: Path,
    suffix: str,
    sources: list[Path],
    write: Callable[[Path], None],
) -> None:
    """Make ``target`` with ``write`` unless it is there and newer than ``sources``.

    One build per file at a time: a second request for the same file waits for the first and
    then finds it made, instead of running the encoder again. The file is written beside
    itself and renamed into place, so a request that does not wait still serves a complete
    file. Writing straight to ``target`` leaves a path that exists but is half-written, and
    ``is_file()`` cannot tell the difference. Two panes showing one stream, or a reload
    during the first encode, both reach this.
    """
    if not _stale(target, sources):
        return
    with _BUILD_LOCKS_GUARD:
        lock = _BUILD_LOCKS.setdefault(target, threading.Lock())
    with lock:
        if not _stale(target, sources):
            return
        with tempfile.NamedTemporaryFile(
            dir=target.parent,
            prefix=f".{target.stem}-",
            suffix=suffix,
            delete=False,
        ) as handle:
            partial = Path(handle.name)
        try:
            write(partial)
            os.replace(partial, target)
        finally:
            partial.unlink(missing_ok=True)


def _rendering(colormap: str, over_frames: bool) -> str:
    """The name of a stream's rendering when it is not the default one, else empty."""
    if over_frames:
        return "overlay"
    return "" if colormap == DEFAULT_COLORMAP else colormap


def _stream_video(
    sequence_dir: Path,
    stream: str,
    colormap: str = DEFAULT_COLORMAP,
    over_frames: bool = False,
) -> Path:
    """The encoded video of a stream, made now when there is none or its frames changed.

    Encoded on the first request and kept next to the frames, so the second request is a
    file read. It is made again when the frames are newer than the video: a renderer run
    again replaces bokeh/ whole, and the encode of the first render would otherwise be
    served for good.
    """
    rendering = _rendering(colormap, over_frames)
    suffix = _OVERLAY_SUFFIX if over_frames else f".{rendering}" if rendering else ""
    video = sequence_dir / f"{stream}{suffix}.mp4"
    frames_dir = sequence_dir / stream
    frames = list_stream_frames(sequence_dir, stream)
    if not frames:
        if video.is_file():
            return video
        raise HTTPException(
            status_code=404,
            detail=f"sequence {sequence_dir.name} has no {stream}",
        )
    background = (
        list_stream_frames(sequence_dir, "all_in_focus") if over_frames else None
    )
    _ensure_file(
        video,
        ".mp4",
        [frames_dir] if frames_dir.is_dir() else [],
        lambda partial: encode_stream(
            frames,
            partial,
            _FPS,
            _QUALITY,
            stream,
            colormap,
            background=background,
        ),
    )
    return video


def _attachment(video: Path, name: str, download: bool) -> FileResponse:
    """The file, saved under ``name`` when ``download`` asks for it and shown otherwise.

    A browser ignores the ``download`` attribute of a link to another origin, and the API
    is one, so the header is what makes the file save.
    """
    return FileResponse(
        video,
        media_type="video/mp4",
        filename=name if download else None,
        content_disposition_type="attachment",
    )


def _download_name(sequence_id: str, stream: str, variant: str = "") -> str:
    return f"layerwise-bokeh_{sequence_id}_{stream}{variant}.mp4"


def _grid_sources(sequence_dir: Path) -> list[tuple[str, Path]]:
    """Each stream of the grid with its video, encoding the ones not yet encoded.

    The occlusion mask is the one drawn over the frames, in cyan; every other stream is as
    the demo's pane opens it. A stream whose folder holds no frames leaves its tile out.
    """
    return [
        (stream, _stream_video(sequence_dir, stream, over_frames=stream == OCCLUSION))
        for stream in grid_streams(video_streams(sequence_dir))
        if list_stream_frames(sequence_dir, stream)
    ]


def _grid_video(sequence_dir: Path, sources: list[tuple[str, Path]]) -> Path:
    grid = sequence_dir / "grid.mp4"

    def write(partial: Path) -> None:
        try:
            build_grid(sources, partial, _FPS)
        except GridError as exc:
            raise HTTPException(
                status_code=500, detail=f"could not compose the grid: {exc}"
            ) from exc

    _ensure_file(grid, ".mp4", [video for _, video in sources], write)
    return grid


@router.get("/sequences/{sequence_id}/grid.mp4")
def read_sequence_grid(
    sequence_id: Annotated[str, PathParam(pattern=r"^[0-9a-f]{16}$")],
    download: bool = False,
) -> FileResponse:
    """Serve every stream of a sequence in one video, in the Hub card's layout.

    Composed from the streams' own videos on the first request and kept next to them, so
    the second request is a file read. ``download`` asks for it as an attachment.
    """
    sequence_dir = _sequence_dir(sequence_id)
    sources = _grid_sources(sequence_dir)
    video = _grid_video(sequence_dir, sources)
    return _attachment(video, _download_name(sequence_id, "grid"), download)


@router.get("/sequences/{sequence_id}/videos.zip")
def read_sequence_archive(
    sequence_id: Annotated[str, PathParam(pattern=r"^[0-9a-f]{16}$")],
) -> FileResponse:
    """Serve every stream's video, and the grid, in one zip.

    Stored rather than compressed, since H.264 does not shrink. Kept next to the videos and
    made again when one of them is newer.
    """
    sequence_dir = _sequence_dir(sequence_id)
    sources = _grid_sources(sequence_dir)
    members = [*sources, ("grid", _grid_video(sequence_dir, sources))]
    archive = sequence_dir / "videos.zip"

    def write(partial: Path) -> None:
        with zipfile.ZipFile(partial, "w", zipfile.ZIP_STORED) as bundle:
            for stream, video in members:
                bundle.write(video, f"{stream}.mp4")

    _ensure_file(archive, ".zip", [video for _, video in members], write)
    return FileResponse(
        archive,
        media_type="application/zip",
        filename=f"layerwise-bokeh_{sequence_id}_videos.zip",
        content_disposition_type="attachment",
    )


@router.get("/sequences/{sequence_id}/{stream}.mp4")
def read_sequence_video(
    sequence_id: Annotated[str, PathParam(pattern=r"^[0-9a-f]{16}$")],
    stream: str,
    colormap: Annotated[str, Query(pattern=r"^[a-z_]+$")] = DEFAULT_COLORMAP,
    overlay: str = "false",
    download: bool = False,
) -> FileResponse:
    """Serve one stream as H.264.

    Encoded on the first request and kept next to the frames, so the second request
    is a file read. `sequence_id` is constrained to the hash alphabet in the route
    itself, which is also what keeps it from naming a path outside `sequences/`.

    `colormap` applies to `disparity` only -- it is 16-bit gray on disk and gets its
    color here. `overlay` applies to `occlusion` and `occlusion_back` only, and draws the
    mask over the all-in-focus frames instead of on its own. Every other stream has one
    rendering, RGB already or, for the flows, the colors optical-flow papers use, so each
    parameter is dropped rather than forking that stream's cache into identical copies.
    `overlay` is read as a yes or no for the masks alone, so whatever another stream's URL
    carries in it, that URL answers as it did before the parameter existed.

    `download` asks for the file as an attachment, named after the stream and the
    rendering.
    """
    if stream not in (*VIDEO_STREAMS, *OPTIONAL_STREAMS):
        raise HTTPException(status_code=404, detail=f"no video for stream {stream!r}")
    if colormap not in COLORMAPS:
        raise HTTPException(
            status_code=422,
            detail=f"unknown colormap {colormap!r}. Known: {', '.join(sorted(COLORMAPS))}",
        )
    if stream != "disparity":
        colormap = DEFAULT_COLORMAP
    over_frames = False
    if stream in (OCCLUSION, OCCLUSION_BACK):
        try:
            over_frames = _YES_OR_NO.validate_python(overlay)
        except ValidationError as exc:
            raise HTTPException(
                status_code=422,
                detail=f"overlay is a yes or no, not {overlay!r}",
            ) from exc

    video = _stream_video(_sequence_dir(sequence_id), stream, colormap, over_frames)
    variant = (
        "_overlay"
        if over_frames
        else ""
        if colormap == DEFAULT_COLORMAP
        else f"_{colormap}"
    )
    return _attachment(video, _download_name(sequence_id, stream, variant), download)


app = create_app()
