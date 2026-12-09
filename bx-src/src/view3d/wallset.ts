// One wallset's art, described once and drawn by both renderers: an open palette, stone courses
// laid out in wall space (u across the wall 0..1, v up the wall 0..1), and the torchlight model.

export type RGB = readonly [number, number, number];

export interface Wallset {
  id: string;
  name: string;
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

export interface Block {
  u0: number;
  u1: number;
  v0: number;
  v1: number;
  /** -1..1: per-stone colour variation. */
  tone: number;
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
