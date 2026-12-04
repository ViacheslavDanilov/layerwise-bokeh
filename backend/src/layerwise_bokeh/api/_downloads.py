"""What a visitor can take away from a sequence: one grid video of its streams.

The grid has the layout of the Hub card's preview video: three panes to a row in a fixed
order, each under its name, on white. It is composed from the per-stream videos the demo
already plays, so it costs one more encode and no frame is read from disk again.
"""

from __future__ import annotations

import os
import subprocess
from collections.abc import Sequence
from pathlib import Path

import imageio.v2 as iio
import imageio_ffmpeg
from PIL import Image, ImageDraw, ImageFont

#: The panes in the order of the Hub card's video: the images on top, the maps under them.
GRID_ORDER = ("all_in_focus", "bokeh", "occlusion", "alpha", "disparity", "flow")

#: The caption under which each stream appears in the grid.
CAPTIONS = {
    "all_in_focus": "All in focus",
    "bokeh": "Bokeh",
    "occlusion": "Occlusion",
    "alpha": "Alpha",
    "disparity": "Disparity",
    "flow": "Optical flow",
}

COLUMNS = 3
#: Pane gap, caption band and caption size as fractions of a pane's side. The Hub card's
#: caption is 3 % of its pane; here it is 4.5 %, large enough to read when the grid plays
#: scaled down to a phone.
_GAP = 1 / 64
_BAND = 0.09
_FONT = 0.045
#: x264's CRF for the one extra encode. The sources are CRF 17, so this pass is where the
#: grid could lose more than they did; at 12 it adds little, and the captions stay sharp.
#: Measured once against a lossless composition of the same five sources, 512 px panes:
#: CRF 16 gave 315 KB and 53.5 dB, CRF 12 gave 465 KB and 55.2 dB. That clip was synthetic
#: shapes, so the sizes say little about photographs.
_CRF = 12

_INK = (31, 35, 40)
_PAPER = (255, 255, 255)


class GridError(RuntimeError):
    """The encoder refused to compose the grid; the message is its own."""


def grid_streams(available: Sequence[str]) -> list[str]:
    """The streams of ``GRID_ORDER`` that a sequence has, in that order."""
    return [stream for stream in GRID_ORDER if stream in available]


def _even(value: float) -> int:
    return 2 * round(value / 2)


def _layout(size: int, n: int) -> tuple[int, int, int, int]:
    """``(gap, band, width, height)`` of a grid of ``n`` panes of side ``size``."""
    gap, band = max(2, _even(size * _GAP)), _even(size * _BAND)
    columns = min(COLUMNS, n)
    rows = -(-n // COLUMNS)
    return gap, band, columns * size + (columns + 1) * gap, rows * (band + size) + gap


def _corner(k: int, size: int, gap: int, band: int) -> tuple[int, int]:
    """The top left of pane ``k``'s picture, under its caption band."""
    return (
        gap + (k % COLUMNS) * (size + gap),
        gap + (k // COLUMNS) * (band + size) + band,
    )


def _page(streams: Sequence[str], size: int, path: Path) -> None:
    """The white page with each pane's caption on it, as a PNG at ``path``."""
    gap, band, width, height = _layout(size, len(streams))
    page = Image.new("RGB", (width, height), _PAPER)
    draw = ImageDraw.Draw(page)
    font = ImageFont.load_default(size=round(size * _FONT))
    for k, stream in enumerate(streams):
        left, top = _corner(k, size, gap, band)
        draw.text(
            (left + size // 2, top - band // 2),
            CAPTIONS[stream],
            fill=_INK,
            font=font,
            anchor="mm",
        )
    page.save(path)


def _side(video: Path) -> int:
    reader = iio.get_reader(video)
    try:
        return int(reader.get_meta_data()["size"][0])
    finally:
        reader.close()


def build_grid(sources: Sequence[tuple[str, Path]], out_path: Path, fps: int) -> None:
    """Compose the videos ``sources``, each a ``(stream, mp4)``, into the grid ``out_path``.

    The panes are square and equal, as every stream of a sequence is. The video lasts as
    long as the shortest of them.
    """
    streams = [stream for stream, _ in sources]
    try:
        size = _side(sources[0][1])
    except (OSError, ValueError) as exc:
        # The reader's message is its own banner and the file's path, no use to a visitor.
        raise GridError(f"cannot read {sources[0][1].name}") from exc
    gap, band, _, _ = _layout(size, len(sources))
    page = out_path.with_suffix(".captions.png")
    try:
        _page(streams, size, page)
        steps, last = [], "0:v"
        for k in range(len(sources)):
            x, y = _corner(k, size, gap, band)
            steps.append(f"[{last}][{k + 1}:v]overlay={x}:{y}:shortest=1[v{k}]")
            last = f"v{k}"
        command = [
            imageio_ffmpeg.get_ffmpeg_exe(),
            "-y",
            "-loglevel",
            "error",
            "-framerate",
            str(fps),
            "-loop",
            "1",
            "-i",
            str(page),
            *[arg for _, video in sources for arg in ("-i", str(video))],
            "-filter_complex",
            ";".join(steps),
            "-map",
            f"[{last}]",
            "-r",
            str(fps),
            "-c:v",
            "libx264",
            "-crf",
            str(_CRF),
            "-profile:v",
            "high",
            # Level 5.1 and four references keep a hardware decoder playing a grid this
            # wide to the end; x264 would otherwise pick level 6 for a large frame.
            "-level:v",
            "5.1",
            "-refs",
            "4",
            "-pix_fmt",
            "yuv420p",
            "-movflags",
            "+faststart",
            "-f",
            "mp4",
            str(out_path),
        ]
        try:
            subprocess.run(command, check=True, capture_output=True, text=True)
        except subprocess.CalledProcessError as exc:
            # The videos and the grid lie in one folder, which ffmpeg writes out in full;
            # the visitor has no use for where the server keeps it.
            said = exc.stderr.replace(f"{out_path.parent}{os.sep}", "")
            raise GridError(said.strip()[-400:] or "ffmpeg failed") from exc
    finally:
        page.unlink(missing_ok=True)
