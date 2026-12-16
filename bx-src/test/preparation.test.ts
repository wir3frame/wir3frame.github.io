import { afterEach, expect, it, vi } from "vitest";
import type { AnyCommand } from "../src/engine/api";
import { premadeAt, importPremade } from "../src/game/premades/pool";
import { buildProving } from "../src/game/adventures/proving-source";
import { bootNodeEngine } from "./node-engine";
import { Game } from "../src/game/store";
import { buyScroll, loadShopSpells } from "../src/game/magic-shop";

import { dailySlots, bookStatus } from "../src/game/preparation";
import { carriedBy, recordScroll } from "../src/game/sheet";

afterEach(() => vi.unstubAllGlobals());

it("learns an eligible purchased spell, prepares three levels and replaces remaining copies after rest", async () => {
  vi.stubGlobal("localStorage", { getItem: () => null, setItem: () => {}, removeItem: () => {} });
  const { player: api } = await bootNodeEngine();
  const info = await api.call("upload_adventure", { body: buildProving().doc as never, role: "referee" });
  const mage = (await premadeAt("Mirelle", 6))!;
  const rosterId = await importPremade(api, mage);
  const bramId = await importPremade(api, (await premadeAt("Bram", 6))!);
  const clericId = await importPremade(api, (await premadeAt("Tomas", 6))!);
  const s = await api.call("create_session", {
    body: { adventure_id: info.id!, character_ids: [rosterId, bramId, clericId], seed: 7, ruleset: { combat_mode: "tactical" } },
    role: "referee",
  });
  const character_id = (await api.call("get_player_view", { path: { session_id: s.id } })).party[0]!.id;
  const game = new Game(api);
  await game.open(s.id);
  const member = () => game.view!.party[0]!;
  const bram = game.view!.party[1]!;
  expect(bram.movement_rate_feet).toBeGreaterThan(0);
  expect(bram.inventory).toMatchObject({ wielded: [{ template_id: "war_hammer_plus_2" }], shield: { template_id: "shield_plus_1" } });
  expect(member().spell_book).toEqual([]);
  expect(member().preparable_spells).toEqual([]);
  const catalog = await loadShopSpells(api);
  for (const id of ["sleep", "mirror_image", "web", "haste"]) {
    const scroll = catalog.find((s) => s.id === id)!;
    expect(await buyScroll(game, member(), scroll)).toBe(true);
    expect(bookStatus(member(), game.view!, id)).toBeNull();
    const copies = () =>
      carriedBy(member(), game.view!)
        .filter((t) => t.spells?.includes(id))
        .map((t) => t.ref);
    const scrollId = copies()[0]!;
    expect(scrollId).toBeTruthy();
    if (id === "web") {
      expect(await buyScroll(game, member(), scroll)).toBe(true);
      expect(copies()).toHaveLength(2);
      expect(await recordScroll(game, character_id, scrollId, "haste")).toBe(false);
      expect(copies()).toHaveLength(2);
    }
    const remaining = copies().filter((ref) => ref !== scrollId);
    expect(await recordScroll(game, character_id, scrollId, id)).toBe(true);
    expect(copies()).toEqual(remaining);
    expect(member().spell_book).toContain(id);
    if (id === "web") {
      expect(await recordScroll(game, character_id, remaining[0]!, id)).toBe(false);
      expect(copies()).toEqual(remaining);
      await game.open(s.id);
      expect(copies()).toEqual(remaining);
      expect(member().spell_book).toContain(id);
    }
  }
  const send = async (body: Record<string, unknown>) => {
    const out = await game.send(body as AnyCommand);
    expect(out?.accepted, JSON.stringify(out?.rejections)).toBe(true);
  };
  expect(member().spell_book).toContain("web");
  expect(bookStatus(member(), game.view!, "web")).toMatch(/Already/);
  expect(bookStatus(member(), game.view!, "invisibility", 2)).toMatch(/full/);
  const slots = dailySlots(member(), game.view!);
  expect(slots.map((row) => row.level)).toEqual([1, 2, 3]);
  expect(slots.map((row) => row.slots.length)).toEqual([2, 2, 2]);
  expect(slots[1]!.choices.some((c) => c.spell_id === "web")).toBe(true);
  expect(slots[2]!.choices.some((c) => c.spell_id === "haste")).toBe(true);
  const cleric = game.view!.party[2]!;
  expect(cleric.can_prepare_now).toBe(true);
  const prayer = cleric.preparable_spells.find((id) => game.view!.spell_levels[id] === 1)!;
  await send({ command_type: "prepare_spells", character_id: cleric.id, selections: [{ spell_id: prayer }] });
  expect(game.view!.party[2]!.needs_sleep_to_prepare).toBe(true);
  expect(member().can_prepare_now).toBe(true);
  const prepare = (ids: string[]) => send({ command_type: "prepare_spells", character_id, selections: ids.map((spell_id) => ({ spell_id })) });
  await prepare(["sleep", "sleep", "web", "mirror_image", "haste"]);
  expect(member().memorized_spells).toHaveLength(5);
  await game.open(s.id);
  expect(member().can_prepare_now).toBe(false);
  expect(game.view!.party[2]!.can_prepare_now).toBe(false);
  await send({ command_type: "rest", kind: "night" });
  expect(member().can_prepare_now).toBe(true);
  await prepare(["sleep", "web", "haste"]);
  expect(member().memorized_spells).toHaveLength(3);
}, 120000);
