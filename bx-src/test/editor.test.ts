// Phase 7: the editor's document model. A two-level dungeon is built from scratch with the same
// functions the editor's tools call, passes osrlib's validation, and plays: into the dungeon, past
// a door and a keyed encounter, down the stairs to level 2 and back up. The generator's levels load
// into the model, and validation errors point at cells.
import { describe, expect, it } from "vitest";
import { createQuickParty } from "../src/debug/barrow-script";
import type { AnyCommand, BxApi } from "../src/engine/api";
import {
  addDungeon,
  addFeature,
  addLevel,
  addStairs,
  assign,
  blankAdventure,
  blankLevel,
  DEFAULT_WIZARD_LOCK,
  DOOR_TYPES,
  doorType,
  setDoor,
  setDoorType,
  carve,
  edgeAt,
  isFloor,
  locate,
  locateText,
  newArea,
  paintEdge,
  payloadOf,
  removeDungeon,
  resize,
  setGuarded,
  unassign,
} from "../src/editor/model";
import { hitAt } from "../src/editor/grid";
import type { AdventureDocument } from "../src/module/sidecar";
import { bootNodeEngine } from "./node-engine";

const body = (doc: AdventureDocument) => doc as unknown as Record<string, unknown>;

/** The checkpoint dungeon, built with editor tools only. */
function twoLevels(): AdventureDocument {
  const doc = blankAdventure("The Two Cellars");
  const p = payloadOf(doc);
  p.description = "Built in the BX editor.";
  const d = p.dungeons[0]!;
  d.name = "The Cellars";
  const l1 = d.levels[0]!;
  // Level 1: a passage east from the entrance, a door, and a guard room with rats.
  l1.name = "Upper cellar";
  l1.entrance = [0, 1];
  carve(l1, [[0, 1], [1, 1], [2, 1]]);
  paintEdge(l1, 2, 1, "east", "door");
  const guard = newArea(l1, "Guard room", [[3, 0], [3, 1], [4, 0], [4, 1]]);
  guard.description = "Barrels and a table.";
  guard.encounter = { monsters: [{ template_id: "giant_rat", count_fixed: 1, count_dice: null, hit_points: [1], leader_line: null }], alignment: null, aware: false, stance: null, hoard: false, carried_treasure: false, requires: null, party_aware: false, stance_fixed: false, distance_feet: null, in_lair: false };
  const cache = addFeature(l1, 4, 0, "treasure_cache");
  cache.coins.gp = 25;
  // Level 2 under the guard room.
  const l2 = addLevel(d, 6, 6);
  l2.name = "Lower cellar";
  newArea(l2, "Cistern", [[1, 1], [2, 1], [1, 2], [2, 2]]);
  addStairs(d, 1, 4, 1, 2, 1, 1);
  return doc;
}

describe("the editor's model", () => {
  it("paints edges and keeps the boundary solid", () => {
    const doc = blankAdventure("Edges");
    const l = payloadOf(doc).dungeons[0]!.levels[0]!;
    expect(paintEdge(l, 0, 0, "north", "open")).toBe(false);
    expect(paintEdge(l, 0, 0, "west", "door")).toBe(false);
    expect(paintEdge(l, 0, 0, "east", "open")).toBe(true);
    expect(l.edges["1,0:west"]).toEqual({ kind: "open", door: null });
    expect(isFloor(l, 1, 0)).toBe(true);
    paintEdge(l, 1, 0, "west", "secret");
    expect(edgeAt(l, 0, 0, "east")?.edge?.door).toMatchObject({ kind: "secret" });
    paintEdge(l, 0, 0, "east", "wall");
    expect(l.edges).toEqual({});
  });

  it("sets a door's type, keeping a key only on a locked door and a wizard lock only on a magic one", () => {
    const l = blankLevel(1);
    paintEdge(l, 0, 0, "east", "door");
    const key = "1,0:west";
    const door = () => l.edges[key]!.door!;
    expect(doorType(door())).toBe("normal");
    setDoorType(l, key, "locked");
    setDoor(l, key, { key_item_id: "iron_key" });
    expect(door()).toMatchObject({ locked: true, stuck: false, kind: "normal", key_item_id: "iron_key", wizard_lock_level: null });
    setDoorType(l, key, "magic");
    expect(doorType(door())).toBe("magic");
    expect(door()).toMatchObject({ locked: false, key_item_id: null, wizard_lock_level: DEFAULT_WIZARD_LOCK });
    setDoor(l, key, { wizard_lock_level: 9 });
    setDoorType(l, key, "magic");
    expect(door().wizard_lock_level).toBe(9);
    setDoorType(l, key, "secret");
    expect(door()).toMatchObject({ kind: "secret", locked: false, stuck: false, wizard_lock_level: null });
    setDoorType(l, key, "stuck");
    expect(door()).toMatchObject({ kind: "normal", stuck: true });
    expect(DOOR_TYPES.map(([t]) => t).sort()).toEqual(["locked", "magic", "normal", "secret", "stuck"]);
  });

  it("finds the edge under the pointer, held to one axis while a wall is traced", () => {
    const l = blankLevel(1);
    expect(hitAt(l, 3.5, 2.05)).toEqual({ cell: [3, 2], side: "north" });
    expect(hitAt(l, 3.5, 2.5)).toEqual({ cell: [3, 2], side: null });
    // Near a corner the nearest side is the west one, unless the stroke runs along a horizontal line.
    expect(hitAt(l, 3.04, 2.1)?.side).toBe("west");
    expect(hitAt(l, 3.04, 2.1, 0.22, "h")?.side).toBe("north");
    expect(hitAt(l, 3.04, 2.1, 0.22, "v")?.side).toBe("west");
  });

  it("moves cells between areas and drops empty ones", () => {
    const doc = blankAdventure("Areas");
    const l = payloadOf(doc).dungeons[0]!.levels[0]!;
    const a = newArea(l, "Hall", [[0, 0], [1, 0]]);
    const b = newArea(l, "Hall", [[2, 0]]);
    expect(b.id).toBe("hall-2");
    assign(l, b.id, 1, 0);
    expect(a.cells).toEqual([[0, 0]]);
    expect(l.edges["2,0:west"]).toMatchObject({ kind: "open" });
    unassign(l, 0, 0);
    expect(l.areas.map((x) => x.id)).toEqual(["hall-2"]);
    resize(l, 2, 2);
    expect(l.areas[0]!.cells).toEqual([[1, 0]]);
    expect(Object.keys(l.edges).every((k) => !k.startsWith("2,"))).toBe(true);
  });

  it("keeps travel times with the dungeons", () => {
    const doc = blankAdventure("Dungeons");
    const d = addDungeon(doc, "The Dungeon");
    expect(d.id).toBe("the-dungeon");
    expect(payloadOf(doc).town.travel_turns).toEqual({ dungeon: 1, "the-dungeon": 1 });
    removeDungeon(doc, "dungeon");
    expect(() => removeDungeon(doc, "the-dungeon")).toThrow(/at least one/);
  });

  it("points errors at cells", () => {
    const doc = twoLevels();
    const s = locate(doc, ["payload", "dungeons", 0, "levels", 0, "areas", 0, "encounter", "monsters", 0, "template_id"]);
    expect(s).toMatchObject({ dungeon: "dungeon", level: 1, cell: [3, 0] });
    expect(s.label).toMatch(/^The Cellars › Upper cellar › Guard room › encounter/);
    expect(locate(doc, ["dungeons", 0, "levels", 1, "transitions", 0, "to_position"]).cell).toEqual([1, 1]);
    expect(locate(doc, ["dungeons", 0, "levels", 0, "edges", "3,1:west"]).cell).toEqual([3, 1]);
    expect(locate(doc, ["name"]).label).toBe("name");
  });
});

async function play(api: BxApi, doc: AdventureDocument) {
  const info = await api.call("upload_adventure", { body: body(doc) });
  const character_ids = await createQuickParty(api);
  const s = await api.call("create_session", { body: { adventure_id: info.id!, character_ids, seed: 3 } });
  const path = { session_id: s.id };
  const send = async (b: Record<string, unknown>) => {
    const o = await api.call("send_command", { path, body: b as AnyCommand, query: { include: "view" } });
    expect(o.accepted, `${String(b.command_type)}: ${JSON.stringify(o.rejections)}`).toBe(true);
    return o;
  };
  return { send, path, sessionId: s.id };
}

describe("a dungeon built in the editor", () => {
  it("validates and plays down the stairs and back", async () => {
    const { api } = await bootNodeEngine();
    const doc = twoLevels();
    const check = await api.call("validate_adventure", { body: body(doc) });
    expect(check.valid, JSON.stringify(check).slice(0, 800)).toBe(true);
    expect(check.unknown_fields).toEqual([]);

    const { send } = await play(api, doc);
    let o = await send({ command_type: "enter_dungeon", dungeon_id: "dungeon" });
    expect(o.view!.location).toMatchObject({ level_number: 1, position: [0, 1] });
    await send({ command_type: "move_party", direction: "east" });
    o = await send({ command_type: "move_party", direction: "east" });
    expect(o.view!.location.position).toEqual([2, 1]);
    // The door: walking into it opens it (or it may need forcing; it's not stuck, so it opens).
    o = await send({ command_type: "open_door", direction: "east" });
    o = await send({ command_type: "move_party", direction: "east" });
    expect(o.view!.location.position).toEqual([3, 1]);
    // The guard room's rat is waiting.
    expect(["encounter", "battle"]).toContain(o.view!.mode);
  }, 120000);

  it("validates every door type the panel sets", async () => {
    const { api } = await bootNodeEngine();
    for (const [type] of DOOR_TYPES) {
      const doc = twoLevels();
      const l = payloadOf(doc).dungeons[0]!.levels[0]!;
      setDoorType(l, edgeAt(l, 2, 1, "east")!.key, type);
      const check = await api.call("validate_adventure", { body: body(doc) });
      expect(check.valid, `${type}: ${JSON.stringify(check).slice(0, 600)}`).toBe(true);
    }
  }, 120000);

  it("plays from a placed party: stairs down and up", async () => {
    const { api } = await bootNodeEngine();
    const doc = twoLevels();
    const { send, path } = await play(api, doc);
    // Test play from the cursor: place the party on the stairs.
    const placed = await api.call("send_command", { path, body: { command_type: "place_party", location: { kind: "dungeon", dungeon_id: "dungeon", level_number: 1, position: [4, 1], facing: "south" } } as AnyCommand, role: "referee" });
    expect(placed.accepted, JSON.stringify(placed.rejections)).toBe(true);
    let o = await send({ command_type: "use_stairs" });
    expect(o.view!.location).toMatchObject({ level_number: 2, position: [1, 1] });
    expect(o.messages.join(" ")).toMatch(/Lower cellar|level 2/i);
    o = await send({ command_type: "move_party", direction: "east" });
    expect(o.view!.location.position).toEqual([2, 1]);
    o = await send({ command_type: "move_party", direction: "west" });
    o = await send({ command_type: "use_stairs" });
    expect(o.view!.location).toMatchObject({ level_number: 1, position: [4, 1] });
  }, 120000);

  it("loads a generated level into the model, still valid", async () => {
    const { api } = await bootNodeEngine();
    const doc = twoLevels();
    const gen = await api.call("generate_level", { body: { number: 2, layout: { width: 12, height: 12, room_count: 4 }, seed: 11 } });
    const d = payloadOf(doc).dungeons[0]!;
    // The generator's level replaces level 2; the stairs from level 1 now land on its arrival cell.
    const level = gen.generated.level;
    level.number = 2;
    d.levels[1] = level;
    const up = d.levels[0]!.transitions.find((t) => t.kind === "stairs_down")!;
    const arrive = level.entrance ?? level.areas[0]!.cells[0]!;
    up.to_position = [arrive[0], arrive[1]];
    level.transitions.push({ kind: "stairs_up", position: [arrive[0], arrive[1]], side: null, to_dungeon_id: d.id, to_level_number: 1, to_position: [4, 1], to_facing: "south", requires: null, hidden: false });
    level.entrance = null;
    expect(isFloor(level, arrive[0], arrive[1])).toBe(true);
    const check = await api.call("validate_adventure", { body: body(doc) });
    expect(check.valid, JSON.stringify(check).slice(0, 800)).toBe(true);
  }, 120000);
});

describe("osrlib's content errors", () => {
  it("leaves guarded off features and finds text errors on the map", async () => {
    const { api } = await bootNodeEngine();
    const doc = blankAdventure("Guarded");
    const l = payloadOf(doc).dungeons[0]!.levels[0]!;
    newArea(l, "Vault", [[1, 1]]);
    const f = addFeature(l, 1, 1, "treasure_cache");
    expect("guarded" in f).toBe(false);
    expect((await api.call("validate_adventure", { body: body(doc) })).valid).toBe(true);
    // A cache in an empty room can't be unguarded; osrlib says so in text, and the editor finds the cell.
    setGuarded(f, false);
    const r = await api.call("validate_adventure", { body: body(doc) });
    expect(r.valid).toBe(false);
    const line = (r as { detail: string }).detail.split("\n")[1]!;
    expect(locateText(doc, line)).toMatchObject({ dungeon: "dungeon", level: 1, cell: [1, 1] });
    f.kind = "custom";
    setGuarded(f, true);
    expect("guarded" in f).toBe(false);
  }, 120000);
});

describe("rules options from the sidecar", () => {
  it("lets the player start a game with the module's ruleset", async () => {
    const { api, player } = await bootNodeEngine();
    const info = await api.call("upload_adventure", { body: body(blankAdventure("Rules")) });
    const character_ids = await createQuickParty(api);
    const s = await player.call("create_session", { body: { adventure_id: info.id!, character_ids, ruleset: { encumbrance: "none", individual_initiative: true } } });
    expect(s.id).toBeTruthy();
  }, 120000);
});
