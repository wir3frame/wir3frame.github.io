// Fetch the in-browser engine into public/engine/ so BX runs with no CDN and no server:
//   - the Pyodide runtime, copied from the pinned `pyodide` npm package
//   - pydantic and its compiled core, from Pyodide's own build (checked against pyodide-lock.json)
//   - osrlib and bxapi's pure-Python dependencies, from PyPI at the versions in bxapi's uv.lock
//     (checked against PyPI's sha256)
//   - bxapi itself, from its pinned GitHub release commit (checked against a recorded sha256),
//     packed here into a wheel because bxapi isn't published on PyPI
// Re-running is cheap: files whose checksum already matches are kept.
// pydantic is the one version that differs from bxapi's lock (2.12.5 here, 2.14.4 there): its core is
// compiled, so only Pyodide's build runs in the browser. The conformance test checks the difference.
import { createHash } from "node:crypto";
import { copyFile, mkdir, readFile, readdir, rm, stat, writeFile } from "node:fs/promises";
import { existsSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { createRequire } from "node:module";
import { crc32, gunzipSync } from "node:zlib";

const OSRLIB_VERSION = "2.33.0";
const BXAPI = {
  version: "0.22.0",
  commit: "63e01e937143d0f1578074f77700ee28a52059df",
  sha256: "da8e75647ca05844bf6e0c4d3b423e863b7bf9812fa435887c83822497551d97",
};
/** bxapi's runtime dependencies, at the versions in its uv.lock (uvicorn is left out: only its CLI uses it).
 * typing-extensions replaces Pyodide's 4.15, which is too old for anyio 4.16. */
const PYPI_WHEELS = {
  "typing-extensions": "4.16.0",
  "osrlib": OSRLIB_VERSION,
  "fastapi": "0.165.0",
  "starlette": "1.10.0",
  "anyio": "4.16.0",
  "idna": "3.20",
  "annotated-doc": "0.0.7",
  "opentelemetry-api": "1.45.2",
  "pydantic-settings": "2.16.3",
  "python-dotenv": "1.2.4",
};

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const OUT = join(ROOT, "public", "engine");
const WHEELS_OUT = join(OUT, "wheels");
const CACHE = join(ROOT, "node_modules", ".cache", "bx-vendor"); // downloads that don't ship

const require = createRequire(import.meta.url);
const pyodidePkgDir = dirname(require.resolve("pyodide/package.json"));
const pyodideVersion = JSON.parse(await readFile(join(pyodidePkgDir, "package.json"), "utf8")).version;
// The runtime's folder is named for its version, so a browser cache can never pair one version's
// pyodide.asm.mjs with another's pyodide.asm.wasm: an upgrade changes every runtime URL.
const PYODIDE_DIR = `pyodide-${pyodideVersion}`;
const PYODIDE_OUT = join(OUT, PYODIDE_DIR);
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

if (existsSync(OUT)) for (const old of await readdir(OUT)) if (/^pyodide(-|$)/.test(old) && old !== PYODIDE_DIR) await rm(join(OUT, old), { recursive: true });
await mkdir(PYODIDE_OUT, { recursive: true });
await mkdir(WHEELS_OUT, { recursive: true });
await mkdir(CACHE, { recursive: true });
let fetched = 0;

// 1. Pyodide runtime from the npm package (npm verified its integrity on install).
const core = ["pyodide.mjs", "pyodide.asm.mjs", "pyodide.asm.wasm", "python_stdlib.zip", "pyodide-lock.json"];
for (const f of core) await copyFile(join(pyodidePkgDir, f), join(PYODIDE_OUT, f));

// 2. pydantic and its dependencies from Pyodide's build.
const lock = JSON.parse(await readFile(join(PYODIDE_OUT, "pyodide-lock.json"), "utf8"));
const norm = (s) => s.toLowerCase().replace(/[-_.]+/g, "-");
const byNorm = new Map(Object.keys(lock.packages).map((k) => [norm(k), k]));
const need = new Set();
const todo = ["pydantic"];
while (todo.length) {
  const key = byNorm.get(norm(todo.pop()));
  if (!key) throw new Error("package missing from pyodide-lock.json");
  if (need.has(key)) continue;
  need.add(key);
  todo.push(...(lock.packages[key].depends ?? []));
}
for (const key of [...need].sort()) {
  const pkg = lock.packages[key];
  if (await fetchVerified(WHEEL_BASE + pkg.file_name, join(PYODIDE_OUT, pkg.file_name), pkg.sha256)) fetched++;
}

// 3. Pure-Python wheels from PyPI.
const wheels = [];
for (const [name, version] of Object.entries(PYPI_WHEELS)) {
  const meta = await (await fetch(`https://pypi.org/pypi/${name}/${version}/json`)).json();
  const wheel = meta.urls.find((u) => u.packagetype === "bdist_wheel" && u.filename.endsWith("-py3-none-any.whl"));
  if (!wheel) throw new Error(`no pure-Python ${name} ${version} wheel on PyPI`);
  if (await fetchVerified(wheel.url, join(WHEELS_OUT, wheel.filename), wheel.digests.sha256)) fetched++;
  wheels.push(wheel.filename);
}

// 4. bxapi from its release commit, packed into a wheel.
const bxapiWheel = `bxapi-${BXAPI.version}-py3-none-any.whl`;
const tarball = join(CACHE, `bxapi-${BXAPI.commit.slice(0, 12)}.tar.gz`);
if (await fetchVerified(`https://codeload.github.com/mmacy/bxapi/tar.gz/${BXAPI.commit}`, tarball, BXAPI.sha256)) fetched++;
const files = untar(gunzipSync(await readFile(tarball)));
const prefix = `bxapi-${BXAPI.commit}/`;
const entries = [];
for (const [path, data] of files) {
  if (path.startsWith(prefix + "src/bxapi/") && !path.endsWith("/") && !path.includes("__pycache__")) {
    entries.push([path.slice((prefix + "src/").length), data]);
  }
}
const distInfo = `bxapi-${BXAPI.version}.dist-info/`;
entries.push([distInfo + "METADATA", Buffer.from(`Metadata-Version: 2.4\nName: bxapi\nVersion: ${BXAPI.version}\nLicense-Expression: MIT AND LicenseRef-OGL-1.0a\nSummary: HTTP API for the B/X rules, built with FastAPI on osrlib (packed by BX from commit ${BXAPI.commit})\n`)]);
entries.push([distInfo + "WHEEL", Buffer.from("Wheel-Version: 1.0\nGenerator: bx-src/tools/vendor-engine.mjs\nRoot-Is-Purelib: true\nTag: py3-none-any\n")]);
for (const lic of ["LICENSE", "LICENSE-OGL.md"]) entries.push([distInfo + "licenses/" + lic, files.get(prefix + lic)]);
entries.push([distInfo + "RECORD", Buffer.from(entries.map(([p]) => `${p},,`).join("\n") + `\n${distInfo}RECORD,,\n`)]);
await writeFile(join(WHEELS_OUT, bxapiWheel), zip(entries));
wheels.push(bxapiWheel);

// A wheel of an earlier version would ship with the site for nothing.
for (const old of await readdir(WHEELS_OUT)) if (!wheels.includes(old)) await rm(join(WHEELS_OUT, old));

// The size of every file the engine downloads at boot, so the loader can show its progress.
const sizes = {};
const pydanticFiles = [...need].map((key) => lock.packages[key].file_name);
for (const f of [...core.filter((f) => !f.endsWith(".mjs")), ...pydanticFiles]) sizes[`${PYODIDE_DIR}/${f}`] = (await stat(join(PYODIDE_OUT, f))).size;
for (const w of wheels) sizes[`wheels/${w}`] = (await stat(join(WHEELS_OUT, w))).size;

await writeFile(
  join(OUT, "manifest.json"),
  JSON.stringify(
    {
      pyodide: pyodideVersion,
      osrlib: OSRLIB_VERSION,
      bxapi: BXAPI.version,
      bxapiCommit: BXAPI.commit,
      pyodideDir: PYODIDE_DIR,
      pyodidePackages: ["pydantic"],
      wheels,
      sizes,
    },
    null,
    2,
  ) + "\n",
);
console.log(
  `engine vendored: pyodide ${pyodideVersion}, osrlib ${OSRLIB_VERSION}, bxapi ${BXAPI.version}, ` +
    `${need.size + wheels.length} wheels (${fetched} downloaded)`,
);

/** The regular files in a tar archive, by path (handles the pax headers GitHub writes). */
function untar(buf) {
  const out = new Map();
  let pos = 0;
  let longName = null;
  while (pos + 512 <= buf.length) {
    const header = buf.subarray(pos, pos + 512);
    if (header.every((b) => b === 0)) break;
    const str = (o, n) => header.subarray(o, o + n).toString("utf8").replace(/\0.*$/s, "");
    const size = parseInt(str(124, 12).trim() || "0", 8);
    const type = String.fromCharCode(header[156] || 48);
    const body = buf.subarray(pos + 512, pos + 512 + size);
    let name = str(0, 100);
    const ustarPrefix = str(345, 155);
    if (ustarPrefix) name = `${ustarPrefix}/${name}`;
    if (type === "x") {
      const m = /\d+ path=([^\n]*)\n/.exec(body.toString("utf8"));
      if (m) longName = m[1];
    } else if (type === "L") {
      longName = body.toString("utf8").replace(/\0.*$/s, "");
    } else if (type !== "g") {
      if (type === "0" || type === "\0") out.set(longName ?? name, Buffer.from(body));
      longName = null;
    }
    pos += 512 + Math.ceil(size / 512) * 512;
  }
  return out;
}

/** A zip archive of the given files, stored without compression (the site's server compresses it). */
function zip(list) {
  const local = [];
  const central = [];
  let offset = 0;
  const DOS_TIME = 0;
  const DOS_DATE = (2026 - 1980) << 9 | 1 << 5 | 1; // fixed date, so the wheel is byte-for-byte reproducible
  for (const [name, data] of list.sort(([a], [b]) => (a < b ? -1 : 1))) {
    const n = Buffer.from(name);
    const crc = crc32(data);
    const h = Buffer.alloc(30);
    h.writeUInt32LE(0x04034b50, 0); h.writeUInt16LE(20, 4); h.writeUInt16LE(0x800, 6); h.writeUInt16LE(0, 8);
    h.writeUInt16LE(DOS_TIME, 10); h.writeUInt16LE(DOS_DATE, 12); h.writeUInt32LE(crc, 14);
    h.writeUInt32LE(data.length, 18); h.writeUInt32LE(data.length, 22); h.writeUInt16LE(n.length, 26);
    local.push(h, n, data);
    const c = Buffer.alloc(46);
    c.writeUInt32LE(0x02014b50, 0); c.writeUInt16LE(20, 4); c.writeUInt16LE(20, 6); c.writeUInt16LE(0x800, 8);
    c.writeUInt16LE(0, 10); c.writeUInt16LE(DOS_TIME, 12); c.writeUInt16LE(DOS_DATE, 14); c.writeUInt32LE(crc, 16);
    c.writeUInt32LE(data.length, 20); c.writeUInt32LE(data.length, 24); c.writeUInt16LE(n.length, 28);
    c.writeUInt32LE(offset, 42);
    central.push(c, n);
    offset += 30 + n.length + data.length;
  }
  const cd = Buffer.concat(central);
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0); end.writeUInt16LE(list.length, 8); end.writeUInt16LE(list.length, 10);
  end.writeUInt32LE(cd.length, 12); end.writeUInt32LE(offset, 16);
  return Buffer.concat([...local, cd, end]);
}
