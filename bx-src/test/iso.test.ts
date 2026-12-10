// The isometric renderer's geometry (TACTICAL-PLAN.md T2): turning the view, picking a square from a
// point on screen, and the ground built from a level and from a battle's view.
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import type { TacticalView } from "../src/engine/api";
import type { LevelSpec } from "../src/engine/bxapi";
import { fieldFromLevel, fieldFromTactical, worstCaseField } from "../src/iso/fields";
import { project, rotSquare, turnEdge, unproject } from "../src/iso/iso";
import { unpack } from "../src/module/bxmod";

describe("turning and picking", () => {
  it("turns a square a quarter at a time, back to where it started after four", () => {
    expect(rotSquare([0, 0], 1)).toEqual([-1, 0]);
    expect(rotSquare([3, 1], 1)).toEqual([-2, 3]);
    for (const s of [[0, 0], [5, -2], [17, 40]] as const) expect(rotSquare(rotSquare(s, 3), 1)).toEqual([s[0], s[1]]);
  });

  it("picks the square under a point, at every turn of the view", () => {
    for (let q = 0; q < 4; q++)
      for (const s of [[0, 0], [3, 7], [-4, 2], [63, 127]] as const) {
        const [x, y] = rotSquare(s, q);
        // The centre of the square and points near its corners all pick it.
        for (const [dx, dy] of [[0.5, 0.5], [0.1, 0.1], [0.9, 0.1], [0.1, 0.9], [0.9, 0.9]]) {
          const [sx, sy] = project(x + dx!, y + dy!);
          expect(unproject(sx, sy, q)).toEqual([s[0], s[1]]);
        }
      }
  });

  it("names a shared edge the same from either square", () => {
    for (let q = 0; q < 4; q++) {
      expect(turnEdge([2, 3], "south", q)).toEqual(turnEdge([2, 4], "north", q));
      expect(turnEdge([2, 3], "east", q)).toEqual(turnEdge([3, 3], "west", q));
    }
  });
});

describe("the ground", () => {
  const { adventure } = unpack(readFileSync(fileURLToPath(new URL("../src/game/adventures/sunstone.bxmod.json", import.meta.url)), "utf8"));
  const levels = (adventure.payload as unknown as { dungeons: { levels: LevelSpec[] }[] }).dungeons[0]!.levels;

  it("draws every Sunstone level as squares, with walls only round its floor", () => {
    for (const l of levels) {
      const f = fieldFromLevel(l);
      const floor = new Set(f.floor.map(([x, y]) => `${x},${y}`));
      expect(f.floor.length % 4).toBe(0);
      expect(floor.size).toBe(f.floor.length);
      for (const w of [...f.walls!, ...f.doors!]) expect(floor.has(`${w.square[0]},${w.square[1]}`)).toBe(true);
      expect(f.doors!.length).toBeGreaterThan(0);
      // An open edge between two floor cells has no wall on it.
      const open = Object.entries(l.edges).find(([, e]) => e?.kind === "open")!;
      const [, cx, cy, dir] = /^(\d+),(\d+):(north|west)$/.exec(open[0])!;
      const sq: [number, number] = [Number(cx) * 2, Number(cy) * 2];
      expect(f.walls!.some((w) => w.square[0] === sq[0] && w.square[1] === sq[1] && w.side === dir)).toBe(false);
    }
  });

  it("draws a battle's ground from its view, with the squares everyone stands on", () => {
    const t = {
      seen: [[0, 0], [1, 0], [0, 1], [1, 1]],
      width: null, height: null, origin: null,
      blocked: [[1, 1]],
      walls: ["0,0:north", "1,0:east"],
      exits: ["0,1:west"],
      doors: [{ squares: [[0, 1]], sides: ["south"], open: false }],
      effects: [{ effect_id: "fx-1", kind: "web", squares: [[0, 0]] }],
      combatants: [{ id: "monster-0001", group_id: "group-0001", square: [3, 0], facing: "west", side: "monsters", able: true, turn_over: false }],
      bodies: [],
    } as unknown as TacticalView;
    const f = fieldFromTactical(t);
    expect(f.floor.map(([x, y]) => `${x},${y}`).sort()).toEqual(["0,0", "0,1", "1,0", "3,0"]);
    expect(f.walls).toEqual([{ square: [0, 0], side: "north" }, { square: [1, 0], side: "east" }]);
    expect(f.doors).toEqual([{ square: [0, 1], side: "south", open: false }]);
    expect(f.exits).toEqual([{ square: [0, 1], side: "west" }]);
  });

  it("makes a worst case of 128 × 128 squares", () => {
    const f = worstCaseField();
    expect(f.floor.length + f.blocked!.length).toBe(128 * 128);
  });
});
