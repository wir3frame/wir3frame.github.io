// The party's pose on the grid (what osrlib reports: position and facing), and the smoothly
// animated camera that the renderers draw from.
import { type Dir, DIRS, VEC, type Level, edgeKind } from "./map";

export interface Pose {
  x: number;
  y: number;
  facing: Dir;
}

/** Eye position in world units (cells) and yaw in radians: 0 looks north, +π/2 looks east. */
export interface Cam {
  x: number;
  y: number;
  yaw: number;
}

export type Action = "forward" | "back" | "left" | "right" | "around";

const YAW: Record<Dir, number> = { north: 0, east: Math.PI / 2, south: Math.PI, west: -Math.PI / 2 };
/** How far behind the cell centre the eye sits, so the side walls of the party's own cell show. */
export const EYE_BACK = 0.3;

const STEP_MS = 260;
const TURN_MS = 220;
const BUMP_MS = 200;

export function poseCam(p: Pose): Cam {
  const yaw = YAW[p.facing];
  return { x: p.x + 0.5 - Math.sin(yaw) * EYE_BACK, y: p.y + 0.5 + Math.cos(yaw) * EYE_BACK, yaw };
}

const ease = (t: number) => (t < 0.5 ? 2 * t * t : 1 - (-2 * t + 2) ** 2 / 2);

interface Anim {
  from: Cam;
  to: Cam;
  start: number;
  dur: number;
  bump: boolean;
}

export function turned(facing: Dir, by: number): Dir {
  return DIRS[(DIRS.indexOf(facing) + by + 4) % 4]!;
}

/** Applies actions to the pose at once and animates the camera toward it. */
export class CameraRig {
  pose: Pose;
  private anim: Anim | null = null;
  private queue: Action[] = [];
  private cam: Cam;

  constructor(
    /** The level it walks on; the editor swaps in a fresh copy after each change. */
    public level: Level,
    start: Pose,
    /** Doors are passable in this test; the real game opens them through osrlib first. */
    private doorsOpen = true,
  ) {
    this.pose = { ...start };
    this.cam = poseCam(start);
  }

  get busy(): boolean {
    return this.anim !== null || this.queue.length > 0;
  }

  /** Queue at most one action ahead, so a held key doesn't build up a long backlog. */
  act(a: Action) {
    if (this.queue.length < 1) this.queue.push(a);
  }

  private begin(a: Action, now: number) {
    const from = this.current(now);
    const p = this.pose;
    if (a === "left" || a === "right" || a === "around") {
      p.facing = turned(p.facing, a === "left" ? -1 : a === "right" ? 1 : 2);
      const to = poseCam(p);
      // Turn the short way round from the current yaw.
      let d = to.yaw - from.yaw;
      d = Math.atan2(Math.sin(d), Math.cos(d));
      if (a === "around") d = Math.abs(d) < 1e-6 ? Math.PI : Math.sign(d) * Math.PI;
      this.anim = { from, to: { ...to, yaw: from.yaw + d }, start: now, dur: a === "around" ? TURN_MS * 1.6 : TURN_MS, bump: false };
      return;
    }
    const dir = a === "forward" ? p.facing : turned(p.facing, 2);
    const kind = edgeKind(this.level, p.x, p.y, dir);
    if (kind === "open" || (kind === "door" && this.doorsOpen)) {
      const [dx, dy] = VEC[dir];
      p.x += dx;
      p.y += dy;
      this.anim = { from, to: poseCam(p), start: now, dur: STEP_MS, bump: false };
    } else {
      // Blocked: lean toward the wall and back.
      const [dx, dy] = VEC[dir];
      const to = { x: from.x + dx * 0.12, y: from.y + dy * 0.12, yaw: from.yaw };
      this.anim = { from, to, start: now, dur: BUMP_MS, bump: true };
    }
  }

  /**
   * Animate to a pose that something else decided, such as the rules engine after a move: a step to
   * a neighbouring cell, a turn in place, or a jump for anything else (stairs, a teleport, a load).
   */
  goTo(p: Pose, now: number) {
    const from = this.current(now);
    const was = this.pose;
    this.queue = [];
    this.pose = { ...p };
    const to = poseCam(p);
    const steps = Math.abs(p.x - was.x) + Math.abs(p.y - was.y);
    if (steps === 0 && p.facing === was.facing) return;
    if (steps > 1) {
      this.anim = null;
      this.cam = to;
      return;
    }
    let d = to.yaw - from.yaw;
    d = Math.atan2(Math.sin(d), Math.cos(d));
    const turning = Math.abs(d) > 1e-6;
    const dur = steps === 1 ? STEP_MS + (turning ? TURN_MS * 0.5 : 0) : Math.abs(d) > 2 ? TURN_MS * 1.6 : TURN_MS;
    this.anim = { from, to: { ...to, yaw: from.yaw + d }, start: now, dur, bump: false };
  }

  /** Lean toward `dir` and back: the party tried to go that way and couldn't. */
  bumpToward(dir: Dir, now: number) {
    const from = this.current(now);
    const [dx, dy] = VEC[dir];
    this.anim = { from, to: { x: from.x + dx * 0.12, y: from.y + dy * 0.12, yaw: from.yaw }, start: now, dur: BUMP_MS, bump: true };
  }

  private current(now: number): Cam {
    const a = this.anim;
    if (!a) return this.cam;
    const t = Math.min(1, (now - a.start) / a.dur);
    const k = a.bump ? Math.sin(Math.PI * t) : ease(t);
    return {
      x: a.from.x + (a.to.x - a.from.x) * k,
      y: a.from.y + (a.to.y - a.from.y) * k,
      yaw: a.from.yaw + (a.to.yaw - a.from.yaw) * k,
    };
  }

  /** Advance the animation to `now` and return the camera to draw from. */
  update(now: number): Cam {
    if (this.anim && now - this.anim.start >= this.anim.dur) {
      this.cam = this.anim.bump ? this.anim.from : this.anim.to;
      this.anim = null;
    }
    if (!this.anim && this.queue.length) this.begin(this.queue.shift()!, now);
    if (!this.anim) {
      // Settle on the exact pose so yaw doesn't drift after many turns.
      this.cam = poseCam(this.pose);
      return this.cam;
    }
    return this.current(now);
  }
}

/** A deterministic exploring walk for benchmarks: go forward when you can, otherwise turn. */
export function tour(level: Level, start: Pose, steps: number, seed = 7): Action[] {
  let s = seed >>> 0;
  const rand = () => ((s = (s * 1664525 + 1013904223) >>> 0) / 2 ** 32);
  const p = { ...start };
  const out: Action[] = [];
  const passable = (d: Dir) => edgeKind(level, p.x, p.y, d) !== "wall";
  while (out.length < steps) {
    const left = turned(p.facing, -1);
    const right = turned(p.facing, 1);
    const options: Action[] = [];
    if (passable(p.facing)) options.push("forward", "forward");
    if (passable(left)) options.push("left");
    if (passable(right)) options.push("right");
    const a = options.length ? options[Math.floor(rand() * options.length)]! : "around";
    out.push(a);
    if (a === "forward") {
      const [dx, dy] = VEC[p.facing];
      p.x += dx;
      p.y += dy;
    } else {
      p.facing = turned(p.facing, a === "left" ? -1 : a === "right" ? 1 : 2);
      // After turning toward an opening, walk into it.
      if (a !== "around" && out.length < steps) {
        out.push("forward");
        const [dx, dy] = VEC[p.facing];
        p.x += dx;
        p.y += dy;
      }
    }
  }
  return out.slice(0, steps);
}
