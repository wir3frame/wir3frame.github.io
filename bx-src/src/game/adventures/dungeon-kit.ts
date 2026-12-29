// Shared map, treasure and tactical layout helpers for module authors.
import type { AreaSpec, Coins, FeatureSpec, KeyedEncounter, LevelSpec, TrapSpec, ValuableSpec, WanderingTable } from "../../engine/bxapi";
import { type Dir, type EdgePaint, paintEdge, setDoor } from "../../editor/model";
import type { LevelDressing } from "../../module/sidecar";
import type { SetPiece } from "../../module/setpiece";
import { edgeKey } from "../../view3d/map";
const coins = (c: Partial<Coins> = {}): Coins => ({ pp: 0, gp: 0, ep: 0, sp: 0, cp: 0, ...c });

interface CacheOpts {
  notes?: string;
  cell?: [number, number];
  items?: string[];
  magic?: string[];
  coins?: Partial<Coins>;
  valuables?: ValuableSpec[];
  trap?: TrapSpec;
  hidden?: boolean;
  guarded?: boolean;
}
export function cache(id: string, description: string, o: CacheOpts = {}): FeatureSpec {
  return {
    id,
    kind: "treasure_cache",
    description,
    description_when: [],
    description_emptied: "",
    use: null,
    uses: [],
    shown_when: [],
    referee_notes: o.notes ?? "",
    cell: o.cell ?? null,
    item_ids: o.items ?? [],
    magic_item_ids: o.magic ?? [],
    magic_items: [],
    coins: coins(o.coins),
    valuables: o.valuables ?? [],
    trap: o.trap ?? null,
    hidden: o.hidden ?? false,
    guarded: o.guarded ?? true,
  };
}

type Line = [template: string, count: number | string, hp?: number[]];
interface EncOpts {
  aware?: boolean;
  lair?: boolean;
  stance?: KeyedEncounter["stance"];
  fixed?: boolean;
  seen?: boolean;
  feet?: number;
}
/** A keyed encounter whose treasure is placed by hand: no rolled hoard, nothing rolled on the bodies. */
export function enc(lines: Line[], o: EncOpts = {}): KeyedEncounter {
  const monsters = lines.map(([template_id, n, hp]) => ({
    template_id,
    count_fixed: typeof n === "number" ? n : null,
    count_dice: typeof n === "string" ? n : null,
    hit_points: hp ?? null,
    leader_line: null,
  }));
  return {
    monsters: monsters as KeyedEncounter["monsters"],
    description: "",
    description_when: [],
    alignment: null,
    aware: o.aware ?? false,
    stance: o.stance ?? null,
    hoard: false,
    carried_treasure: false,
    requires: null,
    party_aware: o.seen ?? false,
    stance_fixed: o.fixed ?? false,
    distance_feet: o.feet ?? null,
    in_lair: o.lair ?? false,
  };
}
export interface Room {
  id: string;
  name: string;
  description: string;
  notes?: string;
  encounter?: KeyedEncounter;
  features?: FeatureSpec[];
  trap?: TrapSpec;
}
export type Link = [x: number, y: number, dir: Dir, paint: EdgePaint, door?: { key?: string; look?: string; stuck?: boolean }];

/**
 * Lay a level out from its text map. Rooms are letters, passages `#`, rock `.`. Cells of one room
 * open onto each other, and passage cells onto passage cells; `links` adds every other way through.
 */
export function draw(l: LevelSpec, rows: string[], rooms: Record<string, Room>, links: Link[], dress: LevelDressing) {
  l.width = rows[0]!.length;
  l.height = rows.length;
  l.edges = {};
  l.areas = [];
  const at = (x: number, y: number) => rows[y]?.[x] ?? ".";
  for (const [i, row] of rows.entries())
    if (row.length !== l.width) throw new Error(`Row ${i} of level ${l.number} is ${row.length} wide, not ${l.width}.`);
  for (let y = 0; y < l.height; y++) {
    for (let x = 0; x < l.width; x++) {
      const c = at(x, y);
      if (c === ".") continue;
      if (c !== "#" && !rooms[c]) throw new Error(`Level ${l.number} has no room "${c}".`);
      for (const [dir, nx, ny] of [
        ["east", x + 1, y],
        ["south", x, y + 1],
      ] as const)
        if (at(nx, ny) === c) paintEdge(l, x, y, dir, "open");
    }
  }
  for (const [letter, r] of Object.entries(rooms)) {
    const cells: [number, number][] = [];
    for (let y = 0; y < l.height; y++) for (let x = 0; x < l.width; x++) if (at(x, y) === letter) cells.push([x, y]);
    if (!cells.length) throw new Error(`Room "${letter}" (${r.name}) isn't on level ${l.number}'s map.`);
    const area: AreaSpec = {
      id: r.id,
      name: r.name,
      description: r.description,
      description_when: [],
      referee_notes: r.notes ?? "",
      cells: cells as AreaSpec["cells"],
      encounter: r.encounter ?? null,
      features: r.features ?? [],
      trap: r.trap ?? null,
      treasure: null,
    };
    l.areas.push(area);
  }
  dress.doors ??= {};
  for (const [x, y, dir, paint, door] of links) {
    const [nx, ny] = dir === "north" ? [x, y - 1] : dir === "south" ? [x, y + 1] : dir === "east" ? [x + 1, y] : [x - 1, y];
    if (at(x, y) === "." || at(nx, ny) === ".") throw new Error(`Level ${l.number}: the link at ${x},${y} ${dir} leads into rock.`);
    if (!paintEdge(l, x, y, dir, paint)) throw new Error(`Level ${l.number}: the link at ${x},${y} ${dir} changed nothing.`);
    const key = edgeKey(x, y, dir);
    if (door?.key) setDoor(l, key, { key_item_id: door.key });
    if (door?.stuck) setDoor(l, key, { stuck: true });
    if (door?.look) dress.doors[key] = door.look;
  }
  // No wall of no thickness: floor cells side by side are always joined, and rooms never touch.
  for (let y = 0; y < l.height; y++)
    for (let x = 0; x < l.width; x++)
      for (const [dir, nx, ny] of [
        ["east", x + 1, y],
        ["south", x, y + 1],
      ] as const) {
        const [a, b] = [at(x, y), at(nx, ny)];
        if (a === "." || b === "." || a === b) continue;
        if (a !== "#" && b !== "#")
          throw new Error(`Level ${l.number}: rooms "${a}" and "${b}" touch at ${x},${y} ${dir}; put rock and a passage between them.`);
        if (!l.edges[edgeKey(x, y, dir)])
          throw new Error(`Level ${l.number}: a passage runs along room "${a === "#" ? b : a}" at ${x},${y} ${dir}, with no link.`);
      }
}
interface Effect {
  damage?: string;
  save?: "death" | "wands" | "paralysis" | "breath" | "spells";
  half?: boolean;
  fall?: number;
}
export function trap(
  kind: "room" | "treasure",
  trigger: "enter" | "open" | "leave",
  e: Effect,
  o: { party?: boolean; chance?: number } = {},
): TrapSpec {
  return {
    kind,
    trigger,
    affects: o.party ? "party" : "triggerer",
    chance_in_six: o.chance ?? 2,
    resets: false,
    sprung_text: "",
    found_text: "",
    effect: {
      damage_dice: e.damage ?? null,
      volley_dice: null,
      save: e.save ? { category: e.save, modifier: 0, on_save: e.half ? "half" : "negates" } : null,
      kills: false,
      poison: false,
      condition: null,
      condition_duration_dice: null,
      condition_duration_amount: null,
      condition_duration_unit: null,
      fall_feet: e.fall ?? null,
      transition: null,
      modifier: null,
      manual: null,
    },
  };
}

const STEP: Record<Dir, [number, number]> = { north: [0, -1], south: [0, 1], east: [1, 0], west: [-1, 0] };
const OPPOSITE: Record<Dir, Dir> = { north: "south", south: "north", east: "west", west: "east" };

/**
 * A room's set piece: the room's own squares, drawn by hand as `inside` (two squares per cell each way),
 * inside a border of rock with a way out wherever the map's links lead out of the room, and on `exit`'s
 * side of the entrance cell for the way back to town.
 */
export function piece(
  map: string[],
  letter: string,
  links: Link[],
  notes: string,
  inside: string[],
  exit?: { at: [number, number]; side: Dir },
): SetPiece {
  const cells: [number, number][] = [];
  map.forEach((row, y) => [...row].forEach((c, x) => c === letter && cells.push([x, y])));
  const xs = cells.map(([x]) => x);
  const ys = cells.map(([, y]) => y);
  const [x0, y0] = [Math.min(...xs), Math.min(...ys)];
  const [w, h] = [Math.max(...xs) - x0 + 1, Math.max(...ys) - y0 + 1];
  if (cells.length !== w * h) throw new Error(`Room "${letter}" isn't a rectangle.`);
  if (inside.length !== 2 * h || inside.some((r) => r.length !== 2 * w))
    throw new Error(`Room "${letter}"'s set piece must be ${2 * w} squares wide and ${2 * h} deep.`);
  const W = 2 * w + 2;
  const H = 2 * h + 2;
  const g = Array.from({ length: H }, (_, y) =>
    Array.from({ length: W }, (_, x) => (x === 0 || y === 0 || x === W - 1 || y === H - 1 ? "#" : inside[y - 1]![x - 1]!)),
  );
  const at = (x: number, y: number) => map[y]?.[x] ?? ".";
  const out = (cx: number, cy: number, side: Dir) => {
    const sx = 1 + 2 * (cx - x0);
    const sy = 1 + 2 * (cy - y0);
    if (side === "north") g[0]![sx] = g[0]![sx + 1] = ">";
    if (side === "south") g[H - 1]![sx] = g[H - 1]![sx + 1] = ">";
    if (side === "west") g[sy]![0] = g[sy + 1]![0] = ">";
    if (side === "east") g[sy]![W - 1] = g[sy + 1]![W - 1] = ">";
  };
  for (const [x, y, dir] of links) {
    const [dx, dy] = STEP[dir];
    if (at(x, y) === letter && at(x + dx, y + dy) !== letter) out(x, y, dir);
    if (at(x + dx, y + dy) === letter && at(x, y) !== letter) out(x + dx, y + dy, OPPOSITE[dir]);
  }
  if (exit) out(exit.at[0], exit.at[1], exit.side);
  return { notes, rows: g.map((r) => r.join("")) };
}

/** A wandering-monster table for one dungeon: a d6, one row per entry. */
export function wandering(id: string, label: string, rows: [name: string, monster: string, dice: string][]): LevelSpec["wandering"] {
  const table: WanderingTable = {
    id,
    label,
    min_level: 1,
    max_level: 1,
    dice: "1d6",
    rows: rows.map(([name, monster, dice], i) => ({
      roll: i + 1,
      roll_max: null,
      name,
      entry: { kind: "monster", monster_ids: [monster], variant_dice: null },
      count_dice: dice,
      count_fixed: null,
      requires: null,
    })) as WanderingTable["rows"],
    overrides_applied: [],
  };
  return { chance_in_six: 1, interval_turns: 2, table, enabled: true };
}
