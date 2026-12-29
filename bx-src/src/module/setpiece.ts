// Set pieces (TACTICAL-PLAN.md T7): a hand-made battlefield for one keyed encounter, such as a boss's
// room or an arena. By default osrlib builds a tactical battle's field from the level around the
// party; a set piece replaces it with a field of the module's own, sent with the referee command
// `set_battlefield` when the encounter opens. It only matters when battles are on the grid.
//
// A set piece is drawn as text, one character per 5-foot square (two per 10-foot cell each way):
//   .  floor           #  solid rock (blocked)       @  where the party forms up
//   P  a pillar        A  an altar (blocked)         M  where the monsters gather
//   B  a brazier       S  a statue (blocked)         >  floor with a way out on the field's edge
//   ,  rubble          ~  chains on the floor        %  bones
//   T  a table (blocked)       O  a barrel (blocked)        X  a crate (blocked)
//   N  an anvil (blocked)      H  a hearth, burning (blocked)  F  a giant mushroom (blocked)
//   ;  straw on the floor      =  a sleeping mat             *  cobwebs
// Pillars, altars, braziers, statues, tables, barrels, crates, anvils, hearths and mushrooms block
// movement and sight like rock, and are drawn as themselves; rubble, chains, bones, straw, mats and
// cobwebs are only floor dressing.
//
// A field in the open (WILDERNESS-PLAN W3) names its `ground`, a kind of country. It can also use what
// OUTDOOR_LEGEND lists, its rock is crags, and every square on its edge that isn't blocked is a way out.
// While exploring, a 10-foot cell with
// one of the large ones in it is closed to the party (module/setpiece-place.ts).
import type { AnyCommand } from "../engine/api";
import type { BattlefieldInput, Terrain } from "../engine/bxapi";

export interface SetPiece {
  /** The field, one string per row of squares, north at the top; every row the same width. */
  rows: string[];
  /** A field in the open, on this kind of country. Left out: a room. */
  ground?: Terrain;
  /** For the author: what the field is meant to be. */
  notes?: string;
}

type Legend = Record<string, { name: string; blocked: boolean; prop?: string }>;

/** What each character of a set piece means, in a room or out of doors. */
export const ROOM_LEGEND: Legend = {
  ".": { name: "floor", blocked: false },
  "#": { name: "rock", blocked: true },
  "@": { name: "the party's place", blocked: false },
  M: { name: "the monsters' place", blocked: false },
  ">": { name: "a way out", blocked: false },
  P: { name: "pillar", blocked: true, prop: "pillar" },
  A: { name: "altar", blocked: true, prop: "altar" },
  B: { name: "brazier", blocked: true, prop: "brazier" },
  S: { name: "statue", blocked: true, prop: "statue" },
  T: { name: "table", blocked: true, prop: "table" },
  O: { name: "barrel", blocked: true, prop: "barrel" },
  X: { name: "crate", blocked: true, prop: "crate" },
  N: { name: "anvil", blocked: true, prop: "anvil" },
  H: { name: "hearth", blocked: true, prop: "hearth" },
  F: { name: "giant mushroom", blocked: true, prop: "mushroom" },
  ",": { name: "rubble", blocked: false, prop: "rubble" },
  "~": { name: "chains", blocked: false, prop: "chains" },
  "%": { name: "bones", blocked: false, prop: "bones" },
  ";": { name: "straw", blocked: false, prop: "straw" },
  "=": { name: "sleeping mat", blocked: false, prop: "mat" },
  "*": { name: "cobwebs", blocked: false, prop: "web" },
};

/** What only stands or lies out of doors. */
export const OUTDOOR_LEGEND: Legend = {
  t: { name: "tree", blocked: true, prop: "tree" },
  p: { name: "palm", blocked: true, prop: "palm" },
  o: { name: "boulder", blocked: true, prop: "boulder" },
  w: { name: "deep water", blocked: true, prop: "water" },
  d: { name: "dune", blocked: true, prop: "dune" },
  q: { name: "cactus", blocked: true, prop: "cactus" },
  h: { name: "hedge", blocked: true, prop: "hedge" },
  n: { name: "high fence", blocked: true, prop: "fence" },
  y: { name: "haystack", blocked: true, prop: "hay" },
  c: { name: "cart", blocked: true, prop: "cart" },
  e: { name: "tent", blocked: true, prop: "tent" },
  k: { name: "campfire", blocked: true, prop: "campfire" },
  W: { name: "old wall", blocked: true, prop: "oldwall" },
  i: { name: "standing stone", blocked: true, prop: "menhir" },
  _: { name: "shallows", blocked: false, prop: "shallows" },
  ":": { name: "road", blocked: false, prop: "road" },
  "|": { name: "planks", blocked: false, prop: "planks" },
  u: { name: "furrows", blocked: false, prop: "furrows" },
  m: { name: "mud or sand", blocked: false, prop: "mud" },
  '"': { name: "tall grass", blocked: false, prop: "tallgrass" },
  r: { name: "reeds", blocked: false, prop: "reeds" },
  f: { name: "flowers", blocked: false, prop: "flowers" },
  "-": { name: "ship's deck", blocked: false, prop: "deck" },
  "+": { name: "another ship's deck", blocked: false, prop: "deck2" },
  l: { name: "mast", blocked: true, prop: "mast" },
};

export const SET_PIECE_LEGEND: Legend = { ...ROOM_LEGEND, ...OUTDOOR_LEGEND };
export const GROUNDS = ["clear", "grassland", "settled", "city", "forest", "hills", "barren", "desert", "jungle", "swamp", "mountains", "water"] as const;
/** Ground that runs on under a mark: an anchor in the road stands on the road. */
const RUNS_ON = new Set(["_", ":", "|", "u", "m", "-", "+"]);
/** Decks, which run on under what stands on them too, so that a barrel isn't a hole in the ship. */
const DECKS = new Set(["-", "+"]);

/** osrlib's limits: a side of at most 128 squares, and a command of at most 65,536 bytes. */
export const MAX_SIDE = 128;
export const MAX_COMMAND_BYTES = 65536;

type Square = [number, number];
export interface CompiledSetPiece {
  battlefield: Required<BattlefieldInput>;
  party_anchor: Square;
  monster_anchor: Square;
  /** What stands or lies on a square, to draw. */
  props: { square: Square; kind: string }[];
}

/** Why a set piece can't be used, in words for the author; empty when it can. */
export function setPieceProblems(sp: SetPiece | undefined | null): string[] {
  const out: string[] = [];
  const rows = sp?.rows;
  if (!Array.isArray(rows) || !rows.length || rows.some((r) => typeof r !== "string")) return ["Draw the field: one line of text per row of squares."];
  const w = rows[0]!.length;
  if (!w) out.push("The first row is empty.");
  rows.forEach((r, i) => r.length !== w && out.push(`Row ${i + 1} is ${r.length} squares wide, not ${w} like the first.`));
  if (w > MAX_SIDE || rows.length > MAX_SIDE) out.push(`A field is at most ${MAX_SIDE} squares a side.`);
  const legend = sp!.ground ? SET_PIECE_LEGEND : ROOM_LEGEND;
  if (sp!.ground && !(GROUNDS as readonly string[]).includes(sp!.ground)) out.push(`No ground "${String(sp!.ground)}". Known: ${GROUNDS.join(", ")}.`);
  const outside = new Set([...rows.join("")].filter((c) => !legend[c] && OUTDOOR_LEGEND[c]));
  if (outside.size) out.push(`Only for a field in the open: ${[...outside].map((c) => `"${c}" (${OUTDOOR_LEGEND[c]!.name})`).join(", ")}.`);
  const bad = new Set([...rows.join("")].filter((c) => !SET_PIECE_LEGEND[c]));
  if (bad.size) out.push(`Unknown ${bad.size === 1 ? "character" : "characters"}: ${[...bad].map((c) => `"${c}"`).join(", ")}.`);
  const find = (c: string) => rows.flatMap((r, y) => [...r].flatMap((ch, x) => (ch === c ? [[x, y] as Square] : [])));
  const party = find("@");
  const monsters = find("M");
  if (party.length !== 1) out.push(`Mark the party's place with one "@" (there ${party.length === 1 ? "is" : "are"} ${party.length}).`);
  if (monsters.length !== 1) out.push(`Mark the monsters' place with one "M" (there ${monsters.length === 1 ? "is" : "are"} ${monsters.length}).`);
  for (const [x, y] of find(">")) if (x > 0 && y > 0 && x < w - 1 && y < rows.length - 1) out.push(`The way out at ${x},${y} isn't on the field's edge.`);
  if (out.length) return out;
  // The two sides must be able to reach each other.
  const open = (x: number, y: number) => x >= 0 && y >= 0 && x < w && y < rows.length && !SET_PIECE_LEGEND[rows[y]![x]!]!.blocked;
  const seen = new Set<string>([party[0]!.join(",")]);
  const queue = [party[0]!];
  while (queue.length) {
    const [x, y] = queue.pop()!;
    for (const [dx, dy] of [
      [1, 0],
      [-1, 0],
      [0, 1],
      [0, -1],
      [1, 1],
      [1, -1],
      [-1, 1],
      [-1, -1],
    ] as const)
      if (open(x + dx, y + dy) && !seen.has(`${x + dx},${y + dy}`)) {
        seen.add(`${x + dx},${y + dy}`);
        queue.push([x + dx, y + dy]);
      }
  }
  if (!seen.has(monsters[0]!.join(","))) out.push("The party and the monsters can't reach each other: open a way between them.");
  const bytes = new TextEncoder().encode(JSON.stringify(setBattlefieldCommand(compileSetPiece(sp!)))).length;
  if (bytes > MAX_COMMAND_BYTES) out.push(`The field is too big to send: ${bytes} bytes, and osrlib takes ${MAX_COMMAND_BYTES}.`);
  return out;
}

/** The battlefield osrlib takes, the two anchors, and the props to draw. Check `setPieceProblems` first. */
export function compileSetPiece(sp: SetPiece): CompiledSetPiece {
  const rows = sp.rows;
  const w = rows[0]!.length;
  const h = rows.length;
  const blocked: Square[] = [];
  const exits: string[] = [];
  const props: CompiledSetPiece["props"] = [];
  let party: Square = [0, 0];
  let monsters: Square = [0, 0];
  rows.forEach((r, y) =>
    [...r].forEach((c, x) => {
      const what = SET_PIECE_LEGEND[c] ?? SET_PIECE_LEGEND["#"]!;
      if (what.blocked) blocked.push([x, y]);
      const round = [r[x - 1], r[x + 1], rows[y - 1]?.[x], rows[y + 1]?.[x]];
      const deck = c !== "w" && !DECKS.has(c) && round.find((n) => n && DECKS.has(n));
      if (deck) props.push({ square: [x, y], kind: OUTDOOR_LEGEND[deck]!.prop! });
      if (what.prop) props.push({ square: [x, y], kind: what.prop });
      else if (sp.ground && what.blocked) props.push({ square: [x, y], kind: "crag" });
      else if (sp.ground && c !== "." && !deck) {
        const under = round.find((n) => n && RUNS_ON.has(n));
        if (under) props.push({ square: [x, y], kind: OUTDOOR_LEGEND[under]!.prop! });
      }
      if (c === "@") party = [x, y];
      if (c === "M") monsters = [x, y];
      if (c === ">" || (sp.ground && !what.blocked)) {
        if (y === 0) exits.push(`${x},${y}:north`);
        if (x === 0) exits.push(`${x},${y}:west`);
        if (y === h - 1) exits.push(`${x},${y + 1}:north`);
        if (x === w - 1) exits.push(`${x + 1},${y}:west`);
      }
    }),
  );
  return { battlefield: { width: w, height: h, origin: [0, 0], blocked, walls: [], exits }, party_anchor: party, monster_anchor: monsters, props };
}

export function setBattlefieldCommand(c: CompiledSetPiece): AnyCommand {
  return { command_type: "set_battlefield", source: "bx:set-piece", battlefield: c.battlefield, party_anchor: c.party_anchor, monster_anchor: c.monster_anchor } as AnyCommand;
}

/**
 * A first draft of a set piece from a room's cells: each 10-foot cell is 2 × 2 squares, inside a
 * border of rock. The party forms up at the south, the monsters in the middle.
 */
export function setPieceFromCells(cells: readonly (readonly [number, number])[]): SetPiece {
  const xs = cells.map((c) => c[0]);
  const ys = cells.map((c) => c[1]);
  const [x0, y0] = [Math.min(...xs), Math.min(...ys)];
  const w = (Math.max(...xs) - x0 + 1) * 2 + 2;
  const h = (Math.max(...ys) - y0 + 1) * 2 + 2;
  const grid = Array.from({ length: h }, () => Array.from({ length: w }, () => "#"));
  for (const [x, y] of cells) for (let j = 0; j < 2; j++) for (let i = 0; i < 2; i++) grid[(y - y0) * 2 + 1 + j]![(x - x0) * 2 + 1 + i] = ".";
  const floor = grid.flatMap((r, y) => r.flatMap((c, x) => (c === "." ? [[x, y] as Square] : [])));
  const [cx, cy] = [w / 2, h / 2];
  const dist = (s: Square, tx: number, ty: number) => Math.abs(s[0] + 0.5 - tx) + Math.abs(s[1] + 0.5 - ty);
  const party = [...floor].sort((a, b) => b[1] - a[1] || dist(a, cx, 0) - dist(b, cx, 0))[0];
  const monsters = [...floor].filter((s) => s !== party).sort((a, b) => dist(a, cx, cy) - dist(b, cx, cy))[0];
  if (party) grid[party[1]]![party[0]] = "@";
  if (monsters) grid[monsters[1]]![monsters[0]] = "M";
  return { rows: grid.map((r) => r.join("")) };
}
