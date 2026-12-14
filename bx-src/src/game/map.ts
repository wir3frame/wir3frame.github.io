// The party's map, as the 3D view and the area map draw it: built from the player view's
// `explored` levels, plus what the party has learned about doors by trying them (stuck, locked),
// which the view doesn't keep.
import type { AnyCommand, CommandOutcome, ExploredLevelView, PlayerView } from "../engine/api";
import { type Dir, type DoorLook, type Edge, type Level, edgeKey } from "../view3d/map";
import type { LevelSetPieces } from "../module/setpiece-place";
import type { LevelSpec } from "../engine/bxapi";

/** What trying a door taught the party, keyed by `doorRef`. */
export interface DoorLore {
  stuck?: boolean;
  locked?: boolean;
}
export type LoreBook = Record<string, DoorLore>;

export const cellKey = (x: number, y: number) => `${x},${y}`;

/** A door's key in the lore book: its dungeon, level and canonical edge key. */
export function doorRef(dungeon: string, level: number, x: number, y: number, dir: Dir): string {
  return `${dungeon}:${level}:${edgeKey(x, y, dir)}`;
}

/** The explored level the party stands on, or null in town. */
export function currentLevel(view: PlayerView): ExploredLevelView | null {
  const loc = view.location;
  if (loc.kind !== "dungeon") return null;
  return view.explored.find((l) => l.dungeon_id === loc.dungeon_id && l.level_number === loc.level_number) ?? null;
}

/** Which of these installed adventures a game plays: its own by id, else the one of the same name. */
export function adventureOf(items: { id: string | null; name: string }[], id: string | null | undefined, name: string | undefined): string | null {
  return (items.find((a) => a.id && a.id === id) ?? items.find((a) => a.name === name))?.id ?? null;
}

/** The features the party can work from where it stands (a lever, a bell): the engine doesn't know any other. */
export function usableHere(view: PlayerView) {
  return (currentLevel(view)?.features ?? []).filter((f) => f.use_label && !f.use_rejections.some((r) => r.code === "exploration.feature.unknown"));
}

export interface Here {
  dungeon: string;
  level: number;
  x: number;
  y: number;
  facing: Dir;
}

/** Where the party stands and which way it faces, or null in town. */
export function here(view: PlayerView): Here | null {
  const loc = view.location;
  if (loc.kind !== "dungeon" || !loc.position || !loc.dungeon_id || loc.level_number == null) return null;
  return { dungeon: loc.dungeon_id, level: loc.level_number, x: loc.position[0], y: loc.position[1], facing: (loc.facing ?? "north") as Dir };
}

/** How a door looks to the party: the view's state plus the lore book. */
export function doorLook(edge: { door_open: boolean | null; door_wedged: boolean | null; door_held: boolean | null; door_wizard_locked: boolean | null }, lore: DoorLore | undefined): DoorLook {
  return {
    open: !!edge.door_open,
    wedged: !!edge.door_wedged,
    held: !!edge.door_held || !!edge.door_wizard_locked,
    locked: !edge.door_open && !!lore?.locked,
    stuck: !edge.door_open && !!lore?.stuck,
  };
}

/** The level as the party knows it: known cells, and only the edges the view lists. */
export function levelFromView(ex: ExploredLevelView, lore: LoreBook = {}): Level {
  const known = new Set(ex.cells.map(([x, y]) => cellKey(x, y)));
  let width = 1;
  let height = 1;
  for (const [x, y] of ex.cells) {
    width = Math.max(width, x + 1);
    height = Math.max(height, y + 1);
  }
  const edges: Record<string, Edge> = {};
  for (const [key, e] of Object.entries(ex.edges)) {
    if (!e) continue;
    const kind = e.kind === "door" ? "door" : e.kind === "open" ? "open" : "wall";
    const edge: Edge = { kind };
    if (kind === "door") edge.look = doorLook(e, lore[`${ex.dungeon_id}:${ex.level_number}:${key}`]);
    edges[key] = edge;
  }
  // An open edge where two areas meet gets an arch. The view lists only the cells the party has
  // walked in each area, so a cell with no area may be a room cell not yet walked: those edges stay
  // open, else every room would be gridded with arches between walked and unwalked cells.
  const areaOf = new Map<string, string>();
  for (const area of ex.areas) for (const [x, y] of area.cells) areaOf.set(cellKey(x, y), area.id);
  const arches = new Set<string>();
  for (const [key, e] of Object.entries(edges)) {
    if (e.kind !== "open") continue;
    const m = /^(\d+),(\d+):(north|west)$/.exec(key);
    if (!m) continue;
    const x = Number(m[1]);
    const y = Number(m[2]);
    const other = m[3] === "north" ? cellKey(x, y - 1) : cellKey(x - 1, y);
    if (!known.has(other)) continue;
    const here = areaOf.get(cellKey(x, y));
    const there = areaOf.get(other);
    if (here && there && here !== there) arches.add(key);
  }
  const stairs = ex.transitions.map((t) => ({ x: t.position[0], y: t.position[1], kind: t.kind === "stairs_up" ? ("up" as const) : ("down" as const) }));
  return { width, height, edges, known, entrance: ex.entrance ?? undefined, arches, stairs };
}

/** The kind of the edge on side `dir` of cell (x, y), as the party knows it: unknown if the view doesn't list it. */
export function sideOf(ex: ExploredLevelView, x: number, y: number, dir: Dir) {
  return ex.edges[edgeKey(x, y, dir)];
}

const DOOR_DIRS: Record<string, true> = { open_door: true, force_door: true, pick_lock: true };

/**
 * Update the lore book from a command and its outcome. A refused `open_door` tells the party the
 * door is stuck or locked; door events say when that changes.
 */
export function learnDoors(lore: LoreBook, before: Here | null, cmd: AnyCommand, outcome: CommandOutcome): boolean {
  let changed = false;
  const set = (ref: string, patch: DoorLore) => {
    lore[ref] = { ...lore[ref], ...patch };
    changed = true;
  };
  if (before && DOOR_DIRS[cmd.command_type] && "direction" in cmd) {
    const ref = doorRef(before.dungeon, before.level, before.x, before.y, cmd.direction as Dir);
    for (const r of outcome.rejections) {
      if (r.code === "exploration.door.stuck") set(ref, { stuck: true });
      if (r.code === "exploration.door.locked") set(ref, { locked: true });
      if (r.code === "exploration.door.not_stuck") set(ref, { stuck: false });
      if (r.code === "exploration.lock.not_locked") set(ref, { locked: false });
    }
  }
  for (const e of outcome.events) {
    if (e.event_type !== "door") continue;
    const dungeon = e.dungeon_id ?? before?.dungeon;
    const level = e.level_number ?? before?.level;
    if (!dungeon || level == null) continue;
    const ref = doorRef(dungeon, level, e.x, e.y, e.direction as Dir);
    switch (e.code) {
      case "exploration.door.stuck":
        set(ref, { stuck: true });
        break;
      case "exploration.door.forced":
      case "exploration.door.opened":
        set(ref, { stuck: false, locked: false });
        break;
      case "exploration.door.unlocked":
        set(ref, { locked: false });
        break;
      case "exploration.door.pick_failed":
      case "exploration.door.locked":
        set(ref, { locked: true });
        break;
    }
  }
  return changed;
}

/**
 * Lay a level's set pieces over the party's map of it (module/setpiece-place.ts): their things, and
 * the cells they close drawn as the author made them, open to the rest of the room, instead of the
 * walls osrlib plays round them. Those walls also stop the party's light, so once the party knows a
 * cell of a set piece's room, the whole room is drawn from the adventure (`authored`), as the light
 * would show it with no walls in the way. The camera still can't step into a closed cell: those edges
 * are `solid`, as osrlib's walls are.
 */
export function withSetPieces(level: Level, sp: LevelSetPieces, authored: LevelSpec): Level {
  if (!sp.props.length && !sp.closed.size) return level;
  const known = new Set(level.known ?? []);
  const edges = { ...level.edges };
  let { width, height } = level;
  const rooms = authored.areas.filter((a) => sp.rooms.has(a.id) && a.cells.some(([x, y]) => level.known?.has(cellKey(x, y))));
  for (const a of rooms)
    for (const [x, y] of a.cells) {
      known.add(cellKey(x, y));
      width = Math.max(width, x + 1);
      height = Math.max(height, y + 1);
      for (const d of ["north", "east", "south", "west"] as const) {
        const k = edgeKey(x, y, d);
        if (sp.walls.has(k)) edges[k] = { kind: "open" };
        else if (edges[k]) continue;
        else {
          const e = authored.edges[k];
          edges[k] = e?.kind === "door" ? { kind: "door", look: { open: !!e.door?.starts_open } } : e?.kind === "open" ? { kind: "open" } : { kind: "wall" };
        }
      }
    }
  return { ...level, width, height, edges, known, props: sp.props, solid: sp.walls };
}
