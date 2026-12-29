// The hexes of an osrlib region: flat-topped, addressed "CCRR" from "0101" at the northwest, with each
// even column half a hex lower. Pure arithmetic: no drawing, and nothing about where the party really is.
import type { ChartView, HexDirection, HexView, Terrain } from "../engine/bxapi";

export const HEX_DIRS: HexDirection[] = ["north", "northeast", "southeast", "south", "southwest", "northwest"];
export const opposite = (d: HexDirection) => HEX_DIRS[(HEX_DIRS.indexOf(d) + 3) % 6]!;

/** Column and row, from 1. */
export interface Hex {
  col: number;
  row: number;
}

export function parseHex(at: string): Hex | null {
  const m = /^(\d\d)(\d\d)$/.exec(at);
  const hex = m && { col: Number(m[1]), row: Number(m[2]) };
  return hex && hex.col > 0 && hex.row > 0 ? hex : null;
}

export const hexAt = (col: number, row: number) => `${String(col).padStart(2, "0")}${String(row).padStart(2, "0")}`;

/** The hex next to this one, or null off a map of this size. */
export function neighbour(at: string, dir: HexDirection, width: number, height: number): string | null {
  const h = parseHex(at);
  if (!h) return null;
  const low = h.col % 2 === 0 ? 1 : 0; // an even column sits half a hex lower
  const [dc, dr] = { north: [0, -1], south: [0, 1], northeast: [1, low - 1], southeast: [1, low], southwest: [-1, low], northwest: [-1, low - 1] }[dir] as [number, number];
  const col = h.col + dc;
  const row = h.row + dr;
  return col < 1 || row < 1 || col > width || row > height ? null : hexAt(col, row);
}

export function directionTo(from: string, to: string, width: number, height: number): HexDirection | null {
  return HEX_DIRS.find((d) => neighbour(from, d, width, height) === to) ?? null;
}

// In drawing units -------------------------------------------------------------------------------

/** From a hex's middle to its corner. */
export const R = 50;
/** From one side of a hex to the opposite side. */
export const TALL = R * Math.sqrt(3);

export type Point = [number, number];

export function centre(at: string): Point {
  const { col, row } = parseHex(at) ?? { col: 1, row: 1 };
  return [R + (col - 1) * 1.5 * R, TALL / 2 + (row - 1) * TALL + (col % 2 === 0 ? TALL / 2 : 0)];
}

/** The size of the whole map. */
export function extent(width: number, height: number): Point {
  return [R * 2 + (width - 1) * 1.5 * R, height * TALL + (width > 1 ? TALL / 2 : 0)];
}

/** The two ends of a hex's side, clockwise, from its middle. */
export function side(dir: HexDirection): [Point, Point] {
  const a = ((HEX_DIRS.indexOf(dir) * 60 - 120) * Math.PI) / 180;
  const p = (t: number): Point => [R * Math.cos(t), R * Math.sin(t)];
  return [p(a), p(a + Math.PI / 3)];
}

/** The middle of a hex's side, from its middle. */
export function sideMiddle(dir: HexDirection): Point {
  const a = ((HEX_DIRS.indexOf(dir) * 60 - 90) * Math.PI) / 180;
  return [(TALL / 2) * Math.cos(a), (TALL / 2) * Math.sin(a)];
}

/** The hex under a point, or null off the map. */
export function hexUnder([x, y]: Point, width: number, height: number): string | null {
  const near = Math.round((x - R) / (1.5 * R)) + 1;
  let best: string | null = null;
  let least = Infinity;
  for (let col = near - 1; col <= near + 1; col++) {
    if (col < 1 || col > width) continue;
    const row = Math.round((y - TALL / 2 - (col % 2 === 0 ? TALL / 2 : 0)) / TALL) + 1;
    if (row < 1 || row > height) continue;
    const [cx, cy] = centre(hexAt(col, row));
    const d = (x - cx) ** 2 + (y - cy) ** 2;
    if (d < least) [best, least] = [hexAt(col, row), d];
  }
  return best && least <= R * R ? best : null;
}

// Planning a march -------------------------------------------------------------------------------

/** How long osrlib's terrains take to leave, against a road's 40. Used only to choose between ways and to guess at times. */
const COST: Record<Terrain, number> = { clear: 60, grassland: 60, settled: 60, city: 60, forest: 90, hills: 90, barren: 90, desert: 90, jungle: 120, swamp: 120, mountains: 120, water: Infinity };
const ROAD = 40;

export const leaveCost = (h: HexView, dir: HexDirection) => (h.routes.some((r) => r.kind === "road" && r.directions.includes(dir)) ? Math.min(ROAD, COST[h.terrain]) : COST[h.terrain]);

/**
 * The quickest way the party knows from one hex to another, as the hexes after `from`, with its cost; null when
 * it knows none. The way keeps to charted dry land. Its last hex may be uncharted, one step into the unknown.
 */
export function route(chart: ChartView, from: string, to: string): { path: string[]; cost: number } | null {
  if (from === to) return null;
  const known = new Map(chart.hexes.map((h) => [h.at, h]));
  if (known.get(to)?.terrain === "water") return null;
  const best = new Map([[from, 0]]);
  const back = new Map<string, string>();
  const open = new Set([from]);
  while (open.size) {
    const at = [...open].reduce((a, b) => (best.get(b)! < best.get(a)! ? b : a));
    open.delete(at);
    if (at === to) break;
    const h = known.get(at);
    if (!h) continue;
    for (const d of HEX_DIRS) {
      const next = neighbour(at, d, chart.width, chart.height);
      if (!next || h.shore.includes(d) || known.get(next)?.terrain === "water" || (!known.has(next) && next !== to)) continue;
      const cost = best.get(at)! + leaveCost(h, d);
      if (cost >= (best.get(next) ?? Infinity)) continue;
      best.set(next, cost);
      back.set(next, at);
      open.add(next);
    }
  }
  if (!best.has(to)) return null;
  const path = [to];
  while (back.get(path[0]!) !== from) path.unshift(back.get(path[0]!)!);
  return { path, cost: best.get(to)! };
}
