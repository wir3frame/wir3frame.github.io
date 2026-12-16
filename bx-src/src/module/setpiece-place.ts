// Where a set piece's things stand on the level, and the 10-foot cells they close while exploring.
//
// A set piece (module/setpiece.ts) is a battlefield of 5-foot squares for one room's encounter. It isn't
// tied to the map, so its open ground (all but the rock joined to its edge) is centred on the room.
// Its things then stand on the level's squares: the iso preview and the 3D view draw them there.
//
// Exploring, osrlib moves the party a whole 10-foot cell at a time, and only walls and doors stop it.
// So a cell with a large thing in it (a pillar, an altar, a brazier, a statue or a table) is closed:
// the walls between it and the rest of its room are taken out of the adventure osrlib plays
// (`closeSetPieceCells`), and put back when the adventure comes out again (`reopenSetPieceCells`), so
// the author's map never changes. A cell stays open when closing it would trap something: one with a
// door or a way out of the room, stairs, the entrance, a treasure cache or something of the sidecar's
// (a cell an event starts on, a switch) in it, or one whose closing would cut off part of the level.
import type { AdventureDocument, LevelSpec } from "../engine/bxapi";
import { compileSetPiece, type SetPiece, setPieceProblems } from "./setpiece";
import type { Sidecar } from "./sidecar";

export type Square = [number, number];
type Cell = readonly [number, number];
type Dir = "north" | "east" | "south" | "west";

/** The things that stand on the floor and block: drawn standing, and closing their cell while exploring. */
export const LARGE_PROPS = new Set(["pillar", "altar", "brazier", "statue", "table", "barrel", "crate", "anvil", "hearth", "mushroom"]);

export interface PlacedProp {
  room?: string;
  square: Square;
  kind: string;
}

/** A set piece on its room: the rock standing inside it, and its things, on the level's squares. */
export interface PlacedPiece {
  blocked: Square[];
  props: PlacedProp[];
  /** Visual only. Oversize arenas can extend past the exploration map. */
  fringe?: PlacedProp[];
}

const key = (x: number, y: number) => `${x},${y}`;
const STEP: Record<Dir, [number, number]> = { north: [0, -1], east: [1, 0], south: [0, 1], west: [-1, 0] };
const DIRS: Dir[] = ["north", "east", "south", "west"];

/** The canonical key of the edge on side `dir` of cell (x, y). */
export function edgeKeyOf(x: number, y: number, dir: Dir): string {
  if (dir === "north") return `${x},${y}:north`;
  if (dir === "west") return `${x},${y}:west`;
  if (dir === "south") return `${x},${y + 1}:north`;
  return `${x + 1},${y}:west`;
}

/** The four 5-foot squares of a 10-foot cell. */
export const squaresOfCell = (c: Cell): Square[] => [
  [c[0] * 2, c[1] * 2],
  [c[0] * 2 + 1, c[1] * 2],
  [c[0] * 2, c[1] * 2 + 1],
  [c[0] * 2 + 1, c[1] * 2 + 1],
];

/** A set piece laid on the room of these cells, or null when it can't be used. Only the room's own squares are used. */
export function placeSetPiece(piece: SetPiece, cells: readonly Cell[], offset?: Square): PlacedPiece | null {
  if (!cells.length || setPieceProblems(piece).length) return null;
  const c = compileSetPiece(piece);
  const { width: w, height: h } = c.battlefield;
  const standing = new Set(c.props.map((p) => key(p.square[0], p.square[1])));
  const rock = new Set(c.battlefield.blocked.map(([x, y]) => key(x, y)).filter((k) => !standing.has(k)));
  // The rock joined to the field's edge, through rock: the room's surround, which the map's walls draw.
  const outer = new Set<string>();
  const queue: Square[] = [];
  for (const k of rock) {
    const [x = 0, y = 0] = k.split(",").map(Number);
    if (x === 0 || y === 0 || x === w - 1 || y === h - 1) (outer.add(k), queue.push([x, y]));
  }
  while (queue.length) {
    const [x, y] = queue.pop()!;
    for (const [dx, dy] of Object.values(STEP)) {
      const k = key(x + dx, y + dy);
      if (rock.has(k) && !outer.has(k)) (outer.add(k), queue.push([x + dx, y + dy]));
    }
  }
  // A way out drawn in a wall of rock along the field's edge is a doorway in the room's wall, not
  // part of the room, so it's left out when the field is laid on the room.
  const rows = piece.rows;
  const wallLine = (sq: Square[]) => sq.every(([x, y]) => rows[y]![x] === ">" || rock.has(key(x, y)));
  const line = (n: number, f: (i: number) => Square) => Array.from({ length: n }, (_, i) => f(i));
  for (const edge of [line(w, (i) => [i, 0]), line(w, (i) => [i, h - 1]), line(h, (i) => [0, i]), line(h, (i) => [w - 1, i])]) if (wallLine(edge)) for (const [x, y] of edge) outer.add(key(x, y));
  const inside: Square[] = [];
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (!outer.has(key(x, y))) inside.push([x, y]);
  const box = (sq: readonly (readonly [number, number])[]) => ({
    x0: Math.min(...sq.map((s) => s[0])),
    y0: Math.min(...sq.map((s) => s[1])),
    x1: Math.max(...sq.map((s) => s[0])),
    y1: Math.max(...sq.map((s) => s[1])),
  });
  const roomSquares = cells.flatMap(squaresOfCell);
  const r = box(roomSquares);
  const p = box(inside);
  const ox = r.x0 - p.x0 + Math.floor((r.x1 - r.x0 - (p.x1 - p.x0)) / 2);
  const oy = r.y0 - p.y0 + Math.floor((r.y1 - r.y0 - (p.y1 - p.y0)) / 2);
  if (offset) [offset[0], offset[1]] = [ox, oy];
  const room = new Set(roomSquares.map((s) => key(s[0], s[1])));
  const at = (s: readonly [number, number]): Square | null => {
    const t: Square = [s[0] + ox, s[1] + oy];
    return room.has(key(t[0], t[1])) ? t : null;
  };
  const blocked = c.battlefield.blocked.flatMap((s) => (outer.has(key(s[0]!, s[1]!)) ? [] : [at(s as Square)])).filter((s): s is Square => !!s);
  const props = c.props.flatMap((pr) => {
    const t = at(pr.square);
    return t ? [{ square: t, kind: pr.kind }] : [];
  });
  // Keep the authored field and the exploration collision mask unchanged. Fit
  // furnishings beyond the room (e.g. Gorrash's altar) to its nearest free
  // edge in the two level previews and first-person view only.
  const missing = c.props.filter((pr) => !at(pr.square));
  if (!missing.length) return { blocked, props };
  const used = new Set([...blocked, ...props.map((p) => p.square)].map(String));
  const fringe: PlacedProp[] = [];
  for (const pr of missing) {
    const [x, y] = pr.square;
    let best: Square | undefined;
    let distance = Infinity;
    for (const sq of roomSquares) {
      const d = (sq[0] - x - ox) ** 2 + (sq[1] - y - oy) ** 2;
      if (d < distance && !used.has(String(sq))) {
        best = sq;
        distance = d;
      }
    }
    if (!best) break;
    used.add(String(best));
    fringe.push({ square: best, kind: pr.kind });
  }
  return { blocked, props, fringe };
}

/** A level's set pieces: each area's piece, by the sidecar's key "dungeon:level:area". */
export function piecesOfLevel(l: LevelSpec, dungeonId: string, bx: Sidecar | null | undefined): { areaId: string; cells: readonly Cell[]; piece: SetPiece }[] {
  return l.areas.flatMap((a) => {
    const piece = bx?.set_pieces?.[`${dungeonId}:${l.number}:${a.id}`];
    return piece ? [{ areaId: a.id, cells: a.cells, piece }] : [];
  });
}

/**
 * The cells of a level the sidecar's events and dressing name, which the party has to be able to stand
 * in: a cell that starts an event, a wall with a button or a switch on it, a place an event puts the
 * party. Found by walking the events for anything naming this dungeon and level with a cell, so a new
 * kind of trigger or step is covered too.
 */
export function namedCells(bx: Sidecar | null | undefined, dungeonId: string, level: number): Set<string> {
  const out = new Set<string>();
  for (const side of Object.keys(bx?.levels?.[`${dungeonId}:${level}`]?.fixtures ?? {})) {
    const m = /^(\d+),(\d+):/.exec(side);
    if (m) out.add(key(Number(m[1]), Number(m[2])));
  }
  const walk = (v: unknown) => {
    if (Array.isArray(v)) return v.forEach(walk);
    if (!v || typeof v !== "object") return;
    const o = v as Record<string, unknown>;
    if ((o.dungeon ?? o.dungeon_id) === dungeonId && Number(o.level ?? o.level_number) === level) {
      const cell = typeof o.x === "number" && typeof o.y === "number" ? [o.x, o.y] : Array.isArray(o.position) ? o.position : Array.isArray(o.cell) ? o.cell : null;
      if (cell) out.add(key(Number(cell[0]), Number(cell[1])));
      const m = typeof o.wall === "string" ? /^(\d+),(\d+):/.exec(o.wall) : null;
      if (m) out.add(key(Number(m[1]), Number(m[2])));
    }
    Object.values(o).forEach(walk);
  };
  walk(bx?.events ?? []);
  return out;
}

/** What a level's set pieces put on it: their things, and the cells closed while exploring. */
export interface LevelSetPieces {
  props: PlacedProp[];
  blocked: Square[];
  /** The closed cells, as "x,y". */
  closed: Set<string>;
  /** The edges between a closed cell and the rest of its room, which osrlib sees as walls. */
  walls: Set<string>;
  /** The ids of the areas with a set piece. */
  rooms: Set<string>;
}

/**
 * A level's set pieces laid out, and the cells they close. It gives the same answer for the author's
 * level and for the one osrlib plays (with the closed cells' walls in), so the game can draw the room
 * as the author made it.
 */
export function levelSetPieces(l: LevelSpec, dungeonId: string, bx: Sidecar | null | undefined): LevelSetPieces {
  const out: LevelSetPieces = { props: [], blocked: [], closed: new Set(), walls: new Set(), rooms: new Set() };
  const pieces = piecesOfLevel(l, dungeonId, bx);
  if (!pieces.length) return out;
  const areaOf = new Map<string, string>();
  for (const a of l.areas) for (const [x, y] of a.cells) areaOf.set(key(x, y), a.id);
  // Cells that can't be closed: the entrance, stairs, caches, and any with a door on a side.
  const keep = new Set<string>();
  if (l.entrance) keep.add(key(l.entrance[0], l.entrance[1]));
  for (const t of l.transitions) keep.add(key(t.position[0], t.position[1]));
  for (const f of [...l.features, ...l.areas.flatMap((a) => a.features ?? [])]) if (f.cell) keep.add(key(f.cell[0], f.cell[1]));
  for (const c of namedCells(bx, dungeonId, l.number)) keep.add(c);
  const sideKind = (x: number, y: number, d: Dir) => l.edges[edgeKeyOf(x, y, d)]?.kind;
  // Every cell of the level the party could stand on, and the ways between them. Inside a room with a
  // set piece, neighbouring cells always join: that's how it was before any cell was closed.
  const cells = new Set<string>(areaOf.keys());
  if (l.entrance) cells.add(key(l.entrance[0], l.entrance[1]));
  for (const t of l.transitions) cells.add(key(t.position[0], t.position[1]));
  for (const [k, e] of Object.entries(l.edges)) {
    const m = /^(\d+),(\d+):(north|west)$/.exec(k);
    if (!e || !m) continue;
    const [x, y] = [Number(m[1]), Number(m[2])];
    cells.add(key(x, y));
    cells.add(m[3] === "north" ? key(x, y - 1) : key(x - 1, y));
  }
  const pieceAreas = new Set(pieces.map((p) => p.areaId));
  const joined = (x: number, y: number, d: Dir) => {
    const [dx, dy] = STEP[d];
    const there = key(x + dx, y + dy);
    if (!cells.has(there)) return false;
    const a = areaOf.get(key(x, y));
    if (a && a === areaOf.get(there) && pieceAreas.has(a)) return true;
    const kind = sideKind(x, y, d);
    return kind === "open" || kind === "door";
  };
  const reach = (closed: Set<string>, from: string) => {
    const seen = new Set([from]);
    const queue = [from];
    while (queue.length) {
      const [x = 0, y = 0] = queue.pop()!.split(",").map(Number);
      for (const d of DIRS) {
        const [dx, dy] = STEP[d];
        const k = key(x + dx, y + dy);
        if (seen.has(k) || closed.has(k) || !joined(x, y, d)) continue;
        seen.add(k);
        queue.push(k);
      }
    }
    return seen;
  };
  const start = l.entrance ? key(l.entrance[0], l.entrance[1]) : l.transitions[0] ? key(l.transitions[0].position[0], l.transitions[0].position[1]) : [...cells].sort()[0];
  const reachable = start ? reach(new Set(), start) : new Set<string>();

  for (const { areaId, cells: room, piece } of pieces) {
    const placed = placeSetPiece(piece, room);
    if (!placed) continue;
    out.rooms.add(areaId);
    out.props.push(...[...placed.props, ...placed.fringe ?? []].map(p => ({...p, room: `${dungeonId}:${l.number}:${areaId}`})));
    out.blocked.push(...placed.blocked);
    const large = new Set(placed.props.filter((p) => LARGE_PROPS.has(p.kind)).map((p) => key(Math.floor(p.square[0] / 2), Math.floor(p.square[1] / 2))));
    for (const [x, y] of [...room].sort((a, b) => a[1] - b[1] || a[0] - b[0])) {
      const k = key(x, y);
      // A cell with a door, or a way into another room or a corridor, stays open: closing it would
      // take a wall out of the author's map that can't be told apart from one they drew.
      const elsewhere = (d: Dir) => {
        const [dx, dy] = STEP[d];
        return areaOf.get(key(x + dx, y + dy)) !== areaId && (sideKind(x, y, d) === "open" || sideKind(x, y, d) === "door");
      };
      if (!large.has(k) || keep.has(k) || DIRS.some(elsewhere)) continue;
      // Close it only if everything the party could reach before, it still can.
      const closed = new Set([...out.closed, k]);
      if (start && reachable.has(k)) {
        const now = reach(closed, start);
        if ([...reachable].some((c) => !closed.has(c) && !now.has(c))) continue;
      }
      out.closed.add(k);
      for (const d of DIRS) {
        const [dx, dy] = STEP[d];
        if (areaOf.get(key(x + dx, y + dy)) === areaId) out.walls.add(edgeKeyOf(x, y, d));
      }
    }
  }
  return out;
}

/** The adventure osrlib plays: each set piece's closed cells walled off from the rest of their room. */
export function closeSetPieceCells(doc: AdventureDocument, bx: Sidecar | null | undefined): AdventureDocument {
  return mapLevels(doc, bx, (l, sp) => {
    if (!sp.walls.size) return l;
    const edges = { ...l.edges };
    for (const k of sp.walls) delete edges[k];
    return { ...l, edges };
  });
}

/** The author's adventure back from the one osrlib played: the closed cells' walls opened again. */
export function reopenSetPieceCells(doc: AdventureDocument, bx: Sidecar | null | undefined): AdventureDocument {
  return mapLevels(doc, bx, (l, sp) => {
    if (!sp.walls.size) return l;
    const edges = { ...l.edges };
    // As osrlib writes an open edge.
    for (const k of sp.walls) if (!edges[k]) edges[k] = { kind: "open", door: null } as (typeof edges)[string];
    return { ...l, edges };
  });
}

function mapLevels(doc: AdventureDocument, bx: Sidecar | null | undefined, f: (l: LevelSpec, sp: LevelSetPieces) => LevelSpec): AdventureDocument {
  if (!bx?.set_pieces || !Object.keys(bx.set_pieces).length) return doc;
  const dungeons = doc.payload.dungeons.map((d) => ({ ...d, levels: d.levels.map((l) => f(l, levelSetPieces(l, d.id, bx))) }));
  return { ...doc, payload: { ...doc.payload, dungeons: dungeons as typeof doc.payload.dungeons } };
}
