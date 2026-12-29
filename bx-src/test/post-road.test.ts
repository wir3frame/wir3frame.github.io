import { readFileSync, writeFileSync } from "node:fs";
import { it, expect } from "vitest";
import { buildPostRoad } from "../src/game/adventures/post-road";
import { catalogs, pack } from "../src/module/bxmod";
import { validateSidecar } from "../src/module/sidecar";
import { bootNodeEngine } from "./node-engine";
import { allFoes } from "./sites";
it("ships the engine-validated Winter Circuit", async () => {
  const { api } = await bootNodeEngine();
  const { doc, bx } = buildPostRoad(await allFoes(api));
  const result = await api.call("validate_adventure", { body: doc as never });
  expect(result.valid, JSON.stringify(result).slice(0, 1600)).toBe(true);
  expect(validateSidecar(bx, doc, await catalogs(api))).toEqual([]);
  const file = new URL("../src/game/adventures/post-road.bxmod.json", import.meta.url);
  const data = JSON.stringify(pack(doc, bx)) + "\n";
  if (process.env.UPDATE_MODULE) writeFileSync(file, data);
  expect(readFileSync(file, "utf8") === data).toBe(true);
}, 120000);

import type { AnyCommand, PlayerView } from "../src/engine/api";
import { payloadOf } from "../src/editor/model";
import { posts } from "../src/game/adventures/post-road";
import { directionTo } from "../src/hex/geometry";
import { playable } from "../src/module/seaworld";
import { EventRuntime, type EventUI, type Page, sendAsReferee } from "../src/module/runtime";
import { siteDone } from "../src/module/site";
import { SIX } from "./premade-party";
import { importPremade, premadeAt } from "../src/game/premades/pool";

// Travel the actual roads with wandering encounters disabled. Substitute the
// boss flag for combat, testing both extremes of the available treasure and monster XP.
it.each([false, true])(
  "wins with six level seven couriers (all loot and foes: %s)",
  async (loot) => {
    const { api } = await bootNodeEngine();
    const { doc, bx } = buildPostRoad(await allFoes(api));
    const ids = [];
    for (const name of SIX) ids.push(await importPremade(api, (await premadeAt(name, 3))!));
    const p = payloadOf(doc);
    for (const z of p.setting!.region.zones) z.chance_in_six = 0;
    const region = p.setting!.region;
    const up = await api.call("upload_adventure", { body: playable(doc, bx) as never, role: "referee" });
    const s = await api.call("create_session", {
      body: { adventure_id: up.id!, character_ids: ids, seed: 7, ruleset: { combat_mode: "tactical", encumbrance: "none" } } as never,
      role: "referee",
    });
    const path = { session_id: s.id };
    const game = { v: (await api.call("get_player_view", { path })) as PlayerView, pages: [] as Page[] };
    const refresh = async () => void (game.v = await api.call("get_player_view", { path }));
    let prefer: string[] = [];
    const ui: EventUI = {
      page: async (x) => {
        game.pages.push(x);
        const i = prefer.map((want) => (x.buttons ?? []).indexOf(want)).find((n) => n >= 0);
        return i ?? Math.max(0, (x.buttons?.length ?? 1) - 1); // the last choice is always the quiet one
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
    /** The same for every member: only a module's own events may say "@party". */
    const each = async (cmd: Record<string, unknown>) => {
      for (const m of game.v.party) await referee({ ...cmd, character_id: m.id });
    };
    const events = new EventRuntime(
      { api, sessionId: () => s.id, view: () => game.v, say: () => undefined, referee: (cmd) => referee(cmd as never) },
      bx,
      ui,
    );
    await events.opened();
    const send = async (body: Record<string, unknown>) => {
      const o = await api.call("send_command", { path, query: { include: "view" }, body: body as AnyCommand });
      expect(o.accepted, `${JSON.stringify(body)} ${JSON.stringify(o.rejections)}`).toBe(true);
      game.v = o.view!;
      await events.afterChange();
      // Something a place's own scene woke: that's for other tests.
      if (game.v.mode === "encounter" || game.v.mode === "tactical" || game.v.mode === "battle") {
        await referee({ command_type: "end_encounter", outcome: "departed" });
        await events.afterChange();
      }
      return o;
    };
    const set = (key: string) => referee({ command_type: "set_flag", key, value: true }).then(() => events.afterChange());

    let at: string = posts[0].home;
    const walk = async (from: string, to: string) => {
      const way = region.routes.find((r) => r.path.includes(from) && r.path.includes(to))!.path;
      const route = way[0] === from ? way.slice(1) : way.slice(0, -1).reverse();
      if (game.v.mode === "town") await send({ command_type: "set_out" });
      for (const next of route) {
        for (let i = 0; ; i++) {
          expect(i, `marching ${at} to ${next}`).toBeLessThan(12);
          const o = await api.call("send_command", {
            path,
            query: { include: "view" },
            body: { command_type: "travel", direction: directionTo(at, next, 12, 10)! } as AnyCommand,
          });
          if (!o.accepted) {
            await send({ command_type: "rest", kind: "night" });
            continue;
          }
          game.v = o.view!;
          if (o.events.some((e) => e.code === "travel.march.arrived")) break;
        }
        // Off the road a company can go astray: put it right, since this one has a story to get on with.
        if ((game.v.travel as { at: string }).at !== next || game.v.travel!.moves.length === 0)
          await referee({ command_type: "place_party", location: { kind: "wilderness" }, hex: next });
        at = next;
        await events.afterChange();
        if (game.v.mode !== "traveling") await referee({ command_type: "end_encounter", outcome: "departed" });
        await events.afterChange();
      }
    };

    await each({ command_type: "grant_item", item_id: "rations_iron", quantity: 8, spell_ids: [] });
    for (const [i, x] of posts.entries()) {
      if (i) {
        await walk(at, x.home);
        await send({ command_type: "enter_town" });
      }
      const action = "post-" + x.id;
      expect(events.actions().map((a) => a.id)).toContain(action);
      await events.runAction(action);
      await walk(x.home, x.at);
      await send({ command_type: "enter_dungeon", dungeon_id: x.id });
      if (loot) {
        let sum = 0;
        for (const l of p.dungeons.find((d) => d.id === x.id)!.levels)
          for (const a of l.areas) {
            for (const m of a.encounter?.monsters ?? []) {
              const foe = (await api.call("get_monster", { path: { monster_id: m.template_id } })) as unknown as { xp: number };
              sum += foe.xp * m.count_fixed!;
            }
            for (const f of a.features) sum += f.coins.gp + f.coins.sp / 10 + f.valuables.reduce((v, t) => v + t.value_gp, 0);
          }
        await each({ command_type: "award_xp", amount: Math.round(sum / 6) });
      }
      await set(siteDone(x.id));
      await referee({ command_type: "place_party", location: { kind: "wilderness" }, hex: at });
      await walk(x.at, x.home);
      await send({ command_type: "enter_town" });
      await events.runAction(action);
      await refresh();
      expect(
        game.v.party.map((m) => m.level),
        JSON.stringify(game.v.party.map((m) => [m.class_id, m.level, m.xp, m.xp_next_level])),
      ).toEqual(Array(6).fill(i + 4));
      if (i < 3) {
        const before = game.v.party.map((m) => m.xp);
        await events.runAction(action);
        expect(game.v.party.map((m) => m.xp)).toEqual(before);
      }
    }
    expect(game.v.mode).toBe("victory");
  },
  180000,
);
