// The country seen from the side, for a meeting in the open: sky, far hills and the ground running away
// from the party, with a place on it for every distance (WILDERNESS-PLAN W2).
import type { Terrain } from "../engine/bxapi";
import { skyAt, skyRect } from "../art/backdrops";
import { f1, hash, mix, shade } from "../art/paint";
import { GROUND, growth } from "./draw";
import type { Point } from "./geometry";

export const FAR = 720;

/** What grows beside the party. Fields, hills and peaks are drawn for a map: seen from the side, they'd be toys. */
const NEAR: Partial<Record<Terrain, Terrain>> = { settled: "clear", hills: "grassland", mountains: "barren" };

/** Where something this many feet from the party stands, and its size there: far things are small and high. */
export function placeAt(feet: number, w: number, h: number): { x: number; y: number; size: number } {
  const t = Math.sqrt(Math.min(FAR, Math.max(0, feet)) / FAR);
  const big = Math.min(110, h * 0.24, w * 0.2);
  return { x: w * (0.2 + 0.64 * t), y: h * (0.88 - 0.36 * t), size: big * (1 - 0.66 * t) };
}

/** The far line of the land: broken for mountains, rolling for the rest. */
function ridge(terrain: Terrain, w: number, y: number, tall: number, seed: number): string {
  const sharp = terrain === "mountains";
  const n = sharp ? 9 : 6;
  let d = `M0 ${f1(y + 40)}V${f1(y)}`;
  for (let i = 0; i < n; i++) {
    const x1 = ((i + 1) * w) / n;
    const up = y - tall * (0.35 + ((hash(`${seed}:${i}`) % 100) / 100) * 0.65);
    d += sharp ? `L${f1(x1 - w / n / 2)} ${f1(up)}L${f1(x1)} ${f1(y - tall * 0.2)}` : `Q${f1(x1 - w / n / 2)} ${f1(up - tall * 0.4)} ${f1(x1)} ${f1(y - tall * 0.15)}`;
  }
  return `${d}V${f1(y + 40)}Z`;
}

/** The sea, for a meeting off the bow, with the party's own deck under it. `over` darkens it after sunset. */
function drawSea(sky: ReturnType<typeof skyAt>, w: number, h: number, marks: string, over: string): string {
  const line = h * 0.44;
  const g = GROUND.water;
  let waves = "";
  for (let i = 0; i < 46; i++) {
    const n = hash(`wave:${i}`);
    const t = ((n % 1000) / 1000) ** 1.5;
    const [x, y, k] = [(((n >>> 10) % 1000) / 1000) * w, line + 5 + (h - line) * t, 0.4 + 1.7 * t];
    waves += `<path d="M${f1(x)} ${f1(y)}q${f1(9 * k)} ${f1(-5 * k)} ${f1(18 * k)} 0t${f1(18 * k)} 0" fill="none" stroke="#dcecf2" stroke-opacity="${(0.2 + 0.35 * t).toFixed(2)}" stroke-width="${f1(0.8 + t)}"/>`;
  }
  const p = placeAt(0, w, h);
  const s = p.size;
  const [x0, x1, y] = [p.x - s * 1.9, p.x + s * 1.25, p.y];
  const deck =
    `<path d="M${f1(x0)} ${f1(y - s * 0.28)}L${f1(x1 - s * 0.2)} ${f1(y - s * 0.28)}Q${f1(x1 + s * 0.15)} ${f1(y - s * 0.05)} ${f1(x1 - s * 0.1)} ${f1(y + s * 0.3)}H${f1(x0)}Z" fill="#a67d50" stroke="#2a1c12" stroke-width="2"/>` +
    [0, 1, 2, 3].map((i) => `<path d="M${f1(x0)} ${f1(y - s * 0.16 + i * s * 0.12)}H${f1(x1 - s * 0.12)}" stroke="#5b3f28" stroke-width="1.2" opacity=".7"/>`).join("") +
    `<path d="M${f1(x0)} ${f1(y + s * 0.3)}H${f1(x1 - s * 0.1)}L${f1(x1 - s * 0.5)} ${f1(h + 10)}H${f1(x0)}Z" fill="#70472b" stroke="#2a1c12" stroke-width="2"/><path d="M${f1(x0)} ${f1(y + s * 0.3)}H${f1(x1 - s * 0.1)}" stroke="#d6a866" stroke-width="5"/>`;
  return (
    skyRect("lr-sky", sky, w, Math.ceil(line + 20)) +
    `<defs><linearGradient id="lr-ground" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${mix(g, sky.horizon, 0.35)}"/><stop offset="1" stop-color="${shade(g, -0.4)}"/></linearGradient></defs><rect y="${f1(line)}" width="${w}" height="${f1(h - line)}" fill="url(#lr-ground)"/>` +
    `${waves}${marks}${deck}${over}`
  );
}

/** The ship somebody came in, under their feet: as wide as `wide`, at the size of a token. */
export const theirHull = (wide: number) =>
  `<path d="M${f1(-wide / 2 - 26)} -58V-4M${f1(-wide / 2 - 26)} -56q26 6 22 34q-12 -4 -22 0Z" fill="#c9bfa4" stroke="#2a1c12" stroke-width="2"/><path d="M${f1(-wide / 2 - 44)} -8H${f1(wide / 2 + 14)}L${f1(wide / 2)} 18H${f1(-wide / 2 - 30)}Z" fill="#5b3a2a" stroke="#1b1a22" stroke-width="2" stroke-linejoin="round"/><path d="M${f1(-wide / 2 - 40)} -2H${f1(wide / 2 + 10)}" stroke="#a67d50" stroke-width="2.4"/>`;

/** The empty field, `w` × `h`. */
export function drawField(terrain: Terrain, hour: number, w: number, h: number): string {
  const g = GROUND[terrain];
  const sky = skyAt(hour);
  const dark = hour < 6 || hour >= 19.5 ? 0.62 : hour < 7 || hour >= 18 ? 0.25 : 0;
  const line = h * 0.44;
  const high = terrain === "mountains" ? h * 0.2 : terrain === "hills" || terrain === "barren" ? h * 0.1 : h * 0.045;
  const things: { y: number; art: string }[] = [];
  // The hex map's own trees, tufts and stones, kept off the ground the two sides cross.
  for (let i = 0; i < 14; i++)
    for (const b of growth({ at: `field${i}`, terrain: NEAR[terrain] ?? terrain, routes: [], shore: [], name: "", description: "", town_id: null, town_name: "" }, 0).slice(0, 3)) {
      const n = hash(`${terrain}:${i}:${f1(b.x)}`);
      const t = ((n % 1000) / 1000) ** 1.4;
      const y = line + 6 + (h - line) * t;
      const x = (((n >>> 10) % 1000) / 1000) * w;
      const path = placeAt(FAR * Math.min(1, Math.max(0, (0.88 - y / h) / 0.36)) ** 2, w, h);
      const k = 0.55 + 1.5 * t;
      if (Math.abs(x - path.x) < path.size * 1.3 + 14 * k) continue;
      things.push({ y, art: `<g transform="translate(${f1(x)} ${f1(y)}) scale(${k.toFixed(2)})">${b.art}</g>` });
    }
  things.sort((a, b) => a.y - b.y);
  const from: Point = [placeAt(0, w, h).x, placeAt(0, w, h).y];
  const marks = [120, 240, 480].map((feet) => {
    const p = placeAt(feet, w, h);
    return `<g class="lr-mark"><ellipse cx="${f1(p.x)}" cy="${f1(p.y)}" rx="${f1(p.size * 0.6)}" ry="${f1(p.size * 0.1)}"/><text x="${f1(p.x)}" y="${f1(p.y + 14)}">${feet}′</text></g>`;
  });
  if (terrain === "water") return drawSea(sky, w, h, marks.join(""), dark ? `<rect width="${w}" height="${h}" fill="#0a1030" opacity="${dark}"/>` : "");
  const end = placeAt(FAR, w, h);
  return (
    skyRect("lr-sky", sky, w, Math.ceil(line + 20)) +
    `<path d="${ridge(terrain, w, line + 4, high, 1)}" fill="${mix(shade(g, -0.15), sky.horizon, 0.55)}"/><path d="${ridge(terrain, w, line + 8, high * 0.55, 2)}" fill="${mix(shade(g, -0.2), sky.horizon, 0.25)}"/>` +
    `<defs><linearGradient id="lr-ground" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${mix(g, sky.horizon, 0.25)}"/><stop offset="1" stop-color="${shade(g, -0.18)}"/></linearGradient></defs><rect y="${f1(line)}" width="${w}" height="${f1(h - line)}" fill="url(#lr-ground)"/>` +
    `<path class="lr-line" d="M${f1(from[0])} ${f1(from[1])}L${f1(end.x)} ${f1(end.y)}"/>${things.map((t) => t.art).join("")}${marks.join("")}` +
    (dark ? `<rect width="${w}" height="${h}" fill="#0a1030" opacity="${dark}"/>` : "")
  );
}
