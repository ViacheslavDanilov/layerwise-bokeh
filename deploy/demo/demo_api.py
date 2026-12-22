"""Admission and cache retention for the demo's single API worker.

Several generations run at once, up to ``LAYERWISE_DEMO_CONCURRENCY``. A visitor who
arrives when every slot is taken waits in a first-in-first-out line and is told how many are
ahead. A render is held to 1024 px, where each of its processes takes about 1 GiB, so the
container's limit has to hold that for the slots times ``LAYERWISE_BOKEH_WORKERS``.
"""

import asyncio
import json
import os
import re
import shutil
from collections import deque
from collections.abc import AsyncIterator
from contextlib import AsyncExitStack, asynccontextmanager
from dataclasses import replace

from fastapi import HTTPException
from pydantic import ValidationError
from starlette.responses import JSONResponse
from starlette.types import Message, Receive, Scope, Send

from layerwise_bokeh.api._settings import load_settings
from layerwise_bokeh.api.main import (
    NDJSON,
    SequenceParams,
    _accepts,
    _mounted_libraries,
    _pick_library,
    create_app,
)

#: How often a waiting visitor hears from the server, in seconds, so no proxy in front
#: takes the silence for a dead connection.
_HEARTBEAT = 10.0
#: The largest side the demo renders. The API takes up to 2048, whose peak memory is about
#: four times 1024 px's and which no slot count here is sized for.
_MAX_SIZE = 1024
_SEQUENCE_ID = re.compile(r"[0-9a-f]{16}")


def _slots() -> int:
    value = os.environ.get("LAYERWISE_DEMO_CONCURRENCY", "1")
    if not re.fullmatch(r"[1-9][0-9]{0,2}", value):
        raise RuntimeError(
            f"LAYERWISE_DEMO_CONCURRENCY must be a whole number from 1 to 999, "
            f"not {value!r}."
        )
    return int(value)


_SLOTS = _slots()
#: Enough for everyone running to keep their sequence while they watch it.
_CACHE_SIZE = max(6, 2 * _SLOTS)
_settings = load_settings()
_api = create_app(replace(_settings, cors_origins=()))
# The page asks for its videos together, and one encode takes a few seconds, so several run
# at once. Six is what the viewer shows at the most.
_VIDEOS = 6
_video = asyncio.Semaphore(_VIDEOS)
_exclusive = asyncio.Lock()
# The grid, which the zip holds too, takes about 3 GiB to encode at 1024 px, so those are
# made one at a time.
_grid = asyncio.Lock()


@asynccontextmanager
async def _alone() -> AsyncIterator[None]:
    """Hold every video slot, so no request is looking a sequence up meanwhile.

    The grids and zips already in line go first: they hold no slot while they wait, and
    their sequences could be gone by their turn.
    """
    async with _exclusive, _grid:
        held = 0
        try:
            for _ in range(_VIDEOS):
                await _video.acquire()
                held += 1
            yield
        finally:
            for _ in range(held):
                _video.release()


class _Ticket:
    def __init__(self) -> None:
        self.admitted = False
        #: Set whenever the line moves, so a waiting request looks again at its place.
        self.moved = asyncio.Event()


class _Gate:
    """Admission of up to ``slots`` generations, first in first out.

    Everything runs on the event loop's one thread and never yields, so a check and the
    change it leads to cannot be interleaved with another request's.
    """

    def __init__(self, slots: int) -> None:
        self.slots = slots
        self.running = 0
        self._waiting = deque[_Ticket]()

    def enter(self) -> _Ticket | None:
        """A ticket, admitted at once when nobody waits and a slot is free. None: line full."""
        ticket = _Ticket()
        if not self._waiting and self.running < self.slots:
            self.running += 1
            ticket.admitted = True
        elif len(self._waiting) >= 2 * self.slots:
            return None
        else:
            self._waiting.append(ticket)
        return ticket

    def ahead(self, ticket: _Ticket) -> int:
        return self._waiting.index(ticket)

    def leave(self, ticket: _Ticket) -> None:
        self._waiting.remove(ticket)
        self._advance()

    def release(self) -> None:
        self.running -= 1
        self._advance()

    def _advance(self) -> None:
        while self._waiting and self.running < self.slots:
            ticket = self._waiting.popleft()
            self.running += 1
            ticket.admitted = True
            ticket.moved.set()
        for ticket in self._waiting:
            ticket.moved.set()


_gate = _Gate(_SLOTS)


def _prune_cache() -> None:
    if not _settings.sequences.is_dir():
        return
    entries = [
        path
        for path in _settings.sequences.iterdir()
        if _SEQUENCE_ID.fullmatch(path.name) and path.is_dir()
    ]
    entries.sort(key=lambda path: path.stat().st_mtime_ns, reverse=True)
    for path in entries[_CACHE_SIZE:]:
        shutil.rmtree(path)


def _sweep_partials() -> None:
    """Remove what a crashed generation left behind.

    A generation that fails cleans up after itself, so only a process that died leaves a
    folder, and nothing runs yet when this does.
    """
    if not _settings.sequences.is_dir():
        return
    for path in _settings.sequences.iterdir():
        if path.name.startswith(".tmp-") and path.is_dir():
            shutil.rmtree(path)


_sweep_partials()


async def _read_body(receive: Receive) -> tuple[list[Message], bytes] | None:
    messages: list[Message] = []
    body = b""
    while True:
        message = await receive()
        if message["type"] != "http.request":
            return None
        messages.append(message)
        body += message.get("body", b"")
        if not message.get("more_body"):
            return messages, body


async def _hang_up(receive: Receive) -> None:
    while (await receive())["type"] != "http.disconnect":
        pass


async def _wait_turn(
    ticket: _Ticket, receive: Receive, send: Send, *, announce: bool
) -> bool | None:
    """Wait in the line. True: admitted and the response has begun. False: admitted and
    nothing sent yet. None: the client left.

    A client that takes NDJSON gets its response now and a line each time its place
    changes, and again every few seconds. Any other client hears nothing until its turn.
    """
    began = False
    admitted = False
    left = asyncio.ensure_future(_hang_up(receive))
    clock = asyncio.get_running_loop().time
    try:
        shown = None
        last_heard = clock()
        while not ticket.admitted:
            ahead = _gate.ahead(ticket)
            if announce and (ahead != shown or clock() - last_heard >= _HEARTBEAT):
                try:
                    if not began:
                        await send(
                            {
                                "type": "http.response.start",
                                "status": 200,
                                "headers": [
                                    (b"content-type", NDJSON.encode()),
                                    (b"x-accel-buffering", b"no"),
                                ],
                            }
                        )
                        began = True
                    line = json.dumps({"queued": {"ahead": ahead}}) + "\n"
                    await send(
                        {
                            "type": "http.response.body",
                            "body": line.encode(),
                            "more_body": True,
                        }
                    )
                except OSError:
                    return None
                shown = ahead
                last_heard = clock()
            moved = asyncio.ensure_future(ticket.moved.wait())
            # The line moving behind us changes nothing here, so the wait is for the
            # time left until the next line is due, not a fresh interval each time.
            done, _ = await asyncio.wait(
                {moved, left},
                timeout=max(0.0, last_heard + _HEARTBEAT - clock())
                if announce
                else None,
                return_when=asyncio.FIRST_COMPLETED,
            )
            moved.cancel()
            if left in done:
                return None
            ticket.moved.clear()
        if left.done():
            return None
        admitted = True
        return began
    finally:
        left.cancel()
        if not admitted:
            if ticket.admitted:
                _gate.release()
            else:
                _gate.leave(ticket)


def _header(scope: Scope, name: bytes) -> str:
    """The first value of a header, as Starlette reads it."""
    return next((v for k, v in scope["headers"] if k == name), b"").decode("latin-1")


def _is_json(scope: Scope) -> bool:
    media = _header(scope, b"content-type").split(";")[0].strip().lower()
    # FastAPI reads the type with email.message, which takes any other number of
    # slashes for text/plain.
    return media.count("/") == 1 and (
        media == "application/json"
        or (media.startswith("application/") and media.endswith("+json"))
    )


async def _generate(scope: Scope, receive: Receive, send: Send) -> None:
    if scope["path"].endswith("/"):
        # One route, so a stream the wrapper began is never met by the API's redirect.
        scope = {**scope, "path": scope["path"][:-1]}
    request = await _read_body(receive)
    if request is None:
        return
    pending = deque(request[0])

    async def replayed() -> Message:
        return pending.popleft() if pending else await receive()

    if not _is_json(scope):
        # Not a generation, and made sure of: whatever the API makes of the header, it
        # reads this body as bytes and refuses it, so it cannot render without a slot.
        headers = [(k, v) for k, v in scope["headers"] if k != b"content-type"]
        headers.append((b"content-type", b"application/octet-stream"))
        await _api({**scope, "headers": headers}, replayed, send)
        return
    try:
        # The way the API reads it, not only as UTF-8, so what it accepts is never
        # something this call took for invalid and let past the line.
        params = SequenceParams.model_validate(json.loads(request[1]))
        if params.size > _MAX_SIZE:
            await JSONResponse(
                {"detail": f"The demo renders up to {_MAX_SIZE} px."},
                status_code=422,
            )(scope, receive, send)
            return
        _pick_library(_mounted_libraries(_settings), params.library)
    except (ValueError, ValidationError, HTTPException):
        # Not a generation: the API refuses it as it always has, with no wait.
        await _api(scope, replayed, send)
        return

    ticket = _gate.enter()
    if ticket is None:
        await JSONResponse(
            {"detail": "The queue is full. Try again in a minute."}, status_code=429
        )(scope, receive, send)
        return

    began = False
    if not ticket.admitted:
        announce = _accepts(_header(scope, b"accept"), NDJSON)
        waited = await _wait_turn(ticket, receive, send, announce=announce)
        if waited is None:
            return
        began = waited

    body_complete = False
    disconnected = False
    messages = asyncio.Queue[Message | None]()
    response_end = None
    answered = False
    refused: int | None = None
    refusal = b""

    async def receive_until_body_complete() -> Message:
        nonlocal body_complete, disconnected
        message = await replayed()
        if message["type"] == "http.request" and not message.get("more_body"):
            body_complete = True
        if message["type"] == "http.disconnect" and body_complete:
            disconnected = True
            await asyncio.Future()
        return message

    async def queue_response(message: Message) -> None:
        nonlocal response_end, refused, refusal, answered
        answered = True
        if began:
            # The response is ours already: the API's own start is dropped, and a
            # refusal it would have answered with becomes the line a stream carries.
            if message["type"] == "http.response.start":
                if message["status"] != 200:
                    refused = message["status"]
                return
            if refused is not None:
                refusal += message.get("body", b"")
                if not message.get("more_body"):
                    line = json.dumps({"error": _error(refused, refusal)}) + "\n"
                    messages.put_nowait(
                        {
                            "type": "http.response.body",
                            "body": line.encode(),
                            "more_body": True,
                        }
                    )
                    response_end = {"type": "http.response.body", "body": b""}
                return
        if message["type"] == "http.response.body" and not message.get("more_body"):
            response_end = message
            return
        if message["type"] == "http.response.start":
            headers = list(message.get("headers", ()))
            if (b"content-type", NDJSON.encode()) in headers:
                message = {
                    **message,
                    "headers": [*headers, (b"x-accel-buffering", b"no")],
                }
        messages.put_nowait(message)

    async def run_generation() -> None:
        nonlocal response_end
        try:
            try:
                await _api(scope, receive_until_body_complete, queue_response)
            finally:
                # The render is done and its memory is free: the next visitor starts
                # now, not after the video slots, which the encodes in progress hold.
                _gate.release()
                async with _alone():
                    await asyncio.to_thread(_prune_cache)
        finally:
            if began and not answered:
                # The API failed before it said anything, and the response is ours.
                line = json.dumps(
                    {"error": {"status": 500, "detail": "generation failed"}}
                )
                messages.put_nowait(
                    {
                        "type": "http.response.body",
                        "body": f"{line}\n".encode(),
                        "more_body": True,
                    }
                )
                response_end = {"type": "http.response.body", "body": b""}
            # Finishing the response tells the client it can start another generation.
            if response_end is not None:
                messages.put_nowait(response_end)
            messages.put_nowait(None)

    # Progress is bounded by the frame limit. Drain it independently of network
    # writes so generation keeps its slot until the work finishes, even for a client
    # that stalls or leaves.
    producer = asyncio.create_task(run_generation())
    try:
        while (message := await messages.get()) is not None:
            if not disconnected:
                try:
                    await send(message)
                except OSError:
                    disconnected = True
    finally:
        await asyncio.shield(producer)


def _error(status: int, body: bytes) -> dict[str, object]:
    """The API's own error line for an answer that was not a stream."""
    try:
        detail = json.loads(body)["detail"]
    except (ValueError, KeyError, TypeError):
        detail = body.decode(errors="replace")
    return {"status": status, "detail": detail}


async def _serve_video(scope: Scope, receive: Receive, send: Send) -> None:
    async with AsyncExitStack() as lookup:
        if scope["path"].endswith(("/grid.mp4", ".zip")):
            # Before the slot, so a download that waits here keeps no pane from its video.
            await lookup.enter_async_context(_grid)
        await lookup.enter_async_context(_video)
        start = None

        async def send_video(message: Message) -> None:
            nonlocal start
            if message["type"] == "http.response.start":
                start = message
                return
            if start is not None:
                # FileResponse opens the MP4 before its first body message, even
                # for Range requests. The open file survives cache eviction.
                await lookup.aclose()
                await send(start)
                start = None
            await send(message)

        # Require FileResponse to open the file itself if a server offers pathsend.
        if "http.response.pathsend" in scope.get("extensions", {}):
            scope = {
                **scope,
                "extensions": {
                    name: data
                    for name, data in scope["extensions"].items()
                    if name != "http.response.pathsend"
                },
            }
        await _api(scope, receive, send_video)


async def app(scope: Scope, receive: Receive, send: Send) -> None:
    if scope["type"] == "http":
        path = scope["path"].removeprefix(scope.get("root_path", ""))
        if scope["method"] == "POST" and path in ("/sequences", "/sequences/"):
            await _generate(scope, receive, send)
            return
        # The zip encodes every stream into the folder too, so pruning waits for it.
        if (
            scope["method"] == "GET"
            and path.startswith("/sequences/")
            and path.endswith((".mp4", ".zip"))
        ):
            await _serve_video(scope, receive, send)
            return
    await _api(scope, receive, send)
