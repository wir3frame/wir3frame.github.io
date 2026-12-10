# BX source

BX is a B/X fantasy RPG engine and module editor for the browser. See [PLAN.md](PLAN.md) for the phased plan.

- `src/`: the TypeScript game. `src/engine/` holds the typed bxapi client (`api.ts`, with types generated into `bxapi.ts`) and LocalTransport, which runs bxapi itself in a Web Worker under Pyodide. `src/game/` is the game at `/bx/` (title screen, character creation, UA-style play screen, the combat board with orders and round playback, character sheet, town services, area map, the bundled test adventure and the demo module, the event dialogs and the journal), and `src/debug/` is the debug console at `/bx/debug/`. `src/editor/` is the module editor at `/bx/edit/`: the module manager, settings, the grid level editor, keying panels, live validation, the generator and test play, and the Phase 8 pages: events and NPCs (steps as a tree of nodes), osrlib quests and triggers, the town and its rumours, the databases (built-in and custom monsters, items and spells) and art (the manifest, imported SVGs and the module's art choices). `src/module/` is the module format: the `bx.json` sidecar schema and validator, `.bxmod` packing, import and export, and the event runtime that plays a module's dialog and scripted events. `src/view3d/` is the SVG 3D view and its wallsets. `src/art/` is the art kit, all SVG drawn by code: PC portraits and icons, NPC portrait presets, the parametric monster builder (figures and portraits), item and magic item icons with shared emblems, spell effects, framed event scenes, backdrops (sky, town, combat floors, title banner, compass) and the manifest, plus the SVG sanitizer and the registry that applies a module's art choices; `src/lab/` holds the 3D view test page (`/bx/lab/view3d.html`) and the art gallery (`/bx/lab/art.html`).
- `engine/bxhost.py`: starts bxapi in Pyodide, with BX's six-member party limit, and passes requests into it in-process.
- `public/`: static files copied into the build. `npm run vendor` fills `public/engine/` with Pyodide, osrlib, bxapi and their dependencies, checksum-verified. That folder is not committed.
- `test/`: Vitest tests that boot the engine under Node: conformance with bxapi's recorded exchanges, the Barrow played to victory, BX's six-member party limit, the game's map, door-lore and wording helpers, the module format and the demo module played to victory, the editor's model, and the Phase 8 checkpoint (`test/checkpoint.test.ts`: an adventure built with the editor's functions, round-tripped through bxapi and played to victory). `test/art-import.test.ts` covers the SVG sanitizer and module art. `test/art.test.ts` draws every asset and checks `public/art/manifest.json` (rewrite it with `UPDATE_ART=1 npm test`), and `test/art-levels.test.ts` checks the art for dungeon levels 1 to 6 against the engine's encounter tables, spells and magic items.
- `tools/`: the vendor and type-generation scripts, and a static server.

The build writes to `../bx/`, which GitHub Pages serves at `/bx/`.

```sh
npm install
npm run build                          # vendor the engine, type-check, build into ../bx
python3 tools/serve.py 8766 ..         # serve the whole site, then open http://localhost:8766/bx/
npm test                               # conformance and playthrough tests (about 20 s)
npm run types                          # after upgrading bxapi or osrlib: regenerate src/engine/bxapi.ts
```

Requires Node.js 24 or later.
