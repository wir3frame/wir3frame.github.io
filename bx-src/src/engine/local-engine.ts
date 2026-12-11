import type { ApiRequest, ApiResponse, BootProgress, EngineInfo, Transport } from "./api";

type Reply = { id: number; ok: true; result: unknown } | { id: number; ok: false; error: string } | { id?: undefined; progress: BootProgress };

/** BX is already running bxapi in another tab of this browser. */
export class EngineInUseError extends Error {
  constructor() {
    super("BX is open in another tab. Close it there to play here: two tabs would overwrite each other's saves.");
  }
}

/**
 * Runs bxapi in a Web Worker under Pyodide, with its database in IndexedDB. Requests are answered in
 * order, one at a time. Only one tab may run the engine, because each tab's worker keeps its own copy
 * of the database in memory and writes it back whole.
 */
export class LocalTransport implements Transport {
  private worker: Worker | null = null;
  private nextId = 1;
  private pending = new Map<number, { resolve: (v: unknown) => void; reject: (e: Error) => void }>();
  private booted: Promise<EngineInfo> | null = null;
  /** Told how the boot is going: set it before boot() to draw a progress bar. */
  onProgress: ((p: BootProgress) => void) | null = null;

  constructor(private engineBase = new URL("engine/", document.baseURI).href) {}

  /** Start the engine (once). Rejects with EngineInUseError when another tab has it. */
  boot(): Promise<EngineInfo> {
    this.booted ??= (async () => {
      await this.claimTab();
      this.worker = new Worker(new URL("./engine.worker.ts", import.meta.url), { type: "module" });
      this.worker.onmessage = (e: MessageEvent<Reply>) => {
        if (e.data.id === undefined) {
          if ("progress" in e.data) this.onProgress?.(e.data.progress);
          return;
        }
        const p = this.pending.get(e.data.id);
        if (!p) return;
        this.pending.delete(e.data.id);
        if (e.data.ok) p.resolve(e.data.result);
        else p.reject(new Error(e.data.error));
      };
      this.worker.onerror = (e) => {
        const err = new Error(e.message || "engine worker failed to load");
        for (const p of this.pending.values()) p.reject(err);
        this.pending.clear();
      };
      return this.send<EngineInfo>("boot", this.engineBase);
    })();
    return this.booted;
  }

  async request(req: ApiRequest): Promise<ApiResponse> {
    await this.boot();
    return this.send<ApiResponse>("request", req);
  }

  private send<T>(op: string, ...args: unknown[]): Promise<T> {
    return new Promise((resolve, reject) => {
      const id = this.nextId++;
      this.pending.set(id, { resolve: resolve as (v: unknown) => void, reject });
      this.worker!.postMessage({ id, op, args });
    });
  }

  /** Hold the "bx-engine" lock for as long as this page is open. */
  private claimTab(): Promise<void> {
    if (!navigator.locks) return Promise.resolve();
    return new Promise((resolve, reject) => {
      void navigator.locks.request("bx-engine", { ifAvailable: true }, (lock) => {
        if (!lock) {
          reject(new EngineInUseError());
          return;
        }
        resolve();
        return new Promise<void>(() => {}); // never released while the page lives
      });
    });
  }
}
