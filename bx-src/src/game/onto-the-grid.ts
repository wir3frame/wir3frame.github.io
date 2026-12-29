import { carryEdition } from "../module/revisions";
// Games begun before BX fought every battle on the grid keep the rules they started with: a session's
// ruleset can't be changed. So an old game is moved over when it's opened: saved, its save document's
// ruleset set to grid battles, and restored as a new session in place of the old one. A fight under way
// on the old battle board can't be carried across, so it ends first with the party withdrawing (the
// monsters stay where they are, and are met again on the grid).
import type { BxApi, PlayerView } from "../engine/api";
import { sendAsReferee } from "../module/runtime";
import { rulesetFor } from "./tactical";

export interface Moved {
  /** The new session, in place of the old one. */
  id: string;
  /** Whether a battle on the old board was ended to move it. */
  leftFight: boolean;
}

/** Move this game onto grid battles if it isn't already; null when there was nothing to do. */
export async function ontoTheGrid(api: BxApi, sessionId: string): Promise<Moved | null> {
  const path = { session_id: sessionId };
  const ref = await api.call("get_referee_view", { path, role: "referee" });
  const rules = ref.ruleset as unknown as { combat_mode?: string; tactical_side_turns?: string };
  if (rules.combat_mode === "tactical") return null;
  const view = (await api.call("get_player_view", { path })) as PlayerView;
  let leftFight = false;
  if (view.mode === "battle") {
    const r = await sendAsReferee(api, sessionId, { command_type: "end_encounter", source: "bx:onto-the-grid", outcome: "departed", resolve_area: false } as never);
    if (!r.outcome.accepted) throw new Error("This game is in the middle of a battle on the old battle board, which BX no longer has, and the battle couldn't be ended.");
    leftFight = true;
  }
  const save = await api.call("save_session", { path, body: {} as never });
  const doc = (await api.call("get_save_document", { path: { save_id: save.id } })) as unknown as { payload: { run: { ruleset: Record<string, unknown> } } };
  const run = doc.payload.run; // saving writes the engine's own layout, whatever layout the game was stored in
  run.ruleset = { ...run.ruleset, ...rulesetFor(run.ruleset as never) };
  const imported = await api.call("import_save", { body: doc as never });
  const restored = await api.call("restore_save", { path: { save_id: imported.id }, body: {} as never });
  // The new session takes the old one's name, and the old one and the two saves made on the way go.
  const old = await api.call("get_session", { path });
  await carryEdition(old.adventure_id ?? sessionId, restored.id);
  if (old.name) await api.call("rename_session", { path: { session_id: restored.id }, body: { name: old.name } }).catch(() => undefined);
  for (const id of [save.id, imported.id]) await api.call("delete_save", { path: { save_id: id } }).catch(() => undefined);
  await api.call("delete_session", { path });
  return { id: restored.id, leftFight };
}
