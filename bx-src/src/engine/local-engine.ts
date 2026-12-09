import type { Command, CommandOutcome, Engine, EngineInfo, SessionStarted } from "./types";

type Reply = { id: number; ok: true; result: unknown } | { id: number; ok: false; error: string };

/** Runs osrlib in a Web Worker under Pyodide. Requests are answered in order, one at a time. */
export class LocalEngine implements Engine {
  private worker: Worker;
  private nextId = 1;
  private pending = new Map<number, { resolve: (v: unknown) => void; reject: (e: Error) => void }>();

  constructor(private engineBase = new URL("engine/", document.baseURI).href) {
    this.worker = new Worker(new URL("./engine.worker.ts", import.meta.url), { type: "module" });
    this.worker.onmessage = (e: MessageEvent<Reply>) => {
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
  }

  private request<T>(op: string, ...args: unknown[]): Promise<T> {
    return new Promise((resolve, reject) => {
      const id = this.nextId++;
      this.pending.set(id, { resolve: resolve as (v: unknown) => void, reject });
      this.worker.postMessage({ id, op, args });
    });
  }

  boot(): Promise<EngineInfo> {
    return this.request("boot", this.engineBase);
  }
  newSession(adventureDocument: string, seed: number): Promise<SessionStarted> {
    return this.request("new_session", adventureDocument, seed);
  }
  sendCommand(command: Command, includeView = true): Promise<CommandOutcome> {
    return this.request("send_command", command, includeView);
  }
  save(): Promise<string> {
    return this.request("save");
  }
  load(saveDocument: string): Promise<SessionStarted> {
    return this.request("load", saveDocument);
  }
}
