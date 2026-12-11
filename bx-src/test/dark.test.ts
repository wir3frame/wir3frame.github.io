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
  });

  it("walks a member into unseen ground in a dark battle", async () => {
    const { player: api } = await bootNodeEngine();
    const info = await api.call("upload_adventure", { body: buildProving().doc as never, role: "referee" });
    const trial = await startTrial(api, info.id!, await provingParty(api), 3, true);
    let t = tacticalOf(await trial.enter("fire-hall"))!;
    expect(t.seen, "the party sees only part of the field").not.toBeNull();
    if (!t.round_open) t = tacticalOf((await trial.send({ command_type: "declare_tactical_round", declarations: [] })).view!)!;
    const who = t.acting[0]!;
    const me = t.combatants.find((c) => c.id === who)!;
    const p = await api.call("preview_tactical_turn", { path: { session_id: trial.sid, character_id: who } });
    const seen = new Set(t.seen!.map((q) => key(q)));
    // Somewhere unseen, a few squares off, that a path reaches.
    let walk = null;
    for (let r = 2; r <= 4 && !walk; r++)
      for (const [dx, dy] of [
        [0, 1],
        [0, -1],
        [1, 0],
        [-1, 0],
        [1, 1],
        [-1, 1],
      ]) {
        const to: [number, number] = [me.square[0] + dx! * r, me.square[1] + dy! * r];
        if (seen.has(key(to))) continue;
        walk = darkPath(t, p, me.square, to);
        if (walk) break;
      }
    expect(walk, "a path into the dark").not.toBeNull();
    const out = await trial.send({ command_type: "move_combatant", character_id: who, path: walk!.path });
    const kinds = out.events.map((e) => e.event_type);
    expect(kinds.includes("combatant_moved") || kinds.includes("combatant_blocked"), kinds.join(",")).toBe(true);
    await api.call("delete_session", { path: trial.path });
  }, 300_000);
});
