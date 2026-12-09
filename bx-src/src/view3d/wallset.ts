// One wallset's art, described once and drawn by both renderers: an open palette, stone courses
// laid out in wall space (u across the wall 0..1, v up the wall 0..1), and the torchlight model.

export type RGB = readonly [number, number, number];

export type WallStyle = "stone" | "brick" | "wood" | "cave" | "forest" | "town";

export interface Wallset {
  id: string;
  name: string;
  /** How walls and floors are laid out. */
  style: WallStyle;
  /** Open to the sky: no ceiling, a sky behind. */
  outdoor?: boolean;
  /** Torches in sconces and niches on some walls. */
  decor?: boolean;
  /** Leaves, for the forest's walls. */
  leaf?: RGB;
  stone: RGB;
  stoneVariance: number;
  mortar: RGB;
  floor: RGB;
  floorGap: RGB;
  ceiling: RGB;
  wood: RGB;
  woodDark: RGB;
  iron: RGB;
  /** Colour of unlit space: what light fades into. */
  fog: RGB;
  /** Torchlight tint multiplied into lit surfaces. */
  warm: RGB;
}

export const GREY_STONE: Wallset = {
  id: "grey-stone",
  name: "Grey stone",
  style: "stone",
  decor: true,
  stone: [128, 134, 150],
  stoneVariance: 0.12,
  mortar: [58, 58, 68],
  floor: [104, 98, 92],
  floorGap: [44, 40, 38],
  ceiling: [60, 60, 70],
  wood: [138, 92, 52],
  woodDark: [86, 54, 30],
  iron: [84, 88, 100],
  fog: [10, 9, 18],
  warm: [1.08, 0.96, 0.8],
};

export const RED_DUNGEON: Wallset = {
  id: "red-dungeon",
  name: "Red dungeon",
  style: "brick",
  decor: true,
  stone: [150, 72, 58],
  stoneVariance: 0.14,
  mortar: [60, 34, 32],
  floor: [96, 70, 62],
  floorGap: [40, 28, 26],
  ceiling: [56, 36, 36],
  wood: [130, 84, 48],
  woodDark: [80, 48, 28],
  iron: [80, 80, 92],
  fog: [12, 7, 10],
  warm: [1.08, 0.94, 0.8],
};

export const WOOD: Wallset = {
  id: "wood",
  name: "Wood",
  style: "wood",
  decor: true,
  stone: [142, 98, 60],
  stoneVariance: 0.12,
  mortar: [54, 34, 22],
  floor: [122, 86, 54],
  floorGap: [50, 32, 20],
  ceiling: [70, 48, 32],
  wood: [150, 104, 62],
  woodDark: [92, 60, 34],
  iron: [86, 86, 96],
  fog: [12, 9, 10],
  warm: [1.08, 0.96, 0.8],
};

export const CAVE: Wallset = {
  id: "cave",
  name: "Cave rock",
  style: "cave",
  stone: [118, 106, 96],
  stoneVariance: 0.18,
  mortar: [40, 36, 34],
  floor: [92, 84, 76],
  floorGap: [36, 32, 30],
  ceiling: [48, 44, 42],
  wood: [130, 90, 54],
  woodDark: [80, 52, 30],
  iron: [84, 88, 100],
  fog: [8, 8, 12],
  warm: [1.08, 0.96, 0.82],
};

export const FOREST: Wallset = {
  id: "forest",
  name: "Forest",
  style: "forest",
  outdoor: true,
  stone: [70, 112, 62],
  stoneVariance: 0.2,
  mortar: [30, 50, 30],
  leaf: [78, 128, 66],
  floor: [96, 120, 64],
  floorGap: [62, 82, 44],
  ceiling: [0, 0, 0],
  wood: [104, 76, 50],
  woodDark: [70, 50, 34],
  iron: [84, 88, 100],
  fog: [150, 176, 196],
  warm: [1, 1, 1],
};

export const TOWN: Wallset = {
  id: "town",
  name: "Town",
  style: "town",
  outdoor: true,
  stone: [222, 208, 180],
  stoneVariance: 0.06,
  mortar: [90, 62, 40],
  floor: [134, 128, 120],
  floorGap: [70, 66, 62],
  ceiling: [0, 0, 0],
  wood: [104, 70, 44],
  woodDark: [74, 48, 30],
  iron: [84, 88, 100],
  fog: [150, 176, 196],
  warm: [1, 1, 1],
};

export const WALLSETS: Wallset[] = [GREY_STONE, RED_DUNGEON, WOOD, CAVE, FOREST, TOWN];

/** A small deterministic PRNG, so every wall keeps the same stones from frame to frame. */
export function rng(seed: number) {
  let s = seed >>> 0 || 1;
  return () => {
    s ^= s << 13;
    s >>>= 0;
    s ^= s >>> 17;
    s ^= s << 5;
    s >>>= 0;
    return s / 2 ** 32;
  };
}

export function hash(text: string): number {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 16777619);
  return h >>> 0;
}

export type Mat = "stone" | "wood" | "dark" | "leaf" | "iron";

export interface Block {
  u0: number;
  u1: number;
  v0: number;
  v1: number;
  /** -1..1: per-stone colour variation. */
  tone: number;
  /** Which of the wallset's colours; stone by default. */
  mat?: Mat;
  /** An irregular outline in wall space, for rough rock: used instead of the rectangle. */
  poly?: [number, number][];
}

export const COURSES = 4;
export const GAP = 0.018;

/** Staggered courses of stones with uneven widths, inset by half the mortar gap. */
export function stoneLayout(seed: number): Block[] {
  const r = rng(seed);
  const out: Block[] = [];
  const h = 1 / COURSES;
  for (let c = 0; c < COURSES; c++) {
    let u = c % 2 ? -(0.12 + r() * 0.12) : 0;
    while (u < 1) {
      const w = 0.24 + r() * 0.2;
      const u0 = Math.max(0, u);
      const u1 = Math.min(1, u + w);
      if (u1 - u0 > 0.04) {
        out.push({ u0: u0 + GAP / 2, u1: u1 - GAP / 2, v0: c * h + GAP / 2, v1: (c + 1) * h - GAP / 2, tone: r() * 2 - 1 });
      }
      u += w;
    }
  }
  return out;
}

/** Floor flagstones: one cell split into 2×2 stones with jitter. */
export function flagstones(seed: number): Block[] {
  const r = rng(seed);
  const split = 0.42 + r() * 0.16;
  const g = 0.025;
  const rows: Array<[number, number]> = [
    [0, split],
    [split, 1],
  ];
  const out: Block[] = [];
  for (const [v0, v1] of rows) {
    const cut = 0.35 + r() * 0.3;
    for (const [u0, u1] of [
      [0, cut],
      [cut, 1],
    ] as const) {
      out.push({ u0: u0 + g, u1: u1 - g, v0: v0 + g, v1: v1 - g, tone: r() * 2 - 1 });
    }
  }
  return out;
}

/** Torchlight from the party, 0..1, with a gentle flicker. `d` is distance in cells. */
export function torchLight(d: number, t: number): number {
  const flicker = 1 + 0.035 * Math.sin(t * 0.0113) + 0.025 * Math.sin(t * 0.0271 + 1.3) + 0.015 * Math.sin(t * 0.061);
  return Math.min(1, (1.3 * flicker) / (1 + 0.17 * d * d));
}

export function tone(base: RGB, t: number, variance: number): RGB {
  const k = 1 + t * variance;
  return [base[0] * k, base[1] * k, base[2] * k];
}

/** Lit colour: the surface colour under warm torchlight at brightness `light`, fading into fog. */
export function lit(ws: Wallset, base: RGB, light: number, shade = 1): string {
  const f = ws.fog;
  const c = (i: 0 | 1 | 2) => Math.max(0, Math.min(255, Math.round(f[i] + (base[i] * ws.warm[i] * shade - f[i]) * light)));
  return `rgb(${c(0)},${c(1)},${c(2)})`;
}

export const css = (c: RGB, a = 1) =>
  a === 1 ? `rgb(${c.map((v) => Math.round(v)).join(",")})` : `rgba(${c.map((v) => Math.round(v)).join(",")},${a})`;

/** Door layout in wall space, shared by both renderers. */
export const DOOR = {
  frame: { u0: 0.15, u1: 0.85, v0: 0, v1: 0.9 },
  planks: 4,
  leaf: { u0: 0.2, u1: 0.8, v0: 0, v1: 0.85 },
  bands: [
    [0.18, 0.25],
    [0.6, 0.67],
  ] as const,
  ring: { u: 0.7, v: 0.42, r: 0.035 },
};

/** Small, regular bricks in staggered courses: the red dungeon. */
export function brickLayout(seed: number): Block[] {
  const r = rng(seed);
  const out: Block[] = [];
  const rows = 7;
  const h = 1 / rows;
  const g = 0.014;
  for (let c = 0; c < rows; c++) {
    let u = c % 2 ? -0.09 : 0;
    while (u < 1) {
      const w = 0.17 + r() * 0.04;
      const u0 = Math.max(0, u);
      const u1 = Math.min(1, u + w);
      if (u1 - u0 > 0.03) out.push({ u0: u0 + g / 2, u1: u1 - g / 2, v0: c * h + g / 2, v1: (c + 1) * h - g / 2, tone: r() * 2 - 1 });
      u += w;
    }
  }
  return out;
}

/** Vertical planks between a sill and a beam: a wooden hall. */
export function plankLayout(seed: number): Block[] {
  const r = rng(seed);
  const out: Block[] = [];
  const n = 6;
  for (let i = 0; i < n; i++) out.push({ u0: i / n + 0.006, u1: (i + 1) / n - 0.006, v0: 0.08, v1: 0.88, tone: r() * 2 - 1, mat: "wood" });
  out.push({ u0: 0, u1: 1, v0: 0, v1: 0.08, tone: 0, mat: "dark" });
  out.push({ u0: 0, u1: 1, v0: 0.88, v1: 1, tone: 0, mat: "dark" });
  for (const u of [0, 0.5]) out.push({ u0: u, u1: u + 0.05, v0: 0.08, v1: 0.88, tone: -0.4, mat: "dark" });
  return out;
}

/** Big irregular rocks with ragged edges: a cave. */
export function caveLayout(seed: number): Block[] {
  const r = rng(seed);
  const out: Block[] = [];
  const rows = 3;
  for (let c = 0; c < rows; c++) {
    let u = -r() * 0.2;
    while (u < 1) {
      const w = 0.3 + r() * 0.25;
      const u0 = Math.max(0, u);
      const u1 = Math.min(1, u + w);
      const v0 = c / rows;
      const v1 = (c + 1) / rows;
      if (u1 - u0 > 0.06) {
        const j = () => (r() - 0.5) * 0.06;
        const m = 0.02;
        out.push({
          u0,
          u1,
          v0,
          v1,
          tone: r() * 2 - 1,
          poly: [
            [u0 + m + Math.abs(j()), v0 + m + Math.abs(j())],
            [(u0 + u1) / 2 + j(), v0 + m],
            [u1 - m - Math.abs(j()), v0 + m + Math.abs(j())],
            [u1 - m, (v0 + v1) / 2 + j()],
            [u1 - m - Math.abs(j()), v1 - m - Math.abs(j())],
            [(u0 + u1) / 2 + j(), v1 - m],
            [u0 + m + Math.abs(j()), v1 - m - Math.abs(j())],
            [u0 + m, (v0 + v1) / 2 + j()],
          ],
        });
      }
      u += w;
    }
  }
  return out;
}

/** Tree trunks and a wall of leaves: the forest's edge. */
export function forestLayout(seed: number): Block[] {
  const r = rng(seed);
  const out: Block[] = [];
  for (let i = 0; i < 3; i++) {
    const u = 0.12 + i * 0.36 + (r() - 0.5) * 0.08;
    out.push({ u0: u - 0.045, u1: u + 0.045, v0: 0, v1: 0.75, tone: r() - 0.5, mat: "wood" });
  }
  // Clumps of leaves: rounded blobs over the upper wall, overlapping.
  for (let row = 0; row < 3; row++) {
    for (let i = 0; i < 5; i++) {
      const cu = (i + (row % 2) * 0.5) / 4.5;
      const cv = 0.5 + row * 0.2 + (r() - 0.5) * 0.06;
      const ru = 0.13 + r() * 0.05;
      const rv = 0.12 + r() * 0.04;
      const poly: [number, number][] = [];
      for (let k = 0; k < 8; k++) {
        const a = (k / 8) * Math.PI * 2;
        poly.push([Math.max(0, Math.min(1, cu + Math.cos(a) * ru)), Math.max(0, Math.min(1, cv + Math.sin(a) * rv))]);
      }
      out.push({ u0: cu - ru, u1: cu + ru, v0: cv - rv, v1: cv + rv, tone: r() * 2 - 1, mat: "leaf", poly });
    }
  }
  return out;
}

/** Plaster between dark timbers: a half-timbered house front, with a window. */
export function townLayout(seed: number): Block[] {
  const r = rng(seed);
  const out: Block[] = [];
  const t = 0.035;
  out.push({ u0: 0, u1: 1, v0: 0, v1: 1, tone: r() * 0.6 - 0.3 });
  for (const u of [0, 0.5 - t / 2, 1 - t]) out.push({ u0: u, u1: u + t, v0: 0, v1: 1, tone: 0, mat: "dark" });
  for (const v of [0, 0.48, 1 - t]) out.push({ u0: 0, u1: 1, v0: v, v1: v + t, tone: 0, mat: "dark" });
  out.push({ u0: 0.04, u1: 0.46, v0: 0.5, v1: 0.53, tone: 0, mat: "dark", poly: [[0.04, 0.52], [0.07, 0.52], [0.46, 0.94], [0.43, 0.94]] });
  if (r() > 0.4) {
    out.push({ u0: 0.62, u1: 0.86, v0: 0.6, v1: 0.84, tone: 0, mat: "dark" });
    out.push({ u0: 0.64, u1: 0.84, v0: 0.62, v1: 0.82, tone: 0, mat: "iron" });
  } else out.push({ u0: 0.62, u1: 0.86, v0: 0, v1: 0.4, tone: 0, mat: "wood" });
  return out;
}

export function wallLayout(style: WallStyle, seed: number): Block[] {
  switch (style) {
    case "brick":
      return brickLayout(seed);
    case "wood":
      return plankLayout(seed);
    case "cave":
      return caveLayout(seed);
    case "forest":
      return forestLayout(seed);
    case "town":
      return townLayout(seed);
    default:
      return stoneLayout(seed);
  }
}

/** Floor boards along one axis: a wooden hall. */
export function boardsLayout(seed: number): Block[] {
  const r = rng(seed);
  const out: Block[] = [];
  for (let i = 0; i < 5; i++) out.push({ u0: i / 5 + 0.01, u1: (i + 1) / 5 - 0.01, v0: 0, v1: 1, tone: r() * 2 - 1 });
  return out;
}

/** Cobbles: a grid of small rounded stones. */
export function cobbleLayout(seed: number): Block[] {
  const r = rng(seed);
  const out: Block[] = [];
  const n = 5;
  for (let y = 0; y < n; y++)
    for (let x = 0; x < n; x++) {
      const off = (y % 2) * 0.1;
      const u0 = Math.max(0, x / n + off);
      const u1 = Math.min(1, (x + 1) / n + off);
      if (u1 - u0 > 0.05) out.push({ u0: u0 + 0.018, u1: u1 - 0.018, v0: y / n + 0.018, v1: (y + 1) / n - 0.018, tone: r() * 2 - 1 });
    }
  return out;
}

/** Tufts of grass on earth. */
export function grassLayout(seed: number): Block[] {
  const r = rng(seed);
  const out: Block[] = [];
  for (let i = 0; i < 9; i++) {
    const cu = 0.1 + r() * 0.8;
    const cv = 0.1 + r() * 0.8;
    const rr = 0.08 + r() * 0.08;
    const poly: [number, number][] = [];
    for (let k = 0; k < 7; k++) {
      const a = (k / 7) * Math.PI * 2;
      poly.push([cu + Math.cos(a) * rr, cv + Math.sin(a) * rr * (0.8 + r() * 0.4)]);
    }
    out.push({ u0: cu - rr, u1: cu + rr, v0: cv - rr, v1: cv + rr, tone: r() * 2 - 1, poly });
  }
  return out;
}

export function floorLayout(style: WallStyle, seed: number): Block[] {
  switch (style) {
    case "wood":
      return boardsLayout(seed);
    case "town":
      return cobbleLayout(seed);
    case "forest":
      return grassLayout(seed);
    case "cave":
      return caveLayout(seed).map((b) => ({ ...b, poly: b.poly }));
    default:
      return flagstones(seed);
  }
}

/** The colour of a block's material in a wallset. */
export function matColour(ws: Wallset, mat: Mat | undefined): RGB {
  switch (mat) {
    case "wood":
      return ws.wood;
    case "dark":
      return ws.woodDark;
    case "leaf":
      return ws.leaf ?? ws.stone;
    case "iron":
      return ws.iron;
    default:
      return ws.stone;
  }
}
