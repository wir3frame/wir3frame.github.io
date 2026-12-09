let e=null;async function t(e){let t=performance.now(),n={},r=await(await fetch(new URL(`manifest.json`,e),{cache:`no-cache`})).json(),i=new URL(`pyodide/`,e).href,{loadPyodide:a}=await import(
/* @vite-ignore */
i+`pyodide.mjs`),o=await a({indexURL:i});n.pyodide=performance.now()-t;let s=performance.now();await o.loadPackage([`pydantic`,`micropip`]),n.packages=performance.now()-s,s=performance.now(),await o.pyimport(`micropip`).install(new URL(r.osrlibWheel,e).href),n.osrlib=performance.now()-s,s=performance.now(),o.FS.writeFile(`/home/pyodide/bxcore.py`,`"""bxcore: the in-browser stand-in for bxapi's session routes (runs under Pyodide).

It calls osrlib the way bxapi's session manager and session router do, and returns the
same JSON shapes (accepted, rejections, events, messages, view), with player visibility.
"""

import json
import secrets

from osrlib.core.alignment import Alignment
from osrlib.core.character import CHARACTER_CREATION_STREAM, create_character
from osrlib.core.events import Event
from osrlib.core.rng import RngStreams
from osrlib.core.ruleset import Ruleset
from osrlib.crawl.adventure import Adventure
from osrlib.crawl.commands import parse_command
from osrlib.crawl.events import player_copy
from osrlib.crawl.interpreter import Interpreter
from osrlib.crawl.party import Party
from osrlib.crawl.session import GameSession
from osrlib.crawl.views import build_player_view
from osrlib.messages import format_message
from osrlib.persistence import load_game, save_game

_game: GameSession | None = None
_revision = 0


def _dump(model):
    return model.model_dump(mode="json")


def _player_events(events):
    shown = [copy for event in events if (copy := player_copy(event)) is not None]
    return shown


def _message(event):
    return format_message(event) if isinstance(event, Event) else str(getattr(event, "code", ""))


def new_session(adventure_document_json: str, seed: int) -> str:
    """Create a three-member party and start a session in town."""
    global _game, _revision
    document = json.loads(adventure_document_json)
    adventure = Adventure.model_validate(document["payload"])
    stream = RngStreams(master_seed=seed).get(CHARACTER_CREATION_STREAM)
    ruleset = Ruleset()
    members = [
        create_character(name=name, class_id=cls, alignment=Alignment.LAWFUL, ruleset=ruleset, stream=stream).character
        for name, cls in (("Hild", "fighter"), ("Odo", "cleric"), ("Wren", "thief"))
    ]
    _game = GameSession.new(
        Party(members=members), adventure, seed=seed, ruleset=ruleset, player_handle_key=secrets.token_bytes(32)
    )
    _game.register_listener(Interpreter(_game))
    _revision = 0
    return json.dumps({"mode": _game.mode.value, "revision": _revision, "view": _dump(build_player_view(_game))})


def send_command(command_json: str, include_view: bool = True) -> str:
    """Execute one command, as POST /v1/sessions/{id}/commands?include=view does for a player."""
    global _revision
    assert _game is not None, "no session"
    command = parse_command(json.loads(command_json))
    if command is None:
        return json.dumps({"accepted": False, "rejections": [{"code": "session.command.unknown_type"}]})
    result = _game.execute(command)
    if result.accepted:
        _revision += 1
    shown = _player_events(result.events)
    out = {
        "accepted": result.accepted,
        "rejections": [_dump(r) for r in result.rejections],
        "events": [_dump(e) for e in shown],
        "messages": [_message(e) for e in shown],
        "mode": _game.mode.value,
        "revision": _revision,
    }
    if include_view:
        out["view"] = _dump(build_player_view(_game))
    return json.dumps(out)


def save() -> str:
    assert _game is not None
    document = save_game(_game)
    return document if isinstance(document, str) else json.dumps(document if isinstance(document, dict) else _dump(document))


def load(document_json: str) -> str:
    global _game, _revision
    _game = load_game(json.loads(document_json))
    _game.register_listener(Interpreter(_game))
    _revision = 0
    return json.dumps({"mode": _game.mode.value, "revision": _revision, "view": _dump(build_player_view(_game))})
`);let c=o.pyimport(`bxcore`);return n.import=performance.now()-s,n.total=performance.now()-t,{bxcore:c,info:{...JSON.parse(o.runPython(`import json, sys, pydantic; json.dumps({'python': sys.version.split()[0], 'pydantic': pydantic.VERSION})`)),pyodide:r.pyodide,osrlib:r.osrlib,timings:n}}}const n=(e,t,...n)=>JSON.parse(e[t](...n));self.onmessage=async r=>{let{id:i,op:a,args:o}=r.data;try{if(a===`boot`&&(e??=t(o[0])),!e)throw Error(`engine not booted`);let{bxcore:r,info:s}=await e,c;switch(a){case`boot`:c=s;break;case`new_session`:c=n(r,`new_session`,o[0],o[1]);break;case`send_command`:c=n(r,`send_command`,JSON.stringify(o[0]),o[1]??!0);break;case`save`:c=r.save();break;case`load`:c=n(r,`load`,o[0]);break;default:throw Error(`unknown op ${a}`)}self.postMessage({id:i,ok:!0,result:c})}catch(e){self.postMessage({id:i,ok:!1,error:e instanceof Error?e.message:String(e)})}};