#!/usr/bin/env python3
"""Assemble the demo container build context or validate and stage its library."""

import argparse
import filecmp
import shutil
import subprocess
import tempfile
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
DEPLOY = ROOT / "deploy/demo"
LIBRARY = Path("backend/data/library_demo")
ESTIMATORS = ("da2-base", "da2-large", "da2-small", "depth-pro")
DEMO_FILES = (
    ".dockerignore",
    "Dockerfile",
    "nginx.conf",
    "demo_api.py",
    "start.sh",
)
SOURCE_PATHS = (
    "pyproject.toml",
    "uv.lock",
    "backend/pyproject.toml",
    "backend/src",
    "frontend/next.config.ts",
    "frontend/package.json",
    "frontend/pnpm-lock.yaml",
    "frontend/pnpm-workspace.yaml",
    "frontend/postcss.config.mjs",
    "frontend/public",
    "frontend/src",
    "frontend/tsconfig.json",
)


def _copy(source: Path, target: Path) -> None:
    if source.is_symlink() or not source.is_file():
        raise ValueError(f"Expected a regular file at {source}")
    target.parent.mkdir(parents=True, exist_ok=True)
    shutil.copyfile(source, target)


def _entries(directory: Path) -> dict[str, Path]:
    if directory.is_symlink() or not directory.is_dir():
        raise ValueError(f"Expected a directory at {directory}")
    return {
        path.name: path for path in directory.iterdir() if not path.name.startswith(".")
    }


def _require_entries(directory: Path, names: tuple[str, ...]) -> dict[str, Path]:
    entries = _entries(directory)
    expected = set(names)
    if entries.keys() != expected:
        missing = sorted(expected - entries.keys())
        extra = sorted(entries.keys() - expected)
        raise ValueError(
            f"Unexpected entries in {directory}. Missing {missing}; extra {extra}."
        )
    return entries


def _copy_library(source: Path, stage: Path) -> None:
    _require_entries(source, ESTIMATORS)
    for estimator in ESTIMATORS:
        _require_entries(source / estimator, ("foregrounds", "backgrounds"))
        for kind, count, files in (
            (
                "foregrounds",
                7,
                (
                    "alpha.png",
                    "depth.png",
                    "depth_input.png",
                    "depth_raw.png",
                    "meta.json",
                    "rgb.png",
                ),
            ),
            ("backgrounds", 1, ("depth.png", "rgb.png")),
        ):
            directory = source / estimator / kind
            assets = _entries(directory).values()
            if len(assets) != count:
                raise ValueError(f"Expected {count} asset directories in {directory}")
            for asset in assets:
                _require_entries(asset, files)
                for file in files:
                    _copy(asset / file, stage / estimator / kind / asset.name / file)


def _copy_context(stage: Path) -> None:
    tracked = subprocess.check_output(
        ["git", "ls-files", "-z", "--", *SOURCE_PATHS], cwd=ROOT
    )
    for path in tracked.decode().split("\0"):
        if path:
            _copy(ROOT / path, stage / path)
    for file in DEMO_FILES:
        _copy(DEPLOY / file, stage / file)


def _identical(out: Path, stage: Path) -> bool:
    expected = sorted(path.relative_to(stage) for path in stage.rglob("*"))
    actual = sorted(path.relative_to(out) for path in out.rglob("*"))
    return expected == actual and all(
        not (out / path).is_symlink()
        and (
            (out / path).is_dir()
            if (stage / path).is_dir()
            else (out / path).is_file()
            and filecmp.cmp(out / path, stage / path, shallow=False)
        )
        for path in expected
    )


def assemble(out: Path, *, source: Path | None = None) -> None:
    if out.is_symlink():
        raise ValueError(f"Output must not be a symlink: {out}")
    out = out.resolve()
    if out.is_relative_to(ROOT) or ROOT.is_relative_to(out):
        raise ValueError("Choose an output directory outside the repository.")
    parent = out.parent
    while not parent.exists():
        parent = parent.parent
    with tempfile.TemporaryDirectory(prefix=".demo-", dir=parent) as tmp:
        stage = Path(tmp) / "demo"
        if source is None:
            _copy_context(stage)
        else:
            _copy_library(source, stage)
        if out.exists():
            if not out.is_dir():
                raise ValueError(f"Output must be a directory: {out}")
            if any(out.iterdir()):
                if _identical(out, stage):
                    return
                raise ValueError(
                    f"Output has other content: {out}. Choose an empty directory."
                )
        out.parent.mkdir(parents=True, exist_ok=True)
        stage.rename(out)


def main(argv: list[str] | None = None) -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    mode = parser.add_mutually_exclusive_group(required=True)
    mode.add_argument("--out", type=Path, help="Build context output directory")
    mode.add_argument("--library", type=Path, help="Validated library output directory")
    parser.add_argument(
        "--source", type=Path, help=f"Library source (default: {LIBRARY})"
    )
    args = parser.parse_args(argv)
    if args.out is not None and args.source is not None:
        parser.error("--source requires --library")
    out = args.out if args.out is not None else args.library
    source = (args.source or ROOT / LIBRARY) if args.library is not None else None
    try:
        assemble(out, source=source)
    except (OSError, ValueError, subprocess.CalledProcessError) as exc:
        parser.exit(1, f"{exc}\n")
    print(out.resolve())


if __name__ == "__main__":
    main()
