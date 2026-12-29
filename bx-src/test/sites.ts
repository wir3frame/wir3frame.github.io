// What the site tests share: a module with one site built in it, and every monster the builder uses.
import { expect } from "vitest";
import type { AnyCommand, BxApi } from "../src/engine/api";
import { blankAdventure, payloadOf } from "../src/editor/model";
import { type SitePlan, buildSite } from "../src/editor/site-generator";
import { KINDS, TROUPES, troupesFor } from "../src/editor/site-kinds";
import { type Foe, foeOf } from "../src/editor/world-balance";
import { paintTerrain, startMap, terrainAt } from "../src/editor/world-model";
import type { AdventureDocument, Terrain } from "../src/engine/bxapi";
import type { Sidecar } from "../src/module/sidecar";
import { importPremade, premadeAt } from "../src/game/premades/pool";
import { rulesetFor } from "../src/game/tactical";
import { catalogs, emptySidecar } from "../src/module/bxmod";
import { validateSidecar } from "../src/module/sidecar";
import { SITE_KINDS, SITE_SIZES } from "../src/module/site";
import { buildHexvale } from "../src/game/adventures/hexvale-source";
import { bootNodeEngine } from "./node-engine";
import { sendAsReferee } from "../src/module/runtime";
import { type SetPiece, setPieceFromCells } from "../src/module/setpiece";
import { closeSetPieceCells } from "../src/module/setpiece-place";
import { fightRoom } from "./expedition-battle";
import { SIX } from "./premade-party";

export async function allFoes(api: BxApi): Promise<Map<string, Foe>> {
  const ids = [...new Set(["giant_rat", ...Object.values(TROUPES).flatMap((t) => t.folk)])];
  return new Map(await Promise.all(ids.map(async (id) => [id, foeOf(await api.call("get_monster", { path: { monster_id: id } }))] as const)));
}

/** A module with a map of one kind of country, and this site in its only dungeon. */
export function oneSite(plan: SitePlan, foes: ReadonlyMap<string, Foe>, terrain: Terrain = "hills", map = true) {
  const doc = blankAdventure("One site");
  const bx = emptySidecar("One site");
  const p = payloadOf(doc);
  p.party = { min_level: plan.levels[0], max_level: plan.levels[1], min_size: 1, max_size: 6 };
  if (map) {
    startMap(doc, { width: 9, height: 9 }, bx);
    paintTerrain(p, [p.placement!.dungeons.dungeon!.at], terrain);
  }
  const site = buildSite(doc, bx, "dungeon", plan, foes);
  return { doc, bx, p, site, d: p.dungeons.find((x) => x.id === "dungeon")! };
}

/**
 * Fight every guarded room of a site on Quick, each from a fresh start, with six premades of its lowest level.
 * A room is fought once, and on up to six seeds after a loss. Gives each room's wins, fights and last result.
 */
export async function fightSite(api: BxApi, foes: ReadonlyMap<string, Foe>, plan: SitePlan, terrain?: Terrain, bossField?: SetPiece) {
  const { doc, bx } = oneSite(plan, foes, terrain);
  const [boss] = Object.keys(bx.set_pieces!);
  if (boss && bossField) bx.set_pieces![boss] = bossField;
  return fightDungeon(api, doc, bx, "dungeon", plan.levels[0]);
}

/**
 * The same for a site as a module has it, room for room: the builder makes others for a site by another name.
 * With `leader`, only its last room, on that many seeds.
 */
export async function fightDungeon(api: BxApi, doc: AdventureDocument, sidecar: Sidecar, id: string, level: number, leader = 0) {
  const bx = { ...sidecar, set_pieces: { ...sidecar.set_pieces } };
  const d = payloadOf(doc).dungeons.find((x) => x.id === id)!;
  const boss = Object.keys(bx.set_pieces).find((k) => k.startsWith(`${id}:`));
  const door = payloadOf(doc).placement!.dungeons[id]!;
  // Every fight needs a field: the ordinary rooms are fought on their own bare floors.
  for (const l of d.levels) for (const a of l.areas) if (a.encounter) bx.set_pieces[`${id}:${l.number}:${a.id}`] ??= setPieceFromCells(a.cells as [number, number][]);
  const up = await api.call("upload_adventure", { body: closeSetPieceCells(doc, bx) as never, role: "referee" });
  const character_ids: string[] = [];
  for (const name of SIX) character_ids.push(await importPremade(api, (await premadeAt(name, Math.min(6, level)))!));
  // The party at the door with its torches lit, once for each seed: a save keeps its own dice.
  const saves = new Map<number, string>();
  const start = async (seed: number) => {
    const s = await api.call("create_session", { body: { adventure_id: up.id!, character_ids, seed, ruleset: rulesetFor(bx.ruleset) } as never, role: "referee" });
    const path = { session_id: s.id };
    const hidden = door.shown_when as { key: string } | null;
    if (hidden) await sendAsReferee(api, s.id, { command_type: "set_flag", source: null, key: hidden.key, value: true } as unknown as AnyCommand);
    await sendAsReferee(api, s.id, { command_type: "place_party", source: null, location: { kind: "wilderness" }, hex: door.at } as unknown as AnyCommand);
    await api.call("send_command", { path, body: { command_type: "enter_dungeon", dungeon_id: id } as AnyCommand });
    const { party } = await api.call("get_player_view", { path });
    for (const m of [party[0]!, party[2]!]) {
      for (const item_id of ["torch", "tinder_box"])
        await sendAsReferee(api, s.id, { command_type: "grant_item", source: null, character_id: m.id, item_id, quantity: 1, spell_ids: [] } as unknown as AnyCommand);
      await api.call("send_command", { path, body: { command_type: "light_source", character_id: m.id, item_id: "torch", until_lit: true } as AnyCommand });
    }
    const save = await api.call("save_session", { path, body: { label: "at the door" } });
    saves.set(seed, save.id);
    return save.id;
  };
  const out: { room: string; boss: boolean; who: string; won: number; fought: number; last: string }[] = [];
  for (const l of d.levels)
    for (const a of l.areas) {
      const key = `${id}:${l.number}:${a.id}`;
      if (!a.encounter || (leader && key !== boss)) continue;
      const r = { room: a.name, boss: key === boss, who: a.encounter.monsters.map((m) => `${m.count_fixed} ${m.template_id}`).join(" + "), won: 0, fought: 0, last: "" };
      for (let seed = 1; seed <= (leader || (r.won === r.fought ? 1 : 6)); seed++) {
        const game = await api.call("restore_save", { path: { save_id: saves.get(seed) ?? (await start(seed)) }, body: {} });
        r.last = await fightRoom(api, game.id, id, a, bx, l.number);
        r.fought++;
        if (r.last.startsWith("exploring")) r.won++;
        await api.call("delete_session", { path: { session_id: game.id } });
      }
      out.push(r);
    }
  return out;
}

/** One site of each kind that suits a zone of the Hexvale's map, on a hex of that zone's own country. */
export function zoneSites(zone: string): { plan: SitePlan; terrain: Terrain }[] {
  const { region } = payloadOf(buildHexvale().doc).setting!;
  const z = region.zones.find((x) => x.id === zone)!;
  const lands = [...new Set(z.hexes.map((at) => terrainAt(region, at)!))].filter((t) => t !== "water");
  const levels: [number, number] = [z.table!.min_level!, z.table!.max_level!];
  return SITE_KINDS.flatMap((kind, i) => {
    const terrain = lands.find((t) => KINDS[kind].lands.includes(t));
    if (!terrain) return [];
    const who = troupesFor(kind, levels[0], terrain);
    return [{ terrain, plan: { kind, size: SITE_SIZES[i % 2]!, seed: 40 + i, levels, holders: who[i % who.length]!, back: KINDS[kind].backWay } }];
  });
}

/** The checkpoint of W6 for one zone: every site passes the engine's checks and BX's, and every fight in it can be won. */
export async function holdZone(zone: string, half: 0 | 1) {
  const { api } = await bootNodeEngine();
  const foes = await allFoes(api);
  const library = await catalogs(api);
  const sites = zoneSites(zone);
  expect(sites.length).toBeGreaterThan(8);
  for (const { plan, terrain } of sites.filter((_, i) => i % 2 === half)) {
    const { doc, bx } = oneSite(plan, foes, terrain);
    const what = `${zone}: ${plan.kind} held by ${plan.holders}`;
    expect(validateSidecar(bx, doc, library), what).toEqual([]);
    const check = await api.call("validate_adventure", { body: closeSetPieceCells(doc, bx) as never });
    expect(check.valid, `${what} ${JSON.stringify(check).slice(0, 600)}`).toBe(true);
    for (const r of await fightSite(api, foes, plan, terrain)) {
      const how = `${what}, ${r.room}: ${r.who}, won ${r.won} of ${r.fought} (${r.last})`;
      expect(r.last, how).toMatch(/^(exploring|game_over)/);
      expect(r.won, how).toBeGreaterThanOrEqual(r.fought === 1 ? 1 : r.boss ? 3 : 4);
    }
  }
}
