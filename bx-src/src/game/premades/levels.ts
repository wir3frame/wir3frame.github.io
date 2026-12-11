// What each premade gains at levels 2 to 6, on top of what the engine gives for the level itself
// (hit points, saves, spell slots): better armour, magic items found along the way, coins, and for
// magic-users and elves the spells written into their books. The documents in premade-levels.json
// are made from these by `MAKE_PREMADE_LEVELS=1 npx vitest run test/premades.test.ts`, which
// levels each premade in a game with the engine's own rules, so the hit points are rolled.
import { PREMADES, type Premade } from "./spec";

/** The highest level a premade comes in. */
export const TOP_LEVEL = 6;

export interface LevelGain {
  /** Coins found, in gp, granted before anything is bought. */
  gold: number;
  /** Bought and worn in place of the old suit. */
  armour?: string;
  /** Magic items, identified; a weapon, shield or ring is equipped in place of what it replaces. */
  magic: { id: string; spells?: string[] }[];
  /** Written into an arcane caster's book. */
  spells: string[];
}

/** A weapon's enchanted forms: +1 at 3rd level, +2 at 6th. */
const ENCHANTED: Record<string, string[]> = {
  sword: ["sword_plus_1", "sword_plus_2"],
  battle_axe: ["axe_plus_1", "axe_plus_2"],
  mace: ["mace_plus_1", "mace_plus_2"],
  war_hammer: ["war_hammer_plus_1", "war_hammer_plus_2"],
  spear: ["spear_plus_1", "spear_plus_2"],
  dagger: ["dagger_plus_1", "dagger_plus_2_plus_3_vs_orcs_goblins_and_kobolds"],
};

/** A missile weapon's magic, at 4th level. */
const MISSILE: Record<string, string> = { sling: "sling_plus_1", long_bow: "bow_plus_1", short_bow: "arrows_plus_1", crossbow: "crossbow_bolts_plus_1" };

/** Each class's prize at 6th level, by the premade's place among the four of its class. */
const PRIZE: Record<string, string[]> = {
  fighter: ["gauntlets_of_ogre_power", "potion_of_giant_strength", "potion_of_heroism", "gauntlets_of_ogre_power"],
  cleric: ["staff_of_healing", "scroll_of_protection_from_undead", "staff_of_healing", "scroll_of_protection_from_undead"],
  thief: ["elven_cloak_and_boots", "potion_of_invisibility", "elven_cloak_and_boots", "potion_of_invisibility"],
  halfling: ["elven_cloak_and_boots", "potion_of_invisibility", "boots_of_travelling_and_leaping", "elven_cloak_and_boots"],
  dwarf: ["potion_of_heroism", "potion_of_fire_resistance", "potion_of_giant_strength", "potion_of_heroism"],
  magic_user: ["wand_of_paralysation", "wand_of_fire_balls", "wand_of_illusion", "wand_of_cold"],
  elf: ["wand_of_lightning_bolts", "elven_cloak_and_boots", "wand_of_paralysation", "elven_cloak_and_boots"],
};

/** The spell on a caster's 5th-level scroll. */
const SCROLL: Record<string, string[]> = {
  cleric: ["hold_person_c", "cure_light_wounds", "bless", "silence_15_radius"],
  magic_user: ["haste", "dispel_magic", "fire_ball", "lightning_bolt"],
  elf: ["dispel_magic", "haste", "lightning_bolt", "fire_ball"],
};

/** Spells an arcane caster writes into the book, in the order they're wanted, by spell level. */
const BOOK: string[][][] = [
  [
    ["sleep", "magic_missile", "shield"],
    ["magic_missile", "sleep", "shield"],
    ["charm_person", "sleep", "hold_portal"],
    ["sleep", "magic_missile", "detect_magic_mu"],
  ],
  [
    ["web", "mirror_image", "invisibility"],
    ["invisibility", "web", "esp"],
    ["mirror_image", "phantasmal_force", "web"],
    ["web", "knock", "levitate"],
  ],
  [
    ["fire_ball", "haste", "lightning_bolt"],
    ["lightning_bolt", "dispel_magic", "fire_ball"],
    ["haste", "fire_ball", "hold_person_mu"],
    ["fire_ball", "protection_from_normal_missiles", "fly"],
  ],
];

/** Spells an arcane caster's book holds at each spell level, by character level (B/X: the same as its slots). */
const BOOK_SIZE: Record<string, number[][]> = { magic_user: [[1], [2], [2, 1], [2, 2], [2, 2, 1], [2, 2, 2]], elf: [[1], [2], [2, 1], [2, 2], [2, 2, 1], [2, 2, 2]] };

const ARMOUR = new Set(["leather", "chainmail", "plate_mail"]);
const HEAVY = new Set(["fighter", "cleric", "dwarf"]);

/** The premade's place among the four of its class. */
const placeOf = (p: Premade) => PREMADES.filter((q) => q.class_id === p.class_id).indexOf(p);

/** What a premade gains on reaching `level` (2 to 6). */
export function levelGain(p: Premade, level: number): LevelGain {
  const i = placeOf(p);
  const gain: LevelGain = { gold: 50 * level, magic: [], spells: [] };
  const worn = p.equip.find((e) => ARMOUR.has(e));
  const weapon = p.equip.find((e) => !ARMOUR.has(e) && e !== "shield");
  const caster = p.class_id === "magic_user" || p.class_id === "elf" || p.class_id === "cleric";
  // Armour: leather to chainmail at 2nd; chainmail to plate at 4th for those who fight in front.
  if (p.class_id !== "thief" && worn) {
    if (level === 2 && worn === "leather") gain.armour = "chainmail";
    if (level === 4 && HEAVY.has(p.class_id)) gain.armour = "plate_mail";
  }
  // A potion of healing at 2nd and 4th.
  if (level === 2 || level === 4) gain.magic.push({ id: "potion_of_healing" });
  // The weapon: +1 at 3rd (a magic-user's dagger at 4th), +2 at 6th; a ring of protection if there's none.
  const ench = weapon ? ENCHANTED[weapon] : undefined;
  if (level === (p.class_id === "magic_user" ? 4 : 3)) gain.magic.push({ id: ench?.[0] ?? "ring_of_protection" });
  if (level === 6 && ench && p.class_id !== "magic_user") gain.magic.push({ id: ench[1]! });
  // A missile weapon's magic at 4th.
  const missile = p.carry.find((c) => MISSILE[c]);
  if (level === 4 && missile) gain.magic.push({ id: MISSILE[missile]! });
  // A shield +1 at 5th, or a ring of protection for those who carry none and haven't one already.
  if (level === 5) {
    if (p.equip.includes("shield")) gain.magic.push({ id: "shield_plus_1" });
    else if (ench || p.class_id === "magic_user") gain.magic.push({ id: "ring_of_protection" });
  }
  // A caster's scroll at 5th.
  if (level === 5 && caster) gain.magic.push({ id: "spell_scroll_1", spells: [SCROLL[p.class_id]![i]!] });
  // The class's prize at 6th.
  if (level === 6) gain.magic.push({ id: PRIZE[p.class_id]![i]! });
  // The book grows to fill the new slots.
  const was = bookAt(p, level - 1);
  gain.spells = bookAt(p, level).filter((s) => !was.includes(s));
  return gain;
}

/** The spells in an arcane caster's book at a level: its first spell, then the ones it wants, as many as the slots allow. */
export function bookAt(p: Premade, level: number): string[] {
  const size = BOOK_SIZE[p.class_id]?.[level - 1];
  if (!size) return [];
  const i = placeOf(p);
  return size.flatMap((n, sl) => {
    const want = sl === 0 ? [...(p.spells ?? []), ...BOOK[0]![i]!.filter((s) => !(p.spells ?? []).includes(s))] : BOOK[sl]![i]!;
    return want.slice(0, n);
  });
}
