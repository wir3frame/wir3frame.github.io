// The Grey Stone set's wall looks, the door looks and the fixture library: every look and fixture
// lies inside its wall, random picks are stable and use every look, a module's choices validate, and
// a button on a wall shows only to a party facing it.
import { describe, expect, it } from "vitest";
import type { PlayerView } from "../src/engine/api";
import { EventRuntime } from "../src/module/runtime";
import { type Sidecar, validateSidecar } from "../src/module/sidecar";
import { DOOR_LOOKS, FIXTURES, GREY_STONE_LOOKS, WALL_LOOKS, doorLookOf, sideEdge, switchFlag, wallLookOf } from "../src/view3d/wall-looks";
import { GREY_STONE, WALLSETS, torchLight, wallsetForLevel } from "../src/view3d/wallset";

const inside = (u: number, v: number) => u >= -0.001 && u <= 1.001 && v >= -0.001 && v <= 1.001;

describe("wall looks", () => {
  it("gives Grey Stone eight looks, each laid out inside the wall", () => {
    expect(GREY_STONE_LOOKS).toHaveLength(8);
    expect(new Set(GREY_STONE_LOOKS.map((l) => l.id)).size).toBe(8);
    for (const look of GREY_STONE_LOOKS) {
      for (let seed = 1; seed < 60; seed++) {
        const blocks = look.layout(seed * 7919);
        expect(blocks.length, look.id).toBeGreaterThan(4);
        for (const b of blocks) {
          expect(inside(b.u0, b.v0) && inside(b.u1, b.v1), `${look.id} ${JSON.stringify(b)}`).toBe(true);
          for (const [u, v] of b.poly ?? []) expect(inside(u, v), `${look.id} poly`).toBe(true);
          expect(Number.isFinite(b.tone)).toBe(true);
        }
      }
    }
  });

  it("gives every wallset eight looks of its own, each laid out inside the wall", () => {
    expect(Object.keys(WALL_LOOKS).sort()).toEqual(WALLSETS.map((w) => w.id).sort());
    for (const [set, looks] of Object.entries(WALL_LOOKS)) {
      expect(looks.length, set).toBe(8);
      expect(new Set(looks.map((l) => l.id)).size, set).toBe(8);
      for (const look of looks) {
        for (let seed = 1; seed < 40; seed++) {
          const blocks = look.layout(seed * 104729);
          expect(blocks.length, `${set}/${look.id}`).toBeGreaterThan(2);
          for (const b of blocks) {
            expect(inside(b.u0, b.v0) && inside(b.u1, b.v1) && b.u0 <= b.u1 + 1e-9 && b.v0 <= b.v1 + 1e-9, `${set}/${look.id} ${JSON.stringify(b)}`).toBe(true);
            for (const [u, v] of b.poly ?? []) expect(inside(u, v), `${set}/${look.id} poly`).toBe(true);
            expect(Number.isFinite(b.tone), `${set}/${look.id} tone`).toBe(true);
          }
        }
      }
    }
  });

  it("no longer puts torches or niches on any wallset's walls at random", () => {
    expect(GREY_STONE.decor).toBeFalsy();
    for (const w of WALLSETS) expect(w.decor, w.id).toBeFalsy();
  });

  it("picks a look per wall at random but keeps it, uses every look, and honours a choice", () => {
    const seen = new Set<string>();
    for (let x = 0; x < 20; x++) for (let y = 0; y < 20; y++) seen.add(wallLookOf("grey-stone", "d:1", `${x},${y}:north`)!.id);
    expect(seen.size).toBe(8);
    expect(wallLookOf("grey-stone", "d:1", "3,4:west")!.id).toBe(wallLookOf("grey-stone", "d:1", "3,4:west")!.id);
    expect(wallLookOf("grey-stone", "d:1", "3,4:west", "rubble")!.id).toBe("rubble");
    // Another level lays its walls out differently.
    const a = [...Array(30).keys()].map((i) => wallLookOf("grey-stone", "d:1", `${i},0:north`)!.id).join();
    const b = [...Array(30).keys()].map((i) => wallLookOf("grey-stone", "d:2", `${i},0:north`)!.id).join();
    expect(a).not.toBe(b);
    // Every wallset picks among its own looks; a look another set has can't be chosen.
    const red = new Set<string>();
    for (let x = 0; x < 20; x++) for (let y = 0; y < 20; y++) red.add(wallLookOf("red-dungeon", "d:1", `${x},${y}:north`)!.id);
    expect(red.size).toBe(8);
    expect(wallLookOf("red-dungeon", "d:1", "3,4:west", "rubble")!.id).not.toBe("rubble");
    expect(wallLookOf("unknown-set", "d:1", "0,0:north")).toBeNull();
  });

  it("picks door looks the same way", () => {
    expect(DOOR_LOOKS.length).toBeGreaterThanOrEqual(6);
    const seen = new Set<string>();
    for (let i = 0; i < 200; i++) seen.add(doorLookOf("d:1", `${i},2:west`).id);
    expect(seen.size).toBe(DOOR_LOOKS.length);
    expect(doorLookOf("d:1", "1,2:west", "iron").id).toBe("iron");
  });

  it("lays every fixture out inside the wall", () => {
    expect(FIXTURES.map((f) => f.id)).toEqual(expect.arrayContaining(["alcove", "sconce", "lever", "button", "plaque", "chains", "grate"]));
    for (const f of FIXTURES) for (const p of [...f.parts, ...(f.on ?? [])]) for (const [u, v] of p.poly) expect(inside(u, v), f.id).toBe(true);
  });

  it("draws a switch on or off, from the flag the editor's switch keeps", () => {
    expect(switchFlag("d", 1, "2,3:east")).toBe("switch.d.1.2_3_east");
    const lever = FIXTURES.find((f) => f.id === "lever")!;
    // Off, the knob is above the pivot; on, below it.
    const knob = (parts: typeof lever.parts) => parts.at(-1)!.poly.reduce((a, p) => a + p[1], 0) / parts.at(-1)!.poly.length;
    expect(knob(lever.parts)).toBeGreaterThan(0.6);
    expect(knob(lever.on!)).toBeLessThan(0.36);
    expect(FIXTURES.find((f) => f.id === "button")!.on).toBeTruthy();
  });

  it("lights with a steady torch: no flicker over time", () => {
    for (const d of [0, 1, 3]) expect(torchLight(d, 0)).toBe(torchLight(d, 12345));
  });

  it("finds a wall side's edge and which way it faces", () => {
    expect(sideEdge(2, 3, "north")).toEqual({ key: "2,3:north", facing: 1 });
    expect(sideEdge(2, 3, "south")).toEqual({ key: "2,4:north", facing: -1 });
    expect(sideEdge(2, 3, "west")).toEqual({ key: "2,3:west", facing: 1 });
    expect(sideEdge(2, 3, "east")).toEqual({ key: "3,3:west", facing: -1 });
  });

  it("chooses a level's wallset as the game does", () => {
    expect(wallsetForLevel("dark", 1).id).toBe("grey-stone");
    expect(wallsetForLevel("dark", 5).id).toBe("grey-stone");
    expect(wallsetForLevel("dark", 2).id).toBe("red-dungeon");
    expect(wallsetForLevel("open_sky", 1).id).toBe("forest");
    expect(wallsetForLevel("dark", 2, "ice").id).toBe("ice");
  });
});

describe("a module's wall dressing", () => {
  const head = { kind: "bx-sidecar", schema_version: 1, adventure: "Test" } as const;

  it("validates looks, fixtures and wall buttons", () => {
    const good: Sidecar = {
      ...head,
      levels: { "d:1": { wallset: "grey-stone", walls: { "1,0:north": "stained" }, doors: { "2,1:west": "iron" }, fixtures: { "1,0:north": "lever" } } },
      events: [{ id: "lever", trigger: { on: "action", label: "Pull the lever", where: { dungeon: "d", level: 1, wall: "1,0:north" } }, repeatable: true, steps: [{ do: "flag", key: "lever", value: true }] }],
    };
    expect(validateSidecar(good, null).filter((i) => i.level === "error")).toEqual([]);
    const bad = validateSidecar(
      {
        ...head,
        levels: { "d:1": { walls: { "1,0:north": "marble", "1,0:east": "ashlar" }, doors: { "2,1:west": "glass" }, fixtures: { "1,0:up": "lever", "2,0:south": "throne" } } },
        events: [{ id: "e", trigger: { on: "action", label: "Pull", where: { dungeon: "d", level: 1, wall: "1,0" } }, steps: [] }],
      },
      null,
    );
    const paths = bad.filter((i) => i.level === "error").map((i) => i.path);
    expect(paths).toEqual(
      expect.arrayContaining([
        "levels.d:1.walls.1,0:north",
        "levels.d:1.walls.1,0:east",
        "levels.d:1.doors.2,1:west",
        "levels.d:1.fixtures.1,0:up",
        "levels.d:1.fixtures.2,0:south",
        "events[0].trigger.where.wall",
      ]),
    );
  });

  it("shows a wall's button only to a party in that cell facing that wall", () => {
    const sidecar: Sidecar = {
      ...head,
      events: [{ id: "stash", trigger: { on: "action", label: "Search the alcove", where: { dungeon: "d", level: 1, wall: "2,3:east" } }, steps: [] }],
    };
    let facing = "east";
    let position: [number, number] = [2, 3];
    const view = () => ({ mode: "exploring", location: { kind: "dungeon", dungeon_id: "d", level_number: 1, position, facing }, explored: [] }) as unknown as PlayerView;
    const rt = new EventRuntime({ api: null as never, sessionId: () => "s", view, referee: async () => null, say: () => {} }, sidecar, null as never);
    expect(rt.actions().map((a) => a.label)).toEqual(["Search the alcove"]);
    facing = "north";
    expect(rt.actions()).toEqual([]);
    facing = "east";
    position = [3, 3];
    expect(rt.actions()).toEqual([]);
  });
});
