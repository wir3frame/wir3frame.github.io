import { sectionLayers } from "./masonry";
import { coursesFor } from "../art/furnishings";
// The isometric renderer (TACTICAL-PLAN.md T2): a field of 5-foot squares drawn in 2:1 dimetric SVG.
//
// - Art: each wallset's own stone, brick, plank or rock layouts (the ones the first-person view draws)
//   become floor tiles and wall faces, defined once per wallset and light level in <defs> and placed
//   with an affine <use>, so a wall is one element however many stones it has.
// - Depth: floors go down first; then walls, blocks and figures in painter's order by the sum of their
//   centre's coordinates, which is exact for things one square or one edge long.
// - Cutaway: a wall between a room and the viewer is drawn low, so nothing hides behind it.
// - Camera: pan, zoom, and a quarter turn at a time. Only what's near the view is in the DOM: panning
//   inside a margin changes nothing but the viewBox.
import { type Block, type RGB, type Wallset, floorLayout, toolMark, hash, lit, matColour, slabLayout, tone, wallLayout } from "../view3d/wallset";
import { FLAT_BLOCKED, OUTDOOR_FLOOR, OUTDOOR_STANDING, outdoorFloor, outdoorStanding } from "./outdoors";
import { doorLookOf, fixtureOf, wallLookOf } from "../view3d/wall-looks";

export type Square = readonly [number, number];
export type Side = "north" | "east" | "south" | "west";

/** What the renderer draws. Squares are in the field's own coordinates: x east, y south. */
export interface IsoField {
  /** Local arena to level squares. Wall choices are keyed in level cells. */
  dress?: { seed: string; offset?: Square; walls?: Record<string,string>; doors?: Record<string,string> };
  shell?: ReturnType<typeof import("./room").roomShell>;
  floor: Square[];
  blocked?: Square[];
  /** Walls on the sides of squares. A wall shared by two squares may be listed from either. */
  walls?: { square: Square; side: Side }[];
  doors?: { square: Square; side: Side; open: boolean }[];
  exits?: { square: Square; side: Side }[];
  effects?: { kind: string; squares: Square[] }[];
  /** Stairs, trapdoors, chutes, passages and caches, each on its 10-foot cell (squares 2x..2x+1). */
  features?: { kind: string; cell: Square }[];
  /** Fixtures on the wall on one side of a 10-foot cell, as the first-person view draws them. */
  fixtures?: { cell: Square; side: Side; id: string; on?: boolean }[];
  /**
   * Things on single squares. Pillars, altars, braziers and statues stand on blocked squares and are
   * drawn there instead of rock; rubble, chains and bones lie on the floor. Items dropped in a battle
   * lie on the floor too ("item", with how many).
   */
  props?: { room?: string; square: Square; kind: string; count?: number }[];
}

/** The props that stand up from the floor (on blocked squares), rather than lie on it. */
export const STANDING_PROPS: ReadonlySet<string> = {
  has: (kind: string) => INDOORS.has(kind) || OUTDOOR_STANDING.has(kind),
} as ReadonlySet<string>;
const INDOORS = new Set(["pillar", "altar", "brazier", "statue", "table", "barrel", "crate", "anvil", "hearth", "mushroom"]);

/**
 * A standing prop on its square (x, y after the view's turn), lit at `light`. `same(dx, dy)` says
 * whether the square that way (in turned squares) holds the same prop, so a 2 × 2 altar is one block.
 */
function propMarkup(kind: string, room: string | undefined, x: number, y: number, ws: Wallset, light: number, same: (dx: number, dy: number) => boolean): string {
  const stone = (t: number, shade = 1) => lit(ws, tone(ws.stone, t, 0.2), light, shade);
  const iron = (shade = 1) => lit(ws, ws.iron, light, shade);
  const pt = (u: number, v: number, z: number) => {
    const [sx, sy] = project(x + u, y + v);
    return `${sx.toFixed(1)},${(sy - z).toFixed(1)}`;
  };
  // A box from z0 up to z1, inset from the square's sides; faces next to the same prop are left out.
  const box = (a: number, z0: number, z1: number, colour: (shade: number) => string, joined = false) => {
    const [a0, a1] = [a, 1 - a];
    let m = "";
    if (!(joined && same(0, 1))) m += `<polygon points="${pt(a0, a1, z0)} ${pt(a1, a1, z0)} ${pt(a1, a1, z1)} ${pt(a0, a1, z1)}" fill="${colour(0.84)}"/>`;
    if (!(joined && same(1, 0))) m += `<polygon points="${pt(a1, a1, z0)} ${pt(a1, a0, z0)} ${pt(a1, a0, z1)} ${pt(a1, a1, z1)}" fill="${colour(0.66)}"/>`;
    const t0 = joined && same(-1, 0) ? 0 : a0;
    const t1 = joined && same(1, 0) ? 1 : a1;
    const u0 = joined && same(0, -1) ? 0 : a0;
    const u1 = joined && same(0, 1) ? 1 : a1;
    return m + `<polygon points="${pt(t0, u0, z1)} ${pt(t1, u0, z1)} ${pt(t1, u1, z1)} ${pt(t0, u1, z1)}" fill="${colour(1.08)}"/>`;
  };
  const courses = coursesFor(kind, room, ws);
  if (courses) {
    let m = courses.map(([a, bottom, top, colour, joined]) => box(a, bottom*58, top*58, sh => lit(ws,colour,light,sh), joined)).join("");
    if (kind === "altar" && room === "ember-deep:1:ash-sanctum" && !same(-1,0) && !same(0,-1)) {
      const [cx,cy] = project(x+(same(1,0)?1:.5), y+(same(0,1)?1:.5));
      m += `<g transform="translate(${cx} ${cy-27})"><ellipse rx="15" ry="9" fill="#61c4f0" opacity=".32"/><path d="M0 -7L5 0L0 6L-5 0Z" fill="#89d9ef" stroke="#ddfbff"/></g>`;
    }
    if (kind === "altar" && room === "greymantle:3:sanctum") {
      // The north-west square of a 2 × 2 altar (or a lone one) carries what's on it: an iron cage
      // over a glowing stone, at the altar's middle.
      const lone = !same(1, 0) && !same(0, 1) && !same(-1, 0) && !same(0, -1);
      if (lone || (same(1, 0) && same(0, 1) && !same(-1, 0) && !same(0, -1))) {
        const c = lone ? 0.5 : 1;
        const [cx, cy] = project(x + c, y + c);
        const top = cy - 20;
        const bars = [-9, -4.5, 0, 4.5, 9].map((dx) => `<line x1="${(cx + dx).toFixed(1)}" y1="${top.toFixed(1)}" x2="${(cx + dx * 0.55).toFixed(1)}" y2="${(top - 22).toFixed(1)}"/>`).join("");
        m += `<ellipse class="glow" cx="${cx.toFixed(1)}" cy="${(top - 8).toFixed(1)}" rx="16" ry="11"/><circle class="stone" cx="${cx.toFixed(1)}" cy="${(top - 7).toFixed(1)}" r="5"/>`;
        m += `<g class="cage" stroke="${iron()}">${bars}<ellipse cx="${cx.toFixed(1)}" cy="${top.toFixed(1)}" rx="9" ry="4.5" fill="none"/><ellipse cx="${cx.toFixed(1)}" cy="${(top - 22).toFixed(1)}" rx="5" ry="2.5" fill="${iron(0.9)}"/></g>`;
      }
    }
    return `<g class="iso-prop ${kind}">${m}</g>`;
  }
  switch (kind) {
    case "table": {
      // A board on four legs; squares of the same table join into one top.
      const wood = (sh: number) => lit(ws, ws.wood, light, sh);
      let m = "";
      for (const [u, v] of [[0.12, 0.12], [0.88, 0.12], [0.12, 0.88], [0.88, 0.88]] as const) {
        const joinU = u < 0.5 ? same(-1, 0) : same(1, 0);
        const joinV = v < 0.5 ? same(0, -1) : same(0, 1);
        if (joinU || joinV) continue;
        m += `<polygon points="${pt(u - 0.04, v + 0.04, 0)} ${pt(u + 0.04, v + 0.04, 0)} ${pt(u + 0.04, v + 0.04, 17)} ${pt(u - 0.04, v + 0.04, 17)}" fill="${lit(ws, ws.woodDark, light, 0.84)}"/>`;
      }
      return `<g class="iso-prop table">${m}${box(0.06, 17, 21, wood, true)}</g>`;
    }
    case "brazier": {
      const [cx, cy] = project(x + 0.5, y + 0.5);
      const legs = [-7, 0, 7].map((dx) => `<line x1="${(cx + dx).toFixed(1)}" y1="${(cy - (dx ? 1 : -3)).toFixed(1)}" x2="${(cx + dx * 0.5).toFixed(1)}" y2="${(cy - 16).toFixed(1)}"/>`).join("");
      return (
        `<g class="iso-prop brazier"><g stroke="${iron(0.8)}" stroke-width="2">${legs}</g>` +
        `<ellipse cx="${cx.toFixed(1)}" cy="${(cy - 17).toFixed(1)}" rx="11" ry="5.5" fill="${iron()}"/>` +
        `<ellipse class="glow" cx="${cx.toFixed(1)}" cy="${(cy - 24).toFixed(1)}" rx="18" ry="13"/>` +
        `<path class="flame" d="M${cx - 7},${cy - 18} Q${cx - 6},${cy - 30} ${cx},${cy - 38} Q${cx + 2},${cy - 28} ${cx + 7},${cy - 18} Z"/>` +
        `<path class="flame f1" d="M${cx - 3},${cy - 18} Q${cx - 1},${cy - 26} ${cx + 3},${cy - 31} Q${cx + 4},${cy - 24} ${cx + 4},${cy - 18} Z"/></g>`
      );
    }
    case "barrel": {
      // A cask on its end, with two iron hoops.
      const [cx, cy] = project(x + 0.5, y + 0.5);
      const [rx, ry, h] = [13, 6.5, 26];
      const arc = (z: number) => `M${cx - rx},${cy - z} A${rx},${ry} 0 0 0 ${cx + rx},${cy - z}`;
      const hoops = [5, h - 6].map((z) => `<path d="${arc(z)}" fill="none" stroke="${iron(0.8)}" stroke-width="2"/>`).join("");
      return (
        `<g class="iso-prop barrel"><path d="M${cx - rx},${cy - h} L${cx - rx},${cy} A${rx},${ry} 0 0 0 ${cx + rx},${cy} L${cx + rx},${cy - h} Z" fill="${lit(ws, ws.wood, light, 0.8)}"/>` +
        `<path d="M${cx},${cy - h + ry} L${cx},${cy + ry} A${rx},${ry} 0 0 0 ${cx + rx},${cy} L${cx + rx},${cy - h} Z" fill="${lit(ws, ws.wood, light, 0.66)}"/>${hoops}` +
        `<ellipse cx="${cx}" cy="${cy - h}" rx="${rx}" ry="${ry}" fill="${lit(ws, ws.woodDark, light, 1.05)}"/></g>`
      );
    }
    case "crate": {
      // A plank box with a brace across its south face.
      const wood = (sh: number) => lit(ws, ws.wood, light, sh * 0.92);
      return `<g class="iso-prop crate">${box(0.1, 0, 22, wood)}<line x1="${pt(0.1, 0.9, 0).split(",")[0]}" y1="${pt(0.1, 0.9, 0).split(",")[1]}" x2="${pt(0.9, 0.9, 22).split(",")[0]}" y2="${pt(0.9, 0.9, 22).split(",")[1]}" stroke="${lit(ws, ws.woodDark, light, 0.8)}" stroke-width="2"/></g>`;
    }
    case "anvil":
      return `<g class="iso-prop anvil">${box(0.22, 0, 10, (sh) => lit(ws, ws.woodDark, light, sh))}${box(0.1, 10, 17, iron)}</g>`;
    case "hearth": {
      // A raised stone fire-bed, burning; squares of the same hearth join into one.
      const [cx, cy] = project(x + 0.5, y + 0.5);
      const t = cy - 12;
      return (
        `<g class="iso-prop hearth">${box(0.04, 0, 12, (sh) => stone(-0.25, sh), true)}` +
        `<ellipse cx="${cx}" cy="${t}" rx="14" ry="7" fill="#5a2414"/><ellipse class="glow" cx="${cx}" cy="${t - 8}" rx="20" ry="14"/>` +
        `<path class="flame" d="M${cx - 9},${t} Q${cx - 7},${t - 14} ${cx - 1},${t - 22} Q${cx + 2},${t - 12} ${cx + 9},${t} Z"/>` +
        `<path class="flame f1" d="M${cx - 4},${t} Q${cx - 1},${t - 9} ${cx + 3},${t - 14} Q${cx + 5},${t - 7} ${cx + 5},${t} Z"/></g>`
      );
    }
    case "mushroom": {
      // A pale stalk as tall as a man under a broad, spotted cap.
      const [cx, cy] = project(x + 0.5, y + 0.5);
      const pale = (sh: number) => lit(ws, [206, 198, 176], light, sh);
      const top = cy - 40;
      return (
        `<g class="iso-prop mushroom">${box(0.36, 0, 38, pale)}` +
        `<path d="M${cx - 24},${top} Q${cx - 22},${top - 20} ${cx},${top - 22} Q${cx + 22},${top - 20} ${cx + 24},${top} Q${cx},${top + 9} ${cx - 24},${top} Z" fill="${lit(ws, [176, 146, 118], light, 1)}"/>` +
        `<path d="M${cx},${top - 22} Q${cx + 22},${top - 20} ${cx + 24},${top} Q${cx + 10},${top + 6} ${cx},${top + 4.5} Z" fill="${lit(ws, [176, 146, 118], light, 0.75)}"/>` +
        [[-10, -10], [4, -15], [12, -6], [-2, -4]].map(([dx, dy]) => `<ellipse cx="${cx + dx!}" cy="${top + dy!}" rx="3" ry="1.8" fill="${lit(ws, [232, 224, 200], light, 1)}"/>`).join("") +
        `</g>`
      );
    }
  }
  return "";
}

/** A prop lying on the floor of a square (x, y after the view's turn). */
function floorPropMarkup(kind: string, x: number, y: number, count = 1): string {
  const P = (u: number, v: number) => project(x + u, y + v).map((n) => n.toFixed(1)).join(",");
  switch (kind) {
    case "rubble":
      return `<g class="iso-prop rubble">${[[0.2, 0.3, 0.16], [0.55, 0.25, 0.12], [0.4, 0.62, 0.2], [0.72, 0.6, 0.1]].map(([u, v, r]) => `<polygon points="${P(u!, v!)} ${P(u! + r!, v! - r! * 0.3)} ${P(u! + r! * 1.1, v! + r! * 0.7)} ${P(u! + r! * 0.1, v! + r!)}"/>`).join("")}</g>`;
    case "chains":
      return `<g class="iso-prop chains"><circle cx="${P(0.5, 0.5).split(",")[0]}" cy="${P(0.5, 0.5).split(",")[1]}" r="4"/><polyline points="${[0.5, 0.42, 0.34, 0.24, 0.16, 0.1].map((u, i) => P(u, 0.5 + (i % 2 ? 0.07 : -0.03) + i * 0.06)).join(" ")}"/></g>`;
    case "bones":
      return `<g class="iso-prop bones"><polyline points="${P(0.25, 0.4)} ${P(0.7, 0.55)}"/><polyline points="${P(0.4, 0.7)} ${P(0.62, 0.3)}"/><circle cx="${P(0.3, 0.65).split(",")[0]}" cy="${P(0.3, 0.65).split(",")[1]}" r="3.5"/></g>`;
    case "straw":
      return `<g class="iso-prop straw">${[[0.15, 0.3, 0.55, 0.4], [0.3, 0.6, 0.8, 0.5], [0.2, 0.75, 0.6, 0.85], [0.5, 0.2, 0.85, 0.3], [0.4, 0.45, 0.75, 0.7]].map(([a, b, c, d]) => `<polyline points="${P(a!, b!)} ${P(c!, d!)}"/>`).join("")}</g>`;
    case "web":
      return `<g class="iso-prop web">${[[0, 0, 1, 1], [1, 0, 0, 1], [0.5, 0, 0.5, 1], [0, 0.5, 1, 0.5]].map(([a, b, c, d]) => `<polyline points="${P(a!, b!)} ${P(c!, d!)}"/>`).join("")}<polygon points="${P(0.5, 0.2)} ${P(0.8, 0.5)} ${P(0.5, 0.8)} ${P(0.2, 0.5)}" fill="none"/></g>`;
    case "mat":
      return `<g class="iso-prop mat"><polygon points="${P(0.15, 0.08)} ${P(0.85, 0.08)} ${P(0.85, 0.92)} ${P(0.15, 0.92)}"/></g>`;
    case "item": {
      // A dropped thing: a little bundle and a glint, or a heap of them.
      const pile = count >= 3;
      const [cx, cy] = project(x + 0.5, y + 0.55);
      const one = (dx: number, dy: number) => `<path class="bundle" d="M${cx + dx - 6},${cy + dy} Q${cx + dx - 7},${cy + dy - 8} ${cx + dx},${cy + dy - 9} Q${cx + dx + 7},${cy + dy - 8} ${cx + dx + 6},${cy + dy} Z"/>`;
      return `<g class="iso-prop item">${pile ? one(-6, 2) + one(6, 2) + one(0, -4) : one(0, 0)}<path class="glint" d="M${cx + 7},${cy - 14} l2,4 l4,2 l-4,2 l-2,4 l-2,-4 l-4,-2 l4,-2 Z"/></g>`;
    }
  }
  return "";
}

/** Something standing on a square: drawn with its feet at the square's centre, in depth order. */
export interface IsoToken {
  id: string;
  /** Its square; fractions put it between squares, as it walks. */
  square: Square;
  /** Raised off the floor, in screen units (a hop, a fall). */
  lift?: number;
  /** Faded in or out, 0 to 1. */
  opacity?: number;
  /** SVG markup with its origin at the feet; up is -y. */
  markup: string;
  /** Optional SVG above the depth layer, anchored at this token's feet. */
  marker?: string;
  cls?: string;
}

/** A tinted square on the floor (reach, targets, the cursor). */
export interface IsoMark {
  square: Square;
  cls: string;
}

export const TW = 64; // a square's width on screen
export const TH = 32; // and its height
const FULL = 46; // a wall's height
const MID = 24; // a wall between two rooms
const LOW = 9; // a wall cut away: between a room and the viewer
const LIGHTS = [0.32, 0.5, 0.68, 0.84, 1];
const VARIANTS = 4;

/** Which light level (an index into LIGHTS) a brightness falls in. */
const lightIndex = (l: number) => LIGHTS.reduce((best, v, i) => (Math.abs(v - l) < Math.abs(LIGHTS[best]! - l) ? i : best), 0);
const sideOff: Record<Side, [number, number]> = { north: [0, -1], east: [1, 0], south: [0, 1], west: [-1, 0] };
const k = (x: number, y: number) => `${x},${y}`;

/** A grid point turned a quarter clockwise `q` times about the origin. */
function rotPoint(x: number, y: number, q: number): [number, number] {
  let [a, b] = [x, y];
  for (let i = 0; i < q; i++) [a, b] = [-b, a];
  return [a, b];
}

/** A square turned: the square holding its turned centre. */
export function rotSquare(s: Square, q: number): [number, number] {
  const [cx, cy] = rotPoint(s[0] + 0.5, s[1] + 0.5, q);
  return [Math.floor(cx), Math.floor(cy)];
}

/** A direction (dx, dy) turned. */
export function rotVec(dx: number, dy: number, q: number): [number, number] {
  return rotPoint(dx, dy, q);
}

/** The screen point of a grid point (in the turned frame). */
export const project = (x: number, y: number): [number, number] => [((x - y) * TW) / 2, ((x + y) * TH) / 2];

/**
 * An effect lying on a square: a web's strands, corner to corner and across, or a burning-oil pool with
 * flames licking up from it (animated by CSS).
 */
/** A stair, trapdoor, chute, passage or cache, drawn flat on its 10-foot cell. */
function featureMarkup(kind: string, cell: Square, q: number): string {
  const [cx, cy] = [cell[0] * 2, cell[1] * 2];
  const P = (u: number, v: number) => project(...rotPoint(cx + u, cy + v, q)).map((n) => n.toFixed(1)).join(",");
  const quad = (u0: number, v0: number, u1: number, v1: number) => `${P(u0, v0)} ${P(u1, v0)} ${P(u1, v1)} ${P(u0, v1)}`;
  if (kind === "stairs_down" || kind === "stairs_up") {
    // Five steps across the cell, darker as they go down (or lighter as they climb), and an arrow.
    let m = "";
    for (let i = 0; i < 5; i++) {
      const v0 = 0.2 + i * 0.32;
      const shade = kind === "stairs_down" ? 0.55 - i * 0.1 : 0.15 + i * 0.1;
      m += `<polygon class="step" points="${quad(0.2, v0, 1.8, v0 + 0.3)}" fill="rgb(${kind === "stairs_down" ? "0 0 0" : "255 240 210"} / ${shade.toFixed(2)})"/>`;
    }
    const [tip, l, r] = kind === "stairs_down" ? [P(1, 1.55), P(0.7, 1.05), P(1.3, 1.05)] : [P(1, 0.45), P(0.7, 0.95), P(1.3, 0.95)];
    return `<g class="iso-feature ${kind}">${m}<polyline points="${l} ${tip} ${r}"/></g>`;
  }
  if (kind === "trapdoor") return `<g class="iso-feature trapdoor"><polygon points="${quad(0.45, 0.45, 1.55, 1.55)}"/><polyline points="${P(0.45, 0.82)} ${P(1.55, 0.82)}"/><polyline points="${P(0.45, 1.18)} ${P(1.55, 1.18)}"/></g>`;
  if (kind === "chute" || kind === "passage") return `<g class="iso-feature ${kind}"><polygon points="${quad(0.55, 0.55, 1.45, 1.45)}"/></g>`;
  // A cache: a small chest, its lid catching the light.
  const lid = (h: number) => [P(0.7, 0.8), P(1.3, 0.8), P(1.3, 1.2), P(0.7, 1.2)].map((p) => p.split(",").map(Number)).map(([x, y]) => `${x},${(y! - h).toFixed(1)}`).join(" ");
  const [ax, ay] = P(0.7, 1.2).split(",").map(Number);
  const [bx, by] = P(1.3, 1.2).split(",").map(Number);
  const [cx2, cy2] = P(1.3, 0.8).split(",").map(Number);
  const H = 9;
  return `<g class="iso-feature cache"><polygon class="side" points="${ax},${ay} ${bx},${by} ${bx},${by! - H} ${ax},${ay! - H}"/><polygon class="side end" points="${bx},${by} ${cx2},${cy2} ${cx2},${cy2! - H} ${bx},${by! - H}"/><polygon class="lid" points="${lid(H)}"/></g>`;
}

function effectMarkup(kind: string, s: Square, q: number, points: string): { under: string; over: string } {
  const [x, y] = rotSquare(s, q);
  const P = (u: number, v: number) => project(x + u, y + v).map((n) => n.toFixed(1)).join(" ");
  if (kind === "web") {
    const strands = [[0, 0, 1, 1], [1, 0, 0, 1], [0.5, 0, 0.5, 1], [0, 0.5, 1, 0.5]].map(([a, b, c, d]) => `M${P(a!, b!)} L${P(c!, d!)}`).join(" ");
    const rings = [0.18, 0.34].map((r) => `M${P(0.5 - r, 0.5)} L${P(0.5, 0.5 - r)} L${P(0.5 + r, 0.5)} L${P(0.5, 0.5 + r)} Z`).join(" ");
    return { under: `<g class="iso-effect web"><polygon points="${points}"/><path class="strands" d="${strands} ${rings}"/></g>`, over: "" };
  }
  if (kind === "burning_oil_pool") {
    // Three tongues of flame on each 10-foot pool (drawn from its north-west square), each with its own
    // beat: a flame per square would be four times the animation for the same look.
    const under = `<g class="iso-effect burning_oil_pool"><polygon points="${points}"/></g>`;
    if (s[0] % 2 || s[1] % 2) return { under, over: "" };
    // Around the pool's centre, on the field, then turned with the view.
    const flames = [[-0.4, -0.1, 0], [0.25, -0.25, 1], [0, 0.4, 2]]
      .map(([u, v, i]) => {
        const [fx, fy] = project(...rotPoint(s[0] + 1 + u!, s[1] + 1 + v!, q));
        return `<path class="flame f${i}" transform="translate(${fx.toFixed(1)} ${fy.toFixed(1)})" d="M-5 0 Q-6 -9 0 -18 Q1 -10 5 -8 Q6 -3 5 0 Z"/>`;
      })
      .join("");
    return { under, over: `<g class="iso-effect burning_oil_pool">${flames}</g>` };
  }
  return { under: `<polygon class="iso-effect ${kind}" points="${points}"/>`, over: "" };
}

/** The square (field coordinates) under a screen point, with the view turned `q` quarters. */
export function unproject(sx: number, sy: number, q: number): Square {
  const x = sy / TH + sx / TW;
  const y = sy / TH - sx / TW;
  return rotSquare([Math.floor(x), Math.floor(y)], (4 - q) % 4);
}

/**
 * An edge in the turned frame, as one of the two sides a square's back has: "n" (the line y, from x to
 * x + 1) or "w" (the line x, from y to y + 1). The square is the one in front of the edge.
 */
interface EdgeRef {
  x: number;
  y: number;
  axis: "n" | "w";
}

export function turnEdge(s: Square, side: Side, q: number): EdgeRef {
  // The edge's two ends, turned; then which back edge of which square that is.
  const [x, y] = s;
  const ends: Record<Side, [number, number, number, number]> = {
    north: [x, y, x + 1, y],
    south: [x, y + 1, x + 1, y + 1],
    west: [x, y, x, y + 1],
    east: [x + 1, y, x + 1, y + 1],
  };
  const [x0, y0, x1, y1] = ends[side];
  const [a, b] = rotPoint(x0, y0, q);
  const [c, d] = rotPoint(x1, y1, q);
  return b === d ? { x: Math.min(a, c), y: b, axis: "n" } : { x: a, y: Math.min(b, d), axis: "w" };
}

interface Drawable {
  depth: number;
  /** Its anchor on screen, for culling. */
  sx: number;
  sy: number;
  markup: string;
}

function blockPainter(ws: Wallset) {
  // Edge strips catch the light along the upper and left faces.
  const blocks = (list: Block[], base: (b: Block) => RGB, light: number, shade: number, flipV: boolean, eu: number, ev: number) =>
    list
      .map((b) => {
        const variance = flipV ? (b.mat && b.mat !== "stone" ? 0.04 : ws.stoneVariance) : ws.style === "forest" ? 0.18 : b.mat === "liquid" ? 0.08 : 0.1;
        const c = lit(ws, tone(base(b), b.tone, variance), light, shade);
        const op = b.alpha !== undefined ? ` fill-opacity="${b.alpha}"` : "";
        const fv = (v: number) => (flipV ? 1 - v : v);
        if (b.poly) return `<polygon points="${b.poly.map(([u, v]) => `${u.toFixed(3)},${fv(v).toFixed(3)}`).join(" ")}" fill="${c}"${op}/>`;
        const y0 = Math.min(fv(b.v0), fv(b.v1));
        const [w, h] = [b.u1 - b.u0, Math.abs(b.v1 - b.v0)];
        let m = `<rect x="${b.u0.toFixed(3)}" y="${y0.toFixed(3)}" width="${w.toFixed(3)}" height="${h.toFixed(3)}" fill="${c}"${op}/>`;
        // A solid block catches the light on its upper and left edges and is shadowed on the others.
        if (b.alpha === undefined && b.mat !== "hole" && b.mat !== "liquid" && w > eu * 4 && h > ev * 4) {
          const r = (x: number, y: number, rw: number, rh: number, fill: string, o: number) =>
            `<rect x="${x.toFixed(3)}" y="${y.toFixed(3)}" width="${rw.toFixed(3)}" height="${rh.toFixed(3)}" fill="${fill}" fill-opacity="${o}"/>`;
          m += r(b.u0, y0, w, ev, "#fff", 0.16) + r(b.u0, y0, eu, h, "#fff", 0.1) + r(b.u0, y0 + h - ev, w, ev, "#000", 0.28) + r(b.u1 - eu, y0, eu, h, "#000", 0.2);
        }
        const cut=toolMark(b,ws.style);
        if(cut)m+=`<polygon points="${cut.map(([u,v])=>u.toFixed(3)+","+fv(v).toFixed(3)).join(" ")}" fill="#16121c" fill-opacity=".26"/>`;
        return m;
      })
      .join("");
  return blocks;
}

/** One five-foot masonry section with its share of the ten-foot architectural details.
 * A quarter turn changes projection, never the choice or position of the stones. */
export function wallSlice(
  ws: Wallset,
  dress: NonNullable<IsoField["dress"]>,
  square: Square,
  side: Side,
  turn: number,
  light: number,
  shade: number,
  open?: boolean,
): string {
  const e = turnEdge(square, side, 0);
  const [ox, oy] = dress.offset ?? [0, 0];
  const x = e.x + ox,
    y = e.y + oy;
  const north = e.axis === "n";
  const key = `${Math.floor(x / 2)},${Math.floor(y / 2)}:${north ? "north" : "west"}`;
  const half = ((north ? x : y) & 1) / 2;
  const [dx, dy] = rotVec(north ? 1 : 0, north ? 0 : 1, turn);
  const flip = dx + dy < 0 ? ' transform="translate(1 0) scale(-1 1)"' : "";
  const look = wallLookOf(ws.id, dress.seed, key, dress.walls?.[key]);
  const stones = look ? look.layout(hash(dress.seed + "|" + key)) : wallLayout(ws.style, hash(key));
  const color = (base: RGB) => lit(ws, base, light, shade);
  const { base, details } = sectionLayers(ws.style, hash(dress.seed + "|" + x + "," + y + ":" + e.axis), stones, look?.id);
  const paint = blockPainter(ws);
  const material = (b: Block) => matColour(ws, b.mat);
  const masonry = paint(base, material, light, shade, true, 0.024, 0.016);
  let face = paint(details, material, light, shade, true, 0.012, 0.019);
  if (open !== undefined) {
    const door = doorLookOf(dress.seed, key, dress.doors?.[key]).id;
    const leaf = door === "arched" ? "M.24 1V.44A.26 .26 0 0 1 .76 .44V1Z" : "M.24 1V.19H.76V1Z";
    face += `<path d="${leaf}" fill="${open ? color(ws.fog) : color(door === "iron" ? ws.iron : ws.wood)}" stroke="${color(ws.woodDark)}" stroke-width=".035"/>`;
    if (!open) {
      const seams = Array.from({ length: 5 }, (_, i) => `M${0.327 + i * 0.086} ${door === "arched" ? 0.44 : 0.2}V1`).join("");
      const bands = "M.24 .45H.76M.24 .85H.76" + (door === "braced" ? "M.24 .85L.76 .45" : door === "banded" ? "M.24 .63H.76" : "");
      face += `<path d="${seams}" stroke="#17191e" stroke-width=".009"/><path d="${bands}" stroke="${color(ws.iron)}" stroke-width=".053"/>`;
      if (door === "double") face += '<path d="M.5 .19V1" stroke="#14181c" stroke-width=".024"/>';
      if (door === "studded")
        face += Array.from({ length: 12 }, (_, i) => `<circle cx="${0.3 + (i % 4) * 0.13}" cy="${0.31 + Math.floor(i / 4) * 0.3}" r=".017" fill="#d8bb83"/>`).join(
          "",
        );
      face += '<circle cx=".62" cy=".64" r=".034" fill="none" stroke="#cfad76" stroke-width=".017"/>';
    }
  }
  return `<g${flip}><rect width="1" height="1" fill="${color(ws.mortar)}"/>${masonry}<svg width="1" height="1" viewBox="${half} 0 .5 1" preserveAspectRatio="none" overflow="hidden">${face}<rect width="1" height="1" fill="url(#iso-wsh-${ws.id})"/><rect width="1" height=".04" fill="${lit(ws, ws.stone, light, 1.25)}"/></svg></g>`;
}

/** Keep the base of the original face at its original scale, including doors. */
export function cutWall(face: string, height: number, cap: string): string {
  if (height === FULL) return face;
  const fraction = height / FULL;
  return `<svg width="1" height="1" viewBox="0 ${1 - fraction} 1 ${fraction}" preserveAspectRatio="none" overflow="hidden">${face}</svg>` +
    `<rect width="1" height="${1.8 / height}" fill="${cap}"/>`;
}

/** The art for one wallset, as <defs>: floor tiles, wall faces, doors and block tops at each light level. */
function wallsetDefs(ws: Wallset): string {
  const id = ws.id;
  const out: string[] = [];
  const blocks = blockPainter(ws);
  for (let L = 0; L < LIGHTS.length; L++) {
    const light = LIGHTS[L]!;
    for (let v = 0; v < VARIANTS; v++) {
      const seed = 9001 + v * 131;
      const { base, details } = sectionLayers(ws.style, seed, wallLayout(ws.style, seed + 7));
      out.push(`<g id="iso-f-${id}-${v}-${L}"><rect width="1" height="1" fill="${lit(ws, ws.floorGap, light)}"/>${blocks(floorLayout(ws.style, seed, slabLayout), (b) => (b.mat ? matColour(ws, b.mat) : ws.floor), light, 1, false, 0.012, 0.012)}</g>`);
      for (const [o, shade] of [
        ["x", 0.9],
        ["y", 0.72],
      ] as const) {
        // The wall's top edge, lit from above, is part of the face: one element per wall.
        out.push(`<g id="iso-w-${id}-${v}-${o}-${L}"><rect width="1" height="1" fill="${lit(ws, ws.mortar, light, shade)}"/>${blocks([...base, ...details], (b) => matColour(ws, b.mat), light, shade, true, 0.03, 0.022)}<rect width="1" height="1" fill="url(#iso-wsh-${id})"/><rect width="1" height=".045" fill="${lit(ws, ws.stone, light, 1.25)}"/><rect y=".045" width="1" height=".012" fill="#000" fill-opacity=".3"/></g>`);
      }
    }
    for (const [o, shade] of [
      ["x", 0.9],
      ["y", 0.72],
    ] as const) {
      const wood = lit(ws, ws.wood, light, shade);
      const dark = lit(ws, ws.woodDark, light, shade);
      const iron = lit(ws, ws.iron, light, shade);
      const post = lit(ws, ws.stone, light, shade * 0.85);
      // A shut door: planks in a stone frame, with iron bands. An open one: the frame round a dark way.
      out.push(
        `<g id="iso-d-${id}-${o}-0-${L}"><rect width="1" height="1" fill="${post}"/><rect x=".1" y=".12" width=".8" height=".88" fill="${dark}"/>${[0.12, 0.33, 0.54, 0.75].map((u) => `<rect x="${u.toFixed(2)}" y=".14" width=".19" height=".86" fill="${wood}"/>`).join("")}<rect x=".1" y=".3" width=".8" height=".06" fill="${iron}"/><rect x=".1" y=".74" width=".8" height=".06" fill="${iron}"/><circle cx=".72" cy=".58" r=".04" fill="${iron}"/></g>`,
      );
      out.push(`<g id="iso-d-${id}-${o}-1-${L}"><rect width="1" height=".12" fill="${post}"/><rect width=".1" height="1" fill="${post}"/><rect x=".9" width=".1" height="1" fill="${post}"/><rect x=".1" y=".12" width=".8" height=".88" fill="${lit(ws, ws.fog, 1)}" fill-opacity=".55"/></g>`);
    }
    out.push(`<g id="iso-t-${id}-${L}"><rect width="1" height="1" fill="${lit(ws, ws.mortar, light, 0.62)}"/><rect x=".08" y=".08" width=".84" height=".84" fill="#000" fill-opacity=".14"/><rect width="1" height=".03" fill="#fff" fill-opacity=".14"/><rect width=".03" height="1" fill="#fff" fill-opacity=".1"/></g>`);
  }
  // A wall face darkens toward its foot; the floor in front of a wall lies in its shadow.
  out.push(`<linearGradient id="iso-wsh-${id}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff" stop-opacity=".06"/><stop offset=".35" stop-color="#000" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity=".3"/></linearGradient>`);
  out.push(`<linearGradient id="iso-aog-${id}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#000" stop-opacity=".42"/><stop offset="1" stop-color="#000" stop-opacity="0"/></linearGradient><g id="iso-ao-${id}"><rect width="1" height="1" fill="url(#iso-aog-${id})"/></g>`);
  return out.join("");
}

export interface IsoOptions {
  /** Brightness 0..1 of a square, for torchlight; 1 everywhere by default. */
  light?: (s: Square) => number;
}

export class IsoView {
  readonly svg: SVGSVGElement;
  private ws: Wallset | null = null;
  private field: IsoField = { floor: [] };
  private opts: IsoOptions = {};
  /** Quarter turns clockwise. */
  turn = 0;
  zoom = 1;
  /** The camera's centre, in screen units of the turned frame. */
  private cx = 0;
  private cy = 0;
  private floors: Drawable[] = [];
  /** A field in the open: its roads, water and grass, over the ground and under everyone. */
  private underfoot: Drawable[] = [];
  private seenFloor: Set<string> | null = null;
  private statics: Drawable[] = [];
  private tokens: IsoToken[] = [];
  private marks: IsoMark[] = [];
  private path: Square[] | null = null;
  private label: { square: Square; text: string } | null = null;
  /** The screen box now in the DOM; panning inside it needs no redraw. */
  private drawn: { x0: number; y0: number; x1: number; y1: number } | null = null;
  /** How long the last full draw took, in ms. */
  lastDrawMs = 0;
  onView?: () => void;

  constructor(private host: HTMLElement) {
    const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    svg.setAttribute("class", "iso");
    svg.setAttribute("preserveAspectRatio", "xMidYMid meet");
    svg.innerHTML = `<defs class="iso-defs"></defs><g class="iso-floor"></g><g class="iso-depth"></g><g class="iso-top"></g><g class="iso-markers" pointer-events="none"></g><g class="iso-fx"></g>`;
    host.append(svg);
    this.svg = svg;
    new ResizeObserver(() => {
      // A fit asked for while the view had no size (hidden, or not yet laid out) happens now.
      if (this.pendingFit != null && this.host.getBoundingClientRect().width > 1) this.fit(...this.pendingFit);
      else this.place();
    }).observe(host);
    this.bindPan();
  }

  setWallset(ws: Wallset) {
    if (this.ws?.id === ws.id) return;
    this.ws = ws;
    this.svg.querySelector(".iso-defs")!.innerHTML = wallsetDefs(ws);
    this.svg.style.background = `rgb(${ws.fog.join(",")})`;
    this.rebuild();
  }

  setField(field: IsoField, opts: IsoOptions = {}) {
    const shell = field.shell;
    this.field = shell ? { ...field, walls: [...shell.walls, ...field.walls ?? []],
      blocked: field.blocked?.filter(s => !shell.rim.has(String(s))) } : field;
    this.seenFloor = null;
    this.opts = opts;
    this.rebuild();
  }

  /** The things that change every command: figures, tinted squares, a path and its label. */
  setDynamic(tokens: IsoToken[], marks: IsoMark[] = [], path: Square[] | null = null, label: { square: Square; text: string } | null = null) {
    this.tokens = tokens;
    this.marks = marks;
    this.path = path;
    this.label = label;
    this.drawn = null;
    this.place();
  }

  /**
   * Move figures without redrawing the ground: for animation. The figures' elements are kept, so a
   * figure only costs its markup when that changes; the ground is redrawn only when a figure's
   * place among the walls changes.
   */
  setTokens(tokens: IsoToken[]) {
    this.tokens = tokens;
    const order = this.tokenOrder();
    if (!this.drawn) return this.place();
    if (order !== this.lastOrder) return this.draw(this.drawn);
    for (const t of tokens) this.placeToken(t);
    this.placeMarkers();
  }

  /** Markup over everything (missiles, flashes, numbers), in screen units of the turned frame. */
  setOverlay(markup: string) {
    this.svg.querySelector(".iso-fx")!.innerHTML = markup;
  }

  /** A square's outline on screen, as an SVG path, for effects drawn over the view. */
  squarePath(s: Square | readonly [number, number]): string {
    const [x, y] = rotSquare([s[0], s[1]], this.turn);
    const pts = [project(x, y), project(x + 1, y), project(x + 1, y + 1), project(x, y + 1)];
    return `M${pts.map((p) => p.map((n) => n.toFixed(1)).join(" ")).join(" L")} Z`;
  }

  /** The screen point of a point on the field (square coordinates, fractions allowed; centre at +0.5). */
  screenAt(x: number, y: number): [number, number] {
    const [rx, ry] = rotPoint(x + 0.5, y + 0.5, this.turn);
    return project(rx, ry);
  }

  /** A direction on the field, as a unit vector on screen. */
  screenDir(dx: number, dy: number): [number, number] {
    const [rx, ry] = rotPoint(dx, dy, this.turn);
    const [px, py] = project(rx, ry);
    const len = Math.hypot(px, py) || 1;
    return [px / len, py / len];
  }

  private tokenEls = new Map<string, { markup: string; el: SVGGElement }>();
  private lastOrder = "";

  /** Where each figure falls among the walls, as a string: when it changes, the depth layer is redrawn. */
  private tokenOrder() {
    return this.tokens
      .map((t) => {
        const d = this.tokenDepth(t);
        let lo = 0;
        let hi = this.statics.length;
        while (lo < hi) {
          const mid = (lo + hi) >> 1;
          if (this.statics[mid]!.depth < d) lo = mid + 1;
          else hi = mid;
        }
        return `${t.id}@${lo}`;
      })
      .sort()
      .join(" ");
  }

  private tokenDepth(t: IsoToken) {
    const [rx, ry] = rotPoint(t.square[0] + 0.5, t.square[1] + 0.5, this.turn);
    return rx + ry;
  }

  // Reuse the token transform so walls never obscure the marker and it
  // follows jumps, walking, rotation and zoom without a separate camera.
  private placeMarkers() {
    const layer = this.svg.querySelector(".iso-markers")!;
    let markup = "";
    for (const t of this.tokens) {
      if (!t.marker || t.opacity === 0) continue;
      const transform = this.tokenEls.get(t.id)!.el.getAttribute("transform");
      markup += `<g transform="${transform}">${t.marker}</g>`;
    }
    layer.innerHTML = markup;
  }

  /** The kept element for a figure, made afresh when its markup changes, moved to its place. */
  private placeToken(t: IsoToken): SVGGElement {
    let k = this.tokenEls.get(t.id);
    if (!k || k.markup !== t.markup) {
      const g = document.createElementNS("http://www.w3.org/2000/svg", "g");
      g.innerHTML = t.markup;
      g.setAttribute("data-id", t.id);
      k?.el.replaceWith(g);
      k = { markup: t.markup, el: g };
      this.tokenEls.set(t.id, k);
    }
    k.el.setAttribute("class", `iso-tok ${t.cls ?? ""}`);
    if (t.opacity != null && t.opacity < 1) k.el.setAttribute("opacity", t.opacity.toFixed(2));
    else k.el.removeAttribute("opacity");
    const [sx, sy] = this.screenAt(t.square[0], t.square[1]);
    k.el.setAttribute("transform", `translate(${sx.toFixed(1)} ${(sy - (t.lift ?? 0)).toFixed(1)})`);
    return k.el;
  }

  rotate(by: number) {
    // Keep the square at the centre of the view where it is.
    const centre = this.squareAtScreen(this.cx, this.cy);
    this.turn = (((this.turn + by) % 4) + 4) % 4;
    this.rebuild();
    if (centre) this.centreOn(centre);
  }

  /** Put a square (field coordinates) at the centre of the view. */
  centreOn(s: Square) {
    const [x, y] = rotSquare(s, this.turn);
    [this.cx, this.cy] = project(x + 0.5, y + 0.5);
    this.place();
  }

  private pendingFit: [number, Square[] | undefined] | null = null;

  /** Centre the view on the whole field, or on these squares of it, and zoom so it fits (within limits). */
  fit(maxZoom = 1.4, around?: Square[]) {
    if (this.host.getBoundingClientRect().width <= 1) {
      this.pendingFit = [maxZoom, around];
      return;
    }
    this.pendingFit = null;
    const pts = (around?.length ? around : this.field.floor).map((s) => rotSquare(s, this.turn)).map(([x, y]) => project(x + 0.5, y + 0.5));
    if (!pts.length) return;
    const xs = pts.map((p) => p[0]);
    const ys = pts.map((p) => p[1]);
    const [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
    this.cx = (x0 + x1) / 2;
    this.cy = (y0 + y1) / 2 - FULL / 2;
    const { width, height } = this.size();
    this.zoom = Math.max(0.25, Math.min(maxZoom, width / (x1 - x0 + TW * 2), height / (y1 - y0 + TH * 2 + FULL)));
    this.place();
  }

  pan(dx: number, dy: number) {
    this.cx += dx / this.zoom;
    this.cy += dy / this.zoom;
    this.place();
  }

  zoomBy(f: number) {
    this.zoom = Math.max(0.2, Math.min(3, this.zoom * f));
    this.place();
  }

  /** The square (field coordinates) under a point on the page. */
  squareAt(clientX: number, clientY: number): Square | null {
    const m = this.svg.getScreenCTM();
    if (!m) return null;
    const p = new DOMPoint(clientX, clientY).matrixTransform(m.inverse());
    return this.squareAtScreen(p.x, p.y);
  }

  private squareAtScreen(sx: number, sy: number): Square | null {
    return unproject(sx, sy, this.turn);
  }

  /** Where a square's centre is on screen (in the SVG's units), for effects drawn over the view. */
  screenOf(s: Square): [number, number] {
    const [x, y] = rotSquare(s, this.turn);
    return project(x + 0.5, y + 0.5);
  }

  private size() {
    const r = this.host.getBoundingClientRect();
    return { width: Math.max(1, r.width), height: Math.max(1, r.height) };
  }

  // Building -------------------------------------------------------------------------------------

  /** Work out every floor tile, wall and block once per field, turn or wallset. */
  private rebuild() {
    const ws = this.ws;
    this.drawn = null;
    if (!ws) return;
    const q = this.turn;
    const id = ws.id;
    const ambient = this.opts.light ?? (() => 1);
    const fires = this.field.props?.filter(p=>p.kind==="brazier" || p.kind==="hearth" || p.kind==="campfire") ?? [];
    const light = (s: Square) => {
      let value = ambient(s);
      if (value < 1) for (const p of fires) {
        const distance = Math.hypot(s[0]-p.square[0],s[1]-p.square[1]);
        value = Math.max(value, 1-distance*.15);
      }
      return value;
    };
    const floorSet = new Set<string>();
    const turnedFloor = this.field.floor.map((s) => {
      const t = rotSquare(s, q);
      floorSet.add(k(t[0], t[1]));
      return { s, t };
    });
    // The ground runs on under trees and water: a square nobody can stand on is still ground.
    if (ws.outdoor) for (const p of this.field.props ?? []) if (STANDING_PROPS.has(p.kind) || FLAT_BLOCKED.has(p.kind)) turnedFloor.push({ s: p.square, t: rotSquare(p.square, q) });
    const blockedSet = new Set((this.field.blocked ?? []).map((s) => k(...rotSquare(s, q))));
    const isFloor = (x: number, y: number) => floorSet.has(k(x, y));
    const L = (s: Square) => lightIndex(light(s));
    const variant = (x: number, y: number) => (((x * 73856093) ^ (y * 19349663)) >>> 0) % VARIANTS;

    // A whole 10-foot cell of floor at one light is one tile (its flagstones laid 2 × 2, as in the
    // first-person view); a cell only partly known, or lit unevenly, is drawn square by square.
    const dress = this.field.dress;
    const [ox,oy] = dress?.offset ?? [0,0];
    const byCell = new Map<string, typeof turnedFloor>();
    for (const f of turnedFloor) {
      const c = k(Math.floor((f.s[0] + ox) / 2), Math.floor((f.s[1] + oy) / 2));
      const list = byCell.get(c) ?? [];
      list.push(f);
      byCell.set(c, list);
    }
    this.floors = [];
    const paint = blockPainter(ws);
    for (const [cell, list] of byCell) {
      const lights = list.map((f) => L(f.s));
      const whole = list.length === 4 && lights.every((l) => l === lights[0]);
      const [cx, cy] = cell.split(",").map(Number) as [number, number];
      const cache = new Map<number, string>();
      for (const [i, { s, t }] of list.entries()) {
        const size = whole ? 2 : 1;
        const [x, y] = whole ? (rotPoint(cx * 2 - ox + 1, cy * 2 - oy + 1, q).map((v) => v - 1) as [number, number]) : t;
        const [sx, sy] = project(x, y);
        const a = (TW * size) / 2,
          b = (TH * size) / 2;
        const level = lights[i]!;
        const matrix = `matrix(${a} ${b} ${-a} ${b} ${sx} ${sy}) rotate(${q * 90} .5 .5)`;
        let markup = "";
        this.floors.push({
          depth: x + y,
          sx,
          sy: sy + b,
          get markup() {
            if (markup) return markup;
            // Keep the pattern aligned with the five-foot grid, even on a partial cell.
            const tile = `<use href="#iso-f-${id}-${variant(cx, cy)}-${level}"/>`;
            if (!dress && whole) return (markup = `<g transform="${matrix}">${tile}</g>`);
            let base = dress ? cache.get(level) : tile;
            if (!base) {
              const light = LIGHTS[level]!;
              base =
                `<rect width="1" height="1" fill="${lit(ws, ws.floorGap, light)}"/>` +
                paint(floorLayout(ws.style, hash(cell), slabLayout), (b) => (b.mat ? matColour(ws, b.mat) : ws.floor), light, 1, false, 0.012, 0.012);
              cache.set(level, base);
            }
            // Partial visibility, standing props and mixed light split a cell.
            // Crop the correct quarter instead of shrinking a whole cell into it.
            const box = whole ? "0 0 1 1" : `${((s[0] + ox) & 1) / 2} ${((s[1] + oy) & 1) / 2} .5 .5`;
            return (markup = `<g transform="${matrix}"><svg width="1" height="1" viewBox="${box}" overflow="hidden">${base}</svg></g>`);
          },
        });
        if (whole) break;
      }
    }

    // Every wall once: by its turned edge.
    const walls = new Map<string, { e: EdgeRef; s: Square; side: Side; door?: boolean; open?: boolean }>();
    for (const w of this.field.walls ?? []) {
      const e = turnEdge(w.square, w.side, q);
      walls.set(`${e.x},${e.y}${e.axis}`, { e, s: w.square, side: w.side });
    }
    for (const d of this.field.doors ?? []) {
      const e = turnEdge(d.square, d.side, q);
      walls.set(`${e.x},${e.y}${e.axis}`, { e, s: d.square, side: d.side, door: true, open: d.open });
    }
    const statics: Drawable[] = [];
    for (const { e, s, side, door, open } of walls.values()) {
      const back: [number, number] = e.axis === "n" ? [e.x, e.y - 1] : [e.x - 1, e.y];
      const frontFloor = isFloor(e.x, e.y) || blockedSet.has(k(e.x, e.y));
      const backFloor = isFloor(...back);
      // A room's far wall faces the viewer: full height. Its near wall would hide the room: cut away.
      const h = frontFloor && !backFloor ? FULL : backFloor && !frontFloor ? LOW : frontFloor && backFloor ? MID : LOW;
      const [x0, y0] = project(e.x, e.y);
      const [x1, y1] = e.axis === "n" ? project(e.x + 1, e.y) : project(e.x, e.y + 1);
      const o = e.axis === "n" ? "x" : "y";
      const original = turnEdge(s, side, 0);
      const ref = door ? `iso-d-${id}-${o}-${open ? 1 : 0}-${L(s)}` : `iso-w-${id}-${variant(original.x, original.y)}-${o}-${L(s)}`;
      // Unit square → the wall's face: u along the edge, v down from its top.
      const matrix = `matrix(${x1 - x0} ${y1 - y0} 0 ${h} ${x0} ${y0 - h})`;
      let face = "";
      if (frontFloor && h > LOW) {
        // u along the wall, v a little way out into the room.
        const [ix, iy] = e.axis === "n" ? project(e.x, e.y + 0.45) : project(e.x + 0.45, e.y);
        this.floors.push({
          depth: e.x + e.y + 0.01,
          sx: (x0 + x1) / 2,
          sy: (y0 + y1) / 2,
          markup: `<use href="#iso-ao-${id}" transform="matrix(${x1 - x0} ${y1 - y0} ${ix - x0} ${iy - y0} ${x0} ${y0})"/>`,
        });
      }
      statics.push({
        depth: e.x + e.y + 0.5,
        sx: (x0 + x1) / 2,
        sy: (y0 + y1) / 2,
        get markup() {
          // Only build dressed walls once they enter the camera, then retain until the field changes.
          if (face) return face;
          const light = LIGHTS[L(s)]!;
          const art = dress ? wallSlice(ws, dress, s, side, q, light, o === "x" ? 1 : 0.84, door ? !!open : undefined) : `<use href="#${ref}"/>`;
          return (face = `<g transform="${matrix}">${cutWall(art, h, lit(ws, ws.stone, light, 1.25))}</g>`);
        },
      });
    }
    // Fixtures, on far walls only (a near wall is cut away): the first-person view's art, mapped onto
    // the 10-foot face with u along it, left to right as seen from the cell, and v up it.
    for (const fx of this.field.fixtures ?? []) {
      const fixture = fixtureOf(fx.id);
      if (!fixture) continue;
      const [cx, cy] = [fx.cell[0] * 2, fx.cell[1] * 2];
      const sq: Square = fx.side === "north" || fx.side === "west" ? [cx, cy] : [cx + 1, cy + 1];
      const e = turnEdge(sq, fx.side, q);
      const back: [number, number] = e.axis === "n" ? [e.x, e.y - 1] : [e.x - 1, e.y];
      if ((!isFloor(e.x, e.y) && !blockedSet.has(k(e.x,e.y))) || isFloor(...back)) continue;
      const ends: Record<Side, [[number, number], [number, number]]> = {
        north: [[cx, cy], [cx + 2, cy]],
        east: [[cx + 2, cy], [cx + 2, cy + 2]],
        south: [[cx + 2, cy + 2], [cx, cy + 2]],
        west: [[cx, cy + 2], [cx, cy]],
      };
      const [a, b] = ends[fx.side].map(([x, y]) => project(...rotPoint(x, y, q)));
      const Li = LIGHTS[L(sq)]!;
      const shade = e.axis === "n" ? 1 : 0.84;
      let m = "";
      for (const part of (fx.on && fixture.on) || fixture.parts) {
        const pts = part.poly.map(([u, v, out = 0]) => {
          const x = a![0] + (b![0] - a![0]) * u;
          const y = a![1] + (b![1] - a![1]) * u - FULL * v + out * 6;
          return `${x.toFixed(1)},${y.toFixed(1)}`;
        });
        const c = lit(ws, tone(matColour(ws, part.mat), part.tone ?? 0, part.mat === "stone" ? 0.18 : 0.12), Li * (part.light ?? 1), shade);
        m += part.alpha !== undefined ? `<polygon points="${pts.join(" ")}" fill="${c}" fill-opacity="${part.alpha}"/>` : `<polygon points="${pts.join(" ")}" fill="${c}" stroke="${c}" stroke-width="0.4" stroke-linejoin="round"/>`;
      }
      // After both squares' walls along the side.
      statics.push({ depth: e.x + e.y + 1.6, sx: (a![0] + b![0]) / 2, sy: (a![1] + b![1]) / 2, markup: `<g class="iso-fixture">${m}</g>` });
    }
    // Standing props, on their blocked squares instead of rock.
    const standing = new Map<string, string>();
    for (const p of this.field.props ?? []) if (STANDING_PROPS.has(p.kind)) standing.set(k(...rotSquare(p.square, q)), p.kind);
    for (const p of this.field.props ?? []) {
      if (!STANDING_PROPS.has(p.kind)) continue;
      const [x, y] = rotSquare(p.square, q);
      const same = (dx: number, dy: number) => standing.get(k(x + dx, y + dy)) === p.kind;
      const markup = OUTDOOR_STANDING.has(p.kind) ? outdoorStanding(p.kind, p.square, x, y, ws, LIGHTS[L(p.square)]!, same) : propMarkup(p.kind, p.room, x, y, ws, LIGHTS[L(p.square)]!, same);
      const [sx, sy] = project(x + 0.5, y + 0.5);
      statics.push({ depth: x + y + 1, sx, sy, markup });
    }
    // Roads, water and what grows underfoot. The way along a road or a bank follows its neighbours.
    this.underfoot = [];
    const lies = new Map<string, string>();
    for (const p of this.field.props ?? []) if (OUTDOOR_FLOOR.has(p.kind)) lies.set(k(...rotSquare(p.square, q)), p.kind);
    const flat = new Set<string>();
    for (const p of this.field.props ?? []) {
      if (!OUTDOOR_FLOOR.has(p.kind)) continue;
      const [x, y] = rotSquare(p.square, q);
      if (FLAT_BLOCKED.has(p.kind)) flat.add(k(x, y));
      const same = (dx: number, dy: number) => (lies.get(k(x + dx, y + dy)) ?? "") === p.kind || (p.kind === "shallows" && lies.get(k(x + dx, y + dy)) === "water");
      const [sx, sy] = project(x + 0.5, y + 0.5);
      this.underfoot.push({ depth: x + y, sx, sy, markup: outdoorFloor(p.kind, p.square, x, y, ws, LIGHTS[L(p.square)]!, same, q) });
    }
    this.underfoot.sort((a, b) => a.depth - b.depth);
    // Solid rock: its two faces toward the viewer and its top, low unless a room lies in front of it.
    for (const b of this.field.blocked ?? []) {
      const [x, y] = rotSquare(b, q);
      if (standing.has(k(x, y)) || flat.has(k(x, y))) continue;
      const front = isFloor(x + 1, y) || isFloor(x, y + 1);
      const h = front ? FULL : LOW;
      const Lb = L(b);
      const [ax, ay] = project(x, y + 1);
      const [bx, by] = project(x + 1, y + 1);
      const [cx, cy] = project(x + 1, y);
      const [tx, ty] = project(x, y);
      let m = "";
      if (!blockedSet.has(k(x, y + 1))) m += `<g transform="matrix(${bx - ax} ${by - ay} 0 ${h} ${ax} ${ay - h})">${cutWall(`<use href="#iso-w-${id}-${variant(...b)}-x-${Lb}"/>`, h, lit(ws, ws.stone, LIGHTS[Lb]!, 1.25))}</g>`;
      if (!blockedSet.has(k(x + 1, y))) m += `<g transform="matrix(${bx - cx} ${by - cy} 0 ${h} ${cx} ${cy - h})">${cutWall(`<use href="#iso-w-${id}-${variant(...b)}-y-${Lb}"/>`, h, lit(ws, ws.stone, LIGHTS[Lb]!, 1.25))}</g>`;
      m += `<use href="#iso-t-${id}-${Lb}" transform="matrix(${TW / 2} ${TH / 2} ${-TW / 2} ${TH / 2} ${tx} ${ty - h})"/>`;
      statics.push({ depth: x + y + 1, sx: (tx + bx) / 2, sy: (ty + by) / 2, markup: m });
    }
    this.statics = statics.sort((a, b) => a.depth - b.depth);
    this.floors.sort((a, b) => a.depth - b.depth);
  }

  // Drawing --------------------------------------------------------------------------------------

  /** Set the viewBox from the camera, and redraw if the view has left the drawn box. */
  private place() {
    const { width, height } = this.size();
    const w = width / this.zoom;
    const h = height / this.zoom;
    const x0 = this.cx - w / 2;
    const y0 = this.cy - h / 2;
    this.svg.setAttribute("viewBox", `${x0.toFixed(1)} ${y0.toFixed(1)} ${w.toFixed(1)} ${h.toFixed(1)}`);
    const d = this.drawn;
    // Redraw when the view leaves the drawn box, or has zoomed in so far that most of the box is waste.
    const waste = d ? ((d.x1 - d.x0) * (d.y1 - d.y0)) / (w * h) > 8 : false;
    if (!d || waste || x0 < d.x0 || y0 < d.y0 || x0 + w > d.x1 || y0 + h > d.y1) this.draw({ x0: x0 - w * 0.4, y0: y0 - h * 0.4, x1: x0 + w * 1.4, y1: y0 + h * 1.4 });
    this.onView?.();
  }

  private draw(box: { x0: number; y0: number; x1: number; y1: number }) {
    const t0 = performance.now();
    this.drawn = box;
    const q = this.turn;
    const pad = TW;
    const inBox = (sx: number, sy: number) => sx > box.x0 - pad && sx < box.x1 + pad && sy > box.y0 - pad && sy < box.y1 + pad;
    const diamond = (s: Square, inset = 0) => {
      const [x, y] = rotSquare(s, q);
      const a = inset;
      const pts = [project(x + a, y + a), project(x + 1 - a, y + a), project(x + 1 - a, y + 1 - a), project(x + a, y + 1 - a)];
      return pts.map((p) => p.map((n) => n.toFixed(1)).join(",")).join(" ");
    };

    // The floor layer: tiles, effects, exits and the caller's marks.
    let floor = "";
    for (const f of this.floors) if (inBox(f.sx, f.sy)) floor += f.markup;
    for (const f of this.underfoot) if (inBox(f.sx, f.sy)) floor += f.markup;
    // A single stroke path preserves the 5-foot grid over wide flagstones.
    if (this.field.shell || this.opts.light) {
      let grid = "";
      for (const s of this.field.floor) {
        const [sx,sy] = this.screenOf(s);
        if (inBox(sx,sy)) grid += "M"+diamond(s).replaceAll(" ","L")+"Z";
      }
      floor += `<path d="${grid}" fill="none" stroke="#101921" stroke-opacity=".52" stroke-width="1.25" pointer-events="none"/>`;
    }
    // Effects lie on the floor; their flames go on top of every effect square, so none is covered.
    let flames = "";
    for (const fx of this.field.effects ?? [])
      for (const s of fx.squares) {
        const e = effectMarkup(fx.kind, s, q, diamond(s));
        floor += e.under;
        flames += e.over;
      }
    floor += flames;
    // Rubble, chains, bones and dropped items lie on the floor.
    for (const p of this.field.props ?? []) {
      if (STANDING_PROPS.has(p.kind) || OUTDOOR_FLOOR.has(p.kind)) continue;
      const [x, y] = rotSquare(p.square, q);
      if (p.kind === "rubble" && p.room === "rimefang:1:rimefang-lair") {
        for (let i=0;i<5;i++) {
          const [cx,cy]=project(x+.17+(i%3)*.29,y+.23+(i%2)*.34);
          floor += `<ellipse cx="${cx}" cy="${cy}" rx="4" ry="2" fill="#efb548" stroke="#714225"/>`;
        }
      } else floor += floorPropMarkup(p.kind, x, y, p.count);
    }
    // Stairs and the like, on cells the party has seen.
    const seenFloor = this.seenFloor ?? (this.seenFloor = new Set(this.field.floor.map((s) => k(s[0], s[1]))));
    for (const f of this.field.features ?? []) if (seenFloor.has(k(f.cell[0] * 2, f.cell[1] * 2))) floor += featureMarkup(f.kind, f.cell, q);
    for (const x of this.field.exits ?? []) {
      const [ox, oy] = sideOff[x.side];
      const [dx, dy] = rotVec(ox, oy, q);
      const [cx, cy] = this.screenOf(x.square);
      const [px, py] = project(dx * 0.42, dy * 0.42);
      const [ux, uy] = project(dx * 0.18, dy * 0.18);
      const [nx, ny] = project(-dy * 0.16, dx * 0.16);
      const tip = [cx + px + ux, cy + py + uy];
      floor += `<polygon class="iso-exit" points="${tip.join(",")} ${cx + px + nx},${cy + py + ny} ${cx + px - nx},${cy + py - ny}"/>`;
    }
    for (const m of this.marks) floor += `<polygon class="iso-mark ${m.cls}" points="${diamond(m.square, 0.06)}"/>`;

    // The depth layer: walls and rock merged with the figures, back to front. The figures' kept
    // elements go into slots left for them, so their art isn't parsed again.
    const toks = this.tokens.map((t) => ({ t, depth: this.tokenDepth(t) })).sort((a, b) => a.depth - b.depth);
    let depth = "";
    let i = 0;
    const slot = () => `<g class="iso-slot" data-slot="${i++}"/>`;
    for (const s of this.statics) {
      while (i < toks.length && toks[i]!.depth < s.depth) depth += slot();
      if (inBox(s.sx, s.sy)) depth += s.markup;
    }
    while (i < toks.length) depth += slot();

    // On top: the path and its label.
    let top = "";
    if (this.path && this.path.length > 1) top += `<polyline class="iso-path" points="${this.path.map((s) => this.screenOf(s).map((n) => n.toFixed(1)).join(",")).join(" ")}"/>`;
    if (this.label) {
      const [lx, ly] = this.screenOf(this.label.square);
      top += `<text class="iso-label" x="${lx}" y="${ly + 5}">${this.label.text}</text>`;
    }
    this.svg.querySelector(".iso-floor")!.innerHTML = floor;
    const layer = this.svg.querySelector(".iso-depth")!;
    for (const k of this.tokenEls.values()) k.el.remove();
    layer.innerHTML = depth;
    for (const el of [...layer.querySelectorAll(".iso-slot")]) el.replaceWith(this.placeToken(toks[Number(el.getAttribute("data-slot"))]!.t));
    const live = new Set(this.tokens.map((t) => t.id));
    for (const id of [...this.tokenEls.keys()]) if (!live.has(id)) this.tokenEls.delete(id);
    this.placeMarkers();
    this.lastOrder = this.tokenOrder();
    this.svg.querySelector(".iso-top")!.innerHTML = top;
    this.lastDrawMs = performance.now() - t0;
  }

  // Input ----------------------------------------------------------------------------------------

  /** True while a drag is panning: the click that ends it is not a click on a square. */
  dragged = false;

  private bindPan() {
    let start: { x: number; y: number; id: number } | null = null;
    this.svg.addEventListener("pointerdown", (e) => {
      if (e.button !== 0 && e.button !== 1) return;
      start = { x: e.clientX, y: e.clientY, id: e.pointerId };
      this.dragged = false;
    });
    window.addEventListener("pointermove", (e) => {
      if (!start || e.pointerId !== start.id) return;
      const dx = e.clientX - start.x;
      const dy = e.clientY - start.y;
      if (!this.dragged && Math.hypot(dx, dy) < 6) return;
      this.dragged = true;
      start = { ...start, x: e.clientX, y: e.clientY };
      this.pan(-dx, -dy);
    });
    window.addEventListener("pointerup", () => {
      start = null;
      // Leave `dragged` set for the click that follows; the next pointerdown clears it.
    });
    this.svg.addEventListener(
      "wheel",
      (e) => {
        e.preventDefault();
        this.zoomBy(e.deltaY < 0 ? 1.12 : 1 / 1.12);
      },
      { passive: false },
    );
  }
}
