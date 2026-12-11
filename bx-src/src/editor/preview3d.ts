// The editor's 3D view: the level being built, drawn as the game draws it, with a camera the author
// walks around. It sees the whole level (not just what a party has explored), every door passes,
// and it follows each edit as it's made.
import type { LevelSpec } from "../engine/bxapi";
import type { LevelDressing } from "../module/sidecar";
import type { Action, Pose } from "../view3d/camera";
import type { Pick } from "../view3d/pick";
import { type Dir, type Edge, type Level } from "../view3d/map";
import { Viewport } from "../game/viewport";
import { isFloor } from "./model";
import type { LevelSetPieces } from "../module/setpiece-place";

/**
 * The level as the 3D view draws it: every cell, every edge, arches where two areas meet, and its set
 * pieces' things, with the cells they fill closed to the camera as they are to the party.
 */
export function levelForView(l: LevelSpec, seed: string, dressing?: LevelDressing, pieces?: LevelSetPieces): Level {
  const edges: Record<string, Edge> = {};
  for (const [key, e] of Object.entries(l.edges)) {
    if (!e) continue;
    if (e.kind === "door" && e.door) {
      const d = e.door;
      edges[key] = { kind: "door", look: { open: !!d.starts_open, locked: !!d.locked, stuck: !!d.stuck, held: d.wizard_lock_level != null } };
    } else edges[key] = { kind: e.kind === "door" ? "door" : "open" };
  }
  const areaOf = new Map<string, string>();
  for (const a of l.areas) for (const [x, y] of a.cells) areaOf.set(`${x},${y}`, a.id);
  const arches = new Set<string>();
  for (const [key, e] of Object.entries(edges)) {
    if (e.kind !== "open") continue;
    const m = /^(\d+),(\d+):(north|west)$/.exec(key);
    if (!m) continue;
    const [x, y] = [Number(m[1]), Number(m[2])];
    const here = areaOf.get(`${x},${y}`);
    const there = areaOf.get(m[3] === "north" ? `${x},${y - 1}` : `${x - 1},${y}`);
    if (here && there && here !== there) arches.add(key);
  }
  const stairs = l.transitions
    .filter((t) => t.kind !== "passage")
    .map((t) => ({ x: t.position[0], y: t.position[1], kind: t.kind === "stairs_up" ? ("up" as const) : ("down" as const) }));
  return {
    width: l.width,
    height: l.height,
    edges,
    entrance: l.entrance ?? undefined,
    arches,
    stairs,
    dress: { seed, walls: dressing?.walls, doors: dressing?.doors, fixtures: dressing?.fixtures },
    props: pieces?.props,
    solid: pieces?.walls,
  };
}

/** Where the camera starts on a level: the entrance, else the first floor cell, else the corner. */
export function startPose(l: LevelSpec): Pose {
  if (l.entrance) return { x: l.entrance[0], y: l.entrance[1], facing: "north" };
  for (let y = 0; y < l.height; y++) for (let x = 0; x < l.width; x++) if (isFloor(l, x, y)) return { x, y, facing: "north" };
  return { x: 0, y: 0, facing: "north" };
}

/** The 3D view in the editor, and the camera it walks. */
export class EditorView {
  private vp: Viewport;
  private key = "";
  private last = "";
  private sig = "";
  private watch = 0;

  /** `onMove` hears each new pose, so the map can move its camera marker. */
  constructor(host: HTMLElement, private onMove: (p: Pose) => void) {
    this.vp = new Viewport(host);
    const tick = () => {
      this.watch = requestAnimationFrame(tick);
      const p = this.vp.pose;
      const s = p ? `${p.x},${p.y},${p.facing}` : "";
      if (p && s !== this.last) {
        this.last = s;
        this.onMove(p);
      }
    };
    this.watch = requestAnimationFrame(tick);
  }

  get pose(): Pose | null {
    return this.vp.pose;
  }

  /**
   * Draw `l`, the level `seed` names ("dungeon:level"), in the module `place` names. Another level
   * or module puts the camera at its start; the same one keeps the camera where it is, so edits
   * show around it.
   */
  show(place: string, seed: string, l: LevelSpec, dressing: LevelDressing | undefined, wallset: string | undefined, pieces?: LevelSetPieces) {
    const key = `${place}|${seed}`;
    // The map redraws on every hover; rebuild the 3D level only when the level itself changed.
    const sig = JSON.stringify([l.width, l.height, l.edges, l.areas, l.transitions, l.entrance, l.light, dressing, wallset, pieces?.props, [...(pieces?.walls ?? [])]]);
    if (key === this.key && sig === this.sig) return;
    this.sig = sig;
    const n = Number(seed.slice(seed.lastIndexOf(":") + 1));
    const level = levelForView(l, seed, dressing, pieces);
    let pose = key === this.key ? this.vp.pose : null;
    if (!pose || pose.x >= l.width || pose.y >= l.height) pose = startPose(l);
    this.vp.show(key, level, pose, "magic", key !== this.key, { light: l.light, levelNumber: n, hour: 12, wallset });
    this.key = key;
  }

  /** The wall, door or floor cell under a click, in page pixels. */
  pick(clientX: number, clientY: number): Pick | null {
    return this.vp.pickClient(clientX, clientY);
  }

  act(a: Action) {
    this.vp.act(a);
  }

  /** Put the camera on a cell, facing `facing`. */
  goTo(x: number, y: number, facing: Dir) {
    this.vp.jumpTo({ x, y, facing });
  }

  destroy() {
    cancelAnimationFrame(this.watch);
    this.vp.destroy();
  }
}
