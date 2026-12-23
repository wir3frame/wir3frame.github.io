import type { TakeTacticalAction } from "../engine/bxapi";
// Tactical battles (TACTICAL-PLAN.md): the rules side, with no DOM. osrlib fights a battle in a dungeon on
// a grid of 5-foot squares when the ruleset's combat_mode is "tactical". Everything a member may do comes
// from bxapi's turn preview, so these helpers only read previews and views and build commands from them.
import type { AnyCommand, BxApi, PlayerView, RulesetInput, TacticalCombatantView, TacticalTurnPreview, TacticalView } from "../engine/api";

export type Square = [number, number];
export const key = (s: readonly number[]) => `${s[0]},${s[1]}`;
export const sameSquare = (a: readonly number[], b: readonly number[]) => a[0] === b[0] && a[1] === b[1];

/** The tactical part of the view, when a grid battle is on. */
export function tacticalOf(v: PlayerView | null): TacticalView | null {
  return v?.mode === "tactical" ? (v.encounter?.tactical ?? null) : null;
}

/** Grid distance in squares (a diagonal counts as one): who stands next to whom. */
export function reach(a: readonly number[], b: readonly number[]) {
  return Math.max(Math.abs(a[0]! - b[0]!), Math.abs(a[1]! - b[1]!));
}

/**
 * The path a member walks to `to`, from the preview: each offered square names the square it's reached
 * from (`via`), and squares the member may only cross, such as an ally's, are in `pass_through`. The
 * path starts on the member's own square, as `move_combatant` wants it. Null when `to` isn't offered.
 */
export function pathTo(preview: Pick<TacticalTurnPreview, "moves" | "pass_through">, from: Square, to: Square): Square[] | null {
  const via = new Map<string, Square>();
  for (const m of preview.moves) via.set(key(m.square), m.via);
  for (const [sq, v] of preview.pass_through) via.set(key(sq), v);
  if (!preview.moves.some((m) => sameSquare(m.square, to))) return null;
  const path: Square[] = [to];
  let at: Square = to;
  for (let guard = 0; !sameSquare(at, from); guard++) {
    const next = via.get(key(at));
    if (!next || guard > 4096) return null;
    path.unshift(next);
    at = next;
  }
  return path;
}

/** A step's cost in movement points: 2 straight, 3 diagonal. */
const stepCost = (a: Square, b: Square) => (a[0] !== b[0] && a[1] !== b[1] ? 3 : 2);

/** King's moves from one square toward another, as straight as the grid allows (the end included). */
export function lineTo(from: Square, to: Square): Square[] {
  const out: Square[] = [];
  let [x, y] = from;
  while (x !== to[0] || y !== to[1]) {
    const rx = to[0] - x;
    const ry = to[1] - y;
    const sx = Math.sign(rx);
    const sy = Math.sign(ry);
    if (Math.abs(rx) > 2 * Math.abs(ry)) x += sx;
    else if (Math.abs(ry) > 2 * Math.abs(rx)) y += sy;
    else [x, y] = [x + sx, y + sy];
    out.push([x, y]);
  }
  return out;
}

/**
 * Whether the engine would take a step between neighbouring squares, as far as the view shows: not
 * through a listed wall (an exit is listed as both, and isn't one), not into a blocked square, and not
 * diagonally past the corner of either.
 */
function stepTest(t: Pick<TacticalView, "walls" | "exits" | "blocked">): (a: Square, b: Square) => boolean {
  const exits = new Set(t.exits);
  const walls = new Set(t.walls.filter((w) => !exits.has(w)));
  const blocked = new Set(t.blocked.map((q) => key(q)));
  // Walls are named by the north or west side of a square.
  const wall = ([ax, ay]: Square, [bx, by]: Square) => walls.has(ax === bx ? `${ax},${Math.max(ay, by)}:north` : `${Math.max(ax, bx)},${ay}:west`);
  return (a, b) => {
    if (blocked.has(key(b))) return false;
    if (a[0] === b[0] || a[1] === b[1]) return !wall(a, b);
    return ([[b[0], a[1]], [a[0], b[1]]] as Square[]).every((c) => !blocked.has(key(c)) && !wall(a, c) && !wall(c, b));
  };
}

/**
 * A walk into ground the party hasn't seen: the turn preview offers only seen squares, but the
 * engine lets a member feel their way on until a wall or an unseen creature stops them. The path
 * goes through seen ground to the offered square (or the member's own) that leaves the cheapest
 * line into the dark, then along that line, all within the movement left. The engine refuses a step
 * through a wall the view lists, so no path takes one. Null when the square has been seen, the field
 * is all in view, or it's out of reach.
 */
export function darkPath(
  t: Pick<TacticalView, "seen" | "movement_left" | "walls" | "exits" | "blocked">,
  p: Pick<TacticalTurnPreview, "character_id" | "moves" | "pass_through">,
  from: Square,
  to: Square,
): { path: Square[]; cost: number } | null {
  if (!t.seen) return null;
  const seen = new Set(t.seen.map((q) => key(q)));
  if (seen.has(key(to))) return null;
  const open = stepTest(t);
  const budget = t.movement_left[p.character_id] ?? 0;
  let best: { path: Square[]; cost: number } | null = null;
  const starts: { square: Square; cost: number }[] = [
    { square: from, cost: 0 },
    ...p.moves.filter((m) => !m.ends_move && !m.hazards.length).map((m) => ({ square: m.square as Square, cost: m.cost })),
  ];
  for (const st of starts) {
    const line = lineTo(st.square, to);
    // The line must leave seen ground at once: anything seen on it, the preview would have offered.
    if (!line.length || line.slice(0, -1).some((q) => seen.has(key(q))) || seen.has(key(line[0]!))) continue;
    let cost = st.cost;
    let at = st.square;
    let clear = true;
    for (const q of line) {
      clear &&= open(at, q);
      cost += stepCost(at, q);
      at = q;
    }
    if (!clear || cost > budget || (best && cost >= best.cost)) continue;
    const lead = sameSquare(st.square, from) ? [from] : pathTo(p, from, st.square);
    if (lead) best = { path: [...lead, ...line], cost };
  }
  return best;
}

/** An edge key such as "3,0:west": the square and the side of it the wall or exit is on. */
export function parseEdge(edge: string): { square: Square; side: "north" | "east" | "south" | "west" } | null {
  const m = /^(-?\d+),(-?\d+):(north|east|south|west)$/.exec(edge);
  return m ? { square: [Number(m[1]), Number(m[2])], side: m[3] as "north" | "east" | "south" | "west" } : null;
}

/** The squares to draw: what the party has seen, or the whole field when the referee supplied it. */
export function fieldSquares(t: TacticalView): Square[] {
  if (t.seen) return t.seen;
  const out: Square[] = [];
  const [ox, oy] = t.origin ?? [0, 0];
  for (let y = 0; y < (t.height ?? 0); y++) for (let x = 0; x < (t.width ?? 0); x++) out.push([ox + x, oy + y]);
  return out;
}

/** The box around the field and everyone on it, in squares. */
export function bounds(t: TacticalView) {
  const all = [...fieldSquares(t), ...t.combatants.map((c) => c.square), ...t.bodies.map((b) => b.square)];
  if (!all.length) return { x0: 0, y0: 0, x1: 0, y1: 0 };
  const xs = all.map((s) => s[0]);
  const ys = all.map((s) => s[1]);
  return { x0: Math.min(...xs), y0: Math.min(...ys), x1: Math.max(...xs), y1: Math.max(...ys) };
}

export const enemiesOf = (t: TacticalView) => t.combatants.filter((c) => c.side === "monsters" && c.able);

/** Whether an attack's weapon is enchanted: the engine names those by instance, not by catalog id. */
const enchanted = (a: { weapon_id: string | null }) => !!a.weapon_id?.startsWith("magic-item-");

/**
 * The best attack the preview offers: a back-stab first, then melee, then a missile; and of those, an
 * enchanted weapon before a plain one in the other hand, which some monsters take no harm from.
 */
export function bestAttack(p: TacticalTurnPreview, target?: string) {
  const options = p.attacks.filter((a) => !target || a.target_id === target);
  return [...options].sort((a, b) => Number(!!b.back_stab) - Number(!!a.back_stab) || Number(b.kind === "melee") - Number(a.kind === "melee") || Number(enchanted(b)) - Number(enchanted(a)))[0] ?? null;
}

export function attackCommand(characterId: string, a: TacticalTurnPreview["attacks"][number]): AnyCommand {
  return {
    command_type: "take_tactical_action",
    action: { character_id: characterId, action: "attack", targets: [a.target_id], weapon_id: a.weapon_id, ammunition_id: a.ammunition_id, back_stab: !!a.back_stab },
  } as AnyCommand;
}

/**
 * How many steps each square is from the nearest of these enemies, walking: round pillars and walls,
 * through anyone standing in the way. One step away is close enough to strike. A foe just past a
 * pillar's corner touches the square but can't be struck from it, so it counts as two or more.
 */
export function stepsTo(t: TacticalView, enemies: TacticalCombatantView[]): Map<string, number> {
  const open = stepTest(t);
  const { x0, y0, x1, y1 } = bounds(t);
  const steps = new Map(enemies.map((e) => [key(e.square), 0]));
  let edge = enemies.map((e) => e.square as Square);
  for (let n = 1; edge.length; n++) {
    const next: Square[] = [];
    for (const from of edge)
      for (let dx = -1; dx <= 1; dx++)
        for (let dy = -1; dy <= 1; dy++) {
          const to: Square = [from[0] + dx, from[1] + dy];
          // One square beyond the field in view, for ground the party hasn't seen.
          if (to[0] < x0 - 1 || to[0] > x1 + 1 || to[1] < y0 - 1 || to[1] > y1 + 1 || steps.has(key(to)) || !open(to, from) || !open(from, to)) continue;
          steps.set(key(to), n);
          next.push(to);
        }
    edge = next;
  }
  return steps;
}

/** Whether a creature on one square can strike one on the other: they touch, and no wall or pillar corner is between. */
function strikes(t: TacticalView): (a: Square, b: Square) => boolean {
  const open = stepTest(t);
  return (a, b) => reach(a, b) <= 1 && open(a, b);
}

/** How many of the party, besides this member, are close enough to strike each foe. */
function engaged(t: TacticalView, id: string): Map<string, number> {
  const touch = strikes(t);
  const friends = t.combatants.filter((c) => c.side === "party" && c.able && c.id !== id);
  return new Map(enemiesOf(t).map((e) => [e.id, friends.filter((c) => touch(c.square, e.square)).length]));
}

/**
 * The offered move that brings a member nearest an enemy on foot, if it's nearer than where they
 * stand. Of the squares as near, the one the fewest foes can strike, then beside a foe the others are fighting.
 */
export function approach(t: TacticalView, p: TacticalTurnPreview, me: TacticalCombatantView): Square[] | null {
  const enemies = enemiesOf(t);
  if (!enemies.length || !p.moves.length) return null;
  const steps = stepsTo(t, enemies);
  const near = (s: Square) => steps.get(key(s)) ?? Infinity;
  const safe = p.moves.filter((m) => !m.hazards.length);
  const touch = strikes(t);
  const helped = engaged(t, me.id);
  const ranked = safe.map((move) => {
    const foes = enemies.filter((e) => touch(move.square, e.square));
    return { move, near: near(move.square), foes: foes.length, friends: Math.max(0, ...foes.map((e) => helped.get(e.id)!)) };
  });
  const best = ranked.sort((a, b) => a.near - b.near || a.foes - b.foes || b.friends - a.friends || a.move.cost - b.move.cost)[0]?.move;
  if (best && near(best.square) < near(me.square)) return pathTo(p, me.square, best.square);
  return feelOnward(t, p, me, near);
}

/** With no light and no nearer square in view: a walk into the dark, to the square nearest a foe. */
function feelOnward(t: TacticalView, p: TacticalTurnPreview, me: TacticalCombatantView, near: (s: Square) => number): Square[] | null {
  if (!t.seen) return null;
  const far = Math.floor(t.movement_left[p.character_id] ?? 0);
  const taken = new Set(t.combatants.map((c) => key(c.square)));
  const squares: Square[] = [];
  for (let dx = -far; dx <= far; dx++)
    for (let dy = -far; dy <= far; dy++) {
      const to: Square = [me.square[0] + dx, me.square[1] + dy];
      if (near(to) < near(me.square) && !taken.has(key(to))) squares.push(to);
    }
  squares.sort((a, b) => near(a) - near(b));
  for (const to of squares) {
    const walk = darkPath(t, p, me.square, to);
    if (walk) return walk.path;
  }
  return null;
}

type Fighter = { id: string; class_id: string | null; kind?: string };
/** A hired porter is no fighter: they were taken on to carry things. */
const isPorter = (m: Fighter) => m.class_id === "normal_human" && m.kind === "retainer";

/**
 * Whether Quick keeps a member where they are: a magic-user leaves the melee to the others. With
 * nobody else left to fight, holding back would only leave both sides waiting for ever.
 */
export function holdsBack(t: TacticalView, id: string, party: Fighter[]): boolean {
  const reserve = new Set(party.filter((m) => m.class_id === "magic_user" || isPorter(m)).map((m) => m.id));
  return reserve.has(id) && !shelters(t, id, party) && t.combatants.some((c) => c.side === "party" && c.able && !reserve.has(c.id));
}

/** Whether Quick keeps a member out of the fight altogether: a hired porter, while anyone else can fight. */
export function shelters(t: TacticalView, id: string, party: Fighter[]): boolean {
  const porters = new Set(party.filter(isPorter).map((m) => m.id));
  return porters.has(id) && t.combatants.some((c) => c.side === "party" && c.able && !porters.has(c.id));
}

/** A porter's turn: out of every foe's reach if there's a way, else a blow at whoever has them cornered. */
function shelterCommand(t: TacticalView, p: TacticalTurnPreview): AnyCommand {
  const id = p.character_id;
  const me = t.combatants.find((c) => c.id === id);
  const foes = enemiesOf(t);
  const touch = strikes(t);
  const inReach = (s: Square) => foes.some((f) => touch(s, f.square));
  if (me && inReach(me.square)) {
    const away = p.moves.filter((m) => !m.hazards.length && !inReach(m.square)).sort((a, b) => a.cost - b.cost);
    for (const m of away) {
      const path = pathTo(p, me.square, m.square);
      if (path && path.length > 1) return { command_type: "move_combatant", character_id: id, path } as AnyCommand;
    }
    const attack = quickAttack(t, p);
    if (attack) return attackCommand(id, attack);
  }
  return { command_type: "end_tactical_turn", character_id: id } as AnyCommand;
}

const HEALING = /^cure_(light|serious|critical)_wounds$/;

/** A declared healing spell, cast on whoever in reach has lost the most of their hit points. */
export function quickHeal(t: TacticalView, p: TacticalTurnPreview, party: { id: string; current_hp: number; max_hp: number }[]): AnyCommand | null {
  const o = p.magic.find((x) => x.action === "cast" && !x.rejection && !x.reversed && HEALING.test(x.spell_id ?? ""));
  const able = new Set(t.combatants.filter((c) => c.side === "party" && c.able).map((c) => c.id));
  const hurt = party.filter((m) => able.has(m.id) && m.current_hp < m.max_hp && o?.targets.includes(m.id));
  const worst = hurt.sort((a, b) => a.current_hp / a.max_hp - b.current_hp / b.max_hp)[0];
  return o && worst ? magicCommand(p.character_id, o, { target: worst.id }) : null;
}

/** The healing spell a hired healer offers to declare: when they, or someone beside them, are down to half their hit points. */
export function healingOffer(t: TacticalView, id: string, spells: { spell_id: string; reversed?: boolean }[], party: { id: string; current_hp: number; max_hp: number }[]): string | null {
  const spell = spells.find((s) => !s.reversed && HEALING.test(s.spell_id));
  const me = t.combatants.find((c) => c.id === id);
  if (!spell || !me) return null;
  const touch = strikes(t);
  const beside = new Set(t.combatants.filter((c) => c.side === "party" && c.able && (c.id === id || touch(me.square, c.square))).map((c) => c.id));
  return party.some((m) => beside.has(m.id) && m.current_hp > 0 && m.current_hp * 2 <= m.max_hp) ? spell.spell_id : null;
}

/** Quick's attack: the best kind the preview offers, on the foe most of the party is already fighting. */
function quickAttack(t: TacticalView, p: TacticalTurnPreview) {
  const best = bestAttack(p);
  if (!best || best.back_stab) return best;
  const others = engaged(t, p.character_id);
  const same = p.attacks.filter((a) => a.kind === best.kind && a.weapon_id === best.weapon_id && !a.back_stab);
  // Ties go to the first by id, so members who can reach the same foes choose the same one.
  return same.sort((a, b) => (others.get(b.target_id) ?? 0) - (others.get(a.target_id) ?? 0) || (a.target_id < b.target_id ? -1 : 1))[0]!;
}

/**
 * Quick: the command a plain fighter would give a member now: strike if someone is in reach, else
 * close in (unless they `hold`), else end the turn. The party sees every foe that isn't invisible, in the
 * light or not, so there's nobody to go looking for, but the way there may be dark. It plays only what the preview offers, so it never
 * fakes a rule.
 */
export function quickCommand(t: TacticalView, p: TacticalTurnPreview, hold = false): AnyCommand {
  const id = p.character_id;
  // A member who declared a spell can't strike this round: Quick casts it.
  const cast = quickCast(t, p);
  if (cast) return cast;
  const attack = quickAttack(t, p);
  if (attack) return attackCommand(id, attack);
  const me = t.combatants.find((c) => c.id === id);
  const path = me && !hold ? approach(t, p, me) : null;
  if (path && path.length > 1) return { command_type: "move_combatant", character_id: id, path } as AnyCommand;
  return { command_type: "end_tactical_turn", character_id: id } as AnyCommand;
}

/** The foes among these ids, nearest the member first. */
function foesByDistance(t: TacticalView, p: TacticalTurnPreview, ids?: string[]): TacticalCombatantView[] {
  const me = t.combatants.find((c) => c.id === p.character_id);
  const foes = enemiesOf(t).filter((c) => !ids || ids.includes(c.id));
  return me ? foes.sort((a, b) => reach(me.square, a.square) - reach(me.square, b.square)) : foes;
}

/** Spells cast at a creature to help it: these aren't aimed at foes first, and Quick leaves them to the player. */
export const FRIENDLY_SPELL = /cure|heal|bless|haste|invisib|resist|protection|remove|neutrali|raise|growth|strength|fly|water_breathing|speak|detect|purify|create/;

/** Whether an option matches the declaration, including an unavailable option: a memorized spell, or a scroll to read. */
export function matchesDeclaration(t: TacticalView, id: string, o: MagicOption): boolean {
  if (o.action === "cast") return true;
  const d = t.declarations[id] as { item_id?: string | null } | undefined;
  return o.action === "use_item" && !!d?.item_id && o.item_id === d.item_id;
}

/** A spell's modes that take a group first (sleep's 2d8 Hit Dice, not its one creature of 4+1), for Quick. */
const GROUP_MODES = ["hd_budget", "group"];
const byMode = <T extends { spell_mode: string | null }>(options: T[]) => [...options].sort((a, b) => Number(GROUP_MODES.includes(b.spell_mode ?? "")) - Number(GROUP_MODES.includes(a.spell_mode ?? "")));

/** A declared spell cast at a creature, at the nearest foe it can take. Spells on friends alone are left to the player. */
export function quickCast(t: TacticalView, p: TacticalTurnPreview): AnyCommand | null {
  for (const o of byMode(p.magic)) {
    if (o.rejection || !matchesDeclaration(t, p.character_id, o) || o.aim || FRIENDLY_SPELL.test(o.spell_id ?? "")) continue;
    const foe = foesByDistance(t, p, o.targets)[0];
    if (foe) return magicCommand(p.character_id, o, { target: foe.id });
  }
  return null;
}

/**
 * A declared spell aimed at squares (a fireball, a web, a lightning bolt): aimed at the nearest foe the
 * area preview accepts, catching foes and no member of the party. With the area, for playback.
 */
export async function quickAimedCast(api: BxApi, sessionId: string, t: TacticalView, p: TacticalTurnPreview): Promise<{ command: AnyCommand; area: Square[] } | null> {
  const foes = foesByDistance(t, p).slice(0, 6);
  const party = new Set(t.combatants.filter((c) => c.side === "party").map((c) => c.id));
  for (const o of byMode(p.magic)) {
    if (o.rejection || !matchesDeclaration(t, p.character_id, o) || !o.aim || FRIENDLY_SPELL.test(o.spell_id ?? "")) continue;
    for (const f of foes) {
      // A line runs from the nearest foe toward the farthest.
      const far = foes.at(-1)!;
      const toward: Square | null = o.aim.kind === "line" ? (far === f ? [f.square[0], f.square[1] + 1] : [far.square[0], far.square[1]]) : null;
      const command = magicCommand(p.character_id, o, { aim: [f.square[0], f.square[1]], toward });
      const body = (command as unknown as { action: never }).action;
      const a = await api.call("preview_tactical_area", { path: { session_id: sessionId }, body });
      if (a.rejections.length || a.affected.some((id) => party.has(id)) || !a.affected.some((id) => foes.some((x) => x.id === id))) continue;
      return { command, area: a.squares.map((q) => [q[0], q[1]] as Square) };
    }
  }
  return null;
}

/** Quick for one member: a declared spell (aimed ones need the area preview), else strike, close in or end the turn. */
export async function quickTurn(api: BxApi, sessionId: string, t: TacticalView, p: TacticalTurnPreview, party: PlayerView["party"] = []): Promise<{ command: AnyCommand; area: Square[] | null }> {
  const cast = quickHeal(t, p, party) ?? quickCast(t, p);
  if (cast) return { command: cast, area: null };
  const aimed = await quickAimedCast(api, sessionId, t, p).catch(() => null);
  if (aimed) return aimed;
  if (shelters(t, p.character_id, party)) return { command: shelterCommand(t, p), area: null };
  return { command: quickCommand(t, p, holdsBack(t, p.character_id, party)), area: null };
}

export async function turnPreview(api: BxApi, sessionId: string, characterId: string, battle?: TacticalView) {
  const path = { session_id: sessionId };
  const preview = await api.call("preview_tactical_turn", { path: { ...path, character_id: characterId } });
  // The turn preview tries one creature at a time. A volley needs one
  // target per missile, even when they all hit the same creature. Validate
  // each visible foe using the engine's full action preview before offering it.
  for (const option of preview.magic) {
    if (option.rejection?.code !== "magic.cast.target_count" || option.aim || option.targets.length) continue;
    const count = Number(option.rejection.params.expected);
    if (!Number.isSafeInteger(count) || count < 2) continue;
    battle ??= tacticalOf(await api.call("get_player_view", {path})) ?? undefined;
    if (!battle || !matchesDeclaration(battle, characterId, option)) continue;
    const targets: string[] = [];
    let refusal;
    for (const foe of foesByDistance(battle, preview)) {
      const body = magicCommand(characterId, option, {targets: Array(count).fill(foe.id)}).action;
      const check = await api.call("preview_tactical_area", {path, body});
      if (!check.rejections.length) targets.push(foe.id);
      else refusal ??= check.rejections[0];
    }
    const volley: MagicOption = option;
    volley.targetCount = count;
    volley.targets = targets;
    volley.rejection = targets.length ? null : refusal ?? null;
  }
  return preview;
}

/** The next command for the whole party under Quick: open the round, then each member in turn, or the one named. */
export async function quickPartyCommand(api: BxApi, sessionId: string, v: PlayerView, member?: string): Promise<AnyCommand | null> {
  const t = tacticalOf(v);
  if (!t) return null;
  if (!t.round_open) return { command_type: "declare_tactical_round", declarations: [] } as AnyCommand;
  const id = member ?? t.acting[0];
  if (!id) return { command_type: "end_tactical_turn" } as AnyCommand;
  const cmd = (await quickTurn(api, sessionId, t, await turnPreview(api, sessionId, id, t), v.party)).command;
  // A move the engine took but that left the member where they were, with the movement they had
  // (it happens beside a foe on some fields): sending it again would go round for ever, so end the turn.
  const me = t.combatants.find((c) => c.id === id);
  const sig = cmd.command_type === "move_combatant" ? `${sessionId}|${t.round}|${id}|${me?.square}|${t.movement_left?.[id]}|${JSON.stringify((cmd as { path?: unknown }).path)}` : null;
  if (sig && sig === lastQuickMove) return { command_type: "end_tactical_turn", character_id: id } as AnyCommand;
  lastQuickMove = sig;
  return cmd;
}
/** The last move Quick sent, to catch one that changed nothing. */
let lastQuickMove: string | null = null;

/**
 * The ruleset a new game starts with: the module's, with every battle on the grid (BX has no other
 * battle screen). Each member takes a whole turn, Gold Box style, unless the module says otherwise.
 * Hirelings make no loyalty check after an adventure, though they may still desert in peril.
 */
export function rulesetFor(module: RulesetInput | null | undefined): RulesetInput {
  return { retainer_adventure_checks: false, ...(module ?? {}), combat_mode: "tactical", tactical_side_turns: module?.tactical_side_turns ?? "combatants" };
}

// The Gold Box controls (T4) -------------------------------------------------------------------------

export type TurnPreview = TacticalTurnPreview;
export type MagicOption = TacticalTurnPreview["magic"][number] & { targetCount?: number };

/** The steps a cursor key takes on the field: numpad digits and the keys that share them. */
export const CURSOR_KEYS: Record<string, Square> = {
  ArrowUp: [0, -1],
  ArrowDown: [0, 1],
  ArrowLeft: [-1, 0],
  ArrowRight: [1, 0],
  Numpad8: [0, -1],
  Numpad2: [0, 1],
  Numpad4: [-1, 0],
  Numpad6: [1, 0],
  Numpad7: [-1, -1],
  Numpad9: [1, -1],
  Numpad1: [-1, 1],
  Numpad3: [1, 1],
  Home: [-1, -1],
  PageUp: [1, -1],
  End: [-1, 1],
  PageDown: [1, 1],
};

const FACE: Record<string, Square> = { north: [0, -1], northeast: [1, -1], east: [1, 0], southeast: [1, 1], south: [0, 1], southwest: [-1, 1], west: [-1, 0], northwest: [-1, -1] };

/** The three squares behind a combatant, as it faces: where a thief stands to back-stab it. */
export function rearArc(c: Pick<TacticalCombatantView, "square" | "facing">): Square[] {
  const [fx, fy] = FACE[c.facing] ?? [0, 1];
  const [x, y] = c.square;
  // Behind, and the squares either side of behind (a quarter turn each way of the reversed facing).
  const back: Square = [-fx, -fy];
  const turn = (v: Square, s: number): Square => {
    const a = Math.atan2(v[1], v[0]) + (s * Math.PI) / 4;
    return [Math.round(Math.cos(a)), Math.round(Math.sin(a))];
  };
  return [back, turn(back, 1), turn(back, -1)].map(([dx, dy]) => [x + dx, y + dy] as Square);
}

/** Every creature an Attack can name: the monsters, then the bodies, each once, in the preview's order. */
export function attackTargets(p: TacticalTurnPreview): string[] {
  return [...new Set([...p.attacks.map((a) => a.target_id), ...p.body_attacks.map((a) => a.target_id)])];
}

/** The best way to strike a target: a living monster's best attack, or a blow at a body. */
export function strikeCommand(characterId: string, p: TacticalTurnPreview, target: string): AnyCommand | null {
  const a = bestAttack(p, target);
  if (a) return attackCommand(characterId, a);
  const b = p.body_attacks.find((x) => x.target_id === target && x.kind === "melee") ?? p.body_attacks.find((x) => x.target_id === target);
  if (!b) return null;
  return { command_type: "take_tactical_action", action: { character_id: characterId, action: "attack", targets: [target], weapon_id: b.weapon_id, ammunition_id: b.ammunition_id } } as AnyCommand;
}

/** The command that readies an item in a fight: free under that rule, else the member's action. */
export function readyCommand(characterId: string, itemId: string, free: boolean): AnyCommand {
  return (free ? { command_type: "ready_item", character_id: characterId, item_id: itemId } : { command_type: "take_tactical_action", action: { character_id: characterId, action: "ready_item", item_id: itemId } }) as AnyCommand;
}

/** A magic option's command, with its target or aim. */
export function magicCommand(characterId: string, o: MagicOption, opts: { targets?: string[]; target?: string | null; aim?: Square | null; toward?: Square | null } = {}): TakeTacticalAction {
  return {
    command_type: "take_tactical_action",
    action: {
      character_id: characterId,
      action: o.action,
      targets: opts.targets ?? (opts.target ? Array(o.targetCount ?? 1).fill(opts.target) : []),
      spell_id: o.spell_id,
      spell_mode: o.spell_mode,
      reversed: o.reversed,
      item_id: o.item_id,
      aim: opts.aim ?? null,
      toward: opts.toward ?? null,
    },
  };
}

/** Whether a magic option can be taken now in some way: untargeted, at a target, or aimed. */
export function magicUsable(o: MagicOption): boolean {
  return o.accepted_untargeted || o.targets.length > 0 || (!!o.aim && !o.rejection);
}

/** Under individual initiative, a round has an order of everyone the party sees and no side acting. */
export function individualInitiative(t: TacticalView): boolean {
  return t.order.length > 0 && t.side_acting == null;
}
