// The site builder (WILDERNESS-PLAN W6): a whole dungeon, ruin, lair, fort, keep, temple, tower, cave, mine,
// barrow or shrine from a kind, a size and a seed. It draws the floors, names and describes the rooms, puts in
// the monsters of whoever holds it, sets traps, shares out a treasure worth finding at that level, and dresses
// what's outside: the map mark, the scene at the door, the battlefield, and a second way in with a clue to it.
// Building again with the same choices makes the same site, and replaces only what the builder made.
import type { AdventureDocument, DungeonSpec, FeatureSpec, KeyedEncounter, LevelSpec, Terrain, TransitionSpec, ValuableSpec } from "../engine/bxapi";
import { cache, enc, trap, wandering } from "../game/adventures/dungeon-kit";
import { battleground } from "../module/battleground";
import { type SetPiece, setPieceFromCells, setPieceProblems } from "../module/setpiece";
import type { BxEvent, Sidecar } from "../module/sidecar";
import { type Site, type SiteKind, type SiteSize, siteBack, siteDone } from "../module/site";
import { type Cell, blankDungeon, blankLevel, freshId, payloadOf, removeDungeon } from "./model";
import { randomFrom, shuffled } from "./settlement-generator";
import { CACHES, GEMS, KINDS, MAGIC, ROOM_WORDS, TROUPES, suitedKinds, troupesFor } from "./site-kinds";
import { type Floor, type FloorRoom, type Random, stepsFrom } from "./site-layouts";
import { type Foe, PARTY, average, rate } from "./world-balance";
import { backOf, dropBackWay, hexesApart, removeSite, setMark, terrainAt, undress, walkable, zoneAt } from "./world-model";

export interface SitePlan {
  kind: SiteKind;
  size: SiteSize;
  seed: number;
  levels: [number, number];
  /** One of TROUPES. */
  holders: string;
  /** A second, hidden way in. It needs a map, and a town to hear of it in. */
  back?: boolean;
  /** Give it a new name. The builder also names a dungeon that has none of its own yet. */
  rename?: boolean;
}

type Adventure = ReturnType<typeof payloadOf>;

const UNNAMED = /^(new dungeon( \d+)?|the dungeon|dungeon|)$/i;
const pick = <T>(list: readonly T[], r: Random): T => list[Math.floor(r() * list.length)]!;
const clamp = (n: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, n));

/** The choices to begin with, for a dungeon where it stands on the map. */
export function suitedPlan(doc: AdventureDocument, bx: Sidecar, id: string, seed = 1): SitePlan {
  const was = bx.sites?.[id];
  if (was) return { kind: was.kind, size: was.size, seed: was.seed, levels: [...was.levels], holders: was.holders, back: !!was.built.back };
  const p = payloadOf(doc);
  const { terrain, levels } = siteAt(p, id);
  const kind = terrain ? suitedKinds(terrain)[0]! : "dungeon";
  return { kind, size: "middling", seed, levels, holders: troupesFor(kind, levels[0], terrain)[0]!, back: KINDS[kind].backWay && !!p.setting };
}

/** The land a dungeon stands on, and the character levels of the zone it's in. */
export function siteAt(p: Adventure, id: string): { at: string | null; terrain: Terrain | null; levels: [number, number]; zone: string | null } {
  const at = p.placement?.dungeons[id]?.at ?? null;
  const region = p.setting?.region;
  const zone = at && region ? zoneAt(region, at) : undefined;
  const low = zone?.table?.min_level ?? p.party?.min_level ?? 1;
  const high = zone?.table?.max_level ?? (zone ? low : (p.party?.max_level ?? low));
  return { at, terrain: at && region ? terrainAt(region, at) : null, levels: [clamp(low, 1, 14), clamp(Math.max(low, high), 1, 14)], zone: zone?.id ?? null };
}

/** Take away what the builder made for a site besides the dungeon's own floors. */
export function dropSite(doc: AdventureDocument, bx: Sidecar, id: string) {
  const s = bx.sites?.[id];
  if (!s) return;
  const p = payloadOf(doc);
  const { events, back, field } = s.built;
  bx.events = (bx.events ?? []).filter((e) => !events.includes(e.id));
  if (back) dropBackWay(p, bx, id);
  if (field) delete bx.world?.battlefields?.[`site:${id}`];
  if (bx.world?.battlefields && !Object.keys(bx.world.battlefields).length) delete bx.world.battlefields;
  delete bx.sites![id];
  if (!Object.keys(bx.sites!).length) delete bx.sites;
}

/** Take a dungeon out of the module, with all the builder made for it and all that dressed it. */
export function deleteDungeon(doc: AdventureDocument, bx: Sidecar, id: string) {
  const p = payloadOf(doc);
  const others = p.dungeons.filter((d) => d.id !== id && d.id !== bx.sites?.[id]?.built.back);
  if (!others.length) throw new Error("An adventure needs at least one dungeon.");
  if (backOf(bx, id)) return removeSite(p, bx, id);
  dropSite(doc, bx, id);
  removeSite(p, bx, id);
  removeDungeon(doc, id);
  undress(bx, id);
  delete bx.dungeons?.[id];
}

// Monsters -----------------------------------------------------------------------------------------

interface Group {
  lines: [string, number][];
  hd: number;
}

/** Statues and golems: sleep and charm do nothing to them, so each counts for half as many Hit Dice again. */
const MADE = /golem|living_statue|gargoyle/;

/** So many of a troupe that they're `share` of a party's own Hit Dice. A room is Easy or Fair, and the leader's may be Hard. */
class Muster {
  private folk: { id: string; foe: Foe }[];
  constructor(
    ids: string[],
    foes: ReadonlyMap<string, Foe>,
    private level: number,
    private r: Random,
  ) {
    const all = ids
      .flatMap((id) => {
        const foe = foes.get(id);
        return foe ? [{ id, foe: MADE.test(id) ? { ...foe, hd: foe.hd * 1.5 } : foe }] : [];
      })
      .sort((a, b) => a.foe.hd - b.foe.hd);
    // What a party can face at all: one of them is a Fair fight and no giant to them, and at low levels has no
    // poison or worse. A troll among level 2 characters is Fair by its Hit Dice, and kills two of them.
    const fit = all.filter(({ foe }) => foe.hd <= 2.25 * level + 1 && rank(rate(foe.hd, level, foe.perils.length)) <= 1 && (level > 3 || !foe.perils.length));
    if (!fit.length) throw new Error(`None of them is a fair fight for characters of level ${level}. Choose other holders.`);
    // Twelve of the smallest should still be worth drawing a sword for.
    const big = fit.filter(({ foe }) => foe.hd * 12 >= 0.4 * PARTY * level);
    this.folk = big.length ? big : [fit.at(-1)!];
  }
  private most(x: { foe: Foe }, share: number, room: number) {
    const top = x.foe.perils.length ? Math.min(share, 0.4) : share;
    return Math.min(12, room, Math.floor((top * PARTY * this.level) / x.foe.hd + 1e-6));
  }
  /** An ordinary room's worth, of one kind. */
  group(share: number, room: number): Group {
    const can = this.folk.filter((x) => this.most(x, share, room) >= 1);
    const x = can.length ? pick(can, this.r) : this.folk[0]!;
    const n = Math.max(1, this.most(x, share, room));
    return { lines: [[x.id, n]], hd: n * x.foe.hd };
  }
  /** The leader, the strongest a party can face, with others round them. */
  court(share: number, room: number): Group {
    const budget = PARTY * this.level;
    const leader = [...this.folk].reverse().find((x) => x.foe.hd <= (x.foe.perils.length ? 0.5 : 0.65) * share * budget) ?? this.folk[0]!;
    const rest = this.folk.filter((x) => x.foe.hd < leader.foe.hd && !x.foe.perils.length);
    const left = share * budget - leader.foe.hd;
    const guard = rest.length && !leader.foe.perils.length ? pick(rest, this.r) : null;
    if (guard) {
      const n = Math.min(11, room - 1, Math.floor(left / guard.foe.hd));
      if (n > 0)
        return {
          lines: [
            [leader.id, 1],
            [guard.id, n],
          ],
          hd: leader.foe.hd + n * guard.foe.hd,
        };
    }
    const n = Math.max(1, this.most(leader, share, room));
    return { lines: [[leader.id, n]], hd: n * leader.foe.hd };
  }
  /** A d6 table of what walks about: few, and weak. */
  rows(names: ReadonlyMap<string, Foe>): [string, string, string][] {
    const dice = ["1d2", "1d3", "1d4", "1d6", "2d4", "2d6"];
    return Array.from({ length: 6 }, (_, i) => {
      const x = this.folk[Math.min(this.folk.length - 1, Math.floor((i * Math.min(3, this.folk.length)) / 6))]!;
      const top = ((x.foe.perils.length ? 0.25 : 0.4) * PARTY * this.level) / x.foe.hd;
      return [names.get(x.id)!.name, x.id, [...dice].reverse().find((d) => average(d) <= top) ?? "1"];
    });
  }
}
const rank = (r: ReturnType<typeof rate>) => ["Easy", "Fair", "Hard", "Deadly"].indexOf(r);

// Treasure -----------------------------------------------------------------------------------------

/** What a site is worth to a party of six: a share of the experience that takes a fighter to the next level. */
export function treasureFor(level: number, size: SiteSize): number {
  const need = 2000 * 2 ** Math.min(level - 1, 7);
  return Math.round(PARTY * need * { small: 0.2, middling: 0.35, large: 0.55 }[size]);
}

const round = (n: number, to: number) => Math.max(to, Math.round(n / to) * to);

/** Coins and valuables worth about so much, with no more coin than a party could carry off. */
function riches(worth: number, r: Random, id: string): { coins: { gp: number; sp: number }; valuables: ValuableSpec[] } {
  const gp = round(Math.min(worth * (0.35 + r() * 0.2), 900), 10);
  const sp = round(Math.min(worth * 0.2, 400), 10);
  const left = worth - gp - sp / 10;
  const n = left < 50 ? 0 : clamp(Math.round(left / 400), 1, 5);
  const list = shuffled(GEMS, r).slice(0, n);
  return {
    coins: { gp, sp },
    valuables: list.map(([name, phrase, kind], i) => ({ id: `${id}-v${i + 1}`, kind, name, phrase, value_gp: round(left / n, 10), weight_coins: kind === "gem" ? 0 : 10 }) as unknown as ValuableSpec),
  };
}

// Building -----------------------------------------------------------------------------------------

/** What stands in a set piece's corners, for each kind of last room. */
const PROPS: Record<SiteKind, string[]> = {
  dungeon: ["P", "S"],
  ruin: ["X", "O"],
  lair: ["%", ";"],
  fort: ["O", "X"],
  keep: ["T", "B"],
  temple: ["B", "P"],
  tower: ["T", "B"],
  cave: ["F", "%"],
  mine: ["X", ","],
  barrow: ["S", "%"],
  shrine: ["S", "B"],
};

/** The last room's battlefield: its own floor, with something standing in the corners when there's space. */
function lastStand(kind: SiteKind, cells: Cell[]): SetPiece {
  const plain = setPieceFromCells(cells);
  const g = plain.rows.map((x) => [...x]);
  const [w, h] = [g[0]!.length, g.length];
  const [big, small] = PROPS[kind];
  if (w >= 8 && h >= 8) {
    const put = (x: number, y: number, c: string) => void (g[y]?.[x] === "." && (g[y]![x] = c));
    for (const [x, y] of [
      [2, 2],
      [w - 3, 2],
      [2, h - 3],
      [w - 3, h - 3],
    ] as Cell[])
      put(x, y, big!);
    put(Math.floor(w / 2) - 2, 1, small!);
    put(Math.floor(w / 2) + 2, 1, small!);
  }
  const made: SetPiece = { rows: g.map((x) => x.join("")), notes: `The last room of a ${KINDS[kind].name.toLowerCase()}, from the site builder.` };
  return setPieceProblems(made).length ? plain : made;
}

/** The ground before the door: the country's own, with the site's walls or stones at the far end. */
export function outside(kind: SiteKind, terrain: Terrain, seed: number): SetPiece {
  const k = KINDS[kind];
  const field = battleground({ terrain, ...k.outside }, `${kind}-${seed}`, 18);
  const g = field.rows.map((x) => [...x]);
  const find = (c: string): Cell => {
    const y = g.findIndex((x) => x.includes(c));
    return [g[y]!.indexOf(c), y];
  };
  const [mx, my] = find("M");
  const [px] = find("@");
  const away = mx > px ? 1 : -1;
  // The front is drawn as seen from above it; turn it to stand behind the monsters, across the way.
  k.front.forEach((line, back) =>
    [...line].forEach((c, i) => {
      const x = mx + away * (2 + (k.front.length - back));
      const y = my - Math.floor(line.length / 2) + i;
      if (c !== "." && g[y]?.[x] !== undefined && !"@M".includes(g[y]![x]!)) g[y]![x] = c;
    }),
  );
  const made: SetPiece = { ...field, rows: g.map((x) => x.join("")) };
  return setPieceProblems(made).length ? field : made;
}

/** A name nobody else in the module has. */
function nameFor(kind: SiteKind, taken: Set<string>, r: Random): string {
  const { stems, nouns } = KINDS[kind];
  const all = shuffled(stems, r).flatMap((a) => shuffled(nouns, r).map((b) => (b.includes("*") ? b.replace("*", a) : `${a} ${b}`)));
  return all.find((n) => !taken.has(n)) ?? `${all[0]} ${taken.size}`;
}

interface Filled {
  id: string;
  room: FloorRoom;
  steps: number;
  encounter: KeyedEncounter | null;
  features: FeatureSpec[];
  trapped: boolean;
  level: number;
}

/**
 * Build, or build again, one dungeon. `foes` needs every monster of the holders' troupe. Throws, changing
 * nothing, when there's no such dungeon or nobody in the troupe is a fair fight.
 */
export function buildSite(doc: AdventureDocument, bx: Sidecar, id: string, plan: SitePlan, foes: ReadonlyMap<string, Foe>): Site {
  const p = payloadOf(doc);
  const d = p.dungeons.find((x) => x.id === id);
  if (!d) throw new Error(`There's no dungeon "${id}".`);
  if (backOf(bx, id)) throw new Error(`${d.name} is another site's second way in. Build that site instead.`);
  const kind = KINDS[plan.kind];
  const troupe = TROUPES[plan.holders];
  if (!troupe) throw new Error(`Nobody called "${plan.holders}" holds sites.`);
  const r = randomFrom(plan.seed);
  const [low] = plan.levels;
  const muster = new Muster(troupe.folk, foes, low, r);
  const floors = kind.floors(plan.size, r);
  const drawn = floors.map((f, i) => f.make(r, i === 0, i === floors.length - 1));

  // Nothing can go wrong from here on.
  const madeText = bx.sites?.[id]?.built.description;
  dropSite(doc, bx, id);
  undress(bx, id);
  if (plan.rename || UNNAMED.test(d.name.trim())) d.name = nameFor(plan.kind, new Set([...p.dungeons, ...(p.setting?.region.places ?? [])].filter((x) => x !== d).map((x) => x.name)), r);
  const text = pick(kind.text, r);
  if (!d.description.trim() || d.description === madeText) d.description = text;

  const words = new Map(Object.entries(ROOM_WORDS).map(([role, list]) => [role, shuffled(list, r)]));
  const used = new Map<string, number>();
  const say = (role: string): [string, string] => {
    const list = words.get(role)!;
    const n = used.get(role) ?? 0;
    used.set(role, n + 1);
    const [name, about] = list[n % list.length]!;
    return [n < list.length ? name : `${name} (${Math.floor(n / list.length) + 1})`, about];
  };

  // Which room is the last: the one made for it, or else the farthest on the last floor.
  const steps = drawn.map((f) => stepsFrom(f, (f.entrance ?? f.back)!));
  const farthest = (i: number) =>
    [...drawn[i]!.rooms]
      .filter((x) => !x.secret && !(drawn[i]!.on && x.cells.some((c) => String(c) === String(drawn[i]!.on))))
      .sort((a, b) => steps[i]!.get(String(b.cells[0]))! - steps[i]!.get(String(a.cells[0]))!)[0]!;
  let last = drawn.flatMap((f) => f.rooms).find((x) => x.role === kind.last);
  if (!last) {
    last = farthest(drawn.length - 1);
    last.role = kind.last;
  }
  // When the last room is on an upper floor, the lowest floor ends in a lesser one of its own.
  const lesser = drawn.at(-1)!.rooms.includes(last) ? null : farthest(drawn.length - 1);

  const all: Filled[] = drawn.flatMap((f, i) => {
    const order = [...f.rooms].sort((a, b) => Number(!!a.secret) - Number(!!b.secret) || (steps[i]!.get(String(a.cells[0])) ?? 0) - (steps[i]!.get(String(b.cells[0])) ?? 0));
    return order.map((room, n) => ({ id: String(n + 1), room, steps: steps[i]!.get(String(room.cells[0])) ?? 0, encounter: null, features: [], trapped: false, level: i + 1 }));
  });

  // Who's in which room: the last, the lesser one, and a little over half of the others.
  const boss = all.find((x) => x.room === last)!;
  const common = all.filter((x) => x.room !== last && x.room !== lesser && !x.room.secret);
  const guarded = new Set(shuffled(common, r).slice(0, Math.max(1, Math.round(common.length * 0.55))));
  let fair = plan.size === "small" ? 0 : 1;
  for (const x of all) {
    const space = Math.max(1, x.room.cells.length * 2 - 2);
    let g: Group | null = null;
    if (x === boss) g = muster.court(low <= 3 ? 0.8 : 0.9, space);
    else if (x.room === lesser) g = muster.group(0.7, space);
    else if (guarded.has(x)) g = muster.group(fair-- > 0 ? 0.65 : 0.3 + r() * 0.2, space);
    if (g) x.encounter = enc(g.lines, { lair: x === boss, seen: true });
  }

  // Treasure: most of it in the last room, some behind the secret door, the rest where it fell.
  const worth = treasureFor(low, plan.size);
  const secret = all.find((x) => x.room.secret);
  const small = shuffled([...guarded, ...(lesser ? all.filter((x) => x.room === lesser) : [])], r).slice(0, 1 + drawn.length);
  const shares = new Map<Filled, number>([[boss, secret ? 0.45 : 0.6]]);
  if (secret) shares.set(secret, 0.2);
  for (const x of small) shares.set(x, ((shares.get(x) ?? 0) + (secret ? 0.35 : 0.4)) / small.length);
  const tier = MAGIC.find((m) => low <= m.to)!;
  const slug = id.slice(0, 30);
  const hazard = { damage: `${clamp(Math.ceil(low / 2), 1, 5)}d6`, save: "wands", half: true } as const;
  for (const [x, share] of shares) {
    const key = `${slug}-${x.level}-${x.id}-find`;
    const f = drawn[x.level - 1]!;
    const taken = new Set([f.on, f.back, f.entrance].map(String));
    const cell = [...x.room.cells].reverse().find((c) => !taken.has(String(c)))!;
    const text = pick(x === boss ? CACHES.hoard : x === secret ? CACHES.secret : CACHES.lesser, r);
    x.features.push(
      cache(key, text, {
        cell,
        ...riches(worth * share, r, key),
        magic: x === boss ? [pick(tier.keep, r)] : x === secret || (x === small[0] && !secret) ? [pick(tier.use, r)] : [],
        ...(x.encounter ? { guarded: true } : {}),
        ...(x === secret ? { trap: trap("treasure", "open", hazard) } : {}),
      }),
    );
  }
  // Traps lie in empty rooms, never the first.
  const quiet = common.filter((x) => !guarded.has(x) && !shares.has(x) && x.steps > 4);
  for (const x of shuffled(quiet, r).slice(0, Math.ceil(quiet.length / 2))) x.trapped = true;

  // The floors.
  const levels = drawn.map((f, i): LevelSpec => {
    const l = blankLevel(i + 1, f.width, f.height);
    const spec = floors[i]!;
    Object.assign(l, { name: spec.name, light: spec.light, edges: f.edges, entrance: f.entrance ?? null });
    l.areas = all
      .filter((x) => x.level === i + 1)
      .map((x) => {
        const [name, about] = say(x.room.role);
        return {
          id: x.id,
          name,
          description: about,
          description_when: [],
          referee_notes: x === boss ? `The leader of the place, and most of its treasure: a hard fight for six characters of level ${low}.` : "",
          cells: x.room.cells as LevelSpec["areas"][number]["cells"],
          encounter: x.encounter,
          features: x.features,
          trap: x.trapped
            ? { ...trap("room", "enter", hazard), sprung_text: "Something clicks underfoot, and the wall answers.", found_text: "One flagstone stands a finger's width proud of the rest." }
            : null,
          treasure: null,
        };
      });
    const table = wandering(`${slug}-${i + 1}-wandering`, `${spec.name} wandering monsters`, muster.rows(foes));
    for (const row of table.table!.rows) if (row.count_dice === "1") Object.assign(row, { count_dice: null, count_fixed: 1 });
    Object.assign(table.table!, { min_level: plan.levels[0], max_level: plan.levels[1] });
    l.wandering = table;
    ((bx.levels ??= {})[`${id}:${i + 1}`] ??= {}).wallset = spec.wallset;
    return l;
  });
  for (let i = 0; i + 1 < drawn.length; i++) stairs(levels[i]!, levels[i + 1]!, id, drawn[i]!.on!, drawn[i + 1]!.back!, !!kind.up);
  d.levels = levels as DungeonSpec["levels"];
  (bx.set_pieces ??= {})[`${id}:${boss.level}:${boss.id}`] = lastStand(plan.kind, last.cells);

  // What the sidecar adds: the scene at the door, and a mark that the place is won.
  const events: string[] = [];
  const add = (e: Omit<BxEvent, "id">, part: string) => {
    const key = freshId(
      `${slug}-${part}`,
      (bx.events ??= []).map((x) => x.id),
    );
    bx.events.push({ id: key, ...e });
    events.push(key);
  };
  const [ex, ey] = drawn[0]!.entrance!;
  add(
    { name: `${d.name}: the way in`, trigger: { on: "cell", dungeon: id, level: 1, x: ex, y: ey }, steps: [{ do: "text", title: d.name, text: d.description, pic: { scene: kind.scene } }] },
    "arrival",
  );
  add(
    {
      name: `${d.name}: won`,
      trigger: { on: "area", dungeon: id, level: boss.level, area: boss.id },
      steps: [
        { do: "flag", key: siteDone(id), value: true },
        { do: "journal", text: `The party stood in the last room of ${the(d.name)}.` },
      ],
    },
    "won",
  );
  (bx.dungeons ??= {})[id] = { ...bx.dungeons[id], done_when: [{ flag: siteDone(id), equals: true }] };

  const built: Site["built"] = { events, description: text };
  const { at, terrain } = siteAt(p, id);
  if (at && terrain) {
    setMark(bx, "sites", id, kind.mark);
    const fields = ((bx.world ??= {}).battlefields ??= {});
    if (!fields[`site:${id}`]) {
      fields[`site:${id}`] = outside(plan.kind, terrain, plan.seed);
      built.field = true;
    }
    if (plan.back) secondWay(p, bx, d, at, { low, slug, foes, drawn, all, boss, r }, built, add);
  }
  const site: Site = { kind: plan.kind, size: plan.size, seed: plan.seed, levels: [...plan.levels], holders: plan.holders, built };
  (bx.sites ??= {})[id] = site;
  return site;
}

/** "Old Copper Mine" → "the Old Copper Mine"; "The Dungeon" → "the Dungeon". */
const the = (name: string) => (/^the /i.test(name) ? `the ${name.slice(4)}` : /'s? /.test(name) ? name : `the ${name}`);

function stairs(a: LevelSpec, b: LevelSpec, id: string, from: Cell, to: Cell, up: boolean) {
  const way = (kind: TransitionSpec["kind"], position: Cell, level: number, to_position: Cell): TransitionSpec =>
    ({ kind, position, side: null, to_dungeon_id: id, to_level_number: level, to_position, to_facing: "north", requires: null, hidden: false }) as TransitionSpec;
  a.transitions.push(way(up ? "stairs_up" : "stairs_down", from, b.number, to));
  b.transitions.push(way(up ? "stairs_down" : "stairs_up", to, a.number, from));
}

interface Inside {
  low: number;
  slug: string;
  foes: ReadonlyMap<string, Foe>;
  drawn: Floor[];
  all: Filled[];
  boss: Filled;
  r: Random;
}

/**
 * The second way in. osrlib gives a dungeon one entrance, so this is a small dungeon of its own on the same
 * hex, hidden until somebody in the nearest town tells of it or the party comes out that way, with a passage
 * into the site's lowest floor that has to be searched for from the inside.
 */
function secondWay(p: Adventure, bx: Sidecar, d: DungeonSpec, at: string, x: Inside, built: Site["built"], add: (e: Omit<BxEvent, "id">, part: string) => void) {
  const { drawn, all, boss, slug, r } = x;
  const deep = drawn.length;
  const f = drawn[deep - 1]!;
  const level = d.levels[deep - 1]!;
  // It comes out in a quiet room, or failing that a passage, never on something else.
  const taken = new Set([f.on, f.back, f.entrance, ...all.filter((y) => y.level === deep).flatMap((y) => y.features.map((z) => z.cell))].map(String));
  const rooms = all.filter((y) => y.level === deep && y !== boss && !y.room.secret).sort((a, b) => Number(!!a.encounter) - Number(!!b.encounter));
  const landing = [...rooms.flatMap((y) => y.room.cells), ...f.passages].find((c) => !taken.has(String(c)));
  const towns = p.setting!.towns.filter((t) => walkable(p.setting!.region, t.at).has(at)).sort((a, b) => hexesApart(a.at, at) - hexesApart(b.at, at));
  if (!landing || !towns.length) return;

  const back = blankDungeon(
    freshId(
      `${slug}-back`,
      p.dungeons.map((y) => y.id),
    ),
    `Drain under ${the(d.name)}`,
  );
  back.description = "A low brick arch behind a thorn bush, with a trickle of water coming out of it.";
  const l = back.levels[0]!;
  const cells: Cell[] = [1, 2, 3, 4, 5].map((y): Cell => [1, y]);
  Object.assign(l, { name: "The drain", width: 3, height: 7, entrance: [1, 6], light: "dark" });
  for (const [, y] of cells) l.edges[`1,${y + 1}:north`] = { kind: "open", door: null };
  const [name, description] = ROOM_WORDS.culvert![0]!;
  const vermin = new Set(["giant_rat"]);
  const rats = [...vermin].some((v) => x.foes.has(v));
  l.areas = [
    {
      id: "1",
      name,
      description,
      description_when: [],
      referee_notes: "",
      cells: cells as LevelSpec["areas"][number]["cells"],
      encounter: rats && x.low <= 2 ? enc([["giant_rat", 4]], { seen: true }) : null,
      features: [],
      trap: r() < 0.5 && x.low > 1 ? trap("room", "enter", { damage: "1d6", save: "wands" }) : null,
      treasure: null,
    },
  ];
  l.wandering = { ...l.wandering, enabled: false };
  const way = (kind: TransitionSpec["kind"], position: Cell, dungeon: string, n: number, to_position: Cell, hidden: boolean): TransitionSpec =>
    ({ kind, position, side: null, to_dungeon_id: dungeon, to_level_number: n, to_position, to_facing: "north", requires: null, hidden }) as TransitionSpec;
  l.transitions.push(way("trapdoor", [1, 1], d.id, deep, landing, false));
  level.transitions.push(way("trapdoor", landing, back.id, 1, [1, 1], true));
  p.dungeons.push(back);
  const flag = { key: siteBack(d.id), value: true as const };
  p.placement!.dungeons[back.id] = { at, charted: true, shown_when: { condition_type: "flag_equals", ...flag, negate: false } };
  setMark(bx, "sites", back.id, "cave");
  (bx.levels ??= {})[`${back.id}:1`] = { wallset: "sewer" };
  built.back = back.id;

  const town = towns[0]!;
  const clue = `“There's a drain comes out behind a thorn bush, below ${the(d.name)}. My brother went in after a goat, and came up inside the walls.”`;
  const s = ((bx.settlements ??= {})[town.id] ??= {});
  (s.rumours ??= []).push({ text: clue, flag });
  built.rumours = [clue];
  // A party that comes out by the drain has found it too.
  add({ name: `${back.name}: found`, trigger: { on: "cell", dungeon: back.id, level: 1, x: 1, y: 1 }, steps: [{ do: "flag", ...flag }] }, "back-found");
}
