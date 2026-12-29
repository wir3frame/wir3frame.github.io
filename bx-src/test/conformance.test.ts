// Conformance: bxapi running in Pyodide (BX's LocalEngine) answers every request in bxapi's recorded
// examples exactly as a real bxapi server did. bxapi records these 393 exchanges from a CPython server
// with its locked dependencies; replaying them here checks everything BX changes: Pyodide, pydantic
// 2.12.5 instead of 2.14.4, inline handlers instead of a thread pool, and BX's in-process transport.
// It ports bxapi's tests/test_openapi_examples.py and uses its helpers.
import { describe, expect, it } from "vitest";
import { bootNodeEngine } from "./node-engine";

const REPLAY = `
import json, re, secrets
from unittest import mock
from urllib.parse import urlencode
import bxhost
from bxapi.openapi_examples import load_examples, trim

SEED = 4127730658136791
_PLAYER_HANDLE_KEY = bytes(range(32))
_REAL = secrets.token_bytes
_TEMPLATE = re.compile(r"\\{([a-z0-9_]+)((?:\\.[A-Za-z0-9_]+)*)\\}")
_ID = re.compile(r"\\b(rol|chr|adv|ses|sav|req|cmp|set)_[A-Za-z0-9_-]{22}\\b")
_TIME = re.compile(r"\\b\\d{4}-\\d\\d-\\d\\dT\\d\\d:\\d\\d:\\d\\dZ\\b")

def _lookup(responses, name, fields):
    value = responses[name]
    for field in fields.split(".")[1:]:
        value = value[int(field)] if isinstance(value, list) else value[field]
    return value

def _resolve(template, responses):
    if isinstance(template, dict):
        return {k: _resolve(v, responses) for k, v in template.items()}
    if isinstance(template, list):
        return [_resolve(v, responses) for v in template]
    if isinstance(template, str):
        whole = _TEMPLATE.fullmatch(template)
        if whole:
            return _lookup(responses, whole.group(1), whole.group(2))
        return _TEMPLATE.sub(lambda m: str(_lookup(responses, m.group(1), m.group(2))), template)
    return template

def _normalized(value):
    text = _TIME.sub("<time>", _ID.sub(lambda m: f"<{m.group(1)}>", json.dumps(value, sort_keys=True)))
    return json.loads(text)

def _query(q):
    # TestClient (httpx) sends lists as repeated keys and booleans as lowercase words.
    pairs = []
    for k, v in q.items():
        for item in (v if isinstance(v, list) else [v]):
            pairs.append((k, str(item).lower() if isinstance(item, bool) else str(item)))
    return urlencode(pairs)

async def _ok(method, path, body=None):
    r = await bxhost.request(method, path, "", None if body is None else json.dumps(body), "referee")
    if r["status"] >= 300:
        raise AssertionError(f"{method} {path}: {r['status']} {r['body'][:500]}")
    return json.loads(r["body"]) if r["body"] else None

async def _play(session, **command):
    outcome = await _ok("POST", f"/v1/sessions/{session}/commands", command)
    if not outcome["accepted"]:
        raise AssertionError(outcome["rejections"])

# The states four exchanges start from, which bxapi's own test prepares through its managers.
async def _hidden_crypt(done):
    path = f"/v1/campaigns/{done['create_campaign']['id']}/adventures"
    return await _ok("POST", path, {"adventure_id": "builtin-barrow", "key": "crypt"})

async def _fallen_party(done):
    session = done["return_to_adventure"]["session"]["id"]
    await _play(session, command_type="leave_behind", character_id="character-0002")
    await _play(session, command_type="damage_member", character_id="character-0001", amount=500)

async def _another_run(done):
    await _ok("POST", f"/v1/campaigns/{done['create_campaign']['id']}/runs", {"key": "barrow"})

async def _moved_run(done):
    from osrlib.core.alignment import Alignment
    from osrlib.core.character import CHARACTER_CREATION_STREAM, create_character
    from osrlib.core.rng import RngStreams
    from osrlib.core.ruleset import Ruleset
    stream = RngStreams(master_seed=8).get(CHARACTER_CREATION_STREAM)
    ids = []
    for name, class_id in (("Ash", "fighter"), ("Bree", "cleric")):
        made = create_character(name=name, class_id=class_id, alignment=Alignment.LAWFUL, ruleset=Ruleset(), stream=stream)
        ids.append((await _ok("POST", "/v1/characters/import", made.character.to_document()))["id"])
    campaign = (await _ok("POST", "/v1/campaigns", {"name": "The Long Road", "character_ids": ids}))["id"]
    await _ok("POST", f"/v1/campaigns/{campaign}/adventures", {"adventure_id": "builtin-barrow", "key": "barrow", "published": True})
    session = (await _ok("POST", f"/v1/campaigns/{campaign}/runs", {"key": "barrow", "seed": 4242}))["session"]["id"]
    saved = await _ok("GET", f"/v1/saves/{(await _ok('POST', f'/v1/sessions/{session}/saves', {}))['id']}/document")
    document = await _ok("GET", f"/v1/campaigns/{campaign}/document")
    await _ok("DELETE", f"/v1/campaigns/{campaign}")
    imported = await _ok("POST", "/v1/campaigns/import", document)
    stored = await _ok("POST", "/v1/saves/import", saved)
    return {"campaign": imported, "session": await _ok("POST", f"/v1/saves/{stored['id']}/restore", {})}

_STATES = {
    "open_hidden_adventure": ("hidden_crypt", _hidden_crypt),
    "close_run_after_party_fell": ("fallen_party", _fallen_party),
    "abandon_run": ("another_run", _another_run),
    "attach_session": ("moved_run", _moved_run),
}

async def replay():
    results = []
    responses = {}
    with (
        mock.patch("bxapi.seeds.draw_seed", return_value=SEED),
        mock.patch("bxapi.session_manager.secrets.token_bytes",
                   side_effect=lambda n: _PLAYER_HANDLE_KEY if n == 32 else _REAL(n)),
    ):
        for exchange in load_examples():
            request = exchange["request"]
            if exchange["name"] in _STATES:
                state, prepare = _STATES[exchange["name"]]
                responses[state] = await prepare(responses)
            sent = {"method": request["method"], "path": _resolve(request["path"], responses)}
            if "query" in request:
                sent["query"] = _resolve(request["query"], responses)
            if "body" in request:
                sent["body"] = _resolve(request["body"], responses)
            r = await bxhost.request(
                sent["method"], sent["path"], _query(sent.get("query", {})),
                json.dumps(sent["body"]) if "body" in sent else None, exchange.get("role", "player"))
            body = json.loads(r["body"]) if r["body"] else None
            responses[exchange["name"]] = body
            shown = trim(body, exchange["trim"]) if "trim" in exchange else body
            live = _normalized({**sent, "status": r["status"], "response": shown})
            recorded = _normalized(exchange["recorded"])
            results.append({"name": exchange["name"], "same": live == recorded,
                            "live": live if live != recorded else None,
                            "recorded": recorded if live != recorded else None})
    return json.dumps(results)
`;

interface Result {
  name: string;
  same: boolean;
  live: unknown;
  recorded: unknown;
}

describe("conformance with bxapi's recorded examples", () => {
  it("answers all 393 recorded requests the way a bxapi server did", async () => {
    // bxapi's own party limit (20): the recordings were made against it. BX lowers it to 6 in play.
    const engine = await bootNodeEngine(":memory:", "my-game", 20);
    await engine.py.runPythonAsync(REPLAY);
    const results = JSON.parse((await engine.py.runPythonAsync("await replay()")) as string) as Result[];
    const differ = results.filter((r) => !r.same);
    for (const d of differ.slice(0, 5)) {
      console.log(`--- ${d.name}\nlive:     ${JSON.stringify(d.live).slice(0, 1500)}\nrecorded: ${JSON.stringify(d.recorded).slice(0, 1500)}`);
    }
    console.log(`${results.length - differ.length}/${results.length} match; differ: ${differ.map((d) => d.name).join(", ")}`);
    expect(results.length).toBe(393);
    expect(differ.map((d) => d.name)).toEqual([]);
  }, 300_000);
});
