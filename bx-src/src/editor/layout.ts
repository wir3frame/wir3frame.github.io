// BX's own layout generator for the editor: rooms set apart in solid rock and joined by passages.
// osrlib's "accretion" layout grows a level by attaching each room to a wall of the floor laid so
// far, so rooms and corridors often sit side by side with only an edge between them: a wall with no
// thickness. Here every wall between two floor cells is avoided by construction:
//   - rooms keep at least two cells of rock between them;
//   - a passage never runs beside a room: the cells that touch a room are closed to passages, except
//     the one cell outside each door;
//   - passage cells that touch are opened to each other, so a passage is never split by a thin wall.
// The only edges between floor cells are then a room's inside, a passage's inside, and doors.
// The result is a plain osrlib level (edges, areas, an entrance), so osrlib stocks and plays it.
import type { AreaSpec, DoorSpec, Edge, LevelSpec } from "../engine/bxapi";
import { edgeKey } from "../view3d/map";

export interface LayoutOptions {
  width: number;
  height: number;
  rooms: number;
  /** Where the party arrives: by a passage from a side of the map (a top level), or anywhere. */
  arrival: "edge" | "anywhere";
  seed?: number | null;
}

export interface Layout {
  seed: number;
  /** The level's map: its edges, rooms and entrance. */
  level: Pick<LevelSpec, "width" | "height" | "edges" | "areas" | "entrance">;
  /** The passage cell farthest from the entrance: a place for the stairs down. */
  stairsDown: [number, number];
  /** Rooms behind a single secret door. */
  hiddenRoomIds: string[];
  /** How many rooms fitted (fewer than asked when the map is crowded). */
  placed: number;
}

/** The odds osrlib's layout uses for its doors, in percent. */
const STUCK = 14;
const LOCKED = 17;
const SECRET = 10;

interface Room {
  x: number;
  y: number;
  w: number;
  h: number;
}

type Cell = [number, number];
const DIRS: Cell[] = [
  [0, -1],
  [1, 0],
  [0, 1],
  [-1, 0],
];

function rng(seed: number) {
  let a = seed >>> 0 || 0x9e3779b9;
  const next = () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  return { next, int: (lo: number, hi: number) => lo + Math.floor(next() * (hi - lo + 1)), pct: (p: number) => next() * 100 < p };
}

/** A min-heap of [cost, value] for the passage search. */
class Heap {
  private a: [number, number][] = [];
  get size() {
    return this.a.length;
  }
  push(cost: number, v: number) {
    const a = this.a;
    a.push([cost, v]);
    let i = a.length - 1;
    while (i > 0) {
      const p = (i - 1) >> 1;
      if (a[p]![0] <= a[i]![0]) break;
      [a[p], a[i]] = [a[i]!, a[p]!];
      i = p;
    }
  }
  pop(): [number, number] {
    const a = this.a;
    const top = a[0]!;
    const last = a.pop()!;
    if (a.length) {
      a[0] = last;
      let i = 0;
      for (;;) {
        const l = 2 * i + 1;
        const r = l + 1;
        let m = i;
        if (l < a.length && a[l]![0] < a[m]![0]) m = l;
        if (r < a.length && a[r]![0] < a[m]![0]) m = r;
        if (m === i) break;
        [a[m], a[i]] = [a[i]!, a[m]!];
        i = m;
      }
    }
    return top;
  }
}

export function layoutLevel(opts: LayoutOptions): Layout {
  const W = Math.max(12, Math.floor(opts.width));
  const H = Math.max(12, Math.floor(opts.height));
  const seed = opts.seed ?? Math.floor(Math.random() * 2 ** 31);
  const r = rng(seed);
  const idx = (x: number, y: number) => y * W + x;
  const inside = (x: number, y: number) => x >= 0 && y >= 0 && x < W && y < H;

  // 1. Rooms, two or more cells of rock apart and a cell in from the map's sides.
  const want = Math.max(1, Math.floor(opts.rooms));
  const big = Math.min(W, H) >= 30 ? 6 : 5;
  const rooms: Room[] = [];
  for (let n = 0; n < want; n++) {
    for (let tries = 0; tries < 400; tries++) {
      // Smaller rooms after many misses, so a crowded map still gets its count.
      const most = tries < 200 ? big : tries < 320 ? 3 : 2;
      const w = r.int(2, most);
      const h = r.int(2, most);
      const x = r.int(1, W - w - 1);
      const y = r.int(1, H - h - 1);
      if (rooms.some((o) => x < o.x + o.w + 2 && o.x < x + w + 2 && y < o.y + o.h + 2 && o.y < y + h + 2)) continue;
      rooms.push({ x, y, w, h });
      break;
    }
  }

  // What each cell is: -1 rock, -2 passage, or the index of its room.
  const ROCK = -1;
  const PASSAGE = -2;
  const tile = new Int32Array(W * H).fill(ROCK);
  rooms.forEach((o, i) => {
    for (let y = o.y; y < o.y + o.h; y++) for (let x = o.x; x < o.x + o.w; x++) tile[idx(x, y)] = i;
  });
  /** The room a cell touches on a side, or -1; -3 when it touches more than one. */
  const touches = new Int32Array(W * H).fill(-1);
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++) {
      if (tile[idx(x, y)] !== ROCK) continue;
      for (const [dx, dy] of DIRS) {
        const nx = x + dx;
        const ny = y + dy;
        if (!inside(nx, ny)) continue;
        const t = tile[idx(nx, ny)]!;
        if (t < 0) continue;
        const was = touches[idx(x, y)]!;
        touches[idx(x, y)] = was === -1 || was === t ? t : -3;
      }
    }
  /** Doors: the passage cell outside the door, to its room. */
  const doors = new Map<number, { room: number; kind: "plain" | "loop" | "hidden" }>();

  /**
   * Dig the cheapest passage from any of `from` to any of `to`. Rock costs more than an old passage,
   * a turn costs a little, and rock beside a passage costs more, so passages run straight and apart.
   * Cells that touch a room are closed, except the start and goal cells and old passage.
   */
  function dig(from: number[], to: Set<number>): number[] | null {
    const N = W * H;
    const best = new Float64Array(N * 4).fill(Infinity);
    const prev = new Int32Array(N * 4).fill(-1);
    const heap = new Heap();
    for (const c of from)
      for (let d = 0; d < 4; d++) {
        const s = c * 4 + d;
        const cost = r.next() * 0.5;
        if (cost < best[s]!) {
          best[s] = cost;
          heap.push(cost, s);
        }
      }
    while (heap.size) {
      const [cost, s] = heap.pop();
      if (cost > best[s]!) continue;
      const c = s >> 2;
      const d = s & 3;
      if (to.has(c)) {
        const path: number[] = [];
        for (let k = s; k !== -1; k = prev[k]!) path.push(k >> 2);
        return path.reverse();
      }
      const x = c % W;
      const y = (c / W) | 0;
      for (let nd = 0; nd < 4; nd++) {
        const nx = x + DIRS[nd]![0];
        const ny = y + DIRS[nd]![1];
        if (!inside(nx, ny)) continue;
        const n = idx(nx, ny);
        const t = tile[n]!;
        if (t >= 0) continue; // a room
        let step: number;
        if (t === PASSAGE) step = 1;
        else {
          if (touches[n] !== -1 && !to.has(n)) continue; // beside a room
          step = 3;
          for (const [dx, dy] of DIRS) {
            const ax = nx + dx;
            const ay = ny + dy;
            if (inside(ax, ay) && tile[idx(ax, ay)] === PASSAGE && idx(ax, ay) !== c) step += 2;
          }
        }
        if (nd !== d) step += 1;
        const ns = n * 4 + nd;
        const nc = cost + step;
        if (nc < best[ns]!) {
          best[ns] = nc;
          prev[ns] = s;
          heap.push(nc, ns);
        }
      }
    }
    return null;
  }

  /** The cells outside a room where a door can go: touching only this room, off its corners. */
  function doorCells(i: number): number[] {
    const o = rooms[i]!;
    const out: number[] = [];
    for (let x = o.x; x < o.x + o.w; x++) for (const y of [o.y - 1, o.y + o.h]) if (inside(x, y) && tile[idx(x, y)] !== PASSAGE && touches[idx(x, y)] === i) out.push(idx(x, y));
    for (let y = o.y; y < o.y + o.h; y++) for (const x of [o.x - 1, o.x + o.w]) if (inside(x, y) && tile[idx(x, y)] !== PASSAGE && touches[idx(x, y)] === i) out.push(idx(x, y));
    return out;
  }
  const doorsOf = (i: number) => [...doors].filter(([, d]) => d.room === i).map(([c]) => c);

  /** Join two rooms (or a room to old passage) with a passage; false when no way is left. */
  function join(a: number, b: number | "passage", kind: "plain" | "loop" | "hidden"): boolean {
    // A room may reuse one of its doors, except a hidden room's single door.
    const from = kind === "hidden" ? doorCells(a) : [...doorCells(a), ...doorsOf(a)];
    const to = new Set<number>(b === "passage" ? [] : [...doorCells(b), ...(kind === "hidden" ? [] : doorsOf(b))]);
    if (b === "passage") for (let c = 0; c < W * H; c++) if (tile[c] === PASSAGE && !doors.has(c)) to.add(c);
    if (!from.length || !to.size) return false;
    const path = dig(from, to);
    if (!path) return false;
    for (const c of path) tile[c] = PASSAGE;
    if (!doors.has(path[0]!)) doors.set(path[0]!, { room: a, kind });
    // The far end is an ordinary door: only the hidden room's own door is secret.
    const end = path[path.length - 1]!;
    if (b !== "passage" && !doors.has(end)) doors.set(end, { room: b, kind: kind === "hidden" ? "plain" : kind });
    return true;
  }

  // 2. Join the rooms: a tree of the nearest links (Prim's), so every room is reached.
  const centre = (o: Room): Cell => [o.x + o.w / 2, o.y + o.h / 2];
  const dist = (i: number, j: number) => {
    const [ax, ay] = centre(rooms[i]!);
    const [bx, by] = centre(rooms[j]!);
    return Math.abs(ax - bx) + Math.abs(ay - by);
  };
  const links: [number, number][] = [];
  const joined = new Set<number>(rooms.length ? [0] : []);
  while (joined.size < rooms.length) {
    let pick: [number, number] | null = null;
    for (const i of joined) for (let j = 0; j < rooms.length; j++) if (!joined.has(j) && (!pick || dist(i, j) < dist(pick[0], pick[1]))) pick = [i, j];
    links.push(pick!);
    joined.add(pick![1]);
  }
  // Hidden rooms: leaves of the tree, one per twelve rooms (osrlib's rule), behind a secret door.
  const degree = new Map<number, number>();
  for (const [a, b] of links) for (const k of [a, b]) degree.set(k, (degree.get(k) ?? 0) + 1);
  const hiddenCount = Math.floor(rooms.length / 12);
  const leaves = [...degree].filter(([, d]) => d === 1).map(([k]) => k);
  const hidden = new Set<number>();
  while (hidden.size < hiddenCount && leaves.length) hidden.add(leaves.splice(r.int(0, leaves.length - 1), 1)[0]!);

  const reached = new Set<number>(rooms.length ? [0] : []);
  for (const [a, b] of links) {
    const leaf = hidden.has(b) ? b : hidden.has(a) ? a : null;
    const ok = leaf !== null ? join(leaf, leaf === b ? a : b, "hidden") : join(b, a, "plain");
    if (ok) reached.add(b);
    // A room the tree couldn't reach is joined to any passage instead.
    else if (join(b, "passage", "plain")) reached.add(b);
  }

  // 3. Loops: a few second ways round, between rooms that are near on the map but far by passage.
  const loops = Math.max(rooms.length > 3 ? 1 : 0, Math.round(rooms.length * 0.25));
  const pairs: [number, number][] = [];
  for (let i = 0; i < rooms.length; i++)
    for (let j = i + 1; j < rooms.length; j++) if (!hidden.has(i) && !hidden.has(j) && !links.some(([a, b]) => (a === i && b === j) || (a === j && b === i))) pairs.push([i, j]);
  pairs.sort((p, q) => dist(p[0], p[1]) - dist(q[0], q[1]));
  for (const [a, b] of pairs.slice(0, loops * 3)) {
    if (links.length - (rooms.length - 1) >= loops) break;
    if (r.next() < 0.5 && join(a, b, "loop")) links.push([a, b]);
  }

  // 4. The way in: a passage from the side of the map nearest a room (for a top level), or a passage cell.
  let entrance: Cell | null = null;
  if (opts.arrival === "edge" && rooms.length) {
    const side = (o: Room) => Math.min(o.x, o.y, W - o.x - o.w, H - o.y - o.h);
    const near =
      rooms
        .map((_, i) => i)
        .filter((i) => !hidden.has(i))
        .sort((a, b) => side(rooms[a]!) - side(rooms[b]!))[0] ?? 0;
    const border = new Set<number>();
    for (let x = 0; x < W; x++) for (const y of [0, H - 1]) if (touches[idx(x, y)] === -1 && tile[idx(x, y)] === ROCK) border.add(idx(x, y));
    for (let y = 0; y < H; y++) for (const x of [0, W - 1]) if (touches[idx(x, y)] === -1 && tile[idx(x, y)] === ROCK) border.add(idx(x, y));
    const start = [...doorCells(near), ...doorsOf(near)];
    const path = start.length ? dig(start, border) : null;
    if (path) {
      for (const c of path) tile[c] = PASSAGE;
      if (!doors.has(path[0]!)) doors.set(path[0]!, { room: near, kind: "plain" });
      const end = path[path.length - 1]!;
      entrance = [end % W, (end / W) | 0];
    }
  }
  if (!entrance) {
    const passages = [...tile.keys()].filter((c) => tile[c] === PASSAGE);
    const inner = passages.filter((c) => {
      const x = c % W;
      const y = (c / W) | 0;
      return x >= 4 && y >= 4 && x < W - 4 && y < H - 4;
    });
    const pool = inner.length ? inner : passages;
    const c = pool.length ? pool[r.int(0, pool.length - 1)]! : rooms.length ? idx(rooms[0]!.x, rooms[0]!.y) : idx(W >> 1, H >> 1);
    entrance = [c % W, (c / W) | 0];
  }

  // 5. Number the rooms by how far they are from the way in, hidden rooms last (as osrlib does).
  const floor = (c: number) => tile[c] !== ROCK;
  const far = new Int32Array(W * H).fill(-1);
  const queue = [idx(entrance[0], entrance[1])];
  far[queue[0]!] = 0;
  for (let q = 0; q < queue.length; q++) {
    const c = queue[q]!;
    const x = c % W;
    const y = (c / W) | 0;
    for (const [dx, dy] of DIRS) {
      const nx = x + dx;
      const ny = y + dy;
      if (!inside(nx, ny)) continue;
      const n = idx(nx, ny);
      if (far[n] !== -1 || !floor(n)) continue;
      const a = tile[c]!;
      const b = tile[n]!;
      // Floor cells side by side are always joined (inside a room, inside a passage, or by a door).
      if (a >= 0 && b >= 0 && a !== b) continue;
      far[n] = far[c]! + 1;
      queue.push(n);
    }
  }
  const roomFar = rooms.map((o) => far[idx(o.x, o.y)]!);
  const order = rooms.map((_, i) => i).sort((a, b) => Number(hidden.has(a)) - Number(hidden.has(b)) || roomFar[a]! - roomFar[b]! || a - b);
  const number = new Map(order.map((i, n) => [i, String(n + 1)]));

  // 6. The level: open edges inside rooms and passages, doors between them.
  const edges: Record<string, Edge> = {};
  const door = (kind: "plain" | "loop" | "hidden"): Edge => {
    const d: DoorSpec = { kind: "normal", stuck: false, locked: false, starts_open: false, requires: null, key_item_id: null, wizard_lock_level: null };
    if (kind === "hidden") d.kind = "secret";
    else if (kind === "loop" && r.pct(LOCKED)) d.locked = true;
    else if (kind === "loop" && r.pct(SECRET)) d.kind = "secret";
    else if (r.pct(STUCK)) d.stuck = true;
    return { kind: "door", door: d };
  };
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++) {
      const a = tile[idx(x, y)]!;
      if (a === ROCK) continue;
      for (const [dir, nx, ny] of [
        ["east", x + 1, y],
        ["south", x, y + 1],
      ] as const) {
        if (!inside(nx, ny)) continue;
        const b = tile[idx(nx, ny)]!;
        if (b === ROCK) continue;
        const key = edgeKey(x, y, dir);
        if (a === b) edges[key] = { kind: "open", door: null };
        else if (a === PASSAGE || b === PASSAGE) {
          const outside = a === PASSAGE ? idx(x, y) : idx(nx, ny);
          edges[key] = door(doors.get(outside)?.kind ?? "plain");
        }
      }
    }
  const areas: AreaSpec[] = order.map((i) => {
    const o = rooms[i]!;
    const cells: [number, number][] = [];
    for (let y = o.y; y < o.y + o.h; y++) for (let x = o.x; x < o.x + o.w; x++) cells.push([x, y]);
    const id = number.get(i)!;
    return { id, name: id, description: "", description_when: [], referee_notes: "", cells: cells as AreaSpec["cells"], encounter: null, features: [], trap: null, treasure: null };
  });

  // 7. The stairs down: the passage cell farthest from the way in.
  let stairs = idx(entrance[0], entrance[1]);
  for (let c = 0; c < W * H; c++) if (tile[c] === PASSAGE && !doors.has(c) && far[c]! > far[stairs]!) stairs = c;

  return {
    seed,
    level: { width: W, height: H, edges, areas, entrance },
    stairsDown: [stairs % W, (stairs / W) | 0],
    hiddenRoomIds: order.filter((i) => hidden.has(i)).map((i) => number.get(i)!),
    placed: rooms.length,
  };
}
