"""Verify the assembled build context and the separately validated library."""

import importlib.util
from pathlib import Path

import pytest

SCRIPT = Path(__file__).resolve().parents[2] / "scripts" / "assemble_demo.py"
FOREGROUND_FILES = (
    "alpha.png",
    "depth.png",
    "depth_input.png",
    "depth_raw.png",
    "meta.json",
    "rgb.png",
)


@pytest.fixture
def assembler(tmp_path, monkeypatch):
    spec = importlib.util.spec_from_file_location("assemble_demo", SCRIPT)
    assert spec is not None and spec.loader is not None
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    root = tmp_path / "checkout"
    deploy = root / "deploy/demo"
    monkeypatch.setattr(module, "ROOT", root)
    monkeypatch.setattr(module, "DEPLOY", deploy)
    return module


def _write(path: Path) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(path.name)


@pytest.fixture
def library(assembler):
    source = assembler.ROOT / assembler.LIBRARY
    for estimator in ("da2-base", "da2-large", "da2-small", "depth-pro"):
        for index in range(7):
            for name in FOREGROUND_FILES:
                _write(source / estimator / "foregrounds" / str(index) / name)
        for name in ("depth.png", "rgb.png"):
            _write(source / estimator / "backgrounds" / "0" / name)
    return source


def _files(directory: Path) -> set[str]:
    return {
        path.relative_to(directory).as_posix()
        for path in directory.rglob("*")
        if path.is_file()
    }


def test_context_copies_only_build_inputs(assembler, library, tmp_path, monkeypatch):
    directories = {"backend/src", "frontend/public", "frontend/src"}
    tracked = [
        f"{path}/tracked.txt" if path in directories else path
        for path in assembler.SOURCE_PATHS
    ]
    for path in tracked:
        _write(assembler.ROOT / path)
    _write(assembler.ROOT / "frontend/public/untracked.txt")
    for path in assembler.DEMO_FILES:
        _write(assembler.DEPLOY / path)

    def ls_files(command, *, cwd):
        assert command == ["git", "ls-files", "-z", "--", *assembler.SOURCE_PATHS]
        assert cwd == assembler.ROOT
        return "".join(f"{path}\0" for path in tracked).encode()

    monkeypatch.setattr(assembler.subprocess, "check_output", ls_files)
    out = tmp_path / "context"
    assembler.main(["--out", str(out)])

    assert _files(out) == set(tracked) | set(assembler.DEMO_FILES)
    assert not (out / "backend/data").exists()
    created = out.stat()
    assembler.main(["--out", str(out)])
    assert out.stat().st_ino == created.st_ino
    assert out.stat().st_mtime_ns == created.st_mtime_ns


def test_library_copies_176_files_and_ignores_dotfiles(assembler, library, tmp_path):
    expected = _files(library)
    assert len(expected) == 176
    _write(library / ".DS_Store")
    _write(library / "da2-base/foregrounds/0/.DS_Store")
    out = tmp_path / "library"
    assembler.main(["--library", str(out)])

    assert _files(out) == expected
    created = out.stat()
    assembler.main(["--library", str(out), "--source", str(library)])
    assert out.stat().st_ino == created.st_ino
    assert out.stat().st_mtime_ns == created.st_mtime_ns


@pytest.mark.parametrize(
    ("problem", "expected"),
    [
        ("asset_count", "Expected 7 asset directories"),
        ("missing_file", "Missing ['alpha.png']"),
        ("extra_file", "extra ['notes.txt']"),
        ("extra_estimator", "extra ['another-estimator']"),
    ],
)
def test_invalid_library_leaves_no_output(
    assembler, library, tmp_path, capsys, problem, expected
):
    foreground = library / "da2-base/foregrounds/0"
    if problem == "asset_count":
        for path in foreground.iterdir():
            path.unlink()
        foreground.rmdir()
    elif problem == "missing_file":
        (foreground / "alpha.png").unlink()
    elif problem == "extra_file":
        _write(foreground / "notes.txt")
    else:
        (library / "another-estimator").mkdir()
    out = tmp_path / "upload" / "library"

    with pytest.raises(SystemExit) as exc:
        assembler.main(["--library", str(out), "--source", str(library)])

    assert exc.value.code == 1
    assert expected in capsys.readouterr().err
    assert not out.parent.exists()
