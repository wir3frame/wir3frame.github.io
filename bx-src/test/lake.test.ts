// "The Day the Lake Went Out": built from its source, accepted by the engine, its tables kept to the budget, and
// everything hidden in it found by somebody's word. Build the module again with UPDATE_MODULE=1.
import { readFileSync, writeFileSync } from "node:fs";
import { beforeAll, expect, it } from "vitest";
import type { BxApi } from "../src/engine/api";
import { payloadOf } from "../src/editor/model";
import { type Foe, foeOf, shares, tableNotes, zoneMonsters } from "../src/editor/world-balance";
import { terrainAt, walkable, worldNotes, zoneAt } from "../src/editor/world-model";
import { DOORS, LAND, TOWNS } from "../src/game/adventures/lake/map";
import { PLACES } from "../src/game/adventures/lake/places";
import { buildLake } from "../src/game/adventures/lake/source";
import { JOBS, READINGS } from "../src/game/adventures/lake/tales";
import { catalogs, pack, unpack } from "../src/module/bxmod";
import { compileSetPiece, setPieceProblems } from "../src/module/setpiece";
import { validateSidecar } from "../src/module/sidecar";
import { bootNodeEngine } from "./node-engine";
import { allFoes } from "./sites";

const FILE = new URL("../src/game/adventures/lake.bxmod.json", import.meta.url);
let api: BxApi;
let built: ReturnType<typeof buildLake>;
const foes = new Map<string, Foe>();
beforeAll(async () => {
  ({ api } = await bootNodeEngine());
  built = buildLake(await allFoes(api));
  for (const id of zoneMonsters(payloadOf(built.doc))) foes.set(id, foeOf(await api.call("get_monster", { path: { monster_id: id } })));
}, 120_000);

it("is built from its source, and the engine accepts it", async () => {
  const { doc, bx } = built;
  const check = await api.call("validate_adventure", { body: doc as never });
  expect(check.valid, JSON.stringify(check).slice(0, 1500)).toBe(true);
  expect(check.unknown_fields).toEqual([]);
  expect(validateSidecar(bx, doc, await catalogs(api))).toEqual([]);
  expect(worldNotes(payloadOf(doc), bx)).toEqual([]);
  const text = `${JSON.stringify(pack(doc, bx))}\n`;
  if (process.env.UPDATE_MODULE) writeFileSync(FILE, text);
  expect(unpack(readFileSync(FILE, "utf8")), "lake.bxmod.json is out of date: run with UPDATE_MODULE=1").toEqual(unpack(text));
}, 120_000);

it("keeps each depth's table to the budget at its lowest level", () => {
  for (const z of payloadOf(built.doc).setting!.region.zones) {
    const s = shares(z.table!, foes, z.table!.min_level!);
    expect(
      [s.Easy, s.Fair, s.Hard, s.Deadly, s.none].map((x) => Math.round(x * 100)),
      z.id,
    ).toEqual([35, 45, 15, 5, 0]);
    expect(tableNotes(z, foes)).toEqual([]);
  }
});

it("lies like a bowl, with everything at the depth it says", () => {
  const { region } = payloadOf(built.doc).setting!;
  expect(new Set(LAND.map((r) => r.length))).toEqual(new Set([20]));
  const dry = walkable(region, TOWNS[0]!.at);
  const land = (at: string) => zoneAt(region, at)!.id;
  for (const t of TOWNS) expect(land(t.at), t.id).toBe(t.land);
  for (const r of READINGS) for (const s of r.sites) expect(land(DOORS[s]), s).toBe(r.land);
  expect(land(DOORS.plug)).toBe("deeps");
  const spots = [...Object.values(DOORS), ...PLACES.map((x) => x.at), ...TOWNS.map((t) => t.at)];
  expect(new Set(spots).size, "two things on one hex").toBe(spots.length);
  for (const at of spots) expect(dry.has(at), `${at} is ${terrainAt(region, at)}`).toBe(true);
});

it("draws battlefields the engine can use", () => {
  for (const x of PLACES) {
    if (!x.field) continue;
    expect(setPieceProblems(x.field), x.name).toEqual([]);
    expect(compileSetPiece(x.field).party_anchor).toBeTruthy();
  }
});

it("points to every hidden site from somewhere on the map, and from a town", () => {
  const { bx } = built;
  const map = JSON.stringify(PLACES);
  const towns = Object.values(bx.settlements!).flatMap((s) => (s.rumours ?? []).map((r) => r.flag?.key));
  for (const j of JOBS) {
    expect(map, `no place shows ${j.site}`).toContain(`"${j.site}.known"`);
    if (j.asked) expect(towns, `nobody talks about ${j.site}`).toContain(`${j.site}.known`);
    expect(!!bx.sites![j.site], j.site).toBe(true);
  }
});

it("gives what it has to give before any page a game can be left on", () => {
  const pages = ["text", "say", "ask", "input"];
  for (const e of built.bx.events!) {
    if (e.repeatable) continue;
    const page = e.steps.findIndex((s) => pages.includes(s.do));
    if (page >= 0)
      expect(
        e.steps.slice(page).filter((s) => ["flag", "add", "referee"].includes(s.do)),
        e.id,
      ).toEqual([]);
  }
  expect(built.bx.events!.find((e) => e.id === "plug-ending")?.repeatable).toBe(true);
});
