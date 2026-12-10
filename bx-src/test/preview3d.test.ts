// The editor's 3D view draws the level being built: its doors, arches between areas, stairs and
// dressing, and a camera that starts at the entrance.
import { describe, expect, it } from "vitest";
import { blankLevel, paintEdge } from "../src/editor/model";
import { levelForView, startPose } from "../src/editor/preview3d";
import { edgeKind } from "../src/view3d/map";

describe("the editor's 3D level", () => {
  it("has the level's passages, doors, arches, stairs and dressing", () => {
    const l = blankLevel(1, 6, 6);
    l.areas.push({ id: "a", name: "A", cells: [[0, 0], [1, 0]] } as never, { id: "b", name: "B", cells: [[2, 0]] } as never);
    paintEdge(l, 0, 0, "east", "open");
    paintEdge(l, 1, 0, "east", "open");
    paintEdge(l, 2, 0, "south", "locked");
    l.transitions.push({ kind: "stairs_down", position: [2, 1] } as never);
    const v = levelForView(l, "d:1", { walls: { "0,0:north": "rubble" } });
    expect(edgeKind(v, 0, 0, "east")).toBe("open");
    expect(edgeKind(v, 2, 0, "south")).toBe("door");
    expect(v.edges["2,1:north"]!.look).toMatchObject({ locked: true, open: false });
    expect([...v.arches!]).toEqual(["2,0:west"]);
    expect(v.stairs).toEqual([{ x: 2, y: 1, kind: "down" }]);
    expect(v.dress).toMatchObject({ seed: "d:1", walls: { "0,0:north": "rubble" } });
    expect(v.known).toBeUndefined();
  });

  it("starts the camera at the entrance, else on the first floor cell", () => {
    const l = blankLevel(2, 6, 6);
    expect(startPose(l)).toEqual({ x: 0, y: 0, facing: "north" });
    paintEdge(l, 3, 2, "east", "open");
    expect(startPose(l)).toEqual({ x: 3, y: 2, facing: "north" });
    l.entrance = [1, 4];
    expect(startPose(l)).toEqual({ x: 1, y: 4, facing: "north" });
  });
});
