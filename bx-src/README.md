# BX source

BX is a B/X fantasy RPG engine and module editor for the browser. See [PLAN.md](PLAN.md) for the phased plan.

- `src/`: the TypeScript game. `src/engine/` holds the Engine interface and LocalEngine, which runs osrlib in a Web Worker under Pyodide.
- `engine/bxcore.py`: the Python shim that gives osrlib bxapi's JSON shapes.
- `public/`: static files copied into the build. `npm run vendor` fills `public/engine/` with Pyodide and the osrlib wheel, checksum-verified. That folder is not committed.
- `tools/`: the vendor script and a static server.

The build writes to `../bx/`, which GitHub Pages serves at `/bx/`.

```sh
npm install
npm run build                          # vendor the engine, type-check, build into ../bx
python3 tools/serve.py 8766 ..         # serve the whole site, then open http://localhost:8766/bx/
npm run types                          # after upgrading osrlib: regenerate src/engine/osrlib.ts
```

Requires Node.js 24 or later.
