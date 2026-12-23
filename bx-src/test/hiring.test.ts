// The Hiring Hall: the notices on its board, hiring at the posted terms, wages, paying up after an
// adventure (with no loyalty check, in new games and older ones), dismissing and burying.
import { describe, expect, it } from "vitest";
import type { AnyCommand, BxApi, PlayerView } from "../src/engine/api";
import { hirelings } from "../src/game/company";
import { board, bury, employer, hire, mostHired, type Offer, offeredLevel, owed, settle, TRADES, termsText, unsettled } from "../src/game/hiring";
import { money } from "../src/game/words";
import { importPremade, premadeAt } from "../src/game/premades/pool";
import { rulesetFor } from "../src/game/tactical";
import { sendAsReferee } from "../src/module/runtime";
import { bootNodeEngine } from "./node-engine";
import { SIX } from "./premade-party";

async function game(level = 1, ruleset: object = rulesetFor(null)) {
  const { api } = await bootNodeEngine();
  const ids: string[] = [];
  for (const name of SIX) ids.push(await importPremade(api, (await premadeAt(name, level))!));
  const s = await api.call("create_session", { body: { adventure_id: "builtin-barrow", character_ids: ids, seed: 3, ruleset } as never });
  return { api, id: s.id, path: { session_id: s.id } };
}
const viewOf = (api: BxApi, id: string) => api.call("get_player_view", { path: { session_id: id } });
const play = async (api: BxApi, id: string, body: object) => {
  const out = await api.call("send_command", { path: { session_id: id }, body: body as AnyCommand });
  expect(out.accepted, JSON.stringify([body, out.rejections])).toBe(true);
  return out;
};
const take = async (api: BxApi, id: string, o: Offer) => hire(api, id, o.doc, employer(await viewOf(api, id))!.id, o.terms);
const refereeSends = async (api: BxApi, id: string, body: object) => {
  const { outcome } = await sendAsReferee(api, id, { source: null, ...body } as unknown as AnyCommand);
  expect(outcome.accepted, JSON.stringify([body, outcome.rejections])).toBe(true);
};
/** Into the barrow, find 90 gp, and back to town. */
async function delve(api: BxApi, id: string, v: PlayerView) {
  await play(api, id, { command_type: "enter_dungeon", dungeon_id: "barrow" });
  await refereeSends(api, id, { command_type: "grant_coins", character_id: v.party[0]!.id, coins: { gp: 90 } });
  await play(api, id, { command_type: "travel_to_town" });
}

describe("the hall's board", () => {
  it("has a notice for each trade, with people who bring no money or magic", async () => {
    const { api, id } = await game();
    const v = await viewOf(api, id);
    const offers = await board(api, id, v);
    expect(offers.map((o) => o.trade.id)).toEqual(TRADES.map((t) => t.id));
    expect(offers.map((o) => o.level)).toEqual([1, 2, 1, 0]);
    expect(offers.map((o) => termsText(o.terms))).toEqual([
      "1 gp a day and a half share of treasure",
      "2 gp a day and a half share of treasure",
      "1 gp a day and a half share of treasure",
      "5 sp a day, no share of treasure",
    ]);
    for (const o of offers) {
      expect(v.party.map((m) => m.name)).not.toContain(o.doc.name);
      expect(JSON.stringify(o.doc.inventory)).not.toContain("magic_item");
      expect(Object.values((o.doc.inventory as { purse: Record<string, number> }).purse).every((n) => n === 0)).toBe(true);
    }
    expect((await board(api, id, v)).map((o) => o.doc.name)).toEqual(offers.map((o) => o.doc.name));
    expect(money(1234)).toBe("12 gp 3 sp 4 cp");
  }, 120_000);

  it.each([3, 6])(
    "offers level %i to a party of that level, and every one of them can join",
    async (level) => {
      const { api, id } = await game(level);
      const v = await viewOf(api, id);
      expect(offeredLevel("fighter", v)).toBe(level);
      const offers = await board(api, id, v);
      for (const o of offers.slice(0, 3)) await take(api, id, o);
      const hired = hirelings(await viewOf(api, id));
      expect(hired.map((m) => [m.name, m.level])).toEqual(offers.slice(0, 3).map((o) => [o.doc.name, level]));
      expect(hired[1]!.memorized_spells.map((s) => s.spell_id)).toEqual(["cure_light_wounds", "cure_light_wounds"]);
      // A module may keep hirelings behind the characters, and leave trades out.
      const rules = { trades: ["cleric" as const, "thief" as const], levels_below: 2 };
      const fewer = await board(api, id, await viewOf(api, id), rules);
      expect(fewer.map((o) => [o.trade.id, o.level])).toEqual([["cleric", Math.max(2, level - 2)], ["thief", level - 2]]); // prettier-ignore
    },
    120_000,
  );

  it("allows three hirelings unless the module says fewer", () => {
    expect([undefined, {}, { most: 1 }, { most: 0 }, { most: 9 }].map((r) => mostHired(r))).toEqual([3, 3, 1, 0, 3]);
  });
});

describe("working for the party", () => {
  it.each([
    ["a new game", rulesetFor(null), 2],
    ["a game begun before hirelings", { combat_mode: "tactical", tactical_side_turns: "combatants" }, 2],
  ])(
    "wages, a delve, the pay-off and the door open again, in %s",
    async (_, ruleset, loyalty) => {
      const { api, id } = await game(1, ruleset);
      const [, healer, thief, porter] = await board(api, id, await viewOf(api, id));
      for (const o of [healer!, thief!, porter!]) await take(api, id, o);
      let v = await viewOf(api, id);
      const boss = v.party.find((m) => m.id === hirelings(v)[0]!.retainer!.employer_id)!;
      expect(Math.max(...v.party.slice(0, 6).map((m) => m.scores.cha!))).toBe(boss.scores.cha);
      expect(hirelings(v)[2]).toMatchObject({ class_id: "normal_human", level: 0 });
      // The lowest loyalty there is: only 1 roll in 36 would keep them.
      for (const m of hirelings(v)) await refereeSends(api, id, { command_type: "set_retainer", member_id: m.id, loyalty });

      const purses = (x: PlayerView) =>
        x.party.reduce((n, m) => n + Object.entries((m.inventory as { purse: Record<string, number> }).purse).reduce((c, [k, q]) => c + q * { pp: 500, gp: 100, ep: 50, sp: 10, cp: 1 }[k]!, 0), 0);
      const before = purses(v);
      await play(api, id, { command_type: "rest", kind: "day" });
      v = await viewOf(api, id);
      expect(before - purses(v)).toBe(200 + 100 + 50);
      expect(unsettled(v)).toBe(false);

      await delve(api, id, v);
      v = await viewOf(api, id);
      expect(unsettled(v)).toBe(true);
      // 90 gp between six full shares and two halves; the porter gets none.
      expect(hirelings(v).map((m) => m.retainer!.owed_cp)).toEqual([642, 642, 0]);
      expect(owed(v)).toBe(1284);
      expect(v.town_enter_dungeon_rejections.map((r) => r.code)).toEqual(["town.retainers.unsettled"]);

      await settle(api, id, () => play(api, id, { command_type: "settle_retainers", bonuses: [] }));
      v = await viewOf(api, id);
      expect(hirelings(v)).toHaveLength(3);
      expect([owed(v), unsettled(v)]).toEqual([0, false]);
      const rv = await api.call("get_referee_view", { path: { session_id: id }, role: "referee" });
      expect(rv.party.retainers.map((r) => r.loyalty)).toEqual([loyalty, loyalty, loyalty]);
      await play(api, id, { command_type: "enter_dungeon", dungeon_id: "barrow" });
    },
    120_000,
  );

  it("does the jobs on the notices: the porter lights the way and the healer heals", async () => {
    const { api, id } = await game();
    const [, healer, , porter] = await board(api, id, await viewOf(api, id));
    const priest = await take(api, id, healer!);
    const bearer = await take(api, id, porter!);
    let v = await viewOf(api, id);
    await play(api, id, { command_type: "enter_dungeon", dungeon_id: "barrow" });
    await play(api, id, { command_type: "light_source", character_id: bearer, item_id: "torch", until_lit: true });
    v = await viewOf(api, id);
    expect(v.effects.some((e) => e.kind === "light" && e.character_id === bearer)).toBe(true);
    const hurt = v.party[0]!;
    await refereeSends(api, id, { command_type: "damage_member", character_id: hurt.id, amount: hurt.max_hp - 1, amount_dice: null, element: null, destructive: false });
    const spell = await api.call("get_spell", { path: { spell_id: "cure_light_wounds" } });
    const mode = (spell as unknown as { modes: { key: string }[] }).modes[0]!.key;
    await play(api, id, { command_type: "cast_spell", character_id: priest, spell_id: "cure_light_wounds", mode, reversed: false, targets: [hurt.id] });
    expect((await viewOf(api, id)).party[0]!.current_hp).toBeGreaterThan(1);
  }, 120_000);

  it("lets one go, who can be hired again, and buries another, who can't", async () => {
    const { api, id } = await game();
    const [fighter, healer] = await board(api, id, await viewOf(api, id));
    await take(api, id, fighter!);
    await take(api, id, healer!);
    let v = await viewOf(api, id);
    const [f, c] = hirelings(v);
    await play(api, id, { command_type: "dismiss_retainer", member_id: f!.id });
    await refereeSends(api, id, { command_type: "damage_member", character_id: c!.id, amount: 60, amount_dice: null, element: null, destructive: false });
    v = await viewOf(api, id);
    expect(hirelings(v).map((m) => m.name)).toEqual([c!.name]);
    expect(v.party.find((m) => m.id === c!.id)!.conditions).toContain("dead");
    expect(
      await bury(
        api,
        id,
        v,
        v.party.find((m) => m.id === c!.id)!,
      ),
    ).toBe(true);
    v = await viewOf(api, id);
    expect(hirelings(v)).toHaveLength(0);
    const names = (await board(api, id, v)).map((o) => o.doc.name);
    expect(names[0]).toBe(f!.name);
    expect(names).not.toContain(c!.name);
    expect(names).toHaveLength(4);
  }, 120_000);
});
