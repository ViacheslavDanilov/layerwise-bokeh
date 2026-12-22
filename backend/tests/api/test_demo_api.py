"""Exercise the demo's admission line and file delivery as ASGI requests."""

import asyncio
import collections
import importlib.util
import json
import os
import types
from pathlib import Path

import pytest
from fastapi import HTTPException
from starlette.responses import JSONResponse, StreamingResponse

_DEMO = Path(__file__).resolve().parents[3] / "deploy/demo/demo_api.py"
_NDJSON = [(b"accept", b"application/x-ndjson")]


def _load(tmp_path, monkeypatch, slots="1"):
    monkeypatch.setenv("LAYERWISE_BOKEH_DATA_ROOT", str(tmp_path))
    monkeypatch.setenv("LAYERWISE_DEMO_CONCURRENCY", slots)
    spec = importlib.util.spec_from_file_location("demo_api", _DEMO)
    assert spec is not None and spec.loader is not None
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    # One mounted library, so that a request which names none is not refused for it.
    module._mounted_libraries = lambda settings: [
        types.SimpleNamespace(id="lib", name="lib")
    ]
    return module


@pytest.fixture
def demo(tmp_path, monkeypatch):
    return _load(tmp_path, monkeypatch)


@pytest.fixture
def demo_with(tmp_path, monkeypatch):
    return lambda slots: _load(tmp_path, monkeypatch, str(slots))


class _Call:
    """A request in flight, and everything its client has been sent so far."""

    def __init__(
        self,
        app,
        method,
        path,
        *,
        headers=(),
        body=b"{}",
        stall=None,
        root="/api",
        json_type=True,
    ):
        self.messages = []
        self.hang_up = asyncio.Event()
        if json_type and not any(name == b"content-type" for name, _ in headers):
            headers = [(b"content-type", b"application/json"), *headers]
        self.task = asyncio.create_task(
            self._run(app, method, path, list(headers), body, stall, root)
        )

    async def _run(self, app, method, path, headers, body, stall, root):
        scope = {
            "type": "http",
            "asgi": {"spec_version": "2.3"},
            "method": method,
            "path": f"{root}{path}",
            "root_path": root,
            "query_string": b"",
            "headers": headers,
        }
        sent = False

        async def receive():
            nonlocal sent
            if not sent:
                sent = True
                return {"type": "http.request", "body": body, "more_body": False}
            await self.hang_up.wait()
            return {"type": "http.disconnect"}

        async def send(message):
            if stall is not None and message["type"] == "http.response.body":
                stalled, resume = stall
                stalled.set()
                await resume.wait()
            self.messages.append(message)

        await app(scope, receive, send)
        return self.messages

    @property
    def status(self):
        starts = [m for m in self.messages if m["type"] == "http.response.start"]
        return starts[0]["status"] if starts else None

    @property
    def starts(self):
        return sum(m["type"] == "http.response.start" for m in self.messages)

    @property
    def headers(self):
        starts = [m for m in self.messages if m["type"] == "http.response.start"]
        return dict(starts[0]["headers"]) if starts else {}

    @property
    def lines(self):
        text = b"".join(
            m.get("body", b"")
            for m in self.messages
            if m["type"] == "http.response.body"
        )
        return [json.loads(line) for line in text.splitlines() if line.strip()]

    @property
    def done(self):
        return self.task.done()

    async def finished(self, timeout=3):
        return await asyncio.wait_for(asyncio.shield(self.task), timeout)


async def _request(app, method, path, *, headers=(), stall=None):
    return await _Call(app, method, path, headers=headers, stall=stall).finished(10)


async def _until(condition, timeout=3):
    async with asyncio.timeout(timeout):
        while not condition():
            await asyncio.sleep(0.005)


async def _quiet():
    """Long enough for anything that is going to happen without a new event to have."""
    await asyncio.sleep(0.1)


def _body(seed, size=512, frames=80):
    return json.dumps({"seed": seed, "size": size, "frames": frames}).encode()


class _Upstream:
    """The API behind the wrapper: each generation runs until the test lets it finish."""

    def __init__(self, folders=None):
        self.started = collections.defaultdict(asyncio.Event)
        self.finish = collections.defaultdict(asyncio.Event)
        self.answers = {}
        self.folders = folders
        self.seen = []
        self.paths = []
        self.types = []

    async def __call__(self, scope, receive, send):
        message = await receive()
        params = json.loads(message["body"])
        seed = params["seed"]
        self.seen.append(seed)
        self.paths.append(scope["path"])
        self.types.append(dict(scope["headers"]).get(b"content-type"))
        if params.get("size") == 0 or params.get("library") == "nope":
            await JSONResponse({"detail": "refused"}, status_code=422)(
                scope, receive, send
            )
            return
        if self.folders is not None:
            (self.folders / f".tmp-{seed}").mkdir(parents=True)
        self.started[seed].set()
        await self.finish[seed].wait()
        if seed in self.answers:
            await self.answers[seed](scope, receive, send)
            return
        await StreamingResponse(
            iter([b'{"sequence": {}}\n']), media_type="application/x-ndjson"
        )(scope, receive, send)


def _post(demo, seed, *, size=512, ndjson=True, **kwargs):
    return _Call(
        demo.app,
        "POST",
        "/sequences",
        headers=_NDJSON if ndjson else (),
        body=_body(seed, size),
        **kwargs,
    )


def test_stalled_video_allows_another_video_and_generation(demo, tmp_path, monkeypatch):
    root = tmp_path / "sequences"
    # The first video spans multiple FileResponse chunks so it must read again
    # after pruning removes its directory.
    clip = b"video bytes" * 12_000
    for index in range(7):
        sequence = root / f"{index:016x}"
        sequence.mkdir(parents=True)
        (sequence / "sequence.json").touch()
        (sequence / "bokeh.mp4").write_bytes(clip)
        os.utime(sequence, (index + 1, index + 1))

    async def check():
        stalled, resume = asyncio.Event(), asyncio.Event()
        generating, finish = asyncio.Event(), asyncio.Event()
        api = demo._api

        async def upstream(scope, receive, send):
            if scope["method"] == "POST":
                await receive()
                generating.set()
                await finish.wait()
                await StreamingResponse(
                    iter([b"{}\n"]), media_type="application/x-ndjson"
                )(scope, receive, send)
            else:
                await api(scope, receive, send)

        monkeypatch.setattr(demo, "_api", upstream)
        slow = asyncio.create_task(
            _request(
                demo.app,
                "GET",
                "/sequences/0000000000000000/bokeh.mp4",
                stall=(stalled, resume),
            )
        )
        generation = asyncio.create_task(_request(demo.app, "POST", "/sequences"))
        try:
            async with asyncio.timeout(5):
                await stalled.wait()
                await generating.wait()
            # A second generation waits for the first; it is not refused.
            second = _Call(demo.app, "POST", "/sequences")
            await _quiet()
            assert not second.done

            finish.set()
            video = asyncio.create_task(
                _request(
                    demo.app,
                    "GET",
                    "/sequences/0000000000000001/bokeh.mp4",
                    headers=[(b"range", b"bytes=6-10")],
                )
            )
            done, _ = await asyncio.wait({video, generation}, timeout=2)
            assert done == {video, generation}, (
                f"While the first video was stalled, the second video finished: "
                f"{video.done()}, generation finished: {generation.done()}"
            )
            assert video.result()[0]["status"] == 206
            assert video.result()[1]["body"] == b"bytes"
            headers = dict(generation.result()[0]["headers"])
            assert headers[b"x-accel-buffering"] == b"no"
            assert (await second.finished())[0]["status"] == 200
            assert len(list(root.iterdir())) == 6
            assert not (root / "0000000000000000").exists()
            assert not slow.done()

            next_generation = await asyncio.wait_for(
                _request(demo.app, "POST", "/sequences"), timeout=2
            )
            assert next_generation[0]["status"] == 200
        finally:
            finish.set()
            resume.set()
        complete_video = await slow
        assert b"".join(message["body"] for message in complete_video[1:]) == clip

    asyncio.run(check())


def test_videos_are_made_several_at_once(demo, monkeypatch):
    """The page asks for its videos together: one encode must not hold back the next."""

    async def check():
        made = asyncio.Event()
        making = 0

        async def upstream(scope, receive, send):
            nonlocal making
            making += 1
            await made.wait()
            making -= 1
            await JSONResponse({"ok": True})(scope, receive, send)

        monkeypatch.setattr(demo, "_api", upstream)
        videos = [
            _Call(demo.app, "GET", f"/sequences/0000000000000000/{stream}.mp4")
            for stream in (
                "all_in_focus",
                "bokeh",
                "disparity",
                "alpha",
                "flow",
                "occlusion",
                "flow_back",
            )
        ]
        await _quiet()
        # Six at once, and the seventh waits, so a visitor cannot start any number.
        assert making == 6
        made.set()
        for video in videos:
            assert (await video.finished())[0]["status"] == 200

    asyncio.run(check())


def test_grids_and_archives_are_made_one_at_a_time(demo, monkeypatch):
    """Each takes gigabytes at 1024 px. One that waits must not hold a pane's slot."""

    async def check():
        made = asyncio.Event()
        making = []

        async def upstream(scope, receive, send):
            making.append(scope["path"].rsplit("/", 1)[1])
            await made.wait()
            await JSONResponse({"ok": True})(scope, receive, send)

        monkeypatch.setattr(demo, "_api", upstream)
        downloads = [
            _Call(demo.app, "GET", f"/sequences/{index:016x}/{name}")
            for index in range(3)
            for name in ("videos.zip", "grid.mp4")
        ]
        await _quiet()
        assert making == ["videos.zip"]
        panes = [
            _Call(demo.app, "GET", f"/sequences/{index:016x}/bokeh.mp4")
            for index in range(5)
        ]
        await _quiet()
        assert making == ["videos.zip", *["bokeh.mp4"] * 5]
        made.set()
        for call in (*downloads, *panes):
            assert (await call.finished())[0]["status"] == 200

    asyncio.run(check())


def test_a_generation_prunes_the_cache_only_between_lookups(
    demo, tmp_path, monkeypatch
):
    """One grid in progress leaves slots free, and pruning must not make do with them.

    Nor may it take a sequence whose grid is next in line and holds no slot yet.
    """
    root = tmp_path / "sequences"
    for index in range(7):
        sequence = root / f"{index:016x}"
        sequence.mkdir(parents=True)
        os.utime(sequence, (index + 1, index + 1))
    oldest = root / "0000000000000000"

    async def check():
        made = asyncio.Event()

        async def upstream(scope, receive, send):
            status = 200
            if scope["method"] == "GET":
                await made.wait()
                status = 200 if (root / scope["path"].split("/")[-2]).is_dir() else 404
            await JSONResponse({}, status_code=status)(scope, receive, send)

        monkeypatch.setattr(demo, "_api", upstream)
        grids = [
            _Call(demo.app, "GET", f"/sequences/{name}/grid.mp4")
            for name in ("0000000000000006", oldest.name)
        ]
        await _quiet()
        generation = _Call(demo.app, "POST", "/sequences")
        await _quiet()
        assert oldest.is_dir()
        made.set()
        for grid in grids:
            assert (await grid.finished())[0]["status"] == 200
        assert (await generation.finished())[0]["status"] == 200
        assert not oldest.exists()

    asyncio.run(check())


@pytest.mark.parametrize("disconnect", [False, True], ids=["stalled", "disconnected"])
def test_generation_releases_admission_after_failed_work(
    demo, tmp_path, monkeypatch, disconnect
):
    partial = tmp_path / "sequences" / ".tmp-failed"

    async def check():
        sent_progress, resume, finish = (
            asyncio.Event(),
            asyncio.Event(),
            asyncio.Event(),
        )

        async def upstream(scope, receive, send):
            message = await receive()
            if json.loads(message["body"]).get("seed") == 2:
                await JSONResponse({"ok": True})(scope, receive, send)
                return

            async def progress():
                partial.mkdir(parents=True)
                yield b'{"done": 1}\n'
                await finish.wait()
                raise RuntimeError("generation failed")

            await StreamingResponse(progress(), media_type="application/x-ndjson")(
                scope, receive, send
            )

        async def client(scope, receive, send):
            async def send_progress(message):
                if message["type"] == "http.response.body":
                    sent_progress.set()
                    if disconnect:
                        raise BrokenPipeError
                    await resume.wait()
                await send(message)

            await demo.app(scope, receive, send_progress)

        monkeypatch.setattr(demo, "_api", upstream)
        first = asyncio.create_task(_request(client, "POST", "/sequences"))
        try:
            async with asyncio.timeout(5):
                await sent_progress.wait()
                # The next generation waits for the first and, once it has failed,
                # starts, whether the first client is stalled or has disconnected.
                second = _Call(demo.app, "POST", "/sequences", body=b'{"seed": 2}')
                await _quiet()
                assert not second.done

                finish.set()
                response = await second.finished()
                assert response[0]["status"] == 200
                assert b"x-accel-buffering" not in dict(response[0]["headers"])
        finally:
            finish.set()
            resume.set()
            with pytest.raises(RuntimeError, match="generation failed"):
                await first

    asyncio.run(check())


def test_archive_waits_for_cache_pruning(demo, monkeypatch):
    reached = asyncio.Event()

    async def upstream(scope, receive, send):
        reached.set()
        await JSONResponse({"ok": True})(scope, receive, send)

    async def check():
        monkeypatch.setattr(demo, "_api", upstream)
        async with demo._alone():
            archive = asyncio.create_task(
                _request(demo.app, "GET", "/sequences/0000000000000000/videos.zip")
            )
            await asyncio.sleep(0.05)
            assert not reached.is_set()
        response = await asyncio.wait_for(archive, timeout=2)
        assert response[0]["status"] == 200

    asyncio.run(check())


def test_a_busy_demo_makes_the_next_visitor_wait(demo, monkeypatch):
    async def check():
        api = _Upstream()
        monkeypatch.setattr(demo, "_api", api)
        first, second = _post(demo, 1), _post(demo, 2)
        await _until(lambda: api.started[1].is_set() and second.lines)
        assert second.status == 200
        assert second.headers[b"x-accel-buffering"] == b"no"
        assert second.lines == [{"queued": {"ahead": 0}}]
        assert not api.started[2].is_set()

        api.finish[1].set()
        await first.finished()
        await _until(api.started[2].is_set)
        api.finish[2].set()
        await second.finished()
        assert second.lines == [{"queued": {"ahead": 0}}, {"sequence": {}}]
        assert second.starts == 1

    asyncio.run(check())


def test_the_slots_set_how_many_run_at_once(demo_with, monkeypatch):
    demo = demo_with(3)

    async def check():
        api = _Upstream()
        monkeypatch.setattr(demo, "_api", api)
        calls = [_post(demo, seed) for seed in (1, 2, 3, 4)]
        await _until(lambda: all(api.started[seed].is_set() for seed in (1, 2, 3)))
        await _until(lambda: calls[3].lines)
        assert not api.started[4].is_set()
        assert calls[3].lines == [{"queued": {"ahead": 0}}]

        api.finish[1].set()
        await _until(api.started[4].is_set)
        for seed in (2, 3, 4):
            api.finish[seed].set()
        for call in calls:
            await call.finished()

    asyncio.run(check())


def test_the_line_is_first_in_first_out(demo, monkeypatch):
    async def check():
        api = _Upstream()
        monkeypatch.setattr(demo, "_api", api)
        running = _post(demo, 1)
        await _until(api.started[1].is_set)
        second, third = _post(demo, 2), _post(demo, 3)
        await _until(lambda: second.lines and third.lines)
        assert second.lines == [{"queued": {"ahead": 0}}]
        assert third.lines == [{"queued": {"ahead": 1}}]

        api.finish[1].set()
        await _until(api.started[2].is_set)
        await _quiet()
        assert not api.started[3].is_set()
        assert third.lines[-1] == {"queued": {"ahead": 0}}
        api.finish[2].set()
        await _until(api.started[3].is_set)
        api.finish[3].set()
        for call in (running, second, third):
            await call.finished()
        assert api.seen == [1, 2, 3]

    asyncio.run(check())


def test_a_full_line_refuses_the_next_visitor(demo, monkeypatch):
    async def check():
        api = _Upstream()
        monkeypatch.setattr(demo, "_api", api)
        running = _post(demo, 1)
        await _until(api.started[1].is_set)
        waiting = [_post(demo, 2), _post(demo, 3)]
        await _until(lambda: all(call.lines for call in waiting))

        refused = _post(demo, 4)
        await refused.finished()
        assert refused.status == 429
        assert "queue is full" in refused.lines[0]["detail"]
        assert 4 not in api.seen

        for seed in (1, 2, 3):
            api.finish[seed].set()
        for call in (running, *waiting):
            await call.finished()

    asyncio.run(check())


def test_a_visitor_who_leaves_the_line_is_dropped(demo, monkeypatch):
    async def check():
        api = _Upstream()
        monkeypatch.setattr(demo, "_api", api)
        running = _post(demo, 1)
        await _until(api.started[1].is_set)
        leaving, staying = _post(demo, 2), _post(demo, 3)
        await _until(lambda: leaving.lines and staying.lines)
        assert staying.lines[-1] == {"queued": {"ahead": 1}}

        leaving.hang_up.set()
        await leaving.finished()
        await _until(lambda: staying.lines[-1] == {"queued": {"ahead": 0}})

        api.finish[1].set()
        await _until(api.started[3].is_set)
        api.finish[3].set()
        await running.finished()
        await staying.finished()
        assert 2 not in api.seen

    asyncio.run(check())


def test_a_visitor_who_leaves_after_starting_still_gets_the_sequence_cached(
    demo, monkeypatch
):
    async def check():
        api = _Upstream()
        monkeypatch.setattr(demo, "_api", api)
        first = _post(demo, 1)
        await _until(api.started[1].is_set)
        waiting = _post(demo, 2)
        await _until(lambda: waiting.lines)
        api.finish[1].set()
        await _until(api.started[2].is_set)

        waiting.hang_up.set()
        await _quiet()
        api.finish[2].set()
        await waiting.finished()
        await first.finished()
        assert api.seen == [1, 2]

    asyncio.run(check())


def test_an_invalid_request_is_answered_at_once(demo, monkeypatch):
    async def check():
        api = _Upstream()
        monkeypatch.setattr(demo, "_api", api)
        running = _post(demo, 1)
        await _until(api.started[1].is_set)

        invalid = _Call(demo.app, "POST", "/sequences", body=b'{"seed": 0, "size": 0}')
        await invalid.finished()
        assert invalid.status == 422

        api.finish[1].set()
        await running.finished()

    asyncio.run(check())


def test_a_visitor_without_ndjson_waits_in_silence(demo, monkeypatch):
    async def check():
        api = _Upstream()
        monkeypatch.setattr(demo, "_api", api)
        running = _post(demo, 1)
        await _until(api.started[1].is_set)
        waiting = _post(demo, 2, ndjson=False)
        await _quiet()
        assert waiting.messages == []

        api.finish[1].set()
        await _until(api.started[2].is_set)
        api.finish[2].set()
        await waiting.finished()
        await running.finished()
        assert waiting.status == 200
        assert waiting.lines == [{"sequence": {}}]

    asyncio.run(check())


def test_an_error_after_the_wait_comes_as_a_line(demo, monkeypatch):
    async def check():
        api = _Upstream()
        api.answers[2] = JSONResponse({"detail": "No such library."}, status_code=404)
        monkeypatch.setattr(demo, "_api", api)
        running = _post(demo, 1)
        await _until(api.started[1].is_set)
        waiting = _post(demo, 2)
        await _until(lambda: waiting.lines)

        api.finish[1].set()
        await _until(api.started[2].is_set)
        api.finish[2].set()
        await waiting.finished()
        await running.finished()
        assert waiting.starts == 1
        assert waiting.status == 200
        assert waiting.lines == [
            {"queued": {"ahead": 0}},
            {"error": {"status": 404, "detail": "No such library."}},
        ]

    asyncio.run(check())


def test_a_waiting_visitor_hears_from_the_server_again_and_again(demo, monkeypatch):
    async def check():
        monkeypatch.setattr(demo, "_HEARTBEAT", 0.02)
        api = _Upstream()
        monkeypatch.setattr(demo, "_api", api)
        running = _post(demo, 1)
        await _until(api.started[1].is_set)
        waiting = _post(demo, 2)
        await _until(lambda: len(waiting.lines) >= 3)
        assert set(map(json.dumps, waiting.lines)) == {'{"queued": {"ahead": 0}}'}

        api.finish[1].set()
        await _until(api.started[2].is_set)
        api.finish[2].set()
        await waiting.finished()
        await running.finished()

    asyncio.run(check())


def test_a_waiting_visitor_hears_again_while_the_line_moves_behind_it(
    demo_with, monkeypatch
):
    demo = demo_with(1)

    async def check():
        monkeypatch.setattr(demo, "_HEARTBEAT", 0.1)
        api = _Upstream()
        monkeypatch.setattr(demo, "_api", api)
        running = _post(demo, 1)
        await _until(api.started[1].is_set)
        waiting = _post(demo, 2)
        await _until(lambda: waiting.lines)
        # Others join and leave behind it every 10 ms: its place never changes, and
        # each time the line moves it is woken.
        for seed in range(10, 40):
            visitor = _post(demo, seed)
            await asyncio.sleep(0.01)
            visitor.hang_up.set()
            await visitor.finished()
        await _until(lambda: len(waiting.lines) >= 3)

        api.finish[1].set()
        await _until(api.started[2].is_set)
        api.finish[2].set()
        await waiting.finished()
        await running.finished()

    asyncio.run(check())


def test_the_api_failing_before_it_answers_ends_a_waiting_stream_with_an_error(
    demo, monkeypatch
):
    async def check():
        api = _Upstream()
        monkeypatch.setattr(demo, "_api", api)
        running = _post(demo, 1)
        await _until(api.started[1].is_set)

        async def broken(scope, receive, send):
            raise RuntimeError("no answer")

        waiting = _post(demo, 2)
        await _until(lambda: waiting.lines)
        monkeypatch.setattr(demo, "_api", broken)
        api.finish[1].set()
        with pytest.raises(RuntimeError, match="no answer"):
            await waiting.finished()
        await running.finished()
        assert waiting.lines[-1]["error"]["status"] == 500

    asyncio.run(check())


def test_a_finishing_generation_never_removes_the_work_of_another(
    demo_with, tmp_path, monkeypatch
):
    demo = demo_with(2)
    root = tmp_path / "sequences"

    async def check():
        api = _Upstream(folders=root)
        root.mkdir()
        monkeypatch.setattr(demo, "_api", api)
        first, second = _post(demo, 1), _post(demo, 2)
        await _until(lambda: api.started[1].is_set() and api.started[2].is_set())

        api.finish[1].set()
        await first.finished()
        assert (root / ".tmp-2").is_dir()

        api.finish[2].set()
        await second.finished()

    asyncio.run(check())


def test_what_a_dead_process_left_is_swept_at_the_start(tmp_path, monkeypatch):
    root = tmp_path / "sequences"
    (root / ".tmp-abandoned").mkdir(parents=True)
    (root / "0123456789abcdef").mkdir()

    _load(tmp_path, monkeypatch)

    assert [path.name for path in root.iterdir()] == ["0123456789abcdef"]


@pytest.mark.parametrize("size", [1025, 2048])
def test_a_size_the_demo_does_not_render_is_refused_at_once(demo, monkeypatch, size):
    async def check():
        api = _Upstream()
        monkeypatch.setattr(demo, "_api", api)
        call = _Call(
            demo.app, "POST", "/sequences", body=_body(1, size=size, frames=16)
        )
        await call.finished()
        assert call.status == 422
        assert "1024" in call.lines[0]["detail"]
        assert api.seen == []

    asyncio.run(check())


def test_the_largest_size_the_page_offers_is_rendered(demo, monkeypatch):
    async def check():
        api = _Upstream()
        monkeypatch.setattr(demo, "_api", api)
        call = _post(demo, 1, size=1024)
        await _until(api.started[1].is_set)
        api.finish[1].set()
        await call.finished()
        assert call.lines == [{"sequence": {}}]

    asyncio.run(check())


def test_a_trailing_slash_does_not_meet_the_redirect_after_the_wait(demo, monkeypatch):
    async def check():
        api = _Upstream()
        monkeypatch.setattr(demo, "_api", api)
        running = _post(demo, 1)
        await _until(api.started[1].is_set)
        waiting = _Call(demo.app, "POST", "/sequences/", headers=_NDJSON, body=_body(2))
        await _until(lambda: waiting.lines)

        api.finish[1].set()
        await _until(api.started[2].is_set)
        api.finish[2].set()
        await waiting.finished()
        await running.finished()
        assert api.paths == ["/api/sequences", "/api/sequences"]
        assert waiting.lines[-1] == {"sequence": {}}

    asyncio.run(check())


def test_the_first_accept_header_decides_as_it_does_for_the_api(demo, monkeypatch):
    async def check():
        api = _Upstream()
        monkeypatch.setattr(demo, "_api", api)
        running = _post(demo, 1)
        await _until(api.started[1].is_set)
        accept = [(b"accept", b"application/json"), *_NDJSON]
        waiting = _Call(demo.app, "POST", "/sequences", headers=accept, body=_body(2))
        await _quiet()
        assert waiting.messages == []

        api.finish[1].set()
        await _until(api.started[2].is_set)
        api.finish[2].set()
        await waiting.finished()
        await running.finished()

    asyncio.run(check())


@pytest.mark.parametrize(
    "content_type",
    [
        b"text/plain",
        None,
        b"application/json/extra",
        b"application/a/b+json",
        b"application/x-www-form-urlencoded",
    ],
)
def test_a_body_the_api_reads_as_bytes_is_answered_at_once_and_kept_so(
    demo, monkeypatch, content_type
):
    async def check():
        api = _Upstream()
        monkeypatch.setattr(demo, "_api", api)
        running = _post(demo, 1)
        await _until(api.started[1].is_set)
        headers = [*_NDJSON]
        if content_type is not None:
            headers.insert(0, (b"content-type", content_type))
        plain = _Call(
            demo.app,
            "POST",
            "/sequences",
            headers=headers,
            body=_body(2),
            json_type=False,
        )
        await _until(lambda: 2 in api.seen)
        # Forced to a type the API cannot read as JSON, so it cannot render ungated.
        assert api.types[-1] == b"application/octet-stream"
        api.finish[2].set()
        await plain.finished()

        api.finish[1].set()
        await running.finished()

    asyncio.run(check())


@pytest.mark.parametrize(
    "media",
    [b"Application/JSON; charset=utf-8", b"application/merge-patch+json"],
)
def test_a_body_the_api_reads_as_json_waits_in_the_line(demo, monkeypatch, media):
    async def check():
        api = _Upstream()
        monkeypatch.setattr(demo, "_api", api)
        running = _post(demo, 1)
        await _until(api.started[1].is_set)
        waiting = _Call(
            demo.app,
            "POST",
            "/sequences",
            headers=[(b"content-type", media), *_NDJSON],
            body=_body(2),
        )
        await _until(lambda: waiting.lines)
        assert waiting.lines == [{"queued": {"ahead": 0}}]
        assert api.seen == [1]

        api.finish[1].set()
        await _until(api.started[2].is_set)
        api.finish[2].set()
        await waiting.finished()
        await running.finished()

    asyncio.run(check())


def test_an_unknown_library_is_answered_at_once(demo, monkeypatch):
    def refuse(libraries, wanted):
        if wanted == "nope":
            raise HTTPException(status_code=422, detail="no library 'nope'")

    async def check():
        api = _Upstream()
        monkeypatch.setattr(demo, "_api", api)
        monkeypatch.setattr(demo, "_pick_library", refuse)
        running = _post(demo, 1)
        await _until(api.started[1].is_set)

        body = json.dumps({"seed": 2, "library": "nope"}).encode()
        unknown = _Call(demo.app, "POST", "/sequences", headers=_NDJSON, body=body)
        await unknown.finished()
        assert unknown.status == 422

        api.finish[1].set()
        await running.finished()

    asyncio.run(check())


@pytest.mark.parametrize(
    "encode",
    [
        lambda text: text.encode("utf-16"),
        lambda text: text.encode("utf-32"),
        lambda text: b"\xef\xbb\xbf" + text.encode(),
    ],
    ids=["utf-16", "utf-32", "utf-8-bom"],
)
def test_a_body_in_another_encoding_does_not_skip_the_line(demo, monkeypatch, encode):
    async def check():
        api = _Upstream()
        monkeypatch.setattr(demo, "_api", api)
        running = _post(demo, 1)
        await _until(api.started[1].is_set)

        # The API reads these as JSON, so the line must hold them like any other.
        body = encode(json.dumps({"seed": 2, "size": 512}))
        waiting = _Call(demo.app, "POST", "/sequences", headers=_NDJSON, body=body)
        await _until(lambda: waiting.lines)
        assert waiting.lines == [{"queued": {"ahead": 0}}]
        assert api.seen == [1]

        api.finish[1].set()
        await _until(api.started[2].is_set)
        api.finish[2].set()
        await waiting.finished()
        await running.finished()

    asyncio.run(check())


@pytest.mark.parametrize(("slots", "kept"), [(1, 6), (3, 6), (4, 8)])
def test_the_cache_keeps_enough_for_everyone_running(demo_with, tmp_path, slots, kept):
    demo = demo_with(slots)
    root = tmp_path / "sequences"
    for index in range(12):
        (root / f"{index:016x}").mkdir(parents=True)
        os.utime(root / f"{index:016x}", (index + 1, index + 1))

    demo._prune_cache()
    assert len(list(root.iterdir())) == kept


@pytest.mark.parametrize("value", ["0", "-1", "two", "", "1.5", "1000"])
def test_a_bad_slot_count_stops_the_start(tmp_path, monkeypatch, value):
    with pytest.raises(RuntimeError, match="LAYERWISE_DEMO_CONCURRENCY"):
        _load(tmp_path, monkeypatch, value)
