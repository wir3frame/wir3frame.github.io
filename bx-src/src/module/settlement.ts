// What BX adds to a town (WILDERNESS-PLAN W5): its size, who keeps its shops and what they stock, what its
// temple can do, who's for hire, what's being said, its districts and how it looks. osrlib has the town's
// name, text and prices; all this is in the sidecar, by the setting's town id. A module without a map has
// one town, under HOME. A town with no entry works as towns did before: everything open, everything sold.
import { SHIP_KINDS, type ShipKind } from "./sea";
import type { Condition, HiringRules, Rumour, Sidecar } from "./sidecar";

/** The key for the town of a module without a map. No osrlib id can hold an "@". */
export const HOME = "@town";

export const SIZES = ["village", "town", "city"] as const;
export type Size = (typeof SIZES)[number];

export const SERVICE_IDS = ["shop", "smith", "magic", "temple", "sell", "tavern", "inn", "hiring", "harbour"] as const;
export type ServiceId = (typeof SERVICE_IDS)[number];
export const SERVICE_NAMES: Record<ServiceId, string> = {
  shop: "Shop",
  smith: "Smith",
  magic: "Magic shop",
  temple: "Temple",
  sell: "Treasure buyers",
  tavern: "Tavern",
  inn: "Inn",
  hiring: "Hiring Hall",
  harbour: "Harbour",
};
/** The words in osrlib's `TownSpec.services` that open three of them. The rest are BX's own. */
export const OFFERED: Partial<Record<ServiceId, string>> = { shop: "equipment", temple: "temple healing", sell: "treasure buyers" };

/** osrlib's temple services, easiest first, with the level of the spell behind each. */
export const HEALING = [
  ["cure_light_wounds", "Cure light wounds", 1],
  ["cure_disease", "Cure disease", 3],
  ["remove_curse", "Remove curse", 3],
  ["cure_serious_wounds", "Cure serious wounds", 4],
  ["neutralize_poison", "Neutralize poison", 4],
  ["raise_dead", "Raise dead", 5],
] as const;
export type HealingId = (typeof HEALING)[number][0];

/** How dangerous a rumour says a place is, mildest first. */
export const DANGERS = ["quiet", "uneasy", "perilous", "deadly"] as const;
export type Danger = (typeof DANGERS)[number];
/** The word for a place whose fights go up to level `top`, to characters of level `now`. It softens as they grow. */
export const dangerOf = (top: number, now: number): Danger => DANGERS[Math.min(3, Math.max(0, Math.ceil(top - now)))]!;
/** The flag that says the party has heard of a zone. Hearing a rumour of it sets this; an event may too. */
export const heardFlag = (zone: string) => `heard.${zone}`;

export const GROUNDS = ["grassland", "forest", "hills", "mountains", "swamp", "desert", "snow"] as const;
export type Ground = (typeof GROUNDS)[number];
export const LOOKS = ["walls", "harbour", "river", "mill", "castle", "temple", "market", "lighthouse", "orchard", "tower"] as const;
export type Look = (typeof LOOKS)[number];

export interface ServiceSpot {
  /** What it's called here, like "The Drowned Lamp". */
  name?: string;
  /** What the players read on going in. */
  about?: string;
  /** Who serves: one of the module's people. */
  keeper?: string;
  /** Not to be had in this town. */
  closed?: true;
}

export interface MagicGood {
  item: string;
  price_gp: number;
  /** How many there are to sell in a game. Left out: they never run out. */
  count?: number;
}

export interface District {
  id: string;
  name: string;
  about?: string;
  services: ServiceId[];
  /** Town events whose buttons are here. */
  events: string[];
}

/** What a town on the water has at its quay (WILDERNESS-PLAN W8). */
export interface Port {
  /** The town ids passage is sold to. Left out: every other port the sea reaches. An empty list: nowhere. */
  passage?: string[];
  /** Ships for sale, and for charter. Left out: none. */
  sale?: ShipKind[];
  charter?: ShipKind[];
  /** Nothing leaves until these hold, and what the harbour says until then. */
  opens_when?: Condition[];
  sealed?: string;
}

export interface Settlement {
  size?: Size;
  /** Makes the town a port: it must stand beside water. Its Harbour is open only when this is here. */
  port?: Port;
  /** A smith is there only when listed. Every other service is open unless it's closed here. */
  services?: Partial<Record<ServiceId, ServiceSpot>>;
  /** Equipment nobody here sells, by id. */
  lacks?: string[];
  magic?: {
    /** The highest level of spell sold on a scroll. Left out: every level. 0: no scrolls. */
    scrolls?: number;
    goods?: MagicGood[];
  };
  /** What the temple can do. Left out: everything. */
  healing?: HealingId[];
  /** Left out: the module's `hirelings`. */
  hirelings?: HiringRules;
  /** Told here only. The module's own `rumours` are told in every town. */
  rumours?: Rumour[];
  /** How many of them go round at once; which ones changes each week. Left out: all. */
  rumours_at_once?: number;
  /** A big town's parts. Whatever isn't in one is always shown. */
  districts?: District[];
  /** The picture. Left out: the town's own picture if BX has one by its name, or a plain one. */
  look?: { ground: Ground; features: Look[]; seed?: number };
  /** What the builder made, so that building again replaces that and leaves the author's own work. */
  built?: { events: string[]; npcs: string[]; description?: string; rumours?: string[] };
}

/** The settlement the party is in. `town_id` is null in a module without a map. */
export const settlementOf = (bx: Sidecar | null | undefined, town_id: string | null | undefined): Settlement | null => bx?.settlements?.[town_id || HOME] ?? null;

/** The services open in a town, given the words osrlib lists for it. */
export function openServices(offered: readonly string[], s: Settlement | null): ServiceId[] {
  return SERVICE_IDS.filter((id) => {
    const spot = s?.services?.[id];
    if (spot?.closed) return false;
    if (id === "smith") return !!spot;
    if (id === "harbour") return !!s?.port;
    const word = OFFERED[id];
    return !word || offered.includes(word);
  });
}

/** Which kinds of goods a counter sells: where there's a smith, arms and armour are the smith's. */
export function sells(at: "shop" | "smith", open: readonly ServiceId[]): (item_type: string) => boolean {
  const arms = (t: string) => t === "weapon" || t === "armour";
  if (at === "smith") return arms;
  return open.includes("smith") ? (t) => !arms(t) : () => true;
}

export const serviceName = (id: ServiceId, s: Settlement | null) => s?.services?.[id]?.name || SERVICE_NAMES[id];
export const hiringIn = (bx: Sidecar | null | undefined, s: Settlement | null): HiringRules | undefined => s?.hirelings ?? bx?.hirelings;

function hash(text: string): number {
  let n = 2166136261;
  for (let i = 0; i < text.length; i++) n = Math.imul(n ^ text.charCodeAt(i), 16777619);
  // FNV leaves texts that differ only at the end close together; stir it once more.
  n = Math.imul(n ^ (n >>> 15), 2246822507);
  return (n ^ (n >>> 13)) >>> 0;
}

/**
 * What the tables are saying: the town's rumours and the module's, those whose conditions hold, and no more
 * at once than the town allows. The same all week in one game, and a different choice the next.
 */
export function rumoursNow(bx: Sidecar | null | undefined, s: Settlement | null, open: (when: Condition[] | undefined) => boolean, seed: string, week: number): Rumour[] {
  const all = [...(s?.rumours ?? []), ...(bx?.rumours ?? [])].filter((r) => open(r.when));
  const most = s?.rumours_at_once;
  if (most === undefined || all.length <= most) return all;
  const turn = new Map(all.map((r) => [r, hash(`${seed}:${week}:${r.text}`)]));
  return [...all].sort((a, b) => turn.get(a)! - turn.get(b)!).slice(0, most);
}

/** Every rumour a module holds, wherever it's told. */
export const allRumours = (bx: Sidecar): Rumour[] => [...(bx.rumours ?? []), ...Object.values(bx.settlements ?? {}).flatMap((s) => s.rumours ?? [])];

/** Every magic good a module sells. */
export const allGoods = (bx: Sidecar): MagicGood[] => Object.values(bx.settlements ?? {}).flatMap((s) => s.magic?.goods ?? []);

/** Counts how many of a magic good have been sold, so a save remembers. */
export const soldFlag = (town_id: string | null | undefined, item: string) => `bx.sold.${town_id || "town"}.${item}`;

/** The problems with a settlement's own settings. The sidecar's validator checks its rumours and hiring. */
export function settlementProblems(raw: unknown, known: { npcs: Set<string>; events: ReadonlySet<string>; magic?: Set<string>; towns?: ReadonlySet<string> }): [string, string][] {
  const out: [string, string][] = [];
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return [["", "Must be an object of settlement settings."]];
  const s = raw as Settlement;
  const oneOf = (path: string, v: unknown, list: readonly string[], what: string) => void (list.includes(v as string) || out.push([path, `No ${what} "${String(v)}". Known: ${list.join(", ")}.`]));
  const list = (path: string, v: unknown): unknown[] => {
    if (v === undefined) return [];
    if (Array.isArray(v)) return v;
    out.push([path, "Must be a list."]);
    return [];
  };
  const whole = (path: string, v: unknown, min: number, max: number) => {
    if (v !== undefined && !(Number.isInteger(v) && (v as number) >= min && (v as number) <= max)) out.push([path, `Must be a whole number from ${min} to ${max}.`]);
  };
  if (s.size !== undefined) oneOf("size", s.size, SIZES, "size");
  for (const [id, spot] of Object.entries(s.services ?? {})) {
    oneOf(`services.${id}`, id, SERVICE_IDS, "service");
    if (!spot || typeof spot !== "object") out.push([`services.${id}`, "Must be an object."]);
    else if (spot.keeper !== undefined && !known.npcs.has(spot.keeper)) out.push([`services.${id}.keeper`, `No NPC "${String(spot.keeper)}".`]);
  }
  for (const [i, id] of list("lacks", s.lacks).entries()) if (typeof id !== "string") out.push([`lacks[${i}]`, "Name an item by its id."]);
  if (s.magic) {
    whole("magic.scrolls", s.magic.scrolls, 0, 6);
    for (const [i, g] of list("magic.goods", s.magic.goods).entries()) {
      const { item, price_gp, count } = (g ?? {}) as MagicGood;
      if (typeof item !== "string" || !item) out.push([`magic.goods[${i}].item`, "Name a magic item."]);
      else if (known.magic && !known.magic.has(item)) out.push([`magic.goods[${i}].item`, `No magic item "${item}" in the catalog.`]);
      if (price_gp === undefined) out.push([`magic.goods[${i}].price_gp`, "Needs a price."]);
      whole(`magic.goods[${i}].price_gp`, price_gp, 0, 1_000_000);
      whole(`magic.goods[${i}].count`, count, 1, 99);
    }
  }
  if (s.port !== undefined) {
    if (!s.port || typeof s.port !== "object" || Array.isArray(s.port)) out.push(["port", "Must be an object of harbour settings."]);
    else {
      for (const id of list("port.passage", s.port.passage)) if (known.towns && !known.towns.has(String(id))) out.push(["port.passage", `No town "${String(id)}" on the adventure's map.`]);
      for (const what of ["sale", "charter"] as const) for (const [i, k] of list(`port.${what}`, s.port[what]).entries()) oneOf(`port.${what}[${i}]`, k, SHIP_KINDS, "ship");
      if (s.port.sealed !== undefined && typeof s.port.sealed !== "string") out.push(["port.sealed", "Must be text."]);
    }
  }
  const cures = HEALING.map(([id]) => id);
  for (const [i, id] of list("healing", s.healing).entries()) oneOf(`healing[${i}]`, id, cures, "temple service");
  whole("rumours_at_once", s.rumours_at_once, 1, 99);
  if (s.look) {
    oneOf("look.ground", s.look.ground, GROUNDS, "ground");
    for (const [i, x] of list("look.features", s.look.features).entries()) oneOf(`look.features[${i}]`, x, LOOKS, "feature");
  }
  const ids = new Set<string>();
  for (const [i, raw] of list("districts", s.districts).entries()) {
    const d = (raw ?? {}) as District;
    if (typeof d.id !== "string" || !d.id || ids.has(d.id)) out.push([`districts[${i}].id`, "Each district needs an id of its own."]);
    ids.add(d.id);
    if (typeof d.name !== "string" || !d.name.trim()) out.push([`districts[${i}].name`, "A district needs a name."]);
    for (const id of list(`districts[${i}].services`, d.services ?? [])) oneOf(`districts[${i}].services`, id, SERVICE_IDS, "service");
    for (const id of list(`districts[${i}].events`, d.events ?? [])) if (!known.events.has(String(id))) out.push([`districts[${i}].events`, `No event "${String(id)}".`]);
  }
  return out;
}
