// Phase W6: the site builder. Every kind, size and level of site is drawn soundly and can be walked to its
// end, passes the engine's checks and BX's, keeps to its rating, and can be built again or taken away.
import { beforeAll, describe, expect, it } from "vitest";
import { SCENES } from "../src/art/scenes";
import { addDungeon, payloadOf } from "../src/editor/model";
import { type SitePlan, buildSite, deleteDungeon, dropSite, outside, siteAt, suitedPlan, treasureFor } from "../src/editor/site-generator";
import { KINDS, ROOM_WORDS, TROUPES, suitedKinds, troupesFor } from "../src/editor/site-kinds";
import { type Cell, stepsFrom } from "../src/editor/site-layouts";
import { type Foe, PARTY, rate } from "../src/editor/world-balance";
import { TERRAINS, addTown, placeSite, removeMap, removeSite } from "../src/editor/world-model";
import type { AnyCommand, BxApi, PlayerView } from "../src/engine/api";
import type { LevelSpec } from "../src/engine/bxapi";
import { buildHexvale } from "../src/game/adventures/hexvale-source";
import { catalogs } from "../src/module/bxmod";
import { EventRuntime, type EventUI, placeOf, sendAsReferee } from "../src/module/runtime";
import { setPieceProblems } from "../src/module/setpiece";
import { closeSetPieceCells } from "../src/module/setpiece-place";
import { type Catalogs, validateSidecar } from "../src/module/sidecar";
import { SITE_KINDS, SITE_SIZES, siteBack, siteDone } from "../src/module/site";
import { edgeKey } from "../src/view3d/map";
import { bootNodeEngine } from "./node-engine";
import { premadeParty } from "./premade-party";
import { allFoes, oneSite } from "./sites";

let api: BxApi;
let foes: Map<string, Foe>;
let library: Catalogs;
beforeAll(async () => {
  ({ api } = await bootNodeEngine());
  foes = await allFoes(api);
  library = await catalogs(api);
}, 120_000);

const plansOf = (seed: number, level: number): SitePlan[] =>
  SITE_KINDS.flatMap((kind) => {
    const who = troupesFor(kind, level);
    return who.length ? [{ kind, size: SITE_SIZES[(seed + kind.length) % 3]!, seed, levels: [level, level + 1] as [number, number], holders: who[seed % who.length]!, back: seed % 2 === 0 }] : [];
  });

/** Every floor a party can reach from the way in, without finding a secret door or a hidden trapdoor. */
function walk(levels: LevelSpec[]): Map<string, number>[] {
  const far: Map<string, number>[] = levels.map(() => new Map());
  const todo: [number, Cell][] = [[0, levels[0]!.entrance as Cell]];
  while (todo.length) {
    const [i, start] = todo.pop()!;
    if (far[i]!.has(String(start))) continue;
    for (const [k, v] of stepsFrom(levels[i]!, start)) far[i]!.set(k, v);
    for (const t of levels[i]!.transitions) if (!t.hidden && t.to_dungeon_id === "dungeon" && far[i]!.has(String(t.position))) todo.push([t.to_level_number - 1, t.to_position as Cell]);
  }
  return far;
}

const hdOf = (a: LevelSpec["areas"][number]) => (a.encounter?.monsters ?? []).reduce((n, m) => n + (m.count_fixed ?? 0) * foes.get(m.template_id)!.hd, 0);

describe("a built site", () => {
  it("has a soundly drawn map, walkable to every room but the secret one", () => {
    const secrets = new Set<string>();
    for (let seed = 1; seed <= 24; seed++)
      for (const plan of plansOf(seed, 1 + (seed % 9))) {
        const { d, bx } = oneSite(plan, foes);
        const what = JSON.stringify(plan);
        const far = walk(d.levels);
        d.levels.forEach((l, i) => {
          const owner = new Map(l.areas.flatMap((a) => a.cells.map((c) => [String(c), a.id])));
          expect(owner.size, `${what}: no cell is in two rooms`).toBe(l.areas.reduce((n, a) => n + a.cells.length, 0));
          const all = stepsFrom(l, (l.entrance ?? l.transitions[0]!.position) as Cell, true);
          for (const a of l.areas) {
            const seen = a.cells.map((c) => far[i]!.has(String(c)));
            const hidden = seen.every((x) => !x);
            if (hidden) secrets.add(plan.kind);
            expect(hidden || seen.every(Boolean), `${what}: ${a.name} is all reached or all hidden`).toBe(true);
            expect(
              a.cells.every((c) => all.has(String(c))),
              `${what}: ${a.name} can be found`,
            ).toBe(true);
            if (hidden) expect(a.encounter, what).toBeNull();
            expect(a.name && a.description, what).toBeTruthy();
          }
          expect(new Set(l.areas.map((a) => a.name)).size, `${what} level ${i + 1}: ${l.areas.map((a) => a.name)}`).toBe(l.areas.length);
          // Every wall between two floor cells is a cell thick.
          const floor = new Set([...all.keys()]);
          for (const k of floor) {
            const [x, y] = k.split(",").map(Number) as [number, number];
            for (const [dir, nx, ny] of [
              ["east", x + 1, y],
              ["south", x, y + 1],
            ] as const)
              if (floor.has(`${nx},${ny}`)) expect(l.edges[edgeKey(x, y, dir)], `${what} ${k} ${dir}`).toBeDefined();
          }
          for (const t of l.transitions) expect(all.has(String(t.position)), what).toBe(true);
          // Nothing hidden shares its cell, and no hoard is under the stairs.
          const spots = [...l.transitions.map((t) => String(t.position)), ...l.areas.flatMap((a) => a.features.map((f) => String(f.cell)))];
          expect(new Set(spots).size, what).toBe(spots.length);
        });
        for (const sp of Object.values(bx.set_pieces!)) expect(setPieceProblems(sp), what).toEqual([]);
      }
    expect([...secrets].sort()).toEqual(["barrow", "fort", "keep", "mine", "shrine", "temple"]);
  }, 60_000);

  it("keeps to its rating: every fight Easy or Fair, the last room Hard at worst, and treasure for its level", () => {
    for (let seed = 1; seed <= 30; seed++)
      for (const plan of plansOf(seed, 1 + (seed % 10))) {
        const { d, bx } = oneSite(plan, foes);
        const what = JSON.stringify(plan);
        const rooms = d.levels.flatMap((l) => l.areas.map((a) => ({ a, l })));
        const [bossKey] = Object.keys(bx.set_pieces!);
        const boss = rooms.find(({ a, l }) => bossKey === `dungeon:${l.number}:${a.id}`)!.a;
        for (const { a } of rooms) {
          if (!a.encounter) continue;
          const perils = Math.max(...a.encounter.monsters.map((m) => foes.get(m.template_id)!.perils.length));
          expect(a === boss ? ["Easy", "Fair", "Hard"] : ["Easy", "Fair"], `${what} ${a.name}: ${JSON.stringify(a.encounter.monsters)}`).toContain(rate(hdOf(a), plan.levels[0], perils));
          if (plan.levels[0] <= 3) expect(perils, what).toBe(0);
          expect(a.encounter.monsters.reduce((n, m) => n + m.count_fixed!, 0)).toBeLessThanOrEqual(12);
        }
        expect(boss.encounter, what).toBeTruthy();
        if (plan.kind === "lair") expect(new Set(rooms.flatMap(({ a }) => a.encounter?.monsters.map((m) => m.template_id) ?? [])).size, what).toBeLessThanOrEqual(5);
        const worth = rooms.flatMap(({ a }) => a.features).reduce((n, f) => n + f.coins.gp + f.coins.sp / 10 + f.valuables.reduce((v, x) => v + x.value_gp, 0), 0);
        const want = treasureFor(plan.levels[0], plan.size);
        expect(worth / want, `${what}: ${worth} of ${want}`).toBeGreaterThan(0.85);
        expect(worth / want, `${what}: ${worth} of ${want}`).toBeLessThan(1.15);
        expect(boss.features[0]!.magic_item_ids).toHaveLength(1);
        for (const t of d.levels.map((l) => l.wandering.table!)) expect(t.rows).toHaveLength(6);
        expect(PARTY).toBe(6);
      }
  }, 60_000);

  it("comes out the same from the same seed, and different from another", () => {
    const plan: SitePlan = { kind: "keep", size: "large", seed: 5, levels: [3, 5], holders: "bandits", back: true };
    expect(oneSite(plan, foes)).toEqual(oneSite(plan, foes));
    expect(oneSite(plan, foes).d).not.toEqual(oneSite({ ...plan, seed: 6 }, foes).d);
  });

  it("can be built again, moved and taken away without losing the author's own work", () => {
    const plan: SitePlan = { kind: "temple", size: "middling", seed: 2, levels: [2, 3], holders: "undead", back: true };
    const { doc, bx, p, site, d } = oneSite(plan, foes);
    expect(d.name).not.toBe("The Dungeon");
    expect(bx.world!.sites!.dungeon).toBe("temple");
    expect(site.built.back).toBeDefined();
    expect(p.dungeons).toHaveLength(2);
    const town = p.setting!.towns[0].id;
    expect(bx.settlements![town]!.rumours).toEqual([{ text: site.built.rumours![0], flag: { key: siteBack("dungeon"), value: true } }]);
    bx.settlements![town]!.rumours!.push({ text: "Mine." });
    bx.events!.push({ id: "mine", trigger: { on: "town" }, steps: [] });
    const name = d.name;
    // The second way in moves with the first.
    const at = p.placement!.dungeons.dungeon!.at;
    const other = at === "0202" ? "0303" : "0202";
    placeSite(p, "dungeon", other, bx);
    expect(p.placement!.dungeons[site.built.back!]!.at).toBe(other);
    expect(() => buildSite(doc, bx, site.built.back!, plan, foes)).toThrow(/second way in/);
    // A mine instead: its own name stays, and nothing of the temple does.
    buildSite(doc, bx, "dungeon", { ...plan, kind: "mine", holders: "vermin", seed: 3 }, foes);
    expect(d.name).toBe(name);
    expect(bx.world!.sites!.dungeon).toBe("mine");
    expect(p.dungeons).toHaveLength(2);
    expect(bx.settlements![town]!.rumours!.filter((x) => x.flag)).toHaveLength(1);
    expect(bx.settlements![town]!.rumours!.map((x) => x.text)).toContain("Mine.");
    expect(Object.keys(bx.set_pieces!)).toHaveLength(1);
    expect(bx.events!.map((e) => e.id)).toContain("mine");
    expect(validateSidecar(bx, doc, library).filter((i) => i.level === "error")).toEqual([]);
    // A field the author drew isn't drawn over.
    delete bx.sites!.dungeon!.built.field;
    const field = structuredClone(bx.world!.battlefields!["site:dungeon"]);
    buildSite(doc, bx, "dungeon", { ...plan, seed: 9 }, foes);
    expect(bx.world!.battlefields!["site:dungeon"]).toEqual(field);
    // Off the map, there's no hex to have a second way in on.
    const flat = structuredClone({ doc, bx });
    removeMap(flat.doc, flat.bx);
    expect(payloadOf(flat.doc).dungeons).toHaveLength(1);
    expect(JSON.stringify(flat.doc)).not.toContain("dungeon-back");
    expect(validateSidecar(flat.bx, flat.doc, library).filter((i) => i.level === "error")).toEqual([]);
    removeSite(p, bx, "dungeon");
    expect(p.dungeons).toHaveLength(1);
    dropSite(doc, bx, "dungeon");
    expect(bx.sites).toBeUndefined();
    expect(bx.events).toEqual([{ id: "mine", trigger: { on: "town" }, steps: [] }]);
    expect(bx.settlements![town]!.rumours).toEqual([{ text: "Mine." }]);
  });

  it("goes altogether when its dungeon is deleted", () => {
    const { doc, bx, p, site } = oneSite({ kind: "keep", size: "small", seed: 3, levels: [2, 3], holders: "orcs", back: true }, foes);
    expect(() => deleteDungeon(doc, bx, "dungeon")).toThrow(/at least one/);
    addDungeon(doc, "Other");
    deleteDungeon(doc, bx, site.built.back!);
    expect(p.dungeons.map((d) => d.name)).toEqual([p.dungeons[0]!.name, "Other"]);
    expect(p.dungeons[0]!.levels.at(-1)!.transitions.every((t) => t.to_dungeon_id === "dungeon")).toBe(true);
    deleteDungeon(doc, bx, "dungeon");
    expect(p.dungeons.map((d) => d.name)).toEqual(["Other"]);
    expect(JSON.stringify(bx)).not.toContain("dungeon:");
    expect(bx.events).toEqual([]);
    expect(validateSidecar(bx, doc, library).filter((i) => i.level === "error")).toEqual([]);
  });

  it("refuses holders no party of that level could face, and changes nothing", () => {
    const { doc, bx } = oneSite({ kind: "lair", size: "small", seed: 1, levels: [1, 2], holders: "wolves" }, foes);
    const before = structuredClone({ doc, bx });
    expect(() => buildSite(doc, bx, "dungeon", { kind: "lair", size: "small", seed: 1, levels: [1, 1], holders: "trolls" }, foes)).toThrow(/fair fight/);
    expect({ doc, bx }).toEqual(before);
  });
});

describe("the kinds", () => {
  it("offer somebody to hold every kind of site from level 1 to 9, and a kind for every country", () => {
    for (const kind of SITE_KINDS) for (let level = 1; level <= 9; level++) expect(troupesFor(kind, level).length, `${kind} at ${level}`).toBeGreaterThan(0);
    for (const t of TERRAINS.filter((x) => x !== "water")) expect(suitedKinds(t).length, t).toBeGreaterThan(3);
    for (const [id, t] of Object.entries(TROUPES)) for (const m of t.folk) expect(foes.has(m), `${id}: ${m}`).toBe(true);
    for (const k of Object.values(KINDS)) expect(SCENES[k.scene], k.scene).toBeDefined();
    for (const list of Object.values(ROOM_WORDS)) expect(new Set(list.map(([n]) => n)).size).toBe(list.length);
  });

  it("draw a battlefield before the door on any ground", () => {
    for (const kind of SITE_KINDS)
      for (const t of TERRAINS.filter((x) => x !== "water")) for (let seed = 1; seed < 6; seed++) expect(setPieceProblems(outside(kind, t, seed)), `${kind} ${t} ${seed}`).toEqual([]);
  });

  it("start from what suits the hex", () => {
    const { doc, bx } = buildHexvale({ quiet: false });
    const p = payloadOf(doc);
    addTown(p, "0705", "Third");
    for (const d of p.dungeons) {
      const plan = suitedPlan(doc, bx, d.id);
      const { terrain, zone } = siteAt(p, d.id);
      expect(KINDS[plan.kind].lands).toContain(terrain);
      const z = p.setting!.region.zones.find((x) => x.id === zone);
      if (z?.table) expect(plan.levels[0]).toBe(z.table.min_level);
    }
  });
});

describe("with the engine", () => {
  it("passes the module checks: one of each kind, at three levels", async () => {
    for (const [seed, level] of [
      [2, 1],
      [4, 4],
      [5, 8],
    ] as const)
      for (const plan of plansOf(seed, level)) {
        const { doc, bx } = oneSite({ ...plan, back: true }, foes);
        const what = JSON.stringify(plan);
        for (const adventure of [doc, closeSetPieceCells(doc, bx)]) {
          const check = await api.call("validate_adventure", { body: adventure as never });
          expect(check.valid, what + JSON.stringify(check).slice(0, 900)).toBe(true);
          expect(check.unknown_fields, what).toEqual([]);
        }
        expect(validateSidecar(bx, doc, library), what).toEqual([]);
      }
  }, 240_000);

  it("can be finished, and its second way in is hidden until it's heard of", async () => {
    const { doc, bx, p, site } = oneSite({ kind: "keep", size: "middling", seed: 8, levels: [1, 2], holders: "bandits", back: true }, foes);
    const up = await api.call("upload_adventure", { body: closeSetPieceCells(doc, bx) as never, role: "referee" });
    const s = await api.call("create_session", { body: { adventure_id: up.id!, character_ids: await premadeParty(api), seed: 3 } as never, role: "referee" });
    const path = { session_id: s.id };
    let view = (await api.call("get_player_view", { path })) as PlayerView;
    const pages: { text: string; pic?: unknown }[] = [];
    const referee = async (cmd: AnyCommand) => {
      const { outcome } = await sendAsReferee(api, s.id, cmd);
      expect(outcome.accepted, JSON.stringify(outcome.rejections)).toBe(true);
      view = await api.call("get_player_view", { path });
      return outcome;
    };
    const ui: EventUI = { page: async (pg) => (pages.push(pg), 0), input: async () => "", pickMember: async (_p, m) => m[0]!.id };
    const rt = new EventRuntime({ api, sessionId: () => s.id, view: () => view, referee, say: () => undefined }, bx, ui);
    const send = async (cmd: Record<string, unknown>) => {
      const o = await api.call("send_command", { path, body: cmd as AnyCommand, query: { include: "view" } });
      expect(o.accepted, `${cmd.command_type}: ${JSON.stringify(o.rejections)}`).toBe(true);
      view = o.view!;
      await rt.afterChange();
    };
    await rt.opened();
    // A player who's through the gate before the module's events have started still gets the scene there.
    const early = new EventRuntime({ api, sessionId: () => s.id, view: () => view, referee, say: () => undefined }, { ...bx, events: bx.events!.map((e) => ({ ...e, id: `early-${e.id}` })) }, ui);
    const stood = placeOf(view);
    await referee({
      command_type: "place_party",
      source: null,
      location: { kind: "dungeon", dungeon_id: "dungeon", level_number: 1, position: p.dungeons[0]!.levels[0]!.entrance, facing: "north" },
    } as never);
    await early.opened(stood);
    expect(pages.pop()).toMatchObject({ pic: { scene: "site_keep" } });
    const at = p.placement!.dungeons.dungeon!.at;
    const back = site.built.back!;
    await referee({ command_type: "place_party", source: null, location: { kind: "wilderness" }, hex: at } as never);
    expect(view.travel!.entrances.map((e) => e.dungeon_id)).toEqual(["dungeon"]);
    await referee({ command_type: "set_flag", source: null, key: siteBack("dungeon"), value: true } as never);
    expect(view.travel!.entrances.map((e) => e.dungeon_id).sort()).toEqual([back, "dungeon"].sort());
    // In by the drain, and up inside the keep's lowest floor.
    await send({ command_type: "enter_dungeon", dungeon_id: back });
    await referee({ command_type: "resolve_area", source: null, dungeon_id: back, level_number: 1, area_id: "1" } as never);
    await referee({ command_type: "place_party", source: null, location: { kind: "dungeon", dungeon_id: back, level_number: 1, position: [1, 1], facing: "north" } } as never);
    await send({ command_type: "use_stairs" });
    expect(view.location).toMatchObject({ dungeon_id: "dungeon", level_number: 2 });
    await send({ command_type: "use_stairs" });
    expect(view.location).toMatchObject({ dungeon_id: back });
    // And by the gate, to the last room.
    await referee({ command_type: "place_party", source: null, location: { kind: "wilderness" }, hex: at } as never);
    await send({ command_type: "enter_dungeon", dungeon_id: "dungeon" });
    expect(pages.at(-1)).toMatchObject({ pic: { scene: "site_keep" } });
    const [, level, area] = Object.keys(bx.set_pieces!)[0]!.split(":");
    const room = p.dungeons[0]!.levels[Number(level) - 1]!.areas.find((a) => a.id === area)!;
    await referee({ command_type: "resolve_area", source: null, dungeon_id: "dungeon", level_number: Number(level), area_id: area } as never);
    const cell = room.cells.find((c) => String(c) === String(room.features[0]!.cell))!;
    await referee({ command_type: "place_party", source: null, location: { kind: "dungeon", dungeon_id: "dungeon", level_number: Number(level), position: cell, facing: "north" } } as never);
    await rt.afterChange();
    expect(rt.flag(siteDone("dungeon"))).toBe(true);
    await send({ command_type: "take_treasure", feature_id: room.features[0]!.id });
  }, 240_000);
});
