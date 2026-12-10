"""LAYERWISE_BOKEH_LAYERED_CHUNK caps how many frames are rendered together."""

import pytest
import torch

from layerwise_bokeh.layered import _sequence


def _chunk_sizes(monkeypatch: pytest.MonkeyPatch, frames: int) -> list[int]:
    sizes: list[int] = []

    def record(chunk, focus_disparity, strength, device):
        sizes.append(len(chunk))
        return iter(())

    monkeypatch.setattr(_sequence, "_render_chunk", record)
    list(
        _sequence.render_sequence(
            [object()] * frames, [0.0] * frames, 1.0, torch.device("cpu")
        )
    )
    return sizes


def test_chunk_variable_sets_the_frames_rendered_together(monkeypatch):
    monkeypatch.setenv(_sequence.CHUNK_VARIABLE, "2")
    assert _chunk_sizes(monkeypatch, 5) == [2, 2, 1]


def test_chunk_defaults_to_the_module_constant(monkeypatch):
    monkeypatch.delenv(_sequence.CHUNK_VARIABLE, raising=False)
    frames = _sequence.CHUNK + 3
    assert _chunk_sizes(monkeypatch, frames) == [_sequence.CHUNK, 3]


@pytest.mark.parametrize("value", ["0", str(_sequence.CHUNK + 1), "many"])
def test_chunk_variable_outside_its_range_is_refused(monkeypatch, value):
    monkeypatch.setenv(_sequence.CHUNK_VARIABLE, value)
    with pytest.raises(ValueError):
        _chunk_sizes(monkeypatch, 3)
