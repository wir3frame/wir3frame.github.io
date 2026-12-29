// Fighting at long range (WILDERNESS-PLAN W2): the rules side, with no DOM. A fight in the open starts in
// osrlib's ranks and distances, and moves to the grid once a group comes within 120 feet. The party
// follows one plan each round, and any member can be given other orders. What each may do comes from
// bxapi's round preview, never from here.
import type { MemberView, PlayerView } from "../engine/api";
import type { BattleCandidateInput, BattleDeclarationInput, BattleRoundPreview, EncounterGroupView, Rejection } from "../engine/bxapi";

export type Orders = BattleDeclarationInput;
export type PlanId = "shoot" | "advance" | "hold" | "withdraw" | "run";

export const PLANS: { id: PlanId; name: string; key: string; hint: string }[] = [
  { id: "shoot", name: "Shoot", key: "s", hint: "Everyone in range shoots, and those with a bow or sling in the pack take it out. The rest hold." },
  { id: "advance", name: "Advance", key: "a", hint: "Everyone closes in. The fight moves to the battle grid at 120 feet." },
  { id: "hold", name: "Hold", key: "h", hint: "Stand and let them come." },
  { id: "withdraw", name: "Withdraw", key: "w", hint: "Fall back together, facing them." },
  { id: "run", name: "Run", key: "r", hint: "Turn and leave the fight. They may give chase, for days." },
];

/** One thing a member could do this round. */
export interface Choice {
  key: string;
  label: string;
  orders: Orders;
  /** Why the engine would refuse it, or null when it wouldn't. */
  why: Rejection | null;
}

type Raw = { template?: { id?: string; item_type?: string; qualities?: string[]; fired_by?: string[] } };

export const standing = (v: PlayerView): EncounterGroupView[] => (v.encounter?.groups ?? []).filter((g) => !g.fled && g.count > 0);

/** The groups still in the fight, nearest first. */
export function nearestFirst(v: PlayerView): EncounterGroupView[] {
  return standing(v).sort((a, b) => (a.distance_feet ?? Infinity) - (b.distance_feet ?? Infinity));
}

/** The missile weapons in a member's hands. */
function missiles(m: MemberView): string[] {
  const wielded = (m.inventory as { wielded?: Raw[] }).wielded ?? [];
  return [...new Set(wielded.filter((w) => w.template?.id && w.template.item_type === "weapon" && w.template.qualities?.includes("missile")).map((w) => w.template!.id!))];
}

/** A bow, crossbow or sling in a member's pack, with something to shoot from it. */
function packed(m: MemberView): string | null {
  const items = (m.inventory as { items?: Raw[] }).items ?? [];
  const only = (r: Raw) => r.template?.item_type === "weapon" && !!r.template.qualities?.includes("missile") && !r.template.qualities.includes("melee");
  return items.find((i) => only(i) && items.some((a) => a.template?.fired_by?.includes(i.template!.id!)))?.template?.id ?? null;
}

/** Whether a member already holds a weapon made for shooting. */
const armed = (m: MemberView) => ((m.inventory as { wielded?: Raw[] }).wielded ?? []).some((w) => w.template?.qualities?.includes("missile") && !w.template.qualities.includes("melee"));

interface Usage {
  id: string;
  reversed: boolean;
  label: string;
  mode: NonNullable<PlayerView["spell_modes"][string]>[number];
}

/** The spells a member holds in memory, one entry for each way of casting each. */
function spells(m: MemberView, v: PlayerView): Usage[] {
  const out = new Map<string, Usage>();
  for (const c of m.memorized_spells as { spell_id: string; reversed?: boolean }[]) {
    const reversed = !!c.reversed;
    const modes = (reversed ? v.reversed_spell_modes : v.spell_modes)[c.spell_id] ?? [];
    const name = (reversed ? v.reversed_spell_names : v.spell_names)[c.spell_id] ?? c.spell_id;
    for (const mode of modes) out.set(`${c.spell_id}:${reversed}:${mode.key}`, { id: c.spell_id, reversed, label: modes.length > 1 ? `${name}, ${mode.display_name}` : name, mode });
  }
  return [...out.values()];
}

const cast = (id: string, s: Usage): Orders => ({ character_id: id, action: "cast", spell_id: s.id, spell_mode: s.mode.key, reversed: s.reversed });

/** What to ask the preview about: every shot and spell of every member who has orders to give. */
export function candidates(v: PlayerView): BattleCandidateInput[] {
  const groups = standing(v);
  const ids = groups.map((g) => g.id);
  if (!ids.length) return [];
  const foes = groups.flatMap((g) => g.members.filter((x) => x.status === "alive").map((x) => x.id));
  const friends = v.party.filter((p) => !p.conditions.includes("dead")).map((p) => p.id);
  const shots: BattleCandidateInput[] = [];
  const magic: BattleCandidateInput[] = [];
  for (const id of v.encounter!.declarers) {
    const m = v.party.find((p) => p.id === id);
    if (!m) continue;
    for (const weapon_id of missiles(m)) shots.push({ declaration: { character_id: id, action: "attack", weapon_id }, target_field: "target_group_id", target_ids: ids });
    for (const s of spells(m, v)) {
      if (s.mode.target_group !== "none") magic.push({ declaration: cast(id, s), target_field: "target_group_id", target_ids: ids });
      else if (s.mode.max_targets !== 0) magic.push({ declaration: cast(id, s), target_field: "targets", target_ids: [...friends, ...foes].slice(0, 100) });
    }
  }
  return [...shots, ...magic].slice(0, 64); // the preview takes no more
}

const flat = (x: Orders) => [x.action, x.weapon_id ?? "", x.item_id ?? "", x.spell_id ?? "", x.spell_mode ?? "", x.reversed ? "r" : "", x.move ?? ""].join("|");
export const keyOf = (x: Orders) => [flat(x), x.target_group_id ?? "", (x.targets ?? []).join(",")].join("|");

/** What a member could do this round, with the engine's answer to each. */
export function choices(m: MemberView, v: PlayerView, preview: BattleRoundPreview | null): Choice[] {
  const enc = v.encounter!;
  const groups = nearestFirst(v);
  const out: Choice[] = [];
  const add = (label: string, orders: Orders, why: Rejection | null = null) => out.push({ key: keyOf(orders), label, orders, why });
  const judged = (x: Orders) => preview?.candidates.find((c) => c.candidate.declaration.character_id === m.id && flat(c.candidate.declaration as Orders) === flat(x))?.rejections;
  const at = (g: EncounterGroupView) => (groups.length > 1 ? ` at the ${g.count === 1 ? g.label : g.label_plural}` : "");
  const thrown = (id: string) => !!((m.inventory as { wielded?: Raw[] }).wielded ?? []).find((w) => w.template?.id === id)?.template?.qualities?.includes("melee");
  for (const weapon_id of missiles(m)) {
    const base: Orders = { character_id: m.id, action: "attack", weapon_id };
    const answer = judged(base);
    for (const g of groups) add(`${thrown(weapon_id) ? "Throw" : "Shoot"} the ${v.item_names[weapon_id] ?? weapon_id}${at(g)}`, { ...base, target_group_id: g.id }, answer?.[g.id]?.[0] ?? null);
  }
  for (const s of spells(m, v)) {
    const base = cast(m.id, s);
    const answer = judged(base);
    if (s.mode.max_targets === 0) add(`Cast ${s.label}`, base);
    else if (s.mode.target_group !== "none") {
      for (const g of groups) add(`Cast ${s.label}${at(g)}`, { ...base, target_group_id: g.id }, answer?.[g.id]?.[0] ?? null);
      if (s.mode.target_group === "optional" && s.mode.min_targets === 0) add(`Cast ${s.label} on the party`, base);
    } else if (answer) {
      const ok = (id: string) => answer[id]?.length === 0;
      if (s.mode.one_target_per_missile) {
        const n = m.mode_missile_counts[s.id]?.[s.mode.key] ?? 1;
        for (const g of groups) {
          const ids = g.members.filter((x) => x.status === "alive" && ok(x.id)).map((x) => x.id);
          if (ids.length) add(`Cast ${s.label}${at(g)}`, { ...base, targets: Array.from({ length: n }, (_, i) => ids[i % ids.length]!) });
        }
      } else {
        for (const g of groups) {
          const one = g.members.find((x) => x.status === "alive" && ok(x.id));
          if (one) add(`Cast ${s.label} at ${g.count === 1 ? `the ${g.label}` : `one of the ${g.label_plural}`}`, { ...base, targets: [one.id] });
        }
        for (const p of v.party) if (ok(p.id)) add(`Cast ${s.label} on ${p.id === m.id ? "self" : p.name}`, { ...base, targets: [p.id] });
      }
    }
  }
  for (const o of enc.ready_items[m.id] ?? [])
    if (!o.rejections.length) add(`Ready the ${v.item_names[o.item_id] ?? o.item_id.replace(/_/g, " ")}`, { character_id: m.id, action: "ready_item", item_id: o.item_id });
  if (enc.turn_undead_rejections[m.id]?.length === 0 && groups.some((g) => g.categories.includes("undead"))) add("Turn undead", { character_id: m.id, action: "turn_undead" });
  if (groups[0] && !enc.immobile.includes(m.id)) add("Close in", { character_id: m.id, action: "move", move: "close", target_group_id: groups[0].id });
  add("Hold", { character_id: m.id, action: "hold" });
  return out;
}

/** What a plan has a member do: the first of their choices that fits it, else hold. */
export function follow(plan: PlanId, m: MemberView, v: PlayerView, options: Choice[]): Orders {
  const hold: Orders = { character_id: m.id, action: "hold" };
  if (v.encounter!.immobile.includes(m.id) && plan !== "shoot") return hold;
  switch (plan) {
    case "shoot": {
      const shot = options.find((c) => c.orders.action === "attack" && !c.why)?.orders;
      const bow = shot || armed(m) ? null : packed(m);
      return shot ?? options.find((c) => bow && c.orders.item_id === bow && c.orders.action === "ready_item")?.orders ?? hold;
    }
    case "advance":
      return options.find((c) => c.orders.action === "move")?.orders ?? hold;
    case "withdraw":
      return { character_id: m.id, action: "move", move: "fighting_withdrawal" };
    case "run":
      return { character_id: m.id, action: "move", move: "retreat" };
    default:
      return hold;
  }
}

/** The round's orders: the plan for everyone, but a member's own where the engine still allows it. */
export function roundOrders(plan: PlanId, own: ReadonlyMap<string, string>, v: PlayerView, preview: BattleRoundPreview | null): Orders[] {
  // A move by all is a formation's. One member doing something else would leave the rest to run alone.
  const together = plan === "withdraw" || plan === "run";
  return v.encounter!.declarers.flatMap((id) => {
    const m = v.party.find((p) => p.id === id);
    if (!m) return [];
    const options = choices(m, v, preview);
    const mine = together ? undefined : options.find((c) => c.key === own.get(id) && !c.why);
    return [mine?.orders ?? follow(plan, m, v, options)];
  });
}

/**
 * The plan when the player leaves the round to the game: shoot while anyone can, else let them come,
 * and go to them if they aren't coming.
 */
export function quickPlan(v: PlayerView, preview: BattleRoundPreview | null, last: number | null): PlanId {
  if (roundOrders("shoot", new Map(), v, preview).some((x) => x.action !== "hold")) return "shoot";
  const near = nearestFirst(v)[0]?.distance_feet ?? 0;
  return last !== null && near >= last ? "advance" : "hold";
}
