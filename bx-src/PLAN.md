# BX — Phased Build Plan

**BX** is a browser fantasy RPG engine and module editor, hosted at `wir3frame.github.io/bx/`.

- **Rules:** B/X, through bxapi and osrlib. BX never decides a rule itself.
- **Look and play:** modelled on SSI's *Forgotten Realms: Unlimited Adventures* (UA).
- **Editor:** modelled on Dungeon Craft.
- **Content:** characters, items and monsters from the Old-School Essentials SRD. osrlib already compiles this data under the OGL.
- **Art:** every asset is SVG, in a modern style (open palette, rounded shapes, lighting and effects). BX copies UA's screen layout, not its VGA look.
- **Party:** at most 6 members, so the roster and combat screens stay readable.
- **Outdoors:** levels with `light: "open_sky"`. A hex map for overland and sea travel is planned in [WILDERNESS-PLAN.md](WILDERNESS-PLAN.md).
- **Battles:** every battle is a Gold Box-style tactical battle on osrlib's grid of 5-foot squares, drawn in isometric 3D. (Outdoors are `open_sky` dungeon levels, so they're on the grid too.) The old rank board was removed on 2026-12-11.

---

## 1. What the research found

### bxapi (mmacy/bxapi, v0.13, osrlib 2.22)
*This is what the research found at the start. BX now runs bxapi 0.27.0 on osrlib 4.0.0 (see §2.1 and Phase 13), which added tactical battles on a grid and hex travel.*
- bxapi is a thin FastAPI server over **osrlib**, a pure-Python rules engine. osrlib's only dependency is pydantic, and its wheel is about 6 MB including its data. Design rule #1 in bxapi: *osrlib applies every rule*. bxapi adds auth, SQLite storage, locking and error handling around it.
- **The game loop is driven by the server.** The client reads `GET /sessions/{id}/commands` for the legal commands, sends `POST /commands?include=view`, and redraws from the returned **PlayerView** and **events**. The view lists the rejections for every per-member action (listen, pick lock, search, remove trap, wake, and others), so the UI can grey out a button and show the reason without asking the server first.
- **Map model:** levels are grids of cells with typed **edges** (walls and doors). They hold areas, features (treasure caches), transitions (stairs) and an entrance. The party has a `position` and a `facing`. This is the same grid-and-facing model as UA's first-person view.
- **Battle model (in 0.13):** osrlib's battles are *not* a free-movement tactical grid. They use ranks, a party line, `advance_feet` and `distance_feet`, front ranks, and per-round **declarations** (attack, cast, move close/hold/withdraw/retreat). `battle-round/preview` checks the declarations and the candidate targets before a round is sent. bxapi 0.14 added a second mode, tactical battles on a grid of 5-foot squares with their own previews (turn, round, area); [TACTICAL-PLAN.md](TACTICAL-PLAN.md) §1 describes it.
- **Adventure document:** a town (services, travel turns), dungeons, levels, areas (encounter, trap, treasure), features, transitions, wandering tables, bundled custom monsters, items and spells, **triggers** and **quests**.
  - Triggers fire on one of 8 patterns: `area_entered`, `level_entered`, `dungeon_entered`, `town_entered`, `item_acquired`, `monster_defeated`, `flag_set`, `dawn_dusk`.
  - Each trigger has conditions, `chance_in_six`, and a `repeatable` setting.
  - Its consequences are referee commands, such as `set_door_state`, `set_flag`, `spawn_monsters`, `grant_item` and XP awards.
  - It can carry a narrative block for the journal.
- **Catalogs:** 233 monster templates, 106 spells, 164 magic items, 7 classes (Cleric, Dwarf, Elf, Fighter, Halfling, Magic-User, Thief), plus weapons, armour, gear and treasure tables. They are served from `/v1/rules/*`.
- **Generators:** the dice, characters, treasure, rooms, dungeon maps and whole adventures are all generated from a seed.
- **What a static site can't do:** GitHub Pages can't run a Python server. Also, a *player* key can't send referee commands, and BX's scripted UA-style events will need referee commands (see §2.2).
- **Not in bxapi v1** (hex travel and campaigns arrived in 0.26: see WILDERNESS-PLAN)**:** wilderness or overland travel (outdoors is a level with `light: "open_sky"`), WebSockets, and moving characters between adventures.

### Dungeon Craft / UA (GaidamakUA/DungeonCraft, grannypron/uaf, manikus defaults)
- **Primary reference: [GaidamakUA/DungeonCraft](https://github.com/GaidamakUA/DungeonCraft),** the updated source, last changed in 2019. It also has `ConvertFRUA` and `FRUAExport` tools, `help/` (the GPDL scripting reference, and appendices of default items, monsters and spells) and default data in `Data/`.
- **Licence:** the code is **GPL-2.0**. BX uses it as a reference for design and behaviour only. BX copies none of its code, data files or art.
- **Source layout:** `UAFWin` is the game engine, `UAFWinEd` is the editor, `GPDL` is the scripting language, and `Shared` is code both use. grannypron/uaf also has a `WebGLBuild`.
- **The default resources give a ready-made list of asset types to match:**
  - **Wallsets:** wall, arch, door, stairs up/down, niche/chest, and overlays such as torch, window and bulletin board. Each has a thumbnail.
  - **Backdrops:** indoor and outdoor, day and night.
  - **Combat:** combat backgrounds and borders.
  - **Characters and monsters:** monster **combat icons** (about 400), **portraits** (PC and NPC), **smallpics** and **bigpics** (event art), and **sprites** for monsters seen in the first-person view.
  - **Spell graphics:** cast, missile, hit, linger and coverage.
  - **Interface:** cursors, area-view art, the title screen and the credits screen.
- **Editor features to match:** a module manager, global settings, a grid level editor (edges painted with a chosen wallset), an event editor (events placed on cells and chained together), databases (monsters, items, spells, classes, races), an art browser, and test play.
- **Event types to map onto osrlib.** This is the full list from `src/Shared/GameEvent.h`, `enum eventType`, without the obsolete ones:
  - Add NPC, Remove NPC
  - Camp, Pass Time
  - Chain, Logic Block, Random Event, Utilities
  - Combat, Encounter
  - Combat Treasure / Give Treasure, Gain Experience, Special Item, Take Party Items
  - Damage, Heal Party
  - Enter Password
  - Guided Tour
  - Journal, Quest Stage
  - NPC Says, Text Statement, Play Movie, Sounds
  - Question (Button, List, Yes/No)
  - Shop, Small Town, Tavern, Temple, Training Hall, Vault
  - Stairs / Teleporter / Transfer Module (one type in Dungeon Craft)
  - Who Pays, Who Tries
  - GPDL script

  §2.3 maps every one.

### OSE SRD
- osrlib's data comes from the OSE SRD under the OGL, so the **rules data comes from bxapi's catalogs**. BX won't scrape or transcribe the OSE website.
- The OSE online reference will be the **art brief**: the descriptions of monsters, classes and items used when drawing the SVGs.
- BX ships `LICENSE-OGL.md` and links to `/v1/rules/license`.
- Under OGL Product Identity rules, BX won't use the OSE trademark in the product. It may only say what the rules are derived from.

---

## 2. Key architecture decisions

### 2.1 Engine: bxapi itself, running in the browser
Every part of the UI talks to bxapi's HTTP API, through one typed client (`BxApi`) over a pluggable transport:

```
UI ──► BxApi (typed: call("send_command", {path, query, body}))
         ├─ LocalTransport  : Web Worker → Pyodide → bxapi (FastAPI) → osrlib, in-process   (default)
         └─ RemoteTransport : fetch → a hosted bxapi (an API key per role)                  (optional)
```

- **LocalTransport (default).** The worker runs **bxapi 0.27.0 itself**: its FastAPI app, on osrlib 4.0.0, called in-process with no network (`engine/bxhost.py` passes each request straight into the ASGI app). So BX gets all of bxapi's 108 operations (sessions, commands, views, battle and tactical previews, saves, characters, adventures, rules, generators and dice) with exactly bxapi's behaviour, and nothing to keep in step by hand.
  - Storage is bxapi's own SQLite database, kept in IndexedDB (an IDBFS folder written back after every request that changes data). It survives reloads.
  - It needs no server, so it suits GitHub Pages, and it works offline.
  - BX holds both roles' keys locally, so the editor and scripted events can act as the **referee**. Only one tab runs the engine at a time (a Web Lock), because each tab's worker keeps its own copy of the database.
- **RemoteTransport.** It sends the same requests to a hosted bxapi, for later.
- **Decided (2026-12-09): the engine runs in the browser.** Phase 1 replaced the first spike's hand-written `bxcore` shim with bxapi:
  - Pyodide **314.0.8** (Python 3.14.2, pydantic 2.12.5). bxapi's other dependencies are pure Python and vendored from PyPI at the versions in bxapi's `uv.lock`. bxapi isn't on PyPI, so it is packed into a wheel from its pinned release commit, checksum-verified.
  - Starlette runs plain handlers in a thread pool, and Pyodide has no threads: `bxhost.py` runs them inline, one request at a time.
  - The vendored engine is about 20 MB (Pyodide 16 MB, wheels 4 MB). Cold boot takes about 3.8 s in the browser; most requests take a few milliseconds.
  - **Conformance:** bxapi ships request/response exchanges recorded from a real CPython server (188 in 0.13, 223 in 0.15). `test/conformance.test.ts` replays all of them through the in-browser engine under Node, and all of them match (pydantic 2.12.5 instead of 2.14.4 makes no difference).
  - **Upgrade (2026-12-10):** 0.13.0 and 2.22.0 were replaced by 0.15.0 and 2.25.0 (TACTICAL-PLAN T0). No new dependencies; games, saves and modules made on 2.22 load and play on 2.25, and schema 4 documents need no migration.
  - **Upgrade (2026-12-13):** 0.15.0 and 2.25.0 were replaced by 0.22.0 and 2.33.0. No new dependencies and no migration; the 223 recorded exchanges still replay, and a game begun on 2.25 carries on. What BX took up:
    - Features the party can use, descriptions that change with the story, conditions on wandering rows, and six new things a trigger can react to: all with forms in the editor.
    - Readying a weapon or shield in an encounter or a battle.
    - Paths in the dark go round the walls osrlib now lists, and don't cut corners.
    - Quick no longer searches for foes in the dark, because osrlib now shows the party every foe that isn't invisible.
    - A game finds its adventure by name when a newer bundled copy has replaced the one it was begun with.
  - **Upgrade (2026-12-23):** 0.22.0 and 2.33.0 were replaced by 0.24.0 and 2.36.0, which add the rules for retainers and companions (hirelings phase 1; nothing in BX uses them yet). No new dependencies; all 236 recorded exchanges replay, and a battle saved on 2.33 plays on. What BX took up:
    - A quest can fail. It stays in the journal and the tavern, marked as failed, and the editor has "Fails" and its text.
    - Players no longer see a custom monster's `intro`, only its `player_intro`. The bundled adventures have both, the editor's Description writes both, and documents from before 2.36 get theirs copied when they are opened or imported.
    - Triggers and quests can react to a member who joins, leaves or dies.
    - Character creation leaves out the new level 0 class, the normal human.
  - **Upgrade (2026-12-28):** 0.24.0 and 2.36.0 were replaced by 0.27.0 and 4.0.0 (WILDERNESS-PLAN W0), which add hex travel, campaigns and outdoor battles that move to the grid. No new dependencies; all 393 recorded exchanges replay.
    - bxapi's database layout went from 4 to 6, and bxapi converts only the layout before its own. `bring_up_to_date` in `bxhost.py` does the first step and then runs bxapi's converter, once, when the engine starts. The old file is kept as `bx-layout-4.db`.
    - Quests now say when they are won. BX's are won on completion, as before (`wins_on: "completion"`).
    - Nothing in BX uses hex travel yet.
  - **Quick (2026-12-23):** no battle stalls any more. Quick measures how near a foe is by walking, round pillars and walls, since a foe touched only across a pillar's corner can't be struck. A magic-user holds position only while someone else can still fight. Members gang up on one foe and step where the fewest foes can strike them. Without a light, they step into the dark when no square in view is nearer a foe.
  - Save documents hold 128-bit integers (the dice generator's state), so the client parses and writes JSON losslessly (`parseJson`, `stringifyJson`): a save exported through a plain `JSON.parse` would no longer import.

### 2.2 Module format: the rules document plus a presentation sidecar
A `.bxmod` file is a zip or JSON bundle made of two parts:
1. **`adventure.json`**: a standard osrlib adventure document. It is the **only** source of rules truth, so it also opens in osr-editor and uploads to bxapi.
2. **`bx.json`**: the presentation sidecar, keyed by the osrlib ids. It holds:
   - wallset and backdrop choices per level, and edge-style overrides
   - art for areas and features
   - portraits for NPCs and the roster
   - music and sound cues
   - **BX events** (§2.3)
   - title screen, credits and start text

BX never puts its own fields into the osrlib document. osrlib would ignore them and report each one as an `unknown_field`.

### 2.3 Mapping UA events onto osrlib
Every UA event either becomes a native osrlib construct, or becomes a **scripted sequence**: presentation, then the player's choice, then **referee commands** (`set_flag`, `grant_item`, `spawn_monsters`, `set_door_state`, `place_party`, XP awards, and others). The rules engine therefore still decides every outcome.

"Verify" in the table means: check that osrlib has the referee command before the editor offers the event. If it doesn't, leave the event out of v1, and don't fake the rule.

| Dungeon Craft event | BX implementation |
|---|---|
| Text Statement, NPC Says | Sidecar text with a portrait or bigpic on `area_entered`, or trigger `narrative` text |
| Journal | osrlib narrative `journal` with `speaker` (native) |
| Play Movie | Sidecar animated SVG cutscene, presentation only |
| Sounds | Sidecar audio cue, presentation only |
| Combat | osrlib area `encounter` (native) |
| Encounter (approach, talk, fight or flee) | osrlib's encounter phase: surprise, reaction, `parley`, evade or `engage_battle` (native) |
| Question (Yes/No, List, Button), Enter Password | Sidecar dialog tree or text input → `set_flag` → osrlib triggers react |
| Who Tries | Sidecar member picker → referee `roll_dice` against the member's score → flag |
| Who Pays | Sidecar member picker → referee coin deduction (verify) → flag |
| Give Treasure / Combat Treasure, Gain Experience, Special Item | Area `treasure` (native), or trigger consequences (`grant_item`, XP award) |
| Take Party Items | Referee item removal (verify) |
| Stairs / Teleporter / Transfer Module | `transitions` (native), or referee `place_party` |
| Guided Tour | Scripted sequence of `place_party` and turns, with text at each step |
| Small Town, Shop, Temple | Town services (native) |
| Tavern | Presentation: rumours are text, optionally setting flags |
| Training Hall | Presentation over osrlib's own level advancement. Training costs only if osrlib offers them as a ruleset option |
| Vault | No rules equivalent. Leave out of v1; reconsider as a town stash later |
| Camp, Pass Time | `rest` and `wait` commands (native) |
| Quest Stage | osrlib `quests` and objectives (native) |
| Chain, Logic Block, Random Event, Utilities | Trigger conditions, `chance_in_six`, and flags. Utilities (flag maths) become flag settings |
| Add NPC, Remove NPC | Referee `add_member` / `remove_member`. Counts toward the 6-member party limit |
| Damage, Heal Party | Traps (native) and temple healing. Scripted versions use referee condition and HP commands (verify) |
| GPDL script | No scripting language in v1. Logic is built from triggers and flags |

### 2.4 Combat presentation
UA used free tactical movement on a grid. **BX will not fake rules that osrlib doesn't have.** The combat screen copies UA's *look*: a backdrop, combat icons and a bordered board. Its *layout* comes from osrlib:
- **Party ranks** are drawn at the bottom of the board and **monster groups** further up, placed by their `distance_feet` from the party line.
- **Front ranks** are highlighted.
- Movement is a choice in each member's declaration (close, hold, withdraw, retreat), not dragging an icon.
- Target highlighting comes from the preview `candidates`.
- When a round resolves, its events play back in order with animation: missiles, hits, spell effects, deaths, flight and morale.

**Update (2026-12-10): the grid is now a rule osrlib has, and BX uses it.** bxapi 0.14 added tactical battles on a grid of 5-foot squares, and Phase 13 ([TACTICAL-PLAN.md](TACTICAL-PLAN.md)) built Gold Box-style combat on it:
- Every game starts with `combat_mode: "tactical"` (`rulesetFor` in `src/game/tactical.ts`), whatever the module's ruleset says; the editor and the title screen no longer offer a choice.
- The battlefield is drawn in isometric 3D in the level's own wallset, lit by the party's light, with quarter turns, a near-wall cutaway and a flat map view.
- Full-body figures for every character and monster family walk, strike, shoot, fall and get back up as the events play back.
- The Gold Box controls (Move, Attack, Magic, Leave, a command bar, a combatant card and a message line) take every choice from the engine's turn, round and area previews, as the board does. Nothing is faked: where the engine can't do something (items on the floor), BX waits for upstream.
- **The rank board above was removed (2026-12-11).** BX only fights on the grid:
  - `src/game/battle.ts`, its board, orders sheet and backdrop art are gone.
  - A game started under the board rules is moved onto the grid when it's opened (`src/game/onto-the-grid.ts`): saved, its save document's ruleset switched, restored in place of the old session. A fight under way on the board ends first, the party withdrawing.
  - After a battle, `src/game/after-battle.ts` shows what it came to over the dungeon view: the foes slain or fled, each member's experience and new levels, and what was left on the floor.
  - The debug console (`src/debug`) starts its sessions with grid battles too. Its Barrow script lights a torch and fights the guard room with Quick; its quick party is six humans, as on the grid a party fights only what it can see and wants the numbers. The Barrow and checkpoint tests play the same way, with six premades.

### 2.5 Tech stack
- **TypeScript with Vite**, plain DOM and SVG, with no framework or a very light one such as Preact. Built SVGs are inlined or sprite-sheeted.
- **Types:** generated from bxapi's OpenAPI document, which the vendored engine produces under Node (`npm run types` writes `src/engine/bxapi.ts`): 637 types on 0.15 (osrlib's models included) and an `Operations` map giving each of the 72 operations its path parameters, query, body and response. Every response field is required, because bxapi writes them all; a schema used by both requests and responses gets an `…Input` copy for the request side. Rerun it after every bxapi or osrlib upgrade.
- **Hosting (decided): committed builds.** Source lives in `bx-src/`, and `npm run build` writes the static output to `bx/`, which is committed. Pages publishes `main` as it is, with no Actions setup.
- **Tests:** Vitest, booting the vendored engine under Node: the conformance replay of bxapi's 223 recorded exchanges, and the Barrow played to victory with saves restored (live, from an exported document, and across a restart). Tactical tests fight on the grid: the watch-post goblins, each of the Sunstone's 20 keyed encounters (Gorrash saved mid-round and restored), playback of recorded battles, every area spell in the Proving Grounds, and a walk into the dark. The tests that need characters import fixed premades (`test/premade-party.ts`), so they play the same way every run. Playwright for end-to-end play comes later.
- **Hub:** a BX tile on the existing hub page `index.html`.

### 2.6 Art pipeline (all SVG)
- **Style (decided): modern, not VGA.** BX keeps UA's screen layout and readability, but not its bitmap look.
  - An open palette, with design tokens for UI colours and a light and dark theme.
  - Rounded shapes and corners.
  - Gradients, soft shadows, glows and SVG filters for lighting (torchlight, fog, magic).
  - Smooth animation (CSS and SVG) for movement, hits and spell effects.
  - Resolution-independent at any size.
- **SVG component kit:** shared gradients, filters and material patterns (stone, wood, brick, foliage), and consistent stroke and corner radii.
  - **Finish (quality pass, 2026-12-11):**
    - `bodyGrad` shades in colour: warm torchlight on the lit side, a cool dusk in the shadow.
    - `frameFinish` puts a vignette and a bevel on every framed picture: portraits, smallpics, scenes and adventure icons.
    - Portraits get modelled faces, irises with catchlights, lids, hair sheen and strands, and light falling off down the body.
    - Figures stand on soft contact shadows, and items sit on lit tiles with a drop shadow.
    - In the UI, panels and buttons share a top sheen and edge light (`--sheen`, `--edge-light`), and card headings get a gilt rule.
- **The 3D first-person view** keeps UA's grid: 3 to 4 visible depths, and left, centre and right positions. Wallset materials are drawn into precomputed perspective faces, with real depth lighting (darkness and fog falling off from the party's light source). Spike 2 chose pure SVG: every stone, flagstone and plank is projected as a polygon each frame, which keeps the texture perspective-correct. Moving and turning animate between cells instead of jumping. Doors, arches, stairs and overlays are layered by depth. Monsters seen in the 3D view are scaled by depth.
- **Outdoors:** `open_sky` levels get sky and horizon backdrops that follow the time of day (`hour`, `daytime`). They use foliage, rock and building wallsets.
- **Monsters at volume:** a *parametric* builder. Body archetypes (humanoid, quadruped, serpentine, insect or spider, amorphous, avian or winged, undead variants) are combined with parts (heads, weapons, armour, palette swaps). The builder produces a combat icon, a 3D-view sprite and a smallpic for each **monster family**. Monsters that matter most get hand-tuned work.
- **Use of the Dungeon Craft art:** it is a *template* for categories and composition only. BX won't trace or copy it: the DungeonCraft repo is GPL-2.0, and the licence of the manikus default resources isn't clear.
- **Tactical battles (Phase 13)** add the iso battlefield, drawn from each wallset's own floor and wall layouts, and full-body combat figures (front and back) from the same builders as the portraits and monsters.
- **Every asset is listed in a manifest** (`art/manifest.json`) with id, category, size, author and source description, so the editor's art browser can read it.

---

## 3. Phases

Each phase ends with a **demo checkpoint**, a version that can actually be played or used.

### Phase 0: Foundations and risk spikes
- ✅ `bx-src/` with Vite, TypeScript and Vitest, a committed build to `bx/`, and the hub tile. Merged in wir3frame/wir3frame.github.io#1.
- ✅ **Spike 1: osrlib in Pyodide.** It plays the Barrow through a battle, save and load, live on github.io. Decision: LocalEngine.
- ✅ The `Engine` interface and `LocalEngine`.
- ✅ Licences: the OGL ships with the build; Dungeon Craft is GPL-2.0 and used as a reference only.
- ✅ **Spike 2: 3D view in SVG** (`bx/lab/view3d.html`). One grey-stone wallset is drawn two ways from the same camera on a 9×7 test map in osrlib's edge format. Both have torchlight falloff with flicker and animated steps, turns and bumps. The benchmark played the same 24-move walk with each renderer alone, on a 120 Hz display in Chromium on macOS:

  | Renderer | fps | p95 frame | Frames > 20 ms | Our code per frame |
  |---|---|---|---|---|
  | A · pure SVG (projected polygons) | 118 | 9 ms | 2 / 737 | 1.7 ms |
  | B · CSS 3D (textured elements) | 82–84 | 25 ms | 54–64 / ~525 | 0.1–0.4 ms |

  B's stutter is the browser redrawing about 150 SVG-textured 3D elements. It stayed the same with opacity-only lighting and without the tint blend layer, so our code can't fix it.
  **Decision: renderer A (pure SVG).** It is smooth, deterministic, and has headroom (1.7 ms of an 8.3 ms frame). B currently looks richer, with rounded stones and bevel highlights, so that richness moves into A's art: rounded stone paths, bevels, and less washout close to the torch.
- ✅ Generate TS types from osrlib's pydantic models (§2.5): 366 types, checked against live engine output.
- **Checkpoint:** ✅ the 3D view test page renders, and the engine code uses the generated types. Phase 0 is done.

### Phase 1: Engine core, playable as text ✅
- ✅ The engine is **bxapi itself**, in the browser (§2.1), instead of a `bxcore` shim: sessions, commands, view, preview, saves, characters, adventures, rules, generate and dice all come from bxapi, with data in IndexedDB.
- ✅ A debug console at `/bx/`: the legal commands, a form for each command built from its JSON Schema (with suggestions from the player view), the player and referee views, the event log, the message log, and saves (save, restore, delete; export and import for the referee). A scripted Barrow steps or plays the adventure through the same commands.
- ✅ Conformance tests: all 188 of bxapi's recorded exchanges give the same results in LocalTransport as in real bxapi.
- **Checkpoint:** ✅ the Barrow plays to the end (victory) in the debug console, and saves and loads work, including across a reload.

### Phase 2: The UA-style screen and exploration ✅
- ✅ The game moves to `/bx/`, with a title screen: continue, load a save, pick an adventure, tick up to six characters in marching order, or create a sample party. The debug console moves to `/bx/debug/`.
- ✅ The main layout follows UA: a 3D viewport, a party roster (name, AC, HP, conditions), a status panel (time, light, torches, food), a scrolling text window and a bottom menu bar (Move, Area, Cast, View, Encamp, Search, Look). It is a responsive modern layout with rounded panels, not fixed 320×200 frames.
- ✅ First-person movement and turning (arrows or WASD) send `move_party` and `turn_party`, and walking into a closed door tries to open it. Doors show as open, stuck, locked, wedged or held, in 3D and on the map. The player view doesn't keep stuck or locked, so BX learns them from refusals and door events and keeps them per session in localStorage.
- ✅ Overhead **Area view** drawn from `explored`: cells, rooms, edges and doors, known traps, features, stairs, the entrance and the party.
- ✅ Action menus driven by rejections: listen, search (three kinds per member), pick lock, force door, wedge, inspect, remove trap, take treasure, rest, light, prepare and cast. Buttons are greyed out with the reason. osrlib formats only event messages, so BX has its own wording for refusal codes (`src/game/words.ts`) and rewrites session ids into names.
- ✅ Light (torch, magic, daylight, darkness) drives the 3D view's falloff; time of day, torches and food are in the status panel. Wandering encounters (including interrupted rests) and the encounter-start screen: surprise, distance, bearing, and fight, parley, evade, evade dropping treasure or food, wait and turn undead. Battle was a one-button stand-in until Phase 4.
- ✅ A test adventure, *The Chapel Under the Hill*, installed on first boot (later retired: BX now ships only the Sunstone, and the title screen hides bxapi's built-in Barrow): the Barrow has no doors, so the Chapel has a normal, a stuck, a locked and a secret door, a room trap, a trapped coffer and giant rats.
- **Checkpoint:** ✅ the Barrow plays to victory in the UA shell (battle, the idol from Look → Take, back to town), with save and load from the title screen. In the Chapel, forcing the stuck door, the room trap, searching (finding the secret door), picking a lock, the trapped coffer, the rats, resting, preparing a spell and evading a wandering encounter all work, with placeholder art.

### Phase 3: Party, characters and town ✅
- ✅ Character creation (title → New character): roll 3d6 through bxapi's ability roll, choose a class the scores allow (the others greyed with their requirements), trade ability points under the class's adjustment limits with each refusal's reason, then alignment, name, portrait and combat icon, and a first spell for spell-book classes. Every number comes from bxapi's preview. Portraits and icons are BX's own SVG (`src/game/looks.ts`), kept in localStorage beside the engine's characters.
- ✅ The party has **at most 6 members**, NPCs included. BX's host lowers bxapi's own limit (`MAX_PARTY_SIZE`, 20) to 6, so a 7th member gets bxapi's own 422 `party_invalid`, at session creation and on `add_member` alike. (Since hirelings phase 2, `add_member` allows 9: see decision 3 in section 6.) The conformance test runs bxapi's 20. The editor's cap on the party size an adventure asks for comes with the editor (Phase 7).
- ✅ Character sheet (View): abilities, fighting values, saving throws, thief skills, languages, XP, load against the encumbrance limit, the inventory with equip, unequip, give and drop, gold to give, and the spell book with learnable spells. Unidentified items keep the view's masked names ("a potion"). Dropped piles show in Look with Pick up; the Party panel takes the things of a member who can't act.
- ✅ Town screens from `town_services`: Shop (the equipment catalog, Buy and Buy & equip), Temple (healing at the town's prices, only the services that would help), treasure buyers (sell gems and jewellery) with a money changer (coins into the fewest coins: every coin weighs the same), Tavern (quests and the journal, for show), Inn (sleep or rest a day), and travel to the dungeon, greyed with the names of anyone too loaded down to move.
- ✅ Party management: marching order, ranks (`set_party_columns`, with its refusals), and saved parties on the title screen.
- ✅ **Sample parties and premades** (added since): "Create a sample party" picks six classes from drop-downs and fills each place from a pool of premade characters, kept in `bx.game.samplepicks`. Each premade also comes at levels 2 to 6 with gear, magic items and spells for its level, and a **Level Up** button on its slot switches it to the next level.
- **Checkpoint:** ✅ a full loop in the Chapel: created two characters, equipped them in the shop, delved and fought the rats, took the treasure, returned, healed at the temple, sold the jewellery, changed the coins so the party could move again, and delved again.

### Phase 4: Combat ✅
*This was the abstract battle on the rank board. Battles moved to the tactical grid (Phase 13), and the board was removed on 2026-12-11 (§2.4).*
- ✅ Combat screen (§2.4, `src/game/battle.ts`): an SVG board over the viewport with the party's ranks at the bottom (front rank ringed, HP bars, the dead crossed out), the party line, and each monster group placed by its distance from the line, with its label, count and distance. Helpless monsters show asleep. Clicking a group aims the acting member at it.
- ✅ Orders for each declarer: attack with each weapon (and close in and attack), throw oil or holy water (`use_item` at a group), back-stab once the thief is hidden, cast each memorized spell by usage (a group, single targets, or missiles spread over a group from `mode_missile_counts`), turn undead, use a magic item, wake a sleeping member, hide, close in on a group, fighting withdrawal, retreat and hold. Every choice goes through `preview_battle_round` with candidates for the acting member, so each target button is greyed with its refusal and each member's tab shows what's wrong. Defaults (attack, close and attack, shoot, close in, hold) fall back until the preview accepts one, so a round can be fought with one click. Battle refusal codes have their own wording.
- ✅ Round playback from the round's events: round and initiative banners, lunges and missiles, misses and hit flashes, floating damage and healing, spell bursts and bolts, saving throws, conditions, deaths, turning, morale, flight and escape, rank and distance changes. The log, the roster and the board's HP bars keep pace with the playback; clicking the board skips to the end.
- ✅ After a battle: a summary of XP and levels when awarded, what the fallen left (grouped), and `monster_revealed`. A wiped party gets its own game-over screen naming the fallen.
- **Checkpoint:** ✅ the Barrow's goblins (Sleep from an elf, then the dwarf and fighter finishing them) and its level-2 wandering rivals (an NPC adventurer party, spawned by the referee because the 1-in-6 check didn't come up) played with animation, plus skeletons for turn undead and holy water, ending in a party wipe. Options were checked for all 7 classes: fighter, dwarf, elf, halfling (sling), thief (bow, hide, back-stab), cleric (turn undead, oil, holy water) and magic-user (Magic Missile, thrown dagger). Waking a sleeper is offered but wasn't exercised: nothing put a member to sleep. The halfling's hide isn't offered because osrlib's `can_hide` doesn't list halflings in a dungeon.

### Phase 5: Art production I (core kit) ✅
- ✅ UI chrome: Cinzel (titles and headings) and Nunito (interface and reading text) as bundled OFL web fonts; an SVG compass in the viewport header that turns with the party; SVG cursors (pointer, a hand for things to click, a sword for targeting); an illustrated title banner (a torchlit arch with animated flames). The panels and buttons were already rounded.
- ✅ Wallsets (`src/view3d/wallset.ts`, drawn by `svg-view.ts`): grey stone, red dungeon (brick), wood (planks between beams, board floors) and cave rock (irregular stones), plus forest (trunks and leaves on grass) and town (half-timbered fronts with windows on cobbles) for outdoor levels, which have no ceiling and show the sky. Every set draws doors (open, locked, wedged, held); arches stand on open edges between areas; stairs up and down are drawn in their cells; underground sets put torches in sconces (with flickering flames that light the walls around them) and niches (with a skull or a candle) on some walls. Until the module sidecar can name one (Phase 6), the set follows the level: `open_sky` is forest, `daylight` is town, and underground levels cycle grey, red, cave, wood by depth.
- ✅ Backdrops (`src/art/backdrops.ts`): a sky for every hour (colours, sun or moon, stars at night) behind outdoor levels, with distance fading into the horizon colour; the town scene under that sky (lit windows at night); combat backgrounds for the board (dungeon flagstones, or open ground when the level is under the sky).
- ✅ PCs (`src/art/pcs.ts`): portraits and round combat icons for the 7 classes, male and female, with class outfits and emblems. Creation has a face toggle; the roster, sheet, pick list and battle tokens use them.
- ✅ Monsters (`src/art/monsters.ts`): the parametric builder (11 body plans and a spec of parts) and 68 families covering the B/X dungeon tables for levels 1 to 3, with a keyword fallback for anything else. Each family has an icon (battle tokens), a sprite (the 3D view, scaled by size and turned when fleeing) and a smallpic (the encounter panel).
- ✅ Items (`src/art/items.ts`): every weapon, armour, gear and ammunition item in the catalog, treasure (coins, gems, jewellery, the idol) and a generic magic set (potion, scroll, ring, wand, rod, staff, amulet, wondrous item) coloured per item. Shown in the inventory, the shop and on treasure caches.
- ✅ Spell FX (`src/art/fx.ts`): a kind and colour for each level 1 to 3 cleric and magic-user spell, with a cast flare, a projectile for spells that travel, and an impact; battle playback animates them.
- ✅ The manifest (`src/art/manifest.ts`, written to `public/art/manifest.json` and served at `/bx/art/manifest.json`) lists 375 assets with id, category, size, author and source. `test/art.test.ts` keeps the file in step (`UPDATE_ART=1 npm test` rewrites it) and draws every asset. The gallery at `/bx/lab/art.html` shows them all.
- **Checkpoint:** ✅ the Barrow played in the browser with no placeholders: the title banner, the town scene, the shop's item icons, the grey stone level with a lit torch (wall torches, a niche, the guard room's arch, stairs), the goblins as sprites and a smallpic, and the battle board with its floor and portrait tokens. Not seen in play: the red dungeon on level 2 and the adventurers there, the outdoor sets (the Barrow has no `open_sky` level) and spell FX (nobody had a spell memorized); the gallery shows them all.

### Phase 6: Module format and scripted events ✅
- ✅ The sidecar schema (`src/module/sidecar.ts`): title, start text, per-level wallsets, NPCs with portraits, and events. `validateSidecar` checks the sidecar against the osrlib document and the engine's catalogs: dungeons, levels, areas and cells, NPCs, chain targets, duplicate ids, items and monsters, quests and objectives, the referee commands an event may send, abilities and wallsets. It warns about flags that are read but that nothing sets.
- ✅ The event runtime (`src/module/runtime.ts`, §2.3). Triggers: a new game, arriving in town, entering an area or cell, a flag changing, and action buttons in town or an area. Steps: text with a picture, NPC lines, question trees with conditional choices, typed answers, Who Tries (pick a member and roll an ability check), Random, if/else, Chain, flags, counters, journal entries with a speaker, and referee commands with `@party`, `@first` and `@chosen` targets. All of its state is osrlib flags sent as the referee, including which events have fired, so saves keep it, and the adventure's own triggers and quests react to it. Dice are rolled through `roll_dice` on the record. Events wait while an encounter or battle is on, and a chain that loops is stopped after 500 steps.
- ✅ The play screen shows events as dialog pages over the viewport, with portraits, monster and item pictures, a text box for answers and a member picker. A module's actions are buttons in town and in areas. The Journal panel (J) lists quests with their objectives and the journal with speakers; the quests are native osrlib quests with their narratives.
- ✅ `.bxmod` files (`src/module/bxmod.ts`) bundle the adventure document and its sidecar. The title screen imports a module: it is validated by osrlib and by the sidecar validator, and errors and warnings are listed. It also exports the chosen adventure as a `.bxmod`. A plain osrlib adventure document imports too, with the default presentation. Sidecars live in localStorage by adventure name, and the bundled ones always win.
- **Checkpoint:** ✅ *The Bell of Greyfen* (`src/game/adventures/greyfen.bxmod.json`) installs on first boot. It has a reeve and a hermit with question trees that set flags, a password answer, a mood flag that changes later dialog, a Who Tries on Strength to force a grate and on Charisma to haggle, a Random event at the mere, and a quest chain: *The Hermit's Bell* starts from a dialog flag, and its reward flag starts *The Drowned Choir*, which ends the adventure. `test/module.test.ts` validates the module, checks that the validator catches broken references, and plays the module to victory in Node with a scripted player using the player's client, as the browser does. It then restores a mid-game save and checks that nothing fires twice. In the browser, the start text, the reeve's dialog, the journal entry with its speaker, area text, the action buttons and a Who Tries with its damage were checked by hand.
- Not done: the bigpic is the small picture beside the text, not a full-screen picture; no sound. Events triggered by a flag that a battle sets fire once the battle ends.

### Phase 7: Editor I, maps and keys ✅
- ✅ The editor is at `/bx/edit/` (`src/editor/`), linked from the title screen. **Module manager:** new (blank, or a copy of any installed adventure), open, import a `.bxmod` or plain osrlib document, export a `.bxmod`, and delete. Projects autosave to IndexedDB (`bx-editor`), with undo and redo (Ctrl+Z, Ctrl+Shift+Z). **Global settings:** name, description, hooks, the party spec (levels, and size capped at 6), start hour, dawn and dusk, the town's name and description, BX's subtitle, credits and opening text, and osrlib's ruleset options. The ruleset is stored in the sidecar, because osrlib takes it per session, and the game sends it when a game starts.
- ✅ **Level editor** (`grid.ts`, `model.ts`). An SVG grid with tools: Select, Room (drag a rectangle), Area (paint cells into an area; Shift removes them), Passage (drag from cell to cell), Wall, Door, Secret, Locked, Stuck, Rock, Entrance, Stairs (to the next level down, which is made if needed, with stairs back up), and Feature. Each tool has a hotkey. The edge tools paint the edge nearest the pointer. Each level has a wallset (from the art kit, stored in the sidecar), light, size, name, description and referee notes. Wandering monsters can use osrlib's table for the level, or the level's own table, started from a copy of osrlib's and edited row by row with a monster picker.
- ✅ **Keying panels** for the selected cell:
  - areas: read-aloud text, referee notes and cells;
  - encounters: monsters from the catalog or the adventure, count dice or a fixed count, reaction, awareness, lair, hoard, carried treasure and distance;
  - traps: trigger, who they affect, chance, damage, fall, save, poison and kill;
  - treasure: osrlib treasure-type letters (rolled), plus caches and features with coins, catalog items, hidden, guarded and their own trap;
  - doors: kind, locked, stuck, starts open and key item;
  - transitions: kind, target and facing, with a jump to the other end.
- ✅ **Live validation.** After each edit, `validate_adventure` and the sidecar validator run. Errors and unknown fields are listed, flagged on the map, and "Go to" jumps to the cell. Most errors come with a field location. osrlib reports some content errors only as text (for example, "feature 'cache' sets guarded=False…"), and BX finds the level and the area or feature they name.
- ✅ **Test play** from the selected cell, or from town. The editor installs the module (replacing an earlier copy), takes the game's ticked party (or makes a sample party), starts a session with the module's ruleset, sends `place_party` as the referee, and opens the game.
- ✅ **Generator.** It lays out the current level with `generate_level` (at least 12×12, at most one room per 36 cells), keeping the level's name, light and wandering settings, and selects the stairs down that osrlib suggests. `generate_stocked_level` stocks the rooms. Both can then be edited by hand.
  - ✅ **The Sunstone redrawn the same way:** its three levels are now rooms in rock joined by passages. `draw()` in `sunstone-source.ts` refuses a map where rooms touch or a passage runs along a room without a link. BX overwrites an installed bundled adventure when the shipped copy changes, so players get the new maps.
  - ✅ **Rooms and passages** (added since, the default; `src/editor/layout.ts`): osrlib's "accretion" layout builds each room against the walls of the floor laid so far, so rooms and corridors often share a wall with no thickness (a sample 30×30 level had 11). BX's own layout sets rooms in solid rock at least two cells apart and joins them with passages: a tree of nearest links so every room is reached, a few loops (doors there can be locked or secret), hidden rooms behind one secret door (one per twelve rooms, as osrlib does), and a passage in from a side of the map on a top level. A passage never runs beside a room; it meets one only at a door. Rooms are numbered by distance from the way in, and the passage farthest from it is suggested for the stairs down. The Generate panel's Layout choice keeps osrlib's layout too. `test/layout.test.ts` checks 250 levels of five sizes for walls between floor cells (none), that every room can be reached, and that osrlib validates and stocks them.
- **Checkpoint:** ✅ A 2-level dungeon was built from scratch in the browser editor with mouse strokes: a room with Room, a passage with Passage, a door, the entrance, stairs (which made level 2), an encounter and a treasure cache from the panel, and a room and passage on level 2. Validation came back clean. Test play from 1,3 on level 2 put the party there. It walked to the stairs, climbed to level 1, fought the keyed giant rat to victory, took the cache, opened the door, reached the entrance and travelled to town. A third level was generated and stocked, and stayed valid. `test/editor.test.ts` covers the model:
  - builds the same kind of dungeon from scratch and validates it with osrlib;
  - plays in, through the door, into the encounter;
  - places the party and takes the stairs down and up;
  - loads a generated level and checks it is still valid;
  - checks how `guarded` is handled and that text errors are located;
  - checks that the player may start a game with a module's ruleset.
- Not done: per-edge wallsets and styles. osrlib's edges carry no style, and the sidecar has a wallset per level only. Moving or deleting stairs at one end leaves the other end as it is. Town services, healing prices and rumours belong to Phase 8.

### Phase 8: Editor II, events, town and databases ✅
- ✅ **Event editor** (`src/editor/events.ts`, the Events & people page). Events are placed from the map's cell panel: on the cell, on entering its area, or as a button in the area. The map marks cells that have events (✦). An event can also start in town, at the start of a game, or when a flag is set. Each event has conditions, a chance in six, and a repeatable option. **Steps are drawn as a tree of nodes.** A question's choices, a password's answers, Who Tries and Chance results, and If/Else are branches, each with its own steps. Nodes can be folded, moved, copied and deleted. Step types: Text, NPC says, Question (with choices that show only when their conditions hold), Password, Who tries, Chance, If flags, Chain (with "Chained from" back links), Set flag, Add to flag, Journal, Referee command and End. Pictures and NPC portraits preview as the game draws them (`src/game/pictures.ts` is shared by both). The **cast** is on the same page: NPCs with a person portrait (class, sex, hair, skin, hair and garb colours), a monster's picture, or an imported SVG.
- ✅ **osrlib's own triggers and quests** (`quests.ts`, the Quests & triggers page). Each has forms for:
  - the `when` pattern: area, level, dungeon or town entered, item acquired, monster defeated, flag set, dawn or dusk;
  - conditions: flag equals, flag at least, has item (optionally used up), time of day, with "not";
  - consequences and rewards, through a shared referee-command form (`commands.ts`) with member, item, monster, quest, coin and place pickers, and JSON for anything else;
  - quest activation, objectives (hidden, with a reveal clause), all/any completion, "ends the adventure", and narrative.
  The narrative fields are the ones osrlib reads, labelled with who sees them. A trigger's `fired` line is the referee's alone, and players see its `journal` line.
- ✅ **Town editor** (`town.ts`): name, description and referee notes; the services BX's town opens (shop, temple, treasure buyers) and free-form ones; temple prices per healing service (blank for osrlib's standard price, 0 for unavailable); travel turns per dungeon; tavern rumours; and the town's events. **Rumours** are in the sidecar. The game's tavern has "Listen for rumours", which tells one at random, not repeating until all have been heard, and can set a flag through the referee. The rumour stays shown when the game redraws.
- ✅ **Databases** (`databases.ts`). Built-in monsters, equipment, spells and magic items can be searched and read (key stats). "Make a custom copy" bundles a copy into `payload.monsters`, `items` or `spells`, with every field osrlib needs. A custom monster is its own family, so the module can choose how it's drawn. Its form edits the fields authors change most: names (renaming updates the names players read), AC, hit dice, morale, XP, movement, number appearing, cost, weight, damage, spell list, level, duration and range. A JSON box edits the whole template, and the checker reports what osrlib refuses. osrlib can't bundle magic items, so those stay read-only.
- ✅ **Art** (`art.ts`, `src/art/registry.ts`, `src/art/sanitize.ts`):
  - the manifest's drawings, by category;
  - imported SVGs, kept in the sidecar's `svgs`, with rename (references follow), delete (uses are listed) and the places each is used;
  - the module's art choices, in the sidecar's `art`: a monster family drawn as another family or an imported picture, an item drawn as another drawing or a picture, and a picture per area, shown in the scene panel while the party is in it.
  The game hands these to the monster and item drawers when a game opens, so icons, smallpics, 3D sprites and item icons all follow them. Per-level art is the wallset (Phase 7). **The sanitizer** works from an allowlist, on the text, with no DOM:
  - it keeps SVG drawing elements and presentation attributes;
  - it drops scripts, `foreignObject`, HTML, `on*` handlers, `<a>`, `<image>`, outside `href`s and `url()`s, `javascript:` and `data:` values, `@import` and CSS `expression()`, comments, doctypes and processing instructions;
  - it prefixes ids so pictures can't clash, and caps a picture at 200 KB.
  Imports are cleaned, and the game cleans a module's pictures again when it opens one, since a `.bxmod` file could carry anything. The sidecar validator checks every picture reference.
- ✅ **osr-editor and bxapi.** BX keeps the adventure as osrlib's own stamped `adventure.json` and adds nothing to it. Everything BX-only is in the sidecar. "Export adventure.json" saves the document alone for osr-editor or bxapi; "Export .bxmod" keeps the sidecar too. Import reads either. `test/checkpoint.test.ts` uploads the checkpoint module to bxapi, downloads it with `get_adventure_document`, and gets the same payload back field for field, with no unknown fields. The download validates again and packs into a `.bxmod` unchanged. **osr-editor itself was not run.** It's a Python 3.14 desktop app that isn't installed here, so compatibility rests on the shared document format and bxapi's round trip, not on opening the file in osr-editor.
- **Checkpoint:** ✅ *The Sunken Shrine*, a short adventure in the shape of a UA module. It was built with the functions and data the editor's panels use: the model functions, `customCopy`, and the sidecar fields the Events, Town and Art pages write. It has:
  - a town with services, temple prices, two turns of travel and two rumours (one sets a flag);
  - an abbess whose dialog opens a choice only if you've heard that rumour, and whose answer starts an osrlib quest;
  - a nave with an osrlib trigger, a ghost with an imported SVG portrait, and a password that unlocks a door through `set_door_state`;
  - a crypt down the stairs with a custom monster;
  - a Who Tries that awards XP;
  - an osrlib trigger that gives the custom reliquary when the guardian falls;
  - a quest that ends the adventure when the reliquary reaches town;
  - a custom spell, and module art for the guardian, the reliquary and two areas.
  It validates against osrlib and the sidecar checker, round-trips as above, and plays to victory in Node. In the browser, each new page was used with the mouse: an event placed on an area from the map, an NPC, a question with branches and an "NPC says" and a Chance inside them, a quest and a trigger, a rumour, a custom copy of a gnoll, and an SVG imported with a script in it, which was removed, then assigned to the custom monster. The text was then filled in with the editor's own `change()` from the page. Test play showed the temple, the rumour (which set its flag and completed a quest objective), the event's imported picture, the NPC's portrait and question, the chosen branch, and the area's picture. The whole Sunken Shrine was not clicked together by hand.
- Not done:
  - Deleting a custom monster or item, or an NPC, warns with how many times it's named but doesn't fix the references (the checker reports them). Custom entries keep the id they're made with.
  - Spells have no per-spell art; they're drawn by their effect.
  - The step tree is an indented tree, not a free-form node graph.
  - The game remembers which rumours a party has heard only until the page reloads.

### Phase 9: Art production II (dungeon levels 1 to 3) ✅
The art phases now follow the dungeon levels: Phase 9 finishes the art for levels 1 to 3, Phase 10 does levels 4 to 6, and Phase 12 does levels 7 and up.
- ✅ Monsters (`src/art/monsters.ts`): every family on osrlib's encounter tables for levels 1 to 3 has a figure of its own. Gecko, draco and black widow had been drawn under other names and fell back to guessed figures, and now match osrlib's ids. 14 families that modules often place on these levels but the tables don't roll also got figures: normal rat, giant ferret, giant toad, normal and giant bats, giant centipede, giant leech, cave locust, insect swarm, yellow mould, shrieker, normal human, merchant and brigand. That makes 81 families, with new body kinds (toad, ferret, bat, centipede, leech, locust, swarm, mould and a giant mushroom). Humanoid families also get a head-and-shoulders **monster portrait** (44 of them), used when an NPC is drawn as a monster.
- ✅ NPC portraits (`src/art/npcs.ts`): 24 presets for townsfolk and dungeon folk: innkeeper, barmaid, priest, priestess, acolyte, guard, captain, merchant, smith, sage, hedge witch, farmer, lord, lady, beggar, fence, hermit, minstrel, dwarf smith, elf scout, halfling cook, prisoner, lost adventurer and cult leader. The PC bust gained three NPC outfits (commoner, noble, priest) and 17 extras (hats, mitre, crown, veil, beards, eyepatch, scar, spectacles, apron, pipe and more). A sidecar NPC can name one (`portrait: { preset, skin?, hair?, garb? }`), the validator checks the name, and the editor's NPC panel has "a townsperson" with a picker and colours.
- ✅ Magic item icons (`src/art/items.ts`, `src/art/emblems.ts`): a set of 52 emblems, and a look per magic item built from them: every potion (a coloured liquid and a labelled emblem), scroll (a seal, a spell level, or a numbered treasure map), ring, wand, staff and the rod, every magic weapon and armour (its weapon or armour with a +N badge and, for special swords, its power), cursed items marked in purple, and drawings of their own for the bag of holding, elven cloak and boots, rope of climbing, boots of levitation, gauntlets of ogre power, helm of reading, medallions of ESP, scarab and crystal ball. Items that differ only by bonus share a drawing, so the +2 and +3 versions came free. The game finds the look by template id or by shown name.
- ✅ Spell FX: every spell of levels 1 to 3 already had an effect. Each now has its own emblem on its icon too (`SPELL_EMBLEMS`), so spells of the same kind no longer look alike.
- ✅ Wallsets (`src/view3d/wallset.ts`), four new sets that modules can pick per level:
  - **temple:** pale dressed stone on a dark plinth, fluted pilasters, a gilt frieze and a chequered floor;
  - **sewer:** brick over a slimy waterline with drain grates, and walkways beside a channel of foul water;
  - **castle:** big squared blocks, hanging banners with a shield device, and large floor slabs;
  - **crypt:** rows of burial niches holding skulls, bones or sealed slabs, and grave slabs in the floor.

  To support them, wallsets gained `accent` and `liquid` colours, and floor blocks can now use a material of their own. The 3D lab takes `?wallset=<id>`.
- ✅ The gallery (`/bx/lab/art.html`) shows any asset large on a click. The manifest now lists 610 assets (it was 375).
- **Checkpoint:** ✅ `test/art-levels.test.ts` asks the engine for the level 1 to 3 encounter tables, the spell list and the magic item catalog. It checks that:
  - every monster family on those tables has its own figure (59 families, none guessed);
  - every spell of levels 1 to 3 has an effect and an emblem;
  - every magic item has a look except the 21 wondrous items listed for Phase 10;
  - the four wallsets lay out inside their walls;
  - every NPC preset draws and validates.

  In the browser:
  - the four wallsets were walked in the 3D lab;
  - a level was set to the crypt in the editor and test-played (lit by a torch);
  - an NPC was given the innkeeper preset in the editor;
  - the gallery was checked page by page.
- Not done:
  - **Monster quality:** the level 1 to 3 monsters are the parametric figures of Phase 5, not hand-tuned art.
  - **Unseen in play:** the NPC presets weren't seen in a dialog during play, only in the editor and the gallery.
  - **Disguised monsters:** no monster on these tables uses `appears_as`, so their apparent and revealed icons move to Phase 10.

### Phase 10: Art production III (dungeon levels 4 to 6) ✅
- ✅ Monsters (`src/art/monsters.ts`): the 25 new families of osrlib's level 4–5 and 6–7 encounter tables each have a figure of their own. That makes 106 families in all.
  - The builder gained:
    - **heads:** bull, owl, boar, cat, troll and mummy;
    - **garb:** mummy wrappings, and a ghost's shroud that trails off with no legs;
    - **bodies:** a heavy beast (cave bear; the gorgon as an iron-plated bull), a dragon (long neck, horns, raised wings) and a hydra (a fan of necks, five heads by default);
    - **new kinds:** spiny and eight-legged lizards (tuatara, basilisk), a burning salamander, the caecilia, a rhagodessa, a rust monster, a giant scorpion, a cockatrice and a black pudding;
    - **extras:** breath weapons (fire, frost, the gorgon's cloud), an afterimage for the blink dog and warp beast, and the warp beast's tentacles.
  - The humanoid newcomers (minotaur, troll, owl bear, wereboar, weretiger, mummy, wraith, spectre) get monster portraits (52 in all).
  - The guesser knows dragons, hydras, bears, bulls, scorpions and the rest, so a module's own monsters of these kinds look right too.
- ✅ Spell FX (`src/art/fx.ts`): every cleric spell of levels 4 and 5 and every magic-user spell of levels 4 to 6 has an effect and an emblem. That covers all of osrlib's 106 spells with 104 effects, since two spells are on both lists.
  - New effect kinds: cloud, wall, warp, earth, water, death, summoning and change.
  - 14 new emblems in `src/art/emblems.ts`, 66 in all.
- ✅ Magic items (`src/art/items.ts`): the 21 wondrous items left from Phase 9 have looks of their own, so every one of osrlib's 164 magic items has one.
  - New drawings: the bag of devouring (a bag with teeth), a broom, a displacer cloak with its double, the drums, the efreeti's brass bottle, the four elemental devices (censer, stone, brazier and bowl), the flying carpet, the girdle, the horn and the mirror.
  - The boots, helms and crystal balls with powers are told apart by colour and emblem. The cursed ones (the bag, the helm of alignment changing) are marked in purple.
- ✅ NPC presets (`src/art/npcs.ts`): ten more for an Expert party's dealings, 34 in all: knight, mercenary, wizard's apprentice, alchemist, necromancer, cultist, jailer, huntsman, dwarf lord and elf mage.
- ✅ Wallsets (`src/view3d/wallset.ts`), 12 in all:
  - **ice cave:** glassy blue rock, icicles along the top, streaks of frost, cracked ice underfoot;
  - **lava caves:** black rock split by glowing seams, basalt floors and channels of molten rock.
- ✅ Event scenes (`src/art/scenes.ts`): 13 framed pictures an event step can show (`pic: { scene }`) and an area can show on entering (`scene:<id>`):
  - tavern, shrine, dungeon gate, treasure hoard, dark altar, throne room, prison cell, campfire;
  - library, underground lake, chasm bridge, magic portal, graveyard.

  The validator checks the names, and the editor's picture pickers list the scenes.
- ✅ The manifest lists 798 assets (it was 610).
- **Checkpoint:** ✅ `test/art-levels.test.ts` now checks levels 1 to 6. It asks the engine for the encounter tables, the spell list and the magic item catalog, and checks that:
  - every family on the level 1–3 and 4–7 tables has a figure of its own, and each draws cleanly;
  - every spell of levels 1 to 6 has an effect and an emblem;
  - every magic item has a look;
  - the ice and lava sets, like the Phase 9 sets, lay out inside their walls, polygons included;
  - every scene draws, and the validator accepts a scene and rejects an unknown one.

  In the browser:
  - every new monster, item, spell icon and scene was checked in the gallery, and some were fixed (the gorgon's horns, the breath clouds, the salamander's glow);
  - the ice and lava sets were walked in the 3D lab;
  - the editor's picture picker offers the scenes.
- Not done:
  - **Monster quality:** the new monsters are parametric figures, not hand-tuned art.
  - **Unseen in play:** they weren't met in play, only in the gallery and the tests; they draw through the same sprite, icon and smallpic paths as the level 1–3 monsters.
  - **Disguised monsters:** osrlib's catalog has none (no monster sets `appears_as`), so there is no apparent icon to draw. The test adds an `appears_as` family to the families it checks, so one added later must be drawn.
  - **Automatic wallsets:** the default wallsets for levels without a sidecar choice still cycle grey, red, cave and wood; ice and lava are only used when a module picks them.

### Wall detail: Grey Stone first (in progress)
Detail for the walls, worked out on the Grey Stone set first, then carried to the other wallsets.
- ✅ **Wall looks** (`src/view3d/wall-looks.ts`): Grey Stone has eight, and each wall gets one at random when the level is drawn. The pick comes from a hash of the level and the edge, so it never changes.
  - The looks: coursed ashlar, great blocks, small stones, random rubble, banded courses, water-stained (drips, a damp foot, moss), cracked, and crumbling (fallen stones, rubble).
  - New looks go at the end of the list.
  - A module can pick a wall's look by hand (`levels[…].walls`, keyed by edge).
  - Grey Stone no longer places torches and niches at random.
- ✅ **Fixtures**, placed by hand on one side of a wall (`levels[…].fixtures`, keyed "x,y:dir"), never at random.
  - The library: alcove, empty torch sconce, lever, push stone, plaque, chains and manacles, drain grate.
  - Each fixture is a list of shapes in wall space, so new ones are data.
- ✅ **Door looks**: planks, heavy iron bands, studded, braced, iron plates, double doors and arched. Each door gets one at random; a module can pick one (`levels[…].doors`).
- ✅ **Editor:**
  - Walls can be selected; the wall panel sets the look and the fixture, and adds what the wall does.
  - "+ Switch" adds a repeatable button event that toggles a flag. "+ Hidden item" adds a one-time button event that gives an item.
  - These are BX action events on a wall side (`where: { dungeon, level, wall }`): the button shows when the party faces that wall, and they're edited like any event.
  - The door panel picks the door's look.
- ✅ **3D view in the editor**:
  - It sits top-left, above the adventure tree, on a level's map; the map's column is narrower to make room.
  - It shows the whole level as the game draws it and follows each edit as it's made.
  - An arrow on the map marks the camera's cell and facing.
  - Walk with the buttons or W A S D, anywhere on the map page. The arrow keys and X (turn around) also walk while the view has focus. "To selected cell" (G) moves the camera.
  - Tool keys moved to make room: Area is B, Wall is L, Door is O.
  - A click in the view selects what it lands on: a wall, a door, or a cell of floor (`src/view3d/pick.ts` traces the click through the grid).
  - On the map, a click near a wall selects the wall alone, from either side; a click anywhere else in the cell selects the cell.
  - Doors don't stop the camera.
- ✅ **Every wallset has eight wall looks**, picked at random the same way.
  - Each set keeps its old wall as its first look. The other seven vary its masonry (or boards, rock, trees, house fronts) and add wear and features of its own: soot, slime, roots, ore veins, frost, magma, ossuary bones, banners, shop signs, ivy.
  - No wallset places torches or niches at random any more. The fixture library does that by hand.
  - The art kit's "wall looks" section shows all 96.
- ✅ **Switches show their state**: a lever stands up when off and is pulled down when on; a push stone sits pressed in. The game reads the flag the editor's switch keeps (`switch.<dungeon>.<level>.<x>_<y>_<dir>`).
- ✅ **Steady torchlight**: no flicker.
- Next:
  - more fixtures (carvings, banners, a keyhole, a secret switch).

### Phase 11: Showcase campaign, polish and release
- ✅ **The Sunstone of Wickhollow**, a bundled showcase module (`src/game/adventures/sunstone-source.ts`, built into `sunstone.bxmod.json` by `test/sunstone.test.ts`; run it with `UPDATE_MODULE=1` after changing the source). A village with four people to talk to and six rumours, and a three-level dungeon with a wallset per level: the goblin-held cellars of Greymantle Keep (castle), the Kel Durran silver mine (cave) and the Hollow Temple (temple), where the ogre Gorrash guards the Sunstone. Monsters are placed as lairs, with mixed groups (wolves with their goblin keeper, cultists with their leader, the ogre with skeleton guards) and a wandering table per level drawn from the same inhabitants. Treasure is placed by hand, so the test can check that each level's haul gives a party of six a level (2,000, 2,000 and 4,000 XP each). It has keys (brass, silver, bone), a lever that raises a portcullis, a password gate with two ways to learn the word, a push stone that opens a secret treasury, secret doors, hidden caches, trapped chests, a pit, a pendulum, a cart, choking fumes and a chute from the mine into the temple's midden. Four quests: the Sunstone (which ends the adventure), the thieves' trail, the miller's boy and a dwarf's hammer.
- ✅ **The Iron Teeth of Blackspur**, a second bundled module (`src/game/adventures/blackspur-source.ts`, built into `blackspur.bxmod.json` by `test/blackspur.test.ts`, with `UPDATE_MODULE=1`). It's one level for six first-level characters.
- ✅ **The Six Wardstones of Brackenford**, a third bundled module (`src/game/adventures/wardstones-source.ts`, built into `wardstones.bxmod.json` by `test/wardstones.test.ts`, with `UPDATE_MODULE=1`): a campaign of six one-level dungeons played in turn out of one town, from first level to seventh. Each dungeon is a lair for one of the cult's keepers of a stolen wardstone (the Undercroft's kobolds under the town, the Thornwood's gnolls and witch, the Barrow of Aldermere's dead, the Rimefang Caves' dragon, Castle Varnholt's traitor knight, and the Ash-Seer in the Ember Deep), with a sewer, forest, crypt, ice, castle and lava wallset each and a set piece for every room. Bringing a stone home sets it in the Wardring: a ceremony, the stone taken from whoever carries it (the events' new `@holder`), and the next dungeon opened. The sidecar's new `dungeons` gates list each dungeon's chapter, when it opens and when it's done, and the town screen shows them as a quest track (done, open, or sealed with a hint). The town's people say new things after every stone and give gifts along the way. The test checks that each dungeon's treasure, monsters and quests give every member a fighter's next level, and exactly one, and plays the chain from the first stone to the last. It also fights every keyed encounter on its set piece with Quick, by six characters of the level they'd have reached: every room is won each time, and every keeper's lair at least half the time. Those battles found three faults in Quick, now fixed: it swung a plain weapon with an enchanted one in hand, sent a move that changed nothing for ever, and never looked for a foe standing past the party's light.
- ✅ **The Road to Mount Cinder**, the whole country on one hex map, with the seven other modules in it (`src/game/adventures/cinder/`, built into `cinder.bxmod.json` by `test/cinder.test.ts`, with `UPDATE_MODULE=1`). Its islands are reached by ship. See WILDERNESS-PLAN W7 and W8.
- ✅ **The Day the Lake Went Out**, a hex map to explore for six characters, from third level to seventh (`src/game/adventures/lake/`, built into `lake.bxmod.json` by `test/lake.test.ts`, with `UPDATE_MODULE=1`). A lake has drained overnight, and the deeper the party goes into its bed the worse it gets: four depths for levels 3, 4, 5 and 6, three towns, twelve dungeons and three endings.
  - **Order:** each of the first three depths hides three brass leaves in three dungeons, and any two can be read. Dungeons are off the map until somebody, or some place, points to them. Then come two wheels, and what's under the plug.
  - **Levels:** each of the four readings teaches every class the whole way to its next level, and the nth one read teaches the nth step, since osrlib gives nobody two levels at once. Hoards are cut to a quarter, so that a party that finds everything is never more than a level ahead and still ends at seventh.
  - **Fights:** every guarded room was fought on Quick by six characters of its depth's lowest level, and the last rooms eight times each. Those were won 5 to 8 times in 8, the hardest being the finale at one level under what a party has by then. Four trolls in one room won every time, so there are three.
  - **The place:** a hobgoblin war-band holds a dwarven toll-hall above the Kingsroad, and its rooms are its war-camp:
    - goblin slaves at the gate watch, the war-wolves' kennel beside it;
    - the muster hall, with the mess and the rat-run larder off it;
    - the forge lit by caged fire beetles, the slave pens beyond it;
    - the shaman's shrine, where he has raised the hold's dwarven dead;
    - the warlord's hall, and the plunder vault behind it.
  - **The layout:** the way through is a spine from the gate to the vault, with short branches and a secret dwarven mint. The test checks the rooms form a tree with that spine.
  - **Treasure:** placed by hand so a party of six makes about 2,850 XP each with everything, and 2,500 (a magic-user's second level) without the secret mint and the hidden caches.
  - **Balance:** checked by fighting every encounter with six fresh first-level characters on Quick. Every room is won; Warlord Gharak's hall, on its own set piece, is won at least half the time (Quick never casts sleep).
  - **Quests:** two, the warlord's helm (which ends the adventure) and a captured caravan master.
- Still to do from the original showcase plan: an outdoor approach (`open_sky`) between the village and the dungeon.
- Sound: synthesized WebAudio effects modelled on the Dungeon Craft sound categories (step, bump, hit, miss, cast, death).
- Settings: key rebinding, text speed, an option to show dice detail, and accessibility (scaling, high contrast, screen-reader text log).
- Responsive layout with touch controls.
- ✅ **Performance** (2026-12-11):
  - **Loading bar** (`src/engine/boot-bar.ts`): the title screen, the editor and the debug console draw at once and show the engine's progress while it loads: "Downloading the rules engine… 6.1 of 16.9 MB", then each step after (saved games, pydantic, unpacking, starting osrlib and bxapi). The worker counts the bytes of every engine file as it arrives, Pyodide's own fetches included, against the sizes `npm run vendor` writes into `engine/manifest.json`. The wheels now download while Python starts.
  - **Service worker** (`src/sw.ts`, built as `bx/sw.js`; `tools/sw-plugin.mjs` writes each build's file list into it): pages and files that keep their names are fetched fresh first and fall back to the cache; hashed assets and the engine's files come from the cache first. The engine has a cache of its own, named for the engine, so a build that keeps the engine keeps it. It's registered only after the engine boots, so on a first visit its copies come from the HTTP cache rather than a second download. Pyodide's folder is now named for its version (`engine/pyodide-314.0.8/`), so a cache can never mix two versions' runtime files. Checked: with the server stopped, BX opened, listed the Sunstone and booted the engine from the cache.
  - **Sprite sheet** (`src/art/sprites.ts`): repeated art (battlefield figures and tokens, the battle board's tokens, monsters in the 3D view, item icons on the character sheet, the party's icons in events) is drawn once as a `<symbol>` in a hidden sheet and placed with `<use>`. Each symbol gets its own ids, which also fixes two characters of one class sharing gradient ids (and so colours). The art drawers are unchanged, so the art kit and the manifest still get standalone SVG.
- RemoteEngine connection settings for a hosted bxapi.
- Documentation (player guide, editor guide, module format), the OGL page and credits.
- **Checkpoint:** v1.0 is public at `wir3frame.github.io/bx/`.

### Phase 12: Art production IV (dungeon levels 7 and up) ✅
- ✅ Monsters (`src/art/monsters.ts`): the last 102 of osrlib's 207 families have figures of their own, so all 233 monsters are drawn. New body plans: **fish** (sharks, whales, the narwhal and five giant fish), **cephalopod** (octopus and squid) and **biped** (tyrannosaurus). New kinds of the old ones:
  - hoofed beasts (riding, war, draft and wild horses, the mule, pegasus, unicorn, camel, deer for the herd animals, hippogriff, griffon and centaur) and heavy beasts (elephant, mastodon, rhinos, titanothere, boar, devil swine, triceratops, stegosaurus);
  - great cats (tiger, panther, sabre-tooth), and the chimera and manticore built on them; black, grizzly and polar bears;
  - crocodiles, the horned chameleon, the frost salamander, the rattler, the rock python and the lesser sea serpent; hawks and rocs, pteranodon and pterodactyl, the giant vampire bat;
  - the black, blue (a lightning breath), green, red, gold and sea dragons, the wyvern and the dragon turtle;
  - the giant crab, the three termites and the purple worm; whirlwind, flame and wave for the air, fire and water elementals.
- ✅ Humanoids: the hill, stone, frost, fire, cloud and storm giants and the cyclops (a one-eyed head); the treant (a bark face under a crown of leaves); the dryad; the nixie and merman (fish tails); the lesser djinni and efreeti (a column of smoke below the waist); the vampire (a high-collared cape); the werebear; the invisible stalker (a faint shimmer); the earth elemental and the amber, bone, bronze and wood golems; buccaneers, pirates, dervishes and nomads. 24 more monster portraits.
- ✅ Spells and items needed nothing more: osrlib's spell lists stop at 6th level, and every spell already had an effect and an emblem; every equipment item and all 164 magic items already had icons. The NPC presets and event scenes from Phases 9 and 10 stand as the set.
- **Checkpoint:** ✅ no monster, item or spell is left without art. `test/art-levels.test.ts` checks every family osrlib lists against a figure of its own, and that no spell is above 6th level.

### Phase 13: Tactical combat (T0–T5 ✅, T6–T7 to do)
Gold Box-style battles on osrlib's grid: an isometric battlefield, figures, a command bar and an aiming cursor, areas of effect, thrown flasks, and items on the floor. Planned and recorded in detail in [TACTICAL-PLAN.md](TACTICAL-PLAN.md), phases T0 to T7.
- ✅ **T0, the engine upgrade:** bxapi 0.15.0 and osrlib 2.25.0. All 223 recorded exchanges replay exactly; old games, saves and modules still load.
- ✅ **T1, the flat grid** (`src/game/tactical.ts`, `src/game/grid.ts`): the turn loop, paths from the preview, Quick, and the battle style in the editor's Rules options and on the title screen. The Sunstone fights on the grid.
- ✅ **T2, the isometric renderer** (`src/iso/`): every wallset's floors and walls in iso, lit by the party's light, with quarter turns, the cutaway, culling and a Map toggle back to the flat grid. The 128 × 128 worst case pans at 113 fps. The lab page is `bx/lab/iso.html`.
- ✅ **T3, figures and animation** (`src/art/figures.ts`, `src/game/playback.ts`): full-body figures built from what each character wears and wields, back views for every monster family, the field's rings, bars and condition marks, and playback of walking, lunges, missiles, hits, falls and a troll getting back up. The art kit has a combat-figures tab.
- ✅ **T4, the Gold Box UI:** the battle side panel (declarations, the magic list, the combatant card, the order), the Move, Attack, Magic and Leave modes, Hide, doors, Delay, Quick, Done, End round, Quick round, playback speed, and touch. Saving mid-round restores and plays on.
- ✅ **T5, areas, magic and flasks:** spells, wands, scrolls and flasks aimed with the area preview, played as flares, flights and bursts over the previewed squares; the order in which *sleep* and its kind take creatures; webs and burning oil on the field; dragon breath and gazes; conditions per monster, read back after a reload. The test module "The Proving Grounds" has a set piece for each.
- ✅ **Leftovers from T1–T5:** walking into the dark, the art kit's "iso ground" tab, stairs, caches and fixtures on the battlefield, burning oil's second die, and fixed test parties.
- **Found upstream:** items on the battlefield were requested as [mmacy/osrlib-python#770](https://github.com/mmacy/osrlib-python/issues/770). Bugs found while building were filed as [#772](https://github.com/mmacy/osrlib-python/issues/772) (unseen attackers in the dark), [#773](https://github.com/mmacy/osrlib-python/issues/773) (a paralysed party's battle never ends), [#774](https://github.com/mmacy/osrlib-python/issues/774) (paralysis stacks), [#775](https://github.com/mmacy/osrlib-python/issues/775) (cast events don't carry their area) and [#776](https://github.com/mmacy/osrlib-python/issues/776) (monster conditions per creature).
- **T6, items on the battlefield (path B ✅, path A to do):** drop, pick up, thrown weapons landing and recovered ammunition. The emulated version (path B) is built, opt-in and off by default: drop, pick up, thrown weapons landing, and gathering after a victory. The engine version (path A) still waits on #770, and recovered ammunition with it.
- **T7, the editor, set pieces and polish (set pieces ✅, the rest to do):** hand-made set-piece battlefields per keyed encounter are done: the format, the validator, play, the editor's section, and the Sunstone's Gorrash fight. The editor shows an iso preview of each set piece, and of each whole level in place of the map (Map / Iso preview; a click selects a cell; each set piece's room is drawn as its set piece lays it out). A set piece's things also stand in the 3D view, in the editor and while exploring; a cell with a large one (a pillar, altar, brazier, statue or table) is closed to the party, walled off in the copy of the adventure osrlib plays and reopened on export, unless it holds a door, a way out, stairs, the entrance, a treasure cache, something an event needs, or its closing would cut off another cell. Every room of Blackspur Hold has a set piece furnished for what it's for (the forge's hearth and anvil, the mess's cookfire and long tables, the larder's barrels and sacks, the barracks' mats, the kennel's straw), with barrels, crates, anvils, hearths, straw and sleeping mats added to the legend; Quick looks behind what hides a foe on a set piece, and the balance test fights every room on its own. The Sunstone's 33 other rooms are furnished the same way (giant mushrooms and cobwebs join the legend for the grotto and the web shaft), and its whole-adventure test fights every encounter on its set piece; Quick searches only while the party has light, since in the dark foes come to a party that waits. Still to do: sound hooks, reduced motion, high-contrast grid colours, and the battle chapters of the docs.
- **Checkpoint:** ✅ the Sunstone's dungeon, Gorrash included, can be fought on the grid. A test fights all 20 of its keyed encounters with a fourth-level party, and Gorrash's battle is saved mid-round, restored and fought on.

---

## 4. Dependency order and parallel work
- Phases **0 → 1 → 2 → 3 → 4** form the critical path: the engine, then exploration, then the party, then combat.
- **Art (5, 9, 10, 12)** can start once Spike 2 sets the slot geometry and the palette, and then runs alongside the other phases; from Phase 9 the art phases follow the dungeon levels (1–3, 4–6, 7 and up).
- **Module format (6)** must come before **Editor (7, 8)**. The level editor can start after Phase 2, because it reuses the map renderer.
- **Tactical combat (13)** came after Combat (4) and the art kit (5, 9, 10): it reuses the wallsets, the monster builder and the battle playback. T6 waits on upstream (osrlib-python#770); T7 needs the editor (7, 8) and feeds the sound and settings work in Phase 11.

## 5. Risks
| Risk | Mitigation |
|---|---|
| Pyodide cold start (about 17 MB; 4 s on github.io) | Done: the title screen shows a loading bar while it loads, and the service worker serves the engine from the browser's cache after the first visit |
| The committed build grows the repo by about 16 MB per engine upgrade | Upgrade Pyodide rarely, and only together with osrlib |
| bxapi and osrlib change quickly (v0.13 had a long changelog; 0.14 added a whole battle mode) | Pin bxapi and osrlib together, rerun the conformance replay and `npm run types` on every upgrade, and keep `schema_version` checks |
| Players expect UA's free-movement combat | Done: since osrlib 2.25 dungeon battles are fought on the grid (Phase 13). Outdoor battles still use the rank model |
| A scripted event needs a referee command osrlib lacks | Limit editor choices to commands that exist. Raise upstream issues |
| SVG art volume (233 monsters) | Parametric builder plus per-family art, with priority by tier |
| Licensing (OGL, OSE trademark, DC art) | Phase 0 audit, OGL page, original art only |

## 6. Decisions (2026-12-09)
1. **Engine hosting:** LocalEngine, with osrlib running in the browser through Pyodide.
2. **Build and deploy:** a committed build in `bx/`, built from `bx-src/`.
3. **Party size:** at most 6 members, NPCs included, because of UI space. BX enforces it on top of osrlib's limit of 20.
   - **Changed 2026-12-23:** 6 characters plus at most 3 hirelings for the whole party (9 members, three ranks of three). bxhost.py limits a new game to 6 and a party to 9. bxapi can't tell a hireling from a character as they join, so `src/game/company.ts` and `hiring.ts` keep the two counts, and a module's `add_member` event stops at 6 characters. Every set piece in the bundled adventures has room for all nine (test/nine.test.ts). In a two-square corridor some may start behind and file in. Hirelings don't travel on to the next adventure.
   - **Hiring Hall (2026-12-23, `src/game/hiring.ts`):** one notice for each trade, filled from the premades (not those in the party) at the characters' average level, up to 6. Healers start at level 2, because a level 1 cleric has no spells. Hirelings bring plain gear and no coins or magic, since the engine hands those to the party when they leave. The living character with the most Charisma employs them. The engine won't let a party back into a dungeon until its hirelings are settled, so setting out pays them first. New games turn off `retainer_adventure_checks`; games begun earlier get the same result by raising loyalty to 12 for the roll. A dead hireling can be raised at the temple or buried at the hall, and a buried one never returns to the board.
   - **Pay and loot (2026-12-23, `src/game/homecoming.ts`, `journey.ts`):** back in town, a summary shows the treasure, everyone's experience and each hireling's share, and offers to pay. The referee's `award_xp` adds what each character would have had with no hirelings, within the rule of one level an award. A module with `xp_award_timing: immediate` isn't made up. Travelling on to the next adventure pays the hirelings what they're owed, as far as the coin goes, and takes back the coins, valuables and magic they carry.
   - **Battle and exploring (2026-12-23, `tactical.ts`, `grid.ts`, `play.ts`):** hirelings take their own turns, as Quick plays them, once no character is left to act; a button in the battle bar hands their orders to the player (kept in `bx.game.hirelings`). A porter steps out of a foe's reach and strikes only when cornered or alone. Between rounds a hired healer with a cure prepared offers it when they or someone beside them is down to half their hit points, and Quick casts a declared cure on the worst hurt in reach. Members with nothing to declare share one line. A new hireling joins the marching order by class (fighters in front, porters behind, with a hired thief or healer last: when the field has no room for all nine, osrlib brings the last in line on late, beside the front rank). Picking locks and traps go to the best thief who may try, and the porter heads the Light list.
   - **Balance and editor (2026-12-23):** every set piece of the twelve bundled dungeons was fought on Quick on three seeds, by six characters and by the same six with a hired fighter, healer and thief (270 fights each). Hirelings raised wins from 264 to 268, cut characters lost per fight from 0.73 to 0.40 and hit points lost from 21% to 13%; 9% of the hirelings fell. They cost a fifth of the treasure, so the monsters were left as they are. A module can change the rules in its sidecar's `hirelings` (the editor's Town page): the most the party may hire (0 shuts the hall), the trades on the board, and how many levels below the characters they are.
4. **Outdoors:** `open_sky` levels.
   - **Changed 2026-12-28:** the user asked for a hex map of land and sea, planned in [WILDERNESS-PLAN.md](WILDERNESS-PLAN.md). `open_sky` levels stay for outdoor places walked on foot.
5. **Art style:** modern SVG (open palette, rounded shapes, lighting and effects), with UA's layout but not its VGA look.
6. **Dungeon Craft reference:** GaidamakUA/DungeonCraft, GPL-2.0, used for design reference only.
7. **Hirelings (2026-12-23):** ease of use over authenticity. They are osrlib retainers, hired in a town Hiring Hall at posted terms that are always accepted, and fight on Quick unless the player takes over. Skilled ones (fighter, cleric, thief) ask 1 gp a day per level and a half share of treasure; a porter (normal human) asks 5 sp a day and no share. No loyalty check after an adventure, but they can desert in peril. BX makes up the experience they cost the characters. Phases: 1 engine upgrade (✅), 2 party of nine (✅), 3 Hiring Hall (✅), 4 pay and loot (✅), 5 battle and exploring behaviour (✅), 6 balance and editor (✅).
