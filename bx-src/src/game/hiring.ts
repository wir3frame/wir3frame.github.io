// Hirelings: who's looking for work, on what terms, taking them on, paying them and letting them go
// (see company.ts for who counts as one). The terms are posted and always accepted, so nothing here
// rolls an offer: the referee adds the hireling as a member, then makes them a retainer.
import type { AnyCommand, BxApi, MemberView, PlayerView } from "../engine/api";
import { sendAsReferee } from "../module/runtime";
import { type HiringRules, type TradeId } from "../module/sidecar";
import { characters, hirelings, MAX_HIRELINGS } from "./company";
import { TOP_LEVEL } from "./premades/levels";
import { loadPool, type PremadeDoc, premadeAt } from "./premades/pool";
import { money } from "./words";

/** What a hireling is promised: a wage each day, and a share of treasure, where a character's is 100. */
export interface Terms {
  wage_cp_per_day: number;
  treasure_share_pct: number;
}

export interface Trade {
  id: TradeId;
  title: string;
  does: string;
}
export const TRADES: Trade[] = [
  { id: "fighter", title: "Sword for hire", does: "Fights beside the party, in mail or with a heavy weapon." },
  { id: "cleric", title: "Healer", does: "Casts cure light wounds and turns the undead." },
  { id: "thief", title: "Locks and traps", does: "Picks locks, and finds and removes traps." },
  { id: "porter", title: "Porter and torchbearer", does: "Carries torches and treasure. No fighter." },
];

/** One notice on the hall's board: who they are, and what they ask. */
export interface Offer {
  trade: Trade;
  doc: PremadeDoc;
  level: number;
  hp: number;
  terms: Terms;
}

const PORTERS = ["Dunstan", "Maud", "Osric", "Hild", "Wat", "Agnes"];
/** The first-level spells a cleric has ready, by level. A cleric of level 1 has none, so healers start at 2. */
const FIRST_LEVEL_SPELLS = [0, 0, 1, 2, 2, 2, 2];

/** Skilled hands ask 1 gp a day for each level, and half a character's share. A porter asks 5 sp a day. */
export function termsFor(trade: TradeId, level: number): Terms {
  return trade === "porter" ? { wage_cp_per_day: 50, treasure_share_pct: 0 } : { wage_cp_per_day: 100 * level, treasure_share_pct: 50 };
}

/** The most a module lets the party hire. */
export const mostHired = (rules?: HiringRules) => Math.min(MAX_HIRELINGS, rules?.most ?? MAX_HIRELINGS);

/** The level on offer: the characters' average, less what the module takes off, but a healer is never too green to cast. */
export function offeredLevel(trade: TradeId, v: { party: MemberView[] }, below = 0): number {
  if (trade === "porter") return 0;
  const levels = characters(v).map((m) => m.level);
  const average = Math.floor(levels.reduce((a, b) => a + b, 0) / Math.max(1, levels.length));
  return Math.min(TOP_LEVEL, Math.max(trade === "cleric" ? 2 : 1, average - below));
}

type Kit = { purse: Record<string, number>; items: { instance_type: string; template?: { id: string } }[]; [k: string]: unknown };

/** Their own plain gear and no money: a hireling's coins and magic would pass to the party when they leave. */
function ownKit(doc: PremadeDoc): Kit {
  const kit = structuredClone(doc.inventory) as Kit;
  return { ...kit, purse: { pp: 0, gp: 0, ep: 0, sp: 0, cp: 0 }, items: kit.items.filter((i) => i.instance_type === "item") };
}

function porter(name: string, pool: PremadeDoc[]): PremadeDoc {
  // A normal human, dressed from the premades' own packs: torches, something to light them, and a pack.
  const kits = pool.map((p) => p.inventory as Kit & { wielded: Kit["items"] });
  const find = (id: string) => structuredClone(kits.flatMap((k) => [...k.items, ...k.wielded]).find((i) => i.template?.id === id)!);
  const base = structuredClone(pool[0]!);
  return {
    ...base,
    name,
    class_id: "normal_human",
    race: "human",
    level: 0,
    xp: 0,
    scores: { str: 13, int: 9, wis: 9, dex: 10, con: 12, cha: 10 },
    alignment: "neutral",
    max_hp: 4,
    current_hp: 4,
    spell_book: [],
    memorized_spells: [],
    inventory: { ...ownKit(base), items: ["torch", "tinder_box", "backpack", "rope"].map(find), worn_armour: null, shield: null, wielded: [find("club")] },
  };
}

const fallenKey = (name: string) => `bx.fallen.${name.toLowerCase()}`;

/** The hall's board: one person for each trade the module allows, the same each visit to this game, and nobody who has died in it. */
export async function board(api: BxApi, session_id: string, v: PlayerView, rules?: HiringRules, town_id = ""): Promise<Offer[]> {
  const rv = await api.call("get_referee_view", { path: { session_id }, role: "referee" });
  const flags = (rv.flags ?? {}) as Record<string, unknown>;
  const pool = await loadPool();
  const here = new Set(v.party.map((m) => m.name));
  // A number from the game's id and the town's, so that different games and towns meet different people.
  const seed = [...session_id, ...town_id].reduce((n, c) => (n * 31 + c.charCodeAt(0)) >>> 0, 7);
  const offers: Offer[] = [];
  for (const trade of TRADES) {
    if (rules?.trades && !rules.trades.includes(trade.id)) continue;
    const names = trade.id === "porter" ? PORTERS : pool.filter((p) => p.class_id === trade.id).map((p) => p.name);
    const turn = seed % names.length;
    const name = [...names.slice(turn), ...names.slice(0, turn)].find((n) => !here.has(n) && !flags[fallenKey(n)]);
    if (!name) continue;
    const level = offeredLevel(trade.id, v, rules?.levels_below);
    let doc: PremadeDoc;
    if (trade.id === "porter") doc = porter(name, pool);
    else {
      const first = pool.find((p) => p.name === name)!;
      const cures = trade.id === "cleric" ? Array.from({ length: FIRST_LEVEL_SPELLS[level]! }, () => ({ spell_id: "cure_light_wounds", reversed: false })) : [];
      doc = { ...(await premadeAt(name, level))!, inventory: ownKit(first), memorized_spells: cures };
    }
    offers.push({ trade, doc, level, hp: doc.max_hp as number, terms: termsFor(trade.id, level) });
  }
  return offers;
}

/** Who does the hiring: the living character with the most Charisma, whom hirelings follow most loyally. */
export function employer(v: { party: MemberView[] }): MemberView | null {
  const able = characters(v).filter((m) => m.current_hp > 0 && !m.conditions.some((c) => c !== "alive"));
  return able.sort((a, b) => (b.scores.cha ?? 0) - (a.scores.cha ?? 0))[0] ?? null;
}

const referee = async (api: BxApi, session_id: string, cmd: Record<string, unknown>) => (await sendAsReferee(api, session_id, { source: null, ...cmd } as unknown as AnyCommand)).outcome;

/**
 * Add a hireling to the party on fixed terms, employed by a character: no offer to roll for. The
 * engine first adds a plain member, then makes them a retainer; if it refuses the second step,
 * they're taken out again. Returns their id. Throws, with a line to show, when they can't join.
 */
export async function hire(api: BxApi, session_id: string, character: object, employer_id: string, terms: Terms): Promise<string> {
  const view = () => api.call("get_player_view", { path: { session_id } });
  const before: PlayerView = await view();
  if (hirelings(before).length >= MAX_HIRELINGS) throw new Error(`The party can have only ${MAX_HIRELINGS} hirelings.`);
  if (!characters(before).some((m) => m.id === employer_id && m.current_hp > 0)) throw new Error("Only a living character can hire.");
  const send = (cmd: Record<string, unknown>) => referee(api, session_id, cmd);
  const added = await send({ command_type: "add_member", character: { ...character, id: null } });
  if (!added.accepted) throw new Error("They can't join the party now.");
  const had = new Set(before.party.map((m) => m.id));
  const member_id = (await view()).party.find((m) => !had.has(m.id))!.id;
  const set = await send({ command_type: "set_retainer", member_id, employer_id, ...terms });
  if (!set.accepted) {
    await send({ command_type: "remove_member", character_id: member_id });
    throw new Error("They won't take those terms.");
  }
  // A game begun with one or two characters marches that narrow: widen it to the usual three.
  const n = before.party.length;
  if (n < 3 && before.party_columns === n) await send({ command_type: "set_party_columns", columns: Math.min(3, n + 1) });
  return member_id;
}

/** How well a member stands in front: fighters first, then clerics, then the rest, with mages and porters behind. */
const standing = (m: Pick<MemberView, "class_id">) =>
  /^(fighter|dwarf|elf|halfling)$/.test(m.class_id ?? "") ? 0 : m.class_id === "cleric" ? 1 : m.class_id === "magic_user" ? 3 : m.class_id === "normal_human" ? 4 : 2;

/**
 * The marching order with a new hireling in their place, ahead of the first who stands worse, or null
 * when they're in it. A porter doesn't bring up the rear if a hired thief or healer can: where a battle
 * has no room for everyone, the last in line comes in late, beside the front rank. The characters keep
 * their order.
 */
export function inLine(v: { party: Pick<MemberView, "id" | "class_id" | "kind">[] }, id: string): string[] | null {
  const me = v.party.find((m) => m.id === id);
  if (!me) return null;
  const others = v.party.filter((m) => m.id !== id);
  const at = others.findIndex((m) => standing(m) > standing(me));
  const order = others.map((m) => m.id);
  order.splice(at < 0 ? order.length : at, 0, id);
  const who = (x: string | undefined) => v.party.find((m) => m.id === x);
  if (who(order.at(-1))?.class_id === "normal_human") {
    const guard = ["thief", "cleric"].flatMap((c) => v.party.filter((m) => m.kind === "retainer" && m.class_id === c))[0];
    if (guard) order.push(...order.splice(order.indexOf(guard.id), 1));
  }
  return order.every((x, i) => x === v.party[i]!.id) ? null : order;
}

/** What the party owes its hirelings, in copper pieces. */
export const owed = (v: { party: MemberView[] }) => hirelings(v).reduce((n, m) => n + (m.current_hp > 0 ? (m.retainer?.owed_cp ?? 0) : 0), 0);
/** Whether a hireling waits to be paid off after an adventure: the engine keeps the party in town until then. */
export const unsettled = (v: { party: MemberView[] }) => hirelings(v).some((m) => m.retainer?.unsettled || (m.current_hp > 0 && (m.retainer?.owed_cp ?? 0) > 0));

/**
 * Pay the hirelings what they're owed. BX has no loyalty check after an adventure. New games switch it
 * off in their ruleset (`rulesetFor`); in a game begun before that, each hireling's loyalty is raised
 * to 12, which no roll of 2d6 fails, and put back afterwards.
 */
export async function settle(api: BxApi, session_id: string, pay: () => Promise<unknown>): Promise<void> {
  const rv = await api.call("get_referee_view", { path: { session_id }, role: "referee" });
  const steady = rv.ruleset.retainer_adventure_checks ? (rv.party.retainers ?? []).filter((r) => r.unsettled && !r.deserting) : [];
  for (const r of steady) await referee(api, session_id, { command_type: "set_retainer", member_id: r.member_id, loyalty: 12 });
  await pay();
  for (const r of steady) await referee(api, session_id, { command_type: "set_retainer", member_id: r.member_id, loyalty: r.loyalty });
}

/** Take a dead hireling out of the party. Their belongings go to a character, and the hall never offers them again. */
export async function bury(api: BxApi, session_id: string, v: PlayerView, m: MemberView): Promise<boolean> {
  const heir = employer(v);
  const out = await referee(api, session_id, { command_type: "remove_member", character_id: m.id, give_to: heir?.id ?? null });
  if (out.accepted) await referee(api, session_id, { command_type: "set_flag", key: fallenKey(m.name), value: true });
  return out.accepted;
}

export const termsText = (t: Terms) =>
  `${money(t.wage_cp_per_day)} a day${t.treasure_share_pct ? ` and ${t.treasure_share_pct === 50 ? "a half share" : `${t.treasure_share_pct}% of a share`} of treasure` : ", no share of treasure"}`;
