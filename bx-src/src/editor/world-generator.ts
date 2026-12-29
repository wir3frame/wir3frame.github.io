// Land to start from (WILDERNESS-PLAN W4): a coast along the sides the author picks, heights and wet
// ground from smooth noise, and rivers that run from the heights to the sea. The same seed gives the same land.
import type { Adventure, RegionSpec, Terrain } from "../engine/bxapi";
import { HEX_DIRS, centre, neighbour, parseHex, R } from "../hex/geometry";
import { allHexes, brush, layRoute, paintTerrain, sizeOf, terrainAt, whyDry } from "./world-model";

export type Side = "north" | "east" | "south" | "west";
export type Climate = "mild" | "cold" | "hot";

export interface LandPlan {
  seed: number;
  /** Which sides are sea. */
  coast: Side[];
  climate: Climate;
  /** How much of the land is high ground, and how much is wood and marsh: 0 to 1. */
  heights: number;
  wet: number;
  rivers: number;
}

export const LAND_PLAN: LandPlan = { seed: 1, coast: ["east"], climate: "mild", heights: 0.3, wet: 0.4, rivers: 2 };

/** A steady number from 0 to 1 for a point of a grid. */
function at01(seed: number, x: number, y: number): number {
  let n = Math.imul(x, 374761393) ^ Math.imul(y, 668265263) ^ Math.imul(seed, 1274126177);
  n = Math.imul(n ^ (n >>> 13), 1274126177);
  n = Math.imul(n ^ (n >>> 16), 2246822519);
  return ((n ^ (n >>> 13)) >>> 0) / 4294967296;
}

/** Smooth noise, 0 to 1: two sizes of hills laid over each other. */
function noise(seed: number, x: number, y: number): number {
  const one = (s: number, u: number, v: number) => {
    const [i, j] = [Math.floor(u), Math.floor(v)];
    const ease = (t: number) => t * t * (3 - 2 * t);
    const [a, b] = [ease(u - i), ease(v - j)];
    const top = at01(s, i, j) * (1 - a) + at01(s, i + 1, j) * a;
    const low = at01(s, i, j + 1) * (1 - a) + at01(s, i + 1, j + 1) * a;
    return top * (1 - b) + low * b;
  };
  return one(seed, x, y) * 0.68 + one(seed + 101, x * 2.3, y * 2.3) * 0.32;
}

/**
 * Draw new land over the whole map. Towns, dungeons, roads and named places stay, and stay dry, and so do the
 * `dry` hexes, where events happen. Rivers are drawn again.
 */
export function makeLand(p: Adventure, plan: LandPlan, dry: Iterable<string> = []) {
  const region = p.setting!.region;
  const { width, height } = sizeOf(region);
  const hexes = allHexes(width, height);
  region.routes = region.routes.filter((r) => r.kind !== "river");
  const seed = Math.trunc(plan.seed);
  const field = (n: number, size: number) => new Map(hexes.map((h) => [h, noise(seed * 7 + n, centre(h)[0] / R / size + 31, centre(h)[1] / R / size + 17)]));
  const high = field(1, 7);
  const damp = field(2, 6);
  const open = field(3, 5);
  const shore = field(4, 5);

  const keep = new Set([...dry, ...region.places.map((x) => x.at)]);
  const sea = new Set<string>();
  const reach = { north: height * 0.22, south: height * 0.22, east: width * 0.22, west: width * 0.22 };
  for (const h of hexes) {
    const { col, row } = parseHex(h)!;
    const off = { north: row - 1, south: height - row, east: width - col, west: col - 1 };
    // Bays and headlands: the sea comes in further where the noise is high, and always has the edge itself.
    if (plan.coast.some((s) => off[s] === 0 || off[s] < reach[s] * (0.15 + 1.6 * shore.get(h)!)) && !keep.has(h) && !whyDry(p, h)) sea.add(h);
  }
  const land = hexes.filter((h) => !sea.has(h));
  /** Where a hex comes among the rest, 0 lowest to 1 highest, so a share of the land means just that. */
  const ranks = (by: Map<string, number>, of: string[]) => new Map([...of].sort((a, b) => by.get(a)! - by.get(b)!).map((h, i) => [h, (i + 0.5) / of.length]));
  const heightRank = ranks(high, land);
  const low = land.filter((h) => heightRank.get(h)! <= 1 - plan.heights);
  const dampRank = ranks(damp, low);
  const [wood, bare] = plan.climate === "hot" ? (["jungle", "desert"] as const) : (["forest", "barren"] as const);
  const bareShare = plan.climate === "mild" ? 0.04 : plan.climate === "hot" ? 0.3 : 0.22;
  const ground = new Map<string, Terrain>();
  for (const h of land) {
    const up = heightRank.get(h)!;
    const wet = dampRank.get(h) ?? 0;
    if (up > 1 - plan.heights) ground.set(h, up > 1 - plan.heights * 0.4 ? "mountains" : "hills");
    else if (wet > 1 - plan.wet) ground.set(h, wet > 1 - plan.wet * 0.18 && up < 0.6 ? "swamp" : wood);
    else if (wet < bareShare) ground.set(h, bare);
    else ground.set(h, open.get(h)! > 0.5 ? "clear" : "grassland");
  }
  // Fields round the towns.
  for (const t of p.setting!.towns) for (const h of brush(region, t.at, 1)) if (["clear", "grassland", wood, bare].includes(ground.get(h) ?? "")) ground.set(h, "settled");

  const kinds = new Map<Terrain, string[]>([["water", [...sea]]]);
  for (const [h, t] of ground) kinds.set(t, [...(kinds.get(t) ?? []), h]);
  for (const [t, list] of kinds) paintTerrain(p, list, t);
  drawRivers(p, region, plan, high, seed);
}

/** Rivers from high ground down to the sea, or off the map where there's none. */
function drawRivers(p: Adventure, region: RegionSpec, plan: LandPlan, high: Map<string, number>, seed: number) {
  const { width, height } = sizeOf(region);
  const next = (h: string) => HEX_DIRS.map((d) => neighbour(h, d, width, height));
  const land = [...high.keys()].filter((h) => terrainAt(region, h) !== "water");
  const wet = land.filter((h) => next(h).some((n) => n && terrainAt(region, n) === "water"));
  const mouths = wet.length ? wet : land.filter((h) => next(h).some((n) => !n));
  // How many hexes from each hex to the nearest mouth.
  const off = new Map(mouths.map((h) => [h, 0]));
  for (const [h, n] of off) for (const x of next(h)) if (x && !off.has(x) && terrainAt(region, x) !== "water") off.set(x, n + 1);
  const taken = new Set<string>();
  const springs = land
    .filter((h) => (off.get(h) ?? 0) >= Math.min(4, Math.floor(Math.min(width, height) / 3)))
    .sort((a, b) => high.get(b)! + at01(seed, ...centreInt(b)) * 0.15 - high.get(a)! - at01(seed, ...centreInt(a)) * 0.15);
  let made = 0;
  for (const spring of springs) {
    if (made >= plan.rivers) break;
    if ([...brush(region, spring, 2)].some((h) => taken.has(h))) continue;
    const path = [spring];
    for (let h = spring; off.get(h)! > 0 && !taken.has(h);) {
      const down = next(h).filter((x): x is string => !!x && (off.get(x) ?? Infinity) < off.get(h)!);
      h = down.sort((a, b) => high.get(a)! - high.get(b)!)[0]!;
      path.push(h);
    }
    if (path.length < 2) continue;
    // Its own name keeps it from being run on into the river it meets; the author names it after.
    layRoute(p, "river", path, "New river");
    region.routes.at(-1)!.name = "";
    path.forEach((h) => taken.add(h));
    made++;
  }
}

const centreInt = (h: string): [number, number] => {
  const { col, row } = parseHex(h)!;
  return [col, row];
};
