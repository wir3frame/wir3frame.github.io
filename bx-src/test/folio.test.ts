import { describe, it, expect } from "vitest";
import { setting } from "../src/art/settings";
import { townScene } from "../src/art/backdrops";
import { roomShell } from "../src/iso/room";
import { turnEdge, wallSlice } from "../src/iso/iso";
import { GREY_STONE } from "../src/view3d/wallset";
import { compileSetPiece } from "../src/module/setpiece";
import { placeSetPiece } from "../src/module/setpiece-place";
import { readFileSync } from "node:fs";

describe("Folio illustrations", () => {
  it("changes scenery geometry, not only colour", () => {
    const geometry = (family: string) => setting(family).replace(/#[0-9a-f]{6}/gi, "");
    expect(new Set(["cleric", "dragon", "skeleton", "goblin", "thief", "elf", "fighter", "eel", "magic_user"].map(geometry)).size).toBe(9);
    expect(geometry("elf")).toBe(geometry("elf"));
  });
  it("lights only the stones the party returned", () => {
    for (let i = 0; i <= 6; i++) expect(townScene("Brackenford", 8, 640, 400, Array(i).fill(true)).match(/#8de5cd/g) ?? []).toHaveLength(i);
    expect(townScene("Blackspur", 20, 640, 400, [true])).not.toContain("#8de5cd");
  });
});
describe("Set piece projections", () => {
  it("draws both halves of the level wall from local room coordinates through every turn", () => {
    const dress = { seed: "barrow:1", walls: { "3,5:north": "cracked" } };
    const local = { ...dress, offset: [5, 9] as const };
    for (let q = 0; q < 4; q++)
      for (let half = 0; half < 2; half++) {
        const wall = wallSlice(GREY_STONE, local, [1 + half, 1], "north", q, 1, 1);
        expect(wall).toBe(wallSlice(GREY_STONE, dress, [6 + half, 9], "south", q, 1, 1));
        expect(wall).toContain('viewBox="' + half / 2 + ' 0 .5 1"');
        expect(wall).not.toContain("NaN");
      }
  });
  for (const module of ["wardstones", "blackspur", "lowwater", "honeycomb", "encore", "stormrent", "longyear", "sunstone"]) {
    it("keeps " + module + " exits open and matches the level's prop locations", () => {
      const doc = JSON.parse(readFileSync(new URL((module === "sunstone" ? "./fixtures/" : "../src/game/adventures/") + module + ".bxmod.json", import.meta.url), "utf8"));
      for (const d of doc.adventure.payload.dungeons)
        for (const l of d.levels)
          for (const a of l.areas) {
            const key = d.id + ":" + l.number + ":" + a.id;
            const piece = doc.bx.set_pieces[key];
            if (!piece) continue;
            const compiled = compileSetPiece(piece);
            const before = JSON.stringify(compiled);
            const { walls, rim } = roomShell(compiled);
            expect(walls.length, key).toBeGreaterThan(0);
            for (const w of walls) {
              const e = turnEdge(w.square, w.side, 0);
              expect(compiled.battlefield.exits).not.toContain(e.x + "," + e.y + ":" + (e.axis === "n" ? "north" : "west"));
            }
            const offset: [number, number] = [0, 0];
            const placed = placeSetPiece(piece, a.cells, offset)!;
            const all = [...placed.props, ...(placed.fringe ?? [])];
            expect(all.map((p) => p.kind).sort(), key).toEqual(compiled.props.map((p) => p.kind).sort());
            expect(new Set(all.map((p) => String(p.square))).size).toBe(all.length);
            for (const p of compiled.props) {
              expect(rim.has(String(p.square))).toBe(false);
              const cell = [Math.floor((p.square[0] + offset[0]) / 2), Math.floor((p.square[1] + offset[1]) / 2)];
              if (!a.cells.some((c: number[]) => String(c) === String(cell))) continue;
              expect(placed.props, key).toContainEqual({ kind: p.kind, square: [p.square[0] + offset[0], p.square[1] + offset[1]] });
            }
            expect(JSON.stringify(compiled)).toBe(before);
          }
    });
  }
});
