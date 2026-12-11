// Playing a tactical battle's events back (TACTICAL-PLAN.md T3). A command's outcome lists what
// happened (moves, turns, attacks, wounds, deaths, arrivals and departures), and the view after it
// shows only where everyone ended up. Playback starts from the view before the command, with a
// puppet for every figure, and turns each event into a beat: a short animation that moves the puppets
// on. When the last beat ends, every puppet stands where the view after puts it. This module has no
// DOM, so a test can play a whole recorded battle and check that.
import type { CommandOutcome, TacticalView } from "../engine/api";

export type Pt = [number, number];

export const FACE: Record<string, Pt> = { north: [0, -1], northeast: [1, -1], east: [1, 0], southeast: [1, 1], south: [0, 1], southwest: [-1, 1], west: [-1, 0], northwest: [-1, -1] };

/** The facing nearest a direction on the field. */
export function facingOf(dx: number, dy: number): string {
  if (!dx && !dy) return "south";
  const a = Math.atan2(dy, dx);
  const names = ["east", "southeast", "south", "southwest", "west", "northwest", "north", "northeast"];
  return names[(Math.round(a / (Math.PI / 4)) + 8) % 8]!;
}

/** One figure as playback draws it. */
export interface Puppet {
  id: string;
  group_id: string | null;
  side: "party" | "monsters";
  /** Where it stands; fractions while it walks. */
  at: Pt;
  facing: string;
  /** False for a member who has fallen. */
  able: boolean;
  /** A monster's body, lying where it fell. */
  body: boolean;
  /** Off the field: not yet arrived, or gone by an exit. */
  gone: boolean;
  /** How far it leans toward a foe as it strikes, as a step on the field. */
  lunge: Pt;
  /** Raised off the floor, in screen units. */
  lift: number;
  opacity: number;
  /** Lying down: 0 standing, 1 flat. */
  fall: number;
  /** Struck just now: drawn with a flash. */
  hit: boolean;
}

/** A number or word that rises off a figure and fades. */
export interface Float {
  at: Pt;
  text: string;
  cls: "dmg" | "heal" | "miss";
  /** When it appeared, on the playback clock. */
  born: number;
}

/** A missile in flight, from one square to another. */
export interface Missile {
  from: Pt;
  to: Pt;
  /** How far along, 0 to 1. */
  t: number;
}

export interface Scene {
  puppets: Map<string, Puppet>;
  floats: Float[];
  missile: Missile | null;
  /** The playback clock, in ms. */
  now: number;
}

/** A step of the animation: `ms` long, drawn by `at` for t from 0 to 1, after `start` once. */
export interface Beat {
  ms: number;
  start?(s: Scene): void;
  at(s: Scene, t: number): void;
}

/** How long a float lives. */
export const FLOAT_MS = 950;
const STEP_MS = 190;

function puppet(id: string, group_id: string | null, side: Puppet["side"], at: Pt, facing: string): Puppet {
  return { id, group_id, side, at, facing, able: true, body: false, gone: false, lunge: [0, 0], lift: 0, opacity: 1, fall: 0, hit: false };
}

/** The puppets for a battle as a view shows it: everyone on the field, and the bodies. */
export function sceneFrom(t: TacticalView): Scene {
  const puppets = new Map<string, Puppet>();
  for (const b of t.bodies) puppets.set(b.id, { ...puppet(b.id, b.group_id, "monsters", [b.square[0], b.square[1]], "south"), body: true, able: false, fall: 1 });
  for (const c of t.combatants) puppets.set(c.id, { ...puppet(c.id, c.group_id, c.side, [c.square[0], c.square[1]], c.facing), able: c.able, fall: c.able ? 0 : 1 });
  return { puppets, floats: [], missile: null, now: 0 };
}

const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const ease = (t: number) => (t < 0.5 ? 2 * t * t : 1 - 2 * (1 - t) * (1 - t));

/** The beats for a command's events, played on the scene they start from. */
export function beatsFor(events: CommandOutcome["events"], scene: Scene): Beat[] {
  const beats: Beat[] = [];
  // Monsters the party first sees mid-battle get a puppet when their first event names them.
  const ensure = (id: string, group_id: string | null, at: Pt, facing = "south"): Puppet => {
    let p = scene.puppets.get(id);
    if (!p) {
      p = { ...puppet(id, group_id, id.startsWith("monster") ? "monsters" : "party", at, facing), gone: true, opacity: 0 };
      scene.puppets.set(id, p);
    }
    return p;
  };
  const float = (s: Scene, id: string, text: string, cls: Float["cls"]) => {
    const p = s.puppets.get(id);
    if (p) s.floats.push({ at: [p.at[0], p.at[1]], text, cls, born: s.now });
  };

  for (let i = 0; i < events.length; i++) {
    const e = events[i]! as unknown as Record<string, unknown> & { event_type: string };
    switch (e.event_type) {
      case "combatant_placed": {
        const sq = e.square as Pt;
        const id = e.combatant_id as string;
        ensure(id, e.group_id as string | null, [sq[0], sq[1]], e.facing as string);
        beats.push({
          ms: 320,
          start: (s) => {
            const p = s.puppets.get(id)!;
            Object.assign(p, { at: [sq[0], sq[1]], facing: e.facing as string, gone: false, body: false, able: true, fall: 0 });
          },
          at: (s, t) => {
            const p = s.puppets.get(id)!;
            p.opacity = t;
            p.lift = (1 - t) * 24;
          },
        });
        break;
      }
      case "combatant_faced": {
        const id = e.combatant_id as string;
        beats.push({ ms: 90, at: (s) => void (s.puppets.get(id) && (s.puppets.get(id)!.facing = e.facing as string)) });
        break;
      }
      case "combatant_moved": {
        const id = e.combatant_id as string;
        const path = ((e.path as Pt[]) ?? []).map((q) => [q[0], q[1]] as Pt);
        if (!path.length) break;
        ensure(id, e.group_id as string | null, path[0]!);
        let appeared = false;
        beats.push({
          ms: Math.min(1600, STEP_MS * Math.max(1, path.length - 1)),
          start: (s) => {
            const p = s.puppets.get(id)!;
            // A figure that was out of sight comes into view where the party first sees it.
            appeared = p.gone || p.at[0] !== path[0]![0] || p.at[1] !== path[0]![1];
            if (appeared) Object.assign(p, { at: path[0], gone: false });
          },
          at: (s, t) => {
            const p = s.puppets.get(id)!;
            if (appeared) p.opacity = Math.min(1, t * 4);
            if (path.length === 1) {
              if (t === 1 && e.facing) p.facing = e.facing as string;
              return;
            }
            const f = t * (path.length - 1);
            const k = Math.min(path.length - 2, Math.floor(f));
            const a = path[k]!;
            const b = path[k + 1]!;
            const u = f - k;
            p.at = [lerp(a[0], b[0], u), lerp(a[1], b[1], u)];
            p.facing = facingOf(b[0] - a[0], b[1] - a[1]);
            p.lift = Math.abs(Math.sin(u * Math.PI)) * 3;
            if (t === 1) {
              p.at = [path.at(-1)![0], path.at(-1)![1]];
              p.lift = 0;
              if (e.facing) p.facing = e.facing as string;
            }
          },
        });
        break;
      }
      case "combatant_left": {
        const id = e.combatant_id as string;
        beats.push({
          ms: 300,
          at: (s, t) => {
            const p = s.puppets.get(id);
            if (!p) return;
            p.opacity = 1 - t;
            if (t === 1) p.gone = true;
          },
        });
        break;
      }
      case "attack_rolled": {
        const a = e.attacker_id as string;
        const d = e.defender_id as string;
        const hit = e.total == null || (e.required != null && (e.total as number) >= (e.required as number));
        // A hit is followed by the damage it did (or nothing, for a hit that did no harm).
        const missile = !!e.missile;
        let from: Pt = [0, 0];
        let to: Pt = [0, 0];
        beats.push({
          ms: missile ? 420 : 320,
          start: (s) => {
            const pa = s.puppets.get(a);
            const pd = s.puppets.get(d);
            if (!pa || !pd) return;
            from = [pa.at[0], pa.at[1]];
            to = [pd.at[0], pd.at[1]];
            pa.facing = facingOf(to[0] - from[0], to[1] - from[1]);
          },
          at: (s, t) => {
            const pa = s.puppets.get(a);
            const pd = s.puppets.get(d);
            if (!pa || !pd) return;
            if (missile) s.missile = t < 1 ? { from, to, t: ease(t) } : null;
            else {
              const len = Math.hypot(to[0] - from[0], to[1] - from[1]) || 1;
              const k = Math.sin(t * Math.PI) * 0.32;
              pa.lunge = t < 1 ? [((to[0] - from[0]) / len) * k, ((to[1] - from[1]) / len) * k] : [0, 0];
            }
            pd.hit = hit && t > 0.55 && t < 1;
            if (t === 1 && !hit) float(s, d, "miss", "miss");
          },
        });
        break;
      }
      case "damage_dealt": {
        const id = e.target_id as string;
        beats.push({ ms: 60, at: (s, t) => void (t === 1 && float(s, id, `−${e.amount as number}`, "dmg")) });
        break;
      }
      case "healing_applied": {
        const id = e.target_id as string;
        beats.push({ ms: 60, at: (s, t) => void (t === 1 && float(s, id, `+${e.amount as number}`, "heal")) });
        break;
      }
      case "death": {
        const id = e.target_id as string;
        beats.push({
          ms: 520,
          at: (s, t) => {
            const p = s.puppets.get(id);
            if (!p) return;
            p.able = false;
            if (p.side === "monsters") {
              p.fall = ease(t);
              if (t === 1) p.body = true;
            } else {
              // A member who dies leaves the field: falls, then fades.
              p.fall = ease(Math.min(1, t / 0.6));
              p.opacity = t < 0.6 ? 1 : 1 - (t - 0.6) / 0.4;
              if (t === 1) p.gone = true;
            }
          },
        });
        break;
      }
      case "monster_revived": {
        const id = e.target_id as string;
        beats.push({
          ms: 520,
          at: (s, t) => {
            const p = s.puppets.get(id);
            if (!p) return;
            p.body = false;
            p.fall = 1 - ease(t);
            if (t === 1) p.able = true;
          },
        });
        break;
      }
    }
  }
  return beats;
}

/**
 * Bring a scene into line with the view after the command: anything the events didn't show (a
 * monster that moved where no one could see, a body the encounter took away) jumps to where the view
 * puts it. Returns the ids that had to jump, so a test can see that nothing did.
 */
export function settle(s: Scene, t: TacticalView): string[] {
  const moved: string[] = [];
  const want = sceneFrom(t).puppets;
  for (const [id, w] of want) {
    const p = s.puppets.get(id);
    const same = p && !p.gone && p.at[0] === w.at[0] && p.at[1] === w.at[1] && p.body === w.body && p.able === w.able && (w.body || p.facing === w.facing);
    if (!same) moved.push(id);
  }
  for (const [id, p] of s.puppets) if (!want.has(id) && !p.gone) moved.push(id);
  s.puppets = want;
  s.missile = null;
  return moved;
}

/** Play beats to the end at once, as a test (or a skip) does. */
export function runAll(s: Scene, beats: Beat[]) {
  for (const b of beats) {
    b.start?.(s);
    b.at(s, 1);
    s.now += b.ms;
  }
}
