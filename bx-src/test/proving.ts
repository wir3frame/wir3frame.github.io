// Helpers for trials in The Proving Grounds (src/game/adventures/proving-source.ts): a ninth-level
// party, and a game in the hall with a torch lit, ready to step into a set piece.
import { expect } from "vitest";
import type { AnyCommand, BxApi } from "../src/engine/api";
import { sendAsReferee } from "../src/module/runtime";
import { PROVING_DUNGEON, SET_PIECES, type SetPiece } from "../src/game/adventures/proving-source";

const RULES = { combat_mode: "tactical", tactical_side_turns: "combatants" } as const;

/** A party for the trials: a fighter, a cleric and a magic-user, at 9th level, with a torch lit. */
export async function provingParty(api: BxApi) {
  const out: string[] = [];
  for (const [name, class_id] of [
    ["Brakka", "fighter"],
    ["Osric", "cleric"],
    ["Imra", "magic_user"],
  ] as const)
    out.push(
      (
        await api.call("create_character", {
          body: { name, class_id, alignment: "lawful", purchases: [], equip_item_ids: [], ...(class_id === "magic_user" ? { starting_spell_ids: ["sleep"] } : {}) } as never,
        })
      ).id,
    );
  return out;
}

/** A game in The Proving Grounds, the party levelled and lit, standing in the hall. */
export async function startTrial(api: BxApi, adventureId: string, characters: string[], seed = 3) {
  const s = await api.call("create_session", { body: { adventure_id: adventureId, character_ids: characters, seed, ruleset: RULES }, role: "referee" });
  const sid = s.id;
  const path = { session_id: sid };
  const ref = async (c: Record<string, unknown>) => {
    const r = await sendAsReferee(api, sid, { source: null, ...c } as AnyCommand);
    expect(r.outcome.accepted, `${String(c.command_type)}: ${JSON.stringify(r.outcome.rejections)}`).toBe(true);
    return r.outcome;
  };
  const send = async (c: Record<string, unknown>, ok = true) => {
    const o = await api.call("send_command", { path, body: c as AnyCommand, query: { include: "view" } });
    if (ok) expect(o.accepted, `${String(c.command_type)}: ${JSON.stringify(o.rejections)}`).toBe(true);
    return o;
  };
  const ids = (await send({ command_type: "enter_dungeon", dungeon_id: PROVING_DUNGEON })).view!.party.map((m) => m.id);
  for (const id of ids)
    for (const amount of [3000, 6000, 12000, 25000, 50000, 100000, 150000, 250000]) await sendAsReferee(api, sid, { command_type: "award_xp", source: null, character_id: id, amount } as AnyCommand);
  for (const item_id of ["torch", "tinder_box"]) await ref({ command_type: "grant_item", character_id: ids[0], item_id, quantity: 1, spell_ids: [] });
  await send({ command_type: "light_source", character_id: ids[0], item_id: "torch", until_lit: true });
  /** Step into a set piece and engage: the battle on the grid. */
  const enter = async (piece: SetPiece) => {
    const { from, dir } = SET_PIECES[piece];
    await ref({ command_type: "place_party", location: { kind: "dungeon", dungeon_id: PROVING_DUNGEON, level_number: 1, position: from, facing: dir } });
    let o = await send({ command_type: "move_party", direction: dir });
    if (o.view!.mode === "encounter") o = await send({ command_type: "engage_battle" });
    return o.view!;
  };
  /** Give a member an item, identified: a spell scroll, a wand, a flask. */
  const give = async (who: string, item_id: string, spell_ids: string[] = []) => {
    const held = async () => {
      const v = await api.call("get_player_view", { path });
      return (v.party.find((x) => x.id === who)!.inventory as { items?: { instance_id: string; template?: { id?: string } }[] }).items ?? [];
    };
    const had = new Set((await held()).map((i) => i.instance_id));
    await ref({ command_type: "grant_item", character_id: who, item_id, quantity: 1, spell_ids });
    const now = await held();
    // A magic item is a new instance; gear (a flask) is named by its template.
    const inst = now.find((i) => i.instance_id && !had.has(i.instance_id))?.instance_id ?? item_id;
    // A magic item comes unidentified; the trials need to know what they hold.
    if (inst.startsWith("magic")) await ref({ command_type: "identify_item", character_id: who, item_id: inst });
    return inst;
  };
  return { sid, path, ids, ref, send, enter, give };
}
