// The showcase module, The Sunstone of Wickhollow. Built from src/game/adventures/sunstone-source.ts
// with the engine's own monster and item templates, it must match the committed
// sunstone.bxmod.json (run with UPDATE_MODULE=1 to rewrite it), validate against osrlib and the
// sidecar's ids, reach every room from the entrance, carry enough treasure per level for a party of
// six to gain a level per dungeon level, and play: the winch, the rune gate's password, Thrain's
// hammer, and taking the Sunstone home to win.
import { readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { createQuickParty } from "../src/debug/barrow-script";
import type { AdventureDocument, AnyCommand, BxApi, PlayerView } from "../src/engine/api";
import type { Adventure, Coins, LevelSpec } from "../src/engine/bxapi";
import { pack, unpack } from "../src/module/bxmod";
import { type EventUI, EventRuntime, type Page, sendAsReferee } from "../src/module/runtime";
import { type Sidecar, validateSidecar } from "../src/module/sidecar";
import { buildSunstone, SUNSTONE_NAME } from "../src/game/adventures/sunstone-source";
import { bootNodeEngine } from "./node-engine";

const FILE = fileURLToPath(new URL("../src/game/adventures/sunstone.bxmod.json", import.meta.url));
const body = (doc: AdventureDocument) => doc as unknown as Record<string, unknown>;

async function build(api: BxApi) {
  const monster = async (id: string) => (await api.call("get_monster", { path: { monster_id: id } })) as unknown as Record<string, unknown>;
  const gear = (await api.call("get_equipment_item", { path: { item_id: "crowbar" } })) as unknown as Record<string, unknown>;
  return buildSunstone({ goblin: await monster("goblin"), acolyte: await monster("acolyte"), ogre: await monster("ogre"), gear });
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
/** The gold-piece value of every cache on a level: coins, gems and jewellery (magic items earn no XP). */
function treasure(l: LevelSpec): number {
  return l.areas.flatMap((a) => a.features).reduce((sum, f) => sum + gpOf(f.coins) + f.valuables.reduce((s, v) => s + v.value_gp, 0), 0);
}

describe("The Sunstone of Wickhollow", () => {
  it("is built from its source, validates, and every room can be reached", async () => {
    const { api } = await bootNodeEngine();
    const { doc, bx } = await build(api);
    const text = `${JSON.stringify(pack(doc, bx), null, 1)}\n`;
    if (process.env.UPDATE_MODULE) writeFileSync(FILE, text);
    expect(unpack(readFileSync(FILE, "utf8")), "sunstone.bxmod.json is out of date: run with UPDATE_MODULE=1").toEqual(unpack(text));

    const check = await api.call("validate_adventure", { body: body(doc) });
    expect(check.valid, JSON.stringify(check).slice(0, 1500)).toBe(true);
    expect(check.unknown_fields).toEqual([]);
    expect(validateSidecar(bx, doc, await catalogs(api))).toEqual([]);

    const p = doc.payload as unknown as Adventure;
    expect(p.name).toBe(SUNSTONE_NAME);
    const levels = p.dungeons[0]!.levels;
    expect(levels).toHaveLength(3);
    // Each level has its own wallset.
    const sets = levels.map((l) => bx.levels?.[`greymantle:${l.number}`]?.wallset);
    expect(new Set(sets).size).toBe(3);

    // Every room is reachable from the entrance, through any opening, door, lock or secret door,
    // and the stairs between levels.
    const seen = new Set<string>();
    const queue: [number, number, number][] = [[1, ...(levels[0]!.entrance as [number, number])]];
    const step: Record<string, [number, number]> = { north: [0, -1], south: [0, 1], east: [1, 0], west: [-1, 0] };
    const key = (n: number, x: number, y: number) => `${n}:${x},${y}`;
    while (queue.length) {
      const [n, x, y] = queue.pop()!;
      if (seen.has(key(n, x, y))) continue;
      seen.add(key(n, x, y));
      const l = levels.find((v) => v.number === n)!;
      for (const [dir, [dx, dy]] of Object.entries(step)) {
        const k = dir === "north" ? `${x},${y}:north` : dir === "west" ? `${x},${y}:west` : dir === "south" ? `${x},${y + 1}:north` : `${x + 1},${y}:west`;
        if (l.edges[k]) queue.push([n, x + dx, y + dy]);
      }
      for (const t of l.transitions) if (t.position[0] === x && t.position[1] === y) queue.push([t.to_level_number, t.to_position[0], t.to_position[1]]);
    }
    for (const l of levels) for (const a of l.areas) for (const [x, y] of a.cells) expect(seen.has(key(l.number, x, y)), `level ${l.number}, ${a.name} at ${x},${y}`).toBe(true);

    // Treasure: a party of six earns, per member, a fighter's next level from each dungeon level:
    // 2,000 XP from level 1, 2,000 more from level 2, and 4,000 more from level 3.
    const per = levels.map((l) => treasure(l) / 6);
    expect(per[0]).toBeGreaterThanOrEqual(2000);
    expect(per[1]).toBeGreaterThanOrEqual(2000);
    expect(per[2]).toBeGreaterThanOrEqual(4000);
    // …without burying them in gold.
    expect(per[0]).toBeLessThan(2600);
    expect(per[1]).toBeLessThan(2600);
    expect(per[2]).toBeLessThan(5000);

    // Every key is in a cache somewhere, and every keyed door names one.
    const caches = levels.flatMap((l) => l.areas.flatMap((a) => a.features)).flatMap((f) => f.item_ids);
    for (const k of ["brass-key", "silver-key", "bone-key", "sunstone", "cult-letter", "ashbeard-hammer"]) expect(caches).toContain(k);
  }, 120000);

  it("plays: the winch, the rune gate, Thrain's hammer, and the Sunstone home", async () => {
    const { api: referee, player: api } = await bootNodeEngine();
    const { doc, bx } = await build(referee);
    const info = await api.call("upload_adventure", { body: body(doc), role: "referee" });
    const character_ids = await createQuickParty(api);
    const session = await api.call("create_session", { body: { adventure_id: info.id!, character_ids, seed: 11 }, role: "referee" });
    const path = { session_id: session.id };
    let view = await api.call("get_player_view", { path });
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
    const send = async (b: Record<string, unknown>) => {
      const o = await api.call("send_command", { path, body: b as AnyCommand, query: { include: "view" } });
      if (o.accepted) {
        view = o.view!;
        await rt.afterChange();
      }
      return o;
    };
    const must = async (b: Record<string, unknown>) => {
      const o = await send(b);
      expect(o.accepted, `${String(b.command_type)}: ${JSON.stringify(o.rejections)}`).toBe(true);
    };
    const place = (level: number, x: number, y: number, facing: string) =>
      host.referee({ command_type: "place_party", source: null, location: { kind: "dungeon", dungeon_id: "greymantle", level_number: level, position: [x, y], facing } } as unknown as AnyCommand);
    const resolve = (level: number, area_id: string) => host.referee({ command_type: "resolve_area", source: null, dungeon_id: "greymantle", level_number: level, area_id } as AnyCommand);
    const flags = async () => (await api.call("get_referee_view", { path, role: "referee" })).flags as Record<string, unknown>;

    // Wickhollow: the start text, and Elder Maren's quest.
    await rt.opened();
    expect(ui.saw(/Wickhollow, on a grey morning/)).toBe(true);
    ui.prefer = ["We'll bring it back."];
    await rt.runAction("maren");
    expect(view.quests.map((q) => q.id)).toContain("sunstone");

    // Level 1: the portcullis is shut until the winch in the watch post raises it.
    await must({ command_type: "enter_dungeon", dungeon_id: "greymantle" });
    for (const a of ["watch-post", "gallery"]) await resolve(1, a);
    await place(1, 13, 2, "north");
    expect((await send({ command_type: "move_party", direction: "north" })).accepted).toBe(false);
    await rt.runAction("winch");
    expect(ui.saw(/portcullis grinds open/)).toBe(true);
    await must({ command_type: "move_party", direction: "north" });
    expect(view.location.position).toEqual([13, 1]);

    // Level 2: the rune gate wants its word. Thrain gives it for his father's hammer.
    await must({ command_type: "move_party", direction: "west" });
    await must({ command_type: "move_party", direction: "north" });
    await must({ command_type: "use_stairs" });
    expect(view.location).toMatchObject({ level_number: 2, position: [0, 0] });
    await host.referee({ command_type: "grant_item", source: null, character_id: view.party[0]!.id, item_id: "ashbeard-hammer", quantity: 1, spell_ids: [] } as unknown as AnyCommand);
    await rt.afterChange();
    expect((await flags())["hammer.found"]).toBe(true);
    ui.prefer = ["We found your father's hammer."];
    await rt.runAction("thrain");
    expect(ui.saw(/The word is KELDUR/)).toBe(true);
    expect((await flags())["hammer.returned"]).toBe(true);
    await resolve(2, "gnoll-den");
    await place(2, 14, 10, "south");
    expect((await send({ command_type: "move_party", direction: "south" })).accepted).toBe(false);
    ui.answer = "silver";
    await rt.runAction("rune-gate");
    expect(ui.saw(/The runes stay dark/)).toBe(true);
    ui.answer = "Keldur";
    await rt.runAction("rune-gate");
    await must({ command_type: "move_party", direction: "south" });
    expect(view.location.position).toEqual([14, 11]);

    // Level 3: past the stair to the sanctum, where Gorrash is dealt with, and the Sunstone taken.
    await must({ command_type: "move_party", direction: "east" });
    await must({ command_type: "move_party", direction: "south" });
    await must({ command_type: "use_stairs" });
    expect(view.location).toMatchObject({ level_number: 3, position: [7, 11] });
    expect(view.quests.find((q) => q.id === "trail")!.objectives.find((o) => o.id === "temple")?.state).toBe("complete");
    await resolve(3, "sanctum");
    await place(3, 6, 3, "north");
    await must({ command_type: "take_treasure", feature_id: "sunstone-altar" });
    expect(view.party.some((m) => JSON.stringify(m.inventory).includes('"sunstone"'))).toBe(true);
    // The sun disc opens the treasury's secret door.
    await place(3, 6, 2, "north");
    await rt.runAction("sun-disc");
    await must({ command_type: "move_party", direction: "north" });
    expect(view.location.position).toEqual([6, 1]);

    // Home: back to the keep's stair foot and out. The quest ends the adventure.
    await place(1, 7, 11, "south");
    await must({ command_type: "travel_to_town" });
    expect(view.mode).toBe("victory");
    expect(view.journal.map((j) => j.text).join("\n")).toMatch(/Wickhollow rings every bell it has/);
  }, 180000);
});

class Player implements EventUI {
  pages: Page[] = [];
  prefer: string[] = [];
  answer = "";
  async page(p: Page) {
    this.pages.push(p);
    const i = p.buttons.findIndex((b) => this.prefer.includes(b));
    return i < 0 ? 0 : i;
  }
  async input(p: Page) {
    this.pages.push(p);
    return this.answer;
  }
  async pickMember(p: Page, members: PlayerView["party"]) {
    this.pages.push(p);
    return members[0]!.id;
  }
  saw(re: RegExp) {
    return this.pages.some((p) => re.test(p.text));
  }
}
