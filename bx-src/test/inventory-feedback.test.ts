import { afterEach, expect, it, vi } from "vitest";
import type { AnyCommand } from "../src/engine/api";
import { cache } from "../src/game/adventures/dungeon-kit";
import { buildProving } from "../src/game/adventures/proving-source";
import { premadeAt, importPremade } from "../src/game/premades/pool";
import { carriedBy } from "../src/game/sheet";
import { Game } from "../src/game/store";
import { bootNodeEngine } from "./node-engine";

afterEach(() => vi.unstubAllGlobals());

it("reports inventory transfers, potion outcomes and each member's share of room loot", async () => {
  vi.stubGlobal("localStorage", { getItem: () => null, setItem: () => {} });
  const { player: api } = await bootNodeEngine();
  const doc = buildProving().doc;
  const level = doc.payload.dungeons[0]!.levels[0]!;
  const room = level.areas[0]!;
  room.encounter = null;
  room.cells.push(level.entrance);
  room.features = [cache("loot", "A chest", {
    cell: level.entrance, coins: { gp: 43, sp: 9 }, items: ["torch", "torch", "dagger"],
    magic: ["potion_of_healing"],
    valuables: [{ id: "", name: "opal", kind: "gem", value_gp: 80, phrase: "", weight_coins: 0 }],
  })];
  const info = await api.call("upload_adventure", { body: doc, role: "referee" });
  const ids = [];
  for (const name of ["Bram", "Brenna"]) ids.push(await importPremade(api, { ...await premadeAt(name, 2), current_hp: 3 }));
  const session = await api.call("create_session", { role: "referee", body: { adventure_id: info.id, character_ids: ids, seed: 5 } });
  const game = new Game(api);
  await game.open(session.id);
  const bram = () => game.view!.party[0]!;
  const character_id = bram().id;
  const pack = () => carriedBy(bram(), game.view!);
  let notice = "";
  game.onChange(c => { notice = c.notice?.join(" ") ?? ""; });
  const ally = game.view!.party[1]!.id;
  await game.send({ command_type: "give_items", character_id, recipient_id: ally, coins: { gp: 1 } } as AnyCommand);
  expect(notice).toContain("Bram gives 1 gp in coin to Brenna.");
  const drink = (item_id: string) => game.send({ command_type: "use_item", character_id, item_id, target_id: character_id });
  const bottle = pack().find(t => t.name === "potion of healing")!;
  await game.send({ command_type: "give_items", character_id, recipient_id: ally, item_ids: [bottle.ref] });
  expect(notice).toContain("Bram gives a potion of healing to Brenna.");
  await game.send({ command_type: "give_items", character_id: ally, recipient_id: character_id, item_ids: [bottle.ref] });
  expect(notice).toContain("Brenna gives a potion of healing to Bram.");
  expect((await drink(bottle.ref))?.accepted).toBe(true);
  expect(pack().some(t => t.ref === bottle.ref)).toBe(false);
  expect(bram().current_hp).toBeGreaterThan(3);
  expect(notice).toContain("Bram drinks the potion of healing");
  expect(notice).toContain(`${bram().current_hp}/${bram().max_hp} HP`);
  expect((await drink(bottle.ref))?.accepted).toBe(false);
  expect(notice).not.toContain("drinks");

  await game.send({ command_type: "set_party_columns", columns: 1 });
  const save = await api.call("save_session", { path: { session_id: session.id }, body: { label: "Single file" } });
  const restored = await api.call("restore_save", { path: { save_id: save.id }, body: {} });
  await game.open(restored.id);
  expect(game.view!.party_columns).toBe(1);
  await game.send({ command_type: "enter_dungeon", dungeon_id: "grounds" });
  await game.send({ command_type: "take_treasure", feature_id: game.view!.features_here[0]! });
  expect(notice).toContain("Bram acquires a potion, an opal, 22 gp, and 5 sp");
  expect(notice).toContain("Brenna acquires 2 torches, a dagger, 21 gp, and 4 sp");
  expect(notice).not.toContain("healing");
  const recipient_id = ally;
  await game.send({ command_type: "drop_items", character_id: recipient_id, item_ids: ["torch"] });
  await game.send({ command_type: "take_treasure", feature_id: "pile", recipient_id });
  expect(notice).toMatch(/Brenna .*torch/);
  expect(notice).not.toContain("Bram");

  for (const item_id of ["potion_of_fire_resistance", "potion_of_invisibility"]) {
    await game.referee({ command_type: "grant_item", character_id, item_id, quantity: 1, spell_ids: [] });
    await drink(pack().filter(t => t.name === "potion").at(-1)!.ref);
    expect(notice).not.toContain("magic-item-");
    if (item_id === "potion_of_fire_resistance") expect(notice).toContain("Bram gains fire resistance");
    else expect(notice).toContain("Both effects cancel");
  }
}, 60000);
