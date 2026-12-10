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

/** The best attack the preview offers: a back-stab first, then melee, then a missile. */
export function bestAttack(p: TacticalTurnPreview, target?: string) {
  const options = p.attacks.filter((a) => !target || a.target_id === target);
  return [...options].sort((a, b) => Number(!!b.back_stab) - Number(!!a.back_stab) || Number(b.kind === "melee") - Number(a.kind === "melee"))[0] ?? null;
}

export function attackCommand(characterId: string, a: TacticalTurnPreview["attacks"][number]): AnyCommand {
  return {
    command_type: "take_tactical_action",
    action: { character_id: characterId, action: "attack", targets: [a.target_id], weapon_id: a.weapon_id, ammunition_id: a.ammunition_id, back_stab: !!a.back_stab },
  } as AnyCommand;
}

/** The offered move that brings a member nearest an enemy, if it's nearer than where they stand. */
export function approach(p: TacticalTurnPreview, me: TacticalCombatantView, enemies: TacticalCombatantView[]): Square[] | null {
  if (!enemies.length || !p.moves.length) return null;
  const near = (s: Square) => Math.min(...enemies.map((e) => reach(s, e.square)));
  const safe = p.moves.filter((m) => !m.hazards.length);
  const best = [...safe].sort((a, b) => near(a.square) - near(b.square) || a.cost - b.cost)[0];
  if (!best || near(best.square) >= near(me.square)) return null;
  return pathTo(p, me.square, best.square);
}

/**
 * Quick: the command a plain fighter would give a member now: strike if someone is in reach, else
 * close in, else end the turn. It plays only what the preview offers, so it never fakes a rule.
 */
export function quickCommand(t: TacticalView, p: TacticalTurnPreview): AnyCommand {
  const id = p.character_id;
  const attack = bestAttack(p);
  if (attack) return attackCommand(id, attack);
  const me = t.combatants.find((c) => c.id === id);
  const path = me ? approach(p, me, enemiesOf(t)) : null;
  if (path && path.length > 1) return { command_type: "move_combatant", character_id: id, path } as AnyCommand;
  return { command_type: "end_tactical_turn", character_id: id } as AnyCommand;
}

export async function turnPreview(api: BxApi, sessionId: string, characterId: string) {
  return api.call("preview_tactical_turn", { path: { session_id: sessionId, character_id: characterId } });
}

/** The next command for the whole party under Quick: open the round, then each member in turn. */
export async function quickPartyCommand(api: BxApi, sessionId: string, v: PlayerView): Promise<AnyCommand | null> {
  const t = tacticalOf(v);
  if (!t) return null;
  if (!t.round_open) return { command_type: "declare_tactical_round", declarations: [] } as AnyCommand;
  const id = t.acting[0];
  if (!id) return { command_type: "end_tactical_turn" } as AnyCommand;
  return quickCommand(t, await turnPreview(api, sessionId, id));
}

/**
 * The ruleset a new game starts with: the module's, with the player's choice of battle style over it
 * ("tactical", "abstract", or "" for the module's). On the grid BX gives each member a whole turn, Gold
 * Box style, unless the module says otherwise.
 */
export function rulesetFor(module: RulesetInput | null | undefined, style: string): RulesetInput | null {
  const r: RulesetInput = { ...(module ?? {}) };
  if (style === "tactical" || style === "abstract") r.combat_mode = style;
  if (r.combat_mode === "tactical") r.tactical_side_turns ??= "combatants";
  return Object.keys(r).length ? r : null;
}
