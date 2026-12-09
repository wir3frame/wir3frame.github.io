// The Engine interface: every part of the UI talks to the rules through this, using bxapi's JSON shapes.
// LocalEngine runs osrlib in a worker; a RemoteEngine (hosted bxapi) can implement the same interface later.
// osrlib's own types are generated from its pydantic models into ./osrlib.ts (`npm run types`).
import type { Command, GameEvent, PlayerView, Rejection, SessionMode } from "./osrlib";

export type * from "./osrlib";

export interface CommandOutcome {
  accepted: boolean;
  rejections: Rejection[];
  events: GameEvent[];
  /** The engine's English text for each event, in order. */
  messages: string[];
  mode: SessionMode;
  revision: number;
  view?: PlayerView;
}

export interface SessionStarted {
  mode: SessionMode;
  revision: number;
  view: PlayerView;
}

export interface EngineInfo {
  python: string;
  pydantic: string;
  pyodide: string;
  osrlib: string;
  timings: Record<string, number>;
}

export interface Engine {
  boot(): Promise<EngineInfo>;
  newSession(adventureDocument: string, seed: number): Promise<SessionStarted>;
  sendCommand(command: Command, includeView?: boolean): Promise<CommandOutcome>;
  save(): Promise<string>;
  load(saveDocument: string): Promise<SessionStarted>;
}
