// The sea (WILDERNESS-PLAN W8): the rules' numbers, harbours the engine leaves in peace, paid passage, a ship
// of the party's own in fair weather and foul, and fights on deck.
import { describe, expect, it } from "vitest";
import type { AnyCommand } from "../src/engine/api";
import { compileSetPiece, setBattlefieldCommand, setPieceProblems } from "../src/module/setpiece";
import { SHIPS, SHIP_KINDS, awayInHundred, charterFor, foeKind, galeWay, lostInSix, reach, wagesFor, weatherOf } from "../src/module/sea";
import { SeaWorld, authored, playable } from "../src/module/seaworld";
import { shipDeck } from "../src/module/ship-deck";
import { validateSidecar } from "../src/module/sidecar";
import { partyGold } from "../src/module/voyage";
import { bootNodeEngine } from "./node-engine";
import { rollDice } from "../src/module/runtime";
import { buildSeaworld, putOut } from "./sea-world";

describe("the rules of the sea", () => {
  it("have the SRD's numbers", () => {
    expect([2, 3, 11, 12].map(weatherOf)).toEqual(["calm", "fair", "fair", "gale"]);
    expect(reach("small", "fair")).toBe(15); // 90 miles
    expect(reach("large", "fair")).toBe(12); // 72 miles
    expect(reach("small", "gale")).toBe(45);
    expect(reach("small", "calm")).toBe(0);
    expect(reach("longship", "calm")).toBe(3); // rowed, 18 miles
    expect([lostInSix(false, false), lostInSix(true, false), lostInSix(false, true)]).toEqual([6, 2, 2]);
    expect([awayInHundred(150, 120), awayInHundred(150, 150), awayInHundred(120, 150), awayInHundred(120, 180), awayInHundred(90, 180), awayInHundred(60, 180), awayInHundred(30, 180)]).toEqual([
      80, 50, 50, 40, 35, 25, 10,
    ]);
    expect(wagesFor("small", false)).toBe(350);
    expect(wagesFor("boat", true)).toBe(160);
    expect(charterFor("small", false)).toBe(140);
    expect([1, 2, 4].map((n) => galeWay("north", n))).toEqual(["north", "northeast", "south"]);
    expect(foeKind("pirate", ["person"])).toBe("ship");
    expect(foeKind("merman", ["person"])).toBe("swimmers");
  });

  it("read the map: ports, ways over water and what a lookout sees", () => {
    const { doc, bx } = buildSeaworld();
    const w = new SeaWorld(doc, bx);
    expect(w.ports.map((p) => p.id)).toEqual(["saltmere", "farhaven"]);
    const way = w.passage("1108", "2505")!;
    expect(way.every(w.wet)).toBe(true);
    expect(w.around(way.at(-1)!)).toContain("2505");
    expect(w.toLand("1908", 4)).toBeNull();
    expect(w.sighted("2505", 4).town_name).toBe("");
    expect(w.sighted("2505", 1).town_name).toBe("Farhaven");
  });

  it("keep the engine's wanderers out of harbours, and give the author's zones back", async () => {
    const { doc, bx } = buildSeaworld();
    expect(validateSidecar(bx, doc)).toEqual([]);
    const played = playable(doc, bx);
    const of = (at: string) => played.payload.setting!.region.zones.find((z) => z.hexes.includes(at as never))!;
    expect([of("1108").chance_in_six, of("2505").chance_in_six, of("2605").chance_in_six]).toEqual([0, 0, 6]);
    const back = authored(played, bx);
    const sorted = (d: typeof doc) => d.payload.setting!.region.zones.map((z) => ({ ...z, hexes: [...z.hexes].sort() }));
    expect(sorted(back)).toEqual(sorted(doc));
    const { api } = await bootNodeEngine();
    const check = await api.call("validate_adventure", { body: played as never });
    expect(check.valid, JSON.stringify(check).slice(0, 1500)).toBe(true);
    // A port that is all of its zone.
    const lone = structuredClone(doc);
    lone.payload.setting!.region.zones = [{ id: "quay", hexes: ["1108"] as never, chance_in_six: null, table: null }];
    expect(sorted(authored(playable(lone, bx), bx))).toEqual(sorted(lone));
  }, 120_000);
});

describe("passage", () => {
  it("is paid for, takes its days, feeds the party and ends at the other port", async () => {
    const { player: api } = await bootNodeEngine();
    const g = await putOut(api, { gold: 200 });
    const [p] = g.voyage.passages();
    expect(p).toMatchObject({ days: 1, fare: 30, to: { id: "farhaven" } });
    const [gold, food, clock] = [partyGold(g.game.v), g.game.v.supplies?.food_days, g.game.v.clock_rounds];
    expect(await g.voyage.buyPassage("farhaven")).toBe(true);
    expect(g.game.v.mode).toBe("traveling");
    expect(partyGold(g.game.v)).toBe(gold - 30);
    expect(g.voyage.travel(g.game.v.travel!).at).not.toBe("1108");
    let now = "on";
    for (let i = 0; i < 60 && now === "on"; i++) {
      now = await g.voyage.leg();
      await g.events.afterChange();
    }
    expect(now, g.game.said.join(" | ")).toBe("arrived");
    expect((await g.voyage.disembark())?.id).toBe("farhaven");
    await g.ok({ command_type: "enter_town" });
    expect(g.game.v.town_name).toBe("Farhaven");
    expect(g.voyage.aboard).toBe(false);
    expect(g.game.v.clock_rounds - clock).toBeGreaterThan(3000);
    expect(g.game.v.supplies?.food_days).toBeGreaterThanOrEqual(food ?? 0);
    expect(g.game.v.party.every((m) => m.current_hp > 0)).toBe(true);
  }, 240_000);

  it("isn't sold to a party without the fare", async () => {
    const { player: api } = await bootNodeEngine();
    const g = await putOut(api);
    const gold = partyGold(g.game.v);
    if (gold) await g.referee({ command_type: "remove_coins", character_id: g.game.v.party[0]!.id, coins: null, value_cp: 1 } as AnyCommand).catch(() => null);
    for (const m of g.game.v.party) {
      const purse = (m.inventory as { purse?: Record<string, number> }).purse ?? {};
      if (Object.values(purse).some((n) => n)) await g.referee({ command_type: "remove_coins", character_id: m.id, coins: purse } as AnyCommand);
    }
    expect(partyGold(g.game.v)).toBe(0);
    expect(await g.voyage.buyPassage("farhaven")).toBe(false);
    expect(g.game.v.mode).toBe("town");
  }, 240_000);
});

describe("a ship of the party's own", () => {
  it("is bought, steered by hex, kept through a reload, and sold", async () => {
    const { player: api } = await bootNodeEngine();
    const g = await putOut(api, { gold: 12_000 });
    const { voyage, game } = g;
    expect(await voyage.take("small", { navigator: true })).toBe(true);
    expect(partyGold(game.v)).toBeLessThan(12_000 - 5_500 + 400);
    expect(voyage.beside).toBe(true);
    expect(await voyage.board()).toBe(true);
    // Six ways: land is closed, and water is open.
    const moves = voyage.moves();
    expect(moves.some((m) => m.open)).toBe(true);
    for (const m of moves) if (m.to && g.world.dry(m.to)) expect(m.open).toBe(false);
    await g.course("1808");
    expect(voyage.state.at).toBe("1808");
    expect(game.pages.some((p) => JSON.stringify(p).includes("bottle bobs"))).toBe(true);
    // A saved game, opened again at sea, has the ship where it was.
    const again = g.sail();
    await again.load();
    expect(again.state).toEqual(voyage.state);
    await g.course("2505");
    expect(voyage.landings()).toContain("2505");
    expect((await voyage.ashore("2505"))?.port?.id).toBe("farhaven");
    await g.ok({ command_type: "enter_town" });
    const gold = partyGold(game.v);
    expect(await voyage.partWith()).toBe(true);
    expect(partyGold(game.v)).toBe(gold + 2_500);
    expect(voyage.state.ship).toBeNull();
  }, 240_000);

  it("goes astray without a navigator out of sight of land, and finds itself at the coast", async () => {
    const { player: api } = await bootNodeEngine();
    const g = await putOut(api, { gold: 2_000 });
    const { voyage, game } = g;
    await voyage.take("small", { navigator: false, weeks: 1 });
    await voyage.board();
    await g.course("1708");
    expect(voyage.state.at).toBe("1708");
    await voyage.anchor("night");
    // Out of sight of land: 1d6 can't save it, and 1d2 says which way it errs.
    game.dice.push(["1d2", 1]);
    const looks = voyage.state.looks.length;
    await voyage.sail("north");
    expect(voyage.state.at).not.toBe(voyage.state.reckoned);
    expect(voyage.travel(game.v.travel!).at).toBe(voyage.state.reckoned);
    expect(voyage.state.looks.length).toBe(looks); // nothing is written down in the wrong place
    expect(voyage.landings()).toEqual([]);
    for (let i = 0; i < 12 && voyage.state.at !== voyage.state.reckoned; i++) await voyage.sail("northeast");
    expect(voyage.state.at).toBe(voyage.state.reckoned);
    expect(game.said.some((x) => /isn't where the party thought/.test(x))).toBe(true);
  }, 240_000);

  it("lies still in a calm, and is wrecked or sheltered by a gale", async () => {
    const { player: api } = await bootNodeEngine();
    const g = await putOut(api, { gold: 9_000 });
    const { voyage, game } = g;
    await voyage.take("small", { navigator: true });
    await voyage.board();
    await g.course("1507");
    await voyage.anchor("night");
    game.dice.push(["2d6", 2]);
    expect(await voyage.sail("north")).toBe(false);
    expect(voyage.stuck()).toMatch(/breath of wind/);
    const day = voyage.today!.n;
    while (voyage.today?.n === day) await voyage.anchor("night");
    // Morning, and a gale: nobody can anchor. It drives the ship northwest, onto the land.
    game.dice.push(["2d6", 12], ["1d6", 6], ["1d6", 6], ["1d6", 1], ["1d100", 75]);
    expect(await voyage.sail("north")).toBe(false);
    expect(voyage.stuck()).toMatch(/gale/);
    expect(await voyage.anchor("night")).toBe(false);
    await voyage.run("northwest");
    expect(game.said.at(-1)).toMatch(/washed ashore/);
    expect(voyage.state).toMatchObject({ ship: null, aboard: false });
    expect(g.world.dry(game.v.travel!.at)).toBe(true);
    expect(game.v.mode).toBe("traveling");
  }, 240_000);

  it("keeps an open boat to the coast", async () => {
    const { player: api } = await bootNodeEngine();
    const g = await putOut(api, { gold: 2_000 });
    await g.voyage.take("boat", { navigator: false, weeks: 1 });
    await g.voyage.board();
    expect(g.voyage.courseTo("2505")).toBeNull();
    await g.course("1306");
    expect(await g.voyage.sail("southeast")).toBe(false);
    expect(g.game.said.at(-1)).toMatch(/keeps to the coast/);
  }, 240_000);
});

describe("fights at sea", () => {
  it("have a deck for every ship, with room for both sides and no way off", () => {
    for (const ours of SHIP_KINDS)
      for (const seed of ["a", "b", "c", "d", "e", "f"])
        for (const theirs of [null, ...SHIP_KINDS]) {
          const sp = shipDeck(ours, theirs ? "ship" : "swimmers", theirs, seed);
          expect(setPieceProblems(sp), `${ours}/${theirs}/${seed}\n${sp.rows.join("\n")}`).toEqual([]);
          const c = compileSetPiece(sp);
          expect(c.battlefield.exits).toEqual([]);
          const open = c.battlefield.width * c.battlefield.height - c.battlefield.blocked.length;
          expect(open).toBeGreaterThan(theirs ? 50 : 28);
          expect(shipDeck(ours, theirs ? "ship" : "swimmers", theirs, seed)).toEqual(sp);
        }
    expect(SHIPS.small.seaworthy).toBe(true);
  });

  it("start with pirates sighted, outrun or alongside, and are fought on deck", async () => {
    const { player: api } = await bootNodeEngine();
    const g = await putOut(api, { gold: 9_000 });
    const { voyage, game } = g;
    await voyage.take("small", { navigator: true });
    await voyage.board();
    // 1d6: company today. Then the hex it comes at, people, pirates (12), four of them, sighted by both.
    const company = (): [string, number][] => [
      ["1d6", 1],
      ["1d15", 2],
      ["1d8", 1],
      ["1d12", 12],
      ["1d6", 6],
      ["1d6", 6],
      ["4d6", 14],
    ];
    game.dice.push(...company());
    await g.course("1808");
    expect(game.v.mode, game.said.join(" | ")).toBe("encounter");
    expect(voyage.state.meeting).toMatchObject({ id: "pirate", kind: "ship", caught: false });
    if (["attacks", "hostile"].includes(game.v.encounter!.stance!)) expect(voyage.odds()).toBe(50);
    else await g.referee({ command_type: "end_encounter", outcome: "departed" } as AnyCommand);
    if (game.v.mode === "encounter") {
      game.dice.push(["1d100", 50]);
      expect(await voyage.slipAway()).toBe(true);
    } else await voyage.settle();
    expect(game.v.mode).toBe("traveling");
    expect(voyage.state.meeting).toBeNull();

    await voyage.anchor("night");
    while (voyage.dark) await voyage.anchor("night");
    await voyage.bring({ id: "pirate", count_fixed: 4 });
    await g.referee({ command_type: "end_encounter", outcome: "departed" } as AnyCommand);
    await voyage.settle();
    await voyage.bring({ id: "sea_serpent_lesser", count_fixed: 1 });
    expect(voyage.state.meeting).toMatchObject({ kind: "swimmers", speed: 50 });
    if (voyage.odds() !== 100) {
      expect(voyage.odds()).toBe(80);
      game.dice.push(["1d100", 81]);
      expect(await voyage.slipAway()).toBe(false);
      expect(voyage.state.meeting!.caught).toBe(true);
      expect(voyage.odds()).toBeNull();
      expect(game.v.encounter!.groups[0]).toMatchObject({ count: 1, distance_feet: 60 });
      expect(game.v.encounter!.stance).toBe("attacks");
    }
    const piece = compileSetPiece(shipDeck("small", "swimmers", null, "x"));
    const put = await g.referee(setBattlefieldCommand(piece) as AnyCommand);
    expect(put.accepted, JSON.stringify(put.rejections)).toBe(true);
    await g.ok({ command_type: "engage_battle" });
    expect(game.v.mode).toBe("tactical");
  }, 240_000);
});

it("rolls dice the engine hasn't got", async () => {
  const { player: api } = await bootNodeEngine();
  const g = await putOut(api);
  const seen = new Set<number>();
  for (let i = 0; i < 60; i++) seen.add(await rollDice(api, g.path.session_id, "1d5"));
  expect([...seen].sort()).toEqual([1, 2, 3, 4, 5]);
  for (let i = 0; i < 20; i++) expect(await rollDice(api, g.path.session_id, "1d15")).toBeLessThanOrEqual(15);
  expect(await rollDice(api, g.path.session_id, "1d1")).toBe(1);
}, 120_000);
