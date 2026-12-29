// What stands and lies on a battlefield in the open (WILDERNESS-PLAN W3), drawn for the isometric view:
// trees, boulders, crags, tents and carts on blocked squares, and roads, shallows and grass underfoot.
// Also the ground itself, a wallset for each kind of country by day and by night.
import type { Terrain } from "../engine/bxapi";
import { FOREST, hash, lit, type RGB, rng, type Wallset } from "../view3d/wallset";
import { project, type Square } from "./iso";

const COUNTRY: Record<Terrain, [floor: RGB, gap: RGB, stone: RGB, leaf: RGB]> = {
  clear: [
    [138, 150, 84],
    [104, 118, 62],
    [132, 126, 112],
    [96, 136, 70],
  ],
  grassland: [
    [116, 140, 72],
    [84, 106, 52],
    [130, 126, 114],
    [84, 128, 64],
  ],
  settled: [
    [136, 140, 78],
    [104, 108, 58],
    [136, 128, 112],
    [92, 128, 64],
  ],
  city: [
    [146, 136, 116],
    [110, 102, 88],
    [150, 136, 112],
    [92, 118, 70],
  ],
  forest: [
    [92, 112, 62],
    [62, 82, 44],
    [112, 112, 100],
    [66, 108, 58],
  ],
  hills: [
    [134, 132, 82],
    [102, 100, 62],
    [138, 126, 104],
    [102, 126, 66],
  ],
  barren: [
    [138, 122, 100],
    [108, 94, 76],
    [130, 114, 98],
    [112, 112, 72],
  ],
  desert: [
    [206, 180, 126],
    [180, 152, 102],
    [182, 148, 108],
    [106, 138, 82],
  ],
  jungle: [
    [74, 110, 62],
    [46, 78, 42],
    [100, 106, 90],
    [48, 112, 58],
  ],
  swamp: [
    [98, 108, 72],
    [70, 80, 54],
    [104, 104, 90],
    [90, 108, 66],
  ],
  mountains: [
    [136, 130, 122],
    [106, 100, 94],
    [134, 128, 122],
    [94, 118, 78],
  ],
  // A fight at sea is on deck.
  water: [
    [156, 120, 80],
    [104, 76, 50],
    [132, 126, 112],
    [96, 136, 70],
  ],
};

const grounds = new Map<string, Wallset>();
/** The ground of this country, under the sun or in the dark. */
export function groundOf(terrain: Terrain, day: boolean): Wallset {
  const id = `ground-${terrain}${day ? "" : "-night"}`;
  let ws = grounds.get(id);
  if (!ws) {
    const [floor, floorGap, stone, leaf] = COUNTRY[terrain] ?? COUNTRY.clear;
    // At sea there's only more sea past the edge.
    const [noon, night]: [RGB, RGB] = terrain === "water" ? [[52, 104, 134], [16, 32, 50]] : [[156, 184, 202], [20, 26, 44]];
    ws = { ...FOREST, id, name: terrain, floor, floorGap, stone, leaf, mortar: floorGap, fog: day ? noon : night };
    grounds.set(id, ws);
  }
  return ws;
}

/** Things on blocked squares that stand up. */
export const OUTDOOR_STANDING = new Set(["tree", "palm", "boulder", "crag", "dune", "cactus", "hedge", "fence", "hay", "cart", "tent", "campfire", "oldwall", "menhir", "mast"]);
/** Lies flat, but stops everyone: no rock is drawn there. */
export const FLAT_BLOCKED = new Set(["water"]);
/** Underfoot and in the open air. */
export const OUTDOOR_FLOOR = new Set(["water", "shallows", "road", "planks", "furrows", "mud", "tallgrass", "reeds", "flowers", "deck", "deck2"]);

type Same = (dx: number, dy: number) => boolean;
const n1 = (v: number) => v.toFixed(1);

function painter(ws: Wallset, light: number, x: number, y: number) {
  const c = (rgb: RGB, shade = 1) => lit(ws, rgb, light, shade);
  const at = (u: number, v: number, z = 0): [number, number] => {
    const [sx, sy] = project(x + u, y + v);
    return [sx, sy - z];
  };
  const poly = (pts: [number, number][], fill: string, more = "") => `<polygon points="${pts.map((p) => p.map(n1).join(",")).join(" ")}" fill="${fill}"${more}/>`;
  return { c, at, poly };
}

const BARK: RGB = [98, 72, 48];
const CLOTH: RGB = [206, 190, 152];
const PLANK: RGB = [140, 104, 66];
const HAY: RGB = [208, 176, 88];

/** A standing thing on its square (x, y after the view's turn). `of` is its square on the field, so it keeps its shape as the view turns. */
export function outdoorStanding(kind: string, of: Square, x: number, y: number, ws: Wallset, light: number, same: Same): string {
  const roll = rng(hash(`${kind}:${of[0]},${of[1]}`));
  for (let i = 0; i < 3; i++) roll();
  const { c, at, poly } = painter(ws, light, x, y);
  const [cx, cy] = at(0.5, 0.5);
  const leaf = ws.leaf ?? ws.stone;
  const ink = c([30, 30, 26]);
  const shadow = (rx: number) => `<ellipse cx="${n1(cx)}" cy="${n1(cy)}" rx="${rx}" ry="${n1(rx / 2)}" fill="#000" opacity=".26"/>`;
  const blob = (dx: number, dy: number, r: number, fill: string, squash = 0.86) => `<ellipse cx="${n1(cx + dx)}" cy="${n1(cy + dy)}" rx="${n1(r)}" ry="${n1(r * squash)}" fill="${fill}"/>`;
  // A block from the ground up to z, joined to the same thing beside it.
  // `uneven`: the next one may be lower, so its sides are drawn even where they join.
  const block = (z: number, rgb: RGB, inset = 0.06, top = 1.12, uneven = false) => {
    const [a, b] = [same(-1, 0) ? 0 : inset, same(1, 0) ? 1 : 1 - inset];
    const [d, e] = [same(0, -1) ? 0 : inset, same(0, 1) ? 1 : 1 - inset];
    return (
      (same(0, 1) && !uneven ? "" : poly([at(a, e), at(b, e), at(b, e, z), at(a, e, z)], c(rgb, 0.8))) +
      (same(1, 0) && !uneven ? "" : poly([at(b, e), at(b, d), at(b, d, z), at(b, e, z)], c(rgb, 0.62))) +
      poly([at(a, d, z), at(b, d, z), at(b, e, z), at(a, e, z)], c(rgb, top))
    );
  };
  let m = "";
  switch (kind) {
    case "tree": {
      const tall = 30 + roll() * 12;
      const r = 17 + roll() * 6;
      const lean = (roll() - 0.5) * 6;
      const tint: RGB = [leaf[0] + roll() * 22 - 8, leaf[1] + roll() * 18 - 9, leaf[2]];
      m = `${shadow(20)}<path d="M${n1(cx - 3.5)} ${n1(cy)}L${n1(cx - 2 + lean / 2)} ${n1(cy - tall)}h4L${n1(cx + 3.5)} ${n1(cy)}Z" fill="${c(BARK, 0.85)}" stroke="${ink}" stroke-width=".8"/>`;
      if (roll() < 0.35 && ws.id.includes("forest")) {
        // A pine: three skirts, one over another.
        for (let i = 0; i < 3; i++) {
          const [z, w] = [8 + i * 17, 20 - i * 4.5];
          m += `<path d="M${n1(cx - w)} ${n1(cy - z)}Q${n1(cx)} ${n1(cy - z + 8)} ${n1(cx + w)} ${n1(cy - z)}L${n1(cx)} ${n1(cy - z - 28)}Z" fill="${c(tint, 0.68 + i * 0.13)}" stroke="${ink}" stroke-width=".7" stroke-opacity=".6"/>`;
        }
        break;
      }
      m += blob(lean, -tall - 4, r + 1.2, ink) + blob(lean - r * 0.62, -tall + 4, r * 0.66 + 1, ink) + blob(lean + r * 0.62, -tall + 3, r * 0.66 + 1, ink);
      m +=
        blob(lean - r * 0.62, -tall + 4, r * 0.66, c(tint, 0.72)) +
        blob(lean + r * 0.62, -tall + 3, r * 0.66, c(tint, 0.66)) +
        blob(lean, -tall - 4, r, c(tint, 0.88)) +
        blob(lean - r * 0.28, -tall - 9, r * 0.56, c(tint, 1.12));
      break;
    }
    case "palm": {
      const tall = 44 + roll() * 12;
      const lean = (roll() - 0.5) * 16;
      m = `${shadow(16)}<path d="M${n1(cx)} ${n1(cy)}q${n1(lean * 0.1)} ${n1(-tall * 0.6)} ${n1(lean)} ${n1(-tall)}" fill="none" stroke="${c([122, 96, 62])}" stroke-width="5" stroke-linecap="round"/>`;
      for (const [dx, dy] of [
        [-25, 5],
        [25, 6],
        [-18, -9],
        [18, -9],
        [-9, 13],
        [10, 14],
      ] as const)
        m += `<path d="M${n1(cx + lean)} ${n1(cy - tall)}q${n1(dx * 0.5)} ${n1(dy - 13)} ${dx} ${dy}q${n1(-dx * 0.45)} ${n1(-dy * 0.4 - 4)} ${-dx} ${-dy}Z" fill="${c(leaf, dy > 0 ? 0.95 : 0.74)}" stroke="${ink}" stroke-width=".6"/>`;
      break;
    }
    case "boulder": {
      const [w, h, k] = [15 + roll() * 7, 14 + roll() * 10, (roll() - 0.5) * 8];
      m =
        `${shadow(20)}<path d="M${n1(cx - w)} ${n1(cy + 2)}L${n1(cx - w * 0.82)} ${n1(cy - h * 0.62)}L${n1(cx + k)} ${n1(cy - h)}L${n1(cx + w * 0.8)} ${n1(cy - h * 0.55)}L${n1(cx + w)} ${n1(cy + 3)}Q${n1(cx)} ${n1(cy + 11)} ${n1(cx - w)} ${n1(cy + 2)}Z" fill="${c(ws.stone, 0.8)}" stroke="${ink}" stroke-width=".9"/>` +
        `<path d="M${n1(cx - w * 0.82)} ${n1(cy - h * 0.62)}L${n1(cx + k)} ${n1(cy - h)}L${n1(cx + w * 0.8)} ${n1(cy - h * 0.55)}L${n1(cx + k * 0.4)} ${n1(cy - h * 0.34)}Z" fill="${c(ws.stone, 1.12)}"/>`;
      break;
    }
    case "crag": {
      // Living rock: each square a little higher or lower than the last, so a cliff has a broken top.
      const z = 34 + roll() * 22;
      const [p, q] = [0.35 + roll() * 0.3, 0.35 + roll() * 0.3];
      const [s, e] = [!same(0, 1), !same(1, 0)];
      const mid = at(p, q, z + 7);
      const [nw, ne, se, sw] = [at(0, 0, z), at(1, 0, z - 3), at(1, 1, z - 5), at(0, 1, z - 2)];
      // The square in front may be lower, so both faces are always there; only the outer ones are cracked.
      m += poly([at(0, 1), at(1, 1), se, sw], c(ws.stone, 0.74)) + poly([at(1, 1), at(1, 0), ne, se], c(ws.stone, 0.56));
      if (s)
        m += `<path d="M${at(0.35, 1, z * 0.8)
          .map(n1)
          .join(" ")}L${at(0.46, 1, z * 0.4)
          .map(n1)
          .join(" ")}L${at(0.38, 1, 2).map(n1).join(" ")}" fill="none" stroke="${ink}" stroke-opacity=".35"/>`;
      if (e)
        m += `<path d="M${at(1, 0.6, z * 0.86)
          .map(n1)
          .join(" ")}L${at(1, 0.52, z * 0.3)
          .map(n1)
          .join(" ")}" fill="none" stroke="${ink}" stroke-opacity=".35"/>`;
      m += poly([nw, ne, mid], c(ws.stone, 0.98)) + poly([ne, se, mid], c(ws.stone, 0.88)) + poly([se, sw, mid], c(ws.stone, 1.02)) + poly([sw, nw, mid], c(ws.stone, 1.16));
      break;
    }
    case "dune": {
      const rgb: RGB = [ws.floor[0] + 14, ws.floor[1] + 12, ws.floor[2] + 8];
      const z = (dx: number, dy: number) => (same(dx, 0) && same(0, dy) && same(dx, dy) ? 24 : 2);
      const [nw, ne, se, sw] = [at(0, 0, z(-1, -1)), at(1, 0, z(1, -1)), at(1, 1, z(1, 1)), at(0, 1, z(-1, 1))];
      const mid = at(0.5, 0.5, 27);
      m = poly([nw, ne, mid], c(rgb, 1)) + poly([ne, se, mid], c(rgb, 0.78)) + poly([se, sw, mid], c(rgb, 0.9)) + poly([sw, nw, mid], c(rgb, 1.1));
      break;
    }
    case "cactus": {
      const z = 32 + roll() * 12;
      const green: RGB = [92, 132, 78];
      const arm = (dx: number, h0: number, h1: number) => `M${n1(cx)} ${n1(cy - h0)}h${dx}v${-h1}`;
      const d = `M${n1(cx)} ${n1(cy)}v${n1(-z)}${arm(-11, z * 0.4, 13)}${arm(11, z * 0.55, 11)}`;
      m = `${shadow(12)}<path d="${d}" fill="none" stroke="${ink}" stroke-width="9.5" stroke-linecap="round" stroke-linejoin="round"/><path d="${d}" fill="none" stroke="${c(green, 0.95)}" stroke-width="7.5" stroke-linecap="round" stroke-linejoin="round"/>`;
      break;
    }
    case "hedge": {
      m = block(24, leaf, 0.12);
      for (let i = 0; i < 5; i++) {
        const [px, py] = at(0.2 + roll() * 0.6, 0.2 + roll() * 0.6, 24);
        m += `<ellipse cx="${n1(px)}" cy="${n1(py)}" rx="${n1(6 + roll() * 4)}" ry="4.5" fill="${c(leaf, 0.95 + roll() * 0.35)}"/>`;
      }
      break;
    }
    case "fence": {
      // Hurdles, along whichever way the fence runs.
      const along = same(1, 0) || same(-1, 0);
      const up = same(0, 1) || same(0, -1);
      const run = (a: [number, number], b: [number, number], shade: number) => {
        let s = "";
        for (const z of [8, 17, 26]) s += poly([at(a[0], a[1], z), at(b[0], b[1], z), at(b[0], b[1], z + 5), at(a[0], a[1], z + 5)], c(PLANK, shade));
        for (const t of [0.15, 0.85]) {
          const [px, py] = at(a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t);
          s += `<path d="M${n1(px)} ${n1(py)}v-34" stroke="${c(BARK, 0.9)}" stroke-width="4"/>`;
        }
        return s;
      };
      if (up) m += run([0.5, same(0, -1) ? 0 : 0.5], [0.5, same(0, 1) ? 1 : 0.5], 0.72);
      if (along || !up) m += run([same(-1, 0) || !along ? 0 : 0.5, 0.5], [same(1, 0) || !along ? 1 : 0.5, 0.5], 0.95);
      break;
    }
    case "hay":
      m = block(26, HAY, 0.05, 1.08);
      for (let i = 0; i < 4; i++) {
        const [px, py] = at(roll(), roll(), 26);
        m += `<path d="M${n1(px)} ${n1(py)}l${n1(roll() * 12 - 6)} ${n1(4 + roll() * 5)}" stroke="${c([160, 128, 52])}" stroke-width="1.3"/>`;
      }
      break;
    case "oldwall": {
      // A ruin is broken at every height. In a town the houses still have their roofs.
      const high = ws.id.includes("city") ? 46 : 26 + roll() * 22;
      m = block(high, ws.stone, 0, 1.1, !ws.id.includes("city"));
      for (const z of [10, 20, 30])
        if (z < high - 3 && !same(0, 1))
          m += `<path d="M${at(0, 1, z).map(n1).join(" ")}L${at(1, 1, z).map(n1).join(" ")}M${at(roll(), 1, z).map(n1).join(" ")}v10" stroke="${ink}" stroke-opacity=".35"/>`;
      for (const z of [12, 24]) if (z < high - 3 && !same(1, 0)) m += `<path d="M${at(1, 1, z).map(n1).join(" ")}L${at(1, 0, z).map(n1).join(" ")}" stroke="${ink}" stroke-opacity=".35"/>`;
      break;
    }
    case "menhir": {
      const [z, k] = [46 + roll() * 14, (roll() - 0.5) * 8];
      const X = (v: number) => n1(cx + v);
      const Y = (v: number) => n1(cy + v);
      m =
        `${shadow(17)}<path d="M${X(-12)} ${Y(2)}L${X(-9 + k)} ${Y(-z + 5)}L${X(k)} ${Y(-z)}L${X(9 + k)} ${Y(-z + 7)}L${X(13)} ${Y(3)}Q${X(0)} ${Y(10)} ${X(-12)} ${Y(2)}Z" fill="${c(ws.stone, 0.98)}" stroke="${ink}" stroke-width=".9"/>` +
        `<path d="M${X(4 + k)} ${Y(-z + 3)}L${X(9 + k)} ${Y(-z + 7)}L${X(13)} ${Y(3)}L${X(4)} ${Y(7)}Z" fill="${c(ws.stone, 0.68)}"/>`;
      break;
    }
    case "mast": {
      // Cut off above the yard, so that it doesn't hide the fight.
      const [z, w] = [92, 5];
      m =
        `${shadow(13)}<path d="M${n1(cx - w)} ${n1(cy)}L${n1(cx - w * 0.7)} ${n1(cy - z)}h${n1(w * 1.4)}L${n1(cx + w)} ${n1(cy)}Q${n1(cx)} ${n1(cy + 4)} ${n1(cx - w)} ${n1(cy)}Z" fill="${c(PLANK, 0.95)}" stroke="${ink}" stroke-width=".8"/>` +
        [14, 34, 58].map((h) => `<path d="M${n1(cx - w)} ${n1(cy - h)}q${w} 3 ${2 * w} 0" stroke="${c([70, 52, 36])}" stroke-width="2.4" fill="none"/>`).join("") +
        `<path d="M${n1(cx - 34)} ${n1(cy - z + 20)}L${n1(cx + 34)} ${n1(cy - z + 4)}" stroke="${c(BARK, 0.9)}" stroke-width="5" stroke-linecap="round"/>` +
        `<path d="M${n1(cx - 32)} ${n1(cy - z + 21)}q8 11 17 -3q8 9 17 -5q9 8 16 -4q8 6 14 -6" fill="none" stroke="${c([214, 204, 178])}" stroke-width="6" stroke-linecap="round" stroke-linejoin="round"/>`;
      break;
    }
    case "campfire": {
      const flame = (w: number, h: number, cls: string) =>
        `<path class="flame ${cls}" d="M${n1(cx - w)} ${n1(cy - 4)}Q${n1(cx - w)} ${n1(cy - h * 0.5)} ${n1(cx)} ${n1(cy - h)}Q${n1(cx + 2)} ${n1(cy - h * 0.6)} ${n1(cx + w)} ${n1(cy - 4)}Z"/>`;
      const stones = Array.from(
        { length: 9 },
        (_, i) => `<ellipse cx="${n1(cx + 18 * Math.cos((i / 9) * 6.283))}" cy="${n1(cy + 9 * Math.sin((i / 9) * 6.283))}" rx="4.5" ry="3" fill="${c(ws.stone, 0.9)}"/>`,
      ).join("");
      m = `<ellipse class="glow" cx="${n1(cx)}" cy="${n1(cy - 8)}" rx="34" ry="20"/>${stones}<path d="M${n1(cx - 12)} ${n1(cy + 2)}L${n1(cx + 11)} ${n1(cy - 6)}M${n1(cx + 12)} ${n1(cy + 2)}L${n1(cx - 11)} ${n1(cy - 6)}" stroke="${c(BARK, 0.7)}" stroke-width="5" stroke-linecap="round"/>${flame(8, 34, "")}${flame(4.5, 22, "f1")}`;
      break;
    }
    case "tent": {
      // Two squares each way: drawn whole from the square nearest the viewer, which is painted last.
      if (same(1, 0) || same(0, 1)) return "";
      const [a, b] = [same(-1, 0) ? -0.95 : 0.05, same(0, -1) ? -0.95 : 0.05];
      const [r0, r1] = [at((a + 0.95) / 2, 0.95, 44), at((a + 0.95) / 2, b, 44)];
      m =
        poly([at(0.95, 0.95), at(0.95, b), r1, r0], c(CLOTH, 0.7), ` stroke="${ink}" stroke-width=".9"`) +
        poly([at(a, 0.95), at(0.95, 0.95), r0], c(CLOTH, 1.02), ` stroke="${ink}" stroke-width=".9"`) +
        poly([at((a + 0.95) / 2 - 0.22, 0.95), at((a + 0.95) / 2 + 0.22, 0.95), r0], c([64, 50, 42]));
      break;
    }
    case "cart": {
      if (same(1, 0) || same(0, 1)) return "";
      const [a, b] = [same(-1, 0) ? -0.85 : 0.1, same(0, -1) ? -0.7 : 0.1];
      const wheel = (u: number, v: number) => {
        const [wx, wy] = at(u, v, 11);
        return `<ellipse cx="${n1(wx)}" cy="${n1(wy)}" rx="9" ry="12" fill="none" stroke="${c(BARK, 0.8)}" stroke-width="3.4"/><path d="M${n1(wx)} ${n1(wy - 11)}v22M${n1(wx - 8)} ${n1(wy)}h16" stroke="${c(BARK, 0.9)}" stroke-width="1.6"/>`;
      };
      const box = (z0: number, z1: number, rgb: RGB) =>
        poly([at(a, 0.8, z0), at(0.9, 0.8, z0), at(0.9, 0.8, z1), at(a, 0.8, z1)], c(rgb, 0.92)) +
        poly([at(0.9, 0.8, z0), at(0.9, b, z0), at(0.9, b, z1), at(0.9, 0.8, z1)], c(rgb, 0.66)) +
        poly([at(a, b, z1), at(0.9, b, z1), at(0.9, 0.8, z1), at(a, 0.8, z1)], c(rgb, 0.45));
      m = `${box(13, 30, PLANK)}<path d="M${at(a, 0.8, 21).map(n1).join(" ")}L${at(0.9, 0.8, 21).map(n1).join(" ")}" stroke="${ink}" stroke-opacity=".4"/>${wheel(a + 0.35, 0.86)}${wheel(0.6, 0.86)}`;
      break;
    }
  }
  return `<g class="iso-prop ${kind}">${m}</g>`;
}

/** Something underfoot, on its square after the view's turn. */
export function outdoorFloor(kind: string, of: Square, x: number, y: number, ws: Wallset, light: number, same: Same, turn: number): string {
  const roll = rng(hash(`${kind}:${of[0]},${of[1]}`));
  for (let i = 0; i < 3; i++) roll();
  const { c, at, poly } = painter(ws, light, x, y);
  const whole = (rgb: RGB, opacity = 1, shade = 1) => poly([at(0, 0), at(1, 0), at(1, 1), at(0, 1)], c(rgb, shade), opacity < 1 ? ` fill-opacity="${opacity}"` : "");
  const line = (a: [number, number], b: [number, number], stroke: string, w: number, o = 1) =>
    `<path d="M${a.map(n1).join(" ")}L${b.map(n1).join(" ")}" stroke="${stroke}" stroke-width="${w}" stroke-opacity="${o}" stroke-linecap="round" fill="none"/>`;
  // A bank where the water or the road ends.
  const bank = (rgb: RGB, w: number, o: number) =>
    (
      [
        [0, -1, 0, 0, 1, 0],
        [0, 1, 0, 1, 1, 1],
        [-1, 0, 0, 0, 0, 1],
        [1, 0, 1, 0, 1, 1],
      ] as const
    )
      .filter(([dx, dy]) => !same(dx, dy))
      .map(([, , a, b, d, e]) => line(at(a, b), at(d, e), c(rgb), w, o))
      .join("");
  const ripple = (rgb: RGB, o: number) => {
    const [px, py] = at(0.25 + roll() * 0.4, 0.3 + roll() * 0.4);
    return `<path d="M${n1(px - 9)} ${n1(py)}q4.5 -3 9 0t9 0" stroke="${c(rgb)}" stroke-width="1.3" stroke-opacity="${o}" fill="none"/>`;
  };
  let m = "";
  switch (kind) {
    case "water":
      m = whole([52, 104, 134], 1, 0.94 + roll() * 0.1) + (roll() < 0.6 ? ripple([176, 212, 224], 0.6) : "");
      break;
    case "shallows":
      m = whole([108, 158, 168], 0.78) + (roll() < 0.5 ? ripple([214, 234, 236], 0.7) : "") + bank([70, 84, 66], 1.6, 0.5);
      break;
    case "road":
      m = whole([172, 150, 112], 0.86, 0.96 + roll() * 0.08) + bank([112, 94, 66], 2.2, 0.55);
      for (let i = 0; i < 2; i++) {
        const [px, py] = at(roll(), roll());
        m += `<ellipse cx="${n1(px)}" cy="${n1(py)}" rx="2.6" ry="1.4" fill="${c([134, 116, 88])}"/>`;
      }
      break;
    case "planks": {
      m = whole(PLANK);
      // The boards lie across the way over, however the view is turned.
      for (const t of [0.02, 0.27, 0.52, 0.77]) m += turn % 2 ? line(at(0, t), at(1, t), c([72, 50, 32]), 1.6, 0.8) : line(at(t, 0), at(t, 1), c([72, 50, 32]), 1.6, 0.8);
      break;
    }
    case "deck":
    case "deck2": {
      // Boards run the length of the ship, and a rail stands wherever the deck ends.
      const wood: RGB = kind === "deck" ? [164, 124, 80] : [118, 86, 66];
      const seam = c([wood[0] * 0.55, wood[1] * 0.55, wood[2] * 0.55]);
      m = whole(wood, 1, 0.95 + roll() * 0.08);
      for (const t of [0.02, 0.35, 0.68]) m += turn % 2 ? line(at(t, 0), at(t, 1), seam, 1.1, 0.6) : line(at(0, t), at(1, t), seam, 1.1, 0.6);
      const t0 = 0.2 + roll() * 0.6;
      m += turn % 2 ? line(at(0.02, t0), at(0.35, t0), seam, 1.1, 0.6) : line(at(t0, 0.02), at(t0, 0.35), seam, 1.1, 0.6);
      const rail = (a: [number, number], b: [number, number], shade: number) => poly([at(...a), at(...b), at(...b, 9), at(...a, 9)], c(wood, shade), ` stroke="${seam}" stroke-width=".9"`) + line(at(...a, 9), at(...b, 9), c(wood, 1.2), 2.4);
      if (!same(0, -1)) m += rail([0, 0], [1, 0], 0.62);
      if (!same(-1, 0)) m += rail([0, 0], [0, 1], 0.7);
      if (!same(0, 1)) m += rail([0, 1], [1, 1], 0.86);
      if (!same(1, 0)) m += rail([1, 0], [1, 1], 0.7);
      break;
    }
    case "furrows":
      m = whole([134, 104, 68], 0.75);
      for (const t of [0.17, 0.5, 0.83])
        m +=
          (turn % 2 ? line(at(t, 0), at(t, 1), c([96, 72, 46]), 2.6, 0.8) : line(at(0, t), at(1, t), c([96, 72, 46]), 2.6, 0.8)) +
          (turn % 2 ? line(at(t + 0.07, 0.1), at(t + 0.07, 0.9), c([132, 156, 70]), 2, 0.8) : line(at(0.1, t + 0.07), at(0.9, t + 0.07), c([132, 156, 70]), 2, 0.8));
      break;
    case "mud":
      m = whole(ws.id.includes("swamp") ? [92, 78, 56] : [206, 188, 142], 0.7);
      break;
    default: {
      // Tufts, reeds and flowers.
      const n = kind === "flowers" ? 5 : 6;
      const leaf = ws.leaf ?? ws.stone;
      for (let i = 0; i < n; i++) {
        const [px, py] = at(0.1 + roll() * 0.8, 0.1 + roll() * 0.8);
        if (kind === "reeds")
          m += `<path d="M${n1(px)} ${n1(py)}q${n1(roll() * 4 - 2)} -9 ${n1(roll() * 6 - 3)} ${n1(-16 - roll() * 7)}" stroke="${c([126, 128, 70], 0.8 + roll() * 0.3)}" stroke-width="2" fill="none"/><path d="M${n1(px)} ${n1(py - 14)}v-6" stroke="${c([106, 72, 44])}" stroke-width="3" stroke-linecap="round"/>`;
        else if (kind === "tallgrass")
          m += `<path d="M${n1(px - 4)} ${n1(py - 8)}L${n1(px)} ${n1(py)}L${n1(px)} ${n1(py - 11)}M${n1(px)} ${n1(py)}L${n1(px + 5)} ${n1(py - 8)}" stroke="${c(leaf, 0.8 + roll() * 0.4)}" stroke-width="1.7" fill="none"/>`;
        else
          m += `<circle cx="${n1(px)}" cy="${n1(py - 4)}" r="2.3" fill="${c(
            (
              [
                [232, 206, 84],
                [226, 226, 234],
                [206, 108, 120],
              ] as RGB[]
            )[Math.floor(roll() * 3)]!,
          )}"/>`;
      }
    }
  }
  return `<g class="iso-prop ${kind}">${m}</g>`;
}
