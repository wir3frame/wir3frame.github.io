// Walking into ground the party hasn't seen (TACTICAL-PLAN.md T1's finding): the turn preview offers
// only seen squares, so the grid offers a path on into the dark, and the engine walks it until a wall
// or an unseen creature stops the member.
import { describe, expect, it } from "vitest";
import { buildProving } from "../src/game/adventures/proving-source";
import { darkPath, key, lineTo, tacticalOf } from "../src/game/tactical";
import { bootNodeEngine } from "./node-engine";
import { provingParty, startTrial } from "./proving";

describe("into the dark", () => {
  it("draws king's-move lines as straight as the grid allows", () => {
    expect(lineTo([0, 0], [3, 0])).toEqual([
      [1, 0],
      [2, 0],
      [3, 0],
    ]);
    expect(lineTo([0, 0], [2, 2])).toEqual([
      [1, 1],
      [2, 2],
    ]);
    expect(lineTo([0, 0], [1, 4])).toEqual([
      [0, 1],
      [0, 2],
      [1, 3],
      [1, 4],
    ]);
    expect(lineTo([2, 2], [2, 2])).toEqual([]);
  });

  it("offers only unseen squares in reach, through the cheapest seen square", () => {
    const t = {
      seen: [
        [0, 0],
        [1, 0],
        [2, 0],
      ] as [number, number][],
      movement_left: { a: 8 },
      walls: [] as string[],
      exits: [] as string[],
      blocked: [] as [number, number][],
    };
    const p = {
      character_id: "a",
      moves: [
        { square: [1, 0], via: [0, 0], cost: 2, movement_left: 6, ends_move: false, hazards: [] },
        { square: [2, 0], via: [1, 0], cost: 4, movement_left: 4, ends_move: false, hazards: [] },
      ] as never,
      pass_through: [],
    };
    expect(darkPath(t, p, [0, 0], [1, 0])).toBeNull();
    expect(darkPath(t, p, [0, 0], [3, 0])).toEqual({
      path: [
        [0, 0],
        [1, 0],
        [2, 0],
        [3, 0],
      ],
      cost: 6,
    });
    expect(darkPath(t, p, [0, 0], [0, 2])).toEqual({
      path: [
        [0, 0],
        [0, 1],
        [0, 2],
      ],
      cost: 4,
    });
    expect(darkPath(t, p, [0, 0], [6, 0])).toBeNull();
    expect(darkPath({ ...t, seen: null }, p, [0, 0], [0, 2])).toBeNull();
    // The engine refuses a step through a wall the view lists, or round its corner; an exit isn't one.
    const wall = { ...t, walls: ["0,1:north", "1,1:north", "2,1:north"] };
    expect(darkPath(wall, p, [0, 0], [0, 2])).toBeNull();
    expect(darkPath(wall, p, [0, 0], [1, 1])).toBeNull();
    expect(darkPath({ ...wall, exits: ["0,1:north"] }, p, [0, 0], [0, 2])).not.toBeNull();
    expect(darkPath({ ...t, walls: ["3,0:west"] }, p, [0, 0], [3, 0])).toBeNull();
  });

  it("walks a member into unseen ground in a dark battle", async () => {
    const { player: api } = await bootNodeEngine();
    const info = await api.call("upload_adventure", { body: buildProving().doc as never, role: "referee" });
    const party = await provingParty(api);
    const trial = await startTrial(api, info.id!, party, 3, true);
    // A lone foe down the hall, so nobody is hemmed in.
    await trial.ref({ command_type: "spawn_monsters", template_id: "goblin", count_fixed: 1, distance_feet: 30, stance: "attacks", aware: true, party_aware: true });
    let v = await api.call("get_player_view", { path: trial.path });
    if (v.mode === "encounter") v = (await trial.send({ command_type: "engage_battle" })).view!;
    let t = tacticalOf(v)!;
    expect(t.seen, "the party sees only part of the field").not.toBeNull();
    if (!t.round_open) t = tacticalOf((await trial.send({ command_type: "declare_tactical_round", declarations: [] })).view!)!;
    const seen = new Set(t.seen!.map((q) => key(q)));
    // Somewhere unseen that a path reaches, for whoever is nearest it.
    let walk = null;
    let who = "";
    for (const id of t.acting) {
      const me = t.combatants.find((c) => c.id === id)!;
      const p = await api.call("preview_tactical_turn", { path: { session_id: trial.sid, character_id: id } });
      for (let y = me.square[1] - 8; y <= me.square[1] + 8 && !walk; y++)
        for (let x = me.square[0] - 8; x <= me.square[0] + 8 && !walk; x++) if (!seen.has(key([x, y]))) walk = darkPath(t, p, me.square, [x, y]);
      if (walk) {
        who = id;
        break;
      }
    }
    expect(walk, "a path into the dark").not.toBeNull();
    const out = await trial.send({ command_type: "move_combatant", character_id: who, path: walk!.path });
    const kinds = out.events.map((e) => e.event_type);
    expect(kinds.includes("combatant_moved") || kinds.includes("combatant_blocked"), kinds.join(",")).toBe(true);
    await api.call("delete_session", { path: trial.path });
  }, 300_000);
});
