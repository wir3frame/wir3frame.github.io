// Tactical battles (TACTICAL-PLAN.md T1): building paths from a turn preview, the battle style a new game
// starts with, and the T1 checkpoint end to end: the Sunstone's watch-post goblins fought on the grid
// with the same Quick policy the grid screen's buttons use, including a save and restore mid-round;
// and the T4 checkpoint: every keyed encounter in the Sunstone fought on the grid, Gorrash included.
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { premadeParty, SIX } from "./premade-party";
import type { AnyCommand, BxApi, PlayerView } from "../src/engine/api";
import type { Adventure } from "../src/engine/bxapi";
import { unpack } from "../src/module/bxmod";
import { sendAsReferee } from "../src/module/runtime";
import { attackTargets, bestAttack, bounds, holdsBack, key, parseEdge, pathTo, quickCommand, quickPartyCommand, rearArc, rulesetFor, stepsTo, tacticalOf } from "../src/game/tactical";
import { beatsFor, runAll, sceneFrom, settle } from "../src/game/playback";
import { bootNodeEngine } from "./node-engine";
import { compileSetPiece, setBattlefieldCommand } from "../src/module/setpiece";
import { closeSetPieceCells } from "../src/module/setpiece-place";

describe("tactical helpers", () => {
  it("keeps the visible actor through damage and follows successive turns during playback", () => {
    const scene = sceneFrom({ bodies: [], combatants: [] } as never);
    const beats = beatsFor([
      { event_type: "combatant_moved", combatant_id: "hero", path: [[1, 1], [1, 2]] },
      { event_type: "attack_rolled", attacker_id: "hero", defender_id: "foe", total: 18, required: 12 },
      { event_type: "damage_dealt", attacker_id: "hero", target_id: "foe", amount: 3 },
      { event_type: "tactical_turn", combatant_id: "foe", code: "tactical.turn.started" },
      { event_type: "combatant_faced", combatant_id: "foe", facing: "west" },
      { event_type: "damage_dealt", attacker_id: "foe", target_id: "hero", amount: 2 },
    ] as never, scene);
    expect(beats.map(b => b.actor)).toEqual(["hero", "hero", "hero", "foe", "foe"]);
  });

  it("strikes with an enchanted weapon before a plain one, but still in melee before a shot", () => {
    const option = (weapon_id: string, kind: string) => ({ target_id: "m", weapon_id, ammunition_id: null, kind, range_band: null, back_stab: null });
    const best = (...attacks: unknown[]) => bestAttack({ attacks } as unknown as Parameters<typeof bestAttack>[0])?.weapon_id;
    expect(best(option("sword", "melee"), option("magic-item-0001", "melee"), option("torch", "melee"))).toBe("magic-item-0001");
    expect(best(option("magic-item-0001", "missile"), option("sword", "melee"))).toBe("sword");
  });

  it("builds a path back through each square's via, crossing an ally's square", () => {
    // From (0,0): east to (1,0), which an ally holds (pass through only), then to (2,0) and (2,1).
    const preview = {
      moves: [
        { square: [2, 0] as [number, number], via: [1, 0] as [number, number] },
        { square: [2, 1] as [number, number], via: [2, 0] as [number, number] },
        { square: [0, 1] as [number, number], via: [0, 0] as [number, number] },
      ],
      pass_through: [
        [
          [1, 0],
          [0, 0],
        ],
      ] as [[number, number], [number, number]][],
    } as Parameters<typeof pathTo>[0];
    expect(pathTo(preview, [0, 0], [2, 1])).toEqual([
      [0, 0],
      [1, 0],
      [2, 0],
      [2, 1],
    ]);
    expect(pathTo(preview, [0, 0], [0, 1])).toEqual([
      [0, 0],
      [0, 1],
    ]);
    // An ally's square can be crossed but not stopped on; an unoffered square has no path.
    expect(pathTo(preview, [0, 0], [1, 0])).toBeNull();
    expect(pathTo(preview, [0, 0], [5, 5])).toBeNull();
  });

  const at = (id: string, side: "party" | "monsters", square: [number, number], able = true) => ({ id, side, square, able });
  const field = (combatants: ReturnType<typeof at>[], blocked: [number, number][] = []) =>
    ({ combatants, blocked, walls: [], exits: [], bodies: [], seen: null, origin: [0, 0], width: 6, height: 6 }) as unknown as Parameters<typeof quickCommand>[0];
  const turn = (id: string, moves: [number, number][], from: [number, number], attacks: unknown[] = []) =>
    ({ character_id: id, magic: [], attacks, pass_through: [], moves: moves.map((square) => ({ square, via: from, hazards: [], cost: 2 })) }) as unknown as Parameters<typeof quickCommand>[1];

  it("keeps a Quick magic-user in position while a fighter advances, until nobody else can fight", () => {
    const party = [{ id: "mage", class_id: "magic_user" }, { id: "pc", class_id: "fighter" }];
    const p = turn("mage", [[1, 0]], [0, 0]);
    const both = field([at("mage", "party", [0, 0]), at("pc", "party", [0, 1]), at("foe", "monsters", [3, 0])]);
    expect(holdsBack(both, "mage", party)).toBe(true);
    expect(holdsBack(both, "pc", party)).toBe(false);
    expect(quickCommand(both, p, true)).toEqual({ command_type: "end_tactical_turn", character_id: "mage" });
    expect(quickCommand(both, p, false).command_type).toBe("move_combatant");
    expect(quickCommand(both, turn("mage", [[1, 0]], [0, 0], [{ kind: "melee", target_id: "foe", weapon_id: null }]), true)).toMatchObject({
      command_type: "take_tactical_action", action: { action: "attack" },
    });
    const alone = field([at("mage", "party", [0, 0]), at("pc", "party", [0, 1], false), at("foe", "monsters", [3, 0])]);
    expect(holdsBack(alone, "mage", party)).toBe(false);
  });

  it("has Quick walk round a pillar to a foe it touches only across the corner", () => {
    // The pillar at (1,0) stands between (0,0) and (1,1): the squares touch, but no blow gets round it.
    const t = field([at("pc", "party", [0, 0]), at("foe", "monsters", [1, 1])], [[1, 0]]);
    expect(stepsTo(t, [t.combatants[1]!]).get("0,0")).toBe(2);
    expect(quickCommand(t, turn("pc", [[0, 1]], [0, 0]))).toMatchObject({ command_type: "move_combatant", path: [[0, 0], [0, 1]] });
  });

  it("has Quick join the fight on one foe, and stand where the fewest foes can strike", () => {
    const foes = [at("a", "monsters", [2, 0]), at("b", "monsters", [2, 2])];
    const t = field([at("pc", "party", [1, 1]), at("ally", "party", [3, 3]), ...foes]);
    const strike = (target_id: string) => ({ kind: "melee", target_id, weapon_id: "sword" });
    expect(quickCommand(t, turn("pc", [], [1, 1], [strike("a"), strike("b")]))).toMatchObject({ action: { targets: ["b"] } });
    const far = field([at("pc", "party", [0, 1]), ...foes]);
    // (1,1) touches both foes, (1,0) only one.
    expect(quickCommand(far, turn("pc", [[1, 1], [1, 0]], [0, 1]))).toMatchObject({ path: [[0, 1], [1, 0]] });
  });

  it("reads edge keys", () => {
    expect(parseEdge("3,0:west")).toEqual({ square: [3, 0], side: "west" });
    expect(parseEdge("-1,12:south")).toEqual({ square: [-1, 12], side: "south" });
    expect(parseEdge("nonsense")).toBeNull();
  });

  it("starts every game with its battles on the grid, keeping the module's other rules", () => {
    expect(rulesetFor(null)).toEqual({ retainer_adventure_checks: false, combat_mode: "tactical", tactical_side_turns: "combatants" });
    expect(rulesetFor({ combat_mode: "tactical", tactical_side_turns: "phases" })).toEqual({ retainer_adventure_checks: false, combat_mode: "tactical", tactical_side_turns: "phases" });
    expect(rulesetFor({ combat_mode: "abstract", encumbrance: "basic" })).toEqual({ retainer_adventure_checks: false, combat_mode: "tactical", tactical_side_turns: "combatants", encumbrance: "basic" });
  });

  it("finds the squares behind a combatant, and every creature an attack can name", () => {
    expect(
      rearArc({ square: [5, 5], facing: "north" })
        .map(key)
        .sort(),
    ).toEqual(["4,6", "5,6", "6,6"]);
    expect(
      rearArc({ square: [5, 5], facing: "east" })
        .map(key)
        .sort(),
    ).toEqual(["4,4", "4,5", "4,6"]);
    expect(
      rearArc({ square: [5, 5], facing: "northeast" })
        .map(key)
        .sort(),
    ).toEqual(["4,5", "4,6", "5,6"]);
    const p = { attacks: [{ target_id: "a" }, { target_id: "b" }, { target_id: "a" }], body_attacks: [{ target_id: "c" }, { target_id: "b" }] } as never;
    expect(attackTargets(p)).toEqual(["a", "b", "c"]);
  });
});

const SUNSTONE = fileURLToPath(new URL("./fixtures/sunstone.bxmod.json", import.meta.url));

/** Install the Sunstone, start a game on its own ruleset, and walk north from the stair foot into the watch post. */
async function toWatchPost(api: BxApi, seed: number, names?: string[]) {
  const { adventure, bx } = unpack(readFileSync(SUNSTONE, "utf8"));
  expect(bx?.ruleset?.combat_mode).toBe("tactical");
  const info = await api.call("upload_adventure", { body: adventure as unknown as Record<string, unknown> });
  const character_ids = await premadeParty(api, names);
  const session = await api.call("create_session", { body: { adventure_id: info.id!, character_ids, seed, ruleset: rulesetFor(bx?.ruleset) } });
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

/** No member on the field can act: paralysed or held, every one. */
const helpless = (v: PlayerView) => tacticalOf(v)!.combatants.every((c) => c.side !== "party" || !c.able);

/** Quick for the whole party until the battle is over; returns how many commands that took. */
async function fight(api: BxApi, sid: string, view: PlayerView, send: (c: AnyCommand) => Promise<PlayerView>, stopAfter = Infinity) {
  let n = 0;
  while (tacticalOf(view) && n < stopAfter && !helpless(view)) {
    expect(n++).toBeLessThan(400);
    view = await send((await quickPartyCommand(api, sid, view))!);
  }
  return { view, n };
}

describe("a battle on the grid", () => {
  it("deploys six adventurers three across in two ranks on an open field", async () => {
    const { api } = await bootNodeEngine();
    const { sid, view } = await toWatchPost(api, 5, SIX);
    expect(view.party_columns).toBe(3);
    const field = compileSetPiece({ rows: [
      ".........", "....M....", ".........", ".........", ".........",
      ".........", ".........", "....@....", ".........",
    ] });
    const laid = await sendAsReferee(api, sid, setBattlefieldCommand(field));
    expect(laid.outcome.accepted).toBe(true);
    const battle = tacticalOf(await api.call("get_player_view", { path: { session_id: sid } }))!;
    const squares = battle.combatants.filter(c => c.side === "party").map(c => key(c.square)).sort();
    expect(squares).toEqual(["3,7", "3,8", "4,7", "4,8", "5,7", "5,8"]);
  }, 60000);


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

/** Step the party into a keyed area from outside it, or from one of its cells to another (past a door). */
async function stepInto(api: BxApi, sid: string, level: number, area: { cells: [number, number][] }) {
  const inside = new Set(area.cells.map((c) => key(c)));
  const D: [string, number, number][] = [
    ["north", 0, -1],
    ["south", 0, 1],
    ["east", 1, 0],
    ["west", -1, 0],
  ];
  const tries: [number[], string][] = [];
  for (const [x, y] of area.cells) for (const [dir, dx, dy] of D) if (!inside.has(key([x - dx, y - dy]))) tries.push([[x - dx, y - dy], dir]);
  for (const [x, y] of area.cells) for (const [dir, dx, dy] of D) if (inside.has(key([x + dx, y + dy]))) tries.push([[x, y], dir]);
  for (const [position, dir] of tries) {
    const placed = await sendAsReferee(api, sid, {
      command_type: "place_party",
      source: null,
      location: { kind: "dungeon", dungeon_id: "greymantle", level_number: level, position, facing: dir },
    } as unknown as AnyCommand);
    if (!placed.outcome.accepted) continue;
    const o = await api.call("send_command", { path: { session_id: sid }, query: { include: "view" }, body: { command_type: "move_party", direction: dir } as AnyCommand });
    if (o.accepted && o.view!.mode !== "exploring") return o.view!;
  }
  return null;
}

describe("the whole Sunstone on the grid", () => {
  it("fights every keyed encounter tactically to its end on the room's set piece, Gorrash included, and a save mid-round plays on", async () => {
    const { player: api } = await bootNodeEngine();
    const { adventure, bx } = unpack(readFileSync(SUNSTONE, "utf8"));
    // As the game installs it: each set piece's closed cells walled off.
    const info = await api.call("upload_adventure", { body: closeSetPieceCells(adventure, bx) as unknown as Record<string, unknown>, role: "referee" });
    const character_ids = await premadeParty(api);
    const levels = (adventure.payload as unknown as Adventure).dungeons[0]!.levels;
    const fought: string[] = [];
    const ends: Record<string, number> = {};
    for (const l of levels)
      for (const a of l.areas) {
        if (!a.encounter) continue;
        const session = await api.call("create_session", { body: { adventure_id: info.id!, character_ids, seed: 7, ruleset: rulesetFor(bx?.ruleset) }, role: "referee" });
        let sid = session.id;
        const send = async (body: AnyCommand) => {
          const o = await api.call("send_command", { path: { session_id: sid }, query: { include: "view" }, body });
          expect(o.accepted, `${a.id} ${body.command_type}: ${JSON.stringify(o.rejections)}`).toBe(true);
          const tt = tacticalOf(o.view!);
          if (tt) seenFoes = Math.max(seenFoes, tt.combatants.filter((c) => c.side === "monsters").length);
          return o.view!;
        };
        let seenFoes = 0;
        await send({ command_type: "enter_dungeon", dungeon_id: "greymantle" } as AnyCommand);
        // A fourth-level party: the quick party's first-level characters can die to a surprise round before the grid opens.
        for (const m of (await api.call("get_player_view", { path: { session_id: sid } })).party)
          for (const amount of [3000, 6000, 12000]) await sendAsReferee(api, sid, { command_type: "award_xp", source: null, character_id: m.id, amount } as AnyCommand);
        // And a torch lit (the quick party carries none): monsters in the dark aren't on the grid for the party to strike.
        const bearer = (await api.call("get_player_view", { path: { session_id: sid } })).party[0]!.id;
        for (const item_id of ["torch", "tinder_box"])
          await sendAsReferee(api, sid, { command_type: "grant_item", source: null, character_id: bearer, item_id, quantity: 1, spell_ids: [] } as AnyCommand);
        await send({ command_type: "light_source", character_id: bearer, item_id: "torch", until_lit: true } as AnyCommand);
        let view = await stepInto(api, sid, l.number, a);
        // As the game does (game/setpieces.ts): the room's set piece, laid out before the first round.
        const laid = await sendAsReferee(api, sid, setBattlefieldCommand(compileSetPiece(bx!.set_pieces![`greymantle:${l.number}:${a.id}`]!)));
        expect(laid.outcome.accepted, `${a.id}: the set piece is laid out`).toBe(true);
        view = await api.call("get_player_view", { path: { session_id: sid } });
        if (view?.mode === "encounter") view = await send({ command_type: "engage_battle" } as AnyCommand);
        expect(view?.mode, `${a.id} starts a battle on the grid`).toBe("tactical");
        if (a.id === "sanctum") {
          expect(view!.encounter?.groups.map((g) => g.label)).toContain("Gorrash the Chained");
          // Into the round, save; the restored game has the same round, and the battle goes on in it.
          view = (await fight(api, sid, view!, send, 2)).view;
          for (let i = 0; i < 20 && tacticalOf(view) && !tacticalOf(view)!.round_open; i++) view = (await fight(api, sid, view, send, 1)).view;
          expect(tacticalOf(view)?.round_open).toBe(true);
          const save = await api.call("save_session", { path: { session_id: sid }, body: { label: "mid-round" } });
          const restored = await api.call("restore_save", { path: { save_id: save.id }, body: {} });
          const again = await api.call("get_player_view", { path: { session_id: restored.id } });
          expect(again.encounter?.tactical).toEqual(view.encounter?.tactical);
          sid = restored.id;
          view = again;
        }
        const end = await fight(api, sid, view!, send);
        // A party paralysed to the last member (the carcass crawler) is helpless: the engine fights on, but no one can act.
        const how = tacticalOf(end.view) ? "helpless" : end.view.mode;
        expect(["exploring", "game_over", "helpless"], a.id).toContain(how);
        expect(seenFoes, `${a.id}: the foes stood on the grid`).toBeGreaterThan(0);
        fought.push(a.id);
        ends[how] = (ends[how] ?? 0) + 1;
      }
    expect(fought).toContain("sanctum");
    expect(fought.length).toBeGreaterThanOrEqual(20);
    // Fourth-level characters should win most of these.
    expect(ends.exploring ?? 0).toBeGreaterThan(fought.length / 2);
  }, 900_000);
});
