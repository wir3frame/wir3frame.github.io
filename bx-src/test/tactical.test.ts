// Tactical battles (TACTICAL-PLAN.md T1): building paths from a turn preview, the battle style a new game
// starts with, and the T1 checkpoint end to end: the Sunstone's watch-post goblins fought on the grid
// with the same Quick policy the grid screen's buttons use, including a save and restore mid-round.
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { createQuickParty } from "../src/debug/barrow-script";
import type { AnyCommand, BxApi, PlayerView } from "../src/engine/api";
import { unpack } from "../src/module/bxmod";
import { bounds, parseEdge, pathTo, quickPartyCommand, rulesetFor, tacticalOf } from "../src/game/tactical";
import { beatsFor, runAll, sceneFrom, settle } from "../src/game/playback";
import { bootNodeEngine } from "./node-engine";

describe("tactical helpers", () => {
  it("builds a path back through each square's via, crossing an ally's square", () => {
    // From (0,0): east to (1,0), which an ally holds (pass through only), then to (2,0) and (2,1).
    const preview = {
      moves: [
        { square: [2, 0] as [number, number], via: [1, 0] as [number, number] },
        { square: [2, 1] as [number, number], via: [2, 0] as [number, number] },
        { square: [0, 1] as [number, number], via: [0, 0] as [number, number] },
      ],
      pass_through: [[[1, 0], [0, 0]]] as [[number, number], [number, number]][],
    } as Parameters<typeof pathTo>[0];
    expect(pathTo(preview, [0, 0], [2, 1])).toEqual([[0, 0], [1, 0], [2, 0], [2, 1]]);
    expect(pathTo(preview, [0, 0], [0, 1])).toEqual([[0, 0], [0, 1]]);
    // An ally's square can be crossed but not stopped on; an unoffered square has no path.
    expect(pathTo(preview, [0, 0], [1, 0])).toBeNull();
    expect(pathTo(preview, [0, 0], [5, 5])).toBeNull();
  });

  it("reads edge keys", () => {
    expect(parseEdge("3,0:west")).toEqual({ square: [3, 0], side: "west" });
    expect(parseEdge("-1,12:south")).toEqual({ square: [-1, 12], side: "south" });
    expect(parseEdge("nonsense")).toBeNull();
  });

  it("starts a game with the module's battle style unless the player picks one", () => {
    expect(rulesetFor(null, "")).toBeNull();
    expect(rulesetFor({ combat_mode: "tactical" }, "")).toEqual({ combat_mode: "tactical", tactical_side_turns: "combatants" });
    expect(rulesetFor({ combat_mode: "tactical", tactical_side_turns: "phases" }, "")).toEqual({ combat_mode: "tactical", tactical_side_turns: "phases" });
    expect(rulesetFor({ combat_mode: "tactical", encumbrance: "basic" }, "abstract")).toEqual({ combat_mode: "abstract", encumbrance: "basic" });
    expect(rulesetFor(null, "tactical")).toEqual({ combat_mode: "tactical", tactical_side_turns: "combatants" });
  });
});

const SUNSTONE = fileURLToPath(new URL("../src/game/adventures/sunstone.bxmod.json", import.meta.url));

/** Install the Sunstone, start a game on its own ruleset, and walk north from the stair foot into the watch post. */
async function toWatchPost(api: BxApi, seed: number) {
  const { adventure, bx } = unpack(readFileSync(SUNSTONE, "utf8"));
  expect(bx?.ruleset?.combat_mode).toBe("tactical");
  const info = await api.call("upload_adventure", { body: adventure as unknown as Record<string, unknown> });
  const character_ids = await createQuickParty(api);
  const session = await api.call("create_session", { body: { adventure_id: info.id!, character_ids, seed, ruleset: rulesetFor(bx?.ruleset, "") } });
  const sid = session.id;
  const send = async (body: AnyCommand) => {
    const o = await api.call("send_command", { path: { session_id: sid }, query: { include: "view" }, body });
    expect(o.accepted, `${body.command_type}: ${JSON.stringify(o.rejections)}`).toBe(true);
    return o.view!;
  };
  await send({ command_type: "enter_dungeon", dungeon_id: "greymantle" } as AnyCommand);
  let view = await send({ command_type: "turn_party", facing: "north" } as AnyCommand);
  for (let i = 0; i < 4 && view.mode === "exploring"; i++) view = await send({ command_type: "move_party", direction: "north" } as AnyCommand);
  if (view.mode === "encounter") view = await send({ command_type: "engage_battle" } as AnyCommand);
  return { sid, view, send };
}

/** Quick for the whole party until the battle is over; returns how many commands that took. */
async function fight(api: BxApi, sid: string, view: PlayerView, send: (c: AnyCommand) => Promise<PlayerView>, stopAfter = Infinity) {
  let n = 0;
  while (tacticalOf(view) && n < stopAfter) {
    expect(n++).toBeLessThan(400);
    view = await send((await quickPartyCommand(api, sid, view))!);
  }
  return { view, n };
}

describe("a battle on the grid", () => {
  it("fights the Sunstone's watch-post goblins to the end with Quick, and a save mid-round plays on", async () => {
    const { api } = await bootNodeEngine();
    const { sid, view, send } = await toWatchPost(api, 5);
    expect(view.mode).toBe("tactical");
    const t = tacticalOf(view)!;
    expect(t.combatants.filter((c) => c.side === "party")).toHaveLength(view.party.length);
    // Goblins the party can't see yet are left out of the grid, but the encounter knows them.
    expect(view.encounter?.groups.length).toBeGreaterThan(0);
    // The grid shows only the cells the party has mapped, and everyone stands on them.
    expect(t.seen?.length).toBeGreaterThan(0);
    const b = bounds(t);
    for (const c of t.combatants) expect(c.square[0] >= b.x0 && c.square[0] <= b.x1 && c.square[1] >= b.y0 && c.square[1] <= b.y1).toBe(true);

    // A few commands in, the round is open: save, and the restored game draws and plays from its view.
    const mid = await fight(api, sid, view, send, 3);
    expect(tacticalOf(mid.view)?.round_open).toBe(true);
    const save = await api.call("save_session", { path: { session_id: sid }, body: { label: "mid-round" } });
    const restored = await api.call("restore_save", { path: { save_id: save.id }, body: {} });
    const again = await api.call("get_player_view", { path: { session_id: restored.id } });
    expect(again.encounter?.tactical).toEqual(mid.view.encounter?.tactical);

    // The quick party's characters are rolled at random, so the battle may go either way; it must end.
    const end = await fight(api, sid, mid.view, send);
    expect(["exploring", "game_over"]).toContain(end.view.mode);
    if (end.view.mode === "exploring") expect(end.view.encounter).toBeNull();
  }, 300_000);
});

describe("playing a battle back", () => {
  it("animates every command of a recorded battle with no figure left to jump at the end", async () => {
    const { api } = await bootNodeEngine();
    let beats = 0;
    for (const seed of [5, 11]) {
      const { sid, view } = await toWatchPost(api, seed);
      let v = view;
      const gaps: string[] = [];
      for (let n = 0; tacticalOf(v) && n < 400; n++) {
        const cmd = (await quickPartyCommand(api, sid, v))!;
        const o = await api.call("send_command", { path: { session_id: sid }, query: { include: "view" }, body: cmd });
        const after = o.view!;
        const t0 = tacticalOf(v)!;
        const t1 = tacticalOf(after);
        // The command that ends the battle is played back too, on the field as it was.
        const scene = sceneFrom(t0);
        const b = beatsFor(o.events, scene);
        beats += b.length;
        runAll(scene, b);
        if (t1) for (const id of settle(scene, t1)) gaps.push(`${cmd.command_type} ${id}: ${o.events.map((e) => e.event_type).join(",")}`);
        v = after;
      }
      expect(gaps).toEqual([]);
    }
    expect(beats).toBeGreaterThan(10);
  }, 300_000);
});
