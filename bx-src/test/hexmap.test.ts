// The hex map (WILDERNESS-PLAN W1): its arithmetic, its drawing, the module format around it, and the
// test world walked from end to end through the engine, astray and back.
import { readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import type { AnyCommand, BxApi, PlayerView } from "../src/engine/api";
import type { HexDirection } from "../src/engine/bxapi";
import { MAP_MARKS, markIcon } from "../src/art/map-marks";
import { buildHexvale } from "../src/game/adventures/hexvale-source";
import { drawChart, drawOrders, hours } from "../src/hex/draw";
import { HEX_DIRS, centre, directionTo, hexUnder, neighbour, opposite, parseHex, route } from "../src/hex/geometry";
import { catalogs, pack, unpack } from "../src/module/bxmod";
import { type EventUI, EventRuntime, type Page, sendAsReferee } from "../src/module/runtime";
import { validateSidecar } from "../src/module/sidecar";
import { named } from "../src/game/words";
import { bootNodeEngine } from "./node-engine";
import { SIX, premadeParty } from "./premade-party";

const FILE = fileURLToPath(new URL("../src/game/adventures/hexvale.bxmod.json", import.meta.url));

describe("the arithmetic of hexes", () => {
  it("steps to a neighbour and back, and sets even columns lower", () => {
    expect(neighbour("0202", "northeast", 9, 9)).toBe("0302");
    expect(neighbour("0302", "northeast", 9, 9)).toBe("0401");
    expect(neighbour("0101", "north", 9, 9)).toBeNull();
    expect(parseHex("0099")).toBeNull();
    for (const at of ["0505", "0605"])
      for (const d of HEX_DIRS) {
        const next = neighbour(at, d, 9, 9)!;
        expect(neighbour(next, opposite(d), 9, 9)).toBe(at);
        expect(directionTo(at, next, 9, 9)).toBe(d);
        // Neighbours lie one hex apart on the page, the way they're named.
        const [[x1, y1], [x2, y2]] = [centre(at), centre(next)];
        expect(Math.hypot(x2 - x1, y2 - y1)).toBeCloseTo(Math.sqrt(3) * 50, 5);
        expect(y2 < y1).toBe(d.startsWith("north"));
      }
  });
  it("finds the hex under a point", () => {
    for (const at of ["0101", "0204", "0909"]) {
      const [x, y] = centre(at);
      expect(hexUnder([x + 20, y - 30], 9, 9)).toBe(at);
    }
    expect(hexUnder([-80, 0], 9, 9)).toBeNull();
  });
});

describe("the module format", () => {
  it("checks what a sidecar says about the map", () => {
    const { doc, bx } = buildHexvale();
    expect(validateSidecar(bx, doc)).toEqual([]);
    const wrong = structuredClone(bx);
    wrong.world = { towns: { nowhere: "town" }, sites: { "tor-cellars": "palace" as never }, places: { "Crow Tor": "landmark" }, battlefields: bx.world!.battlefields };
    wrong.events![0]!.trigger = { on: "hex", at: "1205" };
    wrong.events![1]!.trigger = { on: "town", town: "atlantis" };
    expect(validateSidecar(wrong, doc).map((i) => i.path)).toEqual(["world.towns.nowhere", "world.sites.tor-cellars", "events[0].trigger.at", "events[1].trigger.town"]);
  });
  it("refuses a map beyond the engine's limits", () => {
    const { doc, bx } = buildHexvale();
    const big = structuredClone(doc);
    big.payload.setting!.region.rows = Array(100).fill("g") as never;
    expect(() => unpack(JSON.stringify(pack(big, bx)))).toThrow(/1 to 99/);
  });
});

/** The party's game on the test world, with the module's events running. */
async function begin(api: BxApi, seed: number) {
  const { doc, bx } = buildHexvale({ quiet: true });
  const info = await api.call("upload_adventure", { body: doc as never, role: "referee" });
  const s = await api.call("create_session", {
    body: { adventure_id: info.id!, character_ids: await premadeParty(api, SIX), seed, ruleset: { combat_mode: "tactical", encumbrance: "none" } } as never,
    role: "referee",
  });
  const path = { session_id: s.id };
  const game = { v: (await api.call("get_player_view", { path })) as PlayerView, pages: [] as Page[] };
  const refresh = async () => void (game.v = await api.call("get_player_view", { path }));
  const ui: EventUI = { page: async (p) => (game.pages.push(p), 0), input: async () => "", pickMember: async (_p, m) => m[0]!.id };
  const events = new EventRuntime(
    {
      api,
      sessionId: () => s.id,
      view: () => game.v,
      say: () => undefined,
      referee: async (cmd) => {
        const { outcome } = await sendAsReferee(api, s.id, cmd);
        await refresh();
        return outcome;
      },
    },
    bx,
    ui,
  );
  await events.opened();
  const send = async (body: Record<string, unknown>) => {
    const o = await api.call("send_command", { path, query: { include: "view" }, body: body as AnyCommand });
    expect(o.accepted, JSON.stringify(o.rejections)).toBe(true);
    game.v = o.view!;
    await events.afterChange();
    return o;
  };
  /** March this way until the next hex, camping when the day is done. */
  const march = async (direction: HexDirection) => {
    for (let i = 0; i < 4; i++) {
      const move = game.v.travel!.moves.find((m) => m.direction === direction)!;
      if (move.rejections.some((r) => r.code === "travel.day.spent")) await send({ command_type: "rest", kind: "night" });
      const o = await send({ command_type: "travel", direction });
      if (o.events.some((e) => e.code === "travel.march.arrived")) return o;
    }
    throw new Error(`Never got ${direction}.`);
  };
  return { game, events, send, march, path, bx };
}

describe("the Vale of Fernhallow", () => {
  it("is built from its source, and the engine accepts it", async () => {
    const { doc, bx } = buildHexvale();
    const text = `${JSON.stringify(pack(doc, bx), null, 1)}\n`;
    if (process.env.UPDATE_MODULE) writeFileSync(FILE, text);
    expect(unpack(readFileSync(FILE, "utf8")), "hexvale.bxmod.json is out of date: run with UPDATE_MODULE=1").toEqual(unpack(text));
    const { api } = await bootNodeEngine();
    const check = await api.call("validate_adventure", { body: doc as never });
    expect(check.valid, JSON.stringify(check).slice(0, 1500)).toBe(true);
    expect(check.unknown_fields).toEqual([]);
    expect(validateSidecar(bx, doc, await catalogs(api))).toEqual([]);
  }, 120_000);

  it("can be walked by road from town to town, into the ruin, and home", async () => {
    const { player: api } = await bootNodeEngine();
    const { game, events, send, march } = await begin(api, 3);
    expect(events.actions().map((a) => a.id)).toEqual(["marn"]);
    await send({ command_type: "set_out" });
    const t = game.v.travel!;
    const plan = route(t.chart, t.at, "1108")!;
    expect(plan.path).toEqual(["0605", "0706", "0806", "0907", "1007", "1108"]); // the road, not the straight way
    for (const next of plan.path) await march(directionTo(game.v.travel!.at, next, t.chart.width, t.chart.height)!);
    expect(game.v.travel!.town_id).toBe("saltmere");
    await send({ command_type: "enter_town" });
    expect(game.v).toMatchObject({ mode: "town", town_name: "Saltmere" });
    expect(game.pages.at(-1)!.title).toBe("Saltmere");
    expect(events.actions().map((a) => a.id)).toEqual(["pell"]);
    await send({ command_type: "set_out" });
    for (const next of ["1007", "0907", "0806", "0706", "0605", "0505", "0404", "0304", "0203"]) await march(directionTo(game.v.travel!.at, next, t.chart.width, t.chart.height)!);
    expect(game.v.travel!.entrances.map((e) => e.dungeon_id)).toEqual(["tor-cellars"]);
    await send({ command_type: "enter_dungeon", dungeon_id: "tor-cellars" });
    expect(game.v.mode).toBe("exploring");
    expect(game.v.travel!.leave_dungeon_rejections).toEqual([]);
    await send({ command_type: "leave_dungeon" });
    expect(game.v).toMatchObject({ mode: "traveling", travel: { at: "0203" } });
  }, 240_000);

  it("fires a hex's event when the party comes to it, once, and not on leaving a town there", async () => {
    const { player: api } = await bootNodeEngine();
    const { game, send, march } = await begin(api, 5);
    const before = game.pages.length;
    await send({ command_type: "set_out" });
    expect(game.pages.length).toBe(before);
    await march("southwest"); // 0405
    await march("south");
    // The Leaning Stones are a landmark one hex off, so the last step can't go astray.
    await march("south");
    expect(game.v.travel!.at).toBe("0407");
    expect(game.pages.some((x) => /humming/.test(x.text))).toBe(true);
    const told = game.pages.length;
    await march("north");
    await march("south");
    expect(game.pages.length).toBe(told);
  }, 240_000);

  it("draws a lost party where it thinks it is, and puts the chart right when it finds out", async () => {
    const { player: api } = await bootNodeEngine();
    let strayed = 0;
    let righted = 0;
    for (let seed = 1; seed <= 12 && !righted; seed++) {
      const { game, send, march, path, bx } = await begin(api, seed);
      await send({ command_type: "set_out" });
      let astray = false;
      const truth = async () => (await api.call("get_referee_view", { path, role: "referee" })).journey!.at;
      // Southwest into the fen, out of sight of the Tor, round about in it, and back north.
      for (const d of ["southwest", "south", "southwest", "south", "southwest", "south", "northeast", "north", "north", "north", "north"] as HexDirection[]) {
        const move = game.v.travel!.moves.find((m) => m.direction === d)!;
        if (!move.open) continue;
        const o = await march(d);
        const v = game.v.travel!;
        const real = await truth();
        if (real !== v.at) {
          strayed++;
          astray = true;
          // Everything the map is drawn from is reckoned from the believed hex, never the real one.
          for (const m of v.moves) expect(m.to).toBe(neighbour(v.at, m.direction, v.chart.width, v.chart.height));
          expect(o.messages.join(" ")).not.toContain(real);
          expect(drawOrders(v, true, null, false)).toBeTruthy();
          expect(drawChart(v.chart, bx.world)).not.toMatch(/NaN|undefined/);
        }
        if (astray && o.events.some((e) => e.event_type === "bearings_found")) {
          righted++;
          expect(real).toBe(v.at);
          break;
        }
      }
    }
    expect(strayed).toBeGreaterThan(0);
    expect(righted).toBeGreaterThan(0);
  }, 280_000);
});

describe("drawing", () => {
  it("draws every mark, and only what the chart has", () => {
    for (const m of MAP_MARKS) expect(markIcon(m.id)).not.toMatch(/NaN|undefined/);
    const hex = (at: string, more = {}) => ({ at, terrain: "grassland" as const, routes: [], shore: [], name: "", description: "", town_id: null, town_name: "", ...more });
    const chart = { setting_id: "x", name: "X", width: 9, height: 9, hexes: [hex("0101", { shore: ["south"] }), hex("0202", { town_id: "a", town_name: "A & B" })], sites: [], piles: [] };
    const out = drawChart(chart, { towns: { a: "city" }, places: { Secret: "camp" }, sites: { hidden: "lair" } });
    expect(out).toContain("A &amp; B");
    expect(out).toContain("hm-city");
    expect(out).not.toMatch(/NaN|undefined|hm-camp|hm-lair|Secret/);
  });
  it("tells time, and leaves hex numbers out of the log", () => {
    expect([hours(720), hours(480), hours(60)]).toEqual(["2 h", "1 h 20 m", "10 m"]);
    const say = (s: string) => named(s, new Map());
    expect(say("The party reaches hex 0302, Crow Tor (hills).")).toBe("The party reaches Crow Tor, in the hills.");
    expect(say("The party reaches hex 0304, forest.")).toBe("The party reaches the woods.");
    expect(say("The party gets its bearings on hex 0405. It thought it was on hex 0505.")).toBe("The party gets its bearings. It had lost its way, and puts its map right.");
  });
});
