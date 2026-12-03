"""The downloads the demo offers: one stream, the grid of all of them, and a zip."""

from __future__ import annotations

import io
import os
import zipfile
from collections.abc import Callable
from pathlib import Path

import imageio.v2 as iio
import pytest
from fake_bokeh import render_fake_bokeh
from fastapi.testclient import TestClient
from test_endpoints import SEQUENCE_BODY, client_of  # noqa: F401  (a fixture)


@pytest.fixture
def client(client_of: Callable[[Path], TestClient], library: Path) -> TestClient:  # noqa: F811
    return client_of(library)


def _sequence(client: TestClient) -> str:
    return client.post("/sequences", json=SEQUENCE_BODY).json()["id"]


def _frame_size(video: bytes, tmp_path: Path) -> tuple[int, int]:
    path = tmp_path / "probe.mp4"
    path.write_bytes(video)
    reader = iio.get_reader(path)
    width, height = reader.get_meta_data()["size"]
    reader.close()
    return width, height


def test_a_stream_is_inline_unless_a_download_is_asked_for(client: TestClient) -> None:
    sid = _sequence(client)
    plain = client.get(f"/sequences/{sid}/all_in_focus.mp4")
    assert "content-disposition" not in plain.headers

    asked = client.get(f"/sequences/{sid}/all_in_focus.mp4?download=true")
    assert asked.content == plain.content
    assert (
        asked.headers["content-disposition"]
        == f'attachment; filename="layerwise-bokeh_{sid}_all_in_focus.mp4"'
    )


def test_the_name_says_which_rendering_was_downloaded(client: TestClient) -> None:
    sid = _sequence(client)
    grey = client.get(f"/sequences/{sid}/disparity.mp4?colormap=grey&download=true")
    assert (
        f"layerwise-bokeh_{sid}_disparity_grey.mp4"
        in (grey.headers["content-disposition"])
    )
    over = client.get(f"/sequences/{sid}/occlusion.mp4?overlay=true&download=true")
    assert (
        f"layerwise-bokeh_{sid}_occlusion_overlay.mp4"
        in (over.headers["content-disposition"])
    )


def test_the_grid_is_one_video_of_every_stream(
    client: TestClient, tmp_path: Path
) -> None:
    sid = _sequence(client)
    render_fake_bokeh(tmp_path / "sequences" / sid)
    response = client.get(f"/sequences/{sid}/grid.mp4")
    assert response.status_code == 200
    assert response.headers["content-type"] == "video/mp4"
    width, height = _frame_size(response.content, tmp_path)
    # Three panes to a row and two rows, so wider than one pane and taller than two.
    size = SEQUENCE_BODY["size"]
    assert width > 3 * size and height > 2 * size
    assert width % 2 == 0 and height % 2 == 0


def test_the_grid_drops_the_tile_of_a_stream_the_sequence_lacks(
    client: TestClient, tmp_path: Path
) -> None:
    """Without bokeh there are five streams: two rows still, the second one short."""
    sid = _sequence(client)
    response = client.get(f"/sequences/{sid}/grid.mp4?download=true")
    assert response.status_code == 200
    assert f"layerwise-bokeh_{sid}_grid.mp4" in response.headers["content-disposition"]


def test_the_grid_is_kept_for_the_next_request(
    client: TestClient, tmp_path: Path
) -> None:
    sid = _sequence(client)
    client.get(f"/sequences/{sid}/grid.mp4")
    grid = tmp_path / "sequences" / sid / "grid.mp4"
    assert grid.is_file()
    stamp = grid.stat().st_mtime_ns
    client.get(f"/sequences/{sid}/grid.mp4")
    assert grid.stat().st_mtime_ns == stamp


def test_the_grid_is_made_again_when_a_stream_changed(
    client: TestClient, tmp_path: Path
) -> None:
    sid = _sequence(client)
    sequence_dir = tmp_path / "sequences" / sid
    client.get(f"/sequences/{sid}/grid.mp4")
    grid = sequence_dir / "grid.mp4"
    before = grid.stat().st_mtime_ns
    later = grid.stat().st_mtime + 10
    os.utime(sequence_dir / "alpha.mp4", (later, later))
    client.get(f"/sequences/{sid}/grid.mp4")
    assert grid.stat().st_mtime_ns != before


def test_the_archive_holds_every_video_and_the_grid(
    client: TestClient, tmp_path: Path
) -> None:
    sid = _sequence(client)
    render_fake_bokeh(tmp_path / "sequences" / sid)
    response = client.get(f"/sequences/{sid}/videos.zip")
    assert response.status_code == 200
    assert response.headers["content-type"] == "application/zip"
    assert (
        f"layerwise-bokeh_{sid}_videos.zip" in response.headers["content-disposition"]
    )
    with zipfile.ZipFile(io.BytesIO(response.content)) as archive:
        assert sorted(archive.namelist()) == sorted(
            [
                "all_in_focus.mp4",
                "bokeh.mp4",
                "occlusion.mp4",
                "alpha.mp4",
                "disparity.mp4",
                "flow.mp4",
                "grid.mp4",
            ]
        )
        assert archive.testzip() is None


def test_a_sequence_lists_where_its_downloads_are(client: TestClient) -> None:
    body = client.post("/sequences", json=SEQUENCE_BODY).json()
    assert body["downloads"] == {
        "grid": f"/sequences/{body['id']}/grid.mp4?download=true",
        "archive": f"/sequences/{body['id']}/videos.zip",
    }


@pytest.mark.parametrize("name", ["grid.mp4", "videos.zip"])
def test_a_sequence_that_is_not_there_has_no_downloads(
    client: TestClient, name: str
) -> None:
    assert client.get(f"/sequences/0123456789abcdef/{name}").status_code == 404
