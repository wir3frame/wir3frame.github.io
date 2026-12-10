// Picking in the 3D view: a click finds the wall, door or floor cell it shows.
import { describe, expect, it } from "vitest";
import { poseCam } from "../src/view3d/camera";
import type { Level } from "../src/view3d/map";
import { pickAt } from "../src/view3d/pick";
import { viewport } from "../src/view3d/project";

const vp = viewport(640, 400, 72);
const cam = poseCam({ x: 1, y: 1, facing: "north" });

describe("picking in the 3D view", () => {
  it("finds the wall ahead, the floor below it, and walls further off through open edges", () => {
    const closed: Level = { width: 3, height: 3, edges: {} };
    expect(pickAt(closed, cam, vp, 320, 200)).toEqual({ what: "wall", x: 1, y: 1, dir: "north" });
    // A wall this close fills the view top to bottom.
    expect(pickAt(closed, cam, vp, 320, 398)).toMatchObject({ what: "wall", dir: "north" });
    const open: Level = { width: 3, height: 3, edges: { "1,1:north": { kind: "open" } } };
    expect(pickAt(open, cam, vp, 320, 200)).toEqual({ what: "wall", x: 1, y: 0, dir: "north" });
    // Low in the view, the floor of the cell beyond the opening.
    expect(pickAt(open, cam, vp, 320, 360)).toEqual({ what: "cell", x: 1, y: 0 });
  });

  it("finds a door, and the side walls toward the edges of the view", () => {
    const door: Level = { width: 3, height: 3, edges: { "1,1:north": { kind: "door" } } };
    expect(pickAt(door, cam, vp, 320, 200)).toEqual({ what: "door", x: 1, y: 1, dir: "north" });
    const closed: Level = { width: 3, height: 3, edges: {} };
    expect(pickAt(closed, cam, vp, 2, 200)).toMatchObject({ what: "wall", x: 1, y: 1, dir: "west" });
    expect(pickAt(closed, cam, vp, 638, 200)).toMatchObject({ what: "wall", x: 1, y: 1, dir: "east" });
  });
});
