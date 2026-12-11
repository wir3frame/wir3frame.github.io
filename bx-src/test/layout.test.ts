// The editor's layout generator (src/editor/layout.ts): rooms in solid rock, joined by passages. No
// wall between two floor cells, every room reachable from the way in, and osrlib takes the level:
// it validates, stocks, and the party can walk in.
import { describe, expect, it } from "vitest";
import type { AdventureDocument } from "../src/engine/api";
import type { LevelSpec } from "../src/engine/bxapi";
import { layoutLevel } from "../src/editor/layout";
import { blankAdventure, payloadOf } from "../src/editor/model";
import { bootNodeEngine } from "./node-engine";

type Map = Pick<LevelSpec, "width" | "height" | "edges" | "areas" | "entrance">;

/** The floor cells: in a room, or with an edge that isn't a wall. */
function floorOf(l: Map): Set<string> {
  const floor = new Set<string>();
  for (const k of Object.keys(l.edges)) {
    const [xy, dir] = k.split(":");
    const [x, y] = xy!.split(",").map(Number) as [number, number];
    floor.add(`${x},${y}`);
    floor.add(dir === "west" ? `${x - 1},${y}` : `${x},${y - 1}`);
  }
  for (const a of l.areas) for (const [x, y] of a.cells) floor.add(`${x},${y}`);
  if (l.entrance) floor.add(`${l.entrance[0]},${l.entrance[1]}`);
  return floor;
}

/** Walls of no thickness: two floor cells side by side with no edge between them. */
function thinWalls(l: Map): string[] {
  const floor = floorOf(l);
  const out: string[] = [];
  for (const c of floor) {
    const [x, y] = c.split(",").map(Number) as [number, number];
    if (floor.has(`${x + 1},${y}`) && !l.edges[`${x + 1},${y}:west`]) out.push(`${x},${y}|${x + 1},${y}`);
    if (floor.has(`${x},${y + 1}`) && !l.edges[`${x},${y + 1}:north`]) out.push(`${x},${y}|${x},${y + 1}`);
  }
  return out;
}

/** The cells reachable from the way in, through every door, secret ones included. */
function reachable(l: Map): Set<string> {
  const seen = new Set<string>([`${l.entrance![0]},${l.entrance![1]}`]);
  const queue = [l.entrance!];
  while (queue.length) {
    const [x, y] = queue.pop()!;
    for (const [nx, ny, key] of [
      [x + 1, y, `${x + 1},${y}:west`],
      [x - 1, y, `${x},${y}:west`],
      [x, y + 1, `${x},${y + 1}:north`],
      [x, y - 1, `${x},${y}:north`],
    ] as const) {
      if (!l.edges[key] || seen.has(`${nx},${ny}`)) continue;
      seen.add(`${nx},${ny}`);
      queue.push([nx, ny]);
    }
  }
  return seen;
}

describe("the layout generator", () => {
  it("lays rooms in rock, joined by passages, with no wall of no thickness", () => {
    for (const [width, height, rooms] of [
      [12, 12, 3],
      [21, 21, 8],
      [30, 30, 13],
      [40, 24, 16],
      [40, 40, 30],
    ] as const)
      for (let seed = 1; seed <= 25; seed++) {
        for (const arrival of ["edge", "anywhere"] as const) {
          const g = layoutLevel({ width, height, rooms, arrival, seed });
          const tag = `${width}x${height}, ${rooms} rooms, seed ${seed}, ${arrival}`;
          expect(thinWalls(g.level), tag).toEqual([]);
          expect(g.placed, tag).toBeGreaterThanOrEqual(Math.min(rooms, 3));
          expect(
            g.level.areas.map((a) => a.id),
            tag,
          ).toEqual(g.level.areas.map((_, i) => String(i + 1)));
          // Every room can be reached from the way in.
          const seen = reachable(g.level);
          for (const a of g.level.areas) expect(seen.has(`${a.cells[0]![0]},${a.cells[0]![1]}`), `${tag}: room ${a.id}`).toBe(true);
          expect(seen.has(`${g.stairsDown[0]},${g.stairsDown[1]}`), tag).toBe(true);
          // A top level's way in is on a side of the map.
          const [ex, ey] = g.level.entrance!;
          if (arrival === "edge") expect(ex === 0 || ey === 0 || ex === width - 1 || ey === height - 1, tag).toBe(true);
          // A hidden room has one door, and it's secret.
          for (const id of g.hiddenRoomIds) {
            const a = g.level.areas.find((x) => x.id === id)!;
            const cells = new Set(a.cells.map(([x, y]) => `${x},${y}`));
            const doors = Object.entries(g.level.edges).filter(([k, e]) => {
              const [xy, dir] = k.split(":");
              const [x, y] = xy!.split(",").map(Number) as [number, number];
              const other = dir === "west" ? `${x - 1},${y}` : `${x},${y - 1}`;
              return e!.kind !== "open" && cells.has(`${x},${y}`) !== cells.has(other);
            });
            expect(doors.length, `${tag}: hidden room ${id}`).toBe(1);
            expect(doors[0]![1]!.door!.kind, tag).toBe("secret");
          }
        }
      }
  });

  it("gives the same level for the same seed", () => {
    const a = layoutLevel({ width: 30, height: 30, rooms: 13, arrival: "edge", seed: 42 });
    const b = layoutLevel({ width: 30, height: 30, rooms: 13, arrival: "edge", seed: 42 });
    expect(b).toEqual(a);
  });

  it("makes levels osrlib validates, stocks and lets the party into", async () => {
    const { api } = await bootNodeEngine();
    for (const seed of [3, 11, 29]) {
      const doc: AdventureDocument = blankAdventure("Generated");
      const l = payloadOf(doc).dungeons[0]!.levels[0]!;
      const g = layoutLevel({ width: 30, height: 30, rooms: 13, arrival: "edge", seed });
      Object.assign(l, g.level);
      const check = await api.call("validate_adventure", { body: doc as unknown as Record<string, unknown> });
      expect(check.valid, JSON.stringify(check).slice(0, 800)).toBe(true);
      const stocked = await api.call("generate_stocked_level", { body: { level: l as never }, query: {} } as never);
      expect((stocked as { stocked: { rooms: unknown[] } }).stocked.rooms.length).toBe(g.level.areas.length);
    }
  }, 120000);
});
