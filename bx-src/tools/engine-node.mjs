// Boot the vendored engine (Pyodide + osrlib + bxapi + engine/bxhost.py) under Node, for tools.
// Mirrors src/engine/install.ts, which the browser worker and the tests use.
import { readFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { loadPyodide } from "pyodide";

export const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const ENGINE = join(ROOT, "public", "engine");

export async function bootEngine(database = ":memory:") {
  const manifest = JSON.parse(await readFile(join(ENGINE, "manifest.json"), "utf8"));
  const py = await loadPyodide({ indexURL: join(ENGINE, manifest.pyodideDir) + "/" });
  await py.loadPackage(manifest.pyodidePackages, { messageCallback: () => {} });
  const site = py.runPython("import site; site.getsitepackages()[0]");
  for (const w of manifest.wheels) py.unpackArchive(new Uint8Array(await readFile(join(ENGINE, "wheels", w))), "zip", { extractDir: site });
  py.FS.writeFile(`${site}/bxhost.py`, await readFile(join(ROOT, "engine", "bxhost.py"), "utf8"));
  py.runPython("import importlib; importlib.invalidate_caches(); import bxhost");
  py.runPython(`bxhost.start(${JSON.stringify(database)})`);
  return { py, manifest };
}
