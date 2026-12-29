// The checkpoint of WILDERNESS-PLAN W8, on "The Road to Mount Cinder": a party puts the wreckers out, charters
// a ship at Gullhaven, fights off boarders on its deck, is saved and opened again at sea, clears the pirates'
// island and sails home for the reward.
import { expect, it } from "vitest";
import type { AnyCommand } from "../src/engine/api";
import { buildCinder } from "../src/game/adventures/cinder/source";
import { importPremade, premadeAt } from "../src/game/premades/pool";
import { candidates, nearestFirst, quickPlan, roundOrders } from "../src/game/long-range";
import { quickPartyCommand, tacticalOf } from "../src/game/tactical";
import { holds } from "../src/module/runtime";
import { theirShip } from "../src/module/sea";
import { compileSetPiece, setBattlefieldCommand } from "../src/module/setpiece";
import { shipDeck } from "../src/module/ship-deck";
import { bootNodeEngine } from "./node-engine";
import { SIX } from "./premade-party";
import { putOut } from "./sea-world";
import { allFoes } from "./sites";

it("a party sails to an island, fights off boarders, clears the hold and sails home, with a reload at sea", async () => {
  const { player: api, api: referee } = await bootNodeEngine();
  const world = buildCinder(await allFoes(referee));
  const characters: string[] = [];
  for (const name of SIX) characters.push(await importPremade(api, (await premadeAt(name, 4))!));
  let g = await putOut(api, { world, characters, gold: 1_000, from: "gullhaven", seed: 4 });

  // The quay is shut until the wreckers are out.
  const port = world.bx.settlements!.gullhaven!.port!;
  expect(holds(port.opens_when, {})).toBe(false);
  await g.referee({ command_type: "set_flag", key: "singing-cave.done", value: true } as AnyCommand);
  await g.events.afterChange();
  expect(holds(port.opens_when, { "singing-cave.done": g.events.flag("singing-cave.done")! })).toBe(true);
  await g.events.runAction("pirates-hold-job");
  expect(g.events.flag("pirates-hold.known")).toBe(true);

  expect(g.voyage.passages().map((p) => p.to.id)).toEqual(["cinderwharf"]);
  expect(await g.voyage.take("small", { navigator: true, weeks: 1 })).toBe(true);
  expect(await g.voyage.board()).toBe(true);
  await g.events.afterChange();

  // Half way there, somebody has the same idea about this ship.
  const way = g.voyage.courseTo("0517")!;
  expect(way.length).toBeGreaterThan(1);
  g.game.dice.push(["1d6", 1], ["1d15", 1], ["1d20", 8]);
  await g.course("0517");
  expect(g.voyage.state.meeting?.id, g.game.said.join(" | ")).toBe("pirate");
  expect(g.game.v.mode).toBe("encounter");
  if (g.voyage.odds() !== null && g.voyage.odds() !== 100) {
    g.game.dice.push(["1d100", 100]);
    expect(await g.voyage.slipAway()).toBe(false);
  }
  const field = compileSetPiece(shipDeck("small", "ship", theirShip("pirate"), "checkpoint"));
  const laid = await g.referee(setBattlefieldCommand(field) as AnyCommand);
  expect(laid.accepted, JSON.stringify(laid.rejections)).toBe(true);
  if (g.game.v.mode === "encounter") await g.ok({ command_type: "engage_battle" });
  const blocked = new Set(field.battlefield.blocked.map(String));
  let last: number | null = null;
  let onDeck = false;
  for (let n = 0; n < 900 && (g.game.v.mode === "tactical" || g.game.v.mode === "battle"); n++) {
    if (g.game.v.mode === "tactical") {
      const t = tacticalOf(g.game.v)!;
      expect(t.combatants.length).toBeGreaterThan(0);
      for (const c of t.combatants) expect(blocked.has(String(c.square)), `${c.id} is overboard at ${c.square}`).toBe(false);
      onDeck = true;
      const c = await quickPartyCommand(api, g.path.session_id, g.game.v);
      if (!c) break;
      await g.ok(c as never);
    } else {
      const preview = await api.call("preview_battle_round", { path: g.path, body: { declarations: [], candidates: candidates(g.game.v) } });
      const plan = quickPlan(g.game.v, preview, last);
      last = nearestFirst(g.game.v)[0]!.distance_feet;
      await g.ok({ command_type: "resolve_battle_round", declarations: roundOrders(plan, new Map(), g.game.v, preview) });
    }
  }
  expect(onDeck).toBe(true);
  expect(g.game.v.mode).toBe("traveling");
  await g.voyage.settle();
  expect(g.voyage.aboard).toBe(true);
  expect(g.voyage.state.meeting).toBeNull();

  // Saved in the middle of the Gulf, and opened again.
  const before = structuredClone(g.voyage.state);
  const save = await api.call("save_session", { path: g.path, body: { label: "at sea" } });
  g = await putOut(api, { world, save: save.id });
  expect(g.voyage.state).toEqual(before);
  expect(g.voyage.aboard).toBe(true);
  await g.course("0517");
  expect(g.voyage.landings()).toContain("0517");
  expect(await g.voyage.ashore("0517")).toEqual({ port: null });
  await g.events.afterChange();
  expect(g.game.v.travel!.at).toBe("0517");
  expect(g.voyage.beside).toBe(true);

  await g.ok({ command_type: "enter_dungeon", dungeon_id: "pirates-hold" });
  await g.referee({ command_type: "set_flag", key: "pirates-hold.done", value: true } as AnyCommand);
  await g.referee({ command_type: "place_party", location: { kind: "wilderness" }, hex: "0517" } as AnyCommand);
  await g.events.afterChange();

  expect(await g.voyage.board()).toBe(true);
  await g.course("0614");
  expect((await g.voyage.ashore("0614"))?.port?.id).toBe("gullhaven");
  await g.ok({ command_type: "enter_town" });
  await g.events.afterChange();
  await g.events.runAction("pirates-hold-job");
  expect(g.events.flag("pirates-hold.paid")).toBe(true);
  expect(await g.voyage.partWith()).toBe(true);
}, 600_000);
