// What a new player needs on first visit: the sample adventures installed, and a sample party.
import type { BxApi } from "../engine/api";
import { registerBundled } from "../module/bxmod";
import type { Sidecar } from "../module/sidecar";
import sunstone from "./adventures/sunstone.bxmod.json";

/** The adventures BX ships, with their sidecars: just the Sunstone. Installed once, matched by name. */
const BUNDLED: { doc: { payload: { name: string } }; bx?: Sidecar }[] = [
  { doc: sunstone.adventure, bx: sunstone.bx as unknown as Sidecar },
];

/** Adventures earlier versions of BX installed on first boot and no longer ship: removed on boot. */
const RETIRED = new Set(["The Chapel Under the Hill", "The Bell of Greyfen"]);

/** Is this one of the adventures BX installs itself (so deleting it only lasts until the next boot)? */
export const isBundled = (name: string) => BUNDLED.some((b) => b.doc.payload.name === name);

export async function installBundledAdventures(api: BxApi) {
  for (const b of BUNDLED) if (b.bx) registerBundled(b.bx);
  const have = await api.call("list_adventures", { query: { limit: 200 } });
  for (const a of have.items) if (a.id && RETIRED.has(a.name)) await api.call("delete_adventure", { path: { adventure_id: a.id } });
  const names = new Set(have.items.map((a) => a.name));
  for (const { doc } of BUNDLED) {
    if (names.has(doc.payload.name)) continue;
    await api.call("upload_adventure", { body: doc as unknown as Record<string, unknown> });
  }
}

interface Recruit {
  name: string;
  class_id: string;
  alignment: "lawful" | "neutral" | "chaotic";
  /** Bought and equipped (armour, weapon). */
  equip: string[];
  /** Bought and carried, if the purse allows. */
  carry: string[];
  spells?: string[];
}

/** A balanced first party: a fighter with the torches, a cleric, a thief with tools, an elf. */
const SAMPLE: Recruit[] = [
  { name: "Brenna", class_id: "fighter", alignment: "lawful", equip: ["chain_mail", "sword"], carry: ["torch", "tinder_box"] },
  { name: "Tomas", class_id: "cleric", alignment: "lawful", equip: ["leather", "mace"], carry: ["torch"] },
  { name: "Wren", class_id: "thief", alignment: "neutral", equip: ["leather", "dagger"], carry: ["thieves_tools"] },
  { name: "Ilse", class_id: "elf", alignment: "neutral", equip: ["leather", "sword"], carry: [], spells: ["sleep"] },
];

/**
 * Create the sample party and return its ids in marching order. Starting gold is rolled, so a
 * member who can't afford the whole kit gives up heavy armour first, then extras.
 */
export async function createSampleParty(api: BxApi): Promise<string[]> {
  const ids: string[] = [];
  for (const r of SAMPLE) {
    // Light and tools matter more than heavy armour, so armour goes first.
    const weapon = r.equip.slice(1);
    const kits = [
      [...r.equip, ...r.carry],
      ["leather", ...weapon, ...r.carry],
      [...weapon, ...r.carry],
      ["leather", ...weapon, ...r.carry.slice(0, 1)],
      ["leather", ...weapon],
      [],
    ];
    let made: string | null = null;
    let lastError: unknown = null;
    for (const kit of kits) {
      try {
        const c = await api.call("create_character", {
          body: {
            name: r.name,
            class_id: r.class_id,
            alignment: r.alignment,
            purchases: kit.map((item_id) => ({ item_id })),
            equip_item_ids: kit.filter((id) => r.equip.includes(id) || id === "leather"),
            ...(r.spells ? { starting_spell_ids: r.spells } : {}),
          },
        });
        made = c.id;
        break;
      } catch (e) {
        lastError = e;
      }
    }
    if (!made) throw lastError;
    ids.push(made);
  }
  return ids;
}
