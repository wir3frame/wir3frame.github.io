// What the isometric renderer draws, built from the two places BX has ground: a dungeon level (10-foot
// cells, for the lab and the editor) and a tactical battle's view (5-foot squares). A cell (x, y) is the
// squares (2x, 2y) to (2x + 1, 2y + 1), as osrlib numbers them.
import type { LevelSpec } from "../engine/bxapi";
import type { TacticalView } from "../engine/api";
import type { IsoField, Side, Square } from "./iso";

const SIDES: Side[] = ["north", "east", "south", "west"];
const STEP: Record<Side, [number, number]> = { north: [0, -1], east: [1, 0], south: [0, 1], west: [-1, 0] };

/** The key of a cell's side in osrlib's edges: only north and west sides are listed. */
function edgeKey(x: number, y: number, side: Side) {
  if (side === "north") return `${x},${y}:north`;
  if (side === "west") return `${x},${y}:west`;
  if (side === "south") return `${x},${y + 1}:north`;
  return `${x + 1},${y}:west`;
}

/** The two squares along a cell's side. */
function squaresOnSide(cx: number, cy: number, side: Side): Square[] {
  const [x, y] = [cx * 2, cy * 2];
  if (side === "north")
    return [
      [x, y],
      [x + 1, y],
    ];
  if (side === "south")
    return [
      [x, y + 1],
      [x + 1, y + 1],
    ];
  if (side === "west")
    return [
      [x, y],
      [x, y + 1],
    ];
  return [
    [x + 1, y],
    [x + 1, y + 1],
  ];
}

/**
 * A whole level as squares: every cell a room, corridor, entrance or stair stands on is floor, and every
 * side of it that isn't open is a wall (or a door). Cells with nothing in them are solid rock, left out.
 */
export function fieldFromLevel(l: LevelSpec): IsoField {
  const cells = new Set<string>();
  for (const a of l.areas) for (const [x, y] of a.cells) cells.add(`${x},${y}`);
  if (l.entrance) cells.add(`${l.entrance[0]},${l.entrance[1]}`);
  for (const t of l.transitions) cells.add(`${t.position[0]},${t.position[1]}`);
  for (const [key, e] of Object.entries(l.edges)) {
    if (!e) continue;
    const m = /^(\d+),(\d+):(north|west)$/.exec(key);
    if (!m) continue;
    const [x, y] = [Number(m[1]), Number(m[2])];
    cells.add(`${x},${y}`);
    cells.add(m[3] === "north" ? `${x},${y - 1}` : `${x - 1},${y}`);
  }
  const field: Required<Pick<IsoField, "floor" | "walls" | "doors">> & IsoField = { floor: [], walls: [], doors: [] };
  for (const c of cells) {
    const [cx, cy] = c.split(",").map(Number) as [number, number];
    if (cx < 0 || cy < 0 || cx >= l.width || cy >= l.height) continue;
    for (let j = 0; j < 2; j++) for (let i = 0; i < 2; i++) field.floor.push([cx * 2 + i, cy * 2 + j]);
    for (const side of SIDES) {
      const e = l.edges[edgeKey(cx, cy, side)];
      const [dx, dy] = STEP[side];
      const out = cx + dx < 0 || cy + dy < 0 || cx + dx >= l.width || cy + dy >= l.height;
      // Each shared side once: from the cell on its north or west, unless only this cell is floor.
      const other = `${cx + dx},${cy + dy}`;
      if ((side === "south" || side === "east") && cells.has(other) && !out) continue;
      if (e && e.kind === "door" && !out) {
        for (const s of squaresOnSide(cx, cy, side)) field.doors.push({ square: s, side, open: !!e.door?.starts_open });
      } else if (!e || e.kind !== "open" || out) {
        for (const s of squaresOnSide(cx, cy, side)) field.walls.push({ square: s, side });
      }
    }
  }
  return field;
}

/** A tactical battle's ground as the party knows it, with the squares everyone it sees stands on. */
export function fieldFromTactical(t: TacticalView): IsoField {
  const floor = new Map<string, Square>();
  const add = (s: Square) => floor.set(`${s[0]},${s[1]}`, s);
  if (t.seen) t.seen.forEach(add);
  else {
    const [ox, oy] = t.origin ?? [0, 0];
    for (let y = 0; y < (t.height ?? 0); y++) for (let x = 0; x < (t.width ?? 0); x++) add([ox + x, oy + y]);
  }
  for (const c of t.combatants) add(c.square);
  for (const b of t.bodies) add(b.square);
  const blocked = new Set(t.blocked.map((s) => `${s[0]},${s[1]}`));
  for (const k of blocked) floor.delete(k);
  const edge = (key: string) => {
    const m = /^(-?\d+),(-?\d+):(north|east|south|west)$/.exec(key);
    return m ? { square: [Number(m[1]), Number(m[2])] as Square, side: m[3] as Side } : null;
  };
  return {
    floor: [...floor.values()],
    blocked: t.blocked,
    walls: t.walls.map(edge).filter((e) => !!e),
    doors: t.doors.flatMap((d) => d.squares.flatMap((s) => d.sides.map((side) => ({ square: s, side, open: d.open })))),
    exits: t.exits.map(edge).filter((e) => !!e),
    effects: t.effects.map((e) => ({ kind: e.kind, squares: e.squares })),
  };
}

/** The worst case for speed: a full 64 × 64-cell level (128 × 128 squares) of rooms and corridors. */
export function worstCaseField(seed = 1): IsoField {
  let s = seed;
  const r = () => (s = (s * 1103515245 + 12345) >>> 0) / 2 ** 32;
  const floor: Square[] = [];
  const walls: { square: Square; side: Side }[] = [];
  const doors: { square: Square; side: Side; open: boolean }[] = [];
  const blocked: Square[] = [];
  for (let cy = 0; cy < 64; cy++)
    for (let cx = 0; cx < 64; cx++) {
      const room = (cx % 8 < 6 && cy % 8 < 6) || cx % 8 === 7 || cy % 8 === 7;
      for (let j = 0; j < 2; j++) for (let i = 0; i < 2; i++) (room ? floor : blocked).push([cx * 2 + i, cy * 2 + j]);
      if (!room) continue;
      if (cx % 8 === 0 || cy % 8 === 0) {
        const side: Side = cx % 8 === 0 ? "west" : "north";
        for (const sq of squaresOnSide(cx, cy, side)) {
          if (r() < 0.1) doors.push({ square: sq, side, open: r() < 0.5 });
          else walls.push({ square: sq, side });
        }
      }
    }
  // A web and a burning-oil pool (each on a 10-foot cell) in every room, to draw and to time.
  const web: Square[] = [];
  const oil: Square[] = [];
  for (let ry = 0; ry < 8; ry++)
    for (let rx = 0; rx < 8; rx++)
      for (const [list, cx, cy] of [
        [web, rx * 8 + 1, ry * 8 + 1],
        [oil, rx * 8 + 4, ry * 8 + 3],
      ] as const)
        for (let j = 0; j < 2; j++) for (let i = 0; i < 2; i++) list.push([cx * 2 + i, cy * 2 + j]);
  return {
    floor,
    walls,
    doors,
    blocked,
    effects: [
      { kind: "web", squares: web },
      { kind: "burning_oil_pool", squares: oil },
    ],
  };
}
