import { readFileSync } from "node:fs";
import { expect, it, vi, afterEach } from "vitest";
import { bootNodeEngine } from "./node-engine";
import { unpack, sidecarFor } from "../src/module/bxmod";
import { adventureChoices, createSampleParty, installBundledAdventures, isBundled, recommendedLevel } from "../src/game/setup";

afterEach(() => vi.unstubAllGlobals());
it("retires the old module, installs each expedition once and creates a party at its advertised level", async () => {
  const { api } = await bootNodeEngine();
  const data = new Map<string, string>();
  vi.stubGlobal("localStorage", { getItem: (k: string) => data.get(k) ?? null, setItem: (k: string, v: string) => data.set(k, v) });
  const old = unpack(readFileSync(new URL("./fixtures/sunstone.bxmod.json", import.meta.url), "utf8")).adventure;
  const legacy = await api.call("upload_adventure", { body: old as never });
  const s = await api.call("create_session", { body: { adventure_id: legacy.id!, seed: 55, character_ids: await createSampleParty(api) } });
  await installBundledAdventures(api);
  await installBundledAdventures(api);
  const { items } = await api.call("list_adventures", { query: { limit: 200 } });
  expect(items.map((a) => a.name)).not.toContain(old.payload.name);
  expect(items.filter((a) => isBundled(a.name))).toHaveLength(10);
  expect((await api.call("get_player_view", { path: { session_id: s.id } })).party).toHaveLength(6);
  const levels: number[] = [];
  for (const a of items.filter((a) => isBundled(a.name))) {
    const level = recommendedLevel(a.name);
    if (level < 2) continue;
    levels.push(level);
    if (a.name === "The Last Post of Winter") expect(sidecarFor(a.name)?.sites && Object.keys(sidecarFor(a.name)!.sites!)).toHaveLength(4);
    else if (a.name === "The Day the Lake Went Out") expect(Object.keys(sidecarFor(a.name)!.sites!)).toHaveLength(12);
    else expect(sidecarFor(a.name)?.events?.filter((e) => e.trigger.on === "action" && e.trigger.where === "town")).toHaveLength(3);
    const ids = await createSampleParty(api, undefined, level);
    const session = await api.call("create_session", { body: { adventure_id: a.id!, seed: 55, character_ids: ids } });
    const v = await api.call("get_player_view", { path: { session_id: session.id } });
    expect(v.party.map((m) => m.level)).toEqual(Array(6).fill(level));
  }
  expect(levels.sort()).toEqual([2, 3, 3, 3, 4, 5, 6]);
}, 120000);

it("pins the world and then Wardstones first, while respecting a previous selection", () => {
  const campaign = { id: "campaign", name: "The Six Wardstones of Brackenford" };
  const other = { id: "other", name: "Another adventure" };
  const world = { id: "world", name: "The Road to Mount Cinder" };
  const last = { id: "last", name: "Last adventure" };
  const all = [{ id: "builtin-barrow", name: "Barrow" }, other, last, campaign, world];
  expect(adventureChoices(all, null)).toEqual({ items: [world, campaign, other, last], pick: world });
  expect(adventureChoices(all, "other").pick).toBe(other);
  expect(adventureChoices(all, "removed").pick).toBe(world);
});
