// LocalEngine worker: runs osrlib under Pyodide. Every request is {id, op, args}; every reply is
// {id, ok, result} or {id, ok: false, error}. The first "boot" request carries the URL of the
// vendored engine folder (public/engine/), because a worker can't see the page's base URL.
import bxcoreSource from "../../engine/bxcore.py?raw";

interface Manifest {
  pyodide: string;
  osrlib: string;
  osrlibWheel: string;
}

interface PyProxy {
  [name: string]: (...args: unknown[]) => unknown;
}

interface Pyodide {
  loadPackage(names: string[]): Promise<void>;
  pyimport(name: string): PyProxy;
  runPython(code: string): unknown;
  FS: { writeFile(path: string, data: string): void };
}

type Request = { id: number; op: string; args: unknown[] };

let ready: Promise<{ bxcore: PyProxy; info: unknown }> | null = null;

async function boot(engineBase: string) {
  const t0 = performance.now();
  const timings: Record<string, number> = {};
  const manifest: Manifest = await (await fetch(new URL("manifest.json", engineBase), { cache: "no-cache" })).json();

  const pyodideBase = new URL("pyodide/", engineBase).href;
  const { loadPyodide } = (await import(/* @vite-ignore */ pyodideBase + "pyodide.mjs")) as {
    loadPyodide(opts: { indexURL: string }): Promise<Pyodide>;
  };
  const py = await loadPyodide({ indexURL: pyodideBase });
  timings.pyodide = performance.now() - t0;

  let t = performance.now();
  await py.loadPackage(["pydantic", "micropip"]);
  timings.packages = performance.now() - t;

  t = performance.now();
  const micropip = py.pyimport("micropip");
  await (micropip.install as (url: string) => Promise<void>)(new URL(manifest.osrlibWheel, engineBase).href);
  timings.osrlib = performance.now() - t;

  t = performance.now();
  py.FS.writeFile("/home/pyodide/bxcore.py", bxcoreSource);
  const bxcore = py.pyimport("bxcore");
  timings.import = performance.now() - t;
  timings.total = performance.now() - t0;

  const versions = JSON.parse(
    py.runPython(
      "import json, sys, pydantic; json.dumps({'python': sys.version.split()[0], 'pydantic': pydantic.VERSION})",
    ) as string,
  );
  return { bxcore, info: { ...versions, pyodide: manifest.pyodide, osrlib: manifest.osrlib, timings } };
}

const call = (bxcore: PyProxy, name: string, ...args: unknown[]) => JSON.parse(bxcore[name]!(...args) as string);

self.onmessage = async (e: MessageEvent<Request>) => {
  const { id, op, args } = e.data;
  try {
    if (op === "boot") ready ??= boot(args[0] as string);
    if (!ready) throw new Error("engine not booted");
    const { bxcore, info } = await ready;
    let result: unknown;
    switch (op) {
      case "boot":
        result = info;
        break;
      case "new_session":
        result = call(bxcore, "new_session", args[0], args[1]);
        break;
      case "send_command":
        result = call(bxcore, "send_command", JSON.stringify(args[0]), args[1] ?? true);
        break;
      case "save":
        result = bxcore.save!() as string;
        break;
      case "load":
        result = call(bxcore, "load", args[0]);
        break;
      default:
        throw new Error(`unknown op ${op}`);
    }
    self.postMessage({ id, ok: true, result });
  } catch (err) {
    self.postMessage({ id, ok: false, error: err instanceof Error ? err.message : String(err) });
  }
};
