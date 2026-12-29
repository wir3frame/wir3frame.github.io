async function e(e,t,n,r){for(let i of[!1,!0]){let a=await n(e,i?{...r,cache:`reload`}:r);if(a.ok&&!a.redirected){let e=await a.arrayBuffer(),n=new Uint8Array(await crypto.subtle.digest(`SHA-256`,e));if(Array.from(n,e=>e.toString(16).padStart(2,`0`)).join(``)===t)return new Response(e,{headers:a.headers})}if(!i&&typeof caches<`u`)for(let t of await caches.keys())(t.startsWith(`bx-engine-`)||t.startsWith(`bx-shell-`))&&await(await caches.open(t)).delete(e)}throw Error(`Engine integrity check failed for `+new URL(e).pathname+`. Reconnect and reload BX.`)}async function t(e,t,n,r,i=`:memory:`,a=`bx`,o,s){let c={},l=performance.now(),u=e=>{let t=performance.now();c[e]=Math.round(t-l),l=t};s?.(`packages`),await e.loadPackage(t.pyodidePackages,{messageCallback:()=>{}}),u(`pydantic`);let d=e.runPython(`import site; site.getsitepackages()[0]`),f=await Promise.all(t.wheels.map(e=>n(`wheels/${e}`)));s?.(`unpack`);for(let t of f)e.unpackArchive(t,`zip`,{extractDir:d});return e.FS.writeFile(`${d}/bxhost.py`,r),e.runPython(`import importlib; importlib.invalidate_caches()`),u(`wheels`),s?.(`import`),await new Promise(e=>setTimeout(e,0)),await e.runPythonAsync(`import bxhost`),u(`import`),s?.(`start`),e.runPython(`bxhost.start(${JSON.stringify(i)}, ${JSON.stringify(a)}${o?`, ${o}`:``})`),u(`start`),c}const n=`/data`;let r=null;function i(e,t){return new Promise((n,r)=>e.FS.syncfs(t,e=>e?r(e):n()))}const a=e=>self.postMessage({progress:e});function o(e,t){let n=Object.values(t).reduce((e,t)=>e+t,0),r=0,i=0,o=e=>{r+=e;let t=performance.now();(t-i>80||r>=n)&&(i=t,a({step:`download`,loaded:Math.min(r,n),total:n}))},s=self.fetch.bind(self);return self.fetch=async(n,r)=>{let i=await s(n,r),a=typeof n==`string`?n:n instanceof URL?n.href:n.url;if(!((a.startsWith(e)?decodeURIComponent(a.slice(e.length).split(`?`)[0]):``)in t)||!i.body)return i;let c=i.body.pipeThrough(new TransformStream({transform(e,t){o(e.byteLength),t.enqueue(e)}}));return new Response(c,{status:i.status,statusText:i.statusText,headers:i.headers})},a({step:`download`,loaded:0,total:n}),()=>{self.fetch=s}}async function s(r){let s=performance.now();if(new URL(r).origin!==self.location.origin)throw Error(`BX requires its local engine.`);let c={"manifest.json":`c3a36a0b7a302b558288eba30a19f65d8bb046096f2073a17c3951d399150e19`,"pyodide-314.0.8/annotated_types-0.7.0-py3-none-any.whl":`6541523b4b16c1953d2fc9b82fb86c540eea9f78fca329ab371ed13a8b0faa51`,"pyodide-314.0.8/pydantic-2.12.5-py3-none-any.whl":`04854875001e07a8a74d87b7c80296cba168773d8c9804e232d695f82484d7d7`,"pyodide-314.0.8/pydantic_core-2.41.5-cp314-cp314-pyemscripten_2026_0_wasm32.whl":`54703fa42a0d4d574283cfb8f08050ba7820c9a42b0a21bc1286407d9a9e54da`,"pyodide-314.0.8/pyodide-lock.json":`5dc2fc119108bc148c7457dc86e7675b5c87e1cafd420b9c34c1eaef7b36c010`,"pyodide-314.0.8/pyodide.asm.mjs":`22514b8be6980e28a02c8b1d6387ce8dfe666fc4edf8d547cff5dce29ff4d972`,"pyodide-314.0.8/pyodide.asm.wasm":`e14d49ceca9b4a0e274ea918f3a898de2d3880b6e5573a6cfe1a2267ecc70329`,"pyodide-314.0.8/pyodide.mjs":`1bb8cc14f9405aaa7cd4e00c12edd0a8539de9cc026618d6ee5a9663f367dc70`,"pyodide-314.0.8/python_stdlib.zip":`2bd3394a145bfbbe5bbc9d9d6ab9136abbb986c6fef6c142b3a2962227aa5c28`,"pyodide-314.0.8/typing_extensions-4.15.0-py3-none-any.whl":`4fec68770a05408e668a4fa53d6bf4f0f684b9dacf820c7c5d6e97d3ad225e29`,"pyodide-314.0.8/typing_inspection-0.4.2-py3-none-any.whl":`deb989630985f7a7296b90357a947a804a7612cecbb6439d6e71128e01f61051`,"wheels/annotated_doc-0.0.7-py3-none-any.whl":`6bc31bbbec6dfaaedc1676dbc11dbda96fe22a2b5c400e9ebad113fec44a9dc6`,"wheels/anyio-4.16.0-py3-none-any.whl":`c66ae634e0b8228396b801741beb3294326d4b6102f7bba4041c0dfb58c29026`,"wheels/bxapi-0.27.0-py3-none-any.whl":`926b9d0921f51316f9d2d99d7876f1d407bbf12b9106571905720f7afcdc5c49`,"wheels/fastapi-0.165.0-py3-none-any.whl":`896f48462042bb4f162147eb8fac7e858753dc1f486765709baf105d70e4fc5b`,"wheels/idna-3.20-py3-none-any.whl":`ab7ae7122974553370f0bdb919e1a960b2cd1bc1ef0276416d896db81c14582c`,"wheels/opentelemetry_api-1.45.2-py3-none-any.whl":`2cbd737377e710ee740d261c94e93fa0f08e6d037c18f17513cc0a2d94479a34`,"wheels/osrlib-4.0.0-py3-none-any.whl":`5240c7b3ce8a79effd44d94ec5265d68c756fbc291da69229b2ae0e81243c981`,"wheels/pydantic_settings-2.16.3-py3-none-any.whl":`d1db16a2d34006323a1b42c0640898da58adfbad7ec30baaa9e2b18aafc08999`,"wheels/python_dotenv-1.2.4-py3-none-any.whl":`42269a8a5b3fd54ffa6f3d84b18abed50064717576b4ecf03dc4a55d8aa04fdc`,"wheels/starlette-1.10.0-py3-none-any.whl":`478c0ab3b4ced6e82719849c118fa406f0278a3499c1a898cd15cd31bdc38ce4`,"wheels/typing_extensions-4.16.0-py3-none-any.whl":`481caa481374e813c1b176ada14e97f1f67a4539ce9cfeb3f350d78d6370c2e8`},l=self.fetch.bind(self);self.fetch=async(t,n)=>{let i=new URL(t instanceof Request?t.url:String(t),self.location.href),a=decodeURIComponent(i.href.split(`?`)[0].slice(r.length));if(!i.href.startsWith(r)||!Object.hasOwn(c,a))throw Error(`Unknown engine resource: `+i.pathname);return e(i.href,c[a],l,n)};let u=await(await fetch(new URL(`manifest.json`,r),{cache:`no-cache`})).json(),d=o(r,u.sizes??{}),f=new URL(`${u.pyodideDir??`pyodide`}/`,r).href,p=async e=>{let t=await(await fetch(f+e)).arrayBuffer(),n=URL.createObjectURL(new Blob([t],{type:`text/javascript`}));try{return await import(
/* @vite-ignore */
n)}finally{URL.revokeObjectURL(n)}},[{loadPyodide:m},{default:h}]=await Promise.all([p(`pyodide.mjs`),p(`pyodide.asm.mjs`)]),g=async e=>{let t=await fetch(new URL(e,r));if(!t.ok)throw Error(`${e}: HTTP ${t.status}`);return new Uint8Array(await t.arrayBuffer())},_=new Map(u.wheels.map(e=>[`wheels/${e}`,g(`wheels/${e}`)]));for(let e of _.values())e.catch(()=>{});let v=await m({indexURL:f,createPyodideModule:h}),y={pyodide:Math.round(performance.now()-s)};a({step:`storage`});let b=performance.now();return v.FS.mkdirTree(n),v.FS.mount(v.FS.filesystems.IDBFS,{},n),await i(v,!0),y.storage=Math.round(performance.now()-b),Object.assign(y,await t(v,u,e=>_.get(e)??g(e),`"""Run bxapi in-process inside Pyodide, with no network, for BX's LocalEngine.

The browser worker (and the Node tests) call \`start()\` once, then \`request()\` for each API call. A
request goes straight into bxapi's ASGI app, so the JSON that comes back is exactly what a bxapi
server would send for the same request. BX talks to bxapi only through its HTTP API, which keeps
a hosted bxapi a drop-in replacement (RemoteEngine).
"""

import contextlib
import errno
import json
import os
import sqlite3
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
from osrlib.core.ruleset import Ruleset  # noqa: E402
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


def _no_hard_links(*_args, **_kwargs):
    # Pyodide's \`os\` has no \`link\`. The converter renames its finished file when a file system refuses hard links.
    raise OSError(errno.EPERM, "no hard links here")


def bring_up_to_date(path: str) -> bool:
    """Convert a browser's database to this bxapi's table layout, and say whether it did.

    bxapi refuses a file in an older layout and converts only the one before its own. BX went from bxapi 0.24
    (layout 4) straight to 0.27 (layout 6), so the first step is done here: layout 5 only added each session's
    ruleset. The converter does the rest. Everything keeps its id, and the old file is kept beside the new one as
    \`bx-layout-4.db\`. The work is on copies, so a failure leaves the player's file as it was."""
    if path == ":memory:" or not os.path.exists(path):
        return False
    with contextlib.closing(sqlite3.connect(path)) as old:
        layout = old.execute("PRAGMA user_version").fetchone()[0]
        if layout not in (4, 5):
            return False  # new, up to date, or a layout only bxapi can speak for
        folder = os.path.dirname(path)
        step, new = os.path.join(folder, "bx-step.db"), os.path.join(folder, "bx-new.db")
        for leftover in (step, new):
            if os.path.exists(leftover):
                os.unlink(leftover)
        with contextlib.closing(sqlite3.connect(step)) as copy:
            old.backup(copy)  # reads the write-ahead log too
            copy.execute("PRAGMA journal_mode = DELETE")
            if layout == 4:
                copy.execute("ALTER TABLE sessions ADD COLUMN ruleset TEXT NOT NULL DEFAULT '{}'")
                for row_id, document in copy.execute("SELECT id, document FROM sessions").fetchall():
                    rules = Ruleset.model_validate(json.loads(document)["payload"]["ruleset"])
                    copy.execute("UPDATE sessions SET ruleset = ? WHERE id = ?", (rules.model_dump_json(), row_id))
                copy.execute("PRAGMA user_version = 5")
            copy.commit()
    from bxapi.conversion import convert_database

    if not hasattr(os, "link"):
        os.link = _no_hard_links
    convert_database(step, new)
    os.unlink(step)
    os.replace(path, os.path.join(folder, f"bx-layout-{layout}.db"))
    for log in (path + "-wal", path + "-shm"):
        if os.path.exists(log):
            os.unlink(log)
    os.replace(new, path)
    return True


def start(database: str = ":memory:", client: str = "bx", max_party: int | None = None) -> dict[str, Any]:
    """Build the bxapi app over \`database\` (a file path, or ":memory:"). \`client\` is the API client name
    bxapi stores data under; the conformance test uses the name bxapi's recorded examples were made with.

    BX's limits replace bxapi's own 20 members, so a bigger party gets bxapi's own 422 \`party_invalid\`:
    MAX_CHARACTERS when a session is created, MAX_PARTY when a command adds a member. bxapi can't tell a
    hireling from a character until after they join, so the client keeps the two counts apart
    (src/game/company.ts). \`max_party\` sets both limits instead, for the conformance test."""
    global _app
    import bxapi.parties
    import bxapi.routers.meta
    import bxapi.session_manager
    from bxapi.errors import invalid

    # Each module has its own copy of the constant: bxapi.parties checks the party of a new session with its own.
    bxapi.session_manager.MAX_PARTY_SIZE = bxapi.routers.meta.MAX_PARTY_SIZE = max_party or MAX_PARTY
    bxapi.parties.MAX_PARTY_SIZE = new_party = max_party or MAX_CHARACTERS
    if max_party is None:
        bxapi.parties.party_too_large = lambda: invalid("party_invalid", f"A new party can have at most {new_party} members.")
    bxapi.session_manager.GameSession = _RestedSession if client == "bx" else GameSession
    keys = (
        ApiKey.model_validate({"client": client, "key": PLAYER_KEY, "role": "player"}),
        ApiKey.model_validate({"client": client, "key": REFEREE_KEY, "role": "referee"}),
    )
    # _FixedSettings ignores BXAPI_ environment variables and .env files, as bxapi's own tests do.
    settings = _FixedSettings(database=database, api_keys=keys, rate_limit_per_minute=0, docs_enabled=False)
    converted = bring_up_to_date(database)
    _app = create_app(settings)
    return {"database": database, "client": client, "converted": converted}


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
`,`${n}/bx.db`,`bx`,void 0,e=>a({step:e}))),d(),await i(v,!1),y.total=Math.round(performance.now()-s),{py:v,info:{...JSON.parse(v.runPython(`import json, sys, pydantic; json.dumps({'python': sys.version.split()[0], 'pydantic': pydantic.VERSION})`)),pyodide:u.pyodide,osrlib:u.osrlib,bxapi:u.bxapi,timings:y}}}let c=Promise.resolve();async function l(e,t){let n=await e.pyimport(`bxhost`).request(t.method,t.path,t.query,t.body,t.role),r=n.toJs({dict_converter:Object.fromEntries});return n.destroy(),t.method!==`GET`&&await i(e,!1),r}self.onmessage=async e=>{let{id:t,op:n,args:i}=e.data;try{if(n===`boot`&&(r??=s(i[0])),!r)throw Error(`engine not booted`);let{py:e,info:a}=await r,o;if(n===`boot`)o=a;else if(n===`request`){let t=c.then(()=>l(e,i[0]));c=t.catch(()=>{}),o=await t}else throw Error(`unknown op ${n}`);self.postMessage({id:t,ok:!0,result:o})}catch(e){self.postMessage({id:t,ok:!1,error:e instanceof Error?e.message:String(e)})}};