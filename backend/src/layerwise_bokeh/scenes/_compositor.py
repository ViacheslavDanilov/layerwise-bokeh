"""Stage B: sample a scene from the library and compose aligned RGB/alpha/depth.

Depth is never re-estimated here: each object's precomputed full-frame disparity
is warped by the same homography as its RGBA and remapped into the disparity
range its trajectory occupies at that frame. The assigned slot seeds frame 1
only; every later range is derived from the object's scale ratio, so objects
move freely through depth and trajectories are validated against collisions
rather than made collision-proof by construction.
"""

from __future__ import annotations

import random
from collections.abc import Iterator
from dataclasses import dataclass, field
from pathlib import Path

import numpy as np

from layerwise_bokeh.core._collision import depth_separated, pair_collides
from layerwise_bokeh.core._fusion import (
    BG_BAND_TOP,
    assign_depth_slots,
    bg_normalize,
    place_in_band,
    source_range,
)
from layerwise_bokeh.core._library import (
    BACKGROUNDS,
    FOREGROUNDS,
    BackgroundAsset,
    ForegroundAsset,
    list_backgrounds,
    list_foregrounds,
    load_background,
    load_foreground,
)
from layerwise_bokeh.core._sequence_geometry import (
    EASING_FNS,
    Pose,
    SampleConfig,
    build_bg_homography,
    build_fg_homography,
    homography_flow,
    sample_bg_pose,
    sample_fg_pose,
    warp_depth,
    warp_pillow,
)
from layerwise_bokeh.core._split import TRAIN, in_split
from layerwise_bokeh.core._trajectory import (
    DepthRange,
    sample_end_pose,
    sample_start_range,
)

_ACTIVE_WIDTH = 0.08
_MAX_SAMPLE_TRIES = 50
_MAX_RANGE_TRIES = 100
_RANGE_GRID = 256
_FULL_COVERAGE = 0.999


class CollisionRetriesExhausted(RuntimeError):
    """No collision-free trajectory set was found within the retry budget.

    Raised instead of returning a scene whose objects still overlap at
    overlapping depth: such a sample has ambiguous depth ordering and would
    teach the model something untrue.
    """


@dataclass
class ObjectTrack:
    asset: ForegroundAsset
    # Kept although the composition never reads it: it records which slot seeded frame 1,
    # which is what lets a test assert the object actually leaves it.
    slot: tuple[float, float]
    pose_start: Pose
    pose_end: Pose
    easing: str
    depth_start: DepthRange
    depth_end: DepthRange
    range_fallback: bool = False


@dataclass
class Scene:
    background: BackgroundAsset
    objects: list[ObjectTrack]
    bg_pose_start: Pose
    bg_pose_end: Pose
    bg_easing: str
    n_frames: int
    size: int
    bg_band_top: float = BG_BAND_TOP
    n_rejections: int = 0
    n_range_fallbacks: int = 0


@dataclass
class FrameLayers:
    """A frame before compositing: the whole background and each whole object.

    Objects are indexed like ``RenderedFrame.object_alphas``, which holds their alpha
    masks, and each object's color and disparity are zero outside its alpha mask.
    Compositing the objects over the background in ``paint_order`` gives back the frame.
    """

    background_rgb: np.ndarray  # (H, W, 3) float32 in [0, 255]
    background_disparity: np.ndarray  # (H, W) float32 in [0, 1]
    object_rgbs: list[np.ndarray]  # (H, W, 3) float32 in [0, 255], one per object
    object_disparities: list[np.ndarray]  # (H, W) float32 in [0, 1], one per object
    paint_order: list[int]  # object indices, far to near


@dataclass
class RenderedFrame:
    rgb: np.ndarray  # (H, W, 3) float32 in [0, 255]
    alpha: np.ndarray  # (H, W) float32 union alpha
    disparity: np.ndarray  # (H, W) float32 in [0, 1]
    object_alphas: list[np.ndarray] = field(
        default_factory=list,
    )  # one per object, indexed by position in Scene.objects
    layers: FrameLayers | None = None  # only when render_scene is asked for them
    #: (H, W, 2) float32, pixels to the next frame, from the front-most surface: only when
    #: asked for, and never on the last frame, which has no next.
    flow: np.ndarray | None = None
    #: (H, W, 2) float32, pixels to the previous frame, from the front-most surface: only
    #: when asked for, and never on the first frame, which has no previous.
    flow_back: np.ndarray | None = None
    #: (H, W) bool, True where the front-most surface is not visible in the next frame:
    #: only when asked for, and never on the last frame.
    occlusion: np.ndarray | None = None
    #: (H, W) bool, True where the front-most surface is not visible in the previous frame:
    #: only when asked for, and never on the first frame.
    occlusion_back: np.ndarray | None = None


def library_ids(library_root: Path, split: str = TRAIN) -> tuple[list[str], list[str]]:
    """The ids of the foregrounds and of the backgrounds in ``split``.

    One listing of the library, which a caller that samples many scenes makes once and
    passes to every ``sample_scene``: a full library is tens of thousands of folders.
    """
    return (
        in_split(list_foregrounds(library_root), FOREGROUNDS, split),
        in_split(list_backgrounds(library_root), BACKGROUNDS, split),
    )


def sample_scene(
    library_root: Path,
    seed: int,
    n_frames: int,
    size: int,
    n_objects: int,
    cfg: SampleConfig | None = None,
    bg_band_top: float = BG_BAND_TOP,
    split: str = TRAIN,
    asset_ids: tuple[list[str], list[str]] | None = None,
) -> Scene:
    """Sample objects, a background, poses, easings, and depth trajectories.

    The assets are drawn from ``split``, ``train``, ``test`` or ``all``. ``asset_ids``
    is ``library_ids(library_root, split)`` when the caller listed the library already;
    without it, the library is listed here.
    """
    cfg = cfg or SampleConfig()
    rng = random.Random(f"scene:{seed}")

    fg_ids, bg_ids = asset_ids or library_ids(library_root, split)
    if not fg_ids or not bg_ids:
        raise SystemExit(
            f"library at {library_root} has no {split} foregrounds/backgrounds",
        )

    n_objects = min(n_objects, len(fg_ids))
    chosen_fg = rng.sample(fg_ids, n_objects)
    background = load_background(library_root, rng.choice(bg_ids))

    slots = assign_depth_slots(n_objects, bg_band_top=bg_band_top)
    # Loaded once, outside the retry loop: a rejected trajectory set keeps the
    # same assets, so re-decoding the PNGs on every attempt is pure I/O.
    assets = [load_foreground(library_root, fid) for fid in chosen_fg]

    def _build_objects(attempt_rng: random.Random) -> tuple[list[ObjectTrack], int]:
        objs: list[ObjectTrack] = []
        fallbacks = 0
        for idx, asset in enumerate(assets):
            # The poses and the easing are drawn in this order, so a seed keeps its
            # sequence only while this order does.
            pose_start = sample_fg_pose(attempt_rng, cfg)
            pose_end = sample_fg_pose(attempt_rng, cfg)
            easing = attempt_rng.choice(cfg.easings)
            slot = slots[idx]
            depth_start = sample_start_range(
                attempt_rng,
                slot,
                min(_ACTIVE_WIDTH, slot[1] - slot[0]),
            )
            pose_end, depth_end, used_fallback = sample_end_pose(
                attempt_rng,
                cfg,
                depth_start,
                pose_start.scale,
                bg_band_top,
                _MAX_RANGE_TRIES,
            )
            fallbacks += int(used_fallback)
            objs.append(
                ObjectTrack(
                    asset=asset,
                    slot=slot,
                    pose_start=pose_start,
                    pose_end=pose_end,
                    easing=easing,
                    depth_start=depth_start,
                    depth_end=depth_end,
                    range_fallback=used_fallback,
                ),
            )
        # Far-to-near at frame 1. render_scene derives paint order per frame,
        # so this only fixes which alpha layer each object owns for the clip.
        objs.sort(key=lambda o: o.depth_start.center)
        return objs, fallbacks

    def _has_collision(objs: list[ObjectTrack]) -> bool:
        if len(objs) < 2:
            return False
        for i in range(n_frames):
            t = 0.0 if n_frames == 1 else i / (n_frames - 1)
            # Depth first: a pair whose intervals are apart cannot collide, so an object
            # is warped only when some pair of it can.
            homographies, intervals = [], []
            for o in objs:
                ease = EASING_FNS[o.easing](t)
                pose = o.pose_start.lerp(o.pose_end, ease)
                homographies.append(
                    build_fg_homography(pose, o.asset.rgb.size[0], size)
                )
                r = o.depth_start.lerp(o.depth_end, ease)
                intervals.append((r.mind, r.maxd))
            masks: dict[int, np.ndarray] = {}
            for x in range(len(objs)):
                for y in range(x + 1, len(objs)):
                    if depth_separated(intervals[x], intervals[y]):
                        continue
                    for k in (x, y):
                        if k not in masks:
                            masks[k] = _alpha_of(objs[k], homographies[k], size)
                    if pair_collides(masks[x], intervals[x], masks[y], intervals[y]):
                        return True
        return False

    n_rejections = 0
    objects, n_range_fallbacks = _build_objects(rng)
    while _has_collision(objects):
        n_rejections += 1
        if n_rejections >= _MAX_SAMPLE_TRIES:
            raise CollisionRetriesExhausted(
                f"seed {seed}: {len(objects)} objects still collide after "
                f"{_MAX_SAMPLE_TRIES} attempts",
            )
        objects, n_range_fallbacks = _build_objects(rng)

    return Scene(
        background=background,
        objects=objects,
        bg_pose_start=sample_bg_pose(rng, cfg),
        bg_pose_end=sample_bg_pose(rng, cfg),
        bg_easing=rng.choice(cfg.easings),
        n_frames=n_frames,
        size=size,
        bg_band_top=bg_band_top,
        n_rejections=n_rejections,
        n_range_fallbacks=n_range_fallbacks,
    )


def render_scene(
    scene: Scene,
    layers: bool = False,
    flow: bool = False,
    flow_back: bool = False,
    occlusion: bool = False,
    occlusion_back: bool = False,
) -> list[RenderedFrame]:
    """Compose every frame: warp the precomputed triplet, band depth, composite.

    With ``layers``, each frame also keeps what it was composited from. Off by default:
    the layers hold several more copies of the frame, which a caller that composites
    only would carry for nothing.

    With ``flow``, each frame but the last carries its forward optical flow. Every layer
    moves by a known homography, so the flow is exact: per pixel, the motion of the
    front-most surface, the last-painted object whose alpha is at least 0.5 there, else
    the background's. The flow itself marks no occlusion. With ``flow_back``, each frame
    but the first carries its backward flow the same way: where the front-most surface at
    each pixel was in the previous frame. With ``occlusion``, each frame but the last
    carries a mask of the pixels whose surface is not visible in the next frame, because
    it leaves the frame or another surface is in front of it there; ``occlusion_mask``
    says how. With ``occlusion_back``, each frame but the first carries the same mask
    toward the previous frame, computed on its own with the backward flow: it is not the
    previous frame's mask read the other way round.
    """
    return list(
        iter_frames(scene, layers, flow, flow_back, occlusion, occlusion_back),
    )


def occlusion_mask(
    front_now: np.ndarray,
    front_next: np.ndarray,
    flow: np.ndarray,
) -> np.ndarray:
    """Where a frame's front-most surface is not visible in the next frame.

    ``front_now`` and ``front_next`` say which surface is in front at each pixel of the
    two frames, an object's index or -1 for the background, and ``flow`` is the forward
    flow. A pixel is occluded when it lands outside the next frame, or when the surface
    at the nearest pixel to where it lands is not the one it carries.
    """
    h, w = front_now.shape
    # Plain nearest: np.round would send ties to the even pixel.
    x = np.floor(np.arange(w)[None, :] + flow[..., 0] + 0.5).astype(int)
    y = np.floor(np.arange(h)[:, None] + flow[..., 1] + 0.5).astype(int)
    inside = (x >= 0) & (x < w) & (y >= 0) & (y < h)
    landed = front_next[np.clip(y, 0, h - 1), np.clip(x, 0, w - 1)]
    return ~inside | (landed != front_now)


def _background_homography(scene: Scene, t: float) -> np.ndarray:
    """The background's forward homography at time ``t`` in [0, 1]."""
    pose = scene.bg_pose_start.lerp(scene.bg_pose_end, EASING_FNS[scene.bg_easing](t))
    return build_bg_homography(pose, scene.background.rgb.size[0], scene.size)


def _visible_background_range(scene: Scene) -> tuple[float, float]:
    """The relief range of the background pixels that some frame of the clip shows.

    The library stores a background larger than the frame, to leave room for panning, so
    its whole map would reach into margins no frame shows and the visible part would fill
    only a slice of the band. Pixels a warp leaves empty are left out. Each frame is
    warped onto a grid of at most ``_RANGE_GRID`` pixels a side. That keeps the pass to a
    few percent of a render, and moves the stretched disparity by a few 16-bit steps at
    most against warps at full size.
    """
    depth = scene.background.depth
    ones = np.ones_like(depth)
    grid = min(scene.size, _RANGE_GRID)
    shrink = np.diag([grid / scene.size, grid / scene.size, 1.0])
    seen = []
    for i in range(scene.n_frames):
        t = 0.0 if scene.n_frames == 1 else i / (scene.n_frames - 1)
        h = shrink @ _background_homography(scene, t)
        warped = warp_depth(depth, h, grid)
        covered = warp_depth(ones, h, grid) > _FULL_COVERAGE
        seen.append(warped[covered])
    return source_range(np.concatenate(seen))


#: The relief ranges of a scene: the background's, and each object's.
type Relief = tuple[tuple[float, float], list[tuple[float, float]]]


def relief_ranges(scene: Scene) -> Relief:
    """The ranges each map's relief is stretched over, once per clip: a range taken from
    each warped frame would change as an object scales, leaves the frame or is cropped.
    An object's is its whole matte, the background's is the part of it any frame shows.
    """
    return _visible_background_range(scene), [
        source_range(o.asset.depth, o.asset.alpha) for o in scene.objects
    ]


def _object_homography(scene: Scene, obj: ObjectTrack, t: float) -> np.ndarray:
    """An object's forward homography at time ``t`` in [0, 1]."""
    pose = obj.pose_start.lerp(obj.pose_end, EASING_FNS[obj.easing](t))
    return build_fg_homography(pose, obj.asset.rgb.size[0], scene.size)


def _draw_order(
    scene: Scene,
    t: float,
) -> tuple[list[tuple[float, float]], list[int]]:
    """Each object's target disparity band at time ``t``, and the objects far to near.

    The bands are indexed by object. The order sorts them by the middle of the band, low
    disparity first, which is the order they are painted in.
    """
    bands = []
    for obj in scene.objects:
        r = obj.depth_start.lerp(obj.depth_end, EASING_FNS[obj.easing](t))
        bands.append((r.mind, r.maxd))
    order = sorted(
        range(len(bands)), key=lambda idx: (bands[idx][0] + bands[idx][1]) / 2.0
    )
    return bands, order


def _bounds(alpha: np.ndarray) -> tuple[slice, slice] | None:
    """The rows and columns that hold every pixel where ``alpha > 0``, or None if none."""
    shown = alpha > 0
    rows = np.flatnonzero(shown.any(axis=1))
    if rows.size == 0:
        return None
    cols = np.flatnonzero(shown.any(axis=0))
    return slice(rows[0], rows[-1] + 1), slice(cols[0], cols[-1] + 1)


def _alpha_of(obj: ObjectTrack, h: np.ndarray, size: int) -> np.ndarray:
    """An object's alpha, 0 to 1, warped by the forward homography ``h`` into the frame."""
    return np.asarray(warp_pillow(obj.asset.rgb, h, size))[..., 3] / 255.0


def _front_map(scene: Scene, t: float) -> np.ndarray:
    """The surface in front at each pixel of the frame at time ``t``, an object's index
    or -1 for the background: the last object in paint order whose alpha is at least 0.5.
    """
    front = np.full((scene.size, scene.size), -1, dtype=np.int16)
    for idx in _draw_order(scene, t)[1]:
        obj = scene.objects[idx]
        alpha = np.asarray(
            warp_pillow(
                obj.asset.rgb.getchannel("A"),
                _object_homography(scene, obj, t),
                scene.size,
            ),
            dtype=np.float32,
        )
        front[alpha >= 127.5] = idx
    return front


def iter_frames(
    scene: Scene,
    layers: bool = False,
    flow: bool = False,
    flow_back: bool = False,
    occlusion: bool = False,
    occlusion_back: bool = False,
    frames: range | None = None,
    relief: Relief | None = None,
) -> Iterator[RenderedFrame]:
    """``render_scene`` one frame at a time, so a writer never holds the whole clip.

    ``frames`` composes that run of the clip's frames alone, each the same as in a whole
    pass, and ``relief`` is ``relief_ranges(scene)`` for a caller that composes several
    runs of one scene.
    """
    size = scene.size
    bg_range, object_ranges = relief or relief_ranges(scene)
    frames = range(scene.n_frames) if frames is None else frames

    prev_front = np.empty((0, 0), dtype=np.int16)
    if occlusion_back and frames.start > 0:
        # What a whole pass would have kept from the frame before the first one here.
        prev_front = _front_map(scene, (frames.start - 1) / (scene.n_frames - 1))
    for i in frames:
        t = 0.0 if scene.n_frames == 1 else i / (scene.n_frames - 1)
        # The next frame's time, when there is one and the flow toward it is wanted,
        # and the previous frame's likewise.
        t_next = (
            (i + 1) / (scene.n_frames - 1)
            if (flow or occlusion) and i + 1 < scene.n_frames
            else None
        )
        t_prev = (
            (i - 1) / (scene.n_frames - 1)
            if (flow_back or occlusion_back) and i > 0
            else None
        )

        bg_h = _background_homography(scene, t)
        frame_flow = None
        if t_next is not None:
            frame_flow = homography_flow(
                bg_h, _background_homography(scene, t_next), size
            )
        frame_flow_back = None
        if t_prev is not None:
            frame_flow_back = homography_flow(
                bg_h,
                _background_homography(scene, t_prev),
                size,
            )
        bg_rgb = np.asarray(
            warp_pillow(scene.background.rgb, bg_h, size),
            dtype=np.float32,
        )[..., :3]
        bg_disp = warp_depth(scene.background.depth, bg_h, size)

        rgb = bg_rgb.copy()
        union_alpha = np.zeros((size, size), dtype=np.float32)
        disparity = bg_normalize(bg_disp, bg_range, bg_band_top=scene.bg_band_top)
        # Indexed by object, not by draw order: the spec fixes each object to
        # one alpha channel for the whole clip, and paint order changes per
        # frame.
        object_alphas = [np.zeros((size, size), dtype=np.float32)] * len(scene.objects)
        n_kept = len(scene.objects) if layers else 0
        object_rgbs = [np.zeros((size, size, 3), dtype=np.float32)] * n_kept
        object_disparities = [np.zeros((size, size), dtype=np.float32)] * n_kept
        background_disparity = disparity
        # The objects are blended into copies of these in place; the layers keep the
        # background's own.
        disparity = background_disparity.copy()

        bands, draw_order = _draw_order(scene, t)
        # The surface in front at each pixel, an object's index or -1, for the occlusion
        # mask; the same rule the flow uses.
        front_now = np.full((size, size), -1, dtype=np.int16)
        for idx in draw_order:
            obj = scene.objects[idx]
            band_lo, band_hi = bands[idx]
            fg_h = _object_homography(scene, obj, t)

            warped_rgba = np.asarray(
                warp_pillow(obj.asset.rgb, fg_h, size),
                dtype=np.float32,
            )
            a = warped_rgba[..., 3] / 255.0
            object_alphas[idx] = a.astype(np.float32, copy=False)
            # An object is blended, placed and tracked only where it is: elsewhere its
            # alpha is 0 and every one of these leaves the pixel as it was.
            box = _bounds(a)
            if box is None:
                if layers:
                    object_rgbs[idx] = np.zeros((size, size, 3), dtype=np.float32)
                    object_disparities[idx] = np.zeros((size, size), dtype=np.float32)
                continue
            warped_depth = warp_depth(obj.asset.depth, fg_h, size)
            a_box = a[box]
            obj_disp = place_in_band(
                warped_depth[box],
                a_box,
                band_lo,
                band_hi,
                object_ranges[idx],
            )

            a3 = a_box[..., None]
            rgb[box] = a3 * warped_rgba[box][..., :3] + (1.0 - a3) * rgb[box]
            union_alpha[box] = np.maximum(union_alpha[box], a_box)
            disparity[box] = a_box * obj_disp + (1.0 - a_box) * disparity[box]
            front = a_box >= 0.5
            front_now[box][front] = idx
            if frame_flow is not None and t_next is not None:
                frame_flow[box][front] = homography_flow(
                    fg_h,
                    _object_homography(scene, obj, t_next),
                    size,
                    box,
                )[front]
            if frame_flow_back is not None and t_prev is not None:
                frame_flow_back[box][front] = homography_flow(
                    fg_h,
                    _object_homography(scene, obj, t_prev),
                    size,
                    box,
                )[front]
            if layers:
                inside = a_box > 0
                rgbs = np.zeros((size, size, 3), dtype=np.float32)
                rgbs[box] = np.where(inside[..., None], warped_rgba[box][..., :3], 0)
                object_rgbs[idx] = rgbs
                disps = np.zeros((size, size), dtype=np.float32)
                disps[box] = np.where(inside, obj_disp, 0)
                object_disparities[idx] = disps

        frame_occlusion = None
        if occlusion and frame_flow is not None and t_next is not None:
            frame_occlusion = occlusion_mask(
                front_now, _front_map(scene, t_next), frame_flow
            )
        frame_occlusion_back = None
        if occlusion_back and frame_flow_back is not None and t_prev is not None:
            # The previous frame's own front map, kept: the same warps would give it again.
            frame_occlusion_back = occlusion_mask(
                front_now, prev_front, frame_flow_back
            )
        prev_front = front_now

        yield RenderedFrame(
            rgb=rgb.astype(np.float32, copy=False),
            alpha=union_alpha.astype(np.float32, copy=False),
            disparity=np.clip(disparity, 0.0, 1.0).astype(np.float32, copy=False),
            object_alphas=object_alphas,
            layers=FrameLayers(
                background_rgb=bg_rgb,
                background_disparity=background_disparity,
                object_rgbs=object_rgbs,
                object_disparities=object_disparities,
                paint_order=draw_order,
            )
            if layers
            else None,
            flow=frame_flow if flow else None,
            flow_back=frame_flow_back if flow_back else None,
            occlusion=frame_occlusion,
            occlusion_back=frame_occlusion_back,
        )
