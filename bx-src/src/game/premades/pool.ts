// The sample party: six slots, each a class, filled with a premade character of that
// class drawn at random from the pool (four of each), never the same one twice in a party.
import type { BxApi } from "../../engine/api";
import { TOP_LEVEL } from "./levels";
import { PREMADES } from "./spec";

/** A premade, as osrlib's character payload: its name, class, scores, hit points, kit and spells. */
export interface PremadeDoc {
  name: string;
  class_id: string;
  [k: string]: unknown;
}

/** The pool, loaded when first wanted (it's a few dozen kilobytes of character documents). */
export async function loadPool(): Promise<PremadeDoc[]> {
  return (await import("./premades.json")).default as unknown as PremadeDoc[];
}

/** The default six: a balanced first party. */
export const DEFAULT_SLOTS = ["fighter", "dwarf", "cleric", "thief", "elf", "magic_user"];

/** Store a premade as a new character (importing a document needs the referee role). Returns its id. */
export async function importPremade(api: BxApi, p: PremadeDoc): Promise<string> {
  const c = await api.call("import_character", { body: { kind: "character", schema_version: 1, engine_version: "2.25.0", payload: { ...p, id: null } }, role: "referee" });
  return c.id;
}

/**
 * Pick a premade for each slot's class, at random, with no premade twice. Those whose names are
 * already on the roster are picked last, so a second sample party doesn't repeat the first.
 */
export function pickPremades(pool: PremadeDoc[], slots: string[], taken: Set<string> = new Set(), random = Math.random): PremadeDoc[] {
  const used = new Set<string>();
  return slots.map((cls) => {
    const of = pool.filter((p) => p.class_id === cls && !used.has(p.name));
    const fresh = of.filter((p) => !taken.has(p.name));
    const from = fresh.length ? fresh : of;
    if (!from.length) throw new Error(`No premade ${cls} left for this party.`);
    const p = from[Math.floor(random() * from.length)]!;
    used.add(p.name);
    return p;
  });
}

/** Create the party for these slots and return its ids in slot order (the marching order). */
export async function createSampleParty(api: BxApi, slots: string[] = DEFAULT_SLOTS, level = 1): Promise<string[]> {
  const roster = await api.call("list_characters", { query: { limit: 200 } });
  const pool = level === 1 ? await loadPool() : (await loadLevels()).filter(p=>p.level===level);
  const picks = pickPremades(pool, slots, new Set(roster.items.map((c) => c.name)));
  const ids: string[] = [];
  for (const p of picks) ids.push(await importPremade(api, p));
  return ids;
}

/** Levels 2 to 6 of every premade (premade-levels.json, made by levels.ts), loaded when first wanted. */
export async function loadLevels(): Promise<PremadeDoc[]> {
  return (await import("./premade-levels.json")).default as unknown as PremadeDoc[];
}

/** Is this character a premade that comes in a higher level? Judged by name, class and level alone; `levelUp` checks the rest. */
export const canLevelUp = (c: { name: string; class_id: string; level: number }) => c.level < TOP_LEVEL && PREMADES.some((p) => p.name === c.name && p.class_id === c.class_id);

/** The premade document for a name at a level (1 to 6), or undefined. */
export async function premadeAt(name: string, level: number): Promise<PremadeDoc | undefined> {
  const docs = level === 1 ? await loadPool() : await loadLevels();
  return docs.find((d) => d.name === name && d.level === level);
}

/**
 * Has this stored premade been played since it was made (experience, hit points or kit changed)?
 * Then leveling it up would lose what it gained.
 */
export async function hasChanged(api: BxApi, id: string): Promise<boolean> {
  const got = (await api.call("get_character", { path: { character_id: id } })) as unknown as { name: string; level: number; character: Record<string, unknown> };
  const was = await premadeAt(got.name, got.level);
  if (!was) return true;
  const c = got.character;
  return c.xp !== was.xp || c.max_hp !== was.max_hp || JSON.stringify(c.inventory) !== JSON.stringify(was.inventory) || JSON.stringify(c.spell_book) !== JSON.stringify(was.spell_book);
}

/** Store the next level of this premade as a new character, delete the old one, and return the new id. */
export async function levelUp(api: BxApi, id: string): Promise<string> {
  const got = await api.call("get_character", { path: { character_id: id } });
  const next = await premadeAt(got.name, got.level + 1);
  if (!next || next.class_id !== got.class_id) throw new Error(`${got.name} has no premade at level ${got.level + 1}.`);
  const made = await importPremade(api, next);
  await api.call("delete_character", { path: { character_id: id } });
  return made;
}
