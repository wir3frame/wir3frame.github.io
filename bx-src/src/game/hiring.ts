// Taking on a hireling (see company.ts for who counts as one).
import type { AnyCommand, BxApi, PlayerView } from "../engine/api";
import { sendAsReferee } from "../module/runtime";
import { characters, hirelings, MAX_HIRELINGS } from "./company";

/** What a hireling is promised: a wage each day, and a share of treasure, where a character's is 100. */
export interface Terms {
  wage_cp_per_day: number;
  treasure_share_pct: number;
}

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
  const send = async (cmd: Record<string, unknown>) => (await sendAsReferee(api, session_id, { source: null, ...cmd } as unknown as AnyCommand)).outcome;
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
