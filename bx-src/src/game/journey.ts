import type { BxApi } from "../engine/api";
import type { Character, Inventory, Party } from "../engine/bxapi";
import { sidecarFor } from "../module/bxmod";
import { gpWorth } from "./sheet";
import { rulesetFor } from "./tactical";

const worth = (p: Inventory["purse"]) => Math.round(gpWorth(p as unknown as Record<string, number>) * 100);
const living = (m: Character) => m.current_hp > 0;

/**
 * The characters as they travel on, once the party has parted from its hirelings: a party document has
 * no terms of hire, so they'd arrive as characters. What a hireling holds that the engine would hand
 * over on parting (coins, gems, jewellery and magic) goes to their employer, and the party pays what
 * they're owed, the employer first, as far as the coin goes. The engine ends passing effects (a curse's
 * or a hungry day's penalty) when the party starts its next adventure, and puts back what worn magic does.
 */
export function partFromHirelings(party: Pick<Party, "members" | "retainers">): Character[] {
  // The engine leaves the list out when nobody is hired, whatever its schema says.
  const hired = party.retainers ?? [];
  const members = structuredClone(party.members) as Character[];
  const characters = members.filter((m) => !hired.some((r) => r.member_id === m.id));
  for (const r of hired) {
    const hand = members.find((m) => m.id === r.member_id);
    const boss = characters.find((m) => m.id === r.employer_id) ?? characters[0];
    if (!hand || !boss) continue;
    const { purse, items, valuables, worn_armour, shield, wielded, rings } = hand.inventory;
    for (const coin of ["pp", "gp", "ep", "sp", "cp"] as const) boss.inventory.purse[coin] += purse[coin];
    boss.inventory.valuables.push(...valuables);
    boss.inventory.items.push(...[...items, worn_armour, shield, ...wielded, ...(rings ?? [])].filter((i) => i?.instance_type === "magic_item").map((i) => i!));
  }
  for (const r of hired) {
    const hand = members.find((m) => m.id === r.member_id);
    if (!hand || !living(hand) || r.deserting) continue;
    let due = r.owed_cp;
    for (const m of [...characters].sort((a, b) => Number(b.id === r.employer_id) - Number(a.id === r.employer_id))) {
      const has = worth(m.inventory.purse);
      const pays = Math.min(due, has);
      if (!pays) continue;
      const left = has - pays;
      m.inventory.purse = { pp: 0, gp: Math.floor(left / 100), ep: 0, sp: Math.floor((left % 100) / 10), cp: left % 10 };
      due -= pays;
    }
  }
  return characters;
}

// The roster contains the original builds. Only the completed session has the
// final character sheets, including true item identities and unspent treasure.
export async function carryParty(api: BxApi, session_id: string, destination: { id: string; name: string }) {
  const source = await api.call("get_referee_view", { path: { session_id }, role: "referee" });
  if (source.mode !== "victory") throw new Error("Finish this adventure before travelling on.");
  if (source.adventure.name === destination.name) throw new Error("Choose a different adventure.");
  const characters = partFromHirelings(source.party);
  return api.call("create_session", {
    role: "referee",
    body: {
      adventure_id: destination.id,
      party_document: { kind: "party", schema_version: 1, engine_version: "2.36.0", payload: { characters } },
      ruleset: rulesetFor(sidecarFor(destination.name)?.ruleset),
    },
  });
}
