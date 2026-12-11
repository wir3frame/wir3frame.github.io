// Install the vendored engine (pydantic from Pyodide, then osrlib, bxapi and their dependencies) into a
// Pyodide instance. Shared by the browser worker and the Node tests, which differ only in how they read
// files: the worker fetches them, the tests read them from public/engine/.

/** public/engine/manifest.json, written by tools/vendor-engine.mjs. */
export interface EngineManifest {
  pyodide: string;
  osrlib: string;
  bxapi: string;
  bxapiCommit: string;
  /** The runtime's folder under public/engine/, named for its version (`pyodide-314.0.8`). */
  pyodideDir: string;
  pyodidePackages: string[];
  wheels: string[];
  /** The bytes of each file fetched at boot, by its path under public/engine/: the loader's progress. */
  sizes: Record<string, number>;
}

/** The parts of the Pyodide API the installer uses (so this file needs no Pyodide types). */
export interface PyodideLike {
  loadPackage(names: string[], options?: { messageCallback?: (msg: string) => void }): Promise<unknown>;
  unpackArchive(buffer: ArrayBuffer | Uint8Array, format: string, options?: { extractDir?: string }): void;
  runPython(code: string): unknown;
  runPythonAsync(code: string): Promise<unknown>;
  FS: { writeFile(path: string, data: string | Uint8Array): void; mkdirTree(path: string): void };
}

/**
 * Load pydantic, unpack every wheel into site-packages, write bxhost.py, and start bxapi over
 * `database`. `read` returns the bytes of a file under public/engine/.
 */
export async function installEngine(
  py: PyodideLike,
  manifest: EngineManifest,
  read: (path: string) => Promise<Uint8Array>,
  bxhostSource: string,
  database = ":memory:",
  client = "bx",
  maxParty?: number,
  /** Told as each step starts: "packages" (pydantic), "unpack", "import", "start". */
  onStep?: (step: "packages" | "unpack" | "import" | "start") => void,
): Promise<Record<string, number>> {
  const timings: Record<string, number> = {};
  let t = performance.now();
  const lap = (name: string) => {
    const now = performance.now();
    timings[name] = Math.round(now - t);
    t = now;
  };
  onStep?.("packages");
  await py.loadPackage(manifest.pyodidePackages, { messageCallback: () => {} });
  lap("pydantic");
  const site = py.runPython("import site; site.getsitepackages()[0]") as string;
  const wheels = await Promise.all(manifest.wheels.map((w) => read(`wheels/${w}`)));
  onStep?.("unpack");
  for (const w of wheels) py.unpackArchive(w, "zip", { extractDir: site });
  py.FS.writeFile(`${site}/bxhost.py`, bxhostSource);
  py.runPython("import importlib; importlib.invalidate_caches()");
  lap("wheels");
  onStep?.("import");
  await new Promise((r) => setTimeout(r, 0)); // let the step reach the page before the long import
  await py.runPythonAsync("import bxhost");
  lap("import");
  onStep?.("start");
  py.runPython(`bxhost.start(${JSON.stringify(database)}, ${JSON.stringify(client)}${maxParty ? `, ${maxParty}` : ""})`);
  lap("start");
  return timings;
}
