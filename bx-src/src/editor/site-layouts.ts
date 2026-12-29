// The site builder's maps (WILDERNESS-PLAN W6). Rooms set in rock and joined by passages come from the
// editor's layout generator (layout.ts), and caves are the same with their corners worn away and no doors.
// Forts, keeps, temples and barrows are laid round a middle space, towers floor by floor, and mines along a
// main gallery. All keep the generator's rule: a wall between two floor cells is always a cell thick, so
// every edge between floor cells is a room's inside, a passage's inside, or a way through.
import type { DoorSpec, Edge } from "../engine/bxapi";
import { edgeKey } from "../view3d/map";
import { layoutLevel } from "./layout";
import { type Cell, type Dir, type EdgePaint } from "./model";

export type Random = () => number;

export interface FloorRoom {
  /** What the room is for: the builder names, describes and fills it by this. */
  role: string;
  cells: Cell[];
  /** Behind a secret door. */
  secret?: boolean;
}

export interface Floor {
  width: number;
  height: number;
  edges: Record<string, Edge>;
  rooms: FloorRoom[];
  /** Passage cells. */
  passages: Cell[];
  /** Where the party comes in from outside, on the first floor. */
  entrance?: Cell;
  /** Where the way back toward the entrance stands, and the way on. */
  back?: Cell;
  on?: Cell;
}

const STEP: Record<Dir, Cell> = { north: [0, -1], east: [1, 0], south: [0, 1], west: [-1, 0] };
const DIRS = Object.keys(STEP) as Dir[];
const ROCK = -1;
const PASSAGE = -2;

const doorOf = (paint: EdgePaint): DoorSpec => ({
  kind: paint === "secret" ? "secret" : "normal",
  stuck: paint === "stuck",
  locked: paint === "locked",
  starts_open: false,
  requires: null,
  key_item_id: null,
  wizard_lock_level: null,
});
const edgeOf = (paint: EdgePaint): Edge => (paint === "open" ? { kind: "open", door: null } : { kind: "door", door: doorOf(paint) });

const int = (r: Random, lo: number, hi: number) => lo + Math.floor(r() * (hi - lo + 1));

/** A floor being drawn: rooms and passages put down cell by cell, and the ways between them. */
class Draft {
  private tile: Int32Array;
  private ways: [number, number, Dir, EdgePaint][] = [];
  readonly rooms: FloorRoom[] = [];
  entrance?: Cell;
  back?: Cell;
  on?: Cell;
  constructor(
    readonly width: number,
    readonly height: number,
  ) {
    this.tile = new Int32Array(width * height).fill(ROCK);
  }
  at(x: number, y: number) {
    return x >= 0 && y >= 0 && x < this.width && y < this.height ? this.tile[y * this.width + x]! : ROCK;
  }
  private set(x: number, y: number, t: number) {
    if (x < 0 || y < 0 || x >= this.width || y >= this.height) throw new Error(`The cell ${x},${y} is off a ${this.width} by ${this.height} floor.`);
    if (this.at(x, y) !== ROCK) throw new Error(`The cell ${x},${y} is used twice.`);
    this.tile[y * this.width + x] = t;
  }
  room(role: string, x: number, y: number, w: number, h: number, secret = false): FloorRoom {
    const cells: Cell[] = [];
    for (let j = y; j < y + h; j++) for (let i = x; i < x + w; i++) (this.set(i, j, this.rooms.length), cells.push([i, j]));
    const room: FloorRoom = { role, cells, ...(secret ? { secret } : {}) };
    this.rooms.push(room);
    return room;
  }
  passage(from: Cell, to: Cell) {
    const [dx, dy] = [Math.sign(to[0] - from[0]), Math.sign(to[1] - from[1])];
    if (dx && dy) throw new Error("A passage runs straight.");
    for (let [x, y] = from; ; x += dx, y += dy) {
      if (this.at(x, y) !== PASSAGE) this.set(x, y, PASSAGE);
      if (x === to[0] && y === to[1]) return;
    }
  }
  /** A way through one side of a cell. */
  way(x: number, y: number, dir: Dir, paint: EdgePaint) {
    this.ways.push([x, y, dir, paint]);
  }
  done(): Floor {
    const edges: Record<string, Edge> = {};
    const passages: Cell[] = [];
    for (const [x, y, dir, paint] of this.ways) {
      const [dx, dy] = STEP[dir];
      if (this.at(x, y) === ROCK || this.at(x + dx, y + dy) === ROCK) throw new Error(`The way ${dir} of ${x},${y} leads into rock.`);
      edges[edgeKey(x, y, dir)] = edgeOf(paint);
    }
    for (let y = 0; y < this.height; y++)
      for (let x = 0; x < this.width; x++) {
        const t = this.at(x, y);
        if (t === ROCK) continue;
        if (t === PASSAGE) passages.push([x, y]);
        for (const dir of ["east", "south"] as const) {
          const n = this.at(x + STEP[dir][0], y + STEP[dir][1]);
          if (n === ROCK) continue;
          const key = edgeKey(x, y, dir);
          if (n === t) edges[key] = edgeOf("open");
          else if (!edges[key]) throw new Error(`Two spaces touch at ${x},${y} ${dir} with no way between them.`);
        }
      }
    const { width, height, rooms, entrance, back, on } = this;
    return { width, height, edges, rooms, passages, entrance, back, on };
  }
}

// Round a middle space -----------------------------------------------------------------------------

export interface CourtPlan {
  /** The yard, nave or antechamber in the middle. */
  middle: { role: string; w: number; h: number };
  /** A gatehouse between the way in and the middle, and rooms beside it. */
  gate?: string;
  guards?: string[];
  /** Rooms off each side of the middle, one or two. */
  west: string[];
  east: string[];
  /** The room at the far end, with rooms beside it and one beyond. */
  hall: { role: string; w: number; h: number };
  left?: string;
  right?: string;
  beyond?: { role: string; w: number; h: number };
  secret?: "left" | "right" | "beyond";
  /** What an ordinary way through is: doors, or open arches. */
  way: EdgePaint;
  /** Set on the room the stairs down are in. */
  stairs?: "west" | "left" | "hall";
}

export function court(plan: CourtPlan, r: Random): Floor {
  const { middle, hall } = plan;
  const side = 4;
  const x0 = side + 2;
  const beyond = plan.beyond ? plan.beyond.h + 1 : 0;
  const y0 = 1 + beyond + hall.h + 1;
  const gateH = 2;
  const south = y0 + middle.h;
  const width = x0 + middle.w + side + 2;
  const height = south + (plan.gate ? 1 + gateH : 0) + 2;
  const d = new Draft(width, height);
  const cx = x0 + Math.floor(middle.w / 2);
  const paint = (secret: boolean): EdgePaint => (secret ? "secret" : plan.way);

  d.room(middle.role, x0, y0, middle.w, middle.h);
  // The way in, from the south.
  let mouth = south;
  d.passage([cx, south], [cx, south]);
  d.way(cx, south, "north", plan.gate ? plan.way : "open");
  if (plan.gate) {
    const gx = cx - 1;
    d.room(plan.gate, gx, south + 1, 3, gateH);
    d.way(cx, south, "south", "open");
    mouth = south + 1 + gateH;
    plan.guards?.forEach((role, i) => {
      const w = int(r, 2, 3);
      const y = south + 1 + int(r, 0, gateH - 1);
      const link = i ? gx + 3 : gx - 1;
      d.room(role, i ? link + 1 : link - w, south + 1, w, gateH);
      d.passage([link, y], [link, y]);
      d.way(link, y, "west", plan.way);
      d.way(link, y, "east", plan.way);
    });
    d.passage([cx, mouth], [cx, height - 1]);
    d.way(cx, mouth, "north", "open");
  } else if (mouth < height - 1) d.passage([cx, mouth], [cx, height - 1]);
  d.entrance = [cx, height - 1];

  // Rooms down each side, a cell of rock between them.
  const down = (roles: string[], east: boolean): FloorRoom[] => {
    const span = Math.floor((middle.h + 1) / Math.max(1, roles.length));
    return roles.map((role, i) => {
      const h = Math.max(2, Math.min(span - 1, int(r, 2, 3)));
      const w = int(r, 2, side);
      const top = y0 + i * span;
      const link = east ? x0 + middle.w : x0 - 1;
      const room = d.room(role, east ? link + 1 : link - w, top, w, h);
      const y = top + int(r, 0, Math.min(h, middle.h - i * span) - 1);
      d.passage([link, y], [link, y]);
      d.way(link, y, "west", plan.way);
      d.way(link, y, "east", plan.way);
      return room;
    });
  };
  const west = down(plan.west, false);
  down(plan.east, true);

  // The far end.
  const hx = x0 + Math.floor((middle.w - hall.w) / 2);
  const hy = y0 - 1 - hall.h;
  const top = d.room(hall.role, hx, hy, hall.w, hall.h);
  const door = Math.max(x0, hx) + Math.floor(Math.min(middle.w, hall.w) / 2);
  d.passage([door, y0 - 1], [door, y0 - 1]);
  d.way(door, y0 - 1, "north", plan.way);
  d.way(door, y0 - 1, "south", plan.way);
  let left: FloorRoom | undefined;
  for (const which of ["left", "right"] as const) {
    const role = plan[which];
    if (!role) continue;
    const secret = plan.secret === which;
    const link = which === "left" ? hx - 1 : hx + hall.w;
    const room = which === "left" ? link - 1 : width - link - 2;
    const w = Math.max(2, Math.min(side, room, int(r, 2, 3)));
    const h = Math.min(hall.h, int(r, 2, 3));
    const made = d.room(role, which === "left" ? link - w : link + 1, hy, w, h, secret);
    const y = hy + int(r, 0, h - 1);
    d.passage([link, y], [link, y]);
    d.way(link, y, which === "left" ? "east" : "west", paint(secret));
    d.way(link, y, which === "left" ? "west" : "east", "open");
    if (which === "left") left = made;
  }
  if (plan.beyond) {
    const { role, w, h } = plan.beyond;
    const secret = plan.secret === "beyond";
    const bx = hx + Math.floor((hall.w - w) / 2);
    d.room(role, bx, 1, w, h, secret);
    const x = bx + Math.floor(w / 2);
    d.passage([x, hy - 1], [x, hy - 1]);
    d.way(x, hy - 1, "south", paint(secret));
    d.way(x, hy - 1, "north", "open");
  }
  if (plan.stairs) {
    const at = plan.stairs === "west" ? west[0] : plan.stairs === "left" ? left : top;
    d.on = (at ?? top).cells[0];
  }
  return d.done();
}

// A tower, floor by floor --------------------------------------------------------------------------

/** One floor: a landing, a small room below it and the main room above, with the stairs on at its far side. */
export function towerFloor(o: { chamber: string; small: string; first: boolean; last: boolean }, r: Random): Floor {
  const d = new Draft(9, 10);
  d.passage([2, 5], [6, 5]);
  d.room(o.chamber, 2, 1, 5, 3);
  const a = int(r, 2, 6);
  d.passage([a, 4], [a, 4]);
  // The cell of rock between the landing and the main room is the thickness of the door's wall.
  d.way(a, 4, "north", "door");
  const w = int(r, 2, 3);
  d.room(o.small, 2, 7, w, 2);
  const b = 2 + int(r, 0, w - 1);
  d.passage([b, 6], [b, 6]);
  d.way(b, 6, "south", "door");
  if (o.first) {
    d.passage([6, 6], [6, 9]);
    d.entrance = [6, 9];
  } else d.back = [6, 5];
  if (!o.last) d.on = r() < 0.5 ? [2, 1] : [6, 1];
  return d.done();
}

// A mine --------------------------------------------------------------------------------------------

/** A main gallery from the way in to the far room, with side galleries: some end in a room, some in rock. */
export function mine(o: { side: string; end: string; rows: number; first: boolean; secret: boolean }, r: Random): Floor {
  const cx = 10;
  const height = 6 + o.rows * 4;
  const d = new Draft(21, height);
  d.room(o.end, cx - 2, 1, 5, 3);
  d.passage([cx, 4], [cx, height - 1 - (o.first ? 0 : 1)]);
  d.way(cx, 4, "north", "open");
  if (o.first) d.entrance = [cx, height - 1];
  else d.back = [cx, height - 2];
  let secret = o.secret;
  for (let i = 0; i < o.rows; i++) {
    const y = 6 + i * 4;
    const blind = o.rows > 1 && r() < 0.5 ? (r() < 0.5 ? "west" : "east") : null;
    for (const way of ["west", "east"] as const) {
      const sign = way === "west" ? -1 : 1;
      const reach = int(r, 3, 5);
      d.passage([cx + sign, y], [cx + sign * reach, y]);
      if (way === blind) continue;
      const w = int(r, 2, 3);
      const end = cx + sign * reach;
      // The nearest room to the far end may be a worked-out seam somebody has walled up.
      const hide = secret && i === 0 && way === "east" && !blind;
      if (hide) secret = false;
      d.room(hide ? "stash" : o.side, way === "west" ? end - w : end + 1, y - 1, w, int(r, 2, 3), hide);
      d.way(end, y, way, hide ? "secret" : "open");
    }
  }
  return d.done();
}

// Rooms in rock, ruins and caves --------------------------------------------------------------------

export interface RockPlan {
  size: number;
  rooms: number;
  /** "cut" has doors; "broken" has lost most of them; "cave" has none, and no corners. */
  finish: "cut" | "broken" | "cave";
  first: boolean;
  last: boolean;
  role: string;
  seed: number;
}

export function rocky(o: RockPlan, r: Random): Floor {
  const g = layoutLevel({ width: o.size, height: o.size, rooms: o.rooms, arrival: o.first ? "edge" : "anywhere", seed: o.seed });
  const edges = structuredClone(g.level.edges) as Record<string, Edge>;
  const rooms: FloorRoom[] = g.level.areas.map((a) => ({ role: o.role, cells: a.cells.map(([x, y]): Cell => [x!, y!]), ...(g.hiddenRoomIds.includes(a.id) ? { secret: true } : {}) }));
  const start = g.level.entrance as Cell;
  if (o.finish !== "cut") for (const [key, e] of Object.entries(edges)) if (e.door && e.door.kind !== "secret" && (o.finish === "cave" || r() < 0.65)) edges[key] = edgeOf("open");
  if (o.finish === "cave")
    for (const room of rooms) {
      const inRoom = new Set(room.cells.map(String));
      const xs = room.cells.map((c) => c[0]);
      const ys = room.cells.map((c) => c[1]);
      const [x1, x2, y1, y2] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
      if (x2 - x1 < 2 || y2 - y1 < 2) continue;
      for (const [x, y] of [
        [x1, y1],
        [x2, y1],
        [x1, y2],
        [x2, y2],
      ] as Cell[]) {
        // A corner with a way out of the cave in it stays.
        const outside = DIRS.some((dir) => edges[edgeKey(x, y, dir)] && !inRoom.has(String([x + STEP[dir][0], y + STEP[dir][1]])));
        if (outside || r() < 0.25) continue;
        for (const dir of DIRS) delete edges[edgeKey(x, y, dir)];
        room.cells = room.cells.filter((c) => c[0] !== x || c[1] !== y);
      }
    }
  const used = new Set(rooms.flatMap((x) => x.cells.map(String)));
  const passages: Cell[] = [];
  for (let y = 0; y < g.level.height; y++) for (let x = 0; x < g.level.width; x++) if (!used.has(String([x, y])) && DIRS.some((dir) => edges[edgeKey(x, y, dir)])) passages.push([x, y]);
  return { width: g.level.width, height: g.level.height, edges, rooms, passages, ...(o.first ? { entrance: start } : { back: start }), ...(o.last ? {} : { on: g.stairsDown }) };
}

/** How many steps each cell is from a start, by any way but secret doors (or by those too). */
export function stepsFrom(f: Pick<Floor, "edges">, start: Cell, secrets = false): Map<string, number> {
  const far = new Map([[String(start), 0]]);
  const queue = [start];
  for (let q = 0; q < queue.length; q++) {
    const [x, y] = queue[q]!;
    for (const dir of DIRS) {
      const e = f.edges[edgeKey(x, y, dir)];
      if (!e || (!secrets && e.door?.kind === "secret")) continue;
      const next: Cell = [x + STEP[dir][0], y + STEP[dir][1]];
      if (far.has(String(next))) continue;
      far.set(String(next), far.get(String([x, y]))! + 1);
      queue.push(next);
    }
  }
  return far;
}
