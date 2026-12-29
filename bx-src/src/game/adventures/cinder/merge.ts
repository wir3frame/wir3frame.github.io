// Putting a whole module into a larger one (WILDERNESS-PLAN W7): its dungeons, people, events, quests and
// rumours move to one town of a map. Ids and flags two of the modules share get a prefix, "in town" comes to
// mean that town, and no quest but the world's own ends the game.
import type { AdventureDocument } from "../../../engine/api";
import { payloadOf } from "../../../editor/model";
import type { BxEvent, Rumour, Sidecar } from "../../../module/sidecar";

export interface Module {
  adventure: unknown;
  bx: unknown;
}

/** Ids and flags the five expeditions each have one of. */
const SHARED = /^(charter|proof|arrival|deposit)(\.|$)/;

/** A deep copy with every id and flag of `SHARED` under the module's own name, and its town pinned down. */
function own<T>(x: T, prefix: string, town: string | null): T {
  const mine = (v: unknown) => (typeof v === "string" && SHARED.test(v) ? `${prefix}.${v}` : v);
  const walk = (v: unknown): unknown => {
    if (Array.isArray(v)) return v.map(walk);
    if (!v || typeof v !== "object") return v;
    const o = Object.fromEntries(Object.entries(v).map(([k, y]) => [k, ["id", "key", "flag", "event", "quest_id"].includes(k) ? mine(y) : walk(y)])) as Record<string, unknown>;
    // A rumour's flag is an object, with its key inside.
    if (typeof o.flag === "object") o.flag = walk(o.flag);
    if (town && o.pattern_type === "town_entered") o.town_id = town;
    if (town && o.on === "town") o.town = town;
    if (town && o.on === "action" && o.where === "town") o.where = { town };
    return o;
  };
  return walk(x) as T;
}

export interface Merged {
  events: BxEvent[];
  rumours: Rumour[];
}

/**
 * Add a module's contents to the world. `town` is where its people live, and `prefix` what its shared ids go
 * under. With `towns`, what its triggers wait to see brought home is taken in at any of those. Returns its
 * events, as they now are in the world, for the caller to change.
 */
export function merge(doc: AdventureDocument, bx: Sidecar, from: Module, prefix: string, town: string, towns: string[] = []): Merged {
  const p = payloadOf(doc);
  const q = own(payloadOf(from.adventure as AdventureDocument), prefix, town);
  const b = own(from.bx as Sidecar, prefix, town);
  const add = <T extends { id: string }>(what: string, to: T[], list: T[]) => {
    for (const x of list) {
      if (to.some((y) => y.id === x.id)) throw new Error(`Two modules have the ${what} "${x.id}".`);
      to.push(x);
    }
  };
  add("dungeon", p.dungeons, q.dungeons);
  add("monster", p.monsters as { id: string }[], q.monsters as { id: string }[]);
  add("item", p.items as { id: string }[], q.items as { id: string }[]);
  add("quest", p.quests, q.quests);
  add(
    "trigger",
    p.triggers,
    // A town_entered pattern means one town, so each of the others needs a trigger of its own.
    q.triggers.flatMap((t) => (towns.length && t.when.pattern_type === "town_entered" ? towns.map((x) => ({ ...t, id: `${t.id}-${x}`, when: { ...t.when, town_id: x } as typeof t.when })) : [t])),
  );
  for (const x of q.quests) Object.assign(x, { concludes_adventure: false, wins_on: "return" });
  add("event", (bx.events ??= []), b.events ?? []);
  const join = (to: Record<string, unknown>, list: object | undefined, what: string) => {
    for (const [k, v] of Object.entries(list ?? {})) {
      if (k in to) throw new Error(`Two modules have the ${what} "${k}".`);
      to[k] = v;
    }
  };
  join((bx.levels ??= {}), b.levels, "level");
  join((bx.set_pieces ??= {}), b.set_pieces, "set piece");
  join((bx.npcs ??= {}), b.npcs, "person");
  const art = (bx.art ??= {});
  for (const k of ["monsters", "items", "areas"] as const) if (b.art?.[k]) join((art[k] ??= {}), b.art[k], "drawing");
  if (b.svgs) join((bx.svgs ??= {}), b.svgs, "picture");
  return { events: b.events ?? [], rumours: b.rumours ?? [] };
}
