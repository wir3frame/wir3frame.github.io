import { readFileSync } from "node:fs";
import { afterEach, expect, it, vi } from "vitest";
import { parseJson, stringifyJson } from "../src/engine/api";
import { verifiedResponse } from "../src/engine/integrity";
import { preference, stringList } from "../src/game/preferences";
import { exportBackup, importBackup } from "../src/game/backup";
import { registerBundledSidecars } from "../src/game/setup";
import { importModule, unpack } from "../src/module/bxmod";
import { checkTree, cleanSidecar, readDocument } from "../src/module/guard";
import { bootNodeEngine } from "./node-engine";
import { premadeParty } from "./premade-party";

const sample = readFileSync(new URL("../src/game/adventures/greyfen.bxmod.json", import.meta.url), "utf8");
afterEach(() => vi.unstubAllGlobals());

it("cleans embedded and legacy art and retains SVG references and geometry", () => {
  const mod = JSON.parse(sample);
  mod.bx.svgs = { badge: '<svg viewBox="0 0 20 20"><defs><linearGradient id="gold"><stop offset="0"/></linearGradient></defs><circle r="4" fill="url(#gold)" onclick="ignored"/><image href="https://example.org/"/></svg>' };
  const markup = unpack(JSON.stringify(mod)).bx!.svgs!.badge!;
  expect(markup).toContain('fill="url(#gold)"');
  expect(markup).toContain('viewBox="0 0 20 20"');
  expect(markup).not.toMatch(/onclick|https:|<image/);
  expect(cleanSidecar(mod.bx, true).svgs!.badge).toBe(markup);
  expect(() => cleanSidecar({ ...mod.bx, svgs: { bad: "invalid" } })).toThrow();
});

it("bounds files before reading and rejects unsafe dimensions, depth and reserved keys", async () => {
  const text = vi.fn();
  await expect(readDocument({ size: 9000000, text } as unknown as File)).rejects.toThrow(/limit/);
  expect(text).not.toHaveBeenCalled();
  const mod = JSON.parse(sample);
  mod.adventure.payload.dungeons[0].levels[0].width = 100000;
  expect(() => unpack(JSON.stringify(mod))).toThrow(/map/);
  expect(() => checkTree(JSON.parse('{"__proto__":1}'))).toThrow(/Reserved/);
  expect(() => checkTree(JSON.parse("[".repeat(80) + "]".repeat(80)))).toThrow(/nested/);
});

it("keeps a recovery copy when old party preferences cannot be read", () => {
  const prefs = new Map([["party", "{invalid"]]);
  vi.stubGlobal("localStorage", { getItem: (k: string) => prefs.get(k) ?? null, setItem: (k: string, v: string) => prefs.set(k, v) });
  expect(preference("party", stringList, [])).toEqual([]);
  expect(prefs.get("party.recovery")).toBe("{invalid");
});

it("retries stale engine bytes and rejects a second mismatch", async () => {
  const url = "https://example.org/bx/engine/test";
  const expected = "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad";
  const request = vi.fn().mockResolvedValueOnce(new Response("stale")).mockResolvedValueOnce(new Response("abc"));
  expect(await (await verifiedResponse(url, expected, request)).text()).toBe("abc");
  expect(request).toHaveBeenLastCalledWith(url, { cache: "reload" });
  await expect(verifiedResponse(url, expected, async () => new Response("stale"))).rejects.toThrow(/integrity/);
});

it("protects installed modules and restores a labelled backup without overwriting the original", async () => {
  const shelf = new Map<string, string>();
  vi.stubGlobal("localStorage", { getItem: (k: string) => shelf.get(k) ?? null, setItem: (k: string, v: string) => shelf.set(k, v) });
  const { api } = await bootNodeEngine();
  registerBundledSidecars();
  const storage = localStorage;
  vi.stubGlobal("localStorage", { ...storage, setItem: () => { throw new Error("quota exceeded"); } });
  await expect(importModule(api, sample)).rejects.toThrow(/quota/);
  expect((await api.call("list_adventures", { query: {} })).items.some(a => a.name === JSON.parse(sample).adventure.payload.name)).toBe(false);
  vi.stubGlobal("localStorage", storage);
  const original = await importModule(api, sample);
  await expect(importModule(api, sample, () => false)).rejects.toThrow(/cancelled/);
  const bundled = readFileSync(new URL("../src/game/adventures/wardstones.bxmod.json", import.meta.url), "utf8");
  await expect(importModule(api, bundled, () => true)).rejects.toThrow(/bundled/);
  const session = await api.call("create_session", { body: { adventure_id: original.adventureId, character_ids: await premadeParty(api), seed: 42 } });
  const save = await api.call("save_session", { path: { session_id: session.id }, body: { label: "Before travelling" } });
  const text = await exportBackup(api, save);
  const backup = parseJson(text) as { document: unknown; bx: unknown };
  expect(backup.bx).toBeTruthy();
  const invalid = { ...backup, bx: { kind: "unknown" } };
  await expect(importBackup(api, stringifyJson(invalid))).rejects.toThrow();
  const copy = await importBackup(api, stringifyJson(backup.document));
  expect(copy.id).not.toBe(save.id);
  const restored = await api.call("restore_save", { path: { save_id: copy.id }, body: {} });
  const view = (session_id: string) => api.call("get_player_view", { path: { session_id } });
  expect((await view(restored.id)).party).toEqual((await view(session.id)).party);
  expect((await api.call("get_save", { path: { save_id: save.id } })).label).toBe(save.label);
}, 90000);
