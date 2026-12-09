// The Engine interface: every part of the UI talks to the rules through this, using bxapi's JSON shapes.
// LocalEngine runs osrlib in a worker; a RemoteEngine (hosted bxapi) can implement the same interface later.
// Types are hand-written for now; Phase 1 generates them from osrlib's pydantic models.

export interface Rejection {
  code: string;
  [key: string]: unknown;
}

export interface GameEvent {
  code?: string;
  event_type?: string;
  [key: string]: unknown;
}

export interface Location {
  kind: "town" | "dungeon";
  dungeon_id?: string;
  level_number?: number;
  position?: [number, number];
  facing?: "north" | "east" | "south" | "west";
}

/** osrlib's PlayerView, loosely typed until generated types land. */
export interface PlayerView {
  location?: Location;
  party?: Array<{ id: string; name: string; class_id: string; current_hp: number; [key: string]: unknown }>;
  [key: string]: unknown;
}

export interface Command {
  command_type: string;
  [key: string]: unknown;
}

export interface CommandOutcome {
  accepted: boolean;
  rejections: Rejection[];
  events: GameEvent[];
  messages: string[];
  mode: string;
  revision: number;
  view?: PlayerView;
}

export interface SessionStarted {
  mode: string;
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
