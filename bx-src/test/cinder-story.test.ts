// The checkpoint of WILDERNESS-PLAN W7: one company walks "The Road to Mount Cinder" from first level to
// seventh without leaving the module. Every road is marched, every person is asked, every quest is taken and
// paid, through the engine and the module's own events. Two things stand in for play that other tests cover:
// nobody wanders the map, and each dungeon is entered but its spoils, its experience and the leaders its quests
// want beaten are handed over by the referee (the fights in them are fought in cinder-*.test.ts and the modules' own tests).
import { writeFileSync } from "node:fs";
import { expect, it } from "vitest";
import type { AnyCommand, PlayerView } from "../src/engine/api";
import type { DungeonSpec, LevelSpec, RegionSpec } from "../src/engine/bxapi";
import { payloadOf } from "../src/editor/model";
import { terrainAt } from "../src/editor/world-model";
import { LAND, DOORS, type DoorId, LANDS, TOWNS, hexesOf } from "../src/game/adventures/cinder/map";
import { buildCinder } from "../src/game/adventures/cinder/source";
import { HEX_DIRS, directionTo, neighbour } from "../src/hex/geometry";
import { playable } from "../src/module/seaworld";
import { EventRuntime, type EventUI, type Page, sendAsReferee } from "../src/module/runtime";
import { dangerOf, heardFlag } from "../src/module/settlement";
import { siteDone } from "../src/module/site";
import { bootNodeEngine } from "./node-engine";
import { SIX, premadeParty } from "./premade-party";
import { allFoes } from "./sites";

const gpOf = (c: { pp: number; gp: number; ep: number; sp: number; cp: number }) => c.pp * 5 + c.gp + c.ep / 2 + c.sp / 10 + c.cp / 100;
const gold = (f: LevelSpec["areas"][number]["features"][number]) => gpOf(f.coins) + f.valuables.reduce((n, v) => n + v.value_gp, 0);

/** The shortest way by land, keeping to roads and trails where it can. */
function way(r: RegionSpec, from: string, to: string): string[] {
  const near = new Set(r.routes.filter((x) => x.kind !== "river").flatMap((x) => x.path.slice(1).flatMap((at, i) => [`${x.path[i]}>${at}`, `${at}>${x.path[i]}`])));
  const best = new Map([[from, 0]]);
  const back = new Map<string, string>();
  const open = new Set([from]);
  while (open.size) {
    const at = [...open].reduce((a, b) => (best.get(b)! < best.get(a)! ? b : a));
    open.delete(at);
    if (at === to) break;
    for (const d of HEX_DIRS) {
      const next = neighbour(at, d, 24, LAND.length);
      if (!next || terrainAt(r, next) === "water") continue;
      const cost = best.get(at)! + (near.has(`${at}>${next}`) ? 1 : 4);
      if (cost < (best.get(next) ?? Infinity)) {
        best.set(next, cost);
        back.set(next, at);
        open.add(next);
      }
    }
  }
  const path = [to];
  while (path[0] !== from) path.unshift(back.get(path[0]!)!);
  return path.slice(1);
}

it("takes a company from first level to seventh without leaving the module", async () => {
  const { api } = await bootNodeEngine();
  const { doc, bx } = buildCinder(await allFoes(api));
  const p = payloadOf(doc);
  for (const z of p.setting!.region.zones) z.chance_in_six = 0;
  const region = p.setting!.region;
  const up = await api.call("upload_adventure", { body: playable(doc, bx) as never, role: "referee" });
  const s = await api.call("create_session", {
    body: { adventure_id: up.id!, character_ids: await premadeParty(api, SIX), seed: 7, ruleset: { combat_mode: "tactical", encumbrance: "none" } } as never,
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
  const events = new EventRuntime({ api, sessionId: () => s.id, view: () => game.v, say: () => undefined, referee: (cmd) => referee(cmd as never) }, bx, ui);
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
  const flag = (key: string) => events.flag(key) === true;
  const levels = () => game.v.party.map((m) => m.level);
  const log: string[] = [];
  const day = () => Math.floor(game.v.clock_rounds / (6 * 60 * 24)) + 1;

  let at: string = TOWNS[0]!.at;
  const provision = async () => {
    await each({ command_type: "grant_item", item_id: "rations_iron", quantity: 2, spell_ids: [] });
  };
  const goTo = async (to: string) => {
    if (game.v.mode === "town") await send({ command_type: "set_out" });
    for (const next of at === to ? [] : way(region, at, to)) {
      for (let i = 0; ; i++) {
        expect(i, `marching ${at} to ${next}`).toBeLessThan(12);
        const o = await api.call("send_command", { path, query: { include: "view" }, body: { command_type: "travel", direction: directionTo(at, next, 24, LAND.length)! } as AnyCommand });
        if (!o.accepted) {
          await send({ command_type: "rest", kind: "night" });
          continue;
        }
        game.v = o.view!;
        if (o.events.some((e) => e.code === "travel.march.arrived")) break;
      }
      // Off the road a company can go astray: put it right, since this one has a story to get on with.
      if ((game.v.travel as { at: string }).at !== next || game.v.travel!.moves.length === 0) await referee({ command_type: "place_party", location: { kind: "wilderness" }, hex: next });
      at = next;
      await events.afterChange();
      if (game.v.mode !== "traveling") await referee({ command_type: "end_encounter", outcome: "departed" });
      await events.afterChange();
    }
  };
  const town = async (id: string) => {
    await goTo(TOWNS.find((t) => t.id === id)!.at);
    await send({ command_type: "enter_town" });
    await provision();
  };
  const talk = async (id: string, ...buttons: string[]) => {
    prefer = buttons;
    expect(
      events.actions().map((a) => a.id),
      `${id} in ${game.v.town_name}`,
    ).toContain(id);
    await events.runAction(id);
    prefer = [];
  };
  /** What a dungeon is worth to each of six: its monsters and treasure, as osrlib counts them. */
  const xps = new Map<string, number>((p.monsters as { id: string; xp: number }[]).map((m) => [m.id, m.xp]));
  const worth = async (d: DungeonSpec) => {
    let sum = 0;
    for (const l of d.levels)
      for (const a of l.areas) {
        for (const m of a.encounter?.monsters ?? []) {
          const id = m.template_id;
          if (!xps.has(id)) xps.set(id, ((await api.call("get_monster", { path: { monster_id: id } })) as unknown as { xp: number }).xp);
          sum += xps.get(id)! * (m.count_fixed ?? 0);
        }
        for (const f of a.features) sum += gold(f);
      }
    return Math.round(sum / 6);
  };
  const delve = async (id: DoorId, get: { item?: string; done?: boolean } = {}) => {
    await goTo(DOORS[id]);
    const zone = LANDS.find((z) => hexesOf(z.part).includes(at))!;
    expect(flag(heardFlag(zone.id)), `${id}: nobody told them about ${zone.name}`).toBe(true);
    const now = Math.min(...levels().slice(0, 1));
    log.push(`day ${day()}: ${p.dungeons.find((d) => d.id === id)!.name} (${zone.name}, ${zone.levels.join("-")}, ${dangerOf(zone.levels[1], now)}) at levels ${levels().join(" ")}`);
    expect(now, `too green for ${id}`).toBeGreaterThanOrEqual(zone.levels[0]);
    await send({ command_type: "enter_dungeon", dungeon_id: id });
    expect(game.v.location.dungeon_id).toBe(id);
    if (get.item) await referee({ command_type: "grant_item", character_id: game.v.party[0]!.id, item_id: get.item, quantity: 1, spell_ids: [] });
    if (get.done) await set(siteDone(id));
    // What the quests ask for in there: a room to find, or somebody to beat.
    const inside = new Set(p.dungeons.find((d) => d.id === id)!.levels.flatMap((l) => l.areas.flatMap((a) => (a.encounter?.monsters ?? []).map((m) => m.template_id))));
    for (const q of p.quests.filter((q) => game.v.quests.some((x) => x.id === q.id)))
      for (const o of q.objectives) {
        const w = o.when.pattern;
        if ((w.pattern_type === "area_entered" && w.dungeon_id === id) || (w.pattern_type === "monster_defeated" && inside.has(w.template_id!)))
          await referee({ command_type: "complete_objective", quest_id: q.id, objective_id: o.id });
      }
    await each({ command_type: "award_xp", amount: await worth(p.dungeons.find((d) => d.id === id)!) });
    await referee({ command_type: "place_party", location: { kind: "wilderness" }, hex: at });
    await each({ command_type: "heal_member", amount: 200 });
    await events.afterChange();
  };
  const bounty = async (id: DoorId, where: string) => {
    await town(where);
    await talk(`${id}-job`, "We'll do it.");
    expect(flag(`${id}.known`)).toBe(true);
    await delve(id, { done: true });
    await town(where);
    await talk(`${id}-job`);
    expect(flag(`${id}.paid`), id).toBe(true);
  };
  const charter = async (id: DoorId, where: string, lead: string) => {
    await town(where);
    await talk(lead, "Accept the charter");
    const item = (p.triggers.find((t) => t.id === `${id}.deposit`)!.conditions[0] as { item_id: string }).item_id;
    await delve(id, { item });
    await town(where);
    await talk(lead, "Settle up");
    expect(flag(`${id}.charter.done`), id).toBe(true);
  };
  const stone = async (n: number, id: DoorId, home: string) => {
    expect(flag(`ch${n}.open`), `chapter ${n}`).toBe(true);
    await delve(id, { item: `wardstone-${n}` });
    await town(home);
    expect(flag(`ward${n}.set`), `the stone goes home from ${home}`).toBe(true);
    expect(JSON.stringify(game.v.party)).not.toContain(`"wardstone-${n}"`);
  };

  // The Hearthlands.
  await talk("elspeth", "We'll bring them home.");
  await stone(1, "undercroft", "brackenford");
  await town("ferrows-crossing");
  await talk("marta", "We'll go.");
  await delve("blackspur", { item: "gharak-helm" });
  await town("ferrows-crossing");
  await talk("marta");
  await bounty("cackling-holes", "ferrows-crossing");
  // The Thornwood and the coast.
  await town("siltwick");
  await stone(2, "thornwood", "siltwick");
  await charter("lowwater", "siltwick", "quill");
  await bounty("blind-tower", "siltwick");
  await bounty("singing-cave", "gullhaven");
  // The Barrow Downs.
  await stone(3, "barrow", "pippin-end");
  await charter("honeycomb", "pippin-end", "pome");
  await bounty("kingsdown", "pippin-end");
  // The Rimefang.
  await town("vesper-cross");
  await stone(4, "rimefang", "vesper-cross");
  await charter("encore", "vesper-cross", "lucan");
  await bounty("cartbreaker", "vesper-cross");
  // The Marches.
  await stone(5, "varnholt", "drymere");
  await charter("stormrent", "drymere", "ada");
  await bounty("drowned-temple", "drymere");
  // Mount Cinder, and home.
  await stone(6, "ember-deep", "lastlight");
  await charter("longyear", "lastlight", "strike");
  await town("brackenford");
  log.push(`day ${day()}: home, at levels ${levels().join(" ")}`);
  expect(game.v.mode).toBe("town");
  expect(Math.min(...levels().slice(0, 1))).toBeGreaterThanOrEqual(7);
  await talk("elspeth", "This is where it ends.");
  await refresh();
  if (process.env.OUT) writeFileSync(process.env.OUT, log.join("\n"));
  expect(game.v.mode).toBe("victory");
  // A quest that's done leaves the list, so whatever is still on it was never finished.
  expect((game.v.quests as { id: string }[]).map((q) => q.id)).toEqual([]);
}, 900_000);
