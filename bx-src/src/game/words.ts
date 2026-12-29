// Words for the player. osrlib's messages name party members and monsters by session id
// ("character-0001"), and its refusals are codes with parameters, so BX puts names in and writes
// the refusals out.
import type { PlayerView, Rejection } from "../engine/api";

/** Display names for the ids in a view: party members by name, monsters by their group's label. */
export function namesOf(view: PlayerView | null): Map<string, string> {
  const names = new Map<string, string>();
  if (!view) return names;
  for (const m of view.party) names.set(m.id, m.name);
  for (const g of view.encounter?.groups ?? []) {
    names.set(g.id, `the ${g.count === 1 ? g.label : g.label_plural}`);
    const many = g.members.length > 1;
    g.members.forEach((m, i) => names.set(m.id, many ? `${g.label} ${i + 1}` : g.label));
  }
  return names;
}

/** Copper pieces in words: "2 gp", "5 sp", "3 gp 4 sp". */
export function money(cp: number): string {
  const parts = [
    [Math.floor(cp / 100), "gp"],
    [Math.floor((cp % 100) / 10), "sp"],
    [cp % 10, "cp"],
  ] as const;
  return (
    parts
      .filter(([n]) => n)
      .map(([n, c]) => `${n} ${c}`)
      .join(" ") || "nothing"
  );
}

/** osrlib's terrains, as a traveller would say them. */
const COUNTRY: Record<string, string> = {
  clear: "open country",
  grassland: "grassland",
  settled: "farmland",
  city: "city streets",
  forest: "the woods",
  hills: "the hills",
  barren: "barren land",
  desert: "the desert",
  jungle: "the jungle",
  swamp: "the swamp",
  mountains: "the mountains",
};

/** How a meeting ended, and the mood of whoever was met. */
const ENDED: Record<string, string> = {
  evaded: "The party gets away.",
  escaped: "The party gets away.",
  departed: "They go their separate ways.",
  victory: "The field is the party's.",
};
const BEARING: Record<string, string> = {
  attacks: "They attack!",
  hostile: "They look hostile.",
  uncertain: "They hold back, unsure of the party.",
  indifferent: "They pay the party little heed.",
  friendly: "They seem friendly.",
};

const ID = /\b(?:character|monster|group|npc)-\d{4}\b/g;
const SEARCH_WORDS: Record<string, string> = { secret_doors: "secret doors", room_traps: "traps", construction: "unusual construction" };

/** Replace the session ids in `text` with names, and capitalize the sentence. */
export function named(text: string, names: Map<string, string>): string {
  const out = plain(text, names);
  return out.charAt(0).toUpperCase() + out.slice(1);
}

/** As `named`, without capitalizing: for values set inside a sentence. */
function plain(text: string, names: Map<string, string>): string {
  // osrlib tags a group with its id in brackets, "3 goblins (group-0001)": the name is already there.
  return text
    .replace(/ \((?:group|monster)-\d{4}\)/g, "")
    // The map shows where the party is, so the log leaves out the hex's number.
    .replace(/^The party reaches hex \d{4}, (?:(.+) \((\w+)\)|(\w+))\.$/, (_, name: string | undefined, on: string, plainly: string) => `The party reaches ${name ? `${name}, in ${COUNTRY[on] ?? on}` : (COUNTRY[plainly] ?? plainly)}.`)
    .replace(/^The party gets its bearings on hex \d{4}\.$/, "The party gets its bearings.")
    .replace(/^The party gets its bearings on hex \d{4}\. It thought it was on hex \d{4}\.$/, "The party gets its bearings. It had lost its way, and puts its map right.")
    .replace(/^The encounter ends \((\w+)\)\.$/, (all, how: string) => ENDED[how] ?? all)
    .replace(/^The monsters' bearing: (\w+)\.$/, (all, how: string) => BEARING[how] ?? all)
    // The game calls osrlib's retainers hirelings.
    .replace(/\bretainer(s?)\b/g, "hireling$1")
    // Pay and shares come in copper pieces, "64285 cp".
    .replace(/\b(\d{2,}) cp\b/g, (_, cp: string) => money(Number(cp)))
    .replace(/\b(monster-\d{4}) \([a-z_]+\)/g, "$1")
    .replace(/ searches \((secret_doors|room_traps|construction)\)/g, (_, k: string) => ` searches for ${SEARCH_WORDS[k]}`)
    .replace(/ finds: ([^.]+)\./g, (_, list: string) => ` finds ${list.split(/,\s*/).map(found).join(" and ")}.`)
    .replace(/ begins casting ([a-z_]+)/g, (_, spell: string) => ` begins casting ${spell.replace(/_/g, " ")}`)
    .replace(/ casts ([a-z_]+) \[([^\]]+)\]/g, (_, spell: string, mode: string) => ` casts ${spell.replace(/_/g, " ")} (${mode.toLowerCase()})`)
    // "the goblin monster-0003": the name already says goblin ("goblin 1"), so say it once. A named
    // foe's label is the name itself ("the Gorrash the Chained monster-0007"): say just the name.
    .replace(/(^|[^\n]*?)(monster-\d{4})\b/g, (all, before: string, id: string) => {
      const name = names.get(id);
      if (!name) return all;
      const words = before.split(" ");
      // The words before the id end with a space: the label is the last 1 to 4 of them, after a "the".
      if (words.pop() !== "") return all;
      for (let n = 1; n <= 4 && n < words.length; n++) {
        const label = words.slice(-n).join(" ");
        const the = words[words.length - n - 1]!;
        if (!/^[Tt]he$/.test(the) || !name.toLowerCase().startsWith(label.toLowerCase())) continue;
        const head = words.slice(0, -n - 1).join(" ");
        return `${head}${head ? " " : ""}${/^[A-Z]/.test(label) ? "" : `${the} `}${name}`;
      }
      return all;
    })
    .replace(ID, (id) => names.get(id) ?? id);
}

/** One thing a search turned up, as osrlib writes it ("secret_door:east"), in words. */
function found(token: string): string {
  const [kind = token, where] = token.split(":");
  const thing = kind === "secret_door" ? "a secret door" : `a ${kind.replace(/_/g, " ")}`;
  return where && where in DIR_WORD ? `${thing} to the ${where}` : where ? `${thing} (${where.replace(/_/g, " ")})` : thing;
}

/**
 * The day's meals, told once: osrlib says for each member that they ate, or had nothing to eat. A day of
 * flight for six members would otherwise be a dozen lines alike.
 */
export function condense(messages: string[], living: readonly string[]): string[] {
  const out: string[] = [];
  const at = new Map<string, { index: number; ids: string[] }>();
  for (const m of messages) {
    // A meal or a night's rest "heals" the unhurt too.
    if (/ regains 0 hit points\b/.test(m)) continue;
    const same = /^(character-\d{4}) (has no (?:food|water) for the day|consumes the day's (?:food|water))\.$/.exec(m);
    if (!same) {
      out.push(m);
      // Another day of the clock starts another tally.
      if (/^Dawn breaks/.test(m)) at.clear();
      continue;
    }
    const [, id, what] = same as unknown as [string, string, string];
    const tally = at.get(what) ?? { index: out.length, ids: [] };
    if (!tally.ids.length) {
      at.set(what, tally);
      out.push("");
    }
    tally.ids.push(id);
    const who = tally.ids;
    const lacks = what.startsWith("has no");
    const thing = what.includes("water") ? "water" : "food";
    if (who.length === 1) out[tally.index] = m;
    else if (living.length && living.every((x) => who.includes(x))) out[tally.index] = lacks ? `Nobody has ${thing} for the day.` : `The party ${thing === "food" ? "eats" : "drinks"} its day's ${thing}.`;
    else out[tally.index] = `${who.slice(0, -1).join(", ")} and ${who.at(-1)} ${lacks ? `have no ${thing} for the day` : `${thing === "food" ? "eat" : "drink"} the day's ${thing}`}.`;
  }
  return out;
}

/** Whether the log says a message: each member's hit points after every wound are on the party panel. */
export const worthSaying = (m: string) => !/^character-\d{4} is at -?\d+\/\d+ hit points\.$/.test(m);

type Params = Record<string, unknown>;
const REASONS: Record<string, string | ((p: Params) => string)> = {
  // Moving and doors
  "exploration.move.blocked": "Something blocks the way.",
  "exploration.move.cannot_move": "The party can't move.",
  "exploration.door.no_door": "There's no door there.",
  "exploration.door.stuck": "The door is stuck. Try to force it open.",
  "exploration.door.locked": "The door is locked.",
  "exploration.door.already_open": "The door is already open.",
  "exploration.door.already_closed": "The door is already closed.",
  "exploration.door.not_stuck": "The door isn't stuck.",
  "exploration.door.wedged": "The door is wedged shut with a spike.",
  "exploration.door.held": "Magic holds the door shut.",
  "exploration.door.wizard_locked": "A wizard lock seals the door.",
  "exploration.door.gate_refused": "The door won't open for the party.",
  "exploration.door.no_spike": "Nobody carries an iron spike.",
  "exploration.lock.not_a_thief": "Only a thief can pick a lock.",
  "exploration.lock.no_tools": "Picking a lock needs thieves' tools.",
  "exploration.lock.not_locked": "The door isn't locked.",
  "exploration.lock.locked_out": "Already failed this lock: try again after gaining a level.",
  "exploration.lock.wizard_locked": "A wizard lock can't be picked.",
  "exploration.listen.already_tried": "Already listened at this door.",
  // Searching and treasure
  "exploration.search.already_tried": "Already searched here for that.",
  "exploration.action.requires_light": "It's too dark: the party needs a light.",
  "exploration.trap.not_a_thief": "Only a thief can do that.",
  "exploration.trap.already_resolved": "That trap is already dealt with.",
  "exploration.feature.guarded": "Monsters guard it.",
  "exploration.feature.emptied": "It's empty.",
  "exploration.feature.not_usable": "There's nothing to do with it.",
  "exploration.feature.nobody_able_to_act": "Nobody can act.",
  "exploration.feature.gate_refused": (p) => String(p.refusal || "Nothing happens."),
  "exploration.feature.unknown": "There's nothing like that here.",
  "exploration.stairs.none": "There are no stairs here.",
  "exploration.travel.not_at_entrance": "The way out is at the entrance.",
  // On the hex map
  "travel.direction.off_map": "The map ends there.",
  "travel.direction.water": "Water bars the way.",
  "travel.day.spent": "The day's march is done: make camp.",
  "travel.day.rest_owed": "The party must rest a full day before it can force another march.",
  "travel.map.use_road": "Set out and travel there on the map.",
  "travel.site.none_here": "There's no way in here.",
  "travel.town.none_here": "There's no town here.",
  // Light
  "exploration.light.already_burning": "A light is already burning.",
  "exploration.light.no_flame": "Lighting it needs a tinder box or a flame.",
  "exploration.light.not_a_source": "That doesn't give light.",
  "exploration.light.not_burning": "Nothing is burning.",
  "exploration.item.not_carried": "Not carried.",
  // Encounters
  "encounter.evade.nothing_to_drop": (p) => `The party has no ${String(p.drop ?? "goods")} to drop.`,
  "encounter.evade.cannot_move": "The party can't move.",
  "encounter.evade.already_evading": "The party is already running.",
  "encounter.evade.caught": "They've caught the party: there's no running now.",
  "encounter.evade.surprised": "The party is caught off guard, with nowhere to hide.",
  "encounter.part_ways.not_calm": "They aren't calm enough to be left.",
  "encounter.part_ways.mid_pursuit": "They're chasing the party.",
  "combat.attack.out_of_range": "Out of range.",
  "encounter.evade.nobody_able_to_act": "Nobody can act.",
  "encounter.engage.nobody_able_to_act": "Nobody can act.",
  "magic.turning.not_a_turner": "Only a cleric can turn undead.",
  // The member
  "session.command.member_incapacitated": (p) => `${String(p.character ?? "That member")} can't act.`,
  "session.command.member_afraid": (p) => `${String(p.character ?? "That member")} is too afraid.`,
  "session.command.member_confused": (p) => `${String(p.character ?? "That member")} is confused.`,
  "session.command.no_living_members": "Nobody in the party is alive.",
  "session.command.wrong_mode": "Not now.",
  "session.command.unknown_item": "There's no such item.",
  // Creating a character
  "creation.adjustment.below_floor": (p) => `${ab(p.ability)} can't go below 9.`,
  "creation.adjustment.above_cap": (p) => `${ab(p.ability)} can't go above 18.`,
  "creation.adjustment.raise_not_prime_requisite": (p) => `Only a prime requisite can be raised, and ${ab(p.ability)} isn't one.`,
  "creation.adjustment.prime_requisite_lowered": (p) => `${ab(p.ability)} is a prime requisite: it can't be lowered.`,
  "creation.adjustment.not_lowerable": (p) => `${ab(p.ability)} can't be lowered.`,
  "creation.adjustment.class_restriction": (p) => `This class can't lower ${ab(p.ability)}.`,
  "creation.adjustment.no_room_to_lower": "No other score can be lowered to pay for more.",
  "creation.adjustment.no_room_to_raise": "No prime requisite has room to rise.",
  "creation.adjustment.points_mismatch": "The points lowered and raised don't balance.",
  "creation.adjustment.reduction_not_even": "Scores are lowered two points at a time.",
  // Spell books
  "magic.book.capacity_mismatch": (p) => `Choose ${String(p.capacity)} first-level spell${p.capacity === 1 ? "" : "s"} for the spell book.`,
  "magic.book.capacity_exceeded": "The spell book has no room for another spell of that level.",
  "magic.book.duplicate": "That spell is already in the book.",
  "magic.book.wrong_list": "That spell isn't on this class's list.",
  "magic.book.not_arcane": "Only a spell-book class learns spells this way.",
  "magic.book.unknown_spell": "There's no such spell.",
  // Items
  "items.purchase.insufficient_funds": (p) => `Not enough money: it costs ${String(p.cost_gp)} gp.`,
  "items.purchase.not_stocked": "The shop doesn't sell that.",
  "items.equip.armour_forbidden": "This class can't wear that armour.",
  "items.equip.armour_not_allowed": "This class can't wear that armour.",
  "items.equip.shield_forbidden": "This class can't use a shield.",
  "items.equip.weapon_forbidden": "This class can't use that weapon.",
  "items.equip.weapon_not_allowed": "This class can't use that weapon.",
  "items.equip.two_handed_with_shield": "A two-handed weapon can't be used with a shield.",
  "items.ready.not_weapon_or_shield": "Only a weapon or a shield can be readied in a fight.",
  "items.curse.stuck": "A curse keeps something in hand.",
  "items.equip.not_equippable": "That can't be worn or wielded.",
  "items.equip.not_usable": "That can't be used.",
  "exploration.item.not_equipped": "It isn't worn or wielded.",
  "exploration.item.nothing_named": "There's nothing like that.",
  // Battle orders
  "battle.declaration.not_in_front_rank": "Not in the front rank: close in first, or use a missile.",
  "battle.declaration.member_out_of_reach": "Too far away to reach.",
  "battle.declaration.no_target": "Nothing there to hit.",
  "battle.declaration.unknown_target": (p) => (p.reason === "out_of_reach" ? "Out of reach: only the front rank can be struck in melee." : p.reason === "count" ? "Wrong number of targets." : "Can't target that."),
  "battle.declaration.unknown_group": "There's no such group.",
  "battle.declaration.invisible_target": "Can't see it.",
  "battle.declaration.weapon_not_wielded": "Not wielding that weapon.",
  "battle.declaration.no_ammunition": "No ammunition for that weapon.",
  "battle.declaration.ammunition_not_carried": "Not carrying that ammunition.",
  "battle.declaration.not_ammunition": "That isn't ammunition.",
  "battle.declaration.ammunition_not_attack": "Ammunition is only for attacks.",
  "battle.declaration.cannot_move": "Can't move.",
  "battle.declaration.cast_cannot_move": "A caster can't move and cast in the same round.",
  "battle.declaration.move_not_combinable": "That can't be combined with a move.",
  "battle.declaration.missing_move": "Choose a move.",
  "battle.declaration.missing_spell": "Choose a spell.",
  "battle.declaration.member_afraid": "Too afraid: can only retreat.",
  "battle.declaration.hide_in_front_rank": "Can't hide in the front rank.",
  "battle.declaration.hide_not_a_thief": "Only a thief or halfling can hide.",
  "battle.declaration.back_stab_no_ability": "Only a thief can back-stab.",
  "battle.declaration.back_stab_not_attack": "A back-stab is an attack.",
  "battle.declaration.back_stab_not_melee": "A back-stab is a melee blow.",
  "battle.declaration.back_stab_target_aware": "The target knows the thief is there.",
  "battle.declaration.area_for_allies": "This spell is for the party, not a group of monsters.",
  "battle.declaration.area_around_caster": "This spell centres on the caster.",
  "battle.declaration.item_needs_group": "Choose a group to use it on.",
  "battle.declaration.item_unusable": "Can't be used now.",
  "battle.declaration.no_mirror": "Needs a mirror.",
  "battle.declaration.replacement_unavailable": "Nobody can step forward to replace them.",
  "battle.declaration.target_count": "Wrong number of targets.",
  "combat.attack.out_of_reach": "Out of reach.",
  "combat.attack.wrong_ammunition": "That weapon can't fire this ammunition.",
  "combat.attack.no_launcher": "Needs a bow or sling to shoot it.",
  "combat.attack.reload": "Still reloading.",
  "combat.attack.attacker_incapacitated": "Can't attack.",
  "magic.cast.target_count": (p) => `Choose ${String(p.expected ?? "the right number of")} target${p.expected === 1 ? "" : "s"}.`,
  "magic.cast.not_memorized": "Not memorized.",
  "tactical.cast.disrupted": "Lost: hit before casting.",
  "tactical.cast.undeclared": "Not declared when the round began.",
  "tactical.action.casting": "Casting a spell this round: only that.",
  "tactical.move.casting": "Casting this round: can't move.",
  "magic.cast.out_of_range": "Out of the spell's range.",
  "magic.cast.target_must_be_creature": "Only a creature can be the target.",
  "magic.cast.unknown_target": "Can't target that.",
  "magic.cast.invisible_target": "Can't see it.",
  "magic.cast.caster_incapacitated": "Can't cast now.",
  "magic.cast.caster_restrained": "Can't cast while held.",
  "magic.cast.silenced_area": "Silence: no spells here.",
  "magic.turning.caster_incapacitated": "Can't turn undead now.",
  "items.use.target_required": "Choose who it's for.",
  "items.use.not_usable": "Can't be used.",
  "items.use.battle_only": "Only in battle.",
  // Town
  "town.healing.no_effect": (p) => HEAL_NO_EFFECT[String(p.reason)] ?? "It would do no good.",
  "town.healing.mode_not_offered": "The temple doesn't offer that.",
  "town.healing.caster_level_out_of_range": "No priest here casts at that level.",
  "town.sell.no_fixed_value": "Nobody here will name a price for that.",
  "town.exchange.inexact": "The coins don't change evenly.",
};

const HEAL_NO_EFFECT: Record<string, string> = {
  full_hit_points: "Already at full health.",
  not_diseased: "Not diseased.",
  not_poisoned: "Not poisoned.",
  not_cursed: "Not cursed.",
  not_dead: "Not dead.",
  not_paralysed: "Not paralysed.",
  dead: "Dead: only raise dead helps.",
};

function ab(a: unknown): string {
  return ABILITY_WORDS[String(a).toLowerCase()] ?? String(a);
}
const ABILITY_WORDS: Record<string, string> = { str: "Strength", int: "Intelligence", wis: "Wisdom", dex: "Dexterity", con: "Constitution", cha: "Charisma" };

/** A refusal as a sentence for the player. Unknown codes fall back to their last part, spelled out. */
export function reason(r: Rejection, names: Map<string, string> = new Map()): string {
  const params = Object.fromEntries(Object.entries(r.params ?? {}).map(([k, v]) => [k, typeof v === "string" ? plain(v, names) : v]));
  const known = REASONS[r.code];
  if (known) return named(typeof known === "string" ? known : known(params), names);
  const tail = r.code.split(".").pop() ?? r.code;
  return named(`${tail.replace(/_/g, " ")}.`, names);
}

/** The first reason in a list, or null when the list is empty (the command would be accepted). */
export function firstReason(rs: readonly Rejection[] | undefined, names?: Map<string, string>): string | null {
  return rs && rs.length ? reason(rs[0]!, names) : null;
}

export const DIR_WORD: Record<string, string> = { north: "north", east: "east", south: "south", west: "west" };

/** "8:00 in the morning", from the view's hour. */
export function timeOfDay(hour: number | null, daytime: boolean | null): string {
  if (hour == null) return "";
  const h12 = hour % 12 === 0 ? 12 : hour % 12;
  const part = hour < 5 ? "at night" : hour < 12 ? "in the morning" : hour < 17 ? "in the afternoon" : hour < 21 ? "in the evening" : "at night";
  return `${h12} o'clock ${part}${daytime === false && hour >= 5 && hour < 21 ? " (dark)" : ""}`;
}
