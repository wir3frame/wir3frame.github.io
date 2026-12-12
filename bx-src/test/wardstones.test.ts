// The Six Wardstones of Brackenford: a campaign of six one-level dungeons. Built from
// src/game/adventures/wardstones-source.ts with the engine's own templates, it must match the committed
// wardstones.bxmod.json (run with UPDATE_MODULE=1 to rewrite it), validate, reach every room of every
// dungeon from its entrance, give every room a set piece, and carry enough treasure and XP in each
// dungeon for a party of six to gain a level there. It plays: the town's quest, the dungeons opening
// one after another as the stones come home, and the town's talk changing as they do.
import { readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { premadeParty, SIX } from "./premade-party";
import type { AdventureDocument, AnyCommand, BxApi, PlayerView } from "../src/engine/api";
import type { Adventure, Coins, LevelSpec } from "../src/engine/bxapi";
import { pack, unpack } from "../src/module/bxmod";
import { type EventUI, EventRuntime, holds, type Page, sendAsReferee } from "../src/module/runtime";
import { type Sidecar, validateSidecar } from "../src/module/sidecar";
import { buildWardstones, WARD_DUNGEONS, WARD_TEMPLATES, WARD_XP_NEEDED, WARDSTONES_NAME } from "../src/game/adventures/wardstones-source";
import { bootNodeEngine } from "./node-engine";
import { closeSetPieceCells } from "../src/module/setpiece-place";
import { compileSetPiece, setBattlefieldCommand, setPieceProblems } from "../src/module/setpiece";
import { quickPartyCommand, rulesetFor, tacticalOf } from "../src/game/tactical";

const FILE = fileURLToPath(new URL("../src/game/adventures/wardstones.bxmod.json", import.meta.url));
const body = (doc: AdventureDocument) => doc as unknown as Record<string, unknown>;

async function build(api: BxApi) {
  const t: Record<string, Record<string, unknown>> = {};
  for (const id of WARD_TEMPLATES) t[id] = (await api.call("get_monster", { path: { monster_id: id } })) as unknown as Record<string, unknown>;
  const gear = (await api.call("get_equipment_item", { path: { item_id: "crowbar" } })) as unknown as Record<string, unknown>;
  return buildWardstones({ ...t, gear });
}

async function catalogs(api: BxApi) {
  const ids = async (op: "list_monsters" | "list_equipment") => {
    const out = new Set<string>();
    for (let offset = 0; ; offset += 200) {
      const page = await api.call(op, { query: { limit: 200, offset } });
      for (const x of page.items as { id: string }[]) out.add(x.id);
      if (page.items.length < 200) break;
    }
    return out;
  };
  return { monsters: await ids("list_monsters"), items: await ids("list_equipment") };
}

const gpOf = (c: Coins) => c.pp * 5 + c.gp + c.ep / 2 + c.sp / 10 + c.cp / 100;
const featureGp = (f: LevelSpec["areas"][number]["features"][number]) => gpOf(f.coins) + f.valuables.reduce((s, v) => s + v.value_gp, 0);

class Player implements EventUI {
  pages: Page[] = [];
  prefer: string[] = [];
  async page(p: Page) {
    this.pages.push(p);
    for (const want of this.prefer) {
      const i = (p.buttons ?? []).indexOf(want);
      if (i >= 0) return i;
    }
    return 0;
  }
  async pickMember() {
    return null;
  }
  async input() {
    return "";
  }
  saw(re: RegExp) {
    return this.pages.some((p) => re.test(`${p.title ?? ""} ${p.text ?? ""}`));
  }
}

describe("The Six Wardstones of Brackenford", () => {
  it("is built from its source, validates, reaches every room, and pays a level per dungeon", async () => {
    const { api } = await bootNodeEngine();
    const { doc, bx } = await build(api);
    const text = `${JSON.stringify(pack(doc, bx), null, 1)}\n`;
    if (process.env.UPDATE_MODULE) writeFileSync(FILE, text);
    expect(unpack(readFileSync(FILE, "utf8")), "wardstones.bxmod.json is out of date: run with UPDATE_MODULE=1").toEqual(unpack(text));

    const check = await api.call("validate_adventure", { body: body(doc) });
    expect(check.valid, JSON.stringify(check).slice(0, 1500)).toBe(true);
    expect(check.unknown_fields).toEqual([]);
    expect(validateSidecar(bx, doc, await catalogs(api))).toEqual([]);

    const p = doc.payload as unknown as Adventure;
    expect(p.name).toBe(WARDSTONES_NAME);
    expect(p.dungeons.map((d) => d.id)).toEqual([...WARD_DUNGEONS]);
    // Six dungeons of one level each, each with its own wallset, each a chapter of the quest.
    expect(p.dungeons.every((d) => d.levels.length === 1)).toBe(true);
    expect(new Set(p.dungeons.map((d) => bx.levels?.[`${d.id}:1`]?.wallset)).size).toBe(6);
    expect(Object.keys(bx.dungeons ?? {})).toEqual([...WARD_DUNGEONS]);

    const xpOf = new Map<string, number>();
    for (const m of (p.monsters ?? []) as { id: string; xp: number }[]) xpOf.set(m.id, m.xp);
    const monsterXp = async (id: string) => xpOf.get(id) ?? ((await api.call("get_monster", { path: { monster_id: id } })) as unknown as { xp: number }).xp;
    const report: string[] = [];
    for (const [i, d] of p.dungeons.entries()) {
      const l = d.levels[0]!;
      // Every room can be reached from the entrance, through any opening, door, lock or secret door.
      const seen = new Set<string>();
      const queue: [number, number][] = [l.entrance as [number, number]];
      const step: Record<string, [number, number]> = { north: [0, -1], south: [0, 1], east: [1, 0], west: [-1, 0] };
      while (queue.length) {
        const [x, y] = queue.pop()!;
        if (seen.has(`${x},${y}`)) continue;
        seen.add(`${x},${y}`);
        for (const [dir, [dx, dy]] of Object.entries(step)) {
          const k = dir === "north" ? `${x},${y}:north` : dir === "west" ? `${x},${y}:west` : dir === "south" ? `${x},${y + 1}:north` : `${x + 1},${y}:west`;
          if (l.edges[k]) queue.push([x + dx, y + dy]);
        }
      }
      for (const a of l.areas) for (const [x, y] of a.cells) expect(seen.has(`${x},${y}`), `${d.name}: ${a.name} at ${x},${y}`).toBe(true);
      // Every room has a set piece that can be used, and every fight in it is laid out on it.
      for (const a of l.areas) {
        const sp = bx.set_pieces?.[`${d.id}:1:${a.id}`];
        expect(sp, `${d.name}: ${a.name} has a set piece`).toBeTruthy();
        expect(setPieceProblems(sp), `${d.name}: ${a.name}`).toEqual([]);
        if (a.encounter) expect(a.encounter.party_aware, `${d.name}: ${a.name} is always laid out`).toBe(true);
      }

      // Treasure, monsters and the chapter's quests: each member gains a level as a fighter does.
      const treasure = l.areas.flatMap((a) => a.features).reduce((s, f) => s + featureGp(f), 0);
      const hidden = l.areas.flatMap((a) => a.features.filter((f) => f.hidden)).reduce((s, f) => s + featureGp(f), 0);
      let monsters = 0;
      for (const a of l.areas) for (const m of a.encounter?.monsters ?? []) monsters += (await monsterXp(m.template_id)) * (m.count_fixed ?? 0);
      const quests = p.quests.filter((q) => q.id === `chapter-${i + 1}` || (i === 5 && q.id === "wardring") || q.id.startsWith(`side-${i + 1}-`));
      const questXp = quests.flatMap((q) => q.rewards).reduce((s, r) => s + ((r as { amount?: number }).amount ?? 0), 0);
      const full = (treasure + monsters) / 6 + questXp;
      const found = (treasure - hidden + monsters) / 6 + questXp;
      const need = WARD_XP_NEEDED[i]!;
      report.push(
        `${d.name}: ${Math.round(full)} XP each (${Math.round(found)} without hidden caches) of ${need}; treasure ${treasure} gp, hidden ${hidden}, monsters ${monsters}, quests ${questXp} each`,
      );
      expect(full, `${d.name}: everything found`).toBeGreaterThanOrEqual(need);
      expect(found, `${d.name}: without the hidden caches`).toBeGreaterThanOrEqual(need * 0.85);
      expect(full, `${d.name}: not a fortune`).toBeLessThan(need * 1.3);
      // The chapter's wardstone is in a cache.
      expect(l.areas.flatMap((a) => a.features).flatMap((f) => f.item_ids)).toContain(`wardstone-${i + 1}`);
    }
    console.log(report.join("\n"));
    // One level per dungeon, never two: the XP piles up to exactly the next fighter level each time.
    const FIGHTER = [0, 2000, 4000, 8000, 16000, 32000, 64000, 120000];
    let total = 0;
    for (const [i, line] of report.entries()) {
      total += Number(/: (\d+) XP each/.exec(line)![1]);
      expect(FIGHTER.filter((x) => total >= x).length, `after ${p.dungeons[i]!.name}`).toBe(i + 2);
    }
  }, 300000);

  it("plays: the quest, the dungeons opening in turn as the stones come home, and the town's talk", async () => {
    const { player: api } = await bootNodeEngine();
    const { doc, bx } = await build(api);
    const info = await api.call("upload_adventure", { body: body(closeSetPieceCells(doc, bx)), role: "referee" });
    const character_ids = await premadeParty(api);
    const session = await api.call("create_session", { body: { adventure_id: info.id!, character_ids, seed: 5, ruleset: rulesetFor(bx.ruleset) }, role: "referee" });
    const path = { session_id: session.id };
    let view: PlayerView = await api.call("get_player_view", { path });
    const host = {
      api,
      sessionId: () => session.id,
      view: () => view,
      async referee(cmd: AnyCommand) {
        const r = await sendAsReferee(api, session.id, cmd);
        view = await api.call("get_player_view", { path });
        return r.outcome;
      },
      say: () => {},
    };
    const ui = new Player();
    const rt = new EventRuntime(host, bx as Sidecar, ui);
    const must = async (b: Record<string, unknown>) => {
      const o = await api.call("send_command", { path, body: b as AnyCommand, query: { include: "view" } });
      expect(o.accepted, `${String(b.command_type)}: ${JSON.stringify(o.rejections)}`).toBe(true);
      view = o.view!;
      await rt.afterChange();
    };
    const flags = async () => (await api.call("get_referee_view", { path, role: "referee" })).flags as Record<string, unknown>;
    /** The town screen's track: which dungeons are open, and which done. */
    const track = async () => {
      const f = await flags();
      const g = bx.dungeons!;
      return WARD_DUNGEONS.map((id) => (holds(g[id]!.done_when, f as never) ? "done" : holds(g[id]!.opens_when, f as never) ? "open" : "sealed"));
    };
    const carried = (item: string) => view.party.some((m) => ((m.inventory as { items?: { template?: { id?: string } }[] }).items ?? []).some((i) => i.template?.id === item));
    const said = (n = 1) =>
      ui.pages
        .slice(-n)
        .map((p) => p.text)
        .join("\n");

    // Brackenford: the start, and every dungeon sealed until Elspeth gives the quest.
    await rt.opened();
    expect(ui.saw(/Ashen King is turning over in his sleep/)).toBe(true);
    expect(await track()).toEqual(["sealed", "sealed", "sealed", "sealed", "sealed", "sealed"]);
    await rt.runAction("tolliver");
    expect(said()).toMatch(/ash in the beer/);
    ui.prefer = ["We'll bring them home."];
    await rt.runAction("elspeth");
    expect(await track()).toEqual(["open", "sealed", "sealed", "sealed", "sealed", "sealed"]);
    const ward = () => view.quests.find((q) => q.id === "wardring")!;
    expect(ward().objectives.map((o) => o.id)).toEqual(["ward1"]);
    expect(view.quests.map((q) => q.id)).toEqual(expect.arrayContaining(["wardring", "chapter-1"]));

    // Each chapter: into the dungeon, out with its stone, and the ceremony in town opens the next.
    for (let n = 1; n <= 6; n++) {
      const stone = `wardstone-${n}`;
      await must({ command_type: "enter_dungeon", dungeon_id: WARD_DUNGEONS[n - 1] });
      await host.referee({ command_type: "grant_item", source: null, character_id: view.party[2]!.id, item_id: stone, quantity: 1, spell_ids: [] } as unknown as AnyCommand);
      expect(carried(stone)).toBe(true);
      await must({ command_type: "travel_to_town" });
      const f = await flags();
      expect(f[`ward${n}.set`], `stone ${n} set`).toBe(true);
      expect(f.chapter).toBe(n);
      // The stone is in the ring, not the pack.
      expect(carried(stone)).toBe(false);
      expect(view.quests.find((q) => q.id === `chapter-${n}`)!.objectives.find((o) => o.id === "home")?.state).toBe("complete");
      if (n < 6) {
        expect(await track()).toEqual(WARD_DUNGEONS.map((_, i) => (i < n ? "done" : i === n ? "open" : "sealed")));
        expect(ward().objectives.map((o) => o.id)).toEqual(Array.from({ length: n + 1 }, (_, i) => `ward${i + 1}`));
        expect(view.quests.map((q) => q.id)).toContain(`chapter-${n + 1}`);
      }
      // The town knows.
      await rt.runAction("tolliver");
      expect(said(), `Tolliver after stone ${n}`).toMatch([/Rat-King/, /good for business/, /the song/, /Freedom of the town/, /waiting on you/, /Six Stones/][n - 1]!);
      if (n === 2) {
        await rt.runAction("halvard");
        expect(view.party[0]!.inventory).toMatchObject({ items: expect.arrayContaining([expect.objectContaining({ template: expect.objectContaining({ id: "holy_water" }) })]) });
      }
      if (n === 2) {
        await rt.runAction("nell");
        expect(said(2)).toMatch(/Silver, the real thing/);
      }
    }
    expect(ui.saw(/Mount Cinder gives one long sigh/)).toBe(true);
    expect(view.mode).toBe("victory");
  }, 300000);
});

// The battles: every keyed encounter of every dungeon, fought with Quick on its room's set piece by a
// party of six at the level they'd have reached by then, with the magic gear the dungeons before gave
// them. Each fight starts fresh: the party rests between rooms. Quick never casts spells or turns the
// dead, so these are harder than a player's fights. Each room is won every time; each keeper's lair,
// a real boss fight, at least half the time.
/** XP each member has on reaching each dungeon: a fighter's levels 1 to 6. */
const XP_BEFORE = [0, 2000, 4000, 8000, 16000, 32000];
/** The magic gear found in the dungeons before each one, and who carries it (by place in SIX). */
const GEAR: [member: number, item: string][][] = [
  [],
  [[0, "sword_plus_1"]],
  [
    [0, "sword_plus_1"],
    [1, "silver_dagger"],
    [3, "silver_dagger"],
    [4, "silver_dagger"],
  ],
  [
    [0, "sword_plus_1_plus_3_vs_undead"],
    [1, "sword_plus_1"],
    [3, "silver_dagger"],
    [4, "silver_dagger"],
  ],
  [
    [0, "sword_plus_1_plus_3_vs_undead"],
    [1, "sword_plus_1"],
    [3, "silver_dagger"],
    [4, "silver_dagger"],
    [0, "shield_plus_1"],
    [2, "ring_of_protection"],
  ],
  [
    [0, "sword_plus_2"],
    [1, "sword_plus_1_plus_3_vs_undead"],
    [4, "sword_plus_1"],
    [2, "mace_plus_2"],
    [0, "shield_plus_1"],
    [0, "armour_plus_2"],
    [2, "ring_of_protection"],
  ],
];
/** What the party finds in each dungeon on the way to its keeper, and carries into that fight. */
const FOUND: [member: number, item: string][][] = [
  [],
  [],
  [[1, "sword_plus_1_plus_3_vs_undead"]],
  [[2, "shield_plus_1"]],
  [
    [2, "mace_plus_2"],
    [0, "armour_plus_2"],
  ],
  [],
];
/** Each dungeon's keeper's lair: the boss fight. */
const BOSS = ["rat-throne", "nettle-hut", "aldermere-tomb", "rimefang-lair", "varn-solar", "ash-sanctum"];

describe("The Wardstones' battles", () => {
  for (const [i, D] of WARD_DUNGEONS.entries())
    it(`can be won in ${D} by six characters of level ${i + 1}, on each room's set piece`, async () => {
      const { player: api } = await bootNodeEngine();
      const { adventure, bx } = unpack(readFileSync(FILE, "utf8"));
      const info = await api.call("upload_adventure", { body: body(closeSetPieceCells(adventure, bx)), role: "referee" });
      const character_ids = await premadeParty(api, SIX);
      const l = (adventure.payload as unknown as Adventure).dungeons.find((d) => d.id === D)!.levels[0]!;
      const results: Record<string, string> = {};
      for (const a of l.areas) {
        if (!a.encounter) continue;
        for (const seed of a.id === BOSS[i] ? [1, 2, 3, 4] : [1, 2]) {
          const s = await api.call("create_session", { body: { adventure_id: info.id!, character_ids, seed, ruleset: rulesetFor(bx?.ruleset) }, role: "referee" });
          const path = { session_id: s.id };
          let view: PlayerView = await api.call("get_player_view", { path });
          const send = async (b: AnyCommand) => {
            const o = await api.call("send_command", { path, body: b, query: { include: "view" } });
            if (o.accepted) view = o.view!;
            return o;
          };
          const referee = async (b: Record<string, unknown>) => {
            const r = await sendAsReferee(api, s.id, { source: null, ...b } as unknown as AnyCommand);
            expect(r.outcome.accepted, `${String(b.command_type)}: ${JSON.stringify(r.outcome.rejections)}`).toBe(true);
            view = await api.call("get_player_view", { path });
          };
          // Up to the dungeon's level, one level at a time, healed to full, and armed with what was found before.
          for (const m of view.party) {
            let had = 0;
            for (const at of XP_BEFORE.slice(1, i + 1)) {
              await referee({ command_type: "award_xp", character_id: m.id, amount: at - had });
              had = at;
            }
          }
          for (const [who, item_id] of [...GEAR[i]!, ...(a.id === BOSS[i] ? FOUND[i]! : [])]) {
            const m = view.party[who]!;
            const before = new Set(((m.inventory as { items?: { instance_id?: string }[] }).items ?? []).map((x) => x.instance_id));
            await referee({ command_type: "grant_item", character_id: m.id, item_id, quantity: 1, spell_ids: [] });
            const fresh = ((view.party[who]!.inventory as { items?: { instance_id?: string }[] }).items ?? []).find((x) => !before.has(x.instance_id));
            const e = await send({ command_type: "equip_item", character_id: m.id, item_id: fresh?.instance_id ?? item_id } as AnyCommand);
            expect(e.accepted, `equip ${item_id}: ${JSON.stringify(e.rejections)}`).toBe(true);
          }
          for (const m of view.party) await referee({ command_type: "heal_member", character_id: m.id, amount: 200 });
          await send({ command_type: "enter_dungeon", dungeon_id: D } as AnyCommand);
          // Two torches, so the light outlasts the front-rank fighter who carries the first.
          for (const m of [view.party[0]!, view.party[2]!]) {
            for (const item_id of ["torch", "tinder_box"]) await referee({ command_type: "grant_item", character_id: m.id, item_id, quantity: 1, spell_ids: [] });
            await send({ command_type: "light_source", character_id: m.id, item_id: "torch", until_lit: true } as AnyCommand);
          }
          // Into the room from outside it, through whichever way in is open.
          const inside = new Set(a.cells.map(([x, y]) => `${x},${y}`));
          let entered = false;
          for (const [x, y] of a.cells)
            for (const [dir, dx, dy] of [
              ["north", 0, -1],
              ["south", 0, 1],
              ["east", 1, 0],
              ["west", -1, 0],
            ] as const) {
              if (entered || inside.has(`${x - dx},${y - dy}`)) continue;
              const placed = await sendAsReferee(api, s.id, {
                command_type: "place_party",
                source: null,
                location: { kind: "dungeon", dungeon_id: D, level_number: 1, position: [x - dx, y - dy], facing: dir },
              } as unknown as AnyCommand);
              if (!placed.outcome.accepted) continue;
              view = await api.call("get_player_view", { path });
              if (view.mode !== "exploring") {
                entered = true;
                continue;
              }
              // A locked door: the referee opens it, as the key would.
              await sendAsReferee(api, s.id, {
                command_type: "set_door_state",
                source: null,
                dungeon_id: D,
                level_number: 1,
                x: x - dx,
                y: y - dy,
                direction: dir,
                open: true,
                wedged: null,
                discovered: true,
                unlocked: true,
                held_turns: null,
                hold_caster_level: null,
                wizard_lock_level: null,
              } as unknown as AnyCommand);
              view = await api.call("get_player_view", { path });
              if ((await send({ command_type: "move_party", direction: dir } as AnyCommand)).accepted && view.mode !== "exploring") entered = true;
            }
          const sp = bx!.set_pieces![`${D}:1:${a.id}`]!;
          const laid = view.mode === "encounter" || view.mode === "tactical" ? await sendAsReferee(api, s.id, setBattlefieldCommand(compileSetPiece(sp))) : null;
          if (!laid?.outcome.accepted) {
            results[`${a.id}/${seed}`] = `set piece not laid out (${view.mode})`;
            continue;
          }
          view = await api.call("get_player_view", { path });
          if (view.mode === "encounter") await send({ command_type: "engage_battle" } as AnyCommand);
          if (!tacticalOf(view)) {
            results[`${a.id}/${seed}`] = `no battle (${view.mode})`;
            continue;
          }
          let n = 0;
          for (; tacticalOf(view) && n < 800; n++) {
            const c = await quickPartyCommand(api, s.id, view);
            if (!c) break;
            await send(c);
          }
          results[`${a.id}/${seed}`] = tacticalOf(view) ? `stuck after ${n}` : `${view.mode} ${view.party.filter((m) => m.current_hp > 0).length}/6`;
        }
      }
      console.log(
        `${D} (level ${i + 1}):\n${Object.entries(results)
          .map(([k, v]) => `  ${k}: ${v}`)
          .join("\n")}`,
      );
      const won = (id: string) => Object.entries(results).filter(([k, r]) => k.startsWith(`${id}/`) && r.startsWith("exploring")).length;
      expect(
        Object.values(results).filter((r) => !/^(exploring|game_over)/.test(r)),
        JSON.stringify(results),
      ).toEqual([]);
      for (const a of l.areas) if (a.encounter && a.id !== BOSS[i]) expect(won(a.id), `${a.id}: ${JSON.stringify(results)}`).toBe(2);
      expect(won(BOSS[i]!), `${BOSS[i]}: ${JSON.stringify(results)}`).toBeGreaterThanOrEqual(2);
    }, 1_800_000);
});
