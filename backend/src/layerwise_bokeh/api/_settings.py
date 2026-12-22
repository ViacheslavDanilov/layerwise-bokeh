"""Where the API finds the libraries it serves and the sequences it writes.

Five environment variables, all optional:

``LAYERWISE_BOKEH_DATA_ROOT``
    The single directory everything generated lives under. Defaults to ``data``,
    which is where it already is when the API runs from ``backend/``. Compose sets
    it to ``/data`` and mounts the real root there.

``CORS_ORIGINS``
    Comma-separated origins allowed to call the API from a browser. Defaults to the dev
    frontend under both of its names, ``http://localhost:3000`` and
    ``http://127.0.0.1:3000``. The page and the API are always on different ports, so
    without this every request from the browser is refused.

``LAYERWISE_BOKEH_LIBRARY``
    Where the libraries are, when it is not ``$LAYERWISE_BOKEH_DATA_ROOT/library``. Either one
    library, such as ``data/library_dev/da2-large``, which holds ``foregrounds/`` and
    ``backgrounds/`` directly, or a directory with one library per subdirectory, such as
    one per depth estimator.

``LAYERWISE_BOKEH_RENDER_BOKEH``
    Whether a generated sequence gets its bokeh, rendered with it by the layered renderer.
    On unless it is ``0``, ``false`` or ``no``, and only ever when torch is installed. The
    browser smoke test turns it off, so it behaves the same with and without torch.

``LAYERWISE_BOKEH_WORKERS``
    How many processes write one new sequence, 1 by default. More use more cores, and
    the files are the same. Each takes about 1.3 GB at 512 px and 5 GB at 1024 px, or
    0.3 GB and 1 GB when ``LAYERWISE_BOKEH_LAYERED_CHUNK`` is 1.

Resolution is lazy, per request, not at import. The container has to be able to start
before the library volume is populated, and ``/health`` must answer either way.
"""

from __future__ import annotations

import os
from collections.abc import Mapping
from dataclasses import dataclass
from pathlib import Path

DEFAULT_DATA_ROOT = "data"
# Both spellings of the dev frontend: a browser treats them as different origins, and
# opening the page by IP otherwise gets every request refused with no explanation.
DEFAULT_CORS_ORIGINS = ("http://localhost:3000", "http://127.0.0.1:3000")

# A library is a directory holding these two. Both must exist: a library with no
# backgrounds cannot produce a sequence, and finding out at generation time gives a 500
# where a named configuration error belongs.
_REQUIRED_SUBDIRS = ("foregrounds", "backgrounds")


class LibraryUnavailableError(RuntimeError):
    """No usable library at the configured path."""


@dataclass(frozen=True)
class Settings:
    library: Path
    sequences: Path
    cors_origins: tuple[str, ...] = DEFAULT_CORS_ORIGINS
    render_bokeh: bool = True
    workers: int = 1


def load_settings(env: Mapping[str, str] | None = None) -> Settings:
    """Read the five variables. An empty value counts as unset, because that is what
    ``docker compose`` passes through for a ``.env`` key with nothing after the ``=``.
    """
    env = os.environ if env is None else env
    data_root = Path(env.get("LAYERWISE_BOKEH_DATA_ROOT") or DEFAULT_DATA_ROOT)
    library = Path(env.get("LAYERWISE_BOKEH_LIBRARY") or data_root / "library")
    origins = tuple(
        o.strip() for o in env.get("CORS_ORIGINS", "").split(",") if o.strip()
    )
    return Settings(
        library=library,
        sequences=data_root / "sequences",
        cors_origins=origins or DEFAULT_CORS_ORIGINS,
        render_bokeh=(env.get("LAYERWISE_BOKEH_RENDER_BOKEH") or "1").strip().lower()
        not in ("0", "false", "no"),
        workers=_workers(env.get("LAYERWISE_BOKEH_WORKERS")),
    )


def _workers(value: str | None) -> int:
    if not value:
        return 1
    if not value.isdecimal() or int(value) < 1:
        raise ValueError(
            f"LAYERWISE_BOKEH_WORKERS must be a whole number from 1: {value!r}"
        )
    return int(value)


def _missing_subdirs(path: Path) -> list[str]:
    return [name for name in _REQUIRED_SUBDIRS if not (path / name).is_dir()]


def find_libraries(settings: Settings) -> list[Path]:
    """Every library at the configured path, in name order, or raise naming the path.

    The path is a library when it holds both subdirectories, and a broken one when it
    holds only one of them. Otherwise each immediate subdirectory holding both is a
    library. A name starting with a dot is skipped, because that is how a build still in
    progress is kept out of view until it is renamed into place.
    """
    root = settings.library
    if not root.is_dir():
        raise LibraryUnavailableError(
            f"no library at {root}. Build one with layerwise_bokeh.library.build, "
            f"or point LAYERWISE_BOKEH_LIBRARY at an existing one.",
        )
    missing = _missing_subdirs(root)
    if not missing:
        return [root]
    if len(missing) < len(_REQUIRED_SUBDIRS):
        raise LibraryUnavailableError(
            f"{root} is not a library: missing {', '.join(missing)}",
        )
    libraries = sorted(
        child
        for child in root.iterdir()
        if child.is_dir()
        and not child.name.startswith(".")
        and not _missing_subdirs(child)
    )
    if not libraries:
        raise LibraryUnavailableError(
            f"no library at {root}: it is neither a library nor a directory of them. "
            f"Build one with layerwise_bokeh.library.build, or point LAYERWISE_BOKEH_LIBRARY "
            f"at one.",
        )
    return libraries
