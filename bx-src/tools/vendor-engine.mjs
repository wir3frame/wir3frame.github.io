// Fetch the in-browser rules engine into public/engine/ so BX runs with no CDN and no server:
//   - the Pyodide runtime, copied from the pinned `pyodide` npm package
//   - the Pyodide wheels osrlib needs (pydantic and friends) plus micropip, checked against pyodide-lock.json
//   - the osrlib wheel from PyPI, checked against PyPI's sha256
// Re-running is cheap: files whose checksum already matches are kept.
import { createHash } from "node:crypto";
import { copyFile, mkdir, readFile, writeFile } from "node:fs/promises";
import { existsSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { createRequire } from "node:module";

const OSRLIB_VERSION = "2.22.0";
const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const OUT = join(ROOT, "public", "engine");
const PYODIDE_OUT = join(OUT, "pyodide");

const require = createRequire(import.meta.url);
const pyodidePkgDir = dirname(require.resolve("pyodide/package.json"));
const pyodideVersion = JSON.parse(await readFile(join(pyodidePkgDir, "package.json"), "utf8")).version;
const WHEEL_BASE = `https://cdn.jsdelivr.net/pyodide/v${pyodideVersion}/full/`;

const sha256 = (buf) => createHash("sha256").update(buf).digest("hex");

async function fetchVerified(url, dest, expected) {
  if (existsSync(dest) && sha256(await readFile(dest)) === expected) return false;
  const res = await fetch(url);
  if (!res.ok) throw new Error(`${url}: HTTP ${res.status}`);
  const buf = Buffer.from(await res.arrayBuffer());
  const got = sha256(buf);
  if (got !== expected) throw new Error(`${url}: sha256 ${got} != expected ${expected}`);
  await writeFile(dest, buf);
  return true;
}

await mkdir(PYODIDE_OUT, { recursive: true });

// 1. Pyodide runtime from the npm package (npm verified its integrity on install).
const core = ["pyodide.mjs", "pyodide.asm.mjs", "pyodide.asm.wasm", "python_stdlib.zip", "pyodide-lock.json"];
for (const f of core) await copyFile(join(pyodidePkgDir, f), join(PYODIDE_OUT, f));

// 2. Pyodide wheels for pydantic + micropip and their dependencies.
const lock = JSON.parse(await readFile(join(PYODIDE_OUT, "pyodide-lock.json"), "utf8"));
const norm = (s) => s.toLowerCase().replace(/[-_.]+/g, "-");
const byNorm = new Map(Object.keys(lock.packages).map((k) => [norm(k), k]));
const need = new Set();
const todo = ["pydantic", "micropip"];
while (todo.length) {
  const key = byNorm.get(norm(todo.pop()));
  if (!key) throw new Error("package missing from pyodide-lock.json");
  if (need.has(key)) continue;
  need.add(key);
  todo.push(...(lock.packages[key].depends ?? []));
}
let fetched = 0;
for (const key of [...need].sort()) {
  const pkg = lock.packages[key];
  if (await fetchVerified(WHEEL_BASE + pkg.file_name, join(PYODIDE_OUT, pkg.file_name), pkg.sha256)) fetched++;
}

// 3. osrlib from PyPI.
const meta = await (await fetch(`https://pypi.org/pypi/osrlib/${OSRLIB_VERSION}/json`)).json();
const wheel = meta.urls.find((u) => u.packagetype === "bdist_wheel");
if (!wheel) throw new Error(`no osrlib ${OSRLIB_VERSION} wheel on PyPI`);
if (await fetchVerified(wheel.url, join(OUT, wheel.filename), wheel.digests.sha256)) fetched++;

await writeFile(
  join(OUT, "manifest.json"),
  JSON.stringify({ pyodide: pyodideVersion, osrlib: OSRLIB_VERSION, osrlibWheel: wheel.filename }, null, 2) + "\n",
);
console.log(`engine vendored: pyodide ${pyodideVersion}, osrlib ${OSRLIB_VERSION}, ${need.size} wheels (${fetched} downloaded)`);
