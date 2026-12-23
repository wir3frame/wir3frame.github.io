// Boot the vendored engine under Node for tests and tools: the same wheels and bxhost.py the browser uses.
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { loadPyodide } from "pyodide";
import type { ApiResponse, Transport } from "../src/engine/api";
import { BxApi } from "../src/engine/api";
import { type EngineManifest, installEngine } from "../src/engine/install";

const ROOT = join(import.meta.dirname, "..");
const ENGINE = join(ROOT, "public", "engine");

export interface HostResponse {
  status: number;
  headers: Record<string, string>;
  body: string;
}

/** `maxParty` overrides BX's limits of six characters and nine members: the conformance test checks bxapi as published, with its 20. */
export async function bootNodeEngine(database = ":memory:", client = "bx", maxParty?: number) {
  const manifest = JSON.parse(await readFile(join(ENGINE, "manifest.json"), "utf8")) as EngineManifest;
  const py = await loadPyodide({ indexURL: join(ENGINE, manifest.pyodideDir) + "/" });
  const bxhost = await readFile(join(ROOT, "engine", "bxhost.py"), "utf8");
  const timings = await installEngine(py, manifest, async (p) => new Uint8Array(await readFile(join(ENGINE, p))), bxhost, database, client, maxParty);
  const host = py.pyimport("bxhost");
  async function request(method: string, path: string, opts: { query?: string; body?: unknown; role?: string } = {}) {
    const body = opts.body === undefined ? undefined : JSON.stringify(opts.body);
    const r = await host.request(method, path, opts.query ?? "", body, opts.role ?? "player");
    const out = r.toJs({ dict_converter: Object.fromEntries }) as HostResponse;
    r.destroy();
    return out;
  }
  // The same typed client the browser uses, over an in-process transport.
  const transport: Transport = {
    async request(req) {
      const r = await host.request(req.method, req.path, req.query, req.body, req.role);
      const out = r.toJs({ dict_converter: Object.fromEntries }) as ApiResponse;
      r.destroy();
      return out;
    },
  };
  const api = new BxApi(transport, "referee");
  /** The game's own client: commands go as the player unless they ask for the referee. */
  const player = new BxApi(transport, "player");
  return { py, manifest, timings, request, api, player };
}
