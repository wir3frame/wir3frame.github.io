async function e(e,t,n,r,i=`:memory:`,a=`bx`,o){let s={},c=performance.now(),l=e=>{let t=performance.now();s[e]=Math.round(t-c),c=t};await e.loadPackage(t.pyodidePackages,{messageCallback:()=>{}}),l(`pydantic`);let u=e.runPython(`import site; site.getsitepackages()[0]`),d=await Promise.all(t.wheels.map(e=>n(`wheels/${e}`)));for(let t of d)e.unpackArchive(t,`zip`,{extractDir:u});return e.FS.writeFile(`${u}/bxhost.py`,r),e.runPython(`import importlib; importlib.invalidate_caches()`),l(`wheels`),await e.runPythonAsync(`import bxhost`),l(`import`),e.runPython(`bxhost.start(${JSON.stringify(i)}, ${JSON.stringify(a)}${o?`, ${o}`:``})`),l(`start`),s}const t=`/data`;let n=null;function r(e,t){return new Promise((n,r)=>e.FS.syncfs(t,e=>e?r(e):n()))}async function i(n){let i=performance.now(),a=await(await fetch(new URL(`manifest.json`,n),{cache:`no-cache`})).json(),o=new URL(`pyodide/`,n).href,{loadPyodide:s}=await import(
/* @vite-ignore */
o+`pyodide.mjs`),c=await s({indexURL:o}),l={pyodide:Math.round(performance.now()-i)},u=performance.now();return c.FS.mkdirTree(t),c.FS.mount(c.FS.filesystems.IDBFS,{},t),await r(c,!0),l.storage=Math.round(performance.now()-u),Object.assign(l,await e(c,a,async e=>{let t=await fetch(new URL(e,n));if(!t.ok)throw Error(`${e}: HTTP ${t.status}`);return new Uint8Array(await t.arrayBuffer())},`"""Run bxapi in-process inside Pyodide, with no network, for BX's LocalEngine.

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
`,`${t}/bx.db`)),l.total=Math.round(performance.now()-i),{py:c,info:{...JSON.parse(c.runPython(`import json, sys, pydantic; json.dumps({'python': sys.version.split()[0], 'pydantic': pydantic.VERSION})`)),pyodide:a.pyodide,osrlib:a.osrlib,bxapi:a.bxapi,timings:l}}}let a=Promise.resolve();async function o(e,t){let n=await e.pyimport(`bxhost`).request(t.method,t.path,t.query,t.body,t.role),i=n.toJs({dict_converter:Object.fromEntries});return n.destroy(),t.method!==`GET`&&await r(e,!1),i}self.onmessage=async e=>{let{id:t,op:r,args:s}=e.data;try{if(r===`boot`&&(n??=i(s[0])),!n)throw Error(`engine not booted`);let{py:e,info:c}=await n,l;if(r===`boot`)l=c;else if(r===`request`){let t=a.then(()=>o(e,s[0]));a=t.catch(()=>{}),l=await t}else throw Error(`unknown op ${r}`);self.postMessage({id:t,ok:!0,result:l})}catch(e){self.postMessage({id:t,ok:!1,error:e instanceof Error?e.message:String(e)})}};