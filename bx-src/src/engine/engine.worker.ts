// LocalEngine worker: runs bxapi (on osrlib) under Pyodide and answers HTTP-shaped requests in-process.
// Messages: {id, op: "boot", args: [engineBase]} then {id, op: "request", args: [ApiRequest]}; replies
// are {id, ok: true, result} or {id, ok: false, error}. engineBase is the URL of the vendored engine
// folder (public/engine/), because a worker can't see the page's base URL.
// bxapi's SQLite database lives in /data, an IndexedDB-backed folder: it is loaded at boot and written
// back after every request that may have changed it.
import bxhostSource from "../../engine/bxhost.py?raw";
import type { ApiRequest, ApiResponse, EngineInfo } from "./api";
import { type EngineManifest, type PyodideLike, installEngine } from "./install";

interface PyProxy {
  toJs(opts: { dict_converter: (entries: Iterable<[string, unknown]>) => unknown }): unknown;
  destroy(): void;
}
interface Pyodide extends PyodideLike {
  pyimport(name: string): Record<string, (...args: unknown[]) => Promise<PyProxy>>;
  FS: PyodideLike["FS"] & {
    mount(type: unknown, opts: object, path: string): void;
    syncfs(populate: boolean, done: (err: unknown) => void): void;
    filesystems: { IDBFS: unknown };
  };
}

const DATA = "/data";
let ready: Promise<{ py: Pyodide; info: EngineInfo }> | null = null;

function syncfs(py: Pyodide, populate: boolean) {
  return new Promise<void>((resolve, reject) => py.FS.syncfs(populate, (err) => (err ? reject(err) : resolve())));
}

async function boot(engineBase: string) {
  const t0 = performance.now();
  const manifest: EngineManifest = await (await fetch(new URL("manifest.json", engineBase), { cache: "no-cache" })).json();
  const pyodideBase = new URL("pyodide/", engineBase).href;
  const { loadPyodide } = (await import(/* @vite-ignore */ pyodideBase + "pyodide.mjs")) as {
    loadPyodide(opts: { indexURL: string }): Promise<Pyodide>;
  };
  const py = await loadPyodide({ indexURL: pyodideBase });
  const timings: Record<string, number> = { pyodide: Math.round(performance.now() - t0) };

  let t = performance.now();
  py.FS.mkdirTree(DATA);
  py.FS.mount(py.FS.filesystems.IDBFS, {}, DATA);
  await syncfs(py, true);
  timings.storage = Math.round(performance.now() - t);

  const read = async (path: string) => {
    const res = await fetch(new URL(path, engineBase));
    if (!res.ok) throw new Error(`${path}: HTTP ${res.status}`);
    return new Uint8Array(await res.arrayBuffer());
  };
  Object.assign(timings, await installEngine(py, manifest, read, bxhostSource, `${DATA}/bx.db`));
  timings.total = Math.round(performance.now() - t0);

  const versions = JSON.parse(
    py.runPython("import json, sys, pydantic; json.dumps({'python': sys.version.split()[0], 'pydantic': pydantic.VERSION})") as string,
  ) as { python: string; pydantic: string };
  const info: EngineInfo = { ...versions, pyodide: manifest.pyodide, osrlib: manifest.osrlib, bxapi: manifest.bxapi, timings };
  return { py, info };
}

// Requests run one at a time, so a write and its sync to IndexedDB finish before the next request starts.
let queue: Promise<unknown> = Promise.resolve();

async function request(py: Pyodide, req: ApiRequest): Promise<ApiResponse> {
  const host = py.pyimport("bxhost");
  const r = await host.request!(req.method, req.path, req.query, req.body, req.role);
  const out = r.toJs({ dict_converter: Object.fromEntries }) as ApiResponse;
  r.destroy();
  if (req.method !== "GET") await syncfs(py, false);
  return out;
}

self.onmessage = async (e: MessageEvent<{ id: number; op: string; args: unknown[] }>) => {
  const { id, op, args } = e.data;
  try {
    if (op === "boot") ready ??= boot(args[0] as string);
    if (!ready) throw new Error("engine not booted");
    const { py, info } = await ready;
    let result: unknown;
    if (op === "boot") result = info;
    else if (op === "request") {
      const run = queue.then(() => request(py, args[0] as ApiRequest));
      queue = run.catch(() => {});
      result = await run;
    } else throw new Error(`unknown op ${op}`);
    self.postMessage({ id, ok: true, result });
  } catch (err) {
    self.postMessage({ id, ok: false, error: err instanceof Error ? err.message : String(err) });
  }
};
