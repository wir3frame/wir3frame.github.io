// The marks on the hex map (WILDERNESS-PLAN W1): settlements, ways into dungeons, and places worth a
// name. Each stands on the ground at 0,0, about 50 wide and 45 tall, inked so it reads on any terrain
// at a small size.
import { shadeFills, svg } from "./paint";

const INK = "#1b1a22";
const STONE = "#a9a59a";
const DARK = "#17141c";
const ROOF = "#a8492f";
const SLATE = "#4f6272";
const WOOD = "#7b5434";
const PLASTER = "#e2d2ac";
const GRASS = "#6f8d4e";

const p = (d: string, fill = "none", w = 1.4) => `<path d="${d}" fill="${fill}" stroke="${INK}" stroke-width="${w}" stroke-linejoin="round" stroke-linecap="round"/>`;
/** A stroke in its own colour, without ink. */
const l = (d: string, c: string, w = 1.4) => `<path d="${d}" fill="none" stroke="${c}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round"/>`;
const box = (x: number, y: number, w: number, h: number, fill: string) => p(`M${x} ${y}h${w}v${h}h${-w}Z`, fill);
/** A gabled house whose ground line is at y. */
const house = (x: number, y: number, w: number, h: number, roof = ROOF) =>
  `${box(x, y - h, w, h, PLASTER)}${p(`M${x - 2} ${y - h}L${x + w / 2} ${y - h - w * 0.62}L${x + w + 2} ${y - h}Z`, roof)}${l(`M${x} ${y-h-1}l${w/2} ${-w*.58}`,"#ecbd79",.85)}${l(`M${x+1} ${y-h+1}h${w-2}`,"#815034",1)}${p(`M${x + w / 2 - 1.6} ${y}v-4.6h3.2v4.6Z`, DARK, 0.8)}`;
/** A battlemented tower whose ground line is at y. */
const tower = (x: number, y: number, w: number, h: number, fill = STONE) => {
  const m = w / 5;
  return `${p(`M${x} ${y}v${-h}h${m}v${m}h${m}v${-m}h${m}v${m}h${m}v${-m}h${m}v${h}Z`, fill)}${l(`M${x+1} ${y-h+m+1}h${w-2}M${x+w-2} ${y-h+m+2}V${y-1}`,"#645957",1.25)}${p(`M${x + w / 2} ${y - h * 0.62}v4`, "none", 1.8)}`;
};
const flag = (x: number, y: number, c = ROOF) => `${p(`M${x} ${y}v-11`)}${p(`M${x} ${y - 11}l9 2.6l-9 3Z`, c, 1)}`;
const arch = (x: number, y: number, w: number, h: number, fill = DARK) => p(`M${x - w / 2} ${y}v${-(h - w / 2)}a${w / 2} ${w / 2} 0 0 1 ${w} 0V${y}Z`, fill);
const mound = (w: number, h: number, fill = GRASS) => p(`M${-w / 2} 4Q${-w * 0.36} ${-h} 0 ${-h}Q${w * 0.36} ${-h} ${w / 2} 4Z`, fill);
const waves = (y: number) => l(`M-22 ${y}q4 -3 8 0t8 0t8 0t8 0t8 0`, "#d7ecf2", 1.6);
const pine = (x: number, y: number, s = 1) => p(`M${x} ${y - 13 * s}l${5 * s} ${11 * s}h${-10 * s}Z`, "#3f6646", 1);

export interface MapMark {
  id: string;
  name: string;
  /** Where the editor lists it, and what the map calls it to a screen reader. */
  kind: "settlement" | "site" | "place";
  body: string;
}

const mark = <const I extends string>(id: I, name: string, kind: MapMark["kind"], body: string) => ({ id, name, kind, body });

export const MAP_MARKS = [
  mark("village", "Village", "settlement", `${house(-18, 2, 12, 8)}${house(5, 1, 12, 8, "#b5793c")}${house(-6, 7, 13, 9)}`),
  mark(
    "town",
    "Town",
    "settlement",
    `${house(-22, 1, 12, 9, SLATE)}${house(10, 1, 12, 9)}${box(-5, -21, 10, 24, STONE)}${p("M-7 -21L0 -34L7 -21Z", SLATE)}${house(-15, 8, 13, 9)}${house(3, 8, 13, 9, "#b5793c")}`,
  ),
  mark(
    "city",
    "City",
    "settlement",
    `${house(-14, -7, 11, 10, SLATE)}${house(4, -7, 11, 10)}${box(-5, -30, 10, 26, PLASTER)}${p("M-7 -30L0 -42L7 -30Z", "#c99a3e")}${p("M-20 8V-6H20V8Z", STONE)}${tower(-26, 8, 10, 21)}${tower(16, 8, 10, 21)}${arch(0, 8, 8, 10)}`,
  ),
  mark(
    "port",
    "Port",
    "settlement",
    `${house(-22, -1, 12, 9, SLATE)}${house(-10, -3, 12, 10)}${p("M-24 0H4V4H-24Z", WOOD)}${p("M-18 4v5M-8 4v5M1 4v5", "none", 2)}${p("M3 5q9 8 20 0l-2 7H6Z", WOOD)}${p("M13 5V-19")}${p("M14 -18q10 8 0 19Z", "#f0e6cc")}${waves(13)}`,
  ),
  mark(
    "dungeon",
    "Dungeon",
    "site",
    `${p("M-21 7L-18 -13L-7 -22H8L19 -12L22 7Z", "#7d7b80")}${l("M-15 -9l7 -7M10 -15l5 6M-17 0h5M14 -1h5", "#b7b4b4")}${arch(0, 7, 20, 22)}${p("M-6 7v-13M0 7v-16M6 7v-13M-10 -3H10", "none", 1.7)}`,
  ),
  mark(
    "ruin",
    "Ruin",
    "site",
    `${p("M-22 7V-12L-17 -17L-14 -10L-9 -14V7Z", STONE)}${p("M9 7V-21L14 -25L17 -16L21 -13V7Z", STONE)}${arch(-15.5, 7, 6, 10)}${p("M-6 7v-6l5 -3l5 4v5Z", "#8d897f")}${p("M13 -13v5", "none", 2)}${l("M-22 7q8 -4 12 0M7 7q6 -5 15 0", "#5e8a4a", 3)}`,
  ),
  mark(
    "lair",
    "Lair",
    "site",
    `${p("M-23 7Q-21 -14 -6 -19Q12 -23 20 -6L24 7Z", "#6d6259")}${p("M-12 7Q-12 -10 1 -10Q13 -9 13 7Z", DARK)}<g fill="#f2c14e"><ellipse cx="-3.4" cy="-1" rx="2.4" ry="1.7"/><ellipse cx="4.6" cy="-1" rx="2.4" ry="1.7"/></g>${l("M-19 9l8 -3M-18 6l6 4M14 9l8 -2", "#efe6d2", 2)}`,
  ),
  mark(
    "fort",
    "Fort",
    "site",
    `${tower(-7, -2, 14, 24, WOOD)}${flag(0, -26)}${p("M-24 8V-6l3 -4l3 4l3 -4l3 4l3 -4l3 4l3 -4l3 4l3 -4l3 4l3 -4l3 4l3 -4l3 4l3 -4l3 4V8Z", "#94683f")}${p("M-18 -5V8M-12 -5V8M12 -5V8M18 -5V8", "none", 0.8)}${arch(0, 8, 10, 12)}`,
  ),
  mark("keep", "Keep", "site", `${tower(-10, 5, 20, 34)}${flag(0, -28, "#3f6f9c")}${p("M-24 8V-6H24V8Z", STONE)}${tower(-26, 8, 9, 19)}${tower(17, 8, 9, 19)}${arch(0, 8, 9, 11)}`),
  mark(
    "temple",
    "Temple",
    "site",
    `${p("M-24 7h48v-4h-3v-3h-42v3h-3Z", "#cfc6b0")}${[-17, -8, 4, 13].map((x) => box(x, -16, 4.5, 16, "#e6dfcc")).join("")}${p("M-22 -16L0 -30L22 -16Z", "#d9d0ba")}<circle cy="-21" r="2.6" fill="#e2b13c" stroke="${INK}"/>`,
  ),
  mark(
    "tower",
    "Tower",
    "site",
    `${p("M-15 8Q-9 1 0 2Q10 0 16 8Z", GRASS)}${p("M-7 5L-5.5 -26H5.5L7 5Z", STONE)}${p("M-8 -26H8L0 -42Z", "#5d4a86")}${p("M0 -18v4M-1 -8v4", "none", 2)}${arch(0, 5, 6, 8)}`,
  ),
  mark(
    "cave",
    "Cave",
    "site",
    `${p("M-24 7L-15 -12L-4 -22L7 -16L17 -10L24 7Z", "#8b8178")}${l("M-15 -6l5 -7M9 -11l6 5", "#bdb2a6")}${p("M-11 7Q-13 -8 0 -9Q12 -8 10 7Z", DARK)}${p("M-6 -7l2 5l2 -6M3 -8l2 5l2 -4", "#8b8178", 1)}`,
  ),
  mark(
    "barrow",
    "Barrow",
    "site",
    `${mound(50, 21)}${p("M-9 6V-6h4V6ZM5 6V-6h4V6Z", STONE)}${p("M-12 -6h24v-5h-24Z", "#bdb9ae")}${box(-5, -6, 10, 12, DARK)}${l("M-18 -2q4 -8 9 -11M14 -9q4 3 6 8", "#93b36d", 1.6)}`,
  ),
  mark(
    "mine",
    "Mine",
    "site",
    `${p("M-24 7L-12 -16L1 -23L14 -14L24 7Z", "#80776f")}${box(-9, -8, 18, 15, DARK)}${p("M-12 7V-8h4V7ZM8 7V-8h4V7Z", WOOD)}${p("M-14 -8h28v-4h-28Z", "#94683f")}${l("M-4 12L-2 1M4 12L2 1M-4 9h8M-3 5h6", "#c9b38c", 1.3)}`,
  ),
  mark(
    "shrine",
    "Shrine",
    "site",
    `${p("M-14 7h28v-4h-28Z", "#cfc6b0")}${p("M-10 3V-13h3V3ZM7 3V-13h3V3Z", WOOD)}${p("M-15 -13L0 -26L15 -13Z", ROOF)}${p("M-3.5 3V-3Q0 -11 3.5 -3V3Z", "#e6dfcc")}<circle cy="-18" r="2" fill="#f2c14e"/>`,
  ),
  mark(
    "camp",
    "Camp",
    "place",
    `${p("M-22 6L-9 -16L4 6Z", "#c9a56b")}${p("M-12 6L-9 -8L-5 6Z", DARK)}${p("M3 3L12 -10L22 5Z", "#a98953")}${p("M4 10l12 -4M4 6l12 4", "none", 2)}${p("M6 6q-1 -6 4 -10q5 5 4 10Z", "#f08a3c", 1)}`,
  ),
  mark("bridge", "Bridge", "place", `${l("M-25 9h50", "#5b94b8", 7)}${p("M-25 3Q0 -19 25 3V9H17Q14 0 8 0Q2 0 1 9H-1Q-2 0 -8 0Q-14 0 -17 9H-25Z", STONE)}${l("M-22 -1Q0 -20 22 -1", "#d6d1c3", 1.6)}`),
  mark(
    "ford",
    "Ford",
    "place",
    `${p("M-24 -8Q-8 -14 4 -7T24 -8V9Q10 3 -2 8T-24 8Z", "#5b94b8")}${[-15, -5, 6, 16].map((x, i) => `<ellipse cx="${x}" cy="${i % 2 ? 2 : -2}" rx="4.6" ry="3.2" fill="#c3bfb4" stroke="${INK}"/>`).join("")}`,
  ),
  mark(
    "wreck",
    "Wreck",
    "place",
    `${p("M-23 -8Q-14 9 6 9L21 5L15 -3Q-6 0 -23 -8Z", WOOD)}${p("M-6 -1L-1 -25M-11 -17l17 2", "none", 2.2)}${p("M-9 -16q3 9 -1 13q7 0 9 -11Z", "#ddd2b6", 1)}${p("M8 1l3 5M1 2l1 5", "none", 2)}${waves(12)}`,
  ),
  mark(
    "stones",
    "Standing stones",
    "place",
    `${p("M-21 6L-19 -11L-13 -13L-11 6Z", STONE)}${p("M-5 9L-4 -18L3 -20L6 9Z", "#bdb9ae")}${p("M12 6L13 -9L19 -13L22 6Z", STONE)}${l("M0 -12v7M-2 -9h4", "#5b6b70", 1.4)}`,
  ),
  mark(
    "landmark",
    "Landmark",
    "place",
    `${p("M-17 8L-8 -17L0 -32L6 -22L10 -10L19 8Z", "#8e8a90")}${p("M-6 -21L0 -32L6 -22L2 -18L-2 -21Z", "#f1f3f5", 1)}${l("M1 -14l5 11M-7 -7l-3 9", "#c3bfc6")}${pine(-17, 10, 0.8)}${pine(17, 11, 0.7)}`,
  ),
  mark(
    "unknown",
    "Unknown",
    "place",
    `<circle cy="-9" r="15" fill="#e6dcc0" stroke="${INK}" stroke-width="1.6"/>${p("M-5 -13q0 -6 5 -6q6 0 5 6q-1 3 -5 5v3", "none", 2.8)}<circle cy="0.4" r="1.9" fill="${INK}"/>`,
  ),
] as const satisfies readonly MapMark[];

export type MarkId = (typeof MAP_MARKS)[number]["id"];
export const MARK_IDS: ReadonlySet<string> = new Set(MAP_MARKS.map((m) => m.id));
const BY_ID = new Map<string, MapMark>(MAP_MARKS.map((m) => [m.id, m]));

export const mapMark = (id: string): MapMark => BY_ID.get(id) ?? BY_ID.get("unknown")!;

/** A mark on its own, for lists and the art gallery. */
export function markIcon(id: string, size = 64): string {
  const { defs, body } = shadeFills(mapMark(id).body, `mm-${id}`);
  return svg("-32 -44 64 64", `<defs>${defs}</defs><ellipse cy="9" rx="24" ry="4" fill="#000" opacity=".25"/>${body}`, size);
}
