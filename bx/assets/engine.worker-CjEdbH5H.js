async function e(e,t,n,r,i=`:memory:`,a=`bx`,o,s){let c={},l=performance.now(),u=e=>{let t=performance.now();c[e]=Math.round(t-l),l=t};s?.(`packages`),await e.loadPackage(t.pyodidePackages,{messageCallback:()=>{}}),u(`pydantic`);let d=e.runPython(`import site; site.getsitepackages()[0]`),f=await Promise.all(t.wheels.map(e=>n(`wheels/${e}`)));s?.(`unpack`);for(let t of f)e.unpackArchive(t,`zip`,{extractDir:d});return e.FS.writeFile(`${d}/bxhost.py`,r),e.runPython(`import importlib; importlib.invalidate_caches()`),u(`wheels`),s?.(`import`),await new Promise(e=>setTimeout(e,0)),await e.runPythonAsync(`import bxhost`),u(`import`),s?.(`start`),e.runPython(`bxhost.start(${JSON.stringify(i)}, ${JSON.stringify(a)}${o?`, ${o}`:``})`),u(`start`),c}const t=`/data`;let n=null;function r(e,t){return new Promise((n,r)=>e.FS.syncfs(t,e=>e?r(e):n()))}const i=e=>self.postMessage({progress:e});function a(e,t){let n=Object.values(t).reduce((e,t)=>e+t,0),r=0,a=0,o=e=>{r+=e;let t=performance.now();(t-a>80||r>=n)&&(a=t,i({step:`download`,loaded:Math.min(r,n),total:n}))},s=self.fetch.bind(self);return self.fetch=async(n,r)=>{let i=await s(n,r),a=typeof n==`string`?n:n instanceof URL?n.href:n.url;if(!((a.startsWith(e)?decodeURIComponent(a.slice(e.length).split(`?`)[0]):``)in t)||!i.body)return i;let c=i.body.pipeThrough(new TransformStream({transform(e,t){o(e.byteLength),t.enqueue(e)}}));return new Response(c,{status:i.status,statusText:i.statusText,headers:i.headers})},i({step:`download`,loaded:0,total:n}),()=>{self.fetch=s}}async function o(n){let o=performance.now(),s=await(await fetch(new URL(`manifest.json`,n),{cache:`no-cache`})).json(),c=a(n,s.sizes??{}),l=new URL(`${s.pyodideDir??`pyodide`}/`,n).href,{loadPyodide:u}=await import(
/* @vite-ignore */
l+`pyodide.mjs`),d=async e=>{let t=await fetch(new URL(e,n));if(!t.ok)throw Error(`${e}: HTTP ${t.status}`);return new Uint8Array(await t.arrayBuffer())},f=new Map(s.wheels.map(e=>[`wheels/${e}`,d(`wheels/${e}`)]));for(let e of f.values())e.catch(()=>{});let p=await u({indexURL:l}),m={pyodide:Math.round(performance.now()-o)};i({step:`storage`});let h=performance.now();return p.FS.mkdirTree(t),p.FS.mount(p.FS.filesystems.IDBFS,{},t),await r(p,!0),m.storage=Math.round(performance.now()-h),Object.assign(m,await e(p,s,e=>f.get(e)??d(e),`"""Run bxapi in-process inside Pyodide, with no network, for BX's LocalEngine.

The browser worker (and the Node tests) call \`start()\` once, then \`request()\` for each API call. A
request goes straight into bxapi's ASGI app, so the JSON that comes back is exactly what a bxapi
server would send for the same request. BX talks to bxapi only through its HTTP API, which keeps
a hosted bxapi a drop-in replacement (RemoteEngine).
"""

import json
from typing import Any

import anyio.to_thread


async def _run_inline(func, *args, abandon_on_cancel=False, cancellable=None, limiter=None):
    # Starlette runs plain \`def\` handlers in a worker thread. Pyodide has no threads, and the engine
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
        # Three across, two ranks for a full party. Leave saved marching orders alone.
        if game.party.columns is None:
            game.party.columns = min(3, len(game.party.members))
        return game


PLAYER_KEY = "bx-local-player-key-0001"
REFEREE_KEY = "bx-local-referee-key-0001"
"""Fixed keys for the two roles. They never leave the page: bxapi checks them, but nothing else can
reach this server. The editor and debug tools use the referee role; play uses the player role."""

_app = None


MAX_PARTY = 6
"""BX keeps parties to six members, NPCs included, so the roster and battle screens stay readable."""


def start(database: str = ":memory:", client: str = "bx", max_party: int = MAX_PARTY) -> dict[str, Any]:
    """Build the bxapi app over \`database\` (a file path, or ":memory:"). \`client\` is the API client name
    bxapi stores data under; the conformance test uses the name bxapi's recorded examples were made with.

    \`max_party\` replaces bxapi's own limit of 20 members, so a bigger party gets bxapi's own
    422 \`party_invalid\`: at session creation and for an \`add_member\` command alike."""
    global _app
    import bxapi.session_manager

    bxapi.session_manager.MAX_PARTY_SIZE = max_party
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
`,`${t}/bx.db`,`bx`,void 0,e=>i({step:e}))),c(),m.total=Math.round(performance.now()-o),{py:p,info:{...JSON.parse(p.runPython(`import json, sys, pydantic; json.dumps({'python': sys.version.split()[0], 'pydantic': pydantic.VERSION})`)),pyodide:s.pyodide,osrlib:s.osrlib,bxapi:s.bxapi,timings:m}}}let s=Promise.resolve();async function c(e,t){let n=await e.pyimport(`bxhost`).request(t.method,t.path,t.query,t.body,t.role),i=n.toJs({dict_converter:Object.fromEntries});return n.destroy(),t.method!==`GET`&&await r(e,!1),i}self.onmessage=async e=>{let{id:t,op:r,args:i}=e.data;try{if(r===`boot`&&(n??=o(i[0])),!n)throw Error(`engine not booted`);let{py:e,info:a}=await n,l;if(r===`boot`)l=a;else if(r===`request`){let t=s.then(()=>c(e,i[0]));s=t.catch(()=>{}),l=await t}else throw Error(`unknown op ${r}`);self.postMessage({id:t,ok:!0,result:l})}catch(e){self.postMessage({id:t,ok:!1,error:e instanceof Error?e.message:String(e)})}};