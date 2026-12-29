// The editor's document model: plain functions over an osrlib adventure document. The editor keeps
// one document in memory and changes it only through these, so they can be tested in Node without a
// screen. Coordinates follow osrlib: x east and y south from (0, 0) at the northwest corner; an
// edge is keyed "x,y:north" or "x,y:west", and a missing edge is a wall.
import type { Adventure, AreaSpec, DoorSpec, DungeonSpec, FeatureSpec, LevelSpec, TransitionSpec } from "../engine/bxapi";
import type { AdventureDocument } from "../engine/api";
import { type Dir, edgeKey } from "../view3d/map";

export type { Dir };
export type Cell = [number, number];

/** What a painted edge becomes. "wall" removes the entry. */
export type EdgePaint = "wall" | "open" | "door" | "secret" | "locked" | "stuck";

export const MAX_SIZE = 40;
export const SCHEMA_VERSION = 4;
export const ENGINE_VERSION = "2.36.0";

/** The size of a new level, in cells. */
export const DEFAULT_SIZE = 21;

export function blankLevel(number: number, width = DEFAULT_SIZE, height = DEFAULT_SIZE): LevelSpec {
  return {
    number,
    width,
    height,
    edges: {},
    areas: [],
    features: [],
    transitions: [],
    wandering: { chance_in_six: 1, interval_turns: 2, table: null, enabled: true },
    entrance: number === 1 ? [0, 0] : null,
    name: `Level ${number}`,
    description: "",
    referee_notes: "",
    guidance: "",
    light: "dark",
  };
}

export function blankDungeon(id: string, name: string): DungeonSpec {
  return { id, name, description: "", referee_notes: "", levels: [blankLevel(1)] };
}

/** A new adventure: a town and one dungeon with one empty level. */
export function blankAdventure(name: string): AdventureDocument {
  const payload: Adventure = {
    name,
    description: "",
    hooks: [],
    author: "",
    based_on: "",
    license_notice: "",
    document_version: "",
    cover: "",
    party: { min_level: 1, max_level: 3, min_size: 1, max_size: 6 },
    referee_sections: [],
    roster: [],
    characters: [],
    town: { name: "Town", description: "", description_when: [], referee_notes: "", services: ["equipment", "temple healing", "treasure buyers"], offered_services: [], features: [], travel_turns: { dungeon: 1 }, healing_prices: {}, retainers: null },
    dungeons: [blankDungeon("dungeon", "The Dungeon")],
    monsters: [],
    items: [],
    spells: [],
    triggers: [],
    quests: [],
    start_hour: 8,
    dawn_hour: 6,
    dusk_hour: 18,
    setting: null,
    placement: null,
  };
  return { kind: "adventure", schema_version: SCHEMA_VERSION, engine_version: ENGINE_VERSION, payload } as unknown as AdventureDocument;
}

export const payloadOf = (doc: AdventureDocument) => doc.payload as unknown as Adventure;

export function levelOf(doc: AdventureDocument, dungeonId: string, number: number): LevelSpec | undefined {
  return payloadOf(doc).dungeons.find((d) => d.id === dungeonId)?.levels.find((l) => l.number === number);
}

/** A fresh id for something in a list, from a base name: "room", "room-2", "room-3"… */
export function freshId(base: string, taken: Iterable<string>): string {
  const have = new Set(taken);
  const stem = base.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "id";
  if (!have.has(stem)) return stem;
  for (let i = 2; ; i++) if (!have.has(`${stem}-${i}`)) return `${stem}-${i}`;
}

export function addDungeon(doc: AdventureDocument, name: string): DungeonSpec {
  const p = payloadOf(doc);
  const d = blankDungeon(freshId(name, p.dungeons.map((x) => x.id)), name);
  p.dungeons.push(d);
  // On a map it's the hexes between that say how far a dungeon is.
  if (!p.setting) p.town.travel_turns[d.id] = 1;
  return d;
}

export function removeDungeon(doc: AdventureDocument, id: string) {
  const p = payloadOf(doc);
  if (p.dungeons.length <= 1) throw new Error("An adventure needs at least one dungeon.");
  p.dungeons = p.dungeons.filter((d) => d.id !== id) as Adventure["dungeons"];
  delete p.town.travel_turns[id];
  delete p.placement?.dungeons[id];
}

export function addLevel(dungeon: DungeonSpec, width = DEFAULT_SIZE, height = DEFAULT_SIZE): LevelSpec {
  const n = Math.max(0, ...dungeon.levels.map((l) => l.number)) + 1;
  const l = blankLevel(n, width, height);
  dungeon.levels.push(l);
  return l;
}

export function removeLevel(dungeon: DungeonSpec, number: number) {
  if (dungeon.levels.length <= 1) throw new Error("A dungeon needs at least one level.");
  dungeon.levels = dungeon.levels.filter((l) => l.number !== number) as DungeonSpec["levels"];
}

const inside = (l: LevelSpec, x: number, y: number) => x >= 0 && y >= 0 && x < l.width && y < l.height;

/** The edge on a cell's side, or null on the level's boundary (always a wall). */
export function edgeAt(l: LevelSpec, x: number, y: number, dir: Dir) {
  const key = edgeKey(x, y, dir);
  const m = /^(-?\d+),(-?\d+):(north|west)$/.exec(key)!;
  const [ex, ey] = [Number(m[1]), Number(m[2])];
  // The far side of the edge must be on the level too.
  const other: Cell = m[3] === "north" ? [ex, ey - 1] : [ex - 1, ey];
  if (!inside(l, ex, ey) || !inside(l, other[0], other[1])) return null;
  return { key, edge: l.edges[key] ?? null };
}

/** Paint one edge. Boundary edges stay walls. Returns whether anything changed. */
export function paintEdge(l: LevelSpec, x: number, y: number, dir: Dir, paint: EdgePaint): boolean {
  const at = edgeAt(l, x, y, dir);
  if (!at) return false;
  const before = JSON.stringify(l.edges[at.key] ?? null);
  if (paint === "wall") delete l.edges[at.key];
  else if (paint === "open") l.edges[at.key] = { kind: "open", door: null };
  else {
    const door: DoorSpec = { kind: paint === "secret" ? "secret" : "normal", stuck: paint === "stuck", locked: paint === "locked", starts_open: false, requires: null, key_item_id: null, wizard_lock_level: null };
    l.edges[at.key] = { kind: "door", door };
  }
  return JSON.stringify(l.edges[at.key] ?? null) !== before;
}

/** Change a door's settings in place (it must already be a door). */
export function setDoor(l: LevelSpec, key: string, change: Partial<DoorSpec>) {
  const e = l.edges[key];
  if (e?.kind !== "door" || !e.door) return;
  e.door = { ...e.door, ...change };
}

/** What a door is, as the editor's door panel picks it. osrlib keeps these as separate settings (a
 * door may be locked and stuck); the panel shows the strongest and sets one at a time. */
export type DoorType = "normal" | "secret" | "stuck" | "locked" | "magic";

export const DOOR_TYPES: [DoorType, string][] = [
  ["normal", "Normal"],
  ["stuck", "Stuck"],
  ["locked", "Locked"],
  ["magic", "Magically locked"],
  ["secret", "Secret"],
];

/** The caster level a new wizard lock gets: wizard lock is a second-level spell, first cast at 3rd. */
export const DEFAULT_WIZARD_LOCK = 3;

export function doorType(d: DoorSpec): DoorType {
  if (d.wizard_lock_level) return "magic";
  if (d.locked) return "locked";
  if (d.stuck) return "stuck";
  if (d.kind === "secret") return "secret";
  return "normal";
}

/** Make a door one type. A key stays only on a locked door, and a wizard lock only on a magic one. */
export function setDoorType(l: LevelSpec, key: string, type: DoorType) {
  const e = l.edges[key];
  if (e?.kind !== "door" || !e.door) return;
  const d = e.door;
  e.door = {
    ...d,
    kind: type === "secret" ? "secret" : "normal",
    stuck: type === "stuck",
    locked: type === "locked",
    key_item_id: type === "locked" ? d.key_item_id : null,
    wizard_lock_level: type === "magic" ? (d.wizard_lock_level ?? DEFAULT_WIZARD_LOCK) : null,
  };
}

/** Open every edge between the given cells: painting a room or a passage in one stroke. */
export function carve(l: LevelSpec, cells: Cell[]) {
  const set = new Set(cells.map(([x, y]) => `${x},${y}`));
  for (const [x, y] of cells) {
    for (const [dir, nx, ny] of [["east", x + 1, y], ["south", x, y + 1]] as const) {
      if (set.has(`${nx},${ny}`) && l.edges[edgeKey(x, y, dir)]?.kind !== "door") paintEdge(l, x, y, dir, "open");
    }
  }
}

/** Wall every side of a cell: turning it back into solid rock. */
export function fill(l: LevelSpec, x: number, y: number) {
  for (const d of ["north", "east", "south", "west"] as const) paintEdge(l, x, y, d, "wall");
}

/** A cell is floor when any of its sides is passable, or it is the entrance, stairs or part of an area. */
export function isFloor(l: LevelSpec, x: number, y: number): boolean {
  if (l.entrance && l.entrance[0] === x && l.entrance[1] === y) return true;
  if (l.areas.some((a) => a.cells.some(([ax, ay]) => ax === x && ay === y))) return true;
  if (l.transitions.some((t) => t.position[0] === x && t.position[1] === y)) return true;
  return (["north", "east", "south", "west"] as const).some((d) => {
    const at = edgeAt(l, x, y, d);
    return !!at?.edge;
  });
}

export function areaAt(l: LevelSpec, x: number, y: number): AreaSpec | undefined {
  return l.areas.find((a) => a.cells.some(([ax, ay]) => ax === x && ay === y));
}

export function newArea(l: LevelSpec, name: string, cells: Cell[]): AreaSpec {
  for (const [x, y] of cells) unassign(l, x, y);
  const a: AreaSpec = {
    id: freshId(name, l.areas.map((x) => x.id)),
    name,
    description: "",
    description_when: [],
    referee_notes: "",
    cells: cells.map(([x, y]) => [x, y] as Cell) as AreaSpec["cells"],
    encounter: null,
    features: [],
    trap: null,
    treasure: null,
  };
  l.areas.push(a);
  carve(l, a.cells);
  return a;
}

/** Take a cell out of whatever area holds it; an area left with no cells goes. */
export function unassign(l: LevelSpec, x: number, y: number) {
  for (const a of l.areas) a.cells = a.cells.filter(([ax, ay]) => ax !== x || ay !== y) as AreaSpec["cells"];
  l.areas = l.areas.filter((a) => a.cells.length > 0);
}

/** Add a cell to an area (taking it from any other), and open it to the area's other cells. */
export function assign(l: LevelSpec, areaId: string, x: number, y: number) {
  const a = l.areas.find((z) => z.id === areaId);
  if (!a || !inside(l, x, y)) return;
  if (a.cells.some(([ax, ay]) => ax === x && ay === y)) return;
  for (const b of l.areas) if (b !== a) b.cells = b.cells.filter(([bx, by]) => bx !== x || by !== y) as AreaSpec["cells"];
  l.areas = l.areas.filter((b) => b === a || b.cells.length > 0);
  a.cells.push([x, y]);
  carve(l, a.cells);
}

export function removeArea(l: LevelSpec, id: string) {
  l.areas = l.areas.filter((a) => a.id !== id);
}

/** Every feature id on a level, in areas and loose. */
const featureIds = (l: LevelSpec) => [...l.features, ...l.areas.flatMap((a) => a.features)].map((f) => f.id);

export function addFeature(l: LevelSpec, x: number, y: number, kind: FeatureSpec["kind"] = "custom"): FeatureSpec {
  const f: FeatureSpec = {
    id: freshId(kind === "treasure_cache" ? "cache" : "feature", featureIds(l)),
    kind,
    description: kind === "treasure_cache" ? "A hidden cache." : "Something of note.",
    referee_notes: "",
    cell: [x, y],
    item_ids: [],
    magic_item_ids: [],
    magic_items: [],
    coins: { pp: 0, gp: 0, ep: 0, sp: 0, cp: 0 },
    valuables: [],
    trap: null,
    hidden: false,
  } as unknown as FeatureSpec;
  // `guarded` is left out: osrlib takes it only on a treasure cache, and works it out by default.
  // A feature in an area belongs to the area, as osrlib keys it.
  (areaAt(l, x, y)?.features ?? l.features).push(f);
  return f;
}

export function featuresAt(l: LevelSpec, x: number, y: number): FeatureSpec[] {
  return [...l.features, ...l.areas.flatMap((a) => a.features)].filter((f) => f.cell && f.cell[0] === x && f.cell[1] === y);
}

export function removeFeature(l: LevelSpec, id: string) {
  l.features = l.features.filter((f) => f.id !== id);
  for (const a of l.areas) a.features = a.features.filter((f) => f.id !== id);
}

export function transitionsAt(l: LevelSpec, x: number, y: number): TransitionSpec[] {
  return l.transitions.filter((t) => t.position[0] === x && t.position[1] === y);
}

/**
 * Stairs between two levels of a dungeon, both ways: down from (x, y) on the upper level to
 * (tx, ty) on the lower, and up again.
 */
export function addStairs(d: DungeonSpec, upper: number, x: number, y: number, lower: number, tx: number, ty: number) {
  const a = d.levels.find((l) => l.number === upper);
  const b = d.levels.find((l) => l.number === lower);
  if (!a || !b) throw new Error("Both levels must exist.");
  const down = lower > upper;
  a.transitions.push({ kind: down ? "stairs_down" : "stairs_up", position: [x, y], side: null, to_dungeon_id: d.id, to_level_number: lower, to_position: [tx, ty], to_facing: "south", requires: null, hidden: false });
  b.transitions.push({ kind: down ? "stairs_up" : "stairs_down", position: [tx, ty], side: null, to_dungeon_id: d.id, to_level_number: upper, to_position: [x, y], to_facing: "south", requires: null, hidden: false });
}

export function removeTransitionsAt(l: LevelSpec, x: number, y: number) {
  l.transitions = l.transitions.filter((t) => t.position[0] !== x || t.position[1] !== y);
}

/** Change a level's size. Anything outside the new bounds goes. */
export function resize(l: LevelSpec, width: number, height: number) {
  width = Math.max(1, Math.min(MAX_SIZE, Math.round(width)));
  height = Math.max(1, Math.min(MAX_SIZE, Math.round(height)));
  l.width = width;
  l.height = height;
  const ok = (x: number, y: number) => x >= 0 && y >= 0 && x < width && y < height;
  for (const key of Object.keys(l.edges)) {
    const m = /^(-?\d+),(-?\d+):(north|west)$/.exec(key);
    if (!m) continue;
    const [x, y] = [Number(m[1]), Number(m[2])];
    const [ox, oy] = m[3] === "north" ? [x, y - 1] : [x - 1, y];
    if (!ok(x, y) || !ok(ox, oy)) delete l.edges[key];
  }
  for (const a of l.areas) a.cells = a.cells.filter(([x, y]) => ok(x, y)) as AreaSpec["cells"];
  l.areas = l.areas.filter((a) => a.cells.length > 0);
  for (const a of l.areas) a.features = a.features.filter((f) => !f.cell || ok(f.cell[0], f.cell[1]));
  l.features = l.features.filter((f) => !f.cell || ok(f.cell[0], f.cell[1]));
  l.transitions = l.transitions.filter((t) => ok(t.position[0], t.position[1]));
  if (l.entrance && !ok(l.entrance[0], l.entrance[1])) l.entrance = [0, 0];
}

/** Set or clear a treasure cache's `guarded`; other features may not carry it. */
export function setGuarded(f: FeatureSpec, guarded: boolean | null) {
  const g = f as { guarded?: boolean };
  if (guarded === null || f.kind !== "treasure_cache") delete g.guarded;
  else g.guarded = guarded;
}

/**
 * osrlib reports some content errors as text, not a field location: "dungeon level 1: feature
 * 'cache' sets …". Find the level and the area, feature or cell the line names.
 */
export function locateText(doc: AdventureDocument, line: string): Spot {
  const spot: Spot = { label: line.split(":")[0] ?? "adventure" };
  const lvl = /level (\d+)/.exec(line);
  const names = [...line.matchAll(/'([^']+)'/g)].map((m) => m[1]!);
  const cellM = /\((\d+), ?(\d+)\)/.exec(line);
  for (const d of payloadOf(doc).dungeons) {
    if (/dungeon '([^']+)'/.test(line) && !line.includes(`'${d.id}'`)) continue;
    for (const l of d.levels) {
      if (lvl && l.number !== Number(lvl[1])) continue;
      for (const n of names) {
        const a = l.areas.find((x) => x.id === n);
        const f = [...l.features, ...l.areas.flatMap((x) => x.features)].find((x) => x.id === n);
        const cell = f?.cell ?? a?.cells[0];
        if (cell) return { ...spot, dungeon: d.id, level: l.number, cell };
      }
      if (lvl) return { ...spot, dungeon: d.id, level: l.number, cell: cellM ? [Number(cellM[1]), Number(cellM[2])] : undefined };
    }
  }
  return spot;
}

/** Where a validation error points, as far as the map goes. */
export interface Spot {
  dungeon?: string;
  level?: number;
  cell?: Cell;
  /** A readable path, e.g. "The Dungeon › Level 1 › Guard room › encounter". */
  label: string;
}

/**
 * Turn an error's location (osrlib's `loc`, e.g. ["payload", "dungeons", 0, "levels", 1, "areas",
 * 2, "encounter"]) into a place on the map, so clicking the error can jump to the cell.
 */
export function locate(doc: AdventureDocument, loc: (string | number)[]): Spot {
  const p = payloadOf(doc);
  const path = loc[0] === "payload" || loc[0] === "body" ? loc.slice(loc[1] === "payload" ? 2 : 1) : loc;
  const words: string[] = [];
  const spot: Spot = { label: "" };
  if (path[0] === "dungeons" && typeof path[1] === "number") {
    const d = p.dungeons[path[1]];
    words.push(d?.name ?? `dungeon ${path[1] + 1}`);
    spot.dungeon = d?.id;
    if (d && path[2] === "levels" && typeof path[3] === "number") {
      const l = d.levels[path[3]];
      words.push(l?.name || `Level ${path[3] + 1}`);
      spot.level = l?.number;
      const rest = path.slice(4);
      if (l) {
        if (rest[0] === "areas" && typeof rest[1] === "number") {
          const a = l.areas[rest[1]];
          words.push(a?.name || `area ${rest[1] + 1}`);
          spot.cell = a?.cells[0];
          if (a && rest[2] === "cells" && typeof rest[3] === "number") spot.cell = a.cells[rest[3]] ?? spot.cell;
          if (a && rest[2] === "features" && typeof rest[3] === "number") spot.cell = a.features[rest[3]]?.cell ?? spot.cell;
          words.push(...rest.slice(2).map(String));
        } else if (rest[0] === "features" && typeof rest[1] === "number") {
          spot.cell = l.features[rest[1]]?.cell ?? undefined;
          words.push(`feature ${l.features[rest[1]]?.id ?? rest[1]}`, ...rest.slice(2).map(String));
        } else if (rest[0] === "transitions" && typeof rest[1] === "number") {
          spot.cell = l.transitions[rest[1]]?.position;
          words.push(`stairs ${rest[1] + 1}`, ...rest.slice(2).map(String));
        } else if (rest[0] === "edges" && typeof rest[1] === "string") {
          const m = /^(-?\d+),(-?\d+):/.exec(rest[1]);
          if (m) spot.cell = [Number(m[1]), Number(m[2])];
          words.push(`edge ${rest[1]}`, ...rest.slice(2).map(String));
        } else if (rest[0] === "entrance") {
          spot.cell = l.entrance ?? undefined;
          words.push("entrance");
        } else words.push(...rest.map(String));
      }
    } else words.push(...path.slice(2).map(String));
  } else words.push(...path.map(String));
  spot.label = words.filter(Boolean).join(" › ") || "adventure";
  return spot;
}

/** Bundle a copy of a built-in template, with a fresh id and name. */
export function customCopy(kind: "monsters" | "items" | "spells", doc: AdventureDocument, t: Record<string, unknown>, name: string): Record<string, unknown> {
  const p = payloadOf(doc);
  const list = (kind === "monsters" ? p.monsters : kind === "items" ? p.items : p.spells) as unknown as { id: string }[];
  const base = name.toLowerCase().replace(/[^a-z0-9]+/g, "_").replace(/^_|_$/g, "") || "custom";
  const id = freshId(base, list.map((x) => x.id));
  const copy: Record<string, unknown> = { ...JSON.parse(JSON.stringify(t)), id, name, overrides_applied: [] };
  // Display names stay the original's ("gnoll", "gnolls") until the author renames the copy.
  // A custom monster is its own family, so the module can choose how it's drawn.
  if (kind === "monsters") copy.family_id = id;
  list.push(copy as { id: string });
  return copy;
}
