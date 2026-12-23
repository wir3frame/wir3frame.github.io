// Three hirelings for a test party, one of each trade BX will offer: a fighter, a cleric and a thief.
import type { BxApi } from "../src/engine/api";
import { hire } from "../src/game/hiring";
import { premadeAt } from "../src/game/premades/pool";

export const HANDS = ["Sela", "Aldith", "Pip"];
export const TERMS = { wage_cp_per_day: 100, treasure_share_pct: 50 };

/** Hire them, each by the next character in the marching order. Returns their ids. */
export async function hireHands(api: BxApi, session_id: string, level = 1, names = HANDS): Promise<string[]> {
  const v = await api.call("get_player_view", { path: { session_id } });
  const ids: string[] = [];
  for (const [i, name] of names.entries()) {
    const doc = await premadeAt(name, level);
    if (!doc) throw new Error(`No premade called ${name}.`);
    ids.push(await hire(api, session_id, doc, v.party[i % v.party.length]!.id, TERMS));
  }
  return ids;
}
