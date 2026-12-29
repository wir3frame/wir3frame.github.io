import type { AnyCommand, BxApi } from "../src/engine/api";
import type { AreaSpec } from "../src/engine/bxapi";
import { compileSetPiece, setBattlefieldCommand } from "../src/module/setpiece";
import type { Sidecar } from "../src/module/sidecar";
import { sendAsReferee } from "../src/module/runtime";
import { quickPartyCommand, tacticalOf } from "../src/game/tactical";
/**
 * Quick plays a room by the dice, so one loss proves little: after one, the room is fought on seeds up to
 * six, and has to be won on at least four of them. Push onto `seeds` while looping over it.
 */
export function moreSeeds(seeds: number[], result: string) {
  if (result.startsWith("game_over") && seeds.length < 6) while (seeds.length < 6) seeds.push(seeds.length + 1);
}
/** The wins a room needs of the seeds it was fought on: all of them, or four of six after a loss. */
export const winsNeeded = (fought: number) => (fought < 6 ? fought : 4);

/** Take the party into a set piece's room and start its battle on the module's field. Returns what went wrong, or null. */
export async function openBattle(api: BxApi, session_id: string, D: string, a: AreaSpec, bx: Sidecar, L = 1): Promise<string | null> {
  const path = { session_id };
  let view = await api.call("get_player_view", { path });
  const send = async (body: AnyCommand) => {
    const out = await api.call("send_command", { path, body, query: { include: "view" } });
    if (out.accepted) view = out.view!;
    return out;
  };
  // Into the room from outside it, through whichever way in is open.
  const inside = new Set(a.cells.map(([x, y]) => `${x},${y}`));
  let entered = false;
  for (const [x, y] of a.cells)
    for (const [dir, dx, dy] of [
      ["north", 0, -1],
      ["south", 0, 1],
      ["east", 1, 0],
      ["west", -1, 0],
    ] as const) {
      if (entered || inside.has(`${x - dx},${y - dy}`)) continue;
      const placed = await sendAsReferee(api, session_id, {
        command_type: "place_party",
        source: null,
        location: { kind: "dungeon", dungeon_id: D, level_number: L, position: [x - dx, y - dy], facing: dir },
      } as unknown as AnyCommand);
      if (!placed.outcome.accepted) continue;
      view = await api.call("get_player_view", { path });
      if (view.mode !== "exploring") {
        entered = true;
        continue;
      }
      // A locked door: the referee opens it, as the key would.
      await sendAsReferee(api, session_id, {
        command_type: "set_door_state",
        source: null,
        dungeon_id: D,
        level_number: L,
        x: x - dx,
        y: y - dy,
        direction: dir,
        open: true,
        wedged: null,
        discovered: true,
        unlocked: true,
        held_turns: null,
        hold_caster_level: null,
        wizard_lock_level: null,
      } as unknown as AnyCommand);
      view = await api.call("get_player_view", { path });
      if ((await send({ command_type: "move_party", direction: dir } as AnyCommand)).accepted && view.mode !== "exploring") entered = true;
    }
  const sp = bx!.set_pieces![`${D}:${L}:${a.id}`]!;
  const laid =
    view.mode === "encounter" || view.mode === "tactical" ? await sendAsReferee(api, session_id, setBattlefieldCommand(compileSetPiece(sp))) : null;
  if (!laid?.outcome.accepted) {
    return `set piece not laid out (${view.mode})`;
  }
  view = await api.call("get_player_view", { path });
  if (view.mode === "encounter") await send({ command_type: "engage_battle" } as AnyCommand);
  if (!tacticalOf(view)) {
    return `no battle (${view.mode})`;
  }
  return null;
}

/** Open the room's battle and play it on Quick to the end. */
export async function fightRoom(api: BxApi, session_id: string, D: string, a: AreaSpec, bx: Sidecar, L = 1) {
  const failed = await openBattle(api, session_id, D, a, bx, L);
  if (failed) return failed;
  const path = { session_id };
  let view = await api.call("get_player_view", { path });
  let n = 0;
  for (; tacticalOf(view) && n < 800; n++) {
    const c = await quickPartyCommand(api, session_id, view);
    if (!c) break;
    const out = await api.call("send_command", { path, body: c, query: { include: "view" } });
    if (out.accepted) view = out.view!;
  }
  return tacticalOf(view) ? `stuck after ${n}` : `${view.mode} ${view.party.filter((m) => m.current_hp > 0).length}/${view.party.length}`;
}
