// Phase W5: settlements. A village, a town and a city are built from a seed on the test map; they pass the
// engine's checks and BX's; each sells, heals, hires and gossips differently; their errands can be run and
// are paid; building again keeps the author's own work; and every picture of one is sound.
import { describe, expect, it } from "vitest";
import { ROOMS, townVisit } from "../src/art/town-scenes";
import { NPC_PRESETS } from "../src/art/npcs";
import { settlementScene } from "../src/art/settlement";
import { payloadOf, blankAdventure } from "../src/editor/model";
import { VISIT_KINDS, buildSettlement, countryRound, suitedLook, wayTo } from "../src/editor/settlement-generator";
import { addTown, removeMap, removeTown, startMap, worldNotes } from "../src/editor/world-model";
import type { AnyCommand, BxApi, PlayerView } from "../src/engine/api";
import { buildHexvale } from "../src/game/adventures/hexvale-source";
import { board } from "../src/game/hiring";
import { buyWare, loadWares } from "../src/game/magic-shop";
import { spoken } from "../src/game/events";
import type { Game } from "../src/game/store";
import { emptySidecar } from "../src/module/bxmod";
import { EventRuntime, type EventUI, sendAsReferee } from "../src/module/runtime";
import { dangerOf, GROUNDS, HOME, LOOKS, SIZES, allRumours, hiringIn, openServices, rumoursNow, sells, settlementOf } from "../src/module/settlement";
import { validateSidecar } from "../src/module/sidecar";
import { bootNodeEngine } from "./node-engine";
import { premadeParty } from "./premade-party";

/** The test map with a third town, one of each size. */
function three(seed = 4) {
  const { doc, bx } = buildHexvale({ quiet: false });
  const p = payloadOf(doc);
  delete bx.settlements;
  bx.rumours = [];
  const city = addTown(p, "0705", "New city").id;
  buildSettlement(doc, bx, "fernhallow", { size: "village", seed });
  buildSettlement(doc, bx, "saltmere", { size: "town", seed: seed + 1 });
  buildSettlement(doc, bx, city, { size: "city", seed: seed + 2 });
  return { doc, bx, p, ids: ["fernhallow", "saltmere", city] as const, city };
}

describe("the builder", () => {
  it("makes three sizes that differ in everything a party cares about", () => {
    const { doc, bx, p, ids, city } = three();
    expect(validateSidecar(bx, doc)).toEqual([]);
    const [village, town, big] = ids.map((id) => bx.settlements![id]!) as [
      NonNullable<ReturnType<typeof settlementOf>>,
      NonNullable<ReturnType<typeof settlementOf>>,
      NonNullable<ReturnType<typeof settlementOf>>,
    ];
    const open = ids.map((id) => openServices(p.setting!.towns.find((t) => t.id === id)!.town.services, bx.settlements![id]!));
    expect(open).toEqual([
      ["shop", "temple", "inn", "hiring"],
      // This one is on the coast.
      ["shop", "smith", "temple", "sell", "tavern", "inn", "hiring", "harbour"],
      ["shop", "smith", "magic", "temple", "sell", "tavern", "inn", "hiring"],
    ]);
    expect(village.lacks!.length).toBeGreaterThan(town.lacks!.length);
    expect(big.lacks).toBeUndefined();
    expect(village.healing).toEqual(["cure_light_wounds"]);
    expect(town.healing).toContain("cure_disease");
    expect(town.healing).not.toContain("raise_dead");
    expect(big.healing).toBeUndefined();
    expect(big.magic!.goods!.length).toBe(4);
    expect([village, town, big].map((s) => s.rumours_at_once)).toEqual([2, 4, 6]);
    // A village has something it can always sell to a party setting out.
    for (const id of ["torch", "rations_iron", "waterskin", "rope"]) expect(village.lacks).not.toContain(id);
    // The people: visits and errands by size, and a city's are in its districts.
    const visits = ids.map((id) =>
      bx.events!.filter(
        (e) => e.trigger.on === "action" && typeof e.trigger.where === "object" && "town" in e.trigger.where && e.trigger.where.town === id && bx.settlements![id]!.built!.events.includes(e.id),
      ),
    );
    expect(visits.map((v) => v.length)).toEqual([3, 5, 8]);
    expect(big.districts).toHaveLength(4);
    expect(big.districts!.flatMap((d) => d.events).sort()).toEqual(visits[2]!.map((e) => e.id).sort());
    expect(big.districts!.flatMap((d) => d.services).sort()).toEqual([...open[2]!].sort());
    for (const d of big.districts!) expect(d.events.length).toBeGreaterThan(0);
    // Its name was only a placeholder; the others keep theirs.
    const names = p.setting!.towns.map((t) => t.town.name);
    expect(names.slice(0, 2)).toEqual(["Fernhallow", "Saltmere"]);
    expect(names[2]).not.toBe("New city");
    expect(bx.world!.towns![city]).toBe("city");
    // Nobody shares a name, and everyone has a face and a room BX can draw.
    const people = Object.values(bx.npcs!);
    expect(new Set(people.map((n) => n.name)).size).toBe(people.length);
    for (const n of people) {
      if (n.portrait && "preset" in n.portrait) expect(NPC_PRESETS[n.portrait.preset], n.name).toBeDefined();
      if (n.room) expect(ROOMS[n.room], n.room).toBeDefined();
    }
  });

  it("warns of every zone, and no two towns send the party on the same errand", () => {
    for (const seed of [1, 7, 23]) {
      const { doc, bx, p } = three(seed);
      expect(worldNotes(p, bx).filter((n) => /No rumour/.test(n.message))).toEqual([]);
      const seen = bx.events!.filter((e) => / seen for /.test(e.name ?? "")).map((e) => e.name!.split(":")[0]);
      expect(seen.length).toBeGreaterThanOrEqual(5);
      expect(new Set(seen).size).toBe(seen.length);
      const text = JSON.stringify([bx.rumours, bx.settlements, bx.events, bx.npcs]);
      expect(text).not.toMatch(/undefined|NaN|\bnull of\b| the the | {2,}[a-z]/i);
      expect(text).not.toMatch(/” “|of here since/);
      // Nobody is warned of merchants.
      for (const r of allRumours(bx)) if (r.danger) expect(r.text).not.toMatch(/merchant|trader/i);
      expect(validateSidecar(bx, doc)).toEqual([]);
      // A tall tale never says how dangerous a place is.
      for (const r of allRumours(bx)) if (r.untrue) expect(r.danger).toBeUndefined();
    }
    expect([1, 2, 3, 5].map((top) => dangerOf(top, 1))).toEqual(["quiet", "uneasy", "perilous", "deadly"]);
    expect([wayTo("0505", "0503"), wayTo("0505", "0905"), wayTo("0505", "0508"), wayTo("0505", "0407")]).toEqual(["north", "east", "south", "south"]);
  });

  it("builds the same from the same seed, and again without touching what the author added", () => {
    expect(three(9).bx).toEqual(three(9).bx);
    const { doc, bx, p } = three(9);
    const mine = { text: "Mine." };
    bx.settlements!.fernhallow!.rumours!.push(mine);
    const people = Object.keys(bx.npcs!).length;
    const marn = structuredClone(bx.events!.find((e) => e.id === "marn"));
    buildSettlement(doc, bx, "fernhallow", { size: "town", seed: 77 });
    expect(bx.settlements!.fernhallow!.rumours).toContainEqual(mine);
    expect(bx.events!.find((e) => e.id === "marn")).toEqual(marn);
    expect(p.setting!.towns[0].town.name).toBe("Fernhallow");
    expect(bx.settlements!.fernhallow!.size).toBe("town");
    // A village's four keepers and three visits became a town's seven and five.
    expect(Object.keys(bx.npcs!).length).toBe(people + 5);
    expect(validateSidecar(bx, doc)).toEqual([]);
    removeTown(p, bx, "saltmere");
    expect(bx.settlements!.saltmere).toBeUndefined();
    // The author's own events there are theirs to move: the checks point at them.
    expect(validateSidecar(bx, doc).length).toBeGreaterThan(0);
    bx.events = bx.events!.filter((e) => !JSON.stringify(e.trigger).includes("saltmere"));
    expect(validateSidecar(bx, doc).filter((x) => !/battlefields/.test(x.path))).toEqual([]);
  });

  it("works without a map, and follows the town on to one and off it", () => {
    const doc = blankAdventure("One town");
    const bx = emptySidecar("One town");
    const s = buildSettlement(doc, bx, HOME, { size: "town", seed: 3 });
    expect(validateSidecar(bx, doc)).toEqual([]);
    expect(s.rumours!.length).toBeGreaterThanOrEqual(4);
    startMap(doc, { width: 9, height: 9 }, bx);
    const p = payloadOf(doc);
    expect(Object.keys(bx.settlements!)).toEqual([p.setting!.towns[0].id]);
    expect(validateSidecar(bx, doc)).toEqual([]);
    expect(bx.events!.filter((e) => e.trigger.on === "action").every((e) => typeof (e.trigger as { where: unknown }).where === "object")).toBe(true);
    removeMap(doc, bx);
    expect(Object.keys(bx.settlements!)).toEqual([HOME]);
    expect(validateSidecar(bx, doc)).toEqual([]);
  });

  it("reads the land and the country round a town", () => {
    const { p } = three();
    expect(suitedLook(p, "1108", "town").features).toContain("harbour");
    expect(suitedLook(p, "0706", "village").features).toContain("river");
    const round = countryRound(p, "0505");
    expect(round.zones.map((z) => z.zone.id).sort()).toEqual(["fen", "vale", "wilds"]);
    expect(round.sites[0]!.spot.apart).toBeLessThanOrEqual(round.sites[1]!.spot.apart);
    // The Eel Hole waits for a flag: hearing of it sets the flag.
    p.placement!.dungeons["eel-hole"]!.shown_when = { condition_type: "flag_equals", key: "eels", value: true, negate: false };
    expect(countryRound(p, "0505").sites.find((x) => x.id === "eel-hole")!.flag).toEqual({ key: "eels", value: true });
  });
});

describe("what a town offers", () => {
  it("leaves towns without an entry as they were", () => {
    expect(openServices(["equipment", "temple healing", "treasure buyers"], null)).toEqual(["shop", "magic", "temple", "sell", "tavern", "inn", "hiring"]);
    expect(openServices([], null)).toEqual(["magic", "tavern", "inn", "hiring"]);
    const bx = { ...emptySidecar("x"), rumours: [{ text: "a" }, { text: "b" }], hirelings: { most: 1 } };
    expect(rumoursNow(bx, null, () => true, "s", 0)).toEqual(bx.rumours);
    expect(hiringIn(bx, null)).toEqual({ most: 1 });
  });

  it("shares arms between the smith and the shop", () => {
    expect(["weapon", "armour", "gear", "ammunition"].filter(sells("shop", ["shop", "smith"]))).toEqual(["gear", "ammunition"]);
    expect(["weapon", "armour", "gear", "ammunition"].filter(sells("smith", ["shop", "smith"]))).toEqual(["weapon", "armour"]);
    expect(["weapon", "gear"].filter(sells("shop", ["shop"]))).toEqual(["weapon", "gear"]);
  });

  it("tells a few rumours at once, the same all week, and only those that hold", () => {
    const rumours = Array.from({ length: 9 }, (_, i) => ({ text: `r${i}`, ...(i === 8 ? { when: [{ flag: "late", set: true as const }] } : {}) }));
    const s = { rumours, rumours_at_once: 3 };
    const at = (week: number, late = false) => rumoursNow(null, s, (w) => !w || late, "game", week).map((r) => r.text);
    expect(at(1)).toHaveLength(3);
    expect(at(1)).toEqual(at(1));
    const heard = new Set(Array.from({ length: 12 }, (_, w) => at(w)).flat());
    expect(heard).toEqual(new Set(rumours.slice(0, 8).map((r) => r.text)));
    expect(Array.from({ length: 30 }, (_, w) => at(w, true)).flat()).toContain("r8");
  });

  it("is checked: people, places, prices and words that don't exist", () => {
    const { doc, bx } = three();
    bx.settlements!.fernhallow = {
      size: "hamlet" as never,
      services: { shop: { keeper: "nobody" }, bank: {} as never } as never,
      healing: ["resurrection" as never],
      magic: {
        scrolls: 9,
        goods: [
          { item: "nonsense", price_gp: 5 },
          { item: "potion_of_healing", price_gp: -1 },
        ],
      },
      hirelings: { most: 7 },
      rumours: [{ text: "", danger: "spicy" as never }],
      districts: [{ id: "a", name: "", services: [], events: ["gone"] }],
      look: { ground: "moon" as never, features: ["moat" as never] },
    };
    bx.settlements!.atlantis = {};
    const said = validateSidecar(bx, doc, { magic: new Set(["potion_of_healing"]) })
      .map((i) => `${i.path}: ${i.message}`)
      .join("\n");
    for (const want of [
      /size: No size "hamlet"/,
      /shop.keeper: No NPC "nobody"/,
      /No service "bank"/,
      /No temple service "resurrection"/,
      /scrolls: Must be a whole/,
      /No magic item "nonsense"/,
      /price_gp: Must be/,
      /hirelings.most/,
      /needs text/,
      /danger: Must be one of/,
      /needs a name/,
      /No event "gone"/,
      /No ground "moon"/,
      /No feature "moat"/,
      /settlements.atlantis: No town/,
    ])
      expect(said).toMatch(want);
  });
});

describe("its people", () => {
  it("speak in one pair of quotation marks, whoever wrote them", () => {
    const speaker = { name: "Edric" };
    expect(spoken({ speaker, text: "Mind the wheel." })).toBe("“Mind the wheel.”");
    expect(spoken({ speaker, text: "“Mind the wheel.”" })).toBe("“Mind the wheel.”");
    expect(spoken({ speaker, text: "She looks up. “You again.”" })).toBe("She looks up. “You again.”");
    expect(spoken({ speaker, text: "“Sit down.” She pours." })).toBe("“Sit down.” She pours.");
    expect(spoken({ speaker, text: "They call it “the Hole”" })).toBe("“They call it “the Hole””");
    expect(spoken({ text: "Rain." })).toBe("Rain.");
  });
});

describe("its picture", () => {
  it("is sound for every size, land and feature, by day and night, and behind every counter", () => {
    const all = new Set<string>();
    const check = (svg: string) => {
      expect(svg).toContain('viewBox="0 0 640 400"');
      expect(svg).not.toMatch(/NaN|undefined|<image|<foreignObject/);
      const ids = [...svg.matchAll(/ id="([^"]+)"/g)].map((m) => m[1]!);
      for (const id of ids) {
        expect(all.has(id), id).toBe(false);
        all.add(id);
      }
      for (const [, ref] of svg.matchAll(/url\(#([^)]+)\)/g)) expect(ids).toContain(ref);
    };
    for (const size of SIZES)
      for (const ground of GROUNDS) {
        check(settlementScene({ ground, features: [...LOOKS], seed: 2 }, size, 12));
        check(settlementScene({ ground, features: [] }, size, 23));
      }
    const view = (hour: number, w: number, h: number) => settlementScene({ ground: "hills", features: ["market"] }, "town", hour, w, h);
    check(townVisit("smith", null, 12, [], "Anywhere", { view }));
    for (const room of Object.keys(ROOMS)) check(townVisit("somebody", null, 20, [], "", { room }));
    expect(VISIT_KINDS.length).toBeGreaterThan(12);
  });
});

describe("with the engine", () => {
  async function play(api: BxApi, doc: ReturnType<typeof three>["doc"], bx: ReturnType<typeof three>["bx"]) {
    const up = await api.call("upload_adventure", { body: doc as never, role: "referee" });
    const s = await api.call("create_session", { body: { adventure_id: up.id!, character_ids: await premadeParty(api), seed: 11 } as never, role: "referee" });
    const path = { session_id: s.id };
    const game = { view: (await api.call("get_player_view", { path })) as PlayerView, said: [] as string[], pages: [] as string[] };
    const refresh = async () => void (game.view = await api.call("get_player_view", { path }));
    const referee = async (cmd: AnyCommand) => {
      const { outcome } = await sendAsReferee(api, s.id, cmd);
      await refresh();
      return outcome;
    };
    const ui: EventUI = { page: async (p) => (game.pages.push(p.text), 0), input: async () => "", pickMember: async (_p, m) => m[0]!.id };
    const rt = new EventRuntime({ api, sessionId: () => s.id, view: () => game.view, referee, say: (t) => void game.said.push(t) }, bx, ui);
    const go = async (cmd: Record<string, unknown>) => {
      const out = await referee({ source: null, ...cmd } as unknown as AnyCommand);
      expect(out?.accepted, JSON.stringify(out?.rejections)).toBe(true);
      await rt.afterChange();
    };
    const gold = () => game.view.party.reduce((n, m) => n + (((m.inventory as { purse?: { gp?: number } })?.purse?.gp ?? 0) as number), 0);
    return { id: s.id, game, referee, rt, go, gold };
  }

  it("accepts all three, and pays for an errand once it's been run", async () => {
    const { api } = await bootNodeEngine();
    const { doc, bx, city, p } = three();
    const check = await api.call("validate_adventure", { body: doc as never });
    expect(check.valid, JSON.stringify(check).slice(0, 1200)).toBe(true);
    expect(check.unknown_fields).toEqual([]);

    const { id, game, rt, go, gold } = await play(api, doc, bx);
    await rt.opened();
    expect(game.view.location.town_id).toBe("fernhallow");
    const errands = (town: string) => bx.events!.filter((e) => bx.settlements![town]!.built!.events.includes(e.id) && / seen for /.test(e.name ?? ""));
    const run = async (town: string, seen: ReturnType<typeof errands>[number]) => {
      const giver = seen.id.replace(/-seen$/, "");
      expect(rt.actions().map((a) => a.id)).toContain(giver);
      const before = gold();
      await rt.runAction(giver); // the first answer is "We'll go and look"
      expect(gold()).toBe(before);
      const t = seen.trigger;
      if (t.on === "hex") await go({ command_type: "place_party", location: { kind: "wilderness" }, hex: t.at });
      else if (t.on === "cell") await go({ command_type: "place_party", location: { kind: "dungeon", dungeon_id: t.dungeon, level_number: t.level, position: [t.x, t.y], facing: "north" } });
      expect(game.pages.at(-1)).toMatch(/^So this is/);
      await go({ command_type: "place_party", location: { kind: "town", town_id: town } });
      await rt.runAction(giver);
      const paid = gold() - before;
      expect(paid).toBeGreaterThanOrEqual(50);
      await rt.runAction(giver); // thanks, and no second purse
      expect(gold() - before).toBe(paid);
      expect(game.pages.at(-1)).toMatch(/thank you again/);
    };
    await run("fernhallow", errands("fernhallow")[0]!);
    // One that ends in a dungeon, for a city's people.
    await go({ command_type: "place_party", location: { kind: "town", town_id: city } });
    const kinds = new Map([city, "saltmere"].flatMap((t) => errands(t).map((e) => [e.trigger.on, [t, e] as const])));
    expect(kinds.has("cell")).toBe(true);
    const [town, seen] = kinds.get("cell")!;
    await go({ command_type: "place_party", location: { kind: "town", town_id: town } });
    await run(town, seen);

    // Different people on each town's board, on each town's terms.
    const offers = async (t: string) => {
      await go({ command_type: "place_party", location: { kind: "town", town_id: t } });
      return (await board(api, id, game.view, hiringIn(bx, bx.settlements![t]!), t)).map((o) => [o.trade.id, o.doc.name]);
    };
    const [small, large] = [await offers("fernhallow"), await offers(city)];
    expect(small.map(([x]) => x)).toEqual(["fighter", "porter"]);
    expect(large.map(([x]) => x)).toEqual(["fighter", "cleric", "thief", "porter"]);
    expect(p.setting!.towns).toHaveLength(3);
  }, 240_000);

  it("sells a magic item: paid for, known for what it is, and gone from the shelf", async () => {
    const { api } = await bootNodeEngine();
    const { doc, bx, city } = three();
    const { id, game, referee, go } = await play(api, doc, bx);
    await go({ command_type: "place_party", location: { kind: "town", town_id: city } });
    const m = () => game.view.party[0]!;
    await go({ command_type: "grant_coins", character_id: m().id, coins: { pp: 0, gp: 500, ep: 0, sp: 0, cp: 0 } });
    const seller = {
      get view() {
        return game.view;
      },
      referee,
      say: (t: string) => void game.said.push(t),
    } as unknown as Game;
    const goods = [{ item: "potion_of_healing", price_gp: 200, count: 1 }];
    const [ware] = await loadWares(api, id, city, goods);
    expect(ware).toMatchObject({ name: "Potion of Healing", left: 1 });
    expect(await buyWare(seller, m(), ware!, city)).toBe(true);
    expect(await buyWare(seller, m(), ware!, city)).toBe(false);
    expect((await loadWares(api, id, city, goods))[0]!.left).toBe(0);
    expect((await loadWares(api, id, "saltmere", goods))[0]!.left).toBe(1);
    expect(JSON.stringify(m().inventory)).toMatch(/healing/i);
    // Too dear: nothing is taken and nothing is given.
    const purse = JSON.stringify(m().inventory);
    expect(await buyWare(seller, m(), { item: "sword_plus_1", price_gp: 99999, name: "Sword +1", left: null }, city)).toBe(false);
    expect(JSON.stringify(m().inventory)).toBe(purse);
  }, 240_000);
});
