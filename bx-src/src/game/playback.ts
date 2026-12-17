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
  cls: "dmg" | "heal" | "miss" | "cond";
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

/**
 * Magic on the field, as it goes off: a flare at whoever cast it, then what flies to the targets (a
 * bolt, or a flask in an arc), then a burst over the area or the targets.
 */
export interface Spell {
  /** What it looks like: a spell id (for `fxFor`), or "oil", "holy_water" or "breath". */
  look: string;
  stage: "flare" | "fly" | "burst";
  /** How far through the stage, 0 to 1. */
  t: number;
  from: Pt | null;
  to: Pt[];
  /** The squares it covers, when it covers an area. */
  area: Pt[];
  /** A flask is thrown in an arc; a breath is a cone or line from the mouth. */
  path: "straight" | "arc" | "breath";
}

export interface Scene {
  puppets: Map<string, Puppet>;
  floats: Float[];
  missile: Missile | null;
  spell: Spell | null;
  /** The playback clock, in ms. */
  now: number;
}

/** A step of the animation: `ms` long, drawn by `at` for t from 0 to 1, after `start` once. */
export interface Beat {
  /** The combatant performing this part of the command, including its consequences. */
  actor?: string;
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
  return { puppets, floats: [], missile: null, spell: null, now: 0 };
}

const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const ease = (t: number) => (t < 0.5 ? 2 * t * t : 1 - 2 * (1 - t) * (1 - t));

/** Spells whose effect flies from the caster to its targets; the rest go off where they land. */
const FLIES =
  /magic_missile|fire_ball|lightning_bolt|cause|hold_|charm|sleep|web|confusion|death_spell|disintegrate|feeblemind|polymorph_others|striking|cold|fire_balls|lightning_bolts|paralysation|fear|negation/;

/** What the party knows of its own command: the squares the area it aimed covers. */
export interface Aimed {
  area: Pt[];
}

/** The look of an item used in battle, from its name: a flask, a wand or staff's spell, or nothing. */
export function itemLook(name: string): { look: string; path: Spell["path"] } | null {
  const n = name.toLowerCase();
  if (n.includes("oil")) return { look: "oil", path: "arc" };
  if (n.includes("holy water")) return { look: "holy_water", path: "arc" };
  if (n.includes("fire ball")) return { look: "fire_ball", path: "straight" };
  if (n.includes("lightning")) return { look: "lightning_bolt", path: "straight" };
  if (n.includes("cold")) return { look: "cold", path: "breath" };
  if (n.includes("paralys")) return { look: "hold_monster", path: "breath" };
  if (n.includes("fear")) return { look: "fear", path: "breath" };
  if (/wand|staff|rod/.test(n)) return { look: "wand", path: "straight" };
  return null;
}

/** The beats for a command's events, played on the scene they start from. */
export function beatsFor(all: CommandOutcome["events"], scene: Scene, aimed: Aimed | null = null): Beat[] {
  const beats: Beat[] = [];
  // Each member's hit points follow every wound, in the middle of what a breath or a spell does to
  // them all. Nothing moves for one, and the runs below go by what's next to what.
  const events = all.filter((e) => e.event_type !== "hit_points_reported");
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

  const at = (s: Scene, id: string | null | undefined): Pt | null => {
    const p = id ? s.puppets.get(id) : null;
    return p ? [p.at[0], p.at[1]] : null;
  };
  /** A spell going off: a flare, what flies, a burst. The party's own aimed area is used once. */
  let aimUsed = false;
  const magic = (look: string, caster: string | null, targets: string[], path: Spell["path"] = "straight", flies = FLIES.test(look) || path !== "straight", flare = true) => {
    const area = !aimUsed && aimed?.area.length ? aimed.area : null;
    if (area) aimUsed = true;
    let from: Pt | null = null;
    let to: Pt[] = [];
    let squares: Pt[] = [];
    const set = (s: Scene, stage: Spell["stage"], t: number) => {
      s.spell = t < 1 || stage !== "burst" ? { look, stage, t, from, to, area: squares, path } : null;
    };
    beats.push({
      ms: !flare ? 0 : path === "breath" ? 120 : 300,
      start: (s) => {
        from = at(s, caster);
        to = targets.map((id) => at(s, id)).filter((x): x is Pt => !!x);
        squares = area ?? to;
        if (from && to[0]) {
          const p = s.puppets.get(caster!);
          if (p) p.facing = facingOf(to[0][0] - from[0], to[0][1] - from[1]);
        }
      },
      at: (s, t) => set(s, "flare", t),
    });
    if (flies && targets.length) beats.push({ ms: path === "arc" ? 460 : path === "breath" ? 360 : 340, at: (s, t) => set(s, "fly", ease(t)) });
    beats.push({ ms: 560, at: (s, t) => set(s, "burst", t) });
  };
  const names = (e: Record<string, unknown>) => (e.item_names ?? {}) as Record<string, string>;

  /** Whose turn it is, and whether they've attacked or cast in it yet. */
  let actor: string | null = null;
  // A command can span several turns. Keep the displayed actor independent
  // from the engine's already-advanced list of eligible party members.
  let performing: string | undefined;
  let cause = false;
  const inRun = new Set<number>();
  for (let i = 0; i < events.length; i++) {
    const e = events[i]! as unknown as Record<string, unknown> & { event_type: string };
    const firstBeat = beats.length;
    if (e.event_type === "tactical_turn") {
      actor = (e.combatant_id as string) ?? null;
      performing = actor ?? undefined;
      cause = false;
    } else if (e.event_type === "attack_rolled" || e.event_type === "spell_cast" || e.event_type === "item_used" || e.event_type === "undead_turned" || e.event_type === "trap") cause = true;
    switch (e.event_type) {
      case "spell_cast": {
        performing = e.caster_id as string;
        magic(e.spell_id as string, e.caster_id as string, (e.target_ids as string[]) ?? []);
        break;
      }
      case "item_used": {
        performing = e.character_id as string;
        // A scroll's spell has its own spell_cast to come; a potion just goes down.
        const rest = events.slice(i + 1, i + 6) as unknown as { event_type: string; caster_id?: string }[];
        if (rest.some((x) => x.event_type === "spell_cast" && x.caster_id === e.character_id)) break;
        const look = itemLook(names(e)[e.instance_id as string] ?? "");
        if (!look) break;
        const target = e.target_id as string | null;
        // Who it caught: the creatures the next events wound or affect.
        const hit = target
          ? [target]
          : [
              ...new Set(
                (events.slice(i + 1) as unknown as { event_type: string; target_id?: string }[])
                  .filter((x) => x.event_type === "damage_dealt" || x.event_type === "saving_throw_rolled" || x.event_type === "condition_gained")
                  .map((x) => x.target_id!),
              ),
            ];
        magic(look.look, e.character_id as string, hit, look.path, true);
        break;
      }
      case "saving_throw_rolled": {
        // A run of saves with no attack or spell before it in the turn: a dragon's breath (saves
        // versus breath, then the damage), or a gaze (a basilisk's, versus paralysis). Either comes
        // from the creature whose turn it is.
        if (inRun.has(i) || (cause && e.category !== "breath")) break;
        const run: string[] = [];
        let by: string | null = null;
        for (let j = i; j < events.length; j++) {
          const x = events[j] as unknown as { event_type: string; category?: string; target_id?: string; attacker_id?: string | null };
          if (x.event_type === "saving_throw_rolled") {
            run.push(x.target_id!);
            inRun.add(j);
          } else if (x.event_type === "damage_dealt") by ??= x.attacker_id ?? null;
          else if (x.event_type !== "death" && x.event_type !== "condition_gained" && x.event_type !== "equipment_destroyed") break;
        }
        by ??= actor;
        if (!by || !by.startsWith("monster")) break;
        performing = by;
        if (e.category === "breath") magic("breath", by, [...new Set(run)], "breath", true);
        else magic("gaze", by, [...new Set(run)], "straight", false);
        break;
      }
      case "combatant_blocked": {
        performing = e.combatant_id as string;
        // A walk into unseen ground stopped: by a wall, or by a creature nobody could see.
        const id = e.combatant_id as string;
        const what = e.problem === "occupied" ? "someone's there!" : "blocked";
        beats.push({ ms: 360, at: (s, t) => void (t === 1 && float(s, id, what, "miss")) });
        break;
      }
      case "spell_disrupted": {
        const id = e.caster_id as string;
        beats.push({ ms: 200, at: (s, t) => void (t === 1 && float(s, id, "disrupted!", "miss")) });
        break;
      }
      case "condition_gained": {
        const id = e.target_id as string;
        const word = String(e.condition).replace(/_/g, " ");
        beats.push({ ms: 120, at: (s, t) => void (t === 1 && float(s, id, word, "cond")) });
        break;
      }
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
        performing = e.combatant_id as string;
        const id = e.combatant_id as string;
        beats.push({ ms: 90, at: (s) => void (s.puppets.get(id) && (s.puppets.get(id)!.facing = e.facing as string)) });
        break;
      }
      case "combatant_moved": {
        performing = e.combatant_id as string;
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
        performing = e.combatant_id as string;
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
        performing = a;
        const d = e.defender_id as string;
        // A flask of oil or holy water is thrown: it arcs over and bursts, on the target or beside it.
        const thrown = e.missile ? itemLook(String(e.attack_name ?? "")) : null;
        if (thrown?.path === "arc") {
          magic(thrown.look, a, [d], "arc", true, false);
          const hit = e.total == null || (e.required != null && (e.total as number) >= (e.required as number));
          if (!hit) beats.push({ ms: 60, at: (s, t) => void (t === 1 && float(s, d, "miss", "miss")) });
          break;
        }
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
        // Burning oil's second die, at the round's end: nobody threw it this time, the flames did.
        if (e.attacker_id == null && ((e.keys as string[]) ?? []).includes("fire")) {
          magic("burning", null, [id], "straight", false, false);
          beats.push({ ms: 60, at: (s, t) => void (t === 1 && float(s, id, `−${e.amount as number} burning`, "dmg")) });
          break;
        }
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
    for (let j = firstBeat; j < beats.length; j++) beats[j]!.actor = performing;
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
  s.spell = null;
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
