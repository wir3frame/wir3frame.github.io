# BX — Phased Build Plan

**BX** is a browser fantasy RPG engine and module editor, hosted at `wir3frame.github.io/bx/`.

- **Rules:** B/X, through bxapi and osrlib. BX never decides a rule itself.
- **Look and play:** modelled on SSI's *Forgotten Realms: Unlimited Adventures* (UA).
- **Editor:** modelled on Dungeon Craft.
- **Content:** characters, items and monsters from the Old-School Essentials SRD. osrlib already compiles this data under the OGL.
- **Art:** every asset is SVG.

---

## 1. What the research found

### bxapi (mmacy/bxapi, v0.13, osrlib 2.22)
- bxapi is a thin FastAPI server over **osrlib**, a pure-Python rules engine. osrlib's only dependency is pydantic, and its wheel is about 6 MB including its data. Design rule #1 in bxapi: *osrlib applies every rule*. bxapi adds auth, SQLite storage, locking and error handling around it.
- **The game loop is driven by the server.** The client reads `GET /sessions/{id}/commands` for the legal commands, sends `POST /commands?include=view`, and redraws from the returned **PlayerView** and **events**. The view lists the rejections for every per-member action (listen, pick lock, search, remove trap, wake, and others), so the UI can grey out a button and show the reason without asking the server first.
- **Map model:** levels are grids of cells with typed **edges** (walls and doors). They hold areas, features (treasure caches), transitions (stairs) and an entrance. The party has a `position` and a `facing`. This is the same grid-and-facing model as UA's first-person view.
- **Battle model:** osrlib's battles are *not* a free-movement tactical grid. They use ranks, a party line, `advance_feet` and `distance_feet`, front ranks, and per-round **declarations** (attack, cast, move close/hold/withdraw/retreat). `battle-round/preview` checks the declarations and the candidate targets before a round is sent.
- **Adventure document:** a town (services, travel turns), dungeons, levels, areas (encounter, trap, treasure), features, transitions, wandering tables, bundled custom monsters, items and spells, **triggers** and **quests**.
  - Triggers fire on one of 8 patterns: `area_entered`, `level_entered`, `dungeon_entered`, `town_entered`, `item_acquired`, `monster_defeated`, `flag_set`, `dawn_dusk`.
  - Each trigger has conditions, `chance_in_six`, and a `repeatable` setting.
  - Its consequences are referee commands, such as `set_door_state`, `set_flag`, `spawn_monsters`, `grant_item` and XP awards.
  - It can carry a narrative block for the journal.
- **Catalogs:** 233 monster templates, 106 spells, 164 magic items, 7 classes (Cleric, Dwarf, Elf, Fighter, Halfling, Magic-User, Thief), plus weapons, armour, gear and treasure tables. They are served from `/v1/rules/*`.
- **Generators:** the dice, characters, treasure, rooms, dungeon maps and whole adventures are all generated from a seed.
- **What a static site can't do:** GitHub Pages can't run a Python server. Also, a *player* key can't send referee commands, and BX's scripted UA-style events will need referee commands (see §2.2).
- **Not in bxapi v1:** wilderness or overland travel (outdoors is a level with `light: "open_sky"`), WebSockets, and moving characters between adventures.

### Dungeon Craft / UA (grannypron/uaf, manikus defaults)
- **Source layout:** `UAFWin` is the game engine, `UAFWinEd` is the editor, `GPDL` is the scripting language, and `Shared` is code both use. A `WebGLBuild` exists.
- **The default resources give a ready-made list of asset types to match:**
  - **Wallsets:** wall, arch, door, stairs up/down, niche/chest, and overlays such as torch, window and bulletin board. Each has a thumbnail.
  - **Backdrops:** indoor and outdoor, day and night.
  - **Combat:** combat backgrounds and borders.
  - **Characters and monsters:** monster **combat icons** (about 400), **portraits** (PC and NPC), **smallpics** and **bigpics** (event art), and **sprites** for monsters seen in the first-person view.
  - **Spell graphics:** cast, missile, hit, linger and coverage.
  - **Interface:** cursors, area-view art, the title screen and the credits screen.
- **Editor features to match:** a module manager, global settings, a grid level editor (edges painted with a chosen wallset), an event editor (events placed on cells and chained together), databases (monsters, items, spells, classes, races), an art browser, and test play.
- **UA event types to map onto osrlib:** Text, Combat, NPC Says, Question (Yes/No, List, Button), Who Tries, Give Treasure, Gain XP, Teleport, Stairs, Shop, Temple, Tavern, Camp, Pass Time, Quest Stage, Chain, Random Event, Logic Block, Special Item, Damage, Heal Party.

### OSE SRD
- osrlib's data comes from the OSE SRD under the OGL, so the **rules data comes from bxapi's catalogs**. BX won't scrape or transcribe the OSE website.
- The OSE online reference will be the **art brief**: the descriptions of monsters, classes and items used when drawing the SVGs.
- BX ships `LICENSE-OGL.md` and links to `/v1/rules/license`.
- Under OGL Product Identity rules, BX won't use the OSE trademark in the product. It may only say what the rules are derived from.

---

## 2. Key architecture decisions

### 2.1 Engine adapter: run osrlib in the browser
Every part of the UI talks to a single `Engine` interface, and that interface uses bxapi's own JSON shapes (types generated from bxapi's OpenAPI document):

```
UI ──► Engine (TS interface, bxapi JSON contract)
         ├─ LocalEngine  : Web Worker → Pyodide → osrlib + "bxcore" shim  (default)
         └─ RemoteEngine : fetch → a hosted bxapi (player key, CORS)      (optional)
```

- **LocalEngine (recommended default).** It loads Pyodide and osrlib (pure Python, plus pydantic) in a Web Worker. A small Python shim, `bxcore`, copies what bxapi's routers do: validate the input, call osrlib, and return osrlib's models. It has no FastAPI, no SQLite and no auth. Saves go to **IndexedDB**, and players can export and import them as JSON.
  - It needs no server, so it suits GitHub Pages.
  - The game works offline.
  - It can act as the **referee**, which BX's scripted events need.
- **RemoteEngine.** It is kept so a hosted bxapi can be used later, and so BX can be **conformance-tested** against the real bxapi: the same seed and the same commands must produce the same events.
- **Decided (2026-12-09): the engine runs in the browser.** The spike in `bx/spike/` confirmed it works:
  - Pyodide **314.0.8** ships Python 3.14.2 and pydantic 2.12.5, which meets osrlib 2.22's requirements.
  - The runtime and wheels are **vendored** (about 16 MB), so the game works offline. Pyodide 314 only runs in **module** workers.
  - Cold boot takes about 2.7 s: Pyodide 1.2 s, packages 0.1 s, osrlib wheel 0.3 s, import 1.1 s.
  - Starting a session takes about 65 ms, and each command 2 to 7 ms, view included. A save is about 33 KB.
  - The Barrow played through town, the dungeon, an encounter, a battle and morale. Save and load resumed with the same seeded results.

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

| UA event | BX implementation |
|---|---|
| Text, NPC Says, Journal | Sidecar text or bigpic on `area_entered`, or trigger `narrative` text (native journal) |
| Combat | osrlib area `encounter` (native) |
| Question (Yes/No, List, Button) | Sidecar dialog tree → `set_flag` → osrlib triggers react |
| Who Tries (ability check) | Sidecar picker → referee `roll_dice` → flag |
| Give Treasure, Gain XP, Special Item | Area `treasure` (native) or trigger consequences |
| Teleport, Stairs | `transitions` (native), or `place_party` |
| Shop, Temple, Tavern | Town services (native). Tavern is presentation only: rumours are text or flags |
| Camp, Pass Time | `rest` and `wait` commands |
| Quest Stage | osrlib `quests` and objectives (native) |
| Chain, Logic Block, Random | Trigger conditions, `chance_in_six`, and flags |
| Damage, Heal Party | Traps (native) and temple healing. Scripted versions go through referee condition and HP commands where they exist, and are otherwise left out |

### 2.4 Combat presentation
UA used free tactical movement on a grid. **BX will not fake rules that osrlib doesn't have.** The combat screen copies UA's *look*: a backdrop, combat icons and a bordered board. Its *layout* comes from osrlib:
- **Party ranks** are drawn at the bottom of the board and **monster groups** further up, placed by their `distance_feet` from the party line.
- **Front ranks** are highlighted.
- Movement is a choice in each member's declaration (close, hold, withdraw, retreat), not dragging an icon.
- Target highlighting comes from the preview `candidates`.
- When a round resolves, its events play back in order with animation: missiles, hits, spell effects, deaths, flight and morale.

### 2.5 Tech stack
- **TypeScript with Vite**, plain DOM and SVG, with no framework or a very light one such as Preact. Built SVGs are inlined or sprite-sheeted.
- **Types** generated from bxapi's `openapi.json` with `openapi-typescript`.
- **Hosting:** source lives in `bx/` of `wir3frame.github.io`. A GitHub Action builds the static output. **Decision needed:** switch Pages to deploy from Actions, or commit the build output under `bx/`.
- **Tests:** Vitest for UI logic, Playwright for end-to-end play, and a Python conformance job that runs the same seeded script through LocalEngine and through real bxapi.
- **Hub:** a BX tile on the existing hub page `index.html`.

### 2.6 Art pipeline (all SVG)
- **SVG component kit:** a fixed palette of about 32 colours in the spirit of VGA UA, shared gradients and textures (`<pattern>` stone, wood and brick), and line weights tuned for 2× and 3× display.
- **The 3D first-person view** uses UA's fixed **slot model**: 3 to 4 depths and left, centre and right positions, with precomputed trapezoid polygons for each slot. Each wallset is one SVG texture pattern clipped into those trapezoids. Depth comes from shading and fog bands. Doors, arches, stairs and overlays are slot-aware layers. Monsters seen in the 3D view are scaled by depth.
- **Monsters at volume:** a *parametric* builder. Body archetypes (humanoid, quadruped, serpentine, insect or spider, amorphous, avian or winged, undead variants) are combined with parts (heads, weapons, armour, palette swaps). The builder produces a combat icon, a 3D-view sprite and a smallpic for each **monster family**. Monsters that matter most get hand-tuned work.
- **Use of the Dungeon Craft art:** it is a *template* for categories, sizes, framing and composition only. BX won't trace or copy it, because the licence of the default resources isn't clear. The Phase 0 audit confirms this.
- **Every asset is listed in a manifest** (`art/manifest.json`) with id, category, size, author and source description, so the editor's art browser can read it.

---

## 3. Phases

Each phase ends with a **demo checkpoint**, a version that can actually be played or used.

### Phase 0: Foundations and risk spikes
- Create `bx/` in the site repo. Set up Vite, TypeScript, lint, Vitest, the CI build, and the hub tile.
- **Spike 1: osrlib in Pyodide.** Load osrlib in a worker, create a session on `builtin-barrow`, and play `enter_dungeon`, `move_party`, and one battle round. Decide between LocalEngine and RemoteEngine (§2.1).
- **Spike 2: 3D view in SVG.** Draw one wallset at 4 depths, 60 fps when turning and stepping.
- Generate TS types from bxapi's OpenAPI. Write the `Engine` interface.
- Audit licences: the OGL text, the OSE trademark wording, the Dungeon Craft art licence (template only).
- **Checkpoint:** a worker answers `GET /meta` and `/rules/classes` locally, and the 3D view test page renders.

### Phase 1: Engine core, playable as text
- `bxcore` shim, covering the same ground as bxapi's sessions, commands, view, preview, saves, characters, adventures, rules, generate and dice. It stores data in IndexedDB.
- A debug console UI: a list of the legal commands, a form for each command built from its JSON Schema, a view inspector and an event log.
- Conformance tests: seeded scripts produce the same results in LocalEngine and in real bxapi.
- **Checkpoint:** the Barrow can be played to the end in the debug UI, and saves and loads work.

### Phase 2: The UA-style screen and exploration
- The main layout copies UA: a 3D viewport, a party roster (name, AC, HP), a scrolling text window and a bottom menu bar (Move, Area, Cast, View, Encamp, Search, Look). Fixed 320×200-proportioned frames scale up.
- First-person movement and turning (arrows or WASD) send `move_party` and `turn_party`. Doors show as open, stuck, locked or held.
- Overhead **Area view** drawn from `explored`: cells, edges, known traps, features and the entrance.
- Action menus driven by rejections: listen, search (three kinds), pick lock, force door, inspect, remove trap and take treasure. Buttons are greyed out with osrlib's reason.
- Light, darkness, time of day, wandering encounters, and the encounter-start screen (surprise, reaction, parley or evade).
- **Checkpoint:** the Barrow can be explored and its doors and treasure used in the UA shell, with placeholder art.

### Phase 3: Party, characters and town
- Character creation: roll 3d6 through bxapi's ability roll, choose a class (with prime-requisite and race-class rules from the class catalog), alignment, name, portrait and combat icon. The party has up to 6 members (B/X convention, configurable).
- Character sheet, inventory with equip and unequip, encumbrance, spellbook and memorization, give, drop and take. Unidentified item names stay masked.
- Town screens: Shop (equipment catalog), Temple (healing prices), selling treasure, Tavern (presentation only), Inn and rest, and travel to and from the dungeon.
- Party management: marching order, `set_party_columns`, and saved parties.
- **Checkpoint:** a full loop of create, equip, delve, return, heal and sell, then delve again.

### Phase 4: Combat
- Combat screen (§2.4): board, backdrop, icons, ranks and distances.
- A declaration step for each member: attack (weapon and ammunition), cast (spell modes, targets, missile counts), turn undead, use item, throw flask, wake, and move (close, hold, withdraw, retreat). It shows the preview's rejections and reachable targets live.
- A round playback engine animates events in order: initiative, missiles, hits and misses, damage numbers, spell cast, missile, hit and linger effects, deaths, `monster_fled`, morale and splitting groups.
- After a battle: XP, treasure, `monster_revealed`, and a party-wiped game-over screen.
- **Checkpoint:** every battle in the Barrow can be played with animation, and the options cover all 7 classes.

### Phase 5: Art production I (core kit)
- UI chrome: borders, compass, buttons, cursors, title screen, and a bitmap-style SVG font.
- Wallsets: grey stone, red dungeon, wood, and cave rock. Each has a door, an arch, stairs up and down, and niche and torch overlays. Two outdoor sets (forest, town) use `open_sky`.
- Backdrops (indoor, and outdoor day and night) and combat backgrounds (dungeon, wilderness).
- **PCs:** portraits and combat icons for the 7 classes, in male and female variants.
- **Monsters:** the parametric builder, then about 40 families covering the B/X dungeon encounter tables for levels 1 to 3, each with an icon, a 3D sprite and a smallpic.
- Items (weapons, armour, gear, a generic magic item set) and spell FX for the level 1 to 3 spells.
- **Checkpoint:** the Barrow is fully illustrated and no placeholders remain.

### Phase 6: Module format and scripted events
- The `bx.json` sidecar schema, a loader, and a validator that cross-checks its ids against the osrlib document.
- An event runtime (§2.3): text and bigpic, NPC says, Question trees, Who Tries, Random and Chain, each producing referee commands and flags. Their results are saved with the session.
- Journal, quests and objectives UI, using native osrlib narratives with speakers.
- `.bxmod` packing, import and export. A plain osrlib adventure document also loads, with default presentation.
- **Checkpoint:** a small demo module with dialog, branching flags and a quest chain.

### Phase 7: Editor I, maps and keys
- Module manager (new, open, save to IndexedDB, export) and global settings (name, start, party spec, ruleset options, `start_hour`, dawn and dusk).
- **Level editor:** a grid canvas for painting edges (wall, door, secret door, open), with a wallset and style for each edge. Mark areas (multi-cell), features, transitions and the entrance. Set level light and the wandering table.
- **Area and keying panels:** encounter (a monster picker from the catalog, count dice, stance, hoard), trap, treasure (catalog and rolled tables), and features with `referee_notes`.
- **Live validation** through `adventures/validate`: errors and `unknown_fields` are listed and clicking one jumps to its cell.
- **Test play from the cursor:** start a referee session and `place_party` at the selected cell.
- **Generator:** generate or stock a level with osrlib, then edit it by hand.
- **Checkpoint:** a 2-level dungeon is built from scratch in the editor and played.

### Phase 8: Editor II, events, town and databases
- Event editor: place events on cells or areas, edit trigger patterns and conditions, chain events, and build dialog trees in a node view. Preview the art.
- Town editor: services, healing prices, travel turns, and tavern rumours.
- Databases: browse the built-in monsters, items and spells (read-only), and create custom ones bundled into the adventure (`monsters`, `items`, `spells`). Assign art to each.
- Art browser over the manifest: choose art per level, area, NPC or monster, and import user SVGs (sanitized).
- Round-trip compatibility with osr-editor and bxapi upload.
- **Checkpoint:** a module comparable to a short UA adventure can be built entirely in BX.

### Phase 9: Art production II (full coverage)
- Every monster family in the 233 templates, prioritised by encounter-table level. Disguised monsters (`appears_as`) get an apparent icon and a revealed icon.
- Magic item icons by category, spell FX for every spell level, and extra wallsets (temple, sewer, crypt, castle, ice or lava), NPC portraits and smallpic or bigpic scenes.
- **Checkpoint:** no monster, item or spell is left without art.

### Phase 10: Showcase campaign, polish and release
- A bundled showcase module: town, outdoor approach (`open_sky`), and a 3-level dungeon with quests and dialogs.
- Sound: synthesized WebAudio effects modelled on the Dungeon Craft sound categories (step, bump, hit, miss, cast, death).
- Settings: key rebinding, text speed, an option to show dice detail, and accessibility (scaling, high contrast, screen-reader text log).
- Responsive layout with touch controls.
- Performance: lazy-loading Pyodide with a progress bar, a service worker cache, and SVG sprite sheets.
- RemoteEngine connection settings for a hosted bxapi.
- Documentation (player guide, editor guide, module format), the OGL page and credits.
- **Checkpoint:** v1.0 is public at `wir3frame.github.io/bx/`.

---

## 4. Dependency order and parallel work
- Phases **0 → 1 → 2 → 3 → 4** form the critical path: the engine, then exploration, then the party, then combat.
- **Art (5, 9)** can start once Spike 2 sets the slot geometry and the palette, and then runs alongside Phases 2 to 4.
- **Module format (6)** must come before **Editor (7, 8)**. The level editor can start after Phase 2, because it reuses the map renderer.

## 5. Risks
| Risk | Mitigation |
|---|---|
| Pyodide doesn't support the Python version osrlib requires | Phase 0 spike, then fallback A (skip the version check) or fallback B (hosted bxapi) |
| Pyodide cold start (about 10 to 20 MB) | Lazy load, service worker cache, title screen while it loads |
| bxapi and osrlib change quickly (v0.13 has a long changelog) | Pin osrlib, keep the conformance suite, and keep `schema_version` checks |
| Players expect UA's free-movement combat | Explain the rank model early in the UI. Don't fake rules |
| A scripted event needs a referee command osrlib lacks | Limit editor choices to commands that exist. Raise upstream issues |
| SVG art volume (233 monsters) | Parametric builder plus per-family art, with priority by tier |
| Licensing (OGL, OSE trademark, DC art) | Phase 0 audit, OGL page, original art only |

## 6. Open decisions
1. **Engine hosting:** LocalEngine through Pyodide (recommended), or a hosted bxapi.
2. **Build and deploy:** a GitHub Actions Pages deploy (recommended), or a committed build in `bx/`.
3. **Party size limit:** 6 (UA and B/X convention), or the engine's 20.
4. **Overland map:** treat outdoor areas as `open_sky` levels (recommended), or wait for osrlib wilderness support.
