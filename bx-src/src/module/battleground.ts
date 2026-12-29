// Battlefields in the open (WILDERNESS-PLAN W3): a field for a fight on any kind of country, made from a
// seed, in the set pieces' own format (module/setpiece.ts). The same place and seed always give the same
// ground, whatever the distance between the two sides, so a game opened mid-battle finds its field again.
//
// A lane three squares wide winds from one end to the other and is never blocked: the two sides form up on
// it, a road follows it, and a river is shallow where it crosses. Water and rock stop sight as well as
// steps, because osrlib has nothing finer, so deep water and cliffs keep to the edges.
import type { Terrain } from "../engine/bxapi";
import { type SetPiece, SET_PIECE_LEGEND } from "./setpiece";

export interface Place {
  terrain: Terrain;
  /** What runs along the lane. */
  way?: "road" | "trail" | null;
  river?: boolean;
  /** The river is bridged here. A road always bridges it. */
  bridge?: boolean;
  /** Open water along one side. */
  shore?: boolean;
  feature?: Feature | null;
}
export type Feature = "camp" | "ruins" | "stones";

export const WIDTH = 37;
export const HEIGHT = 25;
/** How far in from its end the party forms up, so nine have room behind the front rank. */
const MUSTER = 6;
/** The widest gap between the two sides: osrlib moves a fight in the open to the grid at 120 feet. */
export const MAX_GAP = 24;

export function dice(seed: string) {
  let s = 2166136261;
  for (let i = 0; i < seed.length; i++) s = Math.imul(s ^ seed.charCodeAt(i), 16777619);
  return () => {
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 2 ** 32;
  };
}

/** A field for this place, with the sides `gap` squares apart (1 to 24). */
export function battleground(place: Place, seed: string, gap = MAX_GAP): SetPiece {
  const roll = dice(`${seed}|${JSON.stringify([place.terrain, place.way, place.river, place.bridge, place.shore, place.feature])}`);
  const int = (a: number, b: number) => a + Math.floor(roll() * (b - a + 1));
  const grid = Array.from({ length: HEIGHT }, () => Array.from({ length: WIDTH }, () => "."));
  const [phase, wave, amp] = [roll() * 6.3, 7 + roll() * 6, 1 + roll() * 1.6];
  const lane = Array.from({ length: WIDTH }, (_, x) => Math.round((HEIGHT - 1) / 2 + amp * Math.sin(x / wave + phase)));
  const off = (x: number, y: number) => Math.abs(y - lane[x]!);
  const blocks = (c: string) => SET_PIECE_LEGEND[c]!.blocked;
  const inside = (x: number, y: number) => x >= 0 && y >= 0 && x < WIDTH && y < HEIGHT;
  /** Put something down, unless it would block the lane or the party's ground, or stand on what's there. */
  const put = (x: number, y: number, c: string, over = false): boolean => {
    if (!inside(x, y) || (!over && grid[y]![x] !== ".")) return false;
    if (blocks(c) && (off(x, y) <= 1 || (x <= MUSTER + 2 && off(x, y) <= 3))) return false;
    grid[y]![x] = c;
    return true;
  };
  const patch = (cx: number, cy: number, rx: number, ry: number, c: string, fill = 0.85, over = false) => {
    for (let y = Math.floor(cy - ry); y <= cy + ry; y++) for (let x = Math.floor(cx - rx); x <= cx + rx; x++) if (((x - cx) / rx) ** 2 + ((y - cy) / ry) ** 2 <= 1 && roll() < fill) put(x, y, c, over);
  };
  const patches = (n: number, c: string, r0: number, r1: number, fill = 0.85) => {
    for (let i = 0; i < n; i++) patch(int(0, WIDTH - 1), int(0, HEIGHT - 1), r0 + roll() * (r1 - r0), r0 + roll() * (r1 - r0), c, fill);
  };
  const strew = (n: number, c: string) => {
    for (let i = 0; i < n; i++) put(int(0, WIDTH - 1), int(0, HEIGHT - 1), c);
  };
  /** A thing two squares each way, or none of it. */
  const big = (x: number, y: number, c: string) => {
    const four = [
      [x, y],
      [x + 1, y],
      [x, y + 1],
      [x + 1, y + 1],
    ] as const;
    if (four.every(([a, b]) => inside(a, b) && off(a, b) > 1 && (a > MUSTER + 2 || off(a, b) > 3))) for (const [a, b] of four) grid[b]![a] = c;
  };
  /** The outline of a building or a field, broken here and there, with a gateway on the side toward the lane. */
  const outline = (x0: number, y0: number, w: number, d: number, c: string, whole: number) => {
    for (let y = y0; y < y0 + d; y++) for (let x = x0; x < x0 + w; x++) if ((x === x0 || y === y0 || x === x0 + w - 1 || y === y0 + d - 1) && roll() < whole) put(x, y, c, true);
    const [gx, gy] = [x0 + Math.floor(w / 2), y0 < HEIGHT / 2 ? y0 + d - 1 : y0];
    for (const x of [gx, gx + 1]) if (inside(x, gy)) grid[gy]![x] = ".";
  };

  // Water first, so that what grows here grows around it.
  if (place.shore) {
    const top = roll() < 0.5;
    const [p, deep] = [roll() * 6, 3 + roll() * 2];
    for (let x = 0; x < WIDTH; x++) {
      const d = Math.round(deep + Math.sin(x / 5 + p));
      for (let i = 0; i <= d + 1; i++) put(x, top ? i : HEIGHT - 1 - i, i < d ? "w" : i === d ? "_" : "m", true);
    }
  }
  if (place.river) {
    const [x0, p] = [int(15, 19), roll() * 6];
    const bridged = place.way === "road" || place.bridge;
    for (let y = 0; y < HEIGHT; y++) {
      const x = Math.round(x0 + 1.4 * Math.sin(y / 4 + p));
      for (let i = 0; i < 4; i++) {
        const d = off(x + i, y);
        put(x + i, y, bridged && d <= 1 ? "|" : d >= 6 ? "w" : "_", true);
      }
      for (const i of [-1, 4]) if (roll() < 0.5) put(x + i, y, "r");
    }
  }
  if (place.way) for (let x = 0; x < WIDTH; x++) for (let y = lane[x]! - 1; y <= lane[x]! + 1; y++) if (place.way === "road" || y === lane[x]) put(x, y, ":");

  switch (place.feature) {
    case "camp": {
      const side = roll() < 0.5 ? -1 : 1;
      const x = int(17, 23);
      const y = lane[x]! + side * 5;
      put(x, y, "k");
      for (const [dx, dy] of [
        [-4, 0],
        [3, 0],
        [-1, side * 3],
      ] as const)
        big(x + dx, y + dy, "e");
      big(x + 6, y - side, "c");
      for (let i = 0; i < 5; i++) put(x + int(-3, 3), y + int(-2, 2), i < 3 ? "=" : "O");
      break;
    }
    case "ruins":
      for (let i = 0; i < 3; i++) {
        const [w, d] = [int(5, 8), int(4, 6)];
        const [x, y] = [int(10 + i * 8, 12 + i * 8), i % 2 ? int(0, 3) : HEIGHT - d - int(0, 3)];
        outline(x, y, w, d, "W", 0.72);
        patch(x + w / 2, y + d / 2, w / 2, d / 2, ",", 0.4);
        put(x + 1, y + 1, "P");
      }
      strew(3, "P");
      strew(10, ",");
      break;
    case "stones": {
      const x = int(18, 22);
      for (let i = 0; i < 9; i++) {
        const a = (i / 9) * Math.PI * 2;
        put(Math.round(x + 5.5 * Math.cos(a)), Math.round(lane[x]! + 5.5 * Math.sin(a)), "i");
      }
      break;
    }
  }

  switch (place.terrain) {
    case "forest":
      for (let y = 0; y < HEIGHT; y++) for (let x = 0; x < WIDTH; x++) if (roll() < 0.17) put(x, y, "t");
      patches(9, '"', 1, 2.6, 0.6);
      strew(4, "o");
      break;
    case "jungle":
      for (let y = 0; y < HEIGHT; y++) for (let x = 0; x < WIDTH; x++) if (roll() < 0.2) put(x, y, roll() < 0.5 ? "p" : "t");
      patches(16, '"', 1.4, 3.2, 0.75);
      break;
    case "hills":
      for (let i = 0; i < 6; i++) patch(int(0, WIDTH), roll() < 0.5 ? int(0, 6) : HEIGHT - 1 - int(0, 6), 1.5 + roll() * 2.4, 1.2 + roll() * 1.5, "#", 0.95);
      strew(14, "o");
      strew(6, "t");
      patches(8, '"', 1, 2.5, 0.6);
      break;
    case "mountains": {
      // A pass: cliffs either side, coming and going.
      const [a, b] = [roll() * 6, roll() * 6];
      for (let x = 0; x < WIDTH; x++) {
        const up = Math.round(4 + 1.8 * Math.sin(x / 3.4 + a) + roll());
        const down = Math.round(4 + 1.8 * Math.sin(x / 3.9 + b) + roll());
        for (let i = 0; i < up; i++) put(x, i, "#");
        for (let i = 0; i < down; i++) put(x, HEIGHT - 1 - i, "#");
      }
      strew(18, "o");
      patches(8, ",", 1, 2.4, 0.5);
      break;
    }
    case "barren":
      patches(4, "#", 1.2, 2.4, 0.9);
      strew(20, "o");
      patches(8, ",", 1, 2.6, 0.45);
      strew(3, "%");
      break;
    case "desert":
      for (let i = 0; i < 8; i++) patch(int(0, WIDTH), int(0, HEIGHT), 2.5 + roll() * 2.5, 0.9 + roll() * 0.6, "d", 1);
      strew(9, "q");
      strew(5, "o");
      strew(3, "%");
      break;
    case "swamp":
      for (let i = 0; i < 9; i++) {
        const [x, y, r] = [int(0, WIDTH), int(0, HEIGHT), 1.6 + roll() * 2.4];
        patch(x, y, r + 1, r, "_", 1);
        if (y < 6 || y > HEIGHT - 7) patch(x, y, r, r - 0.8, "w", 1, true);
      }
      patches(8, "m", 1.2, 3, 0.8);
      patches(16, "r", 1, 2.2, 0.6);
      strew(16, "t");
      break;
    case "settled":
      for (let i = 0; i < 4; i++) {
        const [w, d] = [int(8, 11), int(5, 7)];
        const [x, y] = [int(0, 3) + (i % 2) * int(17, 21), i < 2 ? int(0, 1) : HEIGHT - d - int(0, 1)];
        outline(x, y, w, d, roll() < 0.6 ? "h" : "n", 0.82);
        for (let b = y + 1; b < y + d - 1; b++) for (let a = x + 1; a < x + w - 1; a++) put(a, b, "u");
      }
      big(int(12, 26), roll() < 0.5 ? lane[18]! - 6 : lane[18]! + 5, "y");
      strew(3, "y");
      strew(7, "t");
      if (roll() < 0.5) big(int(14, 28), lane[20]! + (roll() < 0.5 ? 4 : -5), "c");
      patches(5, "f", 1, 2, 0.5);
      break;
    case "city":
      for (let i = 0; i < 6; i++) {
        const [w, d] = [int(6, 8), int(4, 6)];
        for (let y = 0; y < d; y++) for (let x = 0; x < w; x++) put(2 + (i % 3) * 12 + x, i < 3 ? y : HEIGHT - 1 - y, "W", true);
      }
      strew(6, "O");
      strew(6, "X");
      big(int(14, 26), lane[20]! + 4, "c");
      break;
    default: // open grass
      for (let i = 0; i < 4; i++) patch(int(0, WIDTH), int(0, HEIGHT), 1 + roll() * 1.5, 1 + roll() * 1.5, "t", 0.6);
      strew(5, "t");
      strew(7, "o");
      patches(12, '"', 1, 2.8, 0.6);
      patches(5, "f", 0.8, 1.8, 0.5);
  }

  // No pocket is shut in: ground nobody can walk to becomes more of what shuts it in.
  const seen = new Set<number>([lane[MUSTER]! * WIDTH + MUSTER]);
  const queue = [...seen];
  const open = (x: number, y: number) => inside(x, y) && !blocks(grid[y]![x]!);
  const near = [
    [1, 0],
    [-1, 0],
    [0, 1],
    [0, -1],
  ] as const;
  while (queue.length) {
    const at = queue.pop()!;
    for (const [dx, dy] of near) {
      const [x, y] = [(at % WIDTH) + dx, Math.floor(at / WIDTH) + dy];
      if (!open(x, y) || seen.has(y * WIDTH + x)) continue;
      seen.add(y * WIDTH + x);
      queue.push(y * WIDTH + x);
    }
  }
  for (let y = 0; y < HEIGHT; y++)
    for (let x = 0; x < WIDTH; x++) {
      if (!open(x, y) || seen.has(y * WIDTH + x)) continue;
      const by = near.map(([dx, dy]) => (inside(x + dx, y + dy) ? grid[y + dy]![x + dx]! : ".")).find(blocks);
      grid[y]![x] = by ?? "o";
    }

  const g = Math.max(1, Math.min(MAX_GAP, Math.round(gap)));
  grid[lane[MUSTER]!]![MUSTER] = "@";
  grid[lane[MUSTER + g]!]![MUSTER + g] = "M";
  // Half the time the party comes from the other end.
  const flip = roll() < 0.5;
  return { ground: place.terrain === "water" ? "clear" : place.terrain, rows: grid.map((r) => (flip ? r.reverse() : r).join("")) };
}

/** Kinds of place to choose from, in the editor and the lab. */
export const PLACES: { id: string; name: string; place: Place }[] = [
  { id: "grassland", name: "Grassland", place: { terrain: "grassland" } },
  { id: "forest", name: "Forest", place: { terrain: "forest" } },
  { id: "hills", name: "Hills", place: { terrain: "hills" } },
  { id: "pass", name: "Mountain pass", place: { terrain: "mountains", way: "trail" } },
  { id: "swamp", name: "Swamp", place: { terrain: "swamp" } },
  { id: "desert", name: "Desert", place: { terrain: "desert" } },
  { id: "barren", name: "Barren land", place: { terrain: "barren" } },
  { id: "jungle", name: "Jungle", place: { terrain: "jungle" } },
  { id: "farmland", name: "Farmland", place: { terrain: "settled", way: "trail" } },
  { id: "street", name: "Streets", place: { terrain: "city", way: "road" } },
  { id: "road", name: "Road", place: { terrain: "grassland", way: "road" } },
  { id: "ford", name: "River ford", place: { terrain: "grassland", way: "trail", river: true } },
  { id: "bridge", name: "Bridge", place: { terrain: "grassland", way: "road", river: true } },
  { id: "coast", name: "Coast", place: { terrain: "clear", shore: true } },
  { id: "camp", name: "Camp", place: { terrain: "grassland", feature: "camp" } },
  { id: "ruins", name: "Ruins", place: { terrain: "hills", feature: "ruins" } },
  { id: "stones", name: "Standing stones", place: { terrain: "grassland", feature: "stones" } },
];
