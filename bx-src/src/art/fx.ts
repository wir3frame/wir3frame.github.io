// Spell effects for the level 1 to 3 cleric and magic-user spells: a colour and a kind for each,
// and the SVG pieces the battle playback animates (a cast flare, a projectile, an impact and a
// lingering mark). Shapes are drawn around (0, 0) so the board can place and animate them.
import { emblem } from "./emblems";
import { type Hex, svg } from "./paint";

export type FxKind = "bolt" | "fire" | "lightning" | "sleep" | "heal" | "holy" | "hold" | "web" | "light" | "charm" | "ward" | "dark" | "sight" | "sound" | "nature" | "haste";

export interface Fx {
  kind: FxKind;
  colour: Hex;
  /** True when the spell travels from the caster to its targets. */
  travels: boolean;
  /** The impact covers an area rather than one creature. */
  area?: boolean;
}

const K = (kind: FxKind, colour: Hex, travels = false, area = false): Fx => ({ kind, colour, travels, area });

/** By spell id, with osrlib's _c and _mu suffixes taken off. */
export const SPELL_FX: Record<string, Fx> = {
  // Cleric 1-3.
  cure_light_wounds: K("heal", "#7be39a"),
  cause_light_wounds: K("dark", "#9a4ae0", true),
  detect_evil: K("sight", "#e05a5a"),
  detect_magic: K("sight", "#9cc3ff"),
  light: K("light", "#fff3c4"),
  darkness: K("dark", "#3a2a5a", false, true),
  protection_from_evil: K("ward", "#ffe08a"),
  purify_food_and_water: K("holy", "#bff0ff"),
  remove_fear: K("holy", "#ffe08a"),
  cause_fear: K("dark", "#9a4ae0", true),
  resist_cold: K("ward", "#9ce0ff"),
  bless: K("holy", "#ffe08a", false, true),
  blight: K("dark", "#7a5a9a", false, true),
  find_traps: K("sight", "#ffb35c"),
  hold_person: K("hold", "#9cc3ff", true),
  know_alignment: K("sight", "#c6a6ff"),
  resist_fire: K("ward", "#ff8a5a"),
  silence_15_radius: K("sound", "#b8b4cc", true, true),
  snake_charm: K("charm", "#9be37d", true),
  speak_with_animals: K("nature", "#9be37d"),
  continual_light: K("light", "#fff3c4"),
  continual_darkness: K("dark", "#3a2a5a", false, true),
  cure_disease: K("heal", "#7be39a"),
  cause_disease: K("dark", "#7a9a4a", true),
  growth_of_animal: K("nature", "#9be37d", true),
  locate_object: K("sight", "#ffd166"),
  remove_curse: K("holy", "#ffe08a"),
  curse: K("dark", "#9a4ae0", true),
  striking: K("holy", "#ffd166"),
  // Magic-user 1-3.
  charm_person: K("charm", "#f6a6d6", true),
  floating_disc: K("ward", "#9cc3ff"),
  hold_portal: K("ward", "#c6a6ff"),
  magic_missile: K("bolt", "#c6a6ff", true),
  read_languages: K("sight", "#ffd166"),
  read_magic: K("sight", "#c6a6ff"),
  shield: K("ward", "#9cc3ff"),
  sleep: K("sleep", "#b08ae8", true, true),
  ventriloquism: K("sound", "#f6a6d6"),
  detect_invisible: K("sight", "#e6f0ff"),
  esp: K("sight", "#f6a6d6"),
  invisibility: K("ward", "#e6f0ff"),
  knock: K("sound", "#ffd166"),
  levitate: K("ward", "#bff0ff"),
  mirror_image: K("ward", "#e6f0ff"),
  phantasmal_force: K("charm", "#c6a6ff", true),
  web: K("web", "#e8e4dc", true, true),
  wizard_lock: K("ward", "#c6a6ff"),
  clairvoyance: K("sight", "#c6a6ff"),
  dispel_magic: K("light", "#e6f0ff", true, true),
  fire_ball: K("fire", "#ff8a3a", true, true),
  fly: K("ward", "#bff0ff"),
  haste: K("haste", "#ffd166", false, true),
  infravision: K("sight", "#ff6b4a"),
  invisibility_10_radius: K("ward", "#e6f0ff", false, true),
  lightning_bolt: K("lightning", "#bfe6ff", true, true),
  protection_from_evil_10_radius: K("ward", "#ffe08a", false, true),
  protection_from_normal_missiles: K("ward", "#9cc3ff"),
  water_breathing: K("ward", "#7ac0ff"),
};

export function fxFor(spellId: string): Fx {
  const id = spellId.replace(/_(c|mu)$/, "");
  return SPELL_FX[id] ?? K("bolt", "#c6a6ff", true);
}

const star = (r: number, c: Hex, o = 1) => `<path d="M0 ${-r} L${r * 0.22} ${-r * 0.22} L${r} 0 L${r * 0.22} ${r * 0.22} L0 ${r} L${-r * 0.22} ${r * 0.22} L${-r} 0 L${-r * 0.22} ${-r * 0.22} Z" fill="${c}" opacity="${o}"/>`;

/** The flare at the caster as the spell goes off. */
export function castFlare(fx: Fx): string {
  return `<circle r="24" fill="${fx.colour}" opacity="0.22"/><circle r="15" fill="none" stroke="${fx.colour}" stroke-width="3"/>${star(13, "#ffffff", 0.9)}`;
}

/** What flies from the caster to a target. */
export function projectile(fx: Fx): string {
  switch (fx.kind) {
    case "fire":
      return `<circle r="11" fill="${fx.colour}" opacity="0.35"/><circle r="7" fill="${fx.colour}"/><circle r="3.6" fill="#ffe28a"/>`;
    case "sleep":
      return `<circle r="6" fill="${fx.colour}" opacity="0.45"/><text y="4" text-anchor="middle" font-size="12" font-weight="800" fill="#ffffff">z</text>`;
    case "web":
      return `<path d="M-8 0 L8 0 M0 -8 L0 8 M-6 -6 L6 6 M-6 6 L6 -6" stroke="${fx.colour}" stroke-width="1.4"/><circle r="5" fill="none" stroke="${fx.colour}" stroke-width="1"/>`;
    case "charm":
      return `<path d="M0 6 C-10 -2 -5 -10 0 -4 C5 -10 10 -2 0 6 Z" fill="${fx.colour}"/>`;
    case "hold":
      return `<circle r="7" fill="none" stroke="${fx.colour}" stroke-width="3"/><circle r="3" fill="${fx.colour}"/>`;
    default:
      return `<circle r="9" fill="${fx.colour}" opacity="0.3"/><circle r="5" fill="${fx.colour}"/><circle r="2.4" fill="#ffffff"/>`;
  }
}

/** The burst on a target (or over a group, for an area spell). */
export function impact(fx: Fx): string {
  const c = fx.colour;
  switch (fx.kind) {
    case "fire":
      return `<circle r="34" fill="${c}" opacity="0.35"/><circle r="22" fill="#ffb04a" opacity="0.65"/><circle r="11" fill="#ffe28a"/>${[0, 1, 2, 3, 4, 5, 6, 7].map((i) => `<path d="M0 0 L${Math.cos((i * Math.PI) / 4) * 36} ${Math.sin((i * Math.PI) / 4) * 36}" stroke="${c}" stroke-width="3" stroke-linecap="round" opacity="0.7"/>`).join("")}`;
    case "lightning":
      return `<circle r="22" fill="${c}" opacity="0.3"/>${star(20, "#ffffff")}`;
    case "sleep":
      return `<circle r="26" fill="${c}" opacity="0.25"/><text x="-8" y="-4" font-size="14" font-weight="800" fill="#ffffff">z</text><text x="4" y="-14" font-size="11" font-weight="800" fill="#ffffff" opacity="0.8">z</text><text x="10" y="-24" font-size="8" font-weight="800" fill="#ffffff" opacity="0.6">z</text>`;
    case "heal":
      return `<circle r="22" fill="${c}" opacity="0.25"/><path d="M-3 -12 h6 v9 h9 v6 h-9 v9 h-6 v-9 h-9 v-6 h9 Z" fill="${c}"/>${star(5, "#ffffff")}`;
    case "holy":
      return `<circle r="26" fill="${c}" opacity="0.22"/>${[0, 1, 2, 3, 4, 5].map((i) => `<g transform="rotate(${i * 60}) translate(0 -18)">${star(5, c)}</g>`).join("")}`;
    case "hold":
      return `<circle r="20" fill="none" stroke="${c}" stroke-width="4" stroke-dasharray="6 4"/><circle r="13" fill="none" stroke="${c}" stroke-width="2.4"/>`;
    case "web":
      return `${[0, 1, 2, 3, 4, 5].map((i) => `<path d="M0 0 L${Math.cos((i * Math.PI) / 3) * 26} ${Math.sin((i * Math.PI) / 3) * 26}" stroke="${c}" stroke-width="1.4"/>`).join("")}${[9, 17, 25].map((r) => `<circle r="${r}" fill="none" stroke="${c}" stroke-width="1.1" opacity="0.85"/>`).join("")}`;
    case "light":
      return `<circle r="30" fill="${c}" opacity="0.4"/><circle r="16" fill="#ffffff" opacity="0.9"/>`;
    case "charm":
      return `<circle r="22" fill="${c}" opacity="0.2"/>${[0, 1, 2].map((i) => `<g transform="rotate(${i * 120}) translate(0 -14)"><path d="M0 4 C-6 -1 -3 -6 0 -2 C3 -6 6 -1 0 4 Z" fill="${c}"/></g>`).join("")}`;
    case "ward":
      return `<circle r="24" fill="${c}" opacity="0.15"/><circle r="24" fill="none" stroke="${c}" stroke-width="3"/><path d="M0 -14 L12 -8 L10 6 L0 14 L-10 6 L-12 -8 Z" fill="none" stroke="${c}" stroke-width="2" opacity="0.8"/>`;
    case "dark":
      return `<circle r="26" fill="${c}" opacity="0.55"/><circle r="12" fill="#120e1c" opacity="0.8"/>`;
    case "sound":
      return [8, 16, 24].map((r) => `<circle r="${r}" fill="none" stroke="${c}" stroke-width="2" opacity="${1 - r / 30}"/>`).join("");
    case "nature":
      return `<circle r="22" fill="${c}" opacity="0.2"/>${[0, 1, 2, 3].map((i) => `<g transform="rotate(${i * 90}) translate(0 -14)"><path d="M0 -6 Q6 0 0 6 Q-6 0 0 -6 Z" fill="${c}"/></g>`).join("")}`;
    case "haste":
      return `<circle r="22" fill="${c}" opacity="0.2"/><path d="M-14 -6 L10 -6 M-18 0 L14 0 M-14 6 L10 6" stroke="${c}" stroke-width="2.4" stroke-linecap="round"/>`;
    case "sight":
      return `<ellipse rx="18" ry="11" fill="${c}" opacity="0.25" stroke="${c}" stroke-width="2"/><circle r="6" fill="${c}"/><circle r="2.4" fill="#1b1826"/>`;
    default:
      return `<circle r="22" fill="${c}" opacity="0.3"/>${star(14, "#ffffff")}${star(9, c)}`;
  }
}

/** A lingering mark on a creature, for an effect that lasts: drawn small, beside the token. */
export function lingerMark(kind: FxKind | "asleep" | "held" | "webbed" | "charmed" | "blessed" | "shielded" | "invisible", colour = "#c6a6ff"): string {
  switch (kind) {
    case "asleep":
    case "sleep":
      return `<text font-size="11" font-weight="800" fill="#b08ae8">z</text>`;
    case "held":
    case "hold":
      return `<circle r="5" fill="none" stroke="#9cc3ff" stroke-width="2" stroke-dasharray="3 2"/>`;
    case "webbed":
    case "web":
      return `<path d="M-5 0 L5 0 M0 -5 L0 5 M-4 -4 L4 4 M-4 4 L4 -4" stroke="#e8e4dc" stroke-width="1"/>`;
    case "charmed":
    case "charm":
      return `<path d="M0 4 C-6 -1 -3 -6 0 -2 C3 -6 6 -1 0 4 Z" fill="#f6a6d6"/>`;
    case "blessed":
    case "holy":
      return star(5, "#ffe08a");
    default:
      return `<circle r="5" fill="none" stroke="${colour}" stroke-width="2"/>`;
  }
}

/**
 * Each level 1 to 3 spell's emblem, so spells of one kind (the many "sight" spells, say) still
 * look different on the spell list. Shared with the magic item icons: Cure Light Wounds and a
 * Potion of Healing both carry a heart.
 */
export const SPELL_EMBLEMS: Record<string, string> = {
  cure_light_wounds: "heart", cause_light_wounds: "skull", detect_evil: "eye", detect_magic: "star", light: "sun", darkness: "moon",
  protection_from_evil: "shield", purify_food_and_water: "drop", remove_fear: "lion", cause_fear: "skull", resist_cold: "snowflake",
  bless: "sun", blight: "skull", find_traps: "trap", hold_person: "chain", know_alignment: "question", resist_fire: "flame",
  silence_15_radius: "bell", snake_charm: "spiral", speak_with_animals: "paw", continual_light: "sun", continual_darkness: "moon",
  cure_disease: "heart", cause_disease: "poison", growth_of_animal: "up", locate_object: "key", remove_curse: "rune", curse: "rune",
  striking: "fist", charm_person: "heart", floating_disc: "coin", hold_portal: "door", magic_missile: "bolt", read_languages: "book",
  read_magic: "book", shield: "shield", sleep: "sleep", ventriloquism: "ear", detect_invisible: "mask", esp: "eye", invisibility: "mask",
  knock: "key", levitate: "feather", mirror_image: "mirror", phantasmal_force: "mask", web: "web", wizard_lock: "lock",
  clairvoyance: "eye", dispel_magic: "rune", fire_ball: "flame", fly: "wing", haste: "speed", infravision: "eye",
  invisibility_10_radius: "mask", lightning_bolt: "lightning", protection_from_evil_10_radius: "shield", protection_from_normal_missiles: "arrow",
  water_breathing: "drop",
};

/** A tile showing a spell's effect: the spell list's icon, with the spell's emblem in a corner. */
export function spellIcon(spellId: string, size = 40): string {
  const fx = fxFor(spellId);
  const mark = SPELL_EMBLEMS[spellId.replace(/_(c|mu)$/, "")];
  const badge = mark ? `<circle cx="37" cy="37" r="8.5" fill="#1b1826" stroke="${fx.colour}" stroke-width="1.2"/>${emblem(mark, 31.5, 31.5, 11, fx.colour)}` : "";
  return svg(
    "0 0 48 48",
    `<rect x="1" y="1" width="46" height="46" rx="10" fill="#1d1a2c" stroke="#3e3858"/><g transform="translate(${mark ? 21 : 24} ${mark ? 21 : 24}) scale(${mark ? 0.56 : 0.62})">${impact(fx)}</g>${badge}`,
    size,
    ' class="spell-icon" aria-hidden="true"',
  );
}
