// One company from third level to seventh in "The Day the Lake Went Out", through the engine and the module's own
// events: with only what the story asks for, with everything there is to find, and from the bottom up. The referee
// stands in for the marching and the fighting: nobody wanders, and each last room is walked into and its foes sent away.
import { expect } from "vitest";
import type { AnyCommand, PlayerView } from "../src/engine/api";
import { payloadOf } from "../src/editor/model";
import { DOORS, type DoorId, TOWNS } from "../src/game/adventures/lake/map";
import { known } from "../src/game/adventures/lake/places";
import { buildLake } from "../src/game/adventures/lake/source";
import { ENDING, READINGS } from "../src/game/adventures/lake/tales";
import { importPremade, premadeAt } from "../src/game/premades/pool";
import { EventRuntime, type EventUI, type Page, sendAsReferee } from "../src/module/runtime";
import { playable } from "../src/module/seaworld";
import { siteDone } from "../src/module/site";
import { bootNodeEngine } from "./node-engine";
import { SIX } from "./premade-party";
import { allFoes } from "./sites";

export async function company() {
  const { api } = await bootNodeEngine();
  const { doc, bx } = buildLake(await allFoes(api));
  const p = payloadOf(doc);
  for (const z of p.setting!.region.zones) z.chance_in_six = 0;
  const character_ids: string[] = [];
  for (const name of SIX) character_ids.push(await importPremade(api, (await premadeAt(name, 3))!));
  const up = await api.call("upload_adventure", { body: playable(doc, bx) as never, role: "referee" });
  const s = await api.call("create_session", { body: { adventure_id: up.id!, character_ids, seed: 7, ruleset: { combat_mode: "tactical", encumbrance: "none" } } as never, role: "referee" });
  const path = { session_id: s.id };
  const game = { v: (await api.call("get_player_view", { path })) as PlayerView, pages: [] as Page[], prefer: [] as string[], first: false };
  const refresh = async () => void (game.v = await api.call("get_player_view", { path }));
  const ui: EventUI = {
    page: async (x) => {
      game.pages.push(x);
      const i = game.prefer.map((want) => (x.buttons ?? []).indexOf(want)).find((n) => n >= 0);
      return i ?? (game.first ? 0 : Math.max(0, (x.buttons?.length ?? 1) - 1)); // the last choice is the quiet one
    },
    input: async () => "",
    pickMember: async (_x, m) => m[0]!.id,
  };
  const referee = async (cmd: Record<string, unknown>) => {
    const { outcome } = await sendAsReferee(api, s.id, { source: null, ...cmd } as unknown as AnyCommand);
    expect(outcome.accepted, `${JSON.stringify(cmd)} ${JSON.stringify(outcome.rejections)}`).toBe(true);
    await refresh();
    return outcome;
  };
  const events = new EventRuntime({ api, sessionId: () => s.id, view: () => game.v, say: () => undefined, referee: (cmd) => referee(cmd as never) }, bx, ui);
  await events.opened();
  const settle = async () => {
    await events.afterChange();
    if (["encounter", "tactical", "battle"].includes(game.v.mode)) {
      await referee({ command_type: "end_encounter", outcome: "departed" });
      await events.afterChange();
    }
    expect(events.broken).toBe(null);
  };
  const send = async (body: Record<string, unknown>) => {
    const o = await api.call("send_command", { path, query: { include: "view" }, body: body as AnyCommand });
    expect(o.accepted, `${JSON.stringify(body)} ${JSON.stringify(o.rejections)}`).toBe(true);
    game.v = o.view!;
    await settle();
  };
  const goTo = async (hex: string) => {
    if (game.v.mode === "town") await send({ command_type: "set_out" });
    await referee({ command_type: "place_party", location: { kind: "wilderness" }, hex });
    await settle();
  };
  const town = async (id: string) => {
    if (game.v.mode === "town" && game.v.location.town_id === id) return;
    await goTo(TOWNS.find((t) => t.id === id)!.at);
    await send({ command_type: "enter_town" });
  };
  const talk = async (id: string, ...buttons: string[]) => {
    game.prefer = buttons;
    expect(
      events.actions().map((a) => a.id),
      `${id} in ${game.v.town_name}`,
    ).toContain(id);
    await events.runAction(id);
    game.prefer = [];
    await refresh();
  };
  const flag = (key: string) => events.flag(key);
  /** Into the last room of a dungeon and out again. With `spoils`, all its treasure and monsters are worth is shared out. */
  const delve = async (id: DoorId, spoils: boolean) => {
    await goTo(DOORS[id]);
    expect(flag(known(id)), `${id} isn't on the map`).toBe(true);
    await send({ command_type: "enter_dungeon", dungeon_id: id });
    const d = p.dungeons.find((x) => x.id === id)!;
    if (spoils) {
      let sum = 0;
      for (const a of d.levels.flatMap((l) => l.areas)) {
        for (const m of a.encounter?.monsters ?? []) sum += ((await api.call("get_monster", { path: { monster_id: m.template_id } })) as unknown as { xp: number }).xp * m.count_fixed!;
        for (const f of a.features) sum += f.coins.gp + f.coins.sp / 10 + f.valuables.reduce((n, v) => n + v.value_gp, 0);
      }
      for (const m of game.v.party) await referee({ command_type: "award_xp", character_id: m.id, amount: Math.round(sum / 6) });
    }
    const won = bx.events!.find((e) => bx.sites![id]!.built.events.includes(e.id) && e.trigger.on === "area")!.trigger as { level: number; area: string };
    const cells = d.levels[won.level - 1]!.areas.find((a) => a.id === won.area)!.cells;
    for (const position of cells) {
      const { outcome } = await sendAsReferee(api, s.id, {
        command_type: "place_party",
        source: null,
        location: { kind: "dungeon", dungeon_id: id, level_number: won.level, position, facing: "north" },
      } as unknown as AnyCommand);
      if (outcome.accepted) break;
    }
    await refresh();
    await settle();
    expect(flag(siteDone(id)), `${id} was never won`).toBe(true);
    if (game.v.mode !== "victory") await goTo(DOORS[id]);
  };
  const levels = () => game.v.party.map((m) => m.level);
  return { api, bx, game, town, talk, delve, goTo, flag, levels };
}

export const read = async (g: Awaited<ReturnType<typeof company>>, i: number, sites: DoorId[], spoils: boolean) => {
  const r = READINGS[i]!;
  await g.town(r.town);
  await g.talk(r.id);
  for (const s of r.sites) expect(g.flag(known(s)), `${r.npc} says nothing of ${s}`).toBe(true);
  for (const s of sites) await g.delve(s, spoils);
  await g.town(r.town);
  await g.talk(r.id);
  expect(g.flag(`${r.id}.done`), r.id).toBe(true);
  // Asking again teaches nothing new. After the third reading Miss Amory talks of the wheels instead.
  if (i !== 2) {
    const before = g.game.v.party.map((m) => m.xp);
    await g.talk(r.id);
    expect(g.game.v.party.map((m) => m.xp)).toEqual(before);
  }
};
export const finish = async (g: Awaited<ReturnType<typeof company>>, ending: number, spoils: boolean) => {
  g.game.prefer = [ENDING.choices[ending]!.label];
  await g.delve("plug", spoils);
  expect(g.flag("lake.fate")).toBe(ENDING.choices[ending]!.id);
  expect(g.game.v.mode).toBe("victory");
};
