// The hex map as SVG, drawn only from the player's view: the chart, and where the party believes it is.
// Nothing here may be given the referee's view, or anything keyed by a true address, because a lost party
// could read its real position off the map.
import type { ChartView, HexDirection, HexView, Terrain, TravelView } from "../engine/bxapi";
import { mapMark } from "../art/map-marks";
import { monsterIcon } from "../art/monsters";
import { esc, f1, hash, mix, shade, shadeFills } from "../art/paint";
import type { Danger } from "../module/settlement";
import type { WorldDressing } from "../module/sidecar";
import { HEX_DIRS, type Point, R, TALL, centre, neighbour, opposite, side, sideMiddle } from "./geometry";

export const TERRAIN_NAME: Record<Terrain, string> = {
  clear: "Open country",
  grassland: "Grassland",
  settled: "Farmland",
  city: "City streets",
  forest: "Forest",
  hills: "Hills",
  barren: "Barrens",
  desert: "Desert",
  jungle: "Jungle",
  swamp: "Swamp",
  mountains: "Mountains",
  water: "Water",
};

export const GROUND: Record<Terrain, string> = {
  clear: "#a9b26c",
  grassland: "#93a95a",
  settled: "#b9b064",
  city: "#b3a58c",
  forest: "#6b8a52",
  hills: "#a59a63",
  barren: "#a08d75",
  desert: "#dcbf83",
  jungle: "#4f8050",
  swamp: "#76825a",
  mountains: "#938c84",
  water: "#4d87a8",
};

/** A stable stream of numbers from 0 to 1, so a hex looks the same each time it's drawn. */
function dice(seed: string) {
  let n = hash(seed) || 1;
  return () => {
    n ^= n << 13;
    n ^= n >>> 17;
    n ^= n << 5;
    return (n >>> 0) / 4294967296;
  };
}

const pt = ([x, y]: Point) => `${f1(x)} ${f1(y)}`;
const add = (a: Point, b: Point): Point => [a[0] + b[0], a[1] + b[1]];

/**
 * One side of a hex as a wandering line, clockwise, without its first point. Both hexes beside it get the same
 * line, so terrains meet in a natural border with no gap.
 */
function border(at: string, dir: HexDirection, width: number, height: number): string {
  const c = centre(at);
  const [a, b] = side(dir).map((q) => add(c, q)) as [Point, Point];
  const beyond = neighbour(at, dir, width, height);
  const mine = !beyond || at < beyond;
  const [from, to] = mine ? [a, b] : [b, a];
  const roll = dice(mine ? `${at}${dir}` : `${beyond}${opposite(dir)}`);
  const [nx, ny] = [(to[1] - from[1]) / R, -(to[0] - from[0]) / R];
  const bends = [0.28, 0.55, 0.8].map((t): Point => {
    const off = (roll() - 0.5) * 9;
    return [from[0] + (to[0] - from[0]) * t + nx * off, from[1] + (to[1] - from[1]) * t + ny * off];
  });
  if (!mine) bends.reverse();
  return [...bends, b].map((q) => `L${pt(q)}`).join("");
}

function outline(at: string, width: number, height: number): string {
  const start = add(centre(at), side("north")[0]);
  return `M${pt(start)}${HEX_DIRS.map((d) => border(at, d, width, height)).join("")}Z`;
}

/** The hex's true shape, for the grid and for pointing at. */
export function hexPath(at: string, inset = 0): string {
  const c = centre(at);
  const k = 1 - inset / R;
  return `M${HEX_DIRS.map((d) => side(d)[0])
    .map(([x, y]) => pt([c[0] + x * k, c[1] + y * k]))
    .join("L")}Z`;
}

// What grows and stands on each terrain --------------------------------------------------------------

const INK = "#2a2a26";
const stroke = (d: string, c: string, w: number) => `<path d="${d}" fill="none" stroke="${c}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round"/>`;
const inked = (d: string, fill: string, w = 0.9) => `<path d="${d}" fill="${fill}" stroke="${INK}" stroke-width="${w}" stroke-linejoin="round"/>`;

function tree(kind: number, c: string): string {
  const shadow = '<ellipse cx="2" cy="0" rx="7" ry="1.7" fill="#172f2c" opacity=".34"/>';
  return shadow + (kind < 0.55
    ? `${stroke("M0 0v-4", "#4a3524", 2)}${inked("M0 -19L6 -9H3.6L8 -2.500H-8L-3.6 -9H-6Z", c)}${stroke("M-1 -15l-3 5M-2 -8l-3 4M0 -8l-1 2", shade(c, 0.28), 1)}`
    : `${stroke("M0 0v-5", "#4a3524", 2)}${inked("M-7 -7a5 5 0 0 1 2 -8a6 6 0 0 1 11 1a4.5 4.5 0 0 1 1 8Q0 -3 -7 -7Z", c)}${stroke("M-4 -11q1 -3 4 -3", shade(c, 0.3), 1.2)}`);
}

type Bit = { x: number; y: number; art: string };

/** Scatter `n` things over the hex, clear of its middle when something stands there. */
function scatter(roll: () => number, n: number, clear: number, art: (i: number) => string, reach = 0.78): Bit[] {
  const out: Bit[] = [];
  for (let i = 0; i < n * 5 && out.length < n; i++) {
    const a = roll() * Math.PI * 2;
    const r = Math.sqrt(roll()) * (TALL / 2) * reach;
    const [x, y] = [Math.cos(a) * r, Math.sin(a) * r];
    if (Math.hypot(x, (y + 6) * 1.1) < clear || out.some((b) => Math.hypot(b.x - x, b.y - y) < 8.5)) continue;
    out.push({ x, y, art: art(out.length) });
  }
  return out;
}

export function growth(h: HexView, clear: number): Bit[] {
  const roll = dice(`${h.at}:${h.terrain}`);
  const g = GROUND[h.terrain];
  switch (h.terrain) {
    case "clear":
    case "grassland":
      return scatter(roll, h.terrain === "clear" ? 6 : 10, clear, () => (roll() < 0.12 ? tree(0.9, "#5f8447") : stroke(`M-3 0q0 -4 -2 -6M0 0v-7M3 0q0 -4 2 -6`, shade(g, -0.3), 1.1)));
    case "settled":
      return [
        ...scatter(
          roll,
          4,
          clear + 4,
          () => {
            const c = ["#c9b34f", "#8fa650", "#a97f4a", "#d3c578"][Math.floor(roll() * 4)]!;
            return `<g transform="rotate(${f1(roll() * 30 - 15)})">${inked("M-11 -6h22v12h-22Z", c, 0.7)}${stroke("M-7 -5v10M-2 -5v10M3 -5v10M8 -5v10", shade(c, -0.22), 0.9)}</g>`;
          },
          0.66,
        ),
        ...scatter(roll, 2, clear, () => tree(0.9, "#66874a")),
      ];
    case "city":
      return scatter(roll, 12, clear, () => `${inked("M-5 0v-6h10v6Z", "#dccba6")}${inked("M-6 -6L0 -11L6 -6Z", roll() < 0.5 ? "#a8492f" : "#4f6272")}`);
    case "forest":
      return scatter(roll, 17, clear, () => tree(roll(), mix("#41683f", "#5f8447", roll())), 0.86);
    case "jungle":
      return scatter(
        roll,
        18,
        clear,
        () =>
          roll() < 0.35
            ? `${stroke("M0 0q-2 -8 1 -14", "#6d5233", 2)}${stroke("M1 -14q-8 -3 -10 4M1 -14q8 -3 10 4M1 -14q-4 -6 -9 -4M1 -14q5 -6 9 -3", "#2f6a3c", 2.4)}`
            : tree(0.9, mix("#2f6a3c", "#4d8c46", roll())),
        0.86,
      );
    case "hills":
      return scatter(
        roll,
        7,
        clear,
        () => {
          const w = 11 + roll() * 6;
          return `${inked(`M${f1(-w)} 2Q${f1(-w * 0.45)} ${f1(-w)} 0 ${f1(-w)}Q${f1(w * 0.5)} ${f1(-w)} ${f1(w)} 2Z`, mix("#97935a", "#b0a468", roll()))}${stroke(`M${f1(w * 0.3)} ${f1(-w * 0.7)}q3 3 4 7m-3 -3l2 4m-4 -2l1 2`, "#6f6a41", 1.1)}`;
        },
        0.7,
      );
    case "mountains":
      return scatter(
        roll,
        6,
        clear,
        () => {
          const w = 12 + roll() * 6;
          const t = w * 1.75;
          return `${inked(`M${f1(-w)} 3L${f1(-w * 0.3)} ${f1(-t * 0.72)}L0 ${f1(-t)}L${f1(w * 0.42)} ${f1(-t * 0.6)}L${f1(w)} 3Z`, "#8b8580", 1.1)}<path d="M0 ${f1(-t)}L${f1(w * 0.42)} ${f1(-t * 0.6)}L${f1(w)} 3H${f1(w * 0.2)}L${f1(-w * 0.05)} ${f1(-t * 0.45)}Z" fill="#5f5b60"/>${inked(`M${f1(-w * 0.25)} ${f1(-t * 0.77)}L0 ${f1(-t)}L${f1(w * 0.3)} ${f1(-t * 0.72)}L${f1(w * 0.1)} ${f1(-t * 0.64)}L${f1(-w * 0.05)} ${f1(-t * 0.74)}Z`, "#f1f3f5", 0.6)}`;
        },
        0.66,
      );
    case "barren":
      return scatter(roll, 9, clear, () => (roll() < 0.6 ? inked("M-5 1L-3 -4L2 -5L5 1Z", "#87786a") : stroke("M0 0l-1 -7M-1 -4l-4 -3M-1 -5l3 -4", "#5a4a3b", 1.4)));
    case "desert":
      return scatter(roll, 8, clear, () => (roll() < 0.2 ? `${stroke("M0 1v-12M0 -4h-4v-4M0 -6h4v-3", "#5f8447", 2.6)}` : stroke("M-10 0Q-3 -6 2 -1Q6 -4 11 0", "#b8955a", 1.4)));
    case "swamp":
      return scatter(roll, 11, clear, () =>
        roll() < 0.4
          ? `<ellipse rx="9" ry="3.6" fill="#58767a" stroke="#475d58" stroke-width=".8"/><path d="M-6 -1h5M0 1h5" stroke="#aac7b0"/><path d="M-6 3a3 2 0 1 1 3 -1l-2 -1Z" fill="#92a853"/>`
          : roll() < 0.25
            ? stroke("M0 1v-13M0 -7l-5 -4M0 -9l4 -4", "#4d4334", 1.8)
            : `${stroke("M-3 0v-8M0 0v-11M3 0v-7", "#4f5f35", 1.2)}${stroke("M0 -11v-3", "#7a4f2c", 2.4)}`,
      );
    case "water":
      return scatter(roll, 4, 0, () => stroke("M-8 0q4 -4 8 0t8 0M-4 3h6", "#aed7dd", 1.15), 0.7);
  }
}

const WAY = {
  river: (d: string) => `${stroke(d, "#2f5f7d", 7)}${stroke(d, "#6aa6c6", 4.6)}<path d="${d}" fill="none" stroke="#aedada" stroke-width=".85" stroke-dasharray="7 10"/>`,
  trail: (d: string) => `<path d="${d}" fill="none" stroke="#5c4327" stroke-width="2.2" stroke-dasharray="5 4.5" stroke-linecap="round"/>`,
  road: (d: string) => `${stroke(d, "#5c4327", 5.6)}${stroke(d, "#e0c68d", 3.4)}`,
};

/** A route's way through one hex. A river runs a little to one side, since the party walks its bank. */
function way(h: HexView, dirs: HexDirection[], kind: keyof typeof WAY): string {
  const c = centre(h.at);
  const mid: Point = kind === "river" ? add(c, [9, 8]) : c;
  // A river that ends on the shore runs out over it, on the side across from where it came.
  const mouth = kind === "river" && dirs.length === 1 ? [3, 2, 4].map((n) => HEX_DIRS[(HEX_DIRS.indexOf(dirs[0]!) + n) % 6]!).find((d) => h.shore.includes(d)) : undefined;
  const ends = [...dirs, ...(mouth ? [mouth] : [])].map((d) => add(c, sideMiddle(d)));
  if (ends.length === 2) return `M${pt(ends[0]!)}Q${pt(mid)} ${pt(ends[1]!)}`;
  return ends.map((e) => `M${pt(mid)}L${pt(e)}`).join("");
}

/** The mark for whatever the party knows stands on a hex: its town, else a way into a dungeon, else a named place. */
function marksOn(chart: ChartView, dress: WorldDressing | undefined) {
  const out = new Map<string, { mark: string; name: string }[]>();
  const put = (at: string, mark: string, name: string) => out.set(at, [...(out.get(at) ?? []), { mark, name }]);
  for (const h of chart.hexes) if (h.town_id) put(h.at, dress?.towns?.[h.town_id] ?? "town", h.town_name);
  for (const s of chart.sites) put(s.at, dress?.sites?.[s.dungeon_id] ?? "dungeon", s.name);
  for (const h of chart.hexes) {
    const mark = h.name && dress?.places?.[h.name];
    if (mark || (h.name && !out.has(h.at))) put(h.at, mark || "", h.name);
  }
  return out;
}

const markId = (id: string) => `hm-${id}`;

/** The chart itself: ground, growth, ways, marks and names. It changes only when the chart does. */
export function drawChart(chart: ChartView, dress?: WorldDressing): string {
  const { width, height } = chart;
  const known = new Map(chart.hexes.map((h) => [h.at, h]));
  const marks = marksOn(chart, dress);
  const ground: string[] = [];
  const outlines: string[] = [];
  const grid: string[] = [];
  const shores: string[] = [];
  const ways: Record<keyof typeof WAY, string[]> = { river: [], trail: [], road: [] };
  const standing: { y: number; art: string }[] = [];
  const names: string[] = [];
  const sea = new Set<string>();
  for (const h of chart.hexes) {
    const c = centre(h.at);
    const tint = mix(GROUND[h.terrain], hash(h.at) % 2 ? "#ffffff" : "#000000", 0.03 * (hash(h.at) % 3));
    const d = outline(h.at, width, height);
    outlines.push(d);
    ground.push(`<path d="${d}" fill="${tint}" stroke="${tint}" stroke-width="1.2"/>`);
    grid.push(hexPath(h.at));
    for (const dir of h.shore) {
      const beyond = neighbour(h.at, dir, width, height);
      if (beyond && !known.has(beyond)) sea.add(beyond);
      shores.push(`M${pt(add(c, side(dir)[0]))}${border(h.at, dir, width, height)}`);
    }
    for (const kind of ["river", "trail", "road"] as const) {
      const dirs = [...new Set(h.routes.filter((r) => r.kind === kind).flatMap((r) => r.directions))];
      if (dirs.length) ways[kind].push(way(h, dirs, kind));
    }
    const here = marks.get(h.at) ?? [];
    for (const b of growth(h, here.some((m) => m.mark) ? 30 : h.routes.length ? 9 : 0))
      standing.push({ y: c[1] + b.y, art: `<g transform="translate(${f1(c[0] + b.x)} ${f1(c[1] + b.y)})">${b.art}</g>` });
  }
  const used = new Set<string>();
  for (const [at, here] of marks) {
    const c = centre(at);
    const drawn = here.filter((m) => m.mark);
    drawn.forEach((m, i) => {
      used.add(m.mark);
      const s = drawn.length > 1 ? 0.62 : 0.86;
      const x = c[0] + (i - (drawn.length - 1) / 2) * 31;
      standing.push({ y: c[1] + 12, art: `<use href="#${markId(m.mark)}" transform="translate(${f1(x)} ${f1(c[1] + 6)}) scale(${s})"/>` });
    });
    here.forEach((m, i) => names.push(`<text x="${f1(c[0])}" y="${f1(c[1] + TALL / 2 - 6 - (here.length - 1 - i) * 10)}">${esc(m.name)}</text>`));
  }
  // The sea seen from the shore: its nearest hexes, fading out where nobody has looked.
  const seas = [...sea].map((at) => `<path d="${outline(at, width, height)}" fill="${GROUND.water}"/>`).join("");
  const symbols = [...used]
    .map((id) => {
      const { defs, body } = shadeFills(mapMark(id).body, markId(id));
      return `<defs>${defs}</defs><symbol id="${markId(id)}" overflow="visible"><ellipse cy="8" rx="25" ry="5" fill="#000" opacity=".28"/>${body}</symbol>`;
    })
    .join("");
  standing.sort((a, b) => a.y - b.y);
  return (
    `${symbols}<g opacity=".55">${seas}</g><path class="hx-edge" d="${outlines.join("")}"/>${ground.join("")}` +
    `<path d="${shores.join("")}" fill="none" stroke="#e9dcae" stroke-width="6" stroke-linecap="round" stroke-linejoin="round"/><path d="${shores.join("")}" fill="none" stroke="#3d6c88" stroke-width="1.4" stroke-linejoin="round"/>` +
    `<path d="${grid.join("")}" class="hx-grid"/>` +
    (["river", "trail", "road"] as const).map((k) => (ways[k].length ? WAY[k](ways[k].join("")) : "")).join("") +
    `${standing.map((s) => s.art).join("")}<g class="hx-names">${names.join("")}</g>`
  );
}

/** A land the party has heard of: its name, and how dangerous it is to them now. */
export interface HeardLand {
  name: string;
  danger: Danger;
  at: string;
}

/** The names of lands, written wide across the map, over ground nobody has charted as well. */
export function drawLands(lands: readonly HeardLand[]): string {
  return lands
    .map(({ name, danger, at }) => {
      const [x, y] = centre(at);
      return `<g transform="translate(${f1(x)} ${f1(y - TALL / 2)})"><text>${esc(name.toUpperCase())}</text><text y="19" class="${danger}">${danger}</text></g>`;
    })
    .join("");
}

/** Hours and minutes, from the engine's ten-second rounds. */
export function hours(rounds: number): string {
  const m = Math.round(rounds / 6);
  const [hh, mm] = [Math.floor(m / 60), m % 60];
  return [hh ? `${hh} h` : "", mm || !hh ? `${mm} m` : ""].filter(Boolean).join(" ");
}

export const PARTY =
  `<ellipse cy="3" rx="13" ry="5" fill="#000" opacity=".4"/><path d="M0 3V-33" stroke="#1b1a22" stroke-width="3.6" stroke-linecap="round"/><path d="M0 2V-32" stroke="#e2b76d" stroke-width="1.6" stroke-linecap="round"/>` +
  `<path d="M1 -33H22L17 -25.500L22 -18H1Z" fill="#b3392f" stroke="#1b1a22" stroke-width="1.5" stroke-linejoin="round"/><path d="M8 -29.500l1.5 2.7 3 .5 -2.2 2.1 .6 3 -2.9 -1.5 -2.7 1.5 .5 -3 -2.2 -2.1 3 -.5Z" fill="#f1ce89"/><circle cy="3" r="3.2" fill="#f1ce89" stroke="#1b1a22" stroke-width="1.3"/>`;

/** The party's ship, where the party's flag would be. */
export const SHIP =
  `<path d="M-22 7q5 -4 11 0t11 0 11 0 11 0" fill="none" stroke="#dcecf2" stroke-width="1.6" stroke-linecap="round"/>` +
  `<path d="M-17 -8H18L12 5Q-2 9 -11 5Z" fill="#7a4c2c" stroke="#1b1a22" stroke-width="1.6" stroke-linejoin="round"/><path d="M-15 -4H16" stroke="#c08a50" stroke-width="1.3"/>` +
  `<path d="M0 -8V-37" stroke="#1b1a22" stroke-width="2.6"/><path d="M-13 -31Q0 -34 13 -31Q18 -21 14 -11Q0 -15 -13 -11Q-9 -21 -13 -31Z" fill="#f3e6c4" stroke="#1b1a22" stroke-width="1.5" stroke-linejoin="round"/>` +
  `<path d="M2 -28l1.900 3.800 4.200 .6 -3 3 .7 4.200 -3.800 -2 -3.700 2 .7 -4.200 -3.100 -3 4.200 -.6Z" fill="#b3392f"/><path d="M0 -37h11l-3 -3 3 -3H0Z" fill="#b3392f" stroke="#1b1a22" stroke-width="1"/>`;

export interface Plan {
  /** The hexes the party means to cross, in order. */
  path: string[];
}

/** A chase across the map: where the party ran, and who is behind it. */
export interface Trail {
  /** The hexes the party believes it ran through, the first one included. */
  path: string[];
  /** The pursuers' family, for their picture, or null once they've given up. */
  foe: string | null;
  caught: boolean;
}

export function drawTrail(t: Trail): string {
  const line = t.path.length > 1 ? `<path d="M${t.path.map((at) => pt(centre(at))).join("L")}" class="hx-trail"/>` : "";
  const days = t.path
    .slice(1)
    .map((at, i) => {
      const [x, y] = centre(at);
      return `<g transform="translate(${f1(x + 21)} ${f1(y + 12)})" class="hx-dayno"><circle r="8"/><text y="3.5">${i + 1}</text></g>`;
    })
    .join("");
  if (!t.foe) return line + days;
  // They stand on the hex the party just left, or at its shoulder once they've caught it.
  const last = centre(t.path.at(-1)!);
  const before = centre(t.path.at(-2) ?? t.path.at(-1)!);
  const [x, y] = t.caught || last === before ? [last[0] - 24, last[1] - 8] : before;
  return `${line}${days}<g class="hx-foe" transform="translate(${f1(x - 16)} ${f1(y - 16)})">${monsterIcon(t.foe, 32, "#b3392f")}</g>`;
}

/** What lies over the chart: the ways open now, and the planned march. */
export function drawOrders(t: TravelView, traveling: boolean, plan: Plan | null, forced: boolean): string {
  const from = centre(t.at);
  let out = "";
  if (traveling)
    for (const m of t.moves) {
      if (!m.open || !m.to) continue;
      const ready = !(forced ? m.forced_rejections : m.rejections).length;
      const today = forced ? m.arrives_today_forced : m.arrives_today;
      const c = centre(m.to);
      // The time sits just over the border, clear of what stands in the middle of each hex and of the name below it.
      const k = c[0] === from[0] ? 0.68 : 0.6;
      const [x, y]: Point = [from[0] + (c[0] - from[0]) * k, from[1] + (c[1] - from[1]) * k - (k === 0.6 && c[1] > from[1] ? 6 : 0)];
      const label = m.rounds === null ? "" : `${hours(m.rounds)}${today ? "" : " ☾"}`;
      const w = label.length * 5.6 + 12;
      out += `<path d="${hexPath(m.to, 3)}" class="hx-open${ready ? "" : " spent"}"/>`;
      if (label)
        out += `<g class="hx-time${ready ? "" : " spent"}" transform="translate(${f1(x)} ${f1(y)})"><rect x="${f1(-w / 2)}" y="-8" width="${f1(w)}" height="16" rx="8"/><text y="3.6">${label}</text></g>`;
    }
  if (plan?.path.length) {
    out += `<path d="M${[from, ...plan.path.map(centre)].map(pt).join("L")}" class="hx-plan"/>`;
    const [x, y] = centre(plan.path.at(-1)!);
    out += `<g transform="translate(${f1(x)} ${f1(y)})" class="hx-goal"><circle r="9"/><path d="M-4.5 -4.500l9 9M4.5 -4.500l-9 9"/></g>`;
  }
  return out;
}

/** How dark the map gets with the hour. */
export function nightfall(hour: number | null): number {
  if (hour === null) return 0;
  return hour < 5 || hour >= 21 ? 0.42 : hour < 7 || hour >= 18 ? 0.22 : 0;
}
