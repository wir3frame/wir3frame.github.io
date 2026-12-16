// Level geometry in osrlib's format: a grid of cells, x east and y south from (0, 0) at the
// northwest corner. `edges` has an entry for each edge that isn't a wall, keyed "x,y:north" or
// "x,y:west" (a cell's south edge is the north edge of the cell below it). No entry means a wall,
// and so does every edge on the level's boundary.

export type Dir = "north" | "east" | "south" | "west";
export type EdgeKind = "open" | "wall" | "door";

export const DIRS: readonly Dir[] = ["north", "east", "south", "west"];
export const VEC: Record<Dir, readonly [number, number]> = {
  north: [0, -1],
  east: [1, 0],
  south: [0, 1],
  west: [-1, 0],
};

/** What the party knows about a door, for drawing it. Every flag defaults to false. */
export interface DoorLook {
  open?: boolean;
  locked?: boolean;
  stuck?: boolean;
  /** Held shut by *hold portal*, or locked by *wizard lock*: drawn with a magical glow. */
  held?: boolean;
  wedged?: boolean;
}

export interface Edge {
  kind: EdgeKind;
  door?: Record<string, unknown> | null;
  look?: DoorLook;
}

export interface Level {
  width: number;
  height: number;
  edges: Record<string, Edge>;
  entrance?: [number, number];
  /**
   * The cells the party knows, as "x,y", for a level built from the party's map. When set, only
   * these cells get a floor, and only edges listed in `edges` are drawn: a missing edge is unknown,
   * not a wall.
   */
  known?: Set<string>;
  /** Open edges drawn as an arch: where two rooms meet. */
  arches?: Set<string>;
  /** Stairs, trapdoors and chutes, drawn in their cells. */
  stairs?: { x: number; y: number; kind: "up" | "down" }[];
  /** How the module dresses the level: looks picked by hand, and fixtures on wall sides. */
  dress?: LevelDress;
  /**
   * Things standing or lying on the floor, each on a 5-foot square (cell (x, y) holds squares (2x, 2y)
   * to (2x+1, 2y+1)): a set piece's pillars, altars, braziers, statues, tables, rubble, chains and bones.
   */
  props?: { room?: string; square: [number, number]; kind: string }[];
  /** Edges drawn open that the camera can't step through: round a cell a set piece's things fill. */
  solid?: Set<string>;
}

/** A level's dressing. Walls and doors not listed get a look at random, from `seed` and their edge. */
export interface LevelDress {
  /** What makes this level's random picks its own: "dungeon_id:level_number". */
  seed: string;
  /** Wall look ids by edge key ("x,y:north"). */
  walls?: Record<string, string>;
  /** Door look ids by edge key. */
  doors?: Record<string, string>;
  /** Fixture ids by wall side ("x,y:dir": the wall on that side of the cell, seen from the cell). */
  fixtures?: Record<string, string>;
  /** Wall sides whose switch is on: their fixture is drawn switched (a lever pulled down). */
  on?: Set<string>;
}

export function edgeKey(x: number, y: number, dir: Dir): string {
  switch (dir) {
    case "north":
      return `${x},${y}:north`;
    case "west":
      return `${x},${y}:west`;
    case "south":
      return `${x},${y + 1}:north`;
    case "east":
      return `${x + 1},${y}:west`;
  }
}

export function inBounds(level: Level, x: number, y: number): boolean {
  return x >= 0 && y >= 0 && x < level.width && y < level.height;
}

/** The edge on side `dir` of cell (x, y) as the camera walks it: an open edge into a filled cell is a wall. */
export function stepKind(level: Level, x: number, y: number, dir: Dir): EdgeKind {
  return level.solid?.has(edgeKey(x, y, dir)) ? "wall" : edgeKind(level, x, y, dir);
}

export function edgeKind(level: Level, x: number, y: number, dir: Dir): EdgeKind {
  const [dx, dy] = VEC[dir];
  if (!inBounds(level, x, y) || !inBounds(level, x + dx, y + dy)) return "wall";
  return level.edges[edgeKey(x, y, dir)]?.kind ?? "wall";
}

/** A solid edge to draw: a wall or a door, as a segment on the floor plane. */
export interface Face {
  key: string;
  kind: "wall" | "door";
  look?: DoorLook;
  x0: number;
  y0: number;
  x1: number;
  y1: number;
  /** True for edges that run east-west (north/south walls); used for directional shading. */
  ew: boolean;
}

/** Every wall and door of the level, each edge once. */
export function levelFaces(level: Level): Face[] {
  if (level.known) return knownFaces(level);
  const faces: Face[] = [];
  const add = (x: number, y: number, dir: "north" | "west", kind: EdgeKind) => {
    if (kind === "open") return;
    const k = kind === "door" ? "door" : "wall";
    if (dir === "north") faces.push({ key: `${x},${y}:north`, kind: k, x0: x, y0: y, x1: x + 1, y1: y, ew: true });
    else faces.push({ key: `${x},${y}:west`, kind: k, x0: x, y0: y, x1: x, y1: y + 1, ew: false });
  };
  for (let y = 0; y <= level.height; y++) {
    for (let x = 0; x <= level.width; x++) {
      // North edge of (x, y): exists for x < width. On the outer boundary it is always a wall.
      if (x < level.width) {
        const kind = y === 0 || y === level.height ? "wall" : edgeKind(level, x, y, "north");
        add(x, y, "north", kind);
      }
      if (y < level.height) {
        const kind = x === 0 || x === level.width ? "wall" : edgeKind(level, x, y, "west");
        add(x, y, "west", kind);
      }
    }
  }
  return faces;
}

/** The walls and doors of a level built from the party's map: exactly the edges it lists. */
function knownFaces(level: Level): Face[] {
  const faces: Face[] = [];
  for (const [key, edge] of Object.entries(level.edges)) {
    if (edge.kind === "open") continue;
    const m = /^(-?\d+),(-?\d+):(north|west)$/.exec(key);
    if (!m) continue;
    const x = Number(m[1]);
    const y = Number(m[2]);
    const kind = edge.kind === "door" ? "door" : "wall";
    if (m[3] === "north") faces.push({ key, kind, look: edge.look, x0: x, y0: y, x1: x + 1, y1: y, ew: true });
    else faces.push({ key, kind, look: edge.look, x0: x, y0: y, x1: x, y1: y + 1, ew: false });
  }
  return faces;
}

/**
 * Parse a test map drawn in ASCII. The map is (2w+1) by (2h+1) characters: cell (x, y) sits at
 * column 2x+1, row 2y+1, and the characters between cells are its edges: " " open, "D" a door,
 * anything else a wall. "@" in a cell marks the entrance.
 */
export function parseAsciiLevel(text: string): Level {
  const rows = text.replace(/^\n+|\n+$/g, "").split("\n");
  const height = (rows.length - 1) / 2;
  const width = ((rows[0] ?? "").length - 1) / 2;
  const edges: Record<string, Edge> = {};
  let entrance: [number, number] | undefined;
  const at = (r: number, c: number) => rows[r]?.[c] ?? "#";
  const kindOf = (ch: string): EdgeKind => (ch === " " ? "open" : ch === "D" ? "door" : "wall");
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      if (at(2 * y + 1, 2 * x + 1) === "@") entrance = [x, y];
      if (y > 0) {
        const k = kindOf(at(2 * y, 2 * x + 1));
        if (k !== "wall") edges[`${x},${y}:north`] = k === "door" ? { kind: k, door: {} } : { kind: k, door: null };
      }
      if (x > 0) {
        const k = kindOf(at(2 * y + 1, 2 * x));
        if (k !== "wall") edges[`${x},${y}:west`] = k === "door" ? { kind: k, door: {} } : { kind: k, door: null };
      }
    }
  }
  return { width, height, edges, entrance };
}

export const TEST_MAP = `
###################
#@    #     D     #
# ### # ### # ### #
# #   #   # # #   #
# # ##### # # # ###
#   D     #   #   #
### # ### ##### # #
#   #   #       # #
# ##### # ### ### #
#       #   #     #
# ### ##### # ### #
#   #     # D #   #
### # ### # # # # #
#     #       #   #
###################
`;
