"""The preview of a published library: what its items hold, and what Stage B makes of them.

The figure, about 2,500 pixels wide, has two sections under a heading and a rule. The Hub
shows it about a third of that wide, so its text is drawn about one and a half times as
large as the panels alone would call for. Up to four foregrounds sit two to a row, each on a
blue-tinted card as ``rgb.png`` over a checkerboard, ``alpha.png`` and ``depth.png``
inside the matte, fading to gray at its edge; up to three backgrounds sit in one row, each on a green-tinted card as
``rgb.png`` and ``depth.png``. The video plays
sequences that Stage B generates from the library at 1024 pixels, in the six panes the
demo leaves them: all in focus, bokeh and occlusion above, the objects' mattes, disparity
and forward optical flow below, with a dot for each sequence under them. Disparity is drawn with
Spectral_r, near red and far violet, as Depth Anything V2's figures draw it. Unless the ids
are given, the items are spread evenly over the sorted ids; the sequences come from fixed
seeds. The same library and arguments always give the same preview. ``depth_preview``
draws one item's disparity the same way, for the shards ``pack`` writes.
"""

from __future__ import annotations

import io
from collections.abc import Iterator, Sequence
from pathlib import Path
from typing import Any, cast

import numpy as np
from PIL import Image, ImageDraw, ImageFont
from scipy import ndimage

from layerwise_bokeh.core._library import (
    FOREGROUNDS,
    list_backgrounds,
    list_foregrounds,
    load_background,
    load_foreground,
)
from layerwise_bokeh.core._split import ALL
from layerwise_bokeh.preview._colormap import apply_colormap

#: Side of a foreground's panel, the gap between panels, a card's padding, the gap between
#: cards and the page's margin, in pixels.
PANEL = 384
GAP = 10
PAD = 16
CARD_GAP = 24
MARGIN = 32
#: Two foreground cards to a row, each of three panels.
_FG_CARD = 3 * PANEL + 2 * GAP + 2 * PAD
WIDTH = 2 * _FG_CARD + CARD_GAP + 2 * MARGIN
#: Three background cards to a row, each of two panels, as wide in all as the foregrounds.
BG_PANEL = (WIDTH - 2 * MARGIN - 2 * CARD_GAP - 3 * (GAP + 2 * PAD)) // 6
#: A panel's caption, a section's heading with its rule, and the legend, in pixels high.
CAPTION = 46
HEADING = 90
LEGEND = 72
#: A panel's caption size, as wide as "Disparity depth.png" may be in the narrowest panel.
CAPTION_FONT = 28
MAX_BYTES = 3 * 10**6
#: The figure's items, unless they are given.
N_FOREGROUNDS = 4
N_BACKGROUNDS = 3
#: The video's sequences, unless their seeds are given.
SEEDS = (0, 1, 2)
#: Side of a video panel, the frames of each sequence, and the frame rate. A sequence's
#: motion spans its frames whatever their number, so more frames play it more smoothly.
VIDEO_PANEL = 1024
VIDEO_FRAMES = 96
FPS = 24
#: The video's gap between panels, its caption band and the band of its dots.
VIDEO_GAP = 16
VIDEO_CAPTION = 92
VIDEO_DOTS = 50
#: The caption's size in pixels, which the Hub's card shows at a third of its width.
VIDEO_FONT = 46

_INK = (31, 35, 40)
_MUTED = (110, 118, 128)
_RULE = (214, 218, 224)
#: The cards, each a fill and an edge: blue-tinted for foregrounds, green for backgrounds.
_FG_COLORS = ((246, 249, 255), (205, 219, 245))
_BG_COLORS = ((241, 249, 243), (198, 226, 206))
_PAPER = (255, 255, 255)
#: The matte a foreground's disparity is drawn from: Stage A's default ``--alpha-threshold``,
#: where its trusted core starts. Below it, the faint halo of MAGICK's mattes is drawn gray.
_DRAWN_ALPHA = 0.04
#: The matte from which a pixel's own disparity is trusted: where Stage A's trusted core
#: reaches in a thick strand, and well above the halo of thin ones.
_SOLID_ALPHA = 0.9
#: The gray a foreground's disparity panel shows outside the drawn matte.
_OUTSIDE = (232, 232, 232)
#: Each panel's caption: what it shows, then the file it shows, muted.
_FG_CAPTIONS = (
    ("Color", "rgb.png"),
    ("Matte", "alpha.png"),
    ("Disparity", "depth.png"),
)
_BG_CAPTIONS = (("Color", "rgb.png"), ("Disparity", "depth.png"))
#: The video's panes, three to a row, named and ordered as the demo leaves its panes: the
#: images on top, the maps under them.
_VIDEO_CAPTIONS = (
    "All in focus",
    "Bokeh",
    "Occlusion",
    "Alpha",
    "Disparity",
    "Optical flow",
)


def _font(size: int) -> ImageFont.FreeTypeFont | ImageFont.ImageFont:
    return ImageFont.load_default(size=size)


def _evenly(ids: list[str], n: int) -> list[str]:
    """``n`` ids from the middles of ``n`` equal stretches of ``ids``."""
    return [ids[(2 * k + 1) * len(ids) // (2 * n)] for k in range(min(n, len(ids)))]


def _square(image: Image.Image, side: int) -> Image.Image:
    return image.resize((side, side), Image.Resampling.LANCZOS)


def _checkerboard(side: int, cell: int = 16) -> Image.Image:
    y, x = np.indices((side, side)) // cell
    board = np.where((x + y) % 2 == 0, 204, 238).astype(np.uint8)
    return Image.fromarray(np.stack([board] * 3, axis=-1))


def _matted(alpha: np.ndarray, depth: np.ndarray) -> np.ndarray:
    """A foreground's colored disparity over gray, faded in by its matte, as uint8 RGB.

    Where the matte is below ``_SOLID_ALPHA`` the disparity is not the object's: a hair
    strand thinner than a pixel is measured together with the background behind it, so it
    reads as far and Spectral_r paints it violet. Those pixels take the disparity of the
    nearest solid pixel instead, and the color fades into the gray as the matte falls to
    ``_DRAWN_ALPHA``. The stored disparity is untouched.
    """
    solid = alpha >= _SOLID_ALPHA
    if solid.any() and not solid.all():
        nearest = ndimage.distance_transform_edt(
            ~solid, return_distances=False, return_indices=True
        )
        depth = depth[nearest[0], nearest[1]]
    weight = np.where(alpha >= _DRAWN_ALPHA, np.clip(alpha, 0.0, 1.0), 0.0)[..., None]
    colored = apply_colormap(depth) * weight + _OUTSIDE * (1.0 - weight)
    return colored.round().astype(np.uint8)


def depth_preview(library_root: Path, kind: str, asset_id: str) -> bytes:
    """An item's disparity in color, at the item's size, as JPEG bytes.

    A foreground's is drawn as the figure draws it, over gray and faded in by its matte;
    a background's covers the whole photo. ``pack`` puts it in the shards for the Hub's
    viewer, and nothing reads it back.
    """
    if kind == FOREGROUNDS:
        fg = load_foreground(library_root, asset_id)
        rgb = _matted(fg.alpha, fg.depth)
    else:
        rgb = apply_colormap(load_background(library_root, asset_id).depth)
    buffer = io.BytesIO()
    Image.fromarray(rgb).save(buffer, "JPEG", quality=88)
    return buffer.getvalue()


def _foreground(library_root: Path, asset_id: str) -> list[Image.Image]:
    fg = load_foreground(library_root, asset_id)
    cutout = _square(fg.rgb, PANEL)
    board = _checkerboard(PANEL)
    board.paste(cutout, mask=cutout.getchannel("A"))
    alpha = Image.fromarray((fg.alpha * 255).round().astype(np.uint8))
    return [
        board,
        _square(alpha, PANEL).convert("RGB"),
        _square(Image.fromarray(_matted(fg.alpha, fg.depth)), PANEL),
    ]


def _background(library_root: Path, asset_id: str) -> list[Image.Image]:
    bg = load_background(library_root, asset_id)
    return [
        _square(bg.rgb, BG_PANEL),
        _square(Image.fromarray(apply_colormap(bg.depth)), BG_PANEL),
    ]


def _heading(draw: ImageDraw.ImageDraw, top: int, title: str, note: str) -> int:
    """A section's title, a muted note after it and a rule under both; return the next top."""
    title_font = _font(48)
    # Pillow's own font has no bold, so a thin stroke in the ink stands in for it.
    draw.text(
        (MARGIN, top),
        title,
        fill=_INK,
        font=title_font,
        stroke_width=1,
        stroke_fill=_INK,
    )
    left = MARGIN + draw.textlength(title, font=title_font) + 18
    draw.text((left, top + 17), note, fill=_MUTED, font=_font(30))
    draw.line((MARGIN, top + 70, WIDTH - MARGIN, top + 70), fill=_RULE, width=2)
    return top + HEADING


def _card(
    canvas: Image.Image,
    draw: ImageDraw.ImageDraw,
    left: int,
    top: int,
    panels: list[Image.Image],
    captions: Sequence[tuple[str, str]],
    colors: tuple[tuple[int, int, int], tuple[int, int, int]],
) -> int:
    """Panels side by side on a rounded card, each under its caption; return its width."""
    side = panels[0].width
    width = len(panels) * side + (len(panels) - 1) * GAP + 2 * PAD
    height = CAPTION + side + 2 * PAD
    draw.rounded_rectangle(
        (left, top, left + width, top + height),
        12,
        fill=colors[0],
        outline=colors[1],
        width=2,
    )
    font = _font(CAPTION_FONT)
    for k, (panel, (what, name)) in enumerate(zip(panels, captions, strict=True)):
        x = left + PAD + k * (side + GAP)
        draw.text((x, top + PAD), what, fill=_INK, font=font)
        draw.text(
            (x + draw.textlength(what, font=font) + 10, top + PAD),
            name,
            fill=_MUTED,
            font=font,
        )
        canvas.paste(panel, (x, top + PAD + CAPTION))
    return width


def _legend(canvas: Image.Image, draw: ImageDraw.ImageDraw, top: int) -> None:
    """A Spectral_r bar from far to near, centered under the sections, at ``top``."""
    width, height = 480, 24
    font = _font(28)
    ramp = np.tile(np.linspace(0.0, 1.0, width, dtype=np.float32), (height, 1))
    left = (canvas.width - width) // 2
    middle = top + height // 2
    canvas.paste(Image.fromarray(apply_colormap(ramp)), (left, top))
    draw.text((left - 16, middle), "far", fill=_MUTED, font=font, anchor="rm")
    draw.text((left + width + 16, middle), "near", fill=_MUTED, font=font, anchor="lm")


def _compose_preview(
    foregrounds: Sequence[Sequence[Image.Image]],
    backgrounds: Sequence[Sequence[Image.Image]],
    n_foregrounds: int,
    n_backgrounds: int,
) -> Image.Image:
    """Draw the figure from the panels of each item: three per foreground, two per
    background. ``n_foregrounds`` and ``n_backgrounds`` are the counts the headings name.
    """
    fg_rows = (len(foregrounds) + 1) // 2
    fg_card = CAPTION + PANEL + 2 * PAD
    bg_card = CAPTION + BG_PANEL + 2 * PAD
    height = (
        MARGIN
        + HEADING
        + fg_rows * (fg_card + CARD_GAP)
        + 16
        + HEADING
        + bg_card
        + LEGEND
    )
    canvas = Image.new("RGB", (WIDTH, height), _PAPER)
    draw = ImageDraw.Draw(canvas)
    top = _heading(
        draw,
        MARGIN,
        "Foregrounds",
        f"{n_foregrounds:,} foregrounds, each with a matte and disparity",
    )
    for k, panels in enumerate(foregrounds):
        left = MARGIN + (k % 2) * (_FG_CARD + CARD_GAP)
        row_top = top + (k // 2) * (fg_card + CARD_GAP)
        _card(canvas, draw, left, row_top, list(panels), _FG_CAPTIONS, _FG_COLORS)
    top += fg_rows * (fg_card + CARD_GAP) + 16
    top = _heading(
        draw, top, "Backgrounds", f"{n_backgrounds:,} photos, each with disparity"
    )
    left = MARGIN
    for panels in backgrounds:
        width = _card(canvas, draw, left, top, list(panels), _BG_CAPTIONS, _BG_COLORS)
        left += width + CARD_GAP
    _legend(canvas, draw, top + bg_card + 28)
    return canvas


def _save_figure(canvas: Image.Image, path: Path) -> None:
    """Write ``canvas`` as the JPEG ``path``, at the best quality that fits ``MAX_BYTES``."""
    path.parent.mkdir(parents=True, exist_ok=True)
    for quality in range(92, 40, -4):
        buffer = io.BytesIO()
        canvas.save(buffer, "JPEG", quality=quality, optimize=True, progressive=True)
        if buffer.tell() <= MAX_BYTES:
            break
    path.write_bytes(buffer.getvalue())


def write_preview(
    library_root: Path,
    path: Path,
    foregrounds: Sequence[str] | None = None,
    backgrounds: Sequence[str] | None = None,
) -> None:
    """Draw the figure of the library at ``library_root`` into the JPEG ``path``.

    ``foregrounds``, up to four ids, and ``backgrounds``, up to three, pick the items.
    """
    all_fg, all_bg = list_foregrounds(library_root), list_backgrounds(library_root)
    fg_ids = list(foregrounds or _evenly(all_fg, N_FOREGROUNDS))
    bg_ids = list(backgrounds or _evenly(all_bg, N_BACKGROUNDS))
    if len(fg_ids) > N_FOREGROUNDS or len(bg_ids) > N_BACKGROUNDS:
        raise SystemExit(
            f"the figure holds {N_FOREGROUNDS} foregrounds and {N_BACKGROUNDS} "
            "backgrounds at most"
        )
    canvas = _compose_preview(
        [_foreground(library_root, asset_id) for asset_id in fg_ids],
        [_background(library_root, asset_id) for asset_id in bg_ids],
        len(all_fg),
        len(all_bg),
    )
    _save_figure(canvas, path)


def _sequence(
    library_root: Path, seed: int, n_objects: tuple[int, int] = (2, 4)
) -> Iterator[dict[str, np.ndarray]]:
    """The six panes of each frame of Stage B's sequence ``seed`` of two to four objects, or
    of the count range ``n_objects``, colored as the demo does.

    Optical flow is colored at the sequence's fastest motion, so its frames share one
    scale, and occlusion grays the frame and draws what the next frame hides in cyan. The
    last frame has neither, so its flow is still and its occlusion plain gray. A seed whose
    objects cannot be placed is refused, so the video plays the seeds it names.
    """
    from layerwise_bokeh.loader import SequenceStream
    from layerwise_bokeh.preview._flow import flow_to_rgb
    from layerwise_bokeh.preview._masks import render_object_masks
    from layerwise_bokeh.preview.pack import (
        _CYAN,
        _LUMA,
        _OVERLAY_BRIGHTNESS,
        _OVERLAY_OPACITY,
    )

    stream = SequenceStream(
        library_root,
        n_frames=VIDEO_FRAMES,
        size=VIDEO_PANEL,
        n_objects_min=n_objects[0],
        n_objects_max=n_objects[1],
        seed=seed,
        streams=("rgb", "disparity", "object_alphas", "bokeh", "flow", "occlusion"),
        # The card's seeds were picked before the library had splits, from every asset.
        split=ALL,
    )
    item = next(iter(stream))
    if item["seed"] != seed:
        raise SystemExit(f"seed {seed} places no sequence; take another")

    def color(key: str) -> np.ndarray:
        rgb = item[key].permute(0, 2, 3, 1).numpy()
        return (rgb * 255).round().astype(np.uint8)

    rgb, bokeh = color("rgb"), color("bokeh")
    disparity = item["disparity"][:, 0].numpy()
    mattes = item["object_alphas"][:, : item["n_objects"]].numpy()
    flow = item["flow"].permute(0, 2, 3, 1).numpy()
    top_speed = float(np.hypot(flow[..., 0], flow[..., 1]).max()) or 1.0
    still = np.zeros_like(flow[0])
    occluded = item["occlusion"][:, 0].numpy() > 0.5
    for t in range(len(rgb)):
        gray = np.repeat((rgb[t] @ _LUMA * _OVERLAY_BRIGHTNESS)[..., None], 3, -1)
        if t < len(occluded):
            cyan = gray * (1 - _OVERLAY_OPACITY) + _CYAN * _OVERLAY_OPACITY
            gray = np.where(occluded[t][..., None], cyan, gray)
        yield {
            "All in focus": rgb[t],
            "Disparity": apply_colormap(disparity[t]),
            "Alpha": render_object_masks(list(mattes[t])),
            "Bokeh": bokeh[t],
            "Optical flow": flow_to_rgb(flow[t] if t < len(flow) else still, top_speed),
            "Occlusion": gray.round().astype(np.uint8),
        }


def _video_geometry() -> tuple[int, int, int]:
    """``(row, width, height)`` of a video frame: a row of panes under their captions."""
    row = VIDEO_CAPTION + VIDEO_PANEL
    return row, 3 * VIDEO_PANEL + 4 * VIDEO_GAP, 2 * row + VIDEO_DOTS


def _video_corner(k: int) -> tuple[int, int]:
    """The top-left of pane ``k``'s picture, three to a row, under its caption band."""
    row = VIDEO_CAPTION + VIDEO_PANEL
    return (
        VIDEO_GAP + (k % 3) * (VIDEO_PANEL + VIDEO_GAP),
        (k // 3) * row + VIDEO_CAPTION,
    )


def _video_page(n: int, n_sequences: int) -> np.ndarray:
    """The frame's white page: each pane's caption, and a dot for each sequence, the
    ``n``-th filled, as uint8 RGB.
    """
    row, width, height = _video_geometry()
    page = Image.new("RGB", (width, height), _PAPER)
    draw = ImageDraw.Draw(page)
    font = _font(VIDEO_FONT)
    for k, caption in enumerate(_VIDEO_CAPTIONS):
        left, top = _video_corner(k)
        draw.text(
            (left + VIDEO_PANEL // 2, top - VIDEO_CAPTION // 2),
            caption,
            fill=_INK,
            font=font,
            anchor="mm",
        )
    middle = 2 * row + VIDEO_DOTS // 2
    for k in range(n_sequences):
        x = width // 2 + round((k - (n_sequences - 1) / 2) * 46)
        fill = _INK if k == n else _RULE
        draw.ellipse((x - 12, middle - 12, x + 12, middle + 12), fill=fill)
    return np.asarray(page)


def _video_writer(path: Path) -> Any:
    """An H.264 High writer at 24 frames per second, as every preview video is encoded."""
    import imageio.v2 as iio

    path.parent.mkdir(parents=True, exist_ok=True)
    # `cast` because imageio's writer is typed as an abstract base class but the
    # concrete subclass exposes `append_data`.
    return cast(
        Any,
        iio.get_writer(
            path,
            fps=FPS,
            codec="libx264",
            quality=None,
            output_params=["-crf", "22", "-profile:v", "high", "-level:v", "5.1"],
            pixelformat="yuv420p",
            macro_block_size=1,
        ),
    )


def write_video(
    library_root: Path,
    path: Path,
    seeds: Sequence[int] = SEEDS,
    opening: tuple[Path, int] | None = None,
) -> None:
    """Write the sequences ``seeds`` of the library at ``library_root`` to the MP4 ``path``.

    ``opening`` is the library and seed of a sequence of two objects that plays before
    them, such as the demo film's night scene, which a small demo library holds and the
    published library does not reproduce from a seed.

    Each frame shows the six panes in two rows of three under their captions, and a dot
    for each sequence, the one playing filled. The sequences need torch and the encoder
    imageio's ffmpeg, which the ``library`` extra installs.
    """
    scenes = [(library_root, seed, (2, 4)) for seed in seeds]
    if opening is not None:
        scenes.insert(0, (opening[0], opening[1], (2, 2)))
    with _video_writer(path) as writer:
        for n, (root, seed, n_objects) in enumerate(scenes):
            blank = _video_page(n, len(scenes))
            for panes in _sequence(root, seed, n_objects):
                frame = blank.copy()
                for k, caption in enumerate(_VIDEO_CAPTIONS):
                    left, top = _video_corner(k)
                    frame[top : top + VIDEO_PANEL, left : left + VIDEO_PANEL] = panes[
                        caption
                    ]
                writer.append_data(frame)
