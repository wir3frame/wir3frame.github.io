import { carryParty } from "../src/game/journey";
import { longyear } from "../src/game/adventures/longyear";
import { readFileSync, writeFileSync } from "node:fs";
import { expect, it } from "vitest";
import { bootNodeEngine } from "./node-engine";
import { buildExpedition } from "../src/game/adventures/expedition";
import { lowwater } from "../src/game/adventures/lowwater";
import { honeycomb } from "../src/game/adventures/honeycomb";
import { catalogs, pack, unpack } from "../src/module/bxmod";
import { closeSetPieceCells, levelSetPieces } from "../src/module/setpiece-place";
import { validateSidecar } from "../src/module/sidecar";
import { setPieceProblems } from "../src/module/setpiece";
import { edgeKey } from "../src/view3d/map";
import { payloadOf } from "../src/editor/model";
import { encore } from "../src/game/adventures/encore";
import { stormrent } from "../src/game/adventures/stormrent";
import { fightRoom } from "./expedition-battle";
import { SIX } from "./premade-party";
import { premadeAt, importPremade } from "../src/game/premades/pool";
import { rulesetFor } from "../src/game/tactical";
import { EventRuntime, sendAsReferee } from "../src/module/runtime";
import type { AnyCommand, BxApi } from "../src/engine/api";
// UPDATE_EXPEDITIONS=1 npm exec -- vitest run test/expeditions.test.ts -t builds
const sites = [lowwater, honeycomb, encore, stormrent, longyear];
const file = (id: string) => new URL("../src/game/adventures/" + id + ".bxmod.json", import.meta.url);
it("builds the standalone adventures and checks their installed maps, encounters and income", async () => {
  const { api } = await bootNodeEngine();
  const values = new Map<string, number>();
  for (let offset = 0; ; offset += 200) {
    const page = await api.call("list_monsters", { query: { limit: 200, offset } });
    for (const m of page.items) values.set(m.id, m.xp);
    if (values.size >= page.total) break;
  }
  const library = await catalogs(api);
  const gear = await api.call("get_equipment_item", { path: { item_id: "crowbar" } });
  for (const s of sites) {
    const base = await api.call("get_monster", { path: { monster_id: s.boss[0] } });
    const { doc, bx } = buildExpedition(s, gear as never, base as never, values);
    const installed = closeSetPieceCells(doc, bx);
    for (const adventure of [doc, installed]) {
      const check = await api.call("validate_adventure", { body: adventure as never });
      expect(check.valid, JSON.stringify(check).slice(0, 1200)).toBe(true);
      expect(check.unknown_fields).toEqual([]);
    }
    const problems = validateSidecar(bx, doc, library).filter((i) => i.level === "error");
    expect(problems).toEqual([]);
    const p = payloadOf(installed),
      d = p.dungeons[0]!,
      l = d.levels[0]!;
    expect(p.dungeons).toHaveLength(1);
    expect(d.levels).toHaveLength(1);
    expect(p.quests).toHaveLength(3);
    const seen = new Set<string>(),
      todo = [l.entrance as [number, number]];
    while (todo.length) {
      const [x, y] = todo.pop()!;
      if (seen.has([x, y].join())) continue;
      seen.add([x, y].join());
      for (const [dir, dx, dy] of [
        ["north", 0, -1],
        ["south", 0, 1],
        ["east", 1, 0],
        ["west", -1, 0],
      ] as const) {
        const edge = l.edges[edgeKey(x, y, dir)];
        if (edge && edge.door?.kind !== "secret") todo.push([x + dx, y + dy]);
      }
    }
    let haul = 0,
      xp = 0,
      hidden = 0;
    const closed = levelSetPieces(l, d.id, bx).closed;
    for (const a of l.areas) {
      expect(setPieceProblems(bx.set_pieces?.[d.id + ":1:" + a.id]), a.name).toEqual([]);
      for (const xy of a.cells) if (!closed.has(xy.join())) expect(seen.has(xy.join()), a.name + " " + xy).toBe(true);
      for (const f of a.features) {
        const gp = f.coins.gp + f.valuables.reduce((n, v) => n + v.value_gp, 0);
        haul += gp;
        if (f.hidden) hidden += gp;
      }
      for (const m of a.encounter?.monsters ?? []) xp += (m.count_fixed ?? 0) * (values.get(m.template_id) ?? base.xp);
    }
    const quests = p.quests.flatMap((q) => q.rewards).reduce((n, r) => n + (r as { amount: number }).amount, 0);
    const need = 2000 * 2 ** (s.level - 2),
      full = (haul + xp) / 6 + quests;
    console.log(s.id, { haul, xp, quests, full });
    expect(full).toBeLessThan(need * 1.16);
    expect(full - hidden / 6).toBeGreaterThan(need);
    const text = JSON.stringify(pack(doc, bx), null, 1) + "\n";
    if (process.env.UPDATE_EXPEDITIONS) writeFileSync(file(s.id), text);
    expect(readFileSync(file(s.id), "utf8") === text).toBe(true);
  }
}, 120000);

async function six(api: BxApi, level: number, learned = false) {
  const ids: string[] = [];
  for (const name of SIX) {
    const pc = (await premadeAt(name, level))!;
    ids.push(await importPremade(api, learned && pc.class_id === "magic_user" ? { ...pc, spell_book: ["magic_missile"] } : pc));
  }
  return ids;
}
for (const site of sites)
  it(
    "fights each room in " + site.id + " with six level " + site.level + " premades",
    async () => {
      const { player: api } = await bootNodeEngine();
      const { adventure, bx } = unpack(readFileSync(file(site.id), "utf8"));
      const info = await api.call("upload_adventure", { body: closeSetPieceCells(adventure, bx) as never, role: "referee" });
      const character_ids = await six(api, site.level);
      const results: Record<string, string[]> = {};
      for (const a of payloadOf(adventure).dungeons[0]!.levels[0]!.areas) {
        if (!a.encounter) continue;
        const boss = a.name === site.rooms.J!.name;
        const runs: string[] = (results[a.id] = []);
        for (const seed of boss ? [1, 2, 3, 4] : [1, 2]) {
          const s = await api.call("create_session", {
            body: { adventure_id: info.id!, character_ids, seed, ruleset: rulesetFor(bx?.ruleset) },
            role: "referee",
          });
          const path = { session_id: s.id };
          const enter = await api.call("send_command", {
            path,
            body: { command_type: "enter_dungeon", dungeon_id: site.id } as AnyCommand,
            query: { include: "view" },
          });
          expect(enter.accepted, JSON.stringify(enter.rejections)).toBe(true);
          for (const m of [enter.view!.party[0]!, enter.view!.party[2]!]) {
            for (const item_id of ["torch", "tinder_box"])
              await sendAsReferee(api, s.id, {
                command_type: "grant_item",
                source: null,
                character_id: m.id,
                item_id,
                quantity: 1,
                spell_ids: [],
              } as AnyCommand);
            await api.call("send_command", {
              path,
              body: { command_type: "light_source", character_id: m.id, item_id: "torch", until_lit: true } as AnyCommand,
            });
          }
          runs.push(await fightRoom(api, s.id, site.id, a, bx!));
        }
        console.log(site.id, a.name, runs);
        expect
          .soft(
            runs.every((r) => /^(exploring|game_over)/.test(r)),
            JSON.stringify(results),
          )
          .toBe(true);
        expect.soft(runs.filter((r) => r.startsWith("exploring")).length, JSON.stringify(results)).toBeGreaterThanOrEqual(2);
      }
    },
    600000,
  );

for (const site of sites)
  it(
    "completes the jobs and charter in " + site.id + " and levels the mixed party",
    async () => {
      const { player: api } = await bootNodeEngine();
      const { adventure, bx } = unpack(readFileSync(file(site.id), "utf8"));
      const doc = closeSetPieceCells(adventure, bx);
      const info = await api.call("upload_adventure", { body: doc as never, role: "referee" });
      const character_ids = await six(api, site.level, true);
      const session = await api.call("create_session", {
        body: { adventure_id: info.id!, character_ids, seed: 9, ruleset: rulesetFor(bx?.ruleset) },
        role: "referee",
      });
      const path = { session_id: session.id },
        D = site.id;
      let view = await api.call("get_player_view", { path });
      const errors: string[] = [];
      const host = {
        api,
        sessionId: () => session.id,
        view: () => view,
        async referee(cmd: AnyCommand) {
          const r = await sendAsReferee(api, session.id, cmd);
          expect(r.outcome.accepted, JSON.stringify(r.outcome.rejections)).toBe(true);
          view = await api.call("get_player_view", { path });
          return r.outcome;
        },
        say: (text: string) => {
          errors.push(text);
        },
      };
      const rt = new EventRuntime(host, bx!, {
        async page(page) {
          const correct = site.jobs.find((j) => j.prompt === page.text);
          return correct ? page.buttons.indexOf(correct.choices[0]) : 0;
        },
        async input() {
          return "";
        },
        async pickMember() {
          return null;
        },
      });
      const send = async (body: Record<string, unknown>) => {
        const o = await api.call("send_command", { path, body: body as AnyCommand, query: { include: "view" } });
        expect(o.accepted, body.command_type + " " + JSON.stringify(o.rejections)).toBe(true);
        view = o.view!;
        await rt.afterChange();
      };
      const place = async (position: number[]) => {
        await host.referee({
          command_type: "place_party",
          source: null,
          location: { kind: "dungeon", dungeon_id: D, level_number: 1, position, facing: "north" },
        } as unknown as AnyCommand);
        await rt.afterChange();
      };
      await rt.opened();
      for (const [id] of [site.patron, ...site.jobs.map((j) => j.patron)]) await rt.runAction(id);
      expect(errors).toEqual([]);
      expect(view.quests).toHaveLength(3);
      await send({ command_type: "enter_dungeon", dungeon_id: D });
      const level = payloadOf(doc).dungeons[0]!.levels[0]!;
      const closed = levelSetPieces(level, D, bx).closed;
      for (const a of level.areas) {
        if (a.encounter)
          await host.referee({ command_type: "resolve_area", source: null, dungeon_id: D, level_number: 1, area_id: a.id } as AnyCommand);
        await place(a.cells.find((c) => !closed.has(c.join()))!);
        for (const job of site.jobs)
          if (site.rooms[job.room]!.name === a.name) {
            const action = rt.actions().find((a) => a.label === job.action);
            expect(action, job.title).toBeDefined();
            await rt.runAction(action!.id);
            expect(errors).toEqual([]);
            expect(rt.actions().some((a) => a.id === action!.id)).toBe(false);
          }
        for (const f of a.features) if (!f.hidden) await send({ command_type: "take_treasure", feature_id: f.id });
      }
      await place(level.entrance!);
      await send({ command_type: "travel_to_town" });
      for (const j of site.jobs) await rt.runAction(j.patron[0]);
      expect(errors).toEqual([]);
      for (const job of site.jobs) expect(rt.flag(job.patron[0] + ".done")).toBe(true);
      expect(view.quests.map((q) => q.id)).toEqual(["charter"]);
      await rt.runAction(site.patron[0]);
      expect(errors).toEqual([]);
      expect(view.mode).toBe("victory");
      const gains = view.party.map((m) => [m.class_id, m.level, m.xp]);
      console.log(D, gains);
      expect(
        gains.map((m) => m[1]),
        JSON.stringify(gains),
      ).toEqual(Array(6).fill(site.level + 1));
      const next = sites[sites.indexOf(site) + 1] ?? sites[0]!;
      const target = unpack(readFileSync(file(next.id), "utf8"));
      const dest = await api.call("upload_adventure", { body: closeSetPieceCells(target.adventure, target.bx) as never, role: "referee" });
      const before = await api.call("get_referee_view", { path, role: "referee" });
      expect(before.party.members.find((m) => m.class_id === "magic_user")?.spell_book).toContain("magic_missile");
      const moved = await carryParty(api, session.id, { id: dest.id!, name: next.title });
      const after = await api.call("get_referee_view", { path: { session_id: moved.id }, role: "referee" });
      expect(after.mode).toBe("town");
      expect(after.adventure.name).toBe(next.title);
      // Passing effects, like a hungry day's penalty, end when the next adventure starts.
      expect(after.party.members).toEqual(before.party.members.map((m) => ({ ...m, stat_modifiers: m.stat_modifiers.filter((s) => s.from_item) })));
      expect((await api.call("get_player_view", { path })).mode).toBe("victory");
      await expect(carryParty(api, moved.id, { id: info.id!, name: site.title })).rejects.toThrow("Finish this adventure");
    },
    120000,
  );
