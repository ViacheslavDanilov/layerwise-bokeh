"""The downloads the demo offers: one stream, the grid of all of them, and a zip."""

from __future__ import annotations

import io
import os
import threading
import zipfile
from collections.abc import Callable
from pathlib import Path

import imageio.v2 as iio
import pytest
from fake_bokeh import render_fake_bokeh
from fastapi.testclient import TestClient
from test_endpoints import SEQUENCE_BODY, client_of  # noqa: F401  (a fixture)

from layerwise_bokeh.api import _downloads
from layerwise_bokeh.api import main as api_main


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


def test_the_grid_lays_streams_out_in_the_cards_order() -> None:
    every = ["alpha", "bokeh", "flow", "all_in_focus", "occlusion", "disparity"]
    assert _downloads.grid_streams(every) == [
        "all_in_focus",
        "bokeh",
        "occlusion",
        "alpha",
        "disparity",
        "flow",
    ]
    assert _downloads.grid_streams(["flow", "alpha", "all_in_focus"]) == [
        "all_in_focus",
        "alpha",
        "flow",
    ]


def test_panes_sit_three_to_a_row_under_their_captions() -> None:
    size = 512
    gap, band, width, height = _downloads._layout(size, 6)
    assert width == 3 * size + 4 * gap
    assert height == 2 * (band + size) + gap
    # The fourth pane starts the second row, under its own caption band.
    assert _downloads._corner(0, size, gap, band) == (gap, gap + band)
    assert _downloads._corner(3, size, gap, band) == (gap, gap + 2 * band + size)
    assert _downloads._layout(size, 2)[2] == 2 * size + 3 * gap


def test_an_empty_stream_folder_leaves_its_tile_out_of_the_grid(
    client: TestClient, tmp_path: Path
) -> None:
    sid = _sequence(client)
    (tmp_path / "sequences" / sid / "bokeh").mkdir()
    assert client.get(f"/sequences/{sid}/grid.mp4").status_code == 200


def test_the_archive_is_made_again_when_a_video_changed(
    client: TestClient, tmp_path: Path
) -> None:
    sid = _sequence(client)
    sequence_dir = tmp_path / "sequences" / sid
    client.get(f"/sequences/{sid}/videos.zip")
    archive = sequence_dir / "videos.zip"
    before = archive.stat().st_mtime_ns
    later = archive.stat().st_mtime + 10
    os.utime(sequence_dir / "alpha.mp4", (later, later))
    client.get(f"/sequences/{sid}/videos.zip")
    assert archive.stat().st_mtime_ns != before


def test_a_grid_the_encoder_refuses_says_why(
    client: TestClient, monkeypatch: pytest.MonkeyPatch
) -> None:
    sid = _sequence(client)

    def refuse(*_: object) -> None:
        raise _downloads.GridError("Invalid argument")

    monkeypatch.setattr(api_main, "build_grid", refuse)
    response = client.get(f"/sequences/{sid}/grid.mp4")
    assert response.status_code == 500
    assert "Invalid argument" in response.json()["detail"]


def _spoil(video: Path) -> None:
    """Make ``video`` unreadable and newer than its frames, so it is not encoded again."""
    video.write_bytes(b"not a video")
    later = video.stat().st_mtime + 3600
    os.utime(video, (later, later))


def test_a_first_video_the_grid_cannot_read_says_which(
    client: TestClient, tmp_path: Path
) -> None:
    # Regression: an unreadable first video raised from the size probe, outside the
    # encoder's error handling, and reached the page as a bare "Internal Server Error".
    sid = _sequence(client)
    client.get(f"/sequences/{sid}/all_in_focus.mp4")
    _spoil(tmp_path / "sequences" / sid / "all_in_focus.mp4")
    response = client.get(f"/sequences/{sid}/grid.mp4")
    assert response.status_code == 500
    assert "all_in_focus.mp4" in response.json()["detail"]


def test_the_encoder_reason_names_no_path_of_the_server(
    client: TestClient, tmp_path: Path
) -> None:
    # Regression: the reason carried ffmpeg's own words, which include the absolute path
    # of the unreadable file, so a visitor learned where the server keeps its data.
    sid = _sequence(client)
    client.get(f"/sequences/{sid}/all_in_focus.mp4")
    client.get(f"/sequences/{sid}/alpha.mp4")
    _spoil(tmp_path / "sequences" / sid / "alpha.mp4")
    response = client.get(f"/sequences/{sid}/grid.mp4")
    assert response.status_code == 500
    detail = response.json()["detail"]
    assert "alpha.mp4" in detail
    assert str(tmp_path) not in detail


def test_simultaneous_requests_build_the_grid_once(
    client: TestClient, monkeypatch: pytest.MonkeyPatch
) -> None:
    sid = _sequence(client)
    client.get(f"/sequences/{sid}/alpha.mp4")
    builds: list[int] = []
    real = api_main.build_grid

    def counted(*args: object) -> None:
        builds.append(1)
        real(*args)

    monkeypatch.setattr(api_main, "build_grid", counted)
    codes: list[int] = []
    threads = [
        threading.Thread(
            target=lambda: codes.append(
                client.get(f"/sequences/{sid}/grid.mp4").status_code
            )
        )
        for _ in range(4)
    ]
    for thread in threads:
        thread.start()
    for thread in threads:
        thread.join()
    assert codes == [200] * 4
    assert len(builds) == 1
