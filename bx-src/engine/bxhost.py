"""Run bxapi in-process inside Pyodide, with no network, for BX's LocalEngine.

The browser worker (and the Node tests) call `start()` once, then `request()` for each API call. A
request goes straight into bxapi's ASGI app, so the JSON that comes back is exactly what a bxapi
server would send for the same request. BX talks to bxapi only through its HTTP API, which keeps
a hosted bxapi a drop-in replacement (RemoteEngine).
"""

import json
from typing import Any

import anyio.to_thread


async def _run_inline(func, *args, abandon_on_cancel=False, cancellable=None, limiter=None):
    # Starlette runs plain `def` handlers in a worker thread. Pyodide has no threads, and the engine
    # handles one request at a time, so run them inline.
    return func(*args)


anyio.to_thread.run_sync = _run_inline

from bxapi.app import create_app  # noqa: E402  (after the thread patch)
from bxapi.openapi import _FixedSettings  # noqa: E402
from bxapi.settings import ApiKey  # noqa: E402
from osrlib.crawl.session import GameSession  # noqa: E402
from osrlib.crawl.commands import SessionMode, UseItem  # noqa: E402
from osrlib.crawl._magic_items import MagicItemCategory, magic_item_template  # noqa: E402


class _TownDrink(UseItem):
    allowed_modes = frozenset({SessionMode.TOWN})


class _RestedSession(GameSession):
    def execute(self, command):
        # Route only a carried potion through the normal item handler in town.
        # Keep the engine's consumption, time, mixing, and command replay rules.
        if self.mode is SessionMode.TOWN and isinstance(command, UseItem):
            member = next((m for m in self.party.members if m.id == command.character_id), None)
            item = member.inventory.magic_item(command.item_id) if member else None
            if item and magic_item_template(item).category is MagicItemCategory.POTION:
                handlers = self._handler_table()
                handlers[_TownDrink] = handlers[UseItem]
                command = _TownDrink(**command.model_dump())
        return super().execute(command)

    @classmethod
    def new(cls, *args, **kwargs):
        game = super().new(*args, **kwargs)
        # Credit the night before the adventure without advancing time or consuming supplies.
        # Each caster can prepare once per sleep. Restored games bypass this factory.
        game.sleep_count = 1
        # Three across: two ranks for six characters, three with three hirelings. Leave saved marching orders alone.
        if game.party.columns is None:
            game.party.columns = min(3, len(game.party.members))
        return game


PLAYER_KEY = "bx-local-player-key-0001"
REFEREE_KEY = "bx-local-referee-key-0001"
"""Fixed keys for the two roles. They never leave the page: bxapi checks them, but nothing else can
reach this server. The editor and debug tools use the referee role; play uses the player role."""

_app = None


MAX_CHARACTERS = 6
"""A BX game starts with at most six characters."""
MAX_PARTY = 9
"""With at most three hirelings beside them: three ranks of three, which the roster and battle screens can show."""


def start(database: str = ":memory:", client: str = "bx", max_party: int | None = None) -> dict[str, Any]:
    """Build the bxapi app over `database` (a file path, or ":memory:"). `client` is the API client name
    bxapi stores data under; the conformance test uses the name bxapi's recorded examples were made with.

    BX's limits replace bxapi's own 20 members, so a bigger party gets bxapi's own 422 `party_invalid`:
    MAX_CHARACTERS when a session is created, MAX_PARTY when a command adds a member. bxapi can't tell a
    hireling from a character until after they join, so the client keeps the two counts apart
    (src/game/company.ts). `max_party` sets both limits instead, for the conformance test."""
    global _app
    import bxapi.routers.meta
    import bxapi.routers.sessions
    import bxapi.session_manager

    # Each module has its own copy of the constant: the sessions router checks new sessions with its own.
    bxapi.session_manager.MAX_PARTY_SIZE = bxapi.routers.meta.MAX_PARTY_SIZE = max_party or MAX_PARTY
    bxapi.routers.sessions.MAX_PARTY_SIZE = max_party or MAX_CHARACTERS
    bxapi.session_manager.GameSession = _RestedSession if client == "bx" else GameSession
    keys = (
        ApiKey.model_validate({"client": client, "key": PLAYER_KEY, "role": "player"}),
        ApiKey.model_validate({"client": client, "key": REFEREE_KEY, "role": "referee"}),
    )
    # _FixedSettings ignores BXAPI_ environment variables and .env files, as bxapi's own tests do.
    settings = _FixedSettings(database=database, api_keys=keys, rate_limit_per_minute=0, docs_enabled=False)
    _app = create_app(settings)
    return {"database": database, "client": client}


async def request(method: str, path: str, query: str = "", body: str | None = None, role: str = "player",
                  headers: dict[str, str] | None = None) -> dict[str, Any]:
    """Send one HTTP request to bxapi and return {status, headers, body} with the body as text."""
    if _app is None:
        raise RuntimeError("call start() first")
    if not isinstance(body, str):  # None, or JavaScript's null/undefined
        body = None
    sent = body.encode() if body is not None else b""
    key = REFEREE_KEY if role == "referee" else PLAYER_KEY
    raw_headers = [(b"host", b"bx.local"), (b"authorization", f"Bearer {key}".encode())]
    if body is not None:
        raw_headers += [(b"content-type", b"application/json"), (b"content-length", str(len(sent)).encode())]
    for name, value in (headers or {}).items():
        raw_headers.append((name.lower().encode(), value.encode()))
    scope = {
        "type": "http",
        "asgi": {"version": "3.0", "spec_version": "2.4"},
        "http_version": "1.1",
        "method": method.upper(),
        "scheme": "http",
        "path": path,
        "raw_path": path.encode(),
        "query_string": query.encode(),
        "root_path": "",
        "headers": raw_headers,
        "server": ("bx.local", 80),
        "client": ("127.0.0.1", 0),
        "state": {},
    }
    received = False

    async def receive():
        nonlocal received
        if received:
            return {"type": "http.disconnect"}
        received = True
        return {"type": "http.request", "body": sent, "more_body": False}

    start_message: dict[str, Any] = {}
    chunks: list[bytes] = []

    async def send(message):
        if message["type"] == "http.response.start":
            start_message.update(message)
        elif message["type"] == "http.response.body":
            chunks.append(message.get("body", b""))

    await _app(scope, receive, send)
    return {
        "status": start_message.get("status", 500),
        "headers": {k.decode().lower(): v.decode() for k, v in start_message.get("headers", [])},
        "body": b"".join(chunks).decode(),
    }


def openapi() -> str:
    """bxapi's OpenAPI document, as JSON text (used to generate BX's TypeScript types)."""
    from bxapi.openapi import build_openapi

    return json.dumps(build_openapi())
