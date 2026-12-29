// One wallset's art, described once and drawn by both renderers: an open palette, stone courses
// laid out in wall space (u across the wall 0..1, v up the wall 0..1), and the torchlight model.

export type RGB = readonly [number, number, number];

export type WallStyle = "stone" | "brick" | "wood" | "cave" | "forest" | "town" | "temple" | "sewer" | "castle" | "crypt" | "ice" | "lava";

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
  /** A trim colour: a temple's gilt frieze, a castle's banners, a sewer's slime line, a crypt's bones. */
  accent?: RGB;
  /** Standing liquid on the floor: a sewer's channel. */
  liquid?: RGB;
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
  stone: [121, 128, 132],
  stoneVariance: 0.12,
  mortar: [62, 64, 63],
  floor: [97, 98, 94],
  floorGap: [48, 48, 45],
  ceiling: [53, 57, 60],
  wood: [138, 92, 52],
  woodDark: [86, 54, 30],
  iron: [84, 88, 100],
  fog: [12, 21, 28],
  warm: [1.08, 0.96, 0.8],
};

export const RED_DUNGEON: Wallset = {
  id: "red-dungeon",
  name: "Red dungeon",
  style: "brick",
  stone: [142, 83, 64],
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

export const TEMPLE: Wallset = {
  id: "temple",
  name: "Temple",
  style: "temple",
  stone: [176, 168, 152],
  stoneVariance: 0.09,
  mortar: [78, 72, 64],
  accent: [178, 136, 58],
  floor: [150, 142, 130],
  floorGap: [70, 64, 58],
  ceiling: [84, 78, 72],
  wood: [140, 92, 50],
  woodDark: [92, 58, 32],
  iron: [150, 120, 60],
  fog: [14, 11, 16],
  warm: [1.06, 0.97, 0.84],
};

export const SEWER: Wallset = {
  id: "sewer",
  name: "Sewer",
  style: "sewer",
  stone: [118, 100, 80],
  stoneVariance: 0.16,
  mortar: [46, 42, 34],
  accent: [66, 80, 46],
  liquid: [40, 66, 58],
  floor: [92, 86, 74],
  floorGap: [34, 34, 28],
  ceiling: [44, 42, 36],
  wood: [104, 78, 52],
  woodDark: [62, 46, 30],
  iron: [72, 74, 70],
  fog: [6, 9, 7],
  warm: [1.02, 1, 0.86],
};

export const CASTLE: Wallset = {
  id: "castle",
  name: "Castle",
  style: "castle",
  stone: [146, 140, 130],
  stoneVariance: 0.1,
  mortar: [70, 66, 62],
  accent: [150, 40, 44],
  floor: [112, 104, 96],
  floorGap: [52, 48, 46],
  ceiling: [58, 54, 52],
  wood: [130, 86, 48],
  woodDark: [82, 52, 28],
  iron: [86, 90, 100],
  fog: [10, 9, 14],
  warm: [1.08, 0.96, 0.8],
};

export const CRYPT: Wallset = {
  id: "crypt",
  name: "Crypt",
  style: "crypt",
  stone: [104, 108, 104],
  stoneVariance: 0.12,
  mortar: [42, 44, 44],
  accent: [214, 204, 180],
  floor: [86, 88, 84],
  floorGap: [34, 36, 36],
  ceiling: [40, 42, 42],
  wood: [96, 76, 56],
  woodDark: [30, 28, 32],
  iron: [70, 74, 80],
  fog: [6, 8, 10],
  warm: [0.98, 0.98, 0.96],
};

export const ICE: Wallset = {
  id: "ice",
  name: "Ice cave",
  style: "ice",
  stone: [142, 172, 198],
  stoneVariance: 0.1,
  mortar: [64, 88, 112],
  accent: [226, 238, 250],
  floor: [128, 156, 180],
  floorGap: [70, 94, 116],
  ceiling: [84, 106, 128],
  wood: [120, 96, 70],
  woodDark: [44, 64, 88],
  iron: [96, 112, 130],
  fog: [7, 11, 20],
  warm: [0.94, 1, 1.1],
};

export const LAVA: Wallset = {
  id: "lava",
  name: "Lava caves",
  style: "lava",
  stone: [66, 56, 56],
  stoneVariance: 0.16,
  mortar: [74, 32, 18],
  accent: [255, 132, 36],
  liquid: [236, 96, 24],
  floor: [72, 60, 56],
  floorGap: [110, 44, 18],
  ceiling: [38, 30, 30],
  wood: [110, 78, 50],
  woodDark: [24, 18, 18],
  iron: [80, 72, 70],
  fog: [16, 6, 4],
  warm: [1.14, 0.92, 0.74],
};

export const WALLSETS: Wallset[] = [GREY_STONE, RED_DUNGEON, WOOD, CAVE, FOREST, TOWN, TEMPLE, SEWER, CASTLE, CRYPT, ICE, LAVA];

const UNDERGROUND = [GREY_STONE, RED_DUNGEON, CAVE, WOOD];

/** A level's wallset: the module's choice, else outdoors by its light, else by depth. */
export function wallsetForLevel(light: "dark" | "daylight" | "open_sky", levelNumber: number, chosen?: string): Wallset {
  const named = WALLSETS.find((w) => w.id === chosen);
  if (named) return named;
  if (light === "open_sky") return FOREST;
  if (light === "daylight") return TOWN;
  return UNDERGROUND[(Math.max(1, levelNumber) - 1) % UNDERGROUND.length]!;
}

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

export type Mat = "stone" | "wood" | "dark" | "leaf" | "iron" | "accent" | "liquid" | "stain" | "crack" | "moss" | "hole" | "brass" | "soot";

/** A short chisel cut on occasional broad, solid blocks. Both projections
 * use the same local coordinates. Keep the cut clear of mortar and trim. */
export function toolMark(b:Block,style:WallStyle): [number,number][] | null {
  const w=b.u1-b.u0,h=b.v1-b.v0;
  if(b.poly || b.alpha!==undefined || (b.mat && b.mat!=="stone") || w<.13 || h<.09 ||
      Math.abs(b.tone)<.34 || !["castle","crypt","stone","brick","sewer","temple"].includes(style))return null;
  const u=b.u0+w*(b.tone>0?.23:.65),v=b.v0+.64*h;
  return [[u,v],[u+.18*w,v+.06*h],[u+.12*w,v-.04*h],[u+.25*w,v-.14*h],[u+.08*w,v-.09*h]];
}

export interface Block {
  /** Plain wall courses, replaceable independently of larger architectural details. */
  masonry?: boolean;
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
  /** See-through, for stains and moss laid over the stones. */
  alpha?: number;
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
        out.push({ masonry: true, u0: u0 + GAP / 2, u1: u1 - GAP / 2, v0: c * h + GAP / 2, v1: (c + 1) * h - GAP / 2, tone: r() * 2 - 1 });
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

/** Torchlight from the party, 0..1: steady, fading with distance `d` in cells. */
export function torchLight(d: number, _t = 0): number {
  return Math.min(1, 1.3 / (1 + 0.17 * d * d));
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
      if (u1 - u0 > 0.03) out.push({ masonry: true, u0: u0 + g / 2, u1: u1 - g / 2, v0: c * h + g / 2, v1: (c + 1) * h - g / 2, tone: r() * 2 - 1 });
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

/** Courses of stones between v0 and v1, staggered, for the styles built on plain masonry. */
export function courses(r: () => number, v0: number, v1: number, rows: number, minW: number, spread: number, gap = GAP): Block[] {
  const out: Block[] = [];
  const h = (v1 - v0) / rows;
  for (let c = 0; c < rows; c++) {
    let u = c % 2 ? -(minW / 2 + r() * 0.08) : 0;
    while (u < 1) {
      const w = minW + r() * spread;
      const a = Math.max(0, u);
      const b = Math.min(1, u + w);
      if (b - a > 0.04) out.push({ masonry: true, u0: a + gap / 2, u1: b - gap / 2, v0: v0 + c * h + gap / 2, v1: v0 + (c + 1) * h - gap / 2, tone: r() * 2 - 1 });
      u += w;
    }
  }
  return out;
}

/** Tall dressed blocks over a dark plinth, a fluted pilaster and a gilt frieze: a temple. */
export function templeLayout(seed: number): Block[] {
  const r = rng(seed);
  const out = courses(r, 0.1, 0.84, 3, 0.36, 0.2, 0.02).map((b) => ({ ...b, tone: b.tone * 0.6 }));
  out.push({ u0: 0, u1: 1, v0: 0, v1: 0.09, tone: -0.6 });
  out.push({ u0: 0, u1: 1, v0: 0.85, v1: 0.92, tone: 0, mat: "accent" });
  out.push({ u0: 0, u1: 1, v0: 0.93, v1: 1, tone: 0.3 });
  // A pilaster at the wall's middle, with three flutes.
  out.push({ u0: 0.44, u1: 0.56, v0: 0.09, v1: 0.85, tone: 0.5 });
  for (const u of [0.465, 0.495, 0.525]) out.push({ u0: u, u1: u + 0.012, v0: 0.13, v1: 0.8, tone: -0.9 });
  out.push({ u0: 0.42, u1: 0.58, v0: 0.8, v1: 0.85, tone: 0.8 });
  return out;
}

/** Brick over a slimy waterline, with a drain mouth now and then: a sewer. */
export function sewerLayout(seed: number): Block[] {
  const r = rng(seed);
  const out = brickLayout(seed).map((b) => (b.v1 < 0.3 ? { ...b, mat: "accent" as Mat, tone: b.tone * 0.6 } : b));
  // Dribbles of slime below the line.
  for (let i = 0; i < 4; i++) {
    const u = 0.08 + r() * 0.84;
    out.push({ u0: u, u1: u + 0.025, v0: 0.18 + r() * 0.1, v1: 0.34 + r() * 0.06, tone: -0.4, mat: "accent" });
  }
  if (r() > 0.45) {
    const poly: [number, number][] = [];
    for (let k = 0; k <= 10; k++) {
      const a = (k / 10) * Math.PI;
      poly.push([0.5 + Math.cos(a) * 0.14, 0.12 + Math.sin(a) * 0.2]);
    }
    out.push({ u0: 0.36, u1: 0.64, v0: 0.12, v1: 0.32, tone: 0, mat: "dark", poly });
    for (const u of [0.41, 0.47, 0.53, 0.59]) out.push({ u0: u - 0.008, u1: u + 0.008, v0: 0.12, v1: 0.3, tone: 0, mat: "iron" });
  }
  return out;
}

/** Big squared blocks, and on some walls a hanging banner: a castle. */
export function castleLayout(seed: number): Block[] {
  const r = rng(seed);
  const out = courses(r, 0, 1, 3, 0.3, 0.16, 0.02);
  if (r() > 0.5) {
    const u = 0.3 + r() * 0.2;
    const w = 0.2;
    out.push({ u0: u - 0.02, u1: u + w + 0.02, v0: 0.86, v1: 0.89, tone: 0, mat: "dark" });
    out.push({ u0: u, u1: u + w, v0: 0.3, v1: 0.86, tone: 0, mat: "accent", poly: [[u, 0.86], [u + w, 0.86], [u + w, 0.36], [u + w / 2, 0.28], [u, 0.36]] });
    out.push({ u0: u + 0.015, u1: u + w - 0.015, v0: 0.78, v1: 0.8, tone: 0, mat: "iron" });
    const cx = u + w / 2;
    out.push({ u0: cx - 0.05, u1: cx + 0.05, v0: 0.5, v1: 0.66, tone: 0.9, mat: "iron", poly: [[cx - 0.05, 0.66], [cx + 0.05, 0.66], [cx + 0.05, 0.56], [cx, 0.49], [cx - 0.05, 0.56]] });
  }
  return out;
}

/** Stone courses cut by rows of burial niches, some with bones showing: a crypt. */
export function cryptLayout(seed: number): Block[] {
  const r = rng(seed);
  const out = courses(r, 0, 1, 5, 0.22, 0.18);
  for (const [v0, v1] of [[0.18, 0.4], [0.56, 0.78]] as const) {
    // Two columns, leaving the middle clear for a torch or a niche of the wallset's decor.
    for (const u of [0.05, 0.69]) {
      const w = 0.26;
      out.push({ u0: u - 0.015, u1: u + w + 0.015, v0: v0 - 0.025, v1: v1 + 0.025, tone: 0.5 });
      out.push({ u0: u, u1: u + w, v0, v1, tone: 0, mat: "dark" });
      const k = r();
      if (k < 0.4) {
        // A skull at the niche's mouth.
        const cx = u + w * (0.3 + r() * 0.4);
        out.push({ u0: cx - 0.04, u1: cx + 0.04, v0, v1: v0 + 0.1, tone: 0, mat: "accent", poly: [[cx - 0.022, v0 + 0.01], [cx + 0.022, v0 + 0.01], [cx + 0.028, v0 + 0.04], [cx + 0.042, v0 + 0.06], [cx + 0.038, v0 + 0.1], [cx, v0 + 0.12], [cx - 0.038, v0 + 0.1], [cx - 0.042, v0 + 0.06], [cx - 0.028, v0 + 0.04]] });
        out.push({ u0: cx - 0.028, u1: cx - 0.006, v0: v0 + 0.055, v1: v0 + 0.08, tone: 0, mat: "dark" });
        out.push({ u0: cx + 0.006, u1: cx + 0.028, v0: v0 + 0.055, v1: v0 + 0.08, tone: 0, mat: "dark" });
      } else if (k < 0.7) {
        // Long bones stacked in the niche.
        for (let i = 0; i < 3; i++) out.push({ u0: u + 0.02, u1: u + w - 0.03, v0: v0 + 0.015 + i * 0.03, v1: v0 + 0.035 + i * 0.03, tone: r() - 0.5, mat: "accent" });
      } else {
        // Sealed with a slab.
        out.push({ u0: u + 0.01, u1: u + w - 0.01, v0: v0 + 0.01, v1: v1 - 0.01, tone: -0.3 });
      }
    }
  }
  return out;
}

/** Glassy blue rock, icicles hanging from the top and streaks of frost: an ice cave. */
export function iceLayout(seed: number): Block[] {
  const r = rng(seed ^ 0x1ce);
  const out = caveLayout(seed).map((b) => ({ ...b, tone: b.tone * 0.7 }));
  for (let i = 0; i < 3; i++) {
    const u = 0.1 + r() * 0.75;
    const v = 0.25 + r() * 0.5;
    out.push({ u0: u, u1: u + 0.12, v0: v, v1: v + 0.06, tone: 0.2, mat: "accent", poly: [[u, v], [u + 0.012, v], [u + 0.12, v + 0.06], [u + 0.108, v + 0.06]] });
  }
  let u = 0.02 + r() * 0.06;
  while (u < 0.95) {
    const w = 0.03 + r() * 0.03;
    const len = 0.08 + r() * 0.18;
    out.push({ u0: u, u1: u + w, v0: 1 - len, v1: 1, tone: r() * 0.6 - 0.2, mat: "accent", poly: [[u, 1], [u + w, 1], [u + w * (0.4 + r() * 0.2), 1 - len]] });
    u += w + 0.04 + r() * 0.1;
  }
  return out;
}

/** Black rock split by glowing cracks of magma: a lava cave. */
export function lavaLayout(seed: number): Block[] {
  const r = rng(seed ^ 0x1a7a);
  const out = caveLayout(seed);
  for (let i = 0; i < 1 + Math.floor(r() * 2); i++) {
    // A crack wandering up the wall, as a chain of thin glowing pieces.
    let u = 0.1 + r() * 0.8;
    let v = r() * 0.2;
    while (v < 0.9) {
      const du = Math.min(0.96, Math.max(0.04, u + (r() - 0.5) * 0.22)) - u;
      const dv = Math.min(0.06 + r() * 0.08, 1 - v);
      const w = 0.003 + r() * 0.003;
      out.push({ u0: Math.min(u, u + du) - w, u1: Math.max(u, u + du) + w, v0: v, v1: v + dv, tone: r() * 0.4, mat: "accent", poly: [[u - w, v], [u + w, v], [u + du + w, v + dv], [u + du - w, v + dv]] });
      u += du;
      v += dv;
    }
  }
  // The glow of lava below, on the foot of the wall.
  out.push({ u0: 0, u1: 1, v0: 0, v1: 0.05, tone: -0.4, mat: "accent" });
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
    case "temple":
      return templeLayout(seed);
    case "sewer":
      return sewerLayout(seed);
    case "castle":
      return castleLayout(seed);
    case "crypt":
      return cryptLayout(seed);
    case "ice":
      return iceLayout(seed);
    case "lava":
      return lavaLayout(seed);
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

/** Squares of two tones, four by four: a temple's chequered floor. */
export function checkerLayout(_seed: number): Block[] {
  const out: Block[] = [];
  const n = 4;
  const g = 0.006;
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) out.push({ u0: x / n + g, u1: (x + 1) / n - g, v0: y / n + g, v1: (y + 1) / n - g, tone: (x + y) % 2 ? 0.9 : -0.9 });
  return out;
}

/** Walkways of flagstones beside a channel of foul water running north to south. */
export function channelLayout(seed: number): Block[] {
  const r = rng(seed);
  const out: Block[] = [];
  for (const [u0, u1] of [[0, 0.3], [0.7, 1]] as const) for (let y = 0; y < 3; y++) out.push({ u0: u0 + 0.015, u1: u1 - 0.015, v0: y / 3 + 0.015, v1: (y + 1) / 3 - 0.015, tone: r() * 2 - 1 });
  out.push({ u0: 0.3, u1: 0.33, v0: 0, v1: 1, tone: -0.5, mat: "accent" });
  out.push({ u0: 0.67, u1: 0.7, v0: 0, v1: 1, tone: -0.5, mat: "accent" });
  out.push({ u0: 0.33, u1: 0.67, v0: 0, v1: 1, tone: 0, mat: "liquid" });
  // Ripples.
  for (let i = 0; i < 3; i++) {
    const v = 0.15 + i * 0.3 + r() * 0.1;
    out.push({ u0: 0.4 + r() * 0.08, u1: 0.55 + r() * 0.08, v0: v, v1: v + 0.015, tone: 0.9, mat: "liquid" });
  }
  return out;
}

/** Large square slabs, two by two. */
export function slabLayout(seed: number): Block[] {
  const r = rng(seed);
  const out: Block[] = [];
  for (let y = 0; y < 2; y++) for (let x = 0; x < 2; x++) out.push({ u0: x / 2 + 0.02, u1: (x + 1) / 2 - 0.02, v0: y / 2 + 0.02, v1: (y + 1) / 2 - 0.02, tone: r() * 2 - 1 });
  return out;
}

/** Flagstones, and now and then a grave slab with a carved cross. */
export function graveLayout(seed: number, flags = flagstones): Block[] {
  const r = rng(seed);
  if (r() > 0.25) return flags(seed);
  const out: Block[] = [{ u0: 0.04, u1: 0.96, v0: 0.04, v1: 0.96, tone: -0.6 }, { u0: 0.22, u1: 0.78, v0: 0.12, v1: 0.88, tone: 0.5 }];
  out.push({ u0: 0.475, u1: 0.525, v0: 0.24, v1: 0.76, tone: -0.9 }, { u0: 0.34, u1: 0.66, v0: 0.56, v1: 0.6, tone: -0.9 });
  return out;
}

/** Sheets of ice with dark cracks and patches of frost. */
export function iceFloorLayout(seed: number, flags = flagstones): Block[] {
  const r = rng(seed ^ 0xf10e);
  const out = flags(seed).map((b) => ({ ...b, tone: b.tone * 0.4 }));
  for (let i = 0; i < 2; i++) {
    const u = 0.1 + r() * 0.35;
    const v = 0.25 + r() * 0.4;
    const du = 0.15 + r() * 0.2;
    const dv = (r() - 0.5) * 0.4;
    out.push({ u0: u, u1: u + du, v0: Math.min(v, v + dv), v1: Math.max(v, v + dv), tone: 0, mat: "dark", poly: [[u, v], [u + du, v + dv], [u + du, v + dv + 0.012], [u, v + 0.012]] });
  }
  const cu = 0.2 + r() * 0.6;
  const cv = 0.2 + r() * 0.6;
  const poly: [number, number][] = [];
  for (let k = 0; k < 8; k++) {
    const a = (k / 8) * Math.PI * 2;
    poly.push([cu + Math.cos(a) * (0.08 + r() * 0.05), cv + Math.sin(a) * (0.06 + r() * 0.05)]);
  }
  out.push({ u0: cu - 0.13, u1: cu + 0.13, v0: cv - 0.11, v1: cv + 0.11, tone: 0, mat: "accent", poly });
  return out;
}

/** Basalt flags, and in some cells a channel of molten rock running through. */
export function lavaFloorLayout(seed: number, flags = flagstones): Block[] {
  const r = rng(seed ^ 0xf1a);
  if (r() > 0.4) {
    const out = flags(seed);
    const u = 0.2 + r() * 0.6;
    out.push({ u0: u - 0.01, u1: u + 0.01, v0: 0.1, v1: 0.9, tone: 0, mat: "accent", poly: [[u - 0.008, 0.1], [u + 0.008, 0.1], [u + 0.06, 0.5], [u - 0.01, 0.9], [u - 0.02, 0.9], [u + 0.045, 0.5]] });
    return out;
  }
  const out: Block[] = [];
  for (const [u0, u1] of [[0, 0.32], [0.68, 1]] as const) for (let y = 0; y < 3; y++) out.push({ u0: u0 + 0.015, u1: u1 - 0.015, v0: y / 3 + 0.015, v1: (y + 1) / 3 - 0.015, tone: r() * 2 - 1 });
  out.push({ u0: 0.32, u1: 0.68, v0: 0, v1: 1, tone: 0, mat: "liquid" });
  for (let i = 0; i < 4; i++) {
    const v = 0.1 + i * 0.22 + r() * 0.06;
    const u = 0.38 + r() * 0.2;
    out.push({ u0: u, u1: u + 0.06, v0: v, v1: v + 0.04, tone: -0.6, mat: "dark" });
  }
  return out;
}

export function floorLayout(style: WallStyle, seed: number, flags = flagstones): Block[] {
  switch (style) {
    case "wood":
      return boardsLayout(seed);
    case "town":
      return cobbleLayout(seed);
    case "forest":
      return grassLayout(seed);
    case "cave":
      return caveLayout(seed).map((b) => ({ ...b, poly: b.poly }));
    case "temple":
      return checkerLayout(seed);
    case "sewer":
      return channelLayout(seed);
    case "castle":
      return slabLayout(seed);
    case "crypt":
      return graveLayout(seed, flags);
    case "ice":
      return iceFloorLayout(seed, flags);
    case "lava":
      return lavaFloorLayout(seed, flags);
    default:
      return flags(seed);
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
    case "accent":
      return ws.accent ?? ws.stone;
    case "liquid":
      return ws.liquid ?? ws.floor;
    case "stain":
      return [54, 58, 50];
    case "crack":
      return [14, 12, 18];
    case "moss":
      return [70, 102, 52];
    case "hole":
      return [26, 24, 32];
    case "brass":
      return [196, 156, 70];
    case "soot":
      return [20, 18, 20];
    default:
      return ws.stone;
  }
}
