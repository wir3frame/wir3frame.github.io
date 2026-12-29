// "The Road to Mount Cinder" (WILDERNESS-PLAN W7): built from its source, accepted by the engine, and its
// clues checked: nobody walks into a land by road unwarned, and everything hidden can be found.
import { readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { beforeAll, describe, expect, it } from "vitest";
import type { BxApi } from "../src/engine/api";
import { payloadOf } from "../src/editor/model";
import { type Foe, foeOf, rateRow, shares, tableNotes, zoneMonsters } from "../src/editor/world-balance";
import { reachable, walkable, worldNotes, zoneAt } from "../src/editor/world-model";
import { LANDS } from "../src/game/adventures/cinder/map";
import { buildCinder } from "../src/game/adventures/cinder/source";
import { catalogs, pack, unpack } from "../src/module/bxmod";
import { allRumours, dangerOf, heardFlag } from "../src/module/settlement";
import { type Sidecar, type Step, validateSidecar } from "../src/module/sidecar";
import { bootNodeEngine } from "./node-engine";
import { allFoes } from "./sites";

const FILE = fileURLToPath(new URL("../src/game/adventures/cinder.bxmod.json", import.meta.url));
const OUT = process.env.OUT;

let api: BxApi;
let built: ReturnType<typeof buildCinder>;
const foes = new Map<string, Foe>();
beforeAll(async () => {
  ({ api } = await bootNodeEngine());
  built = buildCinder(await allFoes(api));
  for (const id of zoneMonsters(payloadOf(built.doc))) foes.set(id, foeOf(await api.call("get_monster", { path: { monster_id: id } })));
}, 120_000);

describe("the module", () => {
  it("is built from its source, and the engine accepts it", async () => {
    const { doc, bx } = built;
    const text = `${JSON.stringify(pack(doc, bx))}\n`;
    const check = await api.call("validate_adventure", { body: doc as never });
    if (OUT) writeFileSync(OUT, JSON.stringify({ check, side: validateSidecar(bx, doc, await catalogs(api)), notes: worldNotes(payloadOf(doc), bx), size: text.length }, null, 1).slice(0, 9000));
    expect(check.valid, JSON.stringify(check).slice(0, 1500)).toBe(true);
    expect(check.unknown_fields).toEqual([]);
    expect(validateSidecar(bx, doc, await catalogs(api))).toEqual([]);
    if (process.env.UPDATE_MODULE) writeFileSync(FILE, text);
    expect(unpack(readFileSync(FILE, "utf8")), "cinder.bxmod.json is out of date: run with UPDATE_MODULE=1").toEqual(unpack(text));
  }, 120_000);

  it("keeps each land's table to the budget at its lowest level", () => {
    for (const z of payloadOf(built.doc).setting!.region.zones) {
      const t = z.table!;
      const rows = t.rows.map((r) => `${r.name} ${rateRow(r, foes, t.min_level!, t.max_level!)!.low}`).join(", ");
      const s = shares(t, foes, t.min_level!);
      expect(
        [s.Easy, s.Fair, s.Hard, s.Deadly, s.none].map((x) => Math.round(x * 100)),
        `${z.id}: ${rows}`,
      ).toEqual([35, 45, 15, 5, 0]);
      expect(tableNotes(z, foes)).toEqual([]);
    }
  });
});

/** A list of steps, and under what: the flags that must be set to come to each one. */
function flagsSet(steps: Step[], have: ReadonlySet<string>): string[] {
  const out: string[] = [];
  const open = (when: { flag: string; not?: boolean }[] | undefined) => (when ?? []).every((c) => c.not || have.has(c.flag));
  for (const s of steps) {
    if (s.do === "flag") out.push(s.key);
    else if (s.do === "ask") for (const c of s.choices) open(c.if as never) && out.push(...flagsSet(c.steps, have));
    else if (s.do === "if") {
      if (open(s.when as never)) out.push(...flagsSet(s.then, have));
      out.push(...flagsSet(s.else ?? [], have));
    } else if (s.do === "who_tries" || s.do === "random") out.push(...flagsSet(s.success, have), ...flagsSet(s.failure ?? [], have));
  }
  return out;
}

describe("the clues", () => {
  it("let nobody into a land by road without a warning", () => {
    const { doc, bx } = built;
    const { region, towns } = payloadOf(doc).setting!;
    const land = (at: string) => LANDS.find((z) => z.id === zoneAt(region, at)!.id)!;
    const roads = region.routes.filter((r) => r.kind !== "river");
    let crossings = 0;
    for (const r of roads)
      for (const path of [r.path, [...r.path].reverse()])
        path.forEach((at, i) => {
          if (!i || land(at) === land(path[i - 1]!)) return;
          const into = land(at);
          crossings++;
          if (into.id === "hearthlands") return; // where everyone starts
          // At the border itself, whichever hex it's crossed on.
          const scene = bx.events!.find((e) => e.id === `border-${into.id}`)!;
          expect((scene.trigger as { at: string[] }).at, `${r.name} into ${into.name}`).toContain(at);
          // And before it: in every town of the land it's coming from, by the tables or the guard.
          for (const t of towns.filter((x) => land(x.at) === land(path[i - 1]!))) {
            const s = bx.settlements![t.id]!;
            const told = (s.rumours ?? []).some((x) => x.zone === into.id && !x.when);
            const guard = bx.events!.some((e) => e.id === `${t.id}-guard` && JSON.stringify(e).includes(heardFlag(into.id)));
            expect(told || guard, `${t.town.name} says nothing of ${into.name}`).toBe(true);
          }
        });
    expect(crossings).toBeGreaterThan(15);
  });

  it("leave every land by two easy ways, or more", () => {
    const { region } = payloadOf(built.doc).setting!;
    const ways = new Map(LANDS.map((z) => [z.id, new Set<string>()]));
    for (const r of region.routes.filter((x) => x.kind !== "river"))
      r.path.forEach((at, i) => {
        const [a, b] = [zoneAt(region, at)!.id, i ? zoneAt(region, r.path[i - 1]!)!.id : null];
        if (b && a !== b) for (const id of [a, b] as const) ways.get(id as never)!.add(`${r.name} ${[at, r.path[i - 1]].sort().join()}`);
      });
    // The sea and its islands have no roads.
    for (const [id, set] of ways) if (!["isles", "gulf", "deep"].includes(id)) expect(set.size, id).toBeGreaterThanOrEqual(2);
  });

  it("tell the truth about danger, whatever else they get wrong", () => {
    const { doc, bx } = built;
    const { region, towns } = payloadOf(doc).setting!;
    const all = allRumours(bx);
    expect(all.length).toBeGreaterThanOrEqual(60);
    for (const t of towns)
      for (const r of bx.settlements![t.id]!.rumours!)
        if (r.zone) {
          const [there, here] = [r.zone, zoneAt(region, t.at)!.id].map((id) => LANDS.find((z) => z.id === id)!);
          expect(r.danger, r.text).toBe(dangerOf(there!.levels[1], here!.levels[1]));
          expect(r.untrue, r.text).toBeUndefined();
        }
    expect(LANDS.every((z) => all.some((r) => r.zone === z.id))).toBe(true);
  });

  it("lead to every hidden place, and through every quest", () => {
    const { doc, bx } = built;
    const p = payloadOf(doc);
    const { region, towns } = p.setting!;
    const walk = walkable(region, towns[0]!.at);
    for (const t of towns) expect(walk.has(t.at), t.id).toBe(true);
    const have = new Set<string>();
    // Past the shore there's only what a ship can reach, and none sails until the wreckers are put out.
    const sail = reachable(p, bx, towns[0]!.at);
    const water = (at: string) => region.legend[region.rows[Number(at.slice(2)) - 1]![Number(at.slice(0, 2)) - 1]!] === "water";
    const get = (at: string) => walk.has(at) || (have.has("singing-cave.done") && (sail.has(at) || water(at)));
    const doors = p.placement!.dungeons;
    const open = (id: string) => {
      const d = doors[id];
      const w = d?.shown_when as { key: string } | null | undefined;
      return !!d && get(d.at) && (!w || have.has(w.key));
    };
    const holds = (item: string) => p.dungeons.some((d) => open(d.id) && JSON.stringify(d).includes(`"${item}"`)) || p.monsters.some((m) => JSON.stringify(m).includes(`"${item}"`));
    const reached = (t: NonNullable<Sidecar["events"]>[number]["trigger"]): boolean => {
      if (t.on === "start") return true;
      if (t.on === "town") return true;
      if (t.on === "flag") return have.has(t.key);
      if (t.on === "hex") return [t.at].flat().some(get);
      if (t.on === "area" || t.on === "cell") return open(t.dungeon);
      const w = t.where;
      return typeof w === "string" || "town" in w ? true : "hex" in w ? get(w.hex) : open(w.dungeon);
    };
    for (let was = -1; was !== have.size;) {
      was = have.size;
      for (const e of bx.events!) if (reached(e.trigger) && (e.conditions ?? []).every((c) => c.not || have.has(c.flag))) for (const k of flagsSet(e.steps, have)) have.add(k);
      for (const r of allRumours(bx)) if (r.flag && (r.when ?? []).every((c) => c.not || have.has(c.flag))) have.add(r.flag.key);
      for (const t of p.triggers) {
        const needs = [...t.conditions.map((c) => (c as { item_id?: string }).item_id), (t.when as { item_id?: string }).item_id].filter((x): x is string => !!x);
        if (needs.every(holds)) for (const c of t.consequences) if (c.command_type === "set_flag") have.add((c as { key: string }).key);
      }
    }
    for (const id of Object.keys(doors)) expect(open(id), `${id} is never revealed`).toBe(true);
    for (const q of p.quests)
      for (const o of [q.activation, ...q.objectives.map((x) => x.when)]) {
        const w = o?.pattern as { pattern_type: string; key?: string } | undefined;
        if (w?.pattern_type === "flag_set") expect(have.has(w.key!), `${q.id}: ${w.key} is never set`).toBe(true);
      }
    // Everything a land's table waits for happens some day, too.
    for (const k of Object.keys(p.placement!.flags)) expect(have.has(k), `${k} is never set`).toBe(true);
    for (const z of LANDS) expect(have.has(heardFlag(z.id)), z.id).toBe(true);
    expect(have.has("story.ended")).toBe(true);
  });
});
