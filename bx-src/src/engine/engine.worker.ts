// LocalEngine worker: runs bxapi (on osrlib) under Pyodide and answers HTTP-shaped requests in-process.
// Messages: {id, op: "boot", args: [engineBase]} then {id, op: "request", args: [ApiRequest]}; replies
// are {id, ok: true, result} or {id, ok: false, error}. While booting, the worker also posts
// {progress: BootProgress} with no id: how much of the engine has downloaded, then each step after. engineBase is the URL of the vendored engine
// folder (public/engine/), because a worker can't see the page's base URL.
// bxapi's SQLite database lives in /data, an IndexedDB-backed folder: it is loaded at boot and written
// back after every request that may have changed it.
import { verifiedResponse } from "./integrity";
declare const __ENGINE_HASHES__: Record<string, string>;

import bxhostSource from "../../engine/bxhost.py?raw";
import type { ApiRequest, ApiResponse, BootProgress, EngineInfo } from "./api";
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

const progress = (p: BootProgress) => self.postMessage({ progress: p });

/**
 * Count the bytes of the engine's files as they arrive, Pyodide's own fetches included, against the
 * sizes the manifest lists. Each response is passed on as a stream, so nothing waits for the count.
 */
function countDownloads(engineBase: string, sizes: Record<string, number>) {
  const total = Object.values(sizes).reduce((a, b) => a + b, 0);
  let loaded = 0;
  let last = 0;
  const tick = (n: number) => {
    loaded += n;
    const now = performance.now();
    if (now - last > 80 || loaded >= total) {
      last = now;
      progress({ step: "download", loaded: Math.min(loaded, total), total });
    }
  };
  const plain = self.fetch.bind(self);
  self.fetch = async (input: RequestInfo | URL, init?: RequestInit) => {
    const res = await plain(input, init);
    const url = typeof input === "string" ? input : input instanceof URL ? input.href : input.url;
    const path = url.startsWith(engineBase) ? decodeURIComponent(url.slice(engineBase.length).split("?")[0]!) : "";
    if (!(path in sizes) || !res.body) return res;
    const counted = res.body.pipeThrough(
      new TransformStream<Uint8Array, Uint8Array>({
        transform(chunk, ctl) {
          tick(chunk.byteLength);
          ctl.enqueue(chunk);
        },
      }),
    );
    return new Response(counted, { status: res.status, statusText: res.statusText, headers: res.headers });
  };
  progress({ step: "download", loaded: 0, total });
  return () => {
    self.fetch = plain;
  };
}

async function boot(engineBase: string) {
  const t0 = performance.now();
  if (new URL(engineBase).origin !== self.location.origin) throw new Error("BX requires its local engine.");
  const hashes = __ENGINE_HASHES__;
  const network = self.fetch.bind(self);
  self.fetch = async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = new URL(input instanceof Request ? input.url : String(input), self.location.href);
    const path = decodeURIComponent(url.href.split("?")[0]!.slice(engineBase.length));
    if (!url.href.startsWith(engineBase) || !Object.hasOwn(hashes, path)) throw new Error("Unknown engine resource: " + url.pathname);
    return verifiedResponse(url.href, hashes[path]!, network, init);
  };
  const manifest: EngineManifest = await (await fetch(new URL("manifest.json", engineBase), { cache: "no-cache" })).json();
  const done = countDownloads(engineBase, manifest.sizes ?? {});
  const pyodideBase = new URL(`${manifest.pyodideDir ?? "pyodide"}/`, engineBase).href;
  // Native import() bypasses fetch. Import the exact verified bytes, including
  // the Emscripten loader, and give Pyodide its normal base for relative assets.
  const loadModule = async (name: string) => {
    const data = await (await fetch(pyodideBase + name)).arrayBuffer();
    const url = URL.createObjectURL(new Blob([data], { type: "text/javascript" }));
    try {
      return await import(/* @vite-ignore */ url);
    } finally {
      URL.revokeObjectURL(url);
    }
  };
  const [{ loadPyodide }, { default: createPyodideModule }] =
    await Promise.all([loadModule("pyodide.mjs"), loadModule("pyodide.asm.mjs")]);
  // The wheels download while Python starts, so the bar fills as one download.
  const read = async (path: string) => {
    const res = await fetch(new URL(path, engineBase));
    if (!res.ok) throw new Error(`${path}: HTTP ${res.status}`);
    return new Uint8Array(await res.arrayBuffer());
  };
  const wheels = new Map<string, Promise<Uint8Array>>(manifest.wheels.map((w) => [`wheels/${w}`, read(`wheels/${w}`)]));
  for (const p of wheels.values()) p.catch(() => {});
  const py: Pyodide = await loadPyodide({ indexURL: pyodideBase, createPyodideModule });
  const timings: Record<string, number> = { pyodide: Math.round(performance.now() - t0) };
  progress({ step: "storage" });

  let t = performance.now();
  py.FS.mkdirTree(DATA);
  py.FS.mount(py.FS.filesystems.IDBFS, {}, DATA);
  await syncfs(py, true);
  timings.storage = Math.round(performance.now() - t);

  const fetched = (path: string) => wheels.get(path) ?? read(path);
  Object.assign(timings, await installEngine(py, manifest, fetched, bxhostSource, `${DATA}/bx.db`, "bx", undefined, (step) => progress({ step })));
  done();
  await syncfs(py, false); // a database converted from an older bxapi is stored at once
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
