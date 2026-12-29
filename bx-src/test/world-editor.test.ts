// Phase W4: the world editor's model. The W1 test map is built again from nothing with the functions the
// editor's tools call, passes the engine's checks, and is walked; land is generated; a map is resized with
// everything on it; and the checks find what an author would want to know.
import { describe, expect, it } from "vitest";
import type { AnyCommand } from "../src/engine/api";
import type { HexDirection, WanderingTable } from "../src/engine/bxapi";
import { addDungeon, blankAdventure, payloadOf, removeDungeon } from "../src/editor/model";
import { foeOf, average, rate, rollDice, shares, tableNotes, tryDays, zoneMonsters } from "../src/editor/world-balance";
import { LAND_PLAN, makeLand } from "../src/editor/world-generator";
import {
  addSpawn,
  addTown,
  addZone,
  allHexes,
  arrivalEvent,
  brush,
  chart,
  eraseRoutes,
  hexesApart,
  homeTown,
  landOf,
  layRoute,
  lineTo,
  moveTown,
  namePlace,
  paintTerrain,
  paintZone,
  placeSite,
  removeMap,
  removeSite,
  removeTown,
  removeZone,
  resizeMap,
  sameGround,
  setMark,
  sizeOf,
  startMap,
  tellOf,
  terrainAt,
  walkable,
  wholeChart,
  worldNotes,
} from "../src/editor/world-model";
import { buildHexvale } from "../src/game/adventures/hexvale-source";
import { HEX_DIRS, neighbour } from "../src/hex/geometry";
import { drawChart, drawLands } from "../src/hex/draw";
import { emptySidecar } from "../src/module/bxmod";
import { type Sidecar, validateSidecar } from "../src/module/sidecar";
import type { AdventureDocument } from "../src/engine/api";
import { bootNodeEngine } from "./node-engine";
import { premadeParty } from "./premade-party";

const body = (doc: AdventureDocument) => doc as unknown as Record<string, unknown>;

/** A module with a plain map, ready to draw on. */
function plain(width = 9, height = 9) {
  const doc = blankAdventure("A blank world");
  startMap(doc, { width, height });
  const p = payloadOf(doc);
  return { doc, p, bx: emptySidecar("A blank world"), region: p.setting!.region };
}

/** The Vale of Fernhallow's map, made only with what the editor's tools do. */
function rebuild(): { doc: AdventureDocument; bx: Sidecar } {
  const goal = payloadOf(buildHexvale().doc);
  const want = goal.setting!;
  const doc = blankAdventure("The Vale, rebuilt");
  const bx = emptySidecar("The Vale, rebuilt");
  const p = payloadOf(doc);
  p.town.name = "Fernhallow";
  p.dungeons[0]!.id = "tor-cellars";
  addDungeon(doc, "Eel Hole");
  const { width, height } = sizeOf(want.region);
  startMap(doc, { width, height, name: want.name });
  const s = p.setting!;
  // The tools a person would use, in the order they'd use them: land, towns, ways, dungeons, places, zones, chart.
  moveTown(p, s.towns[0].id, "0505");
  placeSite(p, "tor-cellars", "0203");
  placeSite(p, "eel-hole", "0208");
  p.placement!.dungeons["eel-hole"]!.charted = false;
  for (const at of allHexes(width, height)) expect(paintTerrain(p, [at], terrainAt(want.region, at)!)).toEqual([]);
  addTown(p, "1108", "Saltmere");
  for (const r of want.region.routes) layRoute(p, r.kind, [...r.path], r.name);
  for (const x of want.region.places) {
    namePlace(p, bx, x.at, x.name);
    Object.assign(s.region.places.at(-1)!, { description: x.description, landmark_range: x.landmark_range });
  }
  setMark(bx, "places", "Crow Tor", "landmark");
  for (const z of want.region.zones) {
    const made = addZone(p, z.id, z.hexes);
    Object.assign(made, { chance_in_six: z.chance_in_six, table: structuredClone(z.table) });
  }
  chart(p, allHexes(width, height), false);
  chart(p, want.region.charted as string[], true);
  return { doc, bx };
}

describe("painting a map", () => {
  it("starts with the town in the middle and the dungeon near it", () => {
    const { p, region } = plain(7, 5);
    expect(sizeOf(region)).toEqual({ width: 7, height: 5 });
    expect(p.setting!.towns[0]).toMatchObject({ at: "0403" });
    expect("travel_turns" in p.setting!.towns[0].town).toBe(false);
    expect(hexesApart(p.placement!.dungeons.dungeon!.at, "0403")).toBe(2);
  });

  it("counts hexes and walks straight lines", () => {
    const { region } = plain();
    for (const d of HEX_DIRS) expect(hexesApart("0505", neighbour("0505", d, 9, 9)!)).toBe(1);
    expect(hexesApart("0101", "0909")).toBe(12);
    const way = lineTo(region, "0101", "0906");
    expect(way).toHaveLength(hexesApart("0101", "0906"));
    ["0101", ...way].forEach((at, i, l) => i && expect(hexesApart(l[i - 1]!, at)).toBe(1));
    expect(brush(region, "0505", 1)).toHaveLength(7);
    expect(brush(region, "0505", 2)).toHaveLength(19);
  });

  it("keeps water off towns, dungeons and roads, and fills touching ground", () => {
    const { p, region } = plain();
    layRoute(p, "road", ["0505", "0605", "0705"]);
    const kept = paintTerrain(p, allHexes(9, 9), "water");
    expect(kept.sort()).toEqual(["0505", "0605", "0705", p.placement!.dungeons.dungeon!.at].sort());
    expect(Object.values(region.legend).sort()).toEqual(["grassland", "water"]);
    paintTerrain(p, sameGround(region, "0605"), "forest");
    expect(["0505", "0605", "0705"].map((at) => terrainAt(region, at))).toEqual(["forest", "forest", "forest"]);
    expect(terrainAt(region, "0101")).toBe("water");
    expect(() => layRoute(p, "river", ["0705", "0806"])).toThrow(/dry land/);
    expect(() => addTown(p, "0101")).toThrow(/dry land/);
  });

  it("carries a road on from where it ends, and cuts it where it's erased", () => {
    const { p, region } = plain();
    layRoute(p, "road", ["0101", "0102", "0103"], "The Old Road");
    layRoute(p, "road", ["0103", "0104"]);
    layRoute(p, "trail", ["0104", "0105"]);
    expect(region.routes.map((r) => [r.kind, r.name, r.path.length])).toEqual([
      ["road", "The Old Road", 4],
      ["trail", "", 2],
    ]);
    layRoute(p, "road", ["0201", "0101"]);
    expect(region.routes[0]!.path).toEqual(["0201", "0101", "0102", "0103", "0104"]);
    expect(layRoute(p, "road", ["0901"])).toBe(-1);
    expect(() => layRoute(p, "road", ["0901", "0903"])).toThrow(/neighbours/);
    eraseRoutes(p, ["0102"]);
    expect(region.routes.filter((r) => r.kind === "road").map((r) => [r.name, r.path])).toEqual([
      ["The Old Road", ["0201", "0101"]],
      ["The Old Road", ["0103", "0104"]],
    ]);
  });

  it("keeps a place's mark and battlefield with it when it's renamed, and drops them when it goes", () => {
    const { p, bx, region } = plain();
    namePlace(p, bx, "0202", "Old Mill");
    setMark(bx, "places", "Old Mill", "bridge");
    bx.world!.battlefields = { "place:Old Mill": { ground: "clear", rows: ["@.M"] } };
    namePlace(p, bx, "0202", "New Mill");
    expect(bx.world!.places).toEqual({ "New Mill": "bridge" });
    expect(Object.keys(bx.world!.battlefields!)).toEqual(["place:New Mill"]);
    expect(() => namePlace(p, bx, "0303", "New Mill")).toThrow(/0202/);
    namePlace(p, bx, "0202", " ");
    expect(region.places).toEqual([]);
    expect(bx.world).toBeUndefined();
  });

  it("keeps each hex in one zone, and drops a zone with none left", () => {
    const { p, bx, region } = plain();
    addZone(p, "Wood", ["0101", "0102", "0103"]);
    addZone(p, "Fen", ["0103", "0104"]);
    bx.rumours = [{ text: "Stay out of the wood.", zone: "wood" }];
    expect(region.zones.map((z) => z.hexes)).toEqual([
      ["0101", "0102"],
      ["0103", "0104"],
    ]);
    expect(paintZone(p, bx, "fen", ["0101", "0102"])).toEqual(["wood"]);
    expect(region.zones.map((z) => z.id)).toEqual(["fen"]);
    expect(bx.rumours[0]!.zone).toBeUndefined();
    paintZone(p, bx, null, ["0101"]);
    expect(region.zones[0]!.hexes).toEqual(["0102", "0103", "0104"]);
  });

  it("removes towns, dungeons and the map itself cleanly", () => {
    const { doc, p, bx } = plain();
    const first = p.setting!.towns[0].id;
    expect(() => removeTown(p, bx, first)).toThrow(/at least one/);
    const b = addTown(p, "0101", "Brook");
    setMark(bx, "towns", first, "city");
    removeTown(p, bx, first);
    expect(p.placement!.town).toBe(b.id);
    expect(bx.world).toBeUndefined();
    const d = addDungeon(doc, "Second");
    placeSite(p, d.id, "0202");
    setMark(bx, "sites", d.id, "cave");
    removeSite(p, bx, d.id);
    expect(p.placement!.dungeons[d.id]).toBeUndefined();
    placeSite(p, d.id, "0202");
    removeDungeon(doc, d.id);
    expect(p.placement!.dungeons[d.id]).toBeUndefined();
    p.setting!.towns[0].town.description = "By the water.";
    removeMap(doc, bx);
    expect([p.setting, p.placement]).toEqual([null, null]);
    expect(p.town).toMatchObject({ name: "Brook", description: "By the water.", travel_turns: { dungeon: 1 } });
  });
});

describe("a map's size", () => {
  it("grows and shrinks on any side with everything still in its place on the land", () => {
    const { doc, bx } = buildHexvale();
    const p = payloadOf(doc);
    const region = p.setting!.region;
    const before = structuredClone(p);
    const events = structuredClone(bx.events);
    resizeMap(p, bx, 15, 11, false, false); // three columns more: two on the west, the odd one on the east
    expect(sizeOf(region)).toEqual({ width: 15, height: 11 });
    expect(p.setting!.towns.map((t) => t.at)).toEqual(["0707", "1310"]);
    expect(terrainAt(region, p.setting!.towns[0].at)).toBe(terrainAt(before.setting!.region, before.setting!.towns[0].at));
    for (const r of region.routes) r.path.forEach((at, i) => i && expect(hexesApart(r.path[i - 1]!, at)).toBe(1));
    expect(bx.events!.find((e) => e.id === "stones")!.trigger).toMatchObject({ at: "0609" });
    expect(validateSidecar(bx, doc)).toEqual([]);
    resizeMap(p, bx, 12, 9, false, false);
    expect(sizeOf(region)).toEqual({ width: 12, height: 9 });
    expect(p.setting!.towns.map((t) => t.at)).toEqual(["0505", "1108"]);
    expect(bx.events!.length).toBe(events!.length);
  });

  it("won't leave a town, a dungeon or an event off the map, and clips the rest", () => {
    const { p, bx, region } = plain(9, 9);
    p.placement!.dungeons.dungeon!.at = "0505";
    layRoute(p, "road", ["0505", "0605", "0705", "0805"]);
    namePlace(p, bx, "0909", "Far Point");
    setMark(bx, "places", "Far Point", "tower");
    addZone(p, "Edge", ["0808", "0909"]);
    expect(() => resizeMap(p, bx, 4, 9)).toThrow(/Town at 0505 would be off the map/);
    arrivalEvent(bx, "0901", "Corner");
    expect(() => resizeMap(p, bx, 6, 9)).toThrow(/event/);
    bx.events = [];
    resizeMap(p, bx, 6, 9);
    expect(region.routes[0]!.path).toEqual(["0505", "0605"]);
    expect([region.places, region.zones, bx.world]).toEqual([[], [], undefined]);
    expect(region.rows.every((r) => r.length === 6)).toBe(true);
  });
});

describe("lands the party has heard of", () => {
  it("are named over their middle, move with the map, and go with their zone", () => {
    const { doc, p, bx, region } = plain(9, 9);
    addZone(p, "Edge", ["0303", "0404", "0505"]);
    const id = region.zones[0]!.id;
    tellOf(bx, id, landOf(region.zones[0]!));
    expect(bx.world!.lands![id]).toMatchObject({ name: "edge", at: "0404" });
    expect(validateSidecar(bx, doc)).toEqual([]);
    resizeMap(p, bx, 11, 9, false, true); // one column more on each side, or two on one: the name goes with its hex
    expect(region.zones[0]!.hexes).toContain(bx.world!.lands![id]!.at);
    const good = structuredClone(bx.world!.lands![id]!);
    Object.assign(bx.world!.lands![id]!, { name: "", levels: [3], at: "9999" });
    expect(validateSidecar(bx, doc).map((i) => i.path)).toEqual([`world.lands.${id}.name`, `world.lands.${id}.levels`, `world.lands.${id}.at`]);
    tellOf(bx, id, good);
    removeZone(p, bx, id);
    expect(bx.world).toBeUndefined();
  });

  it("are written on the chart with what they'd be to the party", () => {
    const drawn = drawLands([{ name: "Salt & Ash", danger: "deadly", at: "0303" }]);
    expect(drawn).toContain("SALT &amp; ASH");
    expect(drawn).toContain(">deadly<");
    expect(drawLands([])).toBe("");
  });
});

describe("made land", () => {
  it("is the same for the same seed, with its coast, and leaves what's there on dry land", () => {
    for (const coast of [["east"], ["north", "west"], []] as const)
      for (let seed = 1; seed <= 12; seed++) {
        const make = () => {
          const w = plain(16, 12);
          layRoute(w.p, "road", ["0806", "0906", "1006"], "Kept");
          makeLand(w.p, { ...LAND_PLAN, coast: [...coast], seed });
          return w;
        };
        const { p, region } = make();
        expect(make().region).toEqual(region);
        const kinds = new Set(allHexes(16, 12).map((at) => terrainAt(region, at)));
        expect(kinds.has("water")).toBe(coast.length > 0);
        expect(kinds.has("mountains") && kinds.has("forest") && kinds.has("settled")).toBe(true);
        if ((coast as readonly string[]).includes("east")) for (let row = 1; row <= 12; row++) expect(terrainAt(region, `16${String(row).padStart(2, "0")}`)).toBe("water");
        expect(region.routes[0]!.name).toBe("Kept");
        for (const r of region.routes) for (const at of r.path) expect(terrainAt(region, at)).not.toBe("water");
        expect(region.routes.filter((r) => r.kind === "river").length).toBeGreaterThan(0);
        expect(walkable(region, p.setting!.towns[0].at).size).toBeGreaterThan(60);
      }
  });

  it("keeps places and events off the sea", () => {
    const { p, region } = plain(16, 12);
    namePlace(p, emptySidecar("x"), "1603", "Lighthouse");
    makeLand(p, LAND_PLAN, ["1607"]);
    expect([terrainAt(region, "1603"), terrainAt(region, "1607"), terrainAt(region, "1605")].map((t) => t === "water")).toEqual([false, false, true]);
  });

  it("draws a map of every size", () => {
    for (const [w, h] of [
      [3, 3],
      [40, 30],
    ] as const) {
      const { p } = plain(w, h);
      makeLand(p, { ...LAND_PLAN, seed: 4, climate: "hot" });
      expect(drawChart(wholeChart(p))).not.toMatch(/NaN|undefined/);
    }
  });
});

describe("balance", () => {
  const foe = (hd: number, perils: string[] = []) => ({ name: "x", hd, perils });
  const table = (rows: [string, string][], dice = "1d6"): WanderingTable =>
    ({
      id: "t",
      label: "T",
      min_level: 1,
      max_level: 3,
      dice,
      rows: rows.map(([id, n], i) => ({ roll: i + 1, roll_max: null, name: id, entry: { kind: "monster", monster_ids: [id], variant_dice: null }, count_dice: n, count_fixed: null, requires: null })),
      overrides_applied: [],
    }) as unknown as WanderingTable;

  it("rates Hit Dice against six characters' levels, one worse for each peril", () => {
    expect([2.4, 4.5, 6, 6.1].map((hd) => rate(hd, 1))).toEqual(["Easy", "Fair", "Hard", "Deadly"]);
    expect(rate(2, 1, 1)).toBe("Fair");
    expect(rate(2, 1, 9)).toBe("Deadly");
    expect(rate(9.1, 3)).toBe("Fair");
    expect(["1d6", "2d4+1", "3", "d%"].map(average)).toEqual([3.5, 6, 3, 50.5]);
    expect(rollDice("2d6-1", () => 0.999)).toBe(11);
  });

  it("finds tables over budget, with gaps, and with perils too early", () => {
    const foes = new Map([
      ["easy", foe(0.5)],
      ["ogre", foe(4)],
      ["wight", foe(3, ["level drain"])],
    ]);
    const z = (t: WanderingTable) => ({ id: "z", hexes: ["0101"] as [string], chance_in_six: 2, table: t });
    const six = (last: [string, string]) => table([...Array.from({ length: 5 }, () => ["easy", "1d4"] as [string, string]), last]);
    expect(tableNotes(z(six(["easy", "1d4"])), foes)).toEqual([]);
    expect(tableNotes(z(six(["ogre", "1d6"])), foes)[0]!.message).toMatch(/17% of meetings are deadly for a party of level 1/);
    expect(tableNotes(z(six(["wight", "1d2"])), foes).at(-1)!.message).toMatch(/level drain is too much/);
    expect(tableNotes(z(table([["easy", "1d4"]])), foes)[0]!.message).toMatch(/83% of rolls of 1d6 have no row/);
    // Four or five ogres are one thing at level 4, and eight are another.
    const wide = { ...table(Array.from({ length: 6 }, () => ["ogre", "1d6"] as [string, string])), min_level: 5 };
    expect(tableNotes(z(wide), foes)).toEqual([]);
    expect(tableNotes(z({ ...wide, min_level: 4, rows: wide.rows.map((r) => ({ ...r, count_dice: "1d8" })) } as WanderingTable), foes)[0]!.message).toMatch(
      /usually fair, but 1d8 can bring 8, which is deadly at level 4/,
    );
    const share = shares(six(["ogre", "1d6"]), foes, 1);
    expect(share.Easy).toBeCloseTo(5 / 6);
  });

  it("spends 500 days as the engine rolls them", () => {
    let n = 7;
    const random = () => (n = (n * 16807) % 2147483647) / 2147483647;
    const out = tryDays(
      {
        id: "z",
        hexes: ["0101"],
        chance_in_six: 2,
        table: table(
          [
            ["a", "1d4"],
            ["b", "1d4"],
          ],
          "1d2",
        ),
      },
      2,
      new Map([
        ["a", foe(1)],
        ["b", foe(6)],
      ]),
      1,
      500,
      random,
    );
    expect(out.meetings).toBeGreaterThan(130);
    expect(out.meetings).toBeLessThan(205);
    expect(out.rows.reduce((s, r) => s + r.met, 0)).toBe(out.meetings);
    expect(out.ratings.Deadly).toBeGreaterThan(40);
    expect(Math.max(...out.rows.map((r) => r.most))).toBe(4);
  });
});

describe("the checks", () => {
  it("find islands, towns without a road, dungeons left out and zones nobody talks about", () => {
    const { doc, p, bx } = plain();
    addTown(p, "0101", "Lonely");
    const d = addDungeon(doc, "Lost Cave");
    namePlace(p, bx, "0901", "Rock");
    paintTerrain(p, ["0201", "0102"], "water");
    addZone(p, "Wood", ["0801"]);
    const said = () =>
      worldNotes(p, bx)
        .map((n) => `${n.path}: ${n.message}`)
        .join("\n");
    expect(said()).toMatch(/Lonely: The party can't get there/);
    expect(said()).toMatch(/Lonely: No road/);
    // A harbour is as good as a road, so long as the party can reach one to sail from.
    const lonely = p.setting!.towns.find((t) => t.at === "0101")!.id;
    (bx.settlements ??= {})[lonely] = { size: "village", port: {} } as never;
    expect(said()).not.toMatch(/Lonely: No road/);
    expect(said()).toMatch(/Lonely: The party can't get there/);
    delete bx.settlements[lonely];
    expect(said()).toMatch(/Lost Cave: This dungeon isn't on the map/);
    expect(said()).toMatch(/wood: No rumour/);
    placeSite(p, d.id, "0202");
    paintTerrain(p, ["0201", "0102"], "clear");
    bx.rumours = [{ text: "Don't.", zone: "wood" }];
    layRoute(p, "road", ["0101", ...lineTo(p.setting!.region, "0101", "0505")]);
    expect(worldNotes(p, bx)).toEqual([]);
    expect(validateSidecar(bx, doc)).toEqual([]);
    bx.rumours[0]!.zone = "gone";
    expect(validateSidecar(bx, doc)[0]!.message).toMatch(/No zone "gone"/);
  });
});

describe("with the engine", () => {
  it("accepts the test map rebuilt from nothing, and knows its monsters", async () => {
    const { api } = await bootNodeEngine();
    const { doc, bx } = rebuild();
    const p = payloadOf(doc);
    const want = payloadOf(buildHexvale().doc).setting!.region;
    const got = p.setting!.region;
    // The same land, whatever letters it's written in.
    expect(sizeOf(got)).toEqual({ width: 12, height: 9 });
    expect(allHexes(12, 9).map((at) => terrainAt(got, at))).toEqual(allHexes(12, 9).map((at) => terrainAt(want, at)));
    expect(got.routes).toEqual(want.routes);
    expect(got.places).toEqual(want.places);
    expect(got.zones.map((z) => [...z.hexes].sort())).toEqual(want.zones.map((z) => [...z.hexes].sort()));
    expect(got.charted).toEqual([...(want.charted as string[])].sort());
    const check = await api.call("validate_adventure", { body: body(doc) as never });
    expect(check.valid, JSON.stringify(check).slice(0, 1500)).toBe(true);
    expect(check.unknown_fields).toEqual([]);
    expect(validateSidecar(bx, doc)).toEqual([]);

    const foes = new Map(await Promise.all([...zoneMonsters(p), "wight", "ogre"].map(async (id) => [id, foeOf(await api.call("get_monster", { path: { monster_id: id } }))] as const)));
    expect(foes.get("wight")!.perils).toEqual(["level drain", "harmed only by silver or magic"]);
    expect(foes.get("ogre")!.hd).toBeCloseTo(4.22, 1);
    expect(foes.get("kobold")!.hd).toBe(0.5);
    expect(got.zones.flatMap((z) => tableNotes(z, foes))).toEqual([]);

    // Made land passes too, whatever its shape, and so does a resized map.
    for (const seed of [1, 2, 3]) {
      const w = plain(16, 12);
      makeLand(w.p, { ...LAND_PLAN, coast: ["south", "east"], seed });
      resizeMap(w.p, w.bx, 19, 10, false, true);
      const ok = await api.call("validate_adventure", { body: body(w.doc) as never });
      expect(ok.valid, JSON.stringify(ok).slice(0, 800)).toBe(true);
    }
  }, 240_000);

  it("plays from a hex picked in the editor", async () => {
    const { api } = await bootNodeEngine();
    const { doc, bx } = rebuild();
    addSpawn(arrivalEvent(bx, "0407", "Stones"), "goblin");
    expect(validateSidecar(bx, doc)).toEqual([]);
    const up = await api.call("upload_adventure", { body: body(doc) as never });
    const ids = await premadeParty(api);
    const s = await api.call("create_session", { body: { adventure_id: up.id, character_ids: ids, name: "Test", seed: 5 } as never });
    const send = (c: Record<string, unknown>) => api.call("send_command", { path: { session_id: s.id }, body: c as AnyCommand });
    const placed = await send({ command_type: "place_party", source: null, location: { kind: "wilderness" }, hex: "0905" });
    expect(placed.accepted, JSON.stringify(placed.rejections)).toBe(true);
    const go = await send({ command_type: "travel", direction: "south" as HexDirection, forced: false });
    expect(go.accepted, JSON.stringify(go.rejections)).toBe(true);
    const town = await send({ command_type: "place_party", source: null, location: { kind: "town", town_id: "saltmere" } });
    if (!town.accepted) expect(town.rejections[0]!.code).toBe("session.command.wrong_mode"); // something met them on the way
  }, 240_000);

  it("keeps the home town right on and off the map", () => {
    const { doc, p, bx } = plain();
    homeTown(p).name = "Alder";
    removeMap(doc, bx);
    expect(homeTown(p).name).toBe("Alder");
  });
});
