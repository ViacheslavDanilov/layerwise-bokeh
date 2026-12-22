"""One sequence written by several processes, each composing and rendering its own frames.

The files are the same as a single process writes. The API uses it on a server with more
cores than one generation can use in one process; the dataset CLI runs whole sequences in
parallel instead, and does not need it.
"""

from __future__ import annotations

import multiprocessing
from collections.abc import Callable
from concurrent.futures import Future, ProcessPoolExecutor, as_completed
from dataclasses import dataclass
from pathlib import Path

from layerwise_bokeh.core._focus import FrameFocus, focus_seed, focus_track, frame_focus
from layerwise_bokeh.core._streams import (
    staged_stream,
    write_bokeh_frame,
    write_focus_record,
)
from layerwise_bokeh.scenes._compositor import (
    Relief,
    Scene,
    iter_frames,
    relief_ranges,
)
from layerwise_bokeh.scenes.generate import _frame_stem, write_frame


@dataclass(frozen=True)
class _Work:
    """What every task of one sequence needs, sent to each worker once."""

    scene: Scene
    relief: Relief
    seq_dir: Path


# Set in each worker as it starts; never in the process that owns the pool.
_work: _Work


def _start_worker(work: _Work) -> None:
    global _work
    _work = work


def _compose(index: int) -> FrameFocus:
    """Write one frame's streams and return what the bokeh needs to know of it."""
    (frame,) = iter_frames(
        _work.scene,
        flow=True,
        flow_back=True,
        occlusion=True,
        occlusion_back=True,
        frames=range(index, index + 1),
        relief=_work.relief,
    )
    write_frame(_work.seq_dir, _frame_stem(index, _work.scene.n_frames), frame)
    return frame_focus(frame.object_alphas, frame.disparity)


def _render(
    frames: range, focus_disparity: list[float], strength: float, staging: Path
) -> int:
    """Write one of the renderer's chunks of bokeh frames, and return how many."""
    from layerwise_bokeh.layered import bokeh_device, layered_frame, render_sequence

    composed = iter_frames(_work.scene, layers=True, frames=frames, relief=_work.relief)
    images = render_sequence(
        (layered_frame(frame) for frame in composed),
        focus_disparity,
        strength,
        bokeh_device(),
    )
    for index, image in zip(frames, images, strict=True):
        name = f"{_frame_stem(index, _work.scene.n_frames)}.png"
        write_bokeh_frame(staging / name, image)
    return len(frames)


def write_in_processes(
    seq_dir: Path,
    scene: Scene,
    scene_seed: int,
    workers: int,
    *,
    bokeh_strength: float | None,
    progress: Callable[[str, int, int], None],
) -> None:
    """Write the scene's streams, its motion with them, into ``seq_dir`` with ``workers``
    processes, and its bokeh too when ``bokeh_strength`` is given, which needs torch.

    ``progress`` hears of each frame of the ``frames`` and ``bokeh`` steps, as it does
    from one process. A failure in any worker is raised here once the others have
    stopped, so none still writes into a folder the caller then removes.
    """
    n = scene.n_frames
    for stream in ("all_in_focus", "alpha", "disparity"):
        (seq_dir / stream).mkdir(parents=True, exist_ok=True)
    # Forked from a clean server process, not from this one: the API has threads running.
    context = multiprocessing.get_context("forkserver")
    context.set_forkserver_preload([__name__, "layerwise_bokeh.layered"])
    pool = ProcessPoolExecutor(
        max_workers=workers,
        mp_context=context,
        initializer=_start_worker,
        initargs=(_Work(scene, relief_ranges(scene), seq_dir),),
    )
    try:
        progress("frames", 0, n)
        composed = [pool.submit(_compose, i) for i in range(n)]
        for done, future in enumerate(as_completed(composed), start=1):
            future.result()
            progress("frames", done, n)
        if bokeh_strength is None:
            return
        _write_bokeh(
            pool,
            seq_dir,
            scene,
            scene_seed,
            [future.result() for future in composed],
            bokeh_strength,
            progress,
        )
    finally:
        pool.shutdown(wait=True, cancel_futures=True)


def _write_bokeh(
    pool: ProcessPoolExecutor,
    seq_dir: Path,
    scene: Scene,
    scene_seed: int,
    focus: list[FrameFocus],
    strength: float,
    progress: Callable[[str, int, int], None],
) -> None:
    n = scene.n_frames
    progress("bokeh", 0, n)
    from layerwise_bokeh.layered import bokeh_record, chunk_size

    focus_object, zf = focus_track(focus, focus_seed(scene_seed))
    # The renderer sizes its windows over the frames it takes together, so the tasks
    # must be the chunks one process would render.
    size = chunk_size()
    done = 0
    with staged_stream(seq_dir, "bokeh") as staging:
        rendered: list[Future[int]] = [
            pool.submit(
                _render,
                range(start, min(start + size, n)),
                zf[start : start + size],
                strength,
                staging,
            )
            for start in range(0, n, size)
        ]
        try:
            for future in as_completed(rendered):
                for _ in range(future.result()):
                    done += 1
                    progress("bokeh", done, n)
        except BaseException:
            # Before the staging folder goes, so that nothing is writing into it.
            pool.shutdown(wait=True, cancel_futures=True)
            raise
        write_focus_record(staging, bokeh_record(focus_object, zf, strength))
