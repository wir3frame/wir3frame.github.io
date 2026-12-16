// What a wall, a door or a spot on a wall looks like, beyond its wallset's colours. Three libraries,
// each a list that can grow:
//
// - Wall looks: masonry patterns and wear (stone sizes, rubble, water stains, cracks, missing stones).
//   Each wall of a level gets one at random when the level is drawn, from a hash of the level and the
//   edge, so it keeps its look; a module can pick one by hand.
// - Door looks: planks, iron bands, studs, braces, iron plates, double leaves, an arched top. Placed
//   the same way.
// - Fixtures: things set on one side of a wall by hand, never at random: an alcove, an empty torch
//   sconce, a lever, a push stone, a plaque, chains, a drain grate.
//
// Everything is laid out in wall space, u across the wall (0..1) and v up it (1 is the top), so the
// 3D renderer projects it like the stones.
import {
  type Block,
  GAP,
  type Mat,
  brickLayout,
  castleLayout,
  caveLayout,
  courses,
  cryptLayout,
  forestLayout,
  hash,
  iceLayout,
  lavaLayout,
  plankLayout,
  rng,
  sewerLayout,
  stoneLayout,
  templeLayout,
  townLayout,
} from "./wallset";

// ---- Wall looks ---------------------------------------------------------------------------------

export interface WallLook {
  id: string;
  name: string;
  about: string;
  layout(seed: number): Block[];
}

/** Courses of stones: `heights` from the floor up (summing to 1), widths between `wMin` and `wMax`. */
function coursed(seed: number, heights: number[], wMin: number, wMax: number, gap = GAP): Block[] {
  const r = rng(seed);
  const out: Block[] = [];
  let v = 0;
  heights.forEach((h, c) => {
    let u = c % 2 ? -(wMin * 0.4 + r() * wMin * 0.5) : 0;
    while (u < 1) {
      const w = wMin + r() * (wMax - wMin);
      const u0 = Math.max(0, u);
      const u1 = Math.min(1, u + w);
      if (u1 - u0 > 0.04) out.push({ masonry: true, u0: u0 + gap / 2, u1: u1 - gap / 2, v0: v + gap / 2, v1: v + h - gap / 2, tone: r() * 2 - 1 });
      u += w;
    }
    v += h;
  });
  return out;
}

const even = (n: number) => Array.from({ length: n }, () => 1 / n);
const clamp01 = (n: number) => Math.max(0, Math.min(1, n));

/** Random rubble: a grid of jittered corners, so the stones are irregular but still fit together. */
function rubble(seed: number): Block[] {
  const r = rng(seed);
  const rows = 6;
  const cols = 5;
  // Corner points; the outer ones stay on the wall's edges.
  const pt: [number, number][][] = [];
  for (let j = 0; j <= rows; j++) {
    pt.push([]);
    for (let i = 0; i <= cols; i++) {
      const edgeU = i === 0 || i === cols;
      const edgeV = j === 0 || j === rows;
      const u = i / cols + (edgeU ? 0 : (r() - 0.5) * 0.12);
      const v = j / rows + (edgeV ? 0 : (r() - 0.5) * 0.09);
      pt[j]!.push([u, v]);
    }
  }
  const out: Block[] = [];
  for (let j = 0; j < rows; j++) {
    // Every other row is offset by half a stone: merge pairs of cells so the joints don't line up.
    const offset = j % 2;
    for (let i = 0; i < cols; ) {
      const span = offset && i === 0 ? 1 : r() < 0.3 && i + 2 <= cols ? 2 : 1;
      const corners: [number, number][] = [pt[j]![i]!, pt[j]![i + span]!, pt[j + 1]![i + span]!, pt[j + 1]![i]!];
      // Shrink toward the middle for the mortar, and knock the corners off a little.
      const cu = corners.reduce((a, p) => a + p[0], 0) / 4;
      const cv = corners.reduce((a, p) => a + p[1], 0) / 4;
      const poly: [number, number][] = [];
      corners.forEach((p, k) => {
        const q = corners[(k + 1) % 4]!;
        const shrink = (a: [number, number]): [number, number] => [clamp01(cu + (a[0] - cu) * 0.9), clamp01(cv + (a[1] - cv) * 0.86)];
        const a = shrink(p);
        const b = shrink(q);
        poly.push([a[0] + (b[0] - a[0]) * 0.12, a[1] + (b[1] - a[1]) * 0.12], [a[0] + (b[0] - a[0]) * 0.88, a[1] + (b[1] - a[1]) * 0.88]);
      });
      const us = poly.map((p) => p[0]);
      const vs = poly.map((p) => p[1]);
      out.push({ u0: Math.min(...us), u1: Math.max(...us), v0: Math.min(...vs), v1: Math.max(...vs), tone: r() * 2 - 1, poly });
      i += span;
    }
  }
  return out;
}

/** A thin wandering line, as a polygon: a crack, or a trickle. Points run along it; `w` is its half-width at each. */
function strand(points: [number, number][], w: (t: number) => number, mat: Mat | undefined, alpha?: number): Block {
  const left: [number, number][] = [];
  const right: [number, number][] = [];
  points.forEach((p, i) => {
    const a = points[Math.max(0, i - 1)]!;
    const b = points[Math.min(points.length - 1, i + 1)]!;
    let nx = -(b[1] - a[1]);
    let ny = b[0] - a[0];
    const n = Math.hypot(nx, ny) || 1;
    nx /= n;
    ny /= n;
    const k = w(i / (points.length - 1));
    left.push([clamp01(p[0] + nx * k), clamp01(p[1] + ny * k)]);
    right.push([clamp01(p[0] - nx * k), clamp01(p[1] - ny * k)]);
  });
  const poly = [...left, ...right.reverse()];
  const us = poly.map((p) => p[0]);
  const vs = poly.map((p) => p[1]);
  return { u0: Math.min(...us), u1: Math.max(...us), v0: Math.min(...vs), v1: Math.max(...vs), tone: 0, mat, poly, alpha };
}

/** A crack from a point, zigzagging down (or across), with a branch or two. */
function cracks(r: () => number, n: number): Block[] {
  const out: Block[] = [];
  for (let c = 0; c < n; c++) {
    let u = 0.2 + r() * 0.6;
    let v = 0.75 + r() * 0.2;
    const pts: [number, number][] = [[u, v]];
    const steps = 6 + Math.floor(r() * 5);
    for (let i = 0; i < steps; i++) {
      u = clamp01(u + (r() - 0.5) * 0.14);
      v = clamp01(v - 0.06 - r() * 0.06);
      pts.push([Math.max(0.03, Math.min(0.97, u)), Math.max(0.03, v)]);
      if (v <= 0.05) break;
    }
    out.push(strand(pts, (t) => 0.006 * (1 - t * 0.7), "crack", 0.9));
    // A branch off the middle.
    const from = pts[Math.floor(pts.length / 2)]!;
    const dir = r() < 0.5 ? -1 : 1;
    const branch: [number, number][] = [from];
    let [bu, bv] = from;
    for (let i = 0; i < 3; i++) {
      bu = Math.max(0.03, Math.min(0.97, bu + dir * (0.05 + r() * 0.05)));
      bv = Math.max(0.03, Math.min(0.97, bv - 0.02 - r() * 0.05));
      branch.push([bu, bv]);
    }
    out.push(strand(branch, (t) => 0.004 * (1 - t * 0.8), "crack", 0.85));
  }
  return out;
}

/** Water stains running down from the top of the wall, and a damp band at its foot with moss. */
function stains(r: () => number): Block[] {
  const out: Block[] = [];
  const n = 2 + Math.floor(r() * 2);
  for (let i = 0; i < n; i++) {
    const u = 0.12 + (i + r() * 0.6) * (0.76 / n);
    const end = 0.15 + r() * 0.4;
    const pts: [number, number][] = [];
    for (let k = 0; k <= 8; k++) {
      const v = 1 - (k / 8) * (1 - end);
      pts.push([Math.max(0.04, Math.min(0.96, u + Math.sin(k * 1.7 + i) * 0.012)), v]);
    }
    const width = 0.03 + r() * 0.035;
    out.push(strand(pts, (t) => width * (1 - t * 0.75), "stain", 0.32));
    // A darker trickle down the middle of the stain.
    out.push(strand(pts.slice(0, 7), (t) => 0.006 * (1 - t * 0.6), "stain", 0.4));
  }
  // The damp foot of the wall, and moss where the water pools.
  out.push({ u0: 0, u1: 1, v0: 0, v1: 0.1 + r() * 0.05, tone: 0, mat: "stain", alpha: 0.28 });
  for (let i = 0; i < 4; i++) {
    const cu = 0.08 + r() * 0.84;
    const w = 0.05 + r() * 0.08;
    const h = 0.03 + r() * 0.05;
    const poly: [number, number][] = [];
    for (let k = 0; k <= 8; k++) {
      const a = (k / 8) * Math.PI;
      poly.push([clamp01(cu + Math.cos(a) * w * (0.8 + r() * 0.3)), clamp01(Math.sin(a) * h * (0.7 + r() * 0.5))]);
    }
    const us = poly.map((p) => p[0]);
    out.push({ u0: Math.min(...us), u1: Math.max(...us), v0: 0, v1: Math.max(...poly.map((p) => p[1])), tone: r() * 2 - 1, mat: "moss", poly, alpha: 0.75 });
  }
  return out;
}

/** Ashlar with some stones gone: dark holes where they fell, and their rubble at the foot. */
function crumbling(seed: number): Block[] {
  return crumble(stoneLayout(seed), seed);
}

/**
 * Any wall with some of its stones (or bricks, or rocks) gone: dark holes where they fell, their
 * rubble at the foot, and a crack. Only plain blocks of a fair size fall out.
 */
function crumble(blocks: Block[], seed: number, fallen: Mat | undefined = undefined, hole: Mat = "hole"): Block[] {
  const r = rng(seed ^ 0x5a5a);
  const stones = blocks;
  const out: Block[] = [];
  const gone = new Set<number>();
  const loose = stones.map((b, i) => [b, i] as const).filter(([b]) => !b.mat && !b.alpha && (b.u1 - b.u0) * (b.v1 - b.v0) > 0.008 && b.v0 > 0.04);
  const want = Math.min(2 + Math.floor(r() * 2), loose.length);
  while (gone.size < want) gone.add(loose[Math.floor(r() * loose.length)]![1]);
  stones.forEach((b, i) => {
    if (!gone.has(i)) return void out.push(b);
    // The hole: the stone's place, darker, with a broken edge (or the rock's own outline).
    const poly: [number, number][] = b.poly ?? [
      [b.u0, b.v0],
      [b.u1, b.v0 + (b.v1 - b.v0) * 0.15],
      [b.u1 - (b.u1 - b.u0) * 0.1, b.v1],
      [b.u0 + (b.u1 - b.u0) * 0.25, b.v1 - (b.v1 - b.v0) * 0.1],
      [b.u0, b.v1 - (b.v1 - b.v0) * 0.3],
    ];
    out.push({ ...b, mat: hole, tone: 0, poly });
  });
  // Fallen pieces along the floor.
  for (let i = 0; i < 5; i++) {
    const cu = 0.08 + r() * 0.84;
    const w = 0.025 + r() * 0.035;
    const h = 0.02 + r() * 0.03;
    const poly: [number, number][] = [
      [cu - w, 0],
      [cu + w, 0],
      [cu + w * 0.6, h],
      [cu - w * 0.4, h * 1.1],
    ];
    const pts = poly.map(([u, v]) => [clamp01(u), clamp01(v)] as [number, number]);
    out.push({ u0: Math.min(...pts.map((p) => p[0])), u1: Math.max(...pts.map((p) => p[0])), v0: 0, v1: h * 1.1, tone: r() * 2 - 1, mat: fallen, poly: pts });
  }
  return [...out, ...cracks(r, 1)];
}

/** The Grey Stone set's walls. Add to the end: a wall's random pick is its hash modulo the count. */
export const GREY_STONE_LOOKS: WallLook[] = [
  { id: "ashlar", name: "Coursed ashlar", about: "Even courses of dressed stone.", layout: (s) => stoneLayout(s) },
  { id: "big-blocks", name: "Great blocks", about: "Three courses of huge, heavy stones.", layout: (s) => coursed(s, even(3), 0.34, 0.62, 0.022) },
  { id: "small-courses", name: "Small stones", about: "Seven courses of small, narrow stones.", layout: (s) => coursed(s, even(7), 0.11, 0.22, 0.014) },
  { id: "rubble", name: "Random rubble", about: "Irregular fieldstones fitted together.", layout: rubble },
  {
    id: "banded",
    name: "Banded courses",
    about: "Tall courses split by bands of thin stones.",
    layout: (s) => coursed(s, [0.3, 0.1, 0.3, 0.1, 0.2], 0.18, 0.42),
  },
  { id: "stained", name: "Water-stained", about: "Ashlar streaked by seeping water, damp and mossy at the foot.", layout: (s) => [...stoneLayout(s), ...stains(rng(s ^ 0x1234))] },
  { id: "cracked", name: "Cracked", about: "Ashlar split by long cracks.", layout: (s) => [...stoneLayout(s), ...cracks(rng(s ^ 0x77), 2)] },
  { id: "crumbling", name: "Crumbling", about: "Stones fallen out, rubble at the foot, a crack.", layout: crumbling },
];

// ---- Pieces the other wallsets' looks are built from --------------------------------------------

type Pt = [number, number];

/** A block from an outline, clamped to the wall, with its bounds worked out. */
function shape(poly: Pt[], mat?: Mat, tone = 0, alpha?: number): Block {
  const pts = poly.map(([u, v]) => [clamp01(u), clamp01(v)] as Pt);
  const us = pts.map((p) => p[0]);
  const vs = pts.map((p) => p[1]);
  return { u0: Math.min(...us), u1: Math.max(...us), v0: Math.min(...vs), v1: Math.max(...vs), tone, mat, poly: pts, alpha };
}

const rect = (u0: number, u1: number, v0: number, v1: number, mat?: Mat, tone = 0, alpha?: number): Block => ({ u0, u1, v0, v1, tone, mat, alpha });

/** An ellipse's outline. */
function oval(cu: number, cv: number, ru: number, rv: number, n = 10): Pt[] {
  return Array.from({ length: n }, (_, k) => {
    const a = (k / n) * Math.PI * 2;
    return [cu + Math.cos(a) * ru, cv + Math.sin(a) * rv] as Pt;
  });
}

/** Dark knots in wood. */
function knots(r: () => number, n: number): Block[] {
  return Array.from({ length: n }, () => shape(oval(0.08 + r() * 0.84, 0.15 + r() * 0.7, 0.012 + r() * 0.012, 0.02 + r() * 0.015, 8), "dark", 0, 0.85));
}

/** Smoke-blackening rising up the wall from a fire or torch long gone. */
function soot(r: () => number, n: number): Block[] {
  const out: Block[] = [];
  for (let i = 0; i < n; i++) {
    const u = 0.2 + r() * 0.6;
    const from = 0.25 + r() * 0.3;
    const pts: Pt[] = [];
    for (let k = 0; k <= 6; k++) pts.push([u + Math.sin(k * 1.3 + i) * 0.02, from + (k / 6) * (1 - from)]);
    out.push(strand(pts, (t) => 0.03 + t * 0.12, "soot", 0.38));
  }
  return out;
}

/** Thin strands hanging from the top of the wall: roots, slime or frost. */
function hanging(r: () => number, n: number, mat: Mat, alpha: number, width: number, reach: [number, number]): Block[] {
  const out: Block[] = [];
  for (let i = 0; i < n; i++) {
    let u = 0.06 + r() * 0.88;
    const len = reach[0] + r() * (reach[1] - reach[0]);
    const pts: Pt[] = [[u, 1]];
    for (let k = 1; k <= 6; k++) {
      u = Math.max(0.03, Math.min(0.97, u + (r() - 0.5) * 0.05));
      pts.push([u, 1 - (k / 6) * len]);
    }
    out.push(strand(pts, (t) => width * (1 - t * 0.7), mat, alpha));
  }
  return out;
}

/** A vein wandering across the wall: ore, frost or magma. */
function vein(r: () => number, mat: Mat, alpha: number, width: number): Block {
  let v = 0.2 + r() * 0.6;
  const pts: Pt[] = [];
  for (let k = 0; k <= 10; k++) {
    v = Math.max(0.06, Math.min(0.94, v + (r() - 0.5) * 0.12));
    pts.push([0.02 + (k / 10) * 0.96, v]);
  }
  return strand(pts, (t) => width * (0.6 + Math.sin(t * Math.PI) * 0.6), mat, alpha);
}

/** Layered rock: wavy bands across the wall, thick or thin. */
function strata(seed: number, bands: number): Block[] {
  const r = rng(seed);
  const lines: Pt[][] = [];
  for (let j = 0; j <= bands; j++) {
    const base = j / bands;
    const wob = j === 0 || j === bands ? 0 : 0.35 / bands;
    const phase = r() * 6;
    lines.push(Array.from({ length: 9 }, (_, i) => [i / 8, base + (j === 0 || j === bands ? 0 : Math.sin(i * 0.9 + phase) * wob * (0.5 + r() * 0.5))] as Pt));
  }
  const out: Block[] = [];
  for (let j = 0; j < bands; j++) {
    const low = lines[j]!.map(([u, v]) => [u, v + 0.006] as Pt);
    const high = lines[j + 1]!.map(([u, v]) => [u, v - 0.006] as Pt).reverse();
    out.push(shape([...low, ...high], undefined, r() * 2 - 1));
  }
  return out;
}

/** Rock in a few big, roughly rounded lumps: boulders. */
function boulders(seed: number, rows: number): Block[] {
  const r = rng(seed);
  const out: Block[] = [];
  for (let c = 0; c < rows; c++) {
    let u = -r() * 0.2;
    while (u < 1) {
      const w = 0.4 + r() * 0.3;
      const cu = u + w / 2;
      const cv = (c + 0.5) / rows;
      out.push(shape(oval(cu, cv, w / 2 - 0.02, 0.5 / rows - 0.02, 12).map(([a, b]) => [a + (r() - 0.5) * 0.03, b + (r() - 0.5) * 0.03] as Pt), undefined, r() * 2 - 1));
      u += w;
    }
  }
  return out;
}

/** Courses of bricks of one length. */
function bricks(seed: number, rows: number, w: number, gap = 0.014, offset = 0.5): Block[] {
  const r = rng(seed);
  const out: Block[] = [];
  const h = 1 / rows;
  for (let c = 0; c < rows; c++) {
    let u = c % 2 ? -w * offset : 0;
    while (u < 1) {
      const a = Math.max(0, u);
      const b = Math.min(1, u + w);
      if (b - a > 0.02) out.push({ masonry: true, ...rect(a + gap / 2, b - gap / 2, c * h + gap / 2, (c + 1) * h - gap / 2, undefined, r() * 2 - 1) });
      u += w;
    }
  }
  return out;
}

/** Leave out the blocks that overlap a rectangle, to set something into the wall there. */
function clear(blocks: Block[], u0: number, u1: number, v0: number, v1: number): Block[] {
  return blocks.filter((b) => b.u1 <= u0 || b.u0 >= u1 || b.v1 <= v0 || b.v0 >= v1);
}

/** Set something into the wall: clear the blocks there and put a plain dressed slab in their place. */
function inset(blocks: Block[], u0: number, u1: number, v0: number, v1: number, tone = 0.25, gap = 0.01): Block[] {
  const out = clear(blocks, u0, u1, v0, v1);
  // The slab fills the gap the cleared blocks leave, out to the blocks still standing.
  const near = blocks.filter((b) => !out.includes(b));
  const a = Math.max(0, Math.min(u0, ...near.map((b) => b.u0)));
  const b = Math.min(1, Math.max(u1, ...near.map((b) => b.u1)));
  const c = Math.max(0, Math.min(v0, ...near.map((b) => b.v0)));
  const d = Math.min(1, Math.max(v1, ...near.map((b) => b.v1)));
  return [...out, rect(a + gap / 2, b - gap / 2, c + gap / 2, d - gap / 2, undefined, tone)];
}

/** A skull, its jaw at `v0`. */
function skull(cx: number, v0: number, k = 1): Block[] {
  const s = (du: number, dv: number): Pt => [cx + du * k, v0 + dv * k];
  return [
    shape([s(-0.022, 0.01), s(0.022, 0.01), s(0.028, 0.04), s(0.042, 0.06), s(0.038, 0.1), s(0, 0.12), s(-0.038, 0.1), s(-0.042, 0.06), s(-0.028, 0.04)], "accent"),
    rect(cx - 0.028 * k, cx - 0.006 * k, v0 + 0.055 * k, v0 + 0.08 * k, "dark"),
    rect(cx + 0.006 * k, cx + 0.028 * k, v0 + 0.055 * k, v0 + 0.08 * k, "dark"),
  ];
}

/** A tree trunk, wider at the foot, with a branch or two. */
function trunk(r: () => number, u: number, w: number, top: number, mat: Mat = "wood"): Block[] {
  const out = [shape([[u - w * 0.75, 0], [u + w * 0.75, 0], [u + w / 2, 0.08], [u + w / 2, top], [u - w / 2, top], [u - w / 2, 0.08]], mat, r() - 0.5)];
  for (let i = 0; i < 2; i++) {
    const v = top * (0.5 + r() * 0.4);
    const dir = r() < 0.5 ? -1 : 1;
    out.push(strand([[u, v], [u + dir * 0.06, v + 0.06], [u + dir * 0.12, v + 0.1]], (t) => w * 0.3 * (1 - t * 0.7), mat));
  }
  return out;
}

/** A clump of leaves. */
const clump = (r: () => number, cu: number, cv: number, ru: number, rv: number, mat: Mat = "leaf") =>
  shape(oval(cu, cv, ru, rv, 9).map(([a, b]) => [a + (r() - 0.5) * 0.03, b + (r() - 0.5) * 0.03] as Pt), mat, r() * 2 - 1);

/** A window: a dark frame, glass, and a cross of glazing bars. */
function windowAt(u0: number, u1: number, v0: number, v1: number): Block[] {
  const mu = (u0 + u1) / 2;
  const mv = (v0 + v1) / 2;
  return [rect(u0, u1, v0, v1, "dark"), rect(u0 + 0.02, u1 - 0.02, v0 + 0.02, v1 - 0.02, "iron"), rect(mu - 0.008, mu + 0.008, v0, v1, "dark"), rect(u0, u1, mv - 0.008, mv + 0.008, "dark")];
}

// ---- The other wallsets' looks --------------------------------------------------------------------

const RED_DUNGEON_LOOKS: WallLook[] = [
  { id: "brick", name: "Running bond", about: "Small red bricks in staggered courses.", layout: brickLayout },
  { id: "large-brick", name: "Large bricks", about: "Four courses of long, heavy bricks.", layout: (s) => bricks(s, 4, 0.34, 0.018) },
  {
    id: "header-bond",
    name: "Header bond",
    about: "Courses of brick ends and long bricks, turn about.",
    layout: (s) => {
      const long = bricks(s, 8, 0.2);
      const ends = bricks(s ^ 9, 8, 0.1);
      return [...long.filter((b) => Math.floor(b.v0 * 8) % 2 === 0), ...ends.filter((b) => Math.floor(b.v0 * 8) % 2 === 1)];
    },
  },
  {
    id: "soldier-band",
    name: "Soldier course",
    about: "Running bond with a band of upright bricks across the middle.",
    layout: (s) => {
      const r = rng(s ^ 0x50);
      const band: Block[] = [];
      for (let u = 0; u < 1; u += 0.08) band.push(rect(u + 0.007, Math.min(1, u + 0.08) - 0.007, 0.43 + 0.007, 0.6 - 0.007, undefined, r() * 2 - 1));
      return [...clear(brickLayout(s), 0, 1, 0.43, 0.6), ...band];
    },
  },
  { id: "sooty", name: "Soot-blackened", about: "Brick smoked black above where fires once burned.", layout: (s) => [...brickLayout(s), ...soot(rng(s ^ 0x500), 2)] },
  { id: "stained", name: "Water-stained", about: "Brick streaked by seeping water, mossy at the foot.", layout: (s) => [...brickLayout(s), ...stains(rng(s ^ 0x1234))] },
  { id: "cracked", name: "Cracked", about: "Brick split by long cracks.", layout: (s) => [...brickLayout(s), ...cracks(rng(s ^ 0x77), 2)] },
  { id: "crumbling", name: "Crumbling", about: "Bricks fallen out, rubble at the foot.", layout: (s) => crumble(brickLayout(s), s) },
];

const WOOD_LOOKS: WallLook[] = [
  { id: "planks", name: "Upright planks", about: "Six planks between a sill and a beam.", layout: plankLayout },
  {
    id: "wide-boards",
    name: "Wide boards",
    about: "Four broad boards, pegged.",
    layout: (s) => {
      const r = rng(s);
      const out = Array.from({ length: 4 }, (_, i) => rect(i / 4 + 0.006, (i + 1) / 4 - 0.006, 0.08, 0.88, "wood", r() * 2 - 1));
      for (let i = 0; i < 4; i++) for (const v of [0.2, 0.76]) out.push(shape(oval(i / 4 + 0.125, v, 0.01, 0.014, 6), "dark"));
      return [...out, rect(0, 1, 0, 0.08, "dark"), rect(0, 1, 0.88, 1, "dark")];
    },
  },
  {
    id: "narrow-boards",
    name: "Narrow boards",
    about: "Nine narrow boards, close-set.",
    layout: (s) => {
      const r = rng(s);
      return [...Array.from({ length: 9 }, (_, i) => rect(i / 9 + 0.004, (i + 1) / 9 - 0.004, 0.06, 0.92, "wood", r() * 2 - 1)), rect(0, 1, 0, 0.06, "dark"), rect(0, 1, 0.92, 1, "dark")];
    },
  },
  {
    id: "clapboard",
    name: "Laid boards",
    about: "Boards laid one above another, posts at the ends.",
    layout: (s) => {
      const r = rng(s);
      const out = Array.from({ length: 7 }, (_, i) => rect(0, 1, i / 7 + 0.006, (i + 1) / 7 - 0.006, "wood", r() * 2 - 1));
      return [...out, rect(0, 0.05, 0, 1, "dark"), rect(0.95, 1, 0, 1, "dark")];
    },
  },
  {
    id: "panelled",
    name: "Panelled",
    about: "Sunken panels in a dark frame.",
    layout: (s) => {
      const r = rng(s);
      const out: Block[] = [rect(0, 1, 0, 1, "dark")];
      for (const [u0, u1] of [[0.06, 0.47], [0.53, 0.94]] as const)
        for (const [v0, v1] of [[0.08, 0.44], [0.52, 0.92]] as const) {
          out.push(rect(u0, u1, v0, v1, "wood", r() * 0.6 - 0.5));
          out.push(rect(u0 + 0.04, u1 - 0.04, v0 + 0.05, v1 - 0.05, "wood", r() * 0.6));
        }
      return out;
    },
  },
  { id: "knotty", name: "Knotty", about: "Upright planks full of dark knots.", layout: (s) => [...plankLayout(s), ...knots(rng(s ^ 0x4e), 7)] },
  {
    id: "braced",
    name: "Cross-braced",
    about: "Upright planks held by a great X of beams.",
    layout: (s) => [...plankLayout(s), strand([[0.05, 0.1], [0.95, 0.86]], () => 0.025, "dark"), strand([[0.05, 0.86], [0.95, 0.1]], () => 0.025, "dark")],
  },
  {
    id: "rotten",
    name: "Rotting",
    about: "Damp, stained planks; one has rotted through at the foot.",
    layout: (s) => {
      const r = rng(s ^ 0x707);
      const out = [...plankLayout(s), ...stains(r)];
      const i = Math.floor(r() * 6);
      out.push(shape([[i / 6 + 0.01, 0.08], [(i + 1) / 6 - 0.01, 0.08], [(i + 1) / 6 - 0.02, 0.3], [i / 6 + 0.1, 0.36], [i / 6 + 0.03, 0.26]], "hole"));
      return out;
    },
  },
];

const CAVE_LOOKS: WallLook[] = [
  { id: "rock", name: "Rough rock", about: "Big irregular rocks with ragged edges.", layout: caveLayout },
  { id: "boulders", name: "Boulders", about: "Two rows of great rounded boulders.", layout: (s) => boulders(s, 2) },
  { id: "strata", name: "Layered rock", about: "Rock laid down in thin, wavy layers.", layout: (s) => strata(s, 8) },
  { id: "rubble", name: "Broken rock", about: "Small, sharp, broken rocks.", layout: rubble },
  { id: "dripping", name: "Dripping", about: "Wet rock, streaked by water and mossy at the foot.", layout: (s) => [...caveLayout(s), ...stains(rng(s ^ 0x1234))] },
  { id: "cracked", name: "Fissured", about: "Rock split by long fissures.", layout: (s) => [...caveLayout(s), ...cracks(rng(s ^ 0x77), 2)] },
  { id: "rooted", name: "Rooted", about: "Roots from above hanging down over the rock.", layout: (s) => [...caveLayout(s), ...hanging(rng(s ^ 0x200), 8, "dark", 1, 0.016, [0.3, 0.7])] },
  {
    id: "ore-vein",
    name: "Vein of ore",
    about: "A glinting vein of ore runs through the rock.",
    layout: (s) => {
      const r = rng(s ^ 0x0e);
      return [...caveLayout(s), vein(r, "brass", 0.75, 0.016), vein(r, "brass", 0.5, 0.007)];
    },
  },
];

const TEMPLE_LOOKS: WallLook[] = [
  { id: "pilaster", name: "Pilaster", about: "Dressed blocks, a fluted pilaster, a gilt frieze.", layout: templeLayout },
  {
    id: "plain",
    name: "Plain ashlar",
    about: "Tall dressed blocks over a plinth, under the gilt frieze.",
    layout: (s) => [...courses(rng(s), 0.1, 0.84, 3, 0.36, 0.2, 0.02).map((b) => ({ ...b, tone: b.tone * 0.6 })), rect(0, 1, 0, 0.09, undefined, -0.6), rect(0, 1, 0.85, 0.92, "accent"), rect(0, 1, 0.93, 1, undefined, 0.3)],
  },
  {
    id: "twin-pilasters",
    name: "Two pilasters",
    about: "A pilaster at either end, a panel between.",
    layout: (s) => {
      const out = [...courses(rng(s), 0.1, 0.84, 3, 0.36, 0.2, 0.02).map((b) => ({ ...b, tone: b.tone * 0.6 })), rect(0, 1, 0, 0.09, undefined, -0.6), rect(0, 1, 0.85, 0.92, "accent"), rect(0, 1, 0.93, 1, undefined, 0.3)];
      for (const u of [0.04, 0.84]) {
        out.push(rect(u, u + 0.12, 0.09, 0.85, undefined, 0.5));
        for (const f of [0.025, 0.055, 0.085]) out.push(rect(u + f, u + f + 0.012, 0.13, 0.8, undefined, -0.9));
      }
      out.push(rect(0.28, 0.72, 0.3, 0.7, "accent", 0, 0.35));
      return out;
    },
  },
  {
    id: "panels",
    name: "Stone panels",
    about: "Great smooth slabs framed in gilt.",
    layout: (s) => {
      const r = rng(s);
      const out: Block[] = [rect(0, 1, 0, 0.09, undefined, -0.6), rect(0, 1, 0.93, 1, undefined, 0.3)];
      for (const [u0, u1] of [[0.03, 0.49], [0.51, 0.97]] as const) {
        out.push(rect(u0, u1, 0.12, 0.9, "accent"));
        out.push(rect(u0 + 0.015, u1 - 0.015, 0.135, 0.885, undefined, r() * 0.6 - 0.1));
      }
      return out;
    },
  },
  {
    id: "meander",
    name: "Meander band",
    about: "Dressed blocks with a broad gilt key pattern.",
    layout: (s) => {
      const out = [...clear(templeLayout(s), 0, 1, 0.5, 0.64)];
      out.push(rect(0, 1, 0.5, 0.64, "accent", -0.5));
      for (let u = 0; u < 0.98; u += 0.1) {
        out.push(rect(u + 0.01, u + 0.08, 0.515, 0.53, "accent", 0.6), rect(u + 0.065, u + 0.08, 0.515, 0.625, "accent", 0.6), rect(u + 0.03, u + 0.08, 0.61, 0.625, "accent", 0.6), rect(u + 0.03, u + 0.045, 0.55, 0.625, "accent", 0.6));
      }
      return out;
    },
  },
  {
    id: "sun-disc",
    name: "Sun disc",
    about: "A gilt disc with rays, carved in the wall's middle.",
    layout: (s) => {
      const out = inset(templeLayout(s), 0.38, 0.62, 0.32, 0.72, 0.5);
      for (let k = 0; k < 12; k++) {
        const a = (k / 12) * Math.PI * 2;
        out.push(strand([[0.5 + Math.cos(a) * 0.07, 0.52 + Math.sin(a) * 0.11], [0.5 + Math.cos(a) * 0.12, 0.52 + Math.sin(a) * 0.19]], (t) => 0.008 * (1 - t), "accent"));
      }
      out.push(shape(oval(0.5, 0.52, 0.065, 0.1, 16), "accent", 0.4));
      return out;
    },
  },
  { id: "stained", name: "Water-stained", about: "Dressed stone streaked by seeping water.", layout: (s) => [...templeLayout(s), ...stains(rng(s ^ 0x1234))] },
  { id: "ruined", name: "Ruined", about: "Blocks fallen out and the frieze cracked.", layout: (s) => crumble(templeLayout(s), s) },
];

/** Brick with a slimy waterline, for the sewer's looks. */
function slimed(blocks: Block[], seed: number, line = 0.3, drips = 4): Block[] {
  const r = rng(seed ^ 0x51);
  const out = blocks.map((b) => (!b.mat && b.v1 < line + 0.01 ? { ...b, mat: "accent" as Mat, tone: b.tone * 0.6 } : b));
  for (let i = 0; i < drips; i++) {
    const u = 0.08 + r() * 0.84;
    out.push(rect(u, u + 0.025, line - 0.12 + r() * 0.1, line + 0.04 + r() * 0.06, "accent", -0.4));
  }
  return out;
}

/** A drain's arched mouth at the foot of the wall, barred. */
function drainMouth(cu = 0.5, w = 0.14, h = 0.2): Block[] {
  const poly: Pt[] = [];
  for (let k = 0; k <= 10; k++) {
    const a = (k / 10) * Math.PI;
    poly.push([cu + Math.cos(a) * w, 0.12 + Math.sin(a) * h]);
  }
  const out = [shape(poly, "dark")];
  for (let i = 1; i < 5; i++) {
    const u = cu - w + (i * 2 * w) / 5;
    out.push(rect(u - 0.008, u + 0.008, 0.12, 0.12 + h * 0.9, "iron"));
  }
  return out;
}

const SEWER_LOOKS: WallLook[] = [
  { id: "waterline", name: "Slimy brick", about: "Brick over a slimy waterline, a drain now and then.", layout: sewerLayout },
  { id: "drain", name: "Barred drain", about: "A barred drain mouth at the foot of the wall.", layout: (s) => [...slimed(inset(brickLayout(s), 0.34, 0.66, 0.1, 0.34, -0.2), s), ...drainMouth()] },
  {
    id: "outfall",
    name: "Outfall pipe",
    about: "A round pipe high in the wall, dribbling slime.",
    layout: (s) => {
      const out = slimed(inset(brickLayout(s), 0.36, 0.64, 0.5, 0.82, -0.2), s);
      out.push(shape(oval(0.5, 0.66, 0.13, 0.15, 14), "iron"), shape(oval(0.5, 0.66, 0.1, 0.12, 14), "dark"));
      out.push(strand([[0.5, 0.56], [0.51, 0.45], [0.495, 0.36], [0.5, 0.28]], (t) => 0.025 * (1 - t * 0.5), "accent"));
      return out;
    },
  },
  { id: "deep-slime", name: "Thick with slime", about: "Slime up to half the wall's height, dripping.", layout: (s) => slimed(brickLayout(s), s, 0.5, 8) },
  { id: "stone", name: "Stone culvert", about: "Rough stone courses over the waterline.", layout: (s) => slimed(stoneLayout(s), s, 0.25) },
  {
    id: "bricked-arch",
    name: "Bricked-up arch",
    about: "An old archway, filled in with newer brick.",
    layout: (s) => {
      const r = rng(s ^ 0xa1);
      const old = slimed(brickLayout(s), s);
      const inArch = (b: Block) => {
        const cu = (b.u0 + b.u1) / 2;
        const cv = (b.v0 + b.v1) / 2;
        return cv > 0.3 && (cv < 0.62 ? Math.abs(cu - 0.5) < 0.24 : ((cu - 0.5) / 0.24) ** 2 + ((cv - 0.62) / 0.26) ** 2 < 1);
      };
      // The infill is darker and smaller; the arch's voussoirs ring it.
      const out = old.filter((b) => b.mat || !inArch(b));
      for (const b of bricks(s ^ 3, 12, 0.09, 0.012)) if (inArch(b)) out.push({ ...b, tone: b.tone * 0.5 - 0.5 });
      for (let k = 0; k <= 9; k++) {
        const a = (k / 9) * Math.PI;
        const [cu, cv] = [0.5 + Math.cos(a) * 0.27, 0.62 + Math.sin(a) * 0.29];
        out.push(shape(oval(cu, cv, 0.03, 0.035, 6), undefined, r() * 0.5 + 0.3));
      }
      return out;
    },
  },
  { id: "leaking", name: "Leaking", about: "Cracked brick, wet streaks below the cracks.", layout: (s) => [...slimed(brickLayout(s), s), ...stains(rng(s ^ 0x1234)), ...cracks(rng(s ^ 0x77), 1)] },
  { id: "crumbling", name: "Crumbling", about: "Slimy brick with bricks fallen out.", layout: (s) => crumble(slimed(brickLayout(s), s), s) },
];

/** The castle's plain walls: three courses of big squared blocks. */
const castleBlocks = (s: number) => courses(rng(s), 0, 1, 3, 0.3, 0.16, 0.02);

/** A banner on a pole, hanging from near the top. */
function banner(u: number, w = 0.2): Block[] {
  const cx = u + w / 2;
  return [
    rect(u - 0.02, u + w + 0.02, 0.86, 0.89, "dark"),
    shape([[u, 0.86], [u + w, 0.86], [u + w, 0.36], [cx, 0.28], [u, 0.36]], "accent"),
    rect(u + 0.015, u + w - 0.015, 0.78, 0.8, "iron"),
    shape([[cx - 0.05, 0.66], [cx + 0.05, 0.66], [cx + 0.05, 0.56], [cx, 0.49], [cx - 0.05, 0.56]], "iron", 0.9),
  ];
}

const CASTLE_LOOKS: WallLook[] = [
  { id: "blocks", name: "Squared blocks", about: "Three courses of big squared blocks; some walls hang a banner.", layout: castleLayout },
  { id: "banner", name: "Banner", about: "A long banner with an iron device.", layout: (s) => [...castleBlocks(s), ...banner(0.4)] },
  {
    id: "arrow-slit",
    name: "Arrow slit",
    about: "A tall, narrow slit through the wall, splayed inside.",
    layout: (s) => [
      ...inset(castleBlocks(s), 0.4, 0.6, 0.3, 0.9),
      shape([[0.4, 0.3], [0.6, 0.3], [0.52, 0.36], [0.52, 0.84], [0.6, 0.9], [0.4, 0.9], [0.48, 0.84], [0.48, 0.36]], undefined, -0.5),
      rect(0.48, 0.52, 0.36, 0.84, "hole"),
    ],
  },
  {
    id: "shield",
    name: "Shield and spears",
    about: "A painted shield over two crossed spears.",
    layout: (s) => [
      ...castleBlocks(s),
      strand([[0.28, 0.22], [0.72, 0.86]], () => 0.009, "wood"),
      strand([[0.72, 0.22], [0.28, 0.86]], () => 0.009, "wood"),
      shape([[0.69, 0.84], [0.73, 0.9], [0.75, 0.86]], "iron"),
      shape([[0.31, 0.84], [0.27, 0.9], [0.25, 0.86]], "iron"),
      shape([[0.4, 0.74], [0.6, 0.74], [0.6, 0.54], [0.5, 0.4], [0.4, 0.54]], "iron", -0.4),
      shape([[0.415, 0.725], [0.585, 0.725], [0.585, 0.55], [0.5, 0.425], [0.415, 0.55]], "accent"),
      rect(0.415, 0.585, 0.6, 0.63, "iron", 0.8),
    ],
  },
  { id: "small-blocks", name: "Small blocks", about: "Five courses of smaller squared stone.", layout: (s) => coursed(s, even(5), 0.18, 0.3, 0.018) },
  {
    id: "string-course",
    name: "String course",
    about: "Squared blocks with a dark, jutting band of stone along the wall.",
    layout: (s) => {
      const r = rng(s);
      const band: Block[] = [];
      for (let u = 0; u < 1; u += 0.25) band.push(rect(u + 0.01, Math.min(1, u + 0.25) - 0.01, 0.6, 0.69, undefined, -0.8 + r() * 0.2));
      return [...courses(r, 0, 0.59, 2, 0.3, 0.16, 0.02), ...band, rect(0, 1, 0.585, 0.6, "dark"), ...courses(r, 0.7, 1, 1, 0.3, 0.16, 0.02)];
    },
  },
  { id: "stained", name: "Water-stained", about: "Squared blocks streaked by water.", layout: (s) => [...castleBlocks(s), ...stains(rng(s ^ 0x1234))] },
  { id: "battle-scarred", name: "Battle-scarred", about: "Blocks smashed out, a crack, rubble at the foot.", layout: (s) => crumble(castleBlocks(s), s) },
];

/** The crypt's plain walls: five courses of stone. */
const cryptStone = (s: number) => courses(rng(s), 0, 1, 5, 0.22, 0.18);

/** A niche: a frame, a dark opening, and what's in it. */
function niche(r: () => number, u: number, w: number, v0: number, v1: number, fill: "skull" | "bones" | "slab" | "inscribed" | "random"): Block[] {
  const out = [rect(u - 0.015, u + w + 0.015, v0 - 0.025, v1 + 0.025, undefined, 0.5), rect(u, u + w, v0, v1, "dark")];
  const k = fill === "random" ? r() : -1;
  if (fill === "skull" || (k >= 0 && k < 0.4)) out.push(...skull(u + w * (0.3 + r() * 0.4), v0));
  else if (fill === "bones" || (k >= 0.4 && k < 0.7)) for (let i = 0; i < 3; i++) out.push(rect(u + 0.02, u + w - 0.03, v0 + 0.015 + i * 0.03, v0 + 0.035 + i * 0.03, "accent", r() - 0.5));
  else {
    out.push(rect(u + 0.01, u + w - 0.01, v0 + 0.01, v1 - 0.01, undefined, -0.3));
    if (fill === "inscribed") for (let i = 0; i < 3; i++) out.push(rect(u + 0.04, u + w - 0.04 - r() * 0.06, v1 - 0.05 - i * 0.04, v1 - 0.04 - i * 0.04, "dark"));
  }
  return out;
}

const CRYPT_LOOKS: WallLook[] = [
  { id: "niches", name: "Burial niches", about: "Two rows of niches, some with bones showing.", layout: cryptLayout },
  { id: "plain", name: "Plain stone", about: "Five courses of plain stone.", layout: cryptStone },
  {
    id: "ossuary",
    name: "Ossuary",
    about: "A wall of stacked bones, with rows of skulls.",
    layout: (s) => {
      const r = rng(s ^ 0x05);
      const out: Block[] = [rect(0, 1, 0, 1, "dark")];
      for (let row = 0; row < 7; row++) {
        const v = 0.04 + row * 0.135;
        if (row % 3 === 1) for (let u = 0.07; u < 0.96; u += 0.11) out.push(...skull(u + (r() - 0.5) * 0.01, v, 0.95));
        else for (let i = 0; i < 3; i++) out.push(rect(0.01 + r() * 0.03, 0.99 - r() * 0.03, v + i * 0.04, v + i * 0.04 + 0.03, "accent", r() - 0.5));
      }
      return out;
    },
  },
  {
    id: "sealed",
    name: "Sealed niches",
    about: "Niches sealed with inscribed slabs.",
    layout: (s) => {
      const r = rng(s ^ 0x5e);
      const out = cryptStone(s);
      for (const [v0, v1] of [[0.18, 0.4], [0.56, 0.78]] as const) for (const u of [0.05, 0.37, 0.69]) out.push(...niche(r, u, 0.26, v0, v1, "inscribed"));
      return out;
    },
  },
  {
    id: "long-niche",
    name: "Long niche",
    about: "One long niche at waist height, a body's length, holding bones.",
    layout: (s) => {
      const r = rng(s ^ 0x10);
      const out = clear(cryptStone(s), 0.08, 0.92, 0.3, 0.6);
      out.push(...niche(r, 0.1, 0.8, 0.33, 0.55, "bones"), ...skull(0.2, 0.33));
      return out;
    },
  },
  {
    id: "cobwebbed",
    name: "Cobwebbed",
    about: "Plain stone, a great cobweb in the corner.",
    layout: (s) => {
      const out = cryptStone(s);
      const corner: Pt = [0.02, 0.98];
      for (let k = 0; k <= 5; k++) {
        const a = -(k / 5) * (Math.PI / 2);
        out.push(strand([corner, [0.02 + Math.cos(a) * 0.4, 0.98 + Math.sin(a) * 0.5]], () => 0.002, "accent", 0.55));
      }
      for (let ring = 1; ring <= 4; ring++) {
        const pts: Pt[] = [];
        for (let k = 0; k <= 5; k++) {
          const a = -(k / 5) * (Math.PI / 2);
          pts.push([0.02 + Math.cos(a) * 0.09 * ring, 0.98 + Math.sin(a) * 0.11 * ring]);
        }
        out.push(strand(pts, () => 0.002, "accent", 0.45));
      }
      return out;
    },
  },
  { id: "stained", name: "Water-stained", about: "Niches and stone streaked by water.", layout: (s) => [...cryptLayout(s), ...stains(rng(s ^ 0x1234))] },
  { id: "crumbling", name: "Crumbling", about: "Stones fallen out, rubble at the foot.", layout: (s) => crumble(cryptStone(s), s) },
];

/** Frost streaks across the wall. */
const frost = (r: () => number, n: number) => Array.from({ length: n }, () => vein(r, "accent", 0.45, 0.01));

/** Clusters of ice crystals rising from the floor. */
function crystals(r: () => number, n: number): Block[] {
  const out: Block[] = [];
  for (let c = 0; c < n; c++) {
    const cu = 0.12 + r() * 0.76;
    for (let i = 0; i < 4; i++) {
      const u = cu + (r() - 0.5) * 0.12;
      const lean = (r() - 0.5) * 0.12;
      const h = 0.2 + r() * 0.35;
      const w = 0.025 + r() * 0.025;
      out.push(shape([[u - w, 0], [u + w, 0], [u + w + lean, h * 0.85], [u + lean, h], [u - w + lean, h * 0.85]], "accent", r() * 0.6 - 0.2));
    }
  }
  return out;
}

const icicles = (r: () => number, n: number, reach: number) =>
  Array.from({ length: n }, () => {
    const u = 0.03 + r() * 0.9;
    const w = 0.02 + r() * 0.035;
    const len = 0.06 + r() * reach;
    return shape([[u, 1], [u + w, 1], [u + w * (0.4 + r() * 0.2), 1 - len]], "accent", r() * 0.6 - 0.2);
  });

const ICE_LOOKS: WallLook[] = [
  { id: "ice-rock", name: "Icy rock", about: "Glassy rock, icicles, frost.", layout: iceLayout },
  {
    id: "sheet",
    name: "Glacier ice",
    about: "Great smooth sheets of ice, frost-streaked.",
    layout: (s) => {
      const r = rng(s ^ 0x5ee);
      return [...boulders(s, 1).map((b) => ({ ...b, tone: b.tone * 0.4 })), ...frost(r, 3)];
    },
  },
  { id: "icicles", name: "Hung with icicles", about: "Long icicles from the top of the wall.", layout: (s) => [...caveLayout(s).map((b) => ({ ...b, tone: b.tone * 0.7 })), ...icicles(rng(s ^ 0x1c), 14, 0.4)] },
  { id: "strata", name: "Frozen layers", about: "Ice laid down in bands, year on year.", layout: (s) => strata(s, 10).map((b) => ({ ...b, tone: b.tone * 0.5 })) },
  { id: "frosted", name: "Hoar-frosted", about: "Rock thick with feathery frost.", layout: (s) => [...caveLayout(s).map((b) => ({ ...b, tone: b.tone * 0.7 })), ...frost(rng(s ^ 0xf0), 6)] },
  { id: "cracked", name: "Cracked", about: "Icy rock split by dark cracks.", layout: (s) => [...iceLayout(s), ...cracks(rng(s ^ 0x77), 2)] },
  { id: "crystals", name: "Crystals", about: "Clusters of ice crystals growing from the floor.", layout: (s) => [...caveLayout(s).map((b) => ({ ...b, tone: b.tone * 0.7 })), ...crystals(rng(s ^ 0xc7), 3)] },
  {
    id: "entombed",
    name: "Something in the ice",
    about: "A dark shape frozen deep in the wall.",
    layout: (s) => {
      const r = rng(s ^ 0xe7);
      const cu = 0.35 + r() * 0.3;
      return [
        ...boulders(s, 1).map((b) => ({ ...b, tone: b.tone * 0.4 })),
        shape(oval(cu, 0.42, 0.09, 0.24, 12), "stain", 0, 0.45),
        shape(oval(cu + 0.01, 0.72, 0.05, 0.07, 10), "stain", 0, 0.45),
        strand([[cu - 0.07, 0.55], [cu - 0.16, 0.42], [cu - 0.18, 0.3]], () => 0.025, "stain", 0.4),
        ...frost(r, 2),
      ];
    },
  },
];

/** Upright columns of black rock, each in a few pieces: basalt. */
function basalt(seed: number): Block[] {
  const r = rng(seed);
  const out: Block[] = [];
  let u = 0;
  while (u < 1) {
    const w = Math.min(1 - u, 0.12 + r() * 0.08);
    if (w < 0.03) break;
    let v = 0;
    while (v < 1) {
      const h = Math.min(1 - v, 0.25 + r() * 0.4);
      const tilt = (r() - 0.5) * 0.04;
      out.push(shape([[u + 0.008, v + 0.008 + Math.max(0, tilt)], [u + w - 0.008, v + 0.008 + Math.max(0, -tilt)], [u + w - 0.008, v + h - 0.008], [u + 0.008, v + h - 0.008]], undefined, r() * 2 - 1));
      v += h;
    }
    u += w;
  }
  return out;
}

/** Glowing seams of magma between bands of rock. */
function seams(r: () => number, n: number): Block[] {
  return Array.from({ length: n }, () => vein(r, "accent", 0.95, 0.006));
}

const LAVA_LOOKS: WallLook[] = [
  { id: "magma-veins", name: "Magma veins", about: "Black rock split by glowing cracks.", layout: lavaLayout },
  { id: "basalt", name: "Basalt columns", about: "Upright columns of black rock.", layout: (s) => [...basalt(s), rect(0, 1, 0, 0.04, "accent", -0.4)] },
  { id: "seams", name: "Glowing seams", about: "Bands of rock with magma glowing between.", layout: (s) => [...strata(s, 5), ...seams(rng(s ^ 0x5e), 3), rect(0, 1, 0, 0.05, "accent", -0.4)] },
  { id: "obsidian", name: "Obsidian", about: "Great glassy slabs of black stone.", layout: (s) => [...boulders(s, 2).map((b) => ({ ...b, tone: b.tone * 0.4 - 0.3 })), rect(0, 1, 0, 0.04, "accent", -0.4)] },
  { id: "ashen", name: "Ash-streaked", about: "Rock blackened by smoke and ash.", layout: (s) => [...caveLayout(s), ...soot(rng(s ^ 0xa5), 3), rect(0, 1, 0, 0.05, "accent", -0.4)] },
  {
    id: "flow",
    name: "Frozen flow",
    about: "Lava that ran down the wall and set, still glowing at the edges.",
    layout: (s) => {
      const r = rng(s ^ 0xf1);
      const out = caveLayout(s);
      for (let i = 0; i < 3; i++) {
        const u = 0.1 + i * 0.3 + r() * 0.1;
        const len = 0.4 + r() * 0.45;
        const pts: Pt[] = Array.from({ length: 7 }, (_, k) => [u + Math.sin(k * 1.1 + i) * 0.03, 1 - (k / 6) * len] as Pt);
        out.push(strand(pts, (t) => 0.07 * (1 - t * 0.4) + 0.012, "accent", 0.9));
        out.push(strand(pts, (t) => 0.07 * (1 - t * 0.4), undefined, 0.95));
      }
      return out;
    },
  },
  { id: "molten-cracks", name: "Molten cracks", about: "Rock broken by many glowing cracks.", layout: (s) => [...caveLayout(s), ...seams(rng(s ^ 0x3c), 5)] },
  { id: "crumbling", name: "Crumbling", about: "Rocks fallen away, glowing embers at the foot.", layout: (s) => crumble(lavaLayout(s), s, "accent") },
];

const FOREST_LOOKS: WallLook[] = [
  { id: "edge", name: "Forest edge", about: "Three trunks under a wall of leaves.", layout: forestLayout },
  {
    id: "dense",
    name: "Dense wood",
    about: "Many close trunks, thick leaves above.",
    layout: (s) => {
      const r = rng(s);
      const out: Block[] = [];
      for (let i = 0; i < 6; i++) out.push(...trunk(r, 0.06 + i * 0.176 + (r() - 0.5) * 0.04, 0.05, 0.8));
      for (let row = 0; row < 3; row++) for (let i = 0; i < 6; i++) out.push(clump(r, (i + (row % 2) * 0.5) / 5.5, 0.55 + row * 0.18, 0.12, 0.12));
      return out;
    },
  },
  {
    id: "old-oak",
    name: "Old oak",
    about: "One great trunk with spreading roots and a broad crown.",
    layout: (s) => {
      const r = rng(s);
      const out = [...trunk(r, 0.5, 0.18, 0.7)];
      for (const d of [-1, 1]) out.push(strand([[0.5, 0.06], [0.5 + d * 0.2, 0.03], [0.5 + d * 0.3, 0]], (t) => 0.03 * (1 - t * 0.6), "wood"));
      for (let i = 0; i < 9; i++) out.push(clump(r, 0.06 + i * 0.11, 0.7 + (i % 2) * 0.12, 0.13, 0.14));
      return out;
    },
  },
  {
    id: "thicket",
    name: "Thicket",
    about: "Bushes and brambles, too thick to push through.",
    layout: (s) => {
      const r = rng(s);
      const out: Block[] = [];
      for (let row = 0; row < 4; row++) for (let i = 0; i < 6; i++) out.push(clump(r, (i + (row % 2) * 0.5) / 5.5, 0.1 + row * 0.24, 0.12, 0.14));
      return out;
    },
  },
  {
    id: "saplings",
    name: "Young trees",
    about: "Slender young trunks and light leaves.",
    layout: (s) => {
      const r = rng(s);
      const out: Block[] = [];
      for (let i = 0; i < 5; i++) out.push(...trunk(r, 0.1 + i * 0.2 + (r() - 0.5) * 0.05, 0.025, 0.85));
      for (let i = 0; i < 8; i++) out.push(clump(r, 0.05 + r() * 0.9, 0.62 + r() * 0.3, 0.09, 0.08));
      return out;
    },
  },
  {
    id: "dead-trees",
    name: "Dead trees",
    about: "Grey, leafless trunks and bare branches.",
    layout: (s) => {
      const r = rng(s);
      const out: Block[] = [];
      for (let i = 0; i < 4; i++) {
        const u = 0.12 + i * 0.25 + (r() - 0.5) * 0.06;
        out.push(...trunk(r, u, 0.06, 0.9, "dark"));
        for (let b = 0; b < 3; b++) {
          const v = 0.45 + r() * 0.45;
          const d = r() < 0.5 ? -1 : 1;
          out.push(strand([[u, v], [u + d * 0.05, v + 0.04], [u + d * 0.09, v + 0.1]], (t) => 0.008 * (1 - t * 0.7), "dark"));
        }
      }
      return out;
    },
  },
  {
    id: "rocks",
    name: "Mossy rocks",
    about: "A mossy outcrop of rock under the trees.",
    layout: (s) => {
      const r = rng(s);
      const out: Block[] = [];
      for (let i = 0; i < 3; i++) out.push(...trunk(r, 0.15 + i * 0.35, 0.045, 0.8));
      for (let i = 0; i < 5; i++) out.push(clump(r, 0.1 + i * 0.2, 0.75 + (i % 2) * 0.1, 0.14, 0.13));
      for (let i = 0; i < 4; i++) {
        const cu = 0.12 + i * 0.25 + (r() - 0.5) * 0.06;
        out.push(shape(oval(cu, 0.14, 0.14, 0.15, 10).map(([a, b]) => [a, Math.max(0, b)] as Pt), "iron", r() * 2 - 1));
        out.push(shape(oval(cu - 0.02, 0.26, 0.08, 0.03, 8), "moss", 0, 0.8));
      }
      return out;
    },
  },
  {
    id: "fallen-log",
    name: "Fallen log",
    about: "A fallen trunk lies across the way, trees behind.",
    layout: (s) => {
      const r = rng(s);
      const out = forestLayout(s);
      out.push(shape([[0, 0], [1, 0], [1, 0.16], [0, 0.2]], "wood", r() - 0.5), shape(oval(0.06, 0.1, 0.05, 0.09, 10), "dark"), shape(oval(0.4, 0.17, 0.08, 0.04, 8), "moss", 0, 0.7));
      return out;
    },
  },
];

const timberFrame = (t = 0.035): Block[] => [
  ...[0, 0.5 - t / 2, 1 - t].map((u) => rect(u, u + t, 0, 1, "dark")),
  ...[0, 0.48, 1 - t].map((v) => rect(0, 1, v, v + t, "dark")),
];

const TOWN_LOOKS: WallLook[] = [
  { id: "half-timber", name: "Half-timbered", about: "Plaster between dark timbers, a window or a door.", layout: townLayout },
  {
    id: "cross-timber",
    name: "Cross-timbered",
    about: "Plaster panels crossed by diagonal timbers.",
    layout: (s) => {
      const out = [rect(0, 1, 0, 1, undefined, rng(s)() * 0.6 - 0.3), ...timberFrame()];
      for (const [u0, u1] of [[0.035, 0.48], [0.52, 0.965]] as const) {
        out.push(strand([[u0, 0.52], [u1, 0.96]], () => 0.016, "dark"), strand([[u0, 0.96], [u1, 0.52]], () => 0.016, "dark"));
        out.push(strand([[u0, 0.04], [u1, 0.45]], () => 0.016, "dark"));
      }
      return out;
    },
  },
  {
    id: "stone-house",
    name: "Stone ground floor",
    about: "Stone below, plaster and timber above, a window.",
    layout: (s) => [rect(0, 1, 0.48, 1, undefined, -0.1), ...coursed(s, even(4).map((h) => h * 0.48), 0.18, 0.32, 0.016), rect(0, 1, 0.47, 0.51, "dark"), rect(0, 1, 0.965, 1, "dark"), rect(0, 0.035, 0.48, 1, "dark"), rect(0.965, 1, 0.48, 1, "dark"), ...windowAt(0.36, 0.64, 0.6, 0.86)],
  },
  {
    id: "jettied",
    name: "Jettied",
    about: "The upper floor juts out over the street on heavy beams.",
    layout: (s) => {
      const out = [rect(0, 1, 0, 1, undefined, rng(s)() * 0.6 - 0.3), ...timberFrame(), rect(0, 1, 0.46, 0.55, "dark", -0.5)];
      for (let u = 0.05; u < 0.98; u += 0.15) out.push(rect(u, u + 0.04, 0.42, 0.47, "dark", 0.4));
      return [...out, ...windowAt(0.12, 0.38, 0.64, 0.88), ...windowAt(0.62, 0.88, 0.64, 0.88)];
    },
  },
  {
    id: "shuttered",
    name: "Shuttered windows",
    about: "Two windows, their wooden shutters open.",
    layout: (s) => {
      const out = [rect(0, 1, 0, 1, undefined, rng(s)() * 0.6 - 0.3), ...timberFrame()];
      for (const u of [0.14, 0.64]) out.push(rect(u - 0.08, u, 0.6, 0.86, "wood"), rect(u + 0.22, u + 0.3, 0.6, 0.86, "wood"), ...windowAt(u, u + 0.22, 0.6, 0.86));
      out.push(rect(0.6, 0.86, 0, 0.4, "wood"), rect(0.6, 0.86, 0.38, 0.41, "dark"));
      return out;
    },
  },
  {
    id: "shop",
    name: "Shop front",
    about: "A wide window and a sign hung from an iron bracket.",
    layout: (s) => [
      rect(0, 1, 0, 1, undefined, rng(s)() * 0.6 - 0.3),
      ...timberFrame().filter((b) => !(b.v0 === 0 && b.u0 > 0.4 && b.u0 < 0.6)),
      ...windowAt(0.08, 0.6, 0.12, 0.44),
      rect(0.66, 0.9, 0, 0.42, "wood"),
      rect(0.7, 0.98, 0.84, 0.855, "iron"),
      rect(0.73, 0.735, 0.72, 0.84, "iron"),
      rect(0.93, 0.935, 0.72, 0.84, "iron"),
      rect(0.71, 0.95, 0.6, 0.72, "wood", 0.4),
      rect(0.74, 0.92, 0.64, 0.68, "dark"),
    ],
  },
  {
    id: "stable",
    name: "Stable",
    about: "Boarded walls and a wide double door.",
    layout: (s) => {
      const r = rng(s);
      const out = Array.from({ length: 10 }, (_, i) => rect(i / 10 + 0.004, (i + 1) / 10 - 0.004, 0, 1, "wood", r() * 2 - 1));
      out.push(rect(0.2, 0.8, 0, 0.7, "dark"), rect(0.22, 0.495, 0.02, 0.68, "wood", 0.3), rect(0.505, 0.78, 0.02, 0.68, "wood", 0.3));
      for (const [a, b] of [[0.22, 0.495], [0.505, 0.78]] as const) out.push(strand([[a, 0.04], [b, 0.66]], () => 0.014, "dark"));
      return [...out, rect(0, 1, 0.94, 1, "dark")];
    },
  },
  {
    id: "ivy",
    name: "Ivy-grown",
    about: "Half-timbering half hidden under ivy.",
    layout: (s) => {
      const r = rng(s ^ 0x1f);
      const out = townLayout(s);
      for (let i = 0; i < 12; i++) out.push(shape(oval(0.05 + r() * 0.5, 0.2 + r() * 0.75, 0.06 + r() * 0.05, 0.05 + r() * 0.05, 8), "moss", r() * 2 - 1, 0.9));
      return out;
    },
  },
];

/** A block trimmed to the wall: its outline's points, and its bounds, kept within 0..1. */
function fit(b: Block): Block {
  if (!b.poly) return { ...b, u0: clamp01(b.u0), u1: clamp01(b.u1), v0: clamp01(b.v0), v1: clamp01(b.v1) };
  const poly = b.poly.map(([u, v]) => [clamp01(u), clamp01(v)] as Pt);
  const us = poly.map((p) => p[0]);
  const vs = poly.map((p) => p[1]);
  return { ...b, poly, u0: Math.min(...us), u1: Math.max(...us), v0: Math.min(...vs), v1: Math.max(...vs) };
}

/** Every look's blocks trimmed to the wall, whatever layout it's built on. */
const fitted = (looks: WallLook[]): WallLook[] => looks.map((l) => ({ ...l, layout: (s: number) => l.layout(s).map(fit) }));

/** Wall looks by wallset id. Add to the end of a list: a wall's random pick is its hash modulo the count. */
export const WALL_LOOKS: Record<string, WallLook[]> = Object.fromEntries(Object.entries({
  "grey-stone": GREY_STONE_LOOKS,
  "red-dungeon": RED_DUNGEON_LOOKS,
  wood: WOOD_LOOKS,
  cave: CAVE_LOOKS,
  forest: FOREST_LOOKS,
  town: TOWN_LOOKS,
  temple: TEMPLE_LOOKS,
  sewer: SEWER_LOOKS,
  castle: CASTLE_LOOKS,
  crypt: CRYPT_LOOKS,
  ice: ICE_LOOKS,
  lava: LAVA_LOOKS,
}).map(([id, looks]) => [id, fitted(looks)]));

/** Every wall look id any wallset has, for checking a module's choices. */
export const WALL_LOOK_IDS = new Set(Object.values(WALL_LOOKS).flatMap((ls) => ls.map((l) => l.id)));

/** The look a wall gets: the module's choice if this wallset has it, else one picked by the wall's hash. */
export function wallLookOf(wallsetId: string, seed: string, key: string, chosen?: string): WallLook | null {
  const looks = WALL_LOOKS[wallsetId];
  if (!looks?.length) return null;
  const explicit = looks.find(l => l.id === chosen);
  if (explicit) return explicit;
  // Most walls of a keep share their mason's bond. Reserve rubble, missing
  // blocks and decorative courses for occasional changes in construction.
  const roll = hash(`${seed}|${key}|wall`);
  if (["grey-stone", "red-dungeon", "castle", "crypt"].includes(wallsetId) && (roll >>> 8) % 3 !== 0) return looks[0]!;
  return looks[roll % looks.length]!;
}

// ---- Door looks ---------------------------------------------------------------------------------

export interface DoorLookDef {
  id: string;
  name: string;
}

/** Door looks. Add to the end: a door's random pick is its hash modulo the count. */
export const DOOR_LOOKS: DoorLookDef[] = [
  { id: "planks", name: "Planks with two bands" },
  { id: "banded", name: "Heavy iron bands" },
  { id: "studded", name: "Studded planks" },
  { id: "braced", name: "Braced planks" },
  { id: "iron", name: "Iron plates" },
  { id: "double", name: "Double doors" },
  { id: "arched", name: "Arched door" },
];

export const DOOR_LOOK_IDS = new Set(DOOR_LOOKS.map((d) => d.id));

export function doorLookOf(seed: string, key: string, chosen?: string): DoorLookDef {
  return DOOR_LOOKS.find((d) => d.id === chosen) ?? DOOR_LOOKS[hash(`${seed}|${key}|door`) % DOOR_LOOKS.length]!;
}

// ---- Fixtures -----------------------------------------------------------------------------------

/** A point on a fixture: u across the wall, v up it, and how far it stands out from the wall. */
export type FixturePoint = [number, number, number?];

export interface FixturePart {
  poly: FixturePoint[];
  mat: Mat;
  tone?: number;
  alpha?: number;
  /** Lit as if this much darker (a recess) or brighter (a polished edge). */
  light?: number;
}

export interface Fixture {
  id: string;
  name: string;
  about: string;
  parts: FixturePart[];
  /** How it's drawn once switched on, for a switch: a lever pulled down, a stone pressed in. */
  on?: FixturePart[];
}

const box = (u0: number, u1: number, v0: number, v1: number, out = 0): FixturePoint[] => [
  [u0, v0, out],
  [u1, v0, out],
  [u1, v1, out],
  [u0, v1, out],
];

/** A regular polygon: a ring, a stud, a rounded top. */
const disc = (cu: number, cv: number, ru: number, rv: number, out = 0, n = 10): FixturePoint[] =>
  Array.from({ length: n }, (_, i) => {
    const a = (i / n) * Math.PI * 2;
    return [cu + Math.cos(a) * ru, cv + Math.sin(a) * rv, out] as FixturePoint;
  });

/** An arched opening: straight sides from v0 to v1, a half-round top. */
const archShape = (u0: number, u1: number, v0: number, v1: number, rise: number, out = 0): FixturePoint[] => {
  const pts: FixturePoint[] = [
    [u0, v0, out],
    [u1, v0, out],
    [u1, v1, out],
  ];
  const cu = (u0 + u1) / 2;
  const ru = (u1 - u0) / 2;
  for (let i = 1; i < 10; i++) {
    const a = (i / 10) * Math.PI;
    pts.push([cu + Math.cos(a) * ru, v1 + Math.sin(a) * rise, out]);
  }
  pts.push([u0, v1, out]);
  return pts;
};

/** A hanging chain of links from (u, top) down to `bottom`. */
function chain(u: number, top: number, bottom: number): FixturePart[] {
  const parts: FixturePart[] = [{ poly: disc(u, top, 0.018, 0.022, 0.01, 8), mat: "iron", tone: 0.3 }];
  let v = top - 0.025;
  let k = 0;
  while (v > bottom) {
    const w = k % 2 ? 0.006 : 0.013;
    parts.push({ poly: box(u - w, u + w, v - 0.03, v, 0.02), mat: "iron", tone: k % 2 ? -0.3 : 0.2 });
    v -= 0.034;
    k++;
  }
  // A manacle at the end.
  parts.push({ poly: disc(u, v - 0.01, 0.028, 0.022, 0.025, 10), mat: "iron", tone: 0.1 });
  parts.push({ poly: disc(u, v - 0.01, 0.016, 0.011, 0.027, 8), mat: "hole" });
  return parts;
}

/** The lever's slotted plate and its rivets. */
const LEVER_PLATE: FixturePart[] = [
  { poly: box(0.44, 0.56, 0.36, 0.6, 0.006), mat: "iron", tone: -0.3 },
  { poly: box(0.488, 0.512, 0.4, 0.56, 0.008), mat: "hole" },
  ...[0.38, 0.58].flatMap((v) => [0.455, 0.545].map((u) => ({ poly: disc(u, v, 0.006, 0.006, 0.009, 6), mat: "iron" as Mat, tone: 0.6 }))),
];

/** The lever's handle and knob, pointing up (1) or pulled down (-1) from its pivot in the slot. */
function leverHandle(dir: 1 | -1): FixturePart[] {
  const tip = 0.48 + dir * 0.16;
  return [
    { poly: [[0.49, 0.48, 0.01], [0.51, 0.48, 0.01], [0.515, tip, 0.11], [0.495, tip + dir * 0.005, 0.11]], mat: "iron", tone: 0.4 },
    { poly: disc(0.505, tip + dir * 0.015, 0.022, 0.022, 0.115, 8), mat: "wood", tone: 0.2 },
  ];
}

/** Fixtures for the editor to place by hand. Add new ones anywhere: modules name them by id. */
export const FIXTURES: Fixture[] = [
  {
    id: "alcove",
    name: "Alcove",
    about: "An empty arched niche at chest height.",
    parts: [
      { poly: archShape(0.36, 0.64, 0.34, 0.6, 0.12), mat: "hole", light: 0.6 },
      // The back wall, catching a little light, and the sill.
      { poly: archShape(0.39, 0.61, 0.36, 0.58, 0.1, -0.06), mat: "stone", tone: -0.6, light: 0.45 },
      { poly: box(0.34, 0.66, 0.3, 0.35, 0.025), mat: "stone", tone: 0.45 },
    ],
  },
  {
    id: "sconce",
    name: "Empty torch sconce",
    about: "An iron bracket for a torch, with soot above it.",
    parts: [
      { poly: [[0.44, 0.62], [0.56, 0.62], [0.6, 0.95], [0.4, 0.95]], mat: "soot", alpha: 0.35 },
      { poly: box(0.47, 0.53, 0.46, 0.58, 0.004), mat: "iron", tone: -0.2 },
      { poly: [[0.49, 0.5, 0.01], [0.51, 0.5, 0.01], [0.515, 0.6, 0.07], [0.485, 0.6, 0.07]], mat: "iron", tone: 0.1 },
      // The cup the torch stands in, flaring out, with a lip; empty.
      { poly: [[0.475, 0.6, 0.06], [0.525, 0.6, 0.06], [0.55, 0.67, 0.075], [0.45, 0.67, 0.075]], mat: "iron", tone: 0.35 },
      { poly: box(0.445, 0.555, 0.665, 0.68, 0.077), mat: "iron", tone: 0.7 },
    ],
  },
  {
    id: "lever",
    name: "Lever",
    about: "An iron lever in a slotted plate: a switch. It stands up when off and is pulled down when on.",
    parts: [...LEVER_PLATE, ...leverHandle(1)],
    on: [...LEVER_PLATE, ...leverHandle(-1)],
  },
  {
    id: "button",
    name: "Push stone",
    about: "One square stone that stands proud of the rest: press it.",
    parts: [
      { poly: box(0.42, 0.58, 0.42, 0.58, 0.002), mat: "hole", light: 0.7 },
      { poly: box(0.435, 0.565, 0.435, 0.565, 0.025), mat: "stone", tone: 0.5 },
      { poly: disc(0.5, 0.5, 0.03, 0.03, 0.027, 10), mat: "stone", tone: -0.4 },
    ],
    // Pressed in: the stone sits almost flush, in shadow.
    on: [
      { poly: box(0.42, 0.58, 0.42, 0.58, 0.002), mat: "hole", light: 0.7 },
      { poly: box(0.435, 0.565, 0.435, 0.565, 0.006), mat: "stone", tone: -0.2, light: 0.8 },
      { poly: disc(0.5, 0.5, 0.03, 0.03, 0.008, 10), mat: "stone", tone: -0.6, light: 0.8 },
    ],
  },
  {
    id: "plaque",
    name: "Plaque",
    about: "A brass plate with lines of writing.",
    parts: [
      { poly: box(0.36, 0.64, 0.48, 0.66, 0.008), mat: "brass", tone: -0.1 },
      { poly: box(0.375, 0.625, 0.495, 0.645, 0.01), mat: "brass", tone: 0.25 },
      ...[0.62, 0.58, 0.54, 0.51].map((v, i) => ({ poly: box(0.395, 0.605 - (i % 2) * 0.05, v - 0.006, v + 0.006, 0.012), mat: "dark" as Mat, tone: -0.4 })),
    ],
  },
  {
    id: "chains",
    name: "Chains and manacles",
    about: "Two chains bolted to the wall, ending in manacles.",
    parts: [...chain(0.38, 0.78, 0.42), ...chain(0.62, 0.78, 0.46)],
  },
  {
    id: "grate",
    name: "Drain grate",
    about: "An iron grate over a dark drain at the foot of the wall.",
    parts: [
      { poly: box(0.36, 0.64, 0, 0.16, 0.002), mat: "hole", light: 0.4 },
      { poly: box(0.34, 0.66, 0.15, 0.18, 0.015), mat: "iron", tone: -0.1 },
      ...[0.39, 0.44, 0.49, 0.54, 0.59].map((u) => ({ poly: box(u, u + 0.018, 0, 0.15, 0.012), mat: "iron" as Mat, tone: 0.2 })),
      { poly: [[0.42, 0.16], [0.58, 0.16], [0.6, 0.5], [0.4, 0.5]], mat: "stain", alpha: 0.25 },
    ],
  },
];

export const FIXTURE_IDS = new Set(FIXTURES.map((f) => f.id));

export function fixtureOf(id: string | undefined): Fixture | null {
  return FIXTURES.find((f) => f.id === id) ?? null;
}

// ---- Wall sides ---------------------------------------------------------------------------------

export type Side = "north" | "east" | "south" | "west";

/** A wall seen from a cell: "x,y:dir", the wall on that side of the cell. */
export const sideKey = (x: number, y: number, dir: Side) => `${x},${y}:${dir}`;

/**
 * The flag a wall's switch keeps: true when it's on. The editor's "+ Switch" toggles it, and the 3D
 * view draws a lever or push stone on that wall side by it.
 */
export function switchFlag(dungeon: string, level: number, side: string): string {
  return `switch.${dungeon}.${level}.${side.replace(/[,:]/g, "_")}`;
}

export function parseSide(key: string): { x: number; y: number; dir: Side } | null {
  const m = /^(\d+),(\d+):(north|east|south|west)$/.exec(key);
  return m ? { x: Number(m[1]), y: Number(m[2]), dir: m[3] as Side } : null;
}

/** The edge a wall side is on, and which way it faces: +1 south (or east) of the edge, -1 north (or west). */
export function sideEdge(x: number, y: number, dir: Side): { key: string; facing: 1 | -1 } {
  switch (dir) {
    case "north":
      return { key: `${x},${y}:north`, facing: 1 };
    case "south":
      return { key: `${x},${y + 1}:north`, facing: -1 };
    case "west":
      return { key: `${x},${y}:west`, facing: 1 };
    case "east":
      return { key: `${x + 1},${y}:west`, facing: -1 };
  }
}

