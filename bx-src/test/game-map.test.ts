// The game's pure helpers: the party's map as the 3D view sees it, door lore, and wording.
import { describe, expect, it } from "vitest";
import type { AnyCommand, CommandOutcome, ExploredLevelView } from "../src/engine/api";
import { type LoreBook, doorRef, learnDoors, levelFromView } from "../src/game/map";
import { named, reason } from "../src/game/words";
import { levelFaces } from "../src/view3d/map";

const edge = (kind: string, door: Partial<{ open: boolean; held: boolean }> = {}) => ({
  kind,
  door_open: kind === "door" ? !!door.open : null,
  door_wedged: kind === "door" ? false : null,
  door_held: kind === "door" ? !!door.held : null,
  door_wizard_locked: kind === "door" ? false : null,
  trap_state: null,
  listen_rejections: {},
  pick_lock_rejections: {},
});

const explored = {
  dungeon_id: "chapel",
  level_number: 1,
  name: "",
  description: "",
  cells: [
    [0, 0],
    [0, 1],
  ],
  edges: {
    "0,0:north": edge("wall"),
    "0,0:west": edge("wall"),
    "1,0:west": edge("door"),
    "0,1:north": edge("open"),
    "1,1:west": edge("door", { open: true }),
  },
  areas: [],
  features: [],
  transitions: [],
  entrance: [0, 0],
  light: "dark",
} as unknown as ExploredLevelView;

describe("levelFromView", () => {
  it("draws only the edges the party knows", () => {
    const level = levelFromView(explored);
    expect(level.known).toEqual(new Set(["0,0", "0,1"]));
    const faces = levelFaces(level);
    expect(faces.map((f) => `${f.key}:${f.kind}`).sort()).toEqual(["0,0:north:wall", "0,0:west:wall", "1,0:west:door", "1,1:west:door"]);
    expect(faces.find((f) => f.key === "1,1:west")?.look?.open).toBe(true);
  });

  it("arches only where two rooms meet, not across a room's unwalked cells", () => {
    const view = (areas: { id: string; cells: [number, number][] }[]) =>
      ({ ...explored, cells: [[0, 0], [1, 0], [2, 0]], edges: { "1,0:west": edge("open"), "2,0:west": edge("open") }, areas }) as unknown as ExploredLevelView;
    // A room walked only at its first cell: the open edge to its unwalked cell stays open.
    expect([...levelFromView(view([{ id: "hall", cells: [[0, 0]] }])).arches!]).toEqual([]);
    expect([...levelFromView(view([{ id: "hall", cells: [[0, 0], [1, 0]] }])).arches!]).toEqual([]);
    // Two walked rooms meeting: an arch.
    expect([...levelFromView(view([{ id: "hall", cells: [[0, 0]] }, { id: "vault", cells: [[1, 0]] }])).arches!]).toEqual(["1,0:west"]);
  });

  it("marks doors the party found stuck or locked", () => {
    const lore: LoreBook = { [doorRef("chapel", 1, 0, 0, "east")]: { locked: true } };
    const level = levelFromView(explored, lore);
    expect(level.edges["1,0:west"]?.look).toMatchObject({ locked: true, open: false });
  });
});

describe("learnDoors", () => {
  const before = { dungeon: "chapel", level: 1, x: 0, y: 2, facing: "south" as const };
  const outcome = (o: Partial<CommandOutcome>) => ({ accepted: true, rejections: [], events: [], messages: [], ...o }) as unknown as CommandOutcome;

  it("learns a stuck door from a refused open, and forgets it when forced", () => {
    const lore: LoreBook = {};
    const open = { command_type: "open_door", direction: "east" } as AnyCommand;
    learnDoors(lore, before, open, outcome({ accepted: false, rejections: [{ code: "exploration.door.stuck", params: {} }] }));
    expect(lore["chapel:1:1,2:west"]).toEqual({ stuck: true });
    const force = { command_type: "force_door", direction: "east", character_id: "character-0001" } as AnyCommand;
    learnDoors(lore, before, force, outcome({ events: [{ event_type: "door", code: "exploration.door.forced", x: 0, y: 2, direction: "east", dungeon_id: null, level_number: null }] as never }));
    expect(lore["chapel:1:1,2:west"]).toEqual({ stuck: false, locked: false });
  });
});

describe("words", () => {
  it("puts names in for session ids", () => {
    const names = new Map([["character-0001", "Brenna"]]);
    expect(named("character-0001 lights a torch.", names)).toBe("Brenna lights a torch.");
    expect(named("character-0001 is owed 64285 cp, and a retainer 50 cp.", names)).toBe("Brenna is owed 642 gp 8 sp 5 cp, and a hireling 5 sp.");
    expect(named("The 3 giant rats (group-0001) are now 5' away.", names)).toBe("The 3 giant rats are now 5' away.");
    expect(named("monster-0001 (giant_rat) is slain.", new Map([["monster-0001", "giant rat 1"]]))).toBe("Giant rat 1 is slain.");
    expect(named("The goblin monster-0003 stands at (14, 14), facing south.", new Map([["monster-0003", "goblin 3"]]))).toBe("The goblin 3 stands at (14, 14), facing south.");
    expect(named("The giant rat monster-0002 attacks.", new Map([["monster-0002", "giant rat"]]))).toBe("The giant rat attacks.");
    // A named foe: its label is its name, which has a "the" of its own.
    const gorrash = new Map([["monster-0007", "Gorrash the Chained"]]);
    expect(named("The Gorrash the Chained monster-0007 stands at (9, 4), facing south.", gorrash)).toBe("Gorrash the Chained stands at (9, 4), facing south.");
    expect(named("Sela attacks the Gorrash the Chained monster-0007.", gorrash)).toBe("Sela attacks Gorrash the Chained.");
    expect(named("The Gorrash the Chained monster-0007 is done for the round.", gorrash)).toBe("Gorrash the Chained is done for the round.");
    // Words before the label aren't taken for it.
    expect(named("The party sees the goblin monster-0003.", new Map([["monster-0003", "goblin 3"]]))).toBe("The party sees the goblin 3.");
    expect(named("character-0001 searches (secret_doors) and finds nothing.", names)).toBe("Brenna searches for secret doors and finds nothing.");
    expect(named("character-0001 searches (secret_doors) and finds: secret_door:east.", names)).toBe(
      "Brenna searches for secret doors and finds a secret door to the east.",
    );
  });
  it("writes refusals out, with a fallback for codes it doesn't know", () => {
    expect(reason({ code: "exploration.lock.not_a_thief", params: {} })).toBe("Only a thief can pick a lock.");
    expect(reason({ code: "exploration.something.odd_thing", params: {} })).toBe("Odd thing.");
  });

  it("reads parameters as they come, not capitalized", () => {
    expect(reason({ code: "town.healing.no_effect", params: { item: "cure_disease", reason: "not_diseased" } })).toBe("Not diseased.");
    expect(reason({ code: "creation.adjustment.below_floor", params: { ability: "int", score: 6, amount: 2 } })).toBe("Intelligence can't go below 9.");
    expect(reason({ code: "items.purchase.insufficient_funds", params: { cost_gp: 60 } })).toBe("Not enough money: it costs 60 gp.");
  });

  it("rewords the temple's casting", () => {
    const names = new Map([["character-0001", "Aelin"]]);
    expect(named("Town-cleric casts cure_light_wounds [Heal a living subject] at character-0001.", names)).toBe(
      "Town-cleric casts cure light wounds (heal a living subject) at Aelin.",
    );
  });

  it("words battle refusals and the round's log", () => {
    expect(reason({ code: "battle.declaration.not_in_front_rank", params: {} })).toBe("Not in the front rank: close in first, or use a missile.");
    expect(reason({ code: "magic.cast.target_count", params: { expected: 1 } })).toBe("Choose 1 target.");
    expect(reason({ code: "magic.cast.target_count", params: { expected: 3 } })).toBe("Choose 3 targets.");
    const names = new Map([["character-0004", "Mira"], ["npc-0001", "adventurer 1"]]);
    expect(named("character-0004 begins casting magic_missile.", names)).toBe("Mira begins casting magic missile.");
    expect(named("npc-0001 misses character-0004.", names)).toBe("Adventurer 1 misses Mira.");
  });
});
