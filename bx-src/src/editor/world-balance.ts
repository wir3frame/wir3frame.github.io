// How dangerous a zone is (WILDERNESS-PLAN section 3): a group's Hit Dice against a party's levels, a table's
// share of each rating against the budget, and a trial of so many days out there.
import type { Adventure, MonsterTemplate, WanderingRow, WanderingTable, ZoneSpec } from "../engine/bxapi";
import type { WorldNote } from "./world-model";
import { zoneName } from "./world-model";

export const RATINGS = ["Easy", "Fair", "Hard", "Deadly"] as const;
export type Rating = (typeof RATINGS)[number];
/** How much of a zone's table each rating should be. */
export const BUDGET: Record<Rating, number> = { Easy: 0.35, Fair: 0.45, Hard: 0.15, Deadly: 0.05 };
/** The plan is for six characters. */
export const PARTY = 6;

/** What the ratings need to know of a monster. */
export interface Foe {
  name: string;
  hd: number;
  /** What makes it worse than its Hit Dice say. */
  perils: string[];
}

const PERILS: [string, RegExp][] = [
  ["poison", /^poison$/],
  ["paralysis", /^paralysis$/],
  ["petrification", /^petrif/],
  ["level drain", /^energy_drain$/],
  ["breath", /^breath_weapon$/],
];

/** Hit Dice as eight-sided dice: a kobold is half of one, a goblin a little under one, an ogre a little over four. */
export function foeOf(t: Pick<MonsterTemplate, "name" | "hit_dice" | "abilities" | "attacks" | "defenses">): Foe {
  const { count, die, modifier, fixed_hp } = t.hit_dice;
  const hd = fixed_hp ? fixed_hp / 4.5 : Math.max(0.25, (count * die) / 8 + modifier / 4.5);
  const tags = [...(t.abilities ?? []).map((a) => a.tag), ...(t.attacks ?? []).flatMap((r) => r.attacks.flatMap((a) => a.effects ?? []))];
  const perils = PERILS.filter(([, tag]) => tags.some((x) => tag.test(x))).map(([name]) => name);
  if (t.defenses?.harmed_only_by?.length) perils.push("harmed only by silver or magic");
  return { name: t.name, hd, perils };
}

// Dice ---------------------------------------------------------------------------------------------

interface Dice {
  n: number;
  sides: number;
  op: string;
  k: number;
}

function parseDice(text: string): Dice | null {
  const m = /^\s*(\d*)d(\d+|%)\s*(?:([-+*x×])\s*(\d+))?\s*$/i.exec(text);
  return m && { n: Number(m[1] || 1), sides: m[2] === "%" ? 100 : Number(m[2]), op: m[3] ?? "+", k: Number(m[4] ?? 0) };
}
const plus = (d: Dice, v: number) => (d.op === "+" ? v + d.k : d.op === "-" ? v - d.k : v * d.k);

export function average(text: string): number {
  const d = parseDice(text);
  return d ? plus(d, (d.n * (d.sides + 1)) / 2) : Number(text) || 1;
}

export function rollDice(text: string, random: () => number): number {
  const d = parseDice(text);
  if (!d) return Number(text) || 1;
  let v = 0;
  for (let i = 0; i < d.n; i++) v += 1 + Math.floor(random() * d.sides);
  return plus(d, v);
}

/** The chance of each total of a table's dice. */
function odds(text: string): Map<number, number> {
  const d = parseDice(text);
  let out = new Map([[0, 1]]);
  if (!d || d.n > 20 || d.sides > 1000) return new Map();
  for (let i = 0; i < d.n; i++) {
    const next = new Map<number, number>();
    for (const [v, p] of out) for (let s = 1; s <= d.sides; s++) next.set(v + s, (next.get(v + s) ?? 0) + p / d.sides);
    out = next;
  }
  return new Map([...out].map(([v, p]) => [plus(d, v), p]));
}

// Rating -------------------------------------------------------------------------------------------

/** osrlib's rival parties: five to eight beginners, or four to nine seasoned adventurers. */
const RIVALS = { basic: { count: "1d4+4", level: "1d3" }, expert: { count: "1d6+3", level: "1d6+3" } };

/**
 * How bad a fight is, from the monsters' Hit Dice against the party's. The bands are where Quick's own results
 * changed, over some thousand fights in the open at levels 1 to 6 (WILDERNESS-PLAN W7): up to three quarters of
 * the party's Hit Dice it won 95% or more, up to all of them about 80%, and past that it lost as often as not.
 * A few creatures are worse than their Hit Dice: trolls, cave bears and owl bears.
 */
export function rate(totalHd: number, level: number, perils = 0): Rating {
  const share = totalHd / (PARTY * level);
  const base = share <= 0.4 ? 0 : share <= 0.75 ? 1 : share <= 1 ? 2 : 3;
  return RATINGS[Math.min(3, base + perils)]!;
}

const countOf = (r: WanderingRow) => (r.count_fixed !== null ? String(r.count_fixed) : (r.count_dice ?? "1"));
const foesOf = (r: WanderingRow, foes: Map<string, Foe>) => (r.entry.kind === "monster" ? r.entry.monster_ids.map((id) => foes.get(id)).filter((x): x is Foe => !!x) : []);

export interface RowRating {
  /** Hit Dice of a group of the usual size. */
  hd: number;
  perils: string[];
  /** For a party at the zone's lowest level, and at its highest. */
  low: Rating;
  high: Rating;
}

export function rateRow(r: WanderingRow, foes: Map<string, Foe>, low: number, high: number): RowRating | null {
  let hd: number;
  let perils: string[] = [];
  if (r.entry.kind === "npc_party") {
    const them = RIVALS[r.entry.party_kind];
    hd = average(them.count) * average(them.level);
  } else {
    const them = foesOf(r, foes);
    if (!them.length) return null;
    hd = average(countOf(r)) * (them.reduce((n, f) => n + f.hd, 0) / them.length);
    perils = [...new Set(them.flatMap((f) => f.perils))];
  }
  return { hd, perils, low: rate(hd, low, perils.length), high: rate(hd, high, perils.length) };
}

/** How much of the time each rating comes up, for a party of this level. `none` is rolls the table has no row for. */
export function shares(t: WanderingTable, foes: Map<string, Foe>, level: number): Record<Rating | "none", number> {
  const out = { Easy: 0, Fair: 0, Hard: 0, Deadly: 0, none: 0 };
  for (const [v, p] of odds(t.dice)) {
    const row = t.rows.find((r) => v >= r.roll && v <= (r.roll_max ?? r.roll));
    const rated = row && rateRow(row, foes, level, level);
    if (rated) out[rated.low] += p;
    else if (!row) out.none += p;
  }
  return out;
}

/** The monsters a module's zones can send, by id, less those the module brings itself. */
export const zoneMonsters = (p: Adventure): string[] => [
  ...new Set((p.setting?.region.zones ?? []).flatMap((z) => (z.table?.rows ?? []).flatMap((r) => (r.entry.kind === "monster" ? r.entry.monster_ids : [])))),
];

const pct = (n: number) => `${Math.round(n * 100)}%`;

/** Where a zone's table breaks the plan's budget, judged by the weakest party it's meant for. */
export function tableNotes(z: ZoneSpec, foes: Map<string, Foe>): WorldNote[] {
  const t = z.table;
  if (!t) return [];
  const note = (message: string): WorldNote => ({ at: z.hexes[0], zone: z.id, path: zoneName(z), message });
  const out: WorldNote[] = [];
  const s = shares(t, foes, t.min_level);
  const slack = 0.005;
  if (s.none > slack) out.push(note(`${pct(s.none)} of rolls of ${t.dice} have no row in this table.`));
  if (s.Deadly > BUDGET.Deadly + slack) out.push(note(`${pct(s.Deadly)} of meetings are deadly for a party of level ${t.min_level}. Keep it to ${pct(BUDGET.Deadly)}.`));
  else if (s.Hard + s.Deadly > BUDGET.Hard + BUDGET.Deadly + slack)
    out.push(note(`${pct(s.Hard + s.Deadly)} of meetings are hard or deadly for a party of level ${t.min_level}. Keep it to ${pct(BUDGET.Hard + BUDGET.Deadly)}.`));
  // The usual number may be fair and the most there can be a massacre: 1d6+1 ogres are sometimes seven.
  for (const r of t.rows) {
    const usual = rateRow(r, foes, t.min_level, t.min_level);
    const d = r.entry.kind === "monster" && r.count_dice ? parseDice(r.count_dice) : null;
    if (!usual || !d || usual.low === "Hard" || usual.low === "Deadly") continue;
    const most = plus(d, d.n * d.sides);
    if (rate((usual.hd * most) / average(r.count_dice!), t.min_level, usual.perils.length) === "Deadly")
      out.push(note(`${r.name}: usually ${usual.low.toLowerCase()}, but ${r.count_dice} can bring ${most}, which is deadly at level ${t.min_level}. Use smaller dice and a bigger bonus.`));
  }
  if (t.min_level <= 3)
    for (const r of t.rows) {
      const perils = rateRow(r, foes, t.min_level, t.max_level ?? t.min_level)?.perils ?? [];
      if (perils.length) out.push(note(`${r.name}: ${perils.join(" and ")} is too much for wandering monsters at levels 1 to 3. Place it on a hex of its own, and warn the party.`));
    }
  return out;
}

// A trial ------------------------------------------------------------------------------------------

export interface Trial {
  days: number;
  meetings: number;
  /** Rows met, most often first. */
  rows: { name: string; met: number; most: number }[];
  ratings: Record<Rating, number>;
}

/** Spend so many days in a zone, as osrlib rolls them: one check a day, then the table, then how many. */
export function tryDays(z: ZoneSpec, chance: number, foes: Map<string, Foe>, level: number, days = 500, random: () => number = Math.random): Trial {
  const met = new Map<string, { met: number; most: number }>();
  const ratings = { Easy: 0, Fair: 0, Hard: 0, Deadly: 0 };
  let meetings = 0;
  for (let day = 0; day < days; day++) {
    if (1 + Math.floor(random() * 6) > chance) continue;
    meetings++;
    if (!z.table) continue;
    const v = rollDice(z.table.dice, random);
    const row = z.table.rows.find((r) => v >= r.roll && v <= (r.roll_max ?? r.roll));
    if (!row) continue;
    let count: number;
    let hd: number;
    let perils = 0;
    if (row.entry.kind === "npc_party") {
      const them = RIVALS[row.entry.party_kind];
      count = rollDice(them.count, random);
      hd = count * rollDice(them.level, random);
    } else {
      const them = foesOf(row, foes);
      const foe = them[Math.floor(random() * them.length)];
      count = Math.max(1, rollDice(countOf(row), random));
      hd = count * (foe?.hd ?? 1);
      perils = foe?.perils.length ?? 0;
    }
    ratings[rate(hd, level, perils)]++;
    const was = met.get(row.name) ?? { met: 0, most: 0 };
    met.set(row.name, { met: was.met + 1, most: Math.max(was.most, count) });
  }
  return { days, meetings, ratings, rows: [...met].map(([name, m]) => ({ name, ...m })).sort((a, b) => b.met - a.met) };
}
