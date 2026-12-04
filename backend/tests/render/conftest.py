from __future__ import annotations

from pathlib import Path

import pytest
from fixture_library import build_library


@pytest.fixture
def library(tmp_path: Path) -> Path:
    return build_library(tmp_path / "library", ("fg_a", "fg_b"), ("bg_a", "bg_b"))
