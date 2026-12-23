// Pay and loot: the experience hirelings cost is made up, the summary says who got what, and the party
// parts from its hirelings with its treasure when it travels on.
import { describe, expect, it } from "vitest";
import type { AnyCommand, BxApi, CommandOutcome } from "../src/engine/api";
import type { Party } from "../src/engine/bxapi";
import { characters, hirelings } from "../src/game/company";
import { homecoming, makeUpXp } from "../src/game/homecoming";
import { partFromHirelings } from "../src/game/journey";
import { gpWorth } from "../src/game/sheet";
import { sendAsReferee } from "../src/module/runtime";
import { hireHands } from "./company";
import { bootNodeEngine } from "./node-engine";
import { premadeParty, SIX } from "./premade-party";

/** Six characters, with three hirelings or none, find some gold (or a gem, too much gold to lift) in the barrow and come home. */
async function trip(api: BxApi, gp: number, hire: boolean) {
  const s = await api.call("create_session", { body: { adventure_id: "builtin-barrow", character_ids: await premadeParty(api, SIX), seed: 5 } });
  const path = { session_id: s.id };
  if (hire) await hireHands(api, s.id);
  const send = async (body: object) => {
    const out = await api.call("send_command", { path, body: body as AnyCommand });
    expect(out.accepted, JSON.stringify(out.rejections)).toBe(true);
    return out;
  };
  const first = (await api.call("get_player_view", { path })).party[0]!.id;
  await send({ command_type: "enter_dungeon", dungeon_id: "barrow" });
  await sendAsReferee(
    api,
    s.id,
    gp < 1000
      ? { command_type: "grant_coins", source: null, character_id: first, coins: { gp } }
      : ({ command_type: "grant_valuable", source: null, character_id: first, kind: "gem", name: "Great diamond", value_gp: gp } as unknown as AnyCommand),
  );
  const events = (await send({ command_type: "travel_to_town" })).events as (CommandOutcome["events"][number] & Record<string, unknown>)[];
  const home = homecoming(events)!;
  await makeUpXp(api, s.id, await api.call("get_player_view", { path }), events, home);
  return { home, path, v: await api.call("get_player_view", { path }) };
}

describe("back in town", () => {
  it.each([90, 9000, 15000])(
    "gives the characters the experience %i gp would have without hirelings",
    async (gp) => {
      const { api } = await bootNodeEngine();
      const alone = await trip(api, gp, false);
      const helped = await trip(api, gp, true);
      expect(alone.home.madeUp).toBe(0);
      expect(helped.home.madeUp).toBe(Math.floor(gp / 6) - Math.floor(gp / 9));
      const xp = (v: typeof alone.v) => characters(v).map((m) => [m.name, m.level, m.xp] as const);
      xp(helped.v).forEach(([name, level, got], i) => {
        const [, wantLevel, want] = xp(alone.v)[i]!;
        expect([name, level]).toEqual([name, wantLevel]);
        // Two awards round down where one did once.
        expect(Math.abs(got - want), `${name}: ${got}, not ${want}`).toBeLessThanOrEqual(2);
      });
      // The summary adds up to the sheets, and a level gained shows.
      for (const m of characters(helped.v)) {
        const x = helped.home.xp.get(m.id)!;
        expect(x.level ?? 1).toBe(m.level);
      }
      expect(helped.home.treasure).toBe(gp);
      // Three half shares against six whole ones.
      expect(hirelings(helped.v).map((m) => helped.home.shares.get(m.id))).toEqual(Array(3).fill(Math.floor((gp * 100 * 50) / 750)));
      for (const m of hirelings(helped.v)) expect(helped.home.xp.get(m.id)!.gained).toBeGreaterThan(0);
    },
    120_000,
  );

  it("has nothing to tell when nothing came home", async () => {
    expect(homecoming([])).toBeNull();
  });
});

describe("travelling on", () => {
  it("leaves the hirelings paid and takes back the party's treasure from them", async () => {
    const { api } = await bootNodeEngine();
    const { path, v } = await trip(api, 90, true);
    const porter = hirelings(v)[2]!;
    const grant = (body: object) => sendAsReferee(api, path.session_id, { source: null, character_id: porter.id, ...body } as unknown as AnyCommand);
    await grant({ command_type: "grant_coins", coins: { gp: 40 } });
    await grant({ command_type: "grant_valuable", kind: "gem", name: "Ruby", value_gp: 100 });
    const rv = await api.call("get_referee_view", { path, role: "referee" });
    const cp = (p: { members: Party["members"] | Party["members"][number][] }) => p.members.reduce((n, m) => n + Math.round(gpWorth(m.inventory.purse as never) * 100), 0);
    const due = rv.party.retainers.reduce((n, r) => n + r.owed_cp, 0);
    expect(due).toBe(1800);
    const on = partFromHirelings(rv.party);
    expect(on.map((m) => m.name)).toEqual(SIX);
    expect(cp({ members: on })).toBe(cp(rv.party) - due);
    expect(on.flatMap((m) => m.inventory.valuables).map((x) => x.name)).toEqual(rv.party.members.flatMap((m) => m.inventory.valuables).map((x) => x.name));
    expect(on.flatMap((m) => m.inventory.valuables)).toHaveLength(1);
    // The document it was given is left as it was.
    expect(rv.party.members).toHaveLength(9);
  }, 120_000);

  it("pays what it can when the purses are short, and never less than nothing", () => {
    const purse = (gp: number) => ({ pp: 0, gp, ep: 0, sp: 0, cp: 0 });
    const m = (id: string, gp: number) => ({ id, name: id, current_hp: 1, inventory: { purse: purse(gp), items: [], valuables: [], worn_armour: null, shield: null, wielded: [], rings: [] } });
    const party = { members: [m("a", 1), m("b", 2), m("h", 0)], retainers: [{ member_id: "h", employer_id: "b", owed_cp: 250, deserting: false }] } as unknown as Party;
    expect(partFromHirelings(party).map((x) => gpWorth(x.inventory.purse as never))).toEqual([0.5, 0]);
    party.retainers[0]!.owed_cp = 9999;
    expect(partFromHirelings(party).map((x) => gpWorth(x.inventory.purse as never))).toEqual([0, 0]);
  });
});
