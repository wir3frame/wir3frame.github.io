// The sample party: six slots, each a class, filled with a premade first-level character of that
// class drawn at random from the pool (four of each), never the same one twice in a party.
import type { BxApi } from "../../engine/api";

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
export async function createSampleParty(api: BxApi, slots: string[] = DEFAULT_SLOTS): Promise<string[]> {
  const roster = await api.call("list_characters", { query: { limit: 200 } });
  const picks = pickPremades(await loadPool(), slots, new Set(roster.items.map((c) => c.name)));
  const ids: string[] = [];
  for (const p of picks) ids.push(await importPremade(api, p));
  return ids;
}
