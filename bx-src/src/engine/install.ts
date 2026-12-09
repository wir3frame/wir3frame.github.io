// Install the vendored engine (pydantic from Pyodide, then osrlib, bxapi and their dependencies) into a
// Pyodide instance. Shared by the browser worker and the Node tests, which differ only in how they read
// files: the worker fetches them, the tests read them from public/engine/.

/** public/engine/manifest.json, written by tools/vendor-engine.mjs. */
export interface EngineManifest {
  pyodide: string;
  osrlib: string;
  bxapi: string;
  bxapiCommit: string;
  pyodidePackages: string[];
  wheels: string[];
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
): Promise<Record<string, number>> {
  const timings: Record<string, number> = {};
  let t = performance.now();
  const lap = (name: string) => {
    const now = performance.now();
    timings[name] = Math.round(now - t);
    t = now;
  };
  await py.loadPackage(manifest.pyodidePackages, { messageCallback: () => {} });
  lap("pydantic");
  const site = py.runPython("import site; site.getsitepackages()[0]") as string;
  const wheels = await Promise.all(manifest.wheels.map((w) => read(`wheels/${w}`)));
  for (const w of wheels) py.unpackArchive(w, "zip", { extractDir: site });
  py.FS.writeFile(`${site}/bxhost.py`, bxhostSource);
  py.runPython("import importlib; importlib.invalidate_caches()");
  lap("wheels");
  await py.runPythonAsync("import bxhost");
  lap("import");
  py.runPython(`bxhost.start(${JSON.stringify(database)}, ${JSON.stringify(client)}${maxParty ? `, ${maxParty}` : ""})`);
  lap("start");
  return timings;
}
