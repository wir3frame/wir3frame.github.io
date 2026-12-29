// Spell effects for the level 1 to 6 cleric and magic-user spells: a colour and a kind for each,
// and the SVG pieces the battle playback animates (a cast flare, a projectile, an impact and a
// lingering mark). Shapes are drawn around (0, 0) so the board can place and animate them.
import { emblem } from "./emblems";
import { type Hex, frameFinish, mix, svg, uid } from "./paint";

export type FxKind = "bolt" | "fire" | "lightning" | "sleep" | "heal" | "holy" | "hold" | "web" | "light" | "charm" | "ward" | "dark" | "sight" | "sound" | "nature" | "haste" | "cloud" | "wall" | "warp" | "earth" | "water" | "death" | "summon" | "change";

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
  // Cleric 4-5.
  create_water: K("water", "#7ac0ff"),
  cure_serious_wounds: K("heal", "#5fe08a"),
  neutralize_poison: K("heal", "#9be37d"),
  speak_with_plants: K("nature", "#9be37d"),
  sticks_to_snakes: K("nature", "#7ab04a", false, true),
  commune: K("holy", "#ffe08a"),
  create_food: K("holy", "#e8c46a"),
  dispel_evil: K("holy", "#fff3c4", false, true),
  insect_plague: K("cloud", "#8a7a3a", true, true),
  quest: K("charm", "#ffd166", true),
  raise_dead: K("holy", "#fff3c4"),
  // Magic-user 4-6.
  charm_monster: K("charm", "#f6a6d6", true),
  confusion: K("charm", "#c6a6ff", true, true),
  dimension_door: K("warp", "#c6a6ff"),
  growth_of_plants: K("nature", "#7be39a", false, true),
  hallucinatory_terrain: K("charm", "#9be37d", false, true),
  massmorph: K("change", "#7be39a", false, true),
  polymorph_others: K("change", "#f6a6d6", true),
  polymorph_self: K("change", "#c6a6ff"),
  wall_of_fire: K("wall", "#ff8a3a", true, true),
  wall_of_ice: K("wall", "#9ce0ff", true, true),
  wizard_eye: K("sight", "#c6a6ff"),
  animate_dead: K("death", "#9aa384"),
  cloudkill: K("cloud", "#9be37d", true, true),
  conjure_elemental: K("summon", "#ff8a3a"),
  contact_higher_plane: K("sight", "#ffe08a"),
  feeblemind: K("dark", "#c6a6ff", true),
  hold_monster: K("hold", "#9cc3ff", true),
  magic_jar: K("dark", "#9a4ae0", true),
  pass_wall: K("warp", "#e6f0ff"),
  telekinesis: K("ward", "#c6a6ff", true),
  teleport: K("warp", "#9cc3ff"),
  transmute_rock_to_mud: K("earth", "#8a6a4a", true, true),
  wall_of_stone: K("wall", "#a89a8a", true, true),
  anti_magic_shell: K("ward", "#e6f0ff"),
  control_weather: K("cloud", "#9cc3ff", false, true),
  death_spell: K("death", "#6a4a9a", true, true),
  disintegrate: K("bolt", "#e6f0ff", true),
  geas: K("charm", "#ffd166", true),
  invisible_stalker: K("summon", "#e6f0ff"),
  lower_water: K("water", "#5aa0e0", false, true),
  move_earth: K("earth", "#a07a4a", false, true),
  part_water: K("water", "#7ac0ff", false, true),
  projected_image: K("change", "#e6f0ff"),
  reincarnation: K("holy", "#9be37d"),
  stone_to_flesh: K("change", "#f0c8a0", true),
};

export function fxFor(spellId: string): Fx {
  const id = spellId.replace(/_(c|mu)$/, "");
  return SPELL_FX[id] ?? K("bolt", "#c6a6ff", true);
}

const star = (r: number, c: Hex, o = 1) => `<path d="M0 ${-r} L${r * 0.22} ${-r * 0.22} L${r} 0 L${r * 0.22} ${r * 0.22} L0 ${r} L${-r * 0.22} ${r * 0.22} L${-r} 0 L${-r * 0.22} ${-r * 0.22} Z" fill="${c}" opacity="${o}"/>`;

/**
 * Soften a flat halo into a glow that falls off from the middle: each see-through circle becomes three
 * nested ones. No gradients, so no ids: these are redrawn every frame of a battle's playback.
 */
function soften(markup: string): string {
  return markup.replace(/<circle((?: cx="[^"]*" cy="[^"]*")?) r="([\d.]+)" fill="([^"]+)" opacity="([\d.]+)"\/>/g, (m, at: string, rs: string, fill: string, os: string) => {
    const r = Number(rs);
    const o = Number(os);
    if (r < 8 || o >= 0.7) return m;
    return [1, 0.72, 0.44].map((k, i) => `<circle${at} r="${(r * k).toFixed(1)}" fill="${fill}" opacity="${(o * [0.42, 0.5, 0.62][i]!).toFixed(2)}"/>`).join("");
  });
}

/** Glints scattered about a burst, placed the same way each time for a given seed. */
function sparkles(n: number, radius: number, seed: number, c = "#ffffff"): string {
  let out = "";
  for (let i = 0; i < n; i++) {
    const a = seed * 1.7 + (i * Math.PI * 2) / n + ((i * 37) % 11) * 0.05;
    const d = radius * (0.55 + (((i + seed) * 53) % 40) / 100);
    out += `<g transform="translate(${(Math.cos(a) * d).toFixed(1)} ${(Math.sin(a) * d).toFixed(1)})">${star(2 + ((i + seed) % 3), c, 0.85)}</g>`;
  }
  return out;
}

/** The flare at the caster as the spell goes off. */
export function castFlare(fx: Fx): string {
  return soften(`<circle r="24" fill="${fx.colour}" opacity="0.3"/><circle r="15" fill="none" stroke="${fx.colour}" stroke-width="3"/><circle r="15" fill="none" stroke="#ffffff" stroke-width="0.8" opacity="0.6"/>${star(13, "#ffffff", 0.9)}${star(6, mix(fx.colour, "#ffffff", 0.5))}${sparkles(6, 22, 1)}`);
}

/** What flies from the caster to a target. */
export function projectile(fx: Fx): string {
  return soften(projectileArt(fx));
}

function projectileArt(fx: Fx): string {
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
      return `<circle r="11" fill="${fx.colour}" opacity="0.35"/><circle r="5" fill="${fx.colour}"/><circle r="3.4" fill="${mix(fx.colour, "#ffffff", 0.55)}"/><circle r="1.8" fill="#ffffff"/>${sparkles(3, 9, 2)}`;
  }
}

/** The burst on a target (or over a group, for an area spell): softened, and glinting where it's bright. */
export function impact(fx: Fx): string {
  const glints = ["bolt", "fire", "lightning", "heal", "holy", "light", "ward", "warp", "summon", "change", "charm"].includes(fx.kind) ? sparkles(fx.area ? 8 : 5, fx.area ? 30 : 24, fx.kind.length) : "";
  return soften(impactArt(fx)) + glints;
}

function impactArt(fx: Fx): string {
  const c = fx.colour;
  switch (fx.kind) {
    case "fire":
      return `<circle r="34" fill="${c}" opacity="0.35"/>${[0, 1, 2, 3, 4, 5, 6, 7, 8].map((i) => `<path d="M-5 0 Q-6 -14 0 -${24 + (i % 3) * 5} Q6 -14 5 0 Z" transform="rotate(${i * 40 + 10})" fill="${i % 2 ? "#ffb04a" : c}" opacity="0.85"/>`).join("")}<circle r="22" fill="#ffb04a" opacity="0.65"/><circle r="11" fill="#ffe28a"/><circle r="5" fill="#fffbe8"/>${[0, 1, 2, 3, 4, 5, 6, 7].map((i) => `<path d="M0 0 L${Math.cos((i * Math.PI) / 4) * 36} ${Math.sin((i * Math.PI) / 4) * 36}" stroke="${c}" stroke-width="3" stroke-linecap="round" opacity="0.7"/>`).join("")}`;
    case "lightning":
      return `<circle r="26" fill="${c}" opacity="0.35"/><path d="M-6 -30 L4 -8 L-4 -6 L8 22 M4 -8 L16 -14 M-4 -6 L-18 4" stroke="${c}" stroke-width="4" fill="none" stroke-linejoin="round" stroke-linecap="round"/><path d="M-6 -30 L4 -8 L-4 -6 L8 22 M4 -8 L16 -14 M-4 -6 L-18 4" stroke="#ffffff" stroke-width="1.6" fill="none" stroke-linejoin="round" stroke-linecap="round"/>${star(16, "#ffffff")}`;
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
      // A pall with wisps curling in toward a dark heart.
      return `<circle r="26" fill="${c}" opacity="0.55"/>${[0, 1, 2, 3, 4].map((i) => `<path d="M0 -26 Q14 -20 10 -8" transform="rotate(${i * 72})" fill="none" stroke="${mix(c, "#ffffff", 0.35)}" stroke-width="2" stroke-linecap="round" opacity="0.7"/>`).join("")}<circle r="12" fill="#120e1c" opacity="0.85"/><circle r="12" fill="none" stroke="${c}" stroke-width="1" opacity="0.8"/>`;
    case "sound":
      return [8, 16, 24].map((r) => `<circle r="${r}" fill="none" stroke="${c}" stroke-width="2" opacity="${1 - r / 30}"/>`).join("");
    case "nature":
      return `<circle r="22" fill="${c}" opacity="0.2"/>${[0, 1, 2, 3].map((i) => `<g transform="rotate(${i * 90}) translate(0 -14)"><path d="M0 -6 Q6 0 0 6 Q-6 0 0 -6 Z" fill="${c}"/></g>`).join("")}`;
    case "haste":
      return `<circle r="22" fill="${c}" opacity="0.2"/><path d="M-14 -6 L10 -6 M-18 0 L14 0 M-14 6 L10 6" stroke="${c}" stroke-width="2.4" stroke-linecap="round"/>`;
    case "cloud":
      return `${[[-14, 4, 14], [10, 6, 15], [-2, -8, 16], [16, -8, 11], [-18, -10, 10]].map(([x, y, r]) => `<circle cx="${x}" cy="${y}" r="${r}" fill="${c}" opacity="0.38"/>`).join("")}<circle cx="0" cy="0" r="9" fill="${c}" opacity="0.6"/>${[[-8, 10], [6, 14], [14, 2], [-16, -2]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="1.4" fill="#1b1826"/>`).join("")}`;
    case "wall":
      return `<path d="M-32 14 L-32 -8 l6 -6 l5 4 l6 -8 l5 6 l6 -7 l5 5 l6 -8 l5 7 l6 -5 l6 6 L32 14 Z" fill="${c}" opacity="0.55"/><path d="M-30 14 L-30 -2 L30 -2 L30 14 Z" fill="${c}" opacity="0.5"/><path d="M-30 6 L30 6 M-20 -2 L-20 6 M0 -2 L0 6 M20 -2 L20 6 M-10 6 L-10 14 M10 6 L10 14" stroke="#ffffff" stroke-width="1.2" opacity="0.55"/>`;
    case "warp":
      return `<ellipse rx="16" ry="26" fill="${c}" opacity="0.22"/><ellipse rx="16" ry="26" fill="none" stroke="${c}" stroke-width="2.4"/><path d="M0 0 Q6 -2 5 -8 Q2 -14 -5 -10 Q-12 -4 -7 6 Q0 16 10 8" fill="none" stroke="#ffffff" stroke-width="2" stroke-linecap="round" opacity="0.85"/>${star(5, "#ffffff")}`;
    case "earth":
      return `<path d="M-30 10 L-22 -4 L-10 2 L-4 -10 L8 -2 L18 -8 L30 6 L24 16 L-24 16 Z" fill="${c}" opacity="0.75"/><path d="M-16 -1 L-12 8 L-4 4 L0 14 M6 0 L10 10 L18 4" stroke="#1b1826" stroke-width="1.6" fill="none" opacity="0.6"/>${[[-20, -12], [4, -18], [22, -16]].map(([x, y]) => `<path d="M${x} ${y} l4 -2 l2 4 l-4 2 Z" fill="${c}"/>`).join("")}`;
    case "water":
      return `<circle r="24" fill="${c}" opacity="0.18"/>${[-10, 0, 10].map((y) => `<path d="M-22 ${y} q5.5 -5 11 0 t11 0 t11 0 t11 0" fill="none" stroke="${c}" stroke-width="2.6" stroke-linecap="round"/>`).join("")}<path d="M0 -24 Q6 -16 6 -13 Q6 -8 0 -8 Q-6 -8 -6 -13 Q-6 -16 0 -24 Z" fill="${c}"/>`;
    case "death":
      return `<circle r="28" fill="${c}" opacity="0.3"/><circle r="16" fill="#120e1c" opacity="0.85"/><path d="M0 -12 Q9 -12 9 -3 Q9 2 5 3 L5 8 L-5 8 L-5 3 Q-9 2 -9 -3 Q-9 -12 0 -12 Z" fill="#e8e0c8"/><circle cx="-3.4" cy="-3" r="2.4" fill="#120e1c"/><circle cx="3.4" cy="-3" r="2.4" fill="#120e1c"/>${[0, 1, 2, 3, 4, 5].map((i) => `<path d="M${Math.cos((i * Math.PI) / 3) * 18} ${Math.sin((i * Math.PI) / 3) * 18} L${Math.cos((i * Math.PI) / 3) * 30} ${Math.sin((i * Math.PI) / 3) * 30}" stroke="${c}" stroke-width="2" stroke-linecap="round"/>`).join("")}`;
    case "summon": {
      const pts = [0, 1, 2, 3, 4].map((i) => [Math.cos(-Math.PI / 2 + (i * 4 * Math.PI) / 5) * 22, Math.sin(-Math.PI / 2 + (i * 4 * Math.PI) / 5) * 22]);
      return `<circle r="26" fill="${c}" opacity="0.18"/><circle r="24" fill="none" stroke="${c}" stroke-width="2"/><path d="M${pts.map(([x, y]) => `${x!.toFixed(1)} ${y!.toFixed(1)}`).join(" L")} Z" fill="none" stroke="${c}" stroke-width="1.8" stroke-linejoin="round"/><circle r="6" fill="#ffffff" opacity="0.8"/>`;
    }
    case "change":
      return `<circle r="24" fill="${c}" opacity="0.2"/>${[0, 120, 240].map((a) => `<path d="M0 -8 Q14 -22 22 -6" transform="rotate(${a})" fill="none" stroke="${c}" stroke-width="3" stroke-linecap="round"/>`).join("")}${star(7, "#ffffff")}<g transform="translate(14 14)">${star(4, c)}</g><g transform="translate(-16 10)">${star(3, c)}</g>`;
    case "sight":
      // An eye: rays of sight, a lid, a ringed iris and a glint.
      return `${[-1, 1].map((d) => `<path d="M${d * 20} -4 L${d * 28} -9 M${d * 21} 0 L${d * 30} 0 M${d * 20} 4 L${d * 28} 9" stroke="${c}" stroke-width="1.6" stroke-linecap="round" opacity="0.6"/>`).join("")}<ellipse rx="18" ry="11" fill="${c}" opacity="0.25" stroke="${c}" stroke-width="2"/><path d="M-18 0 Q0 -16 18 0" fill="none" stroke="#ffffff" stroke-width="1" opacity="0.5"/><circle r="7" fill="${mix(c, "#1b1826", 0.35)}"/><circle r="6" fill="${c}"/><circle r="6" fill="none" stroke="${mix(c, "#ffffff", 0.5)}" stroke-width="0.8" stroke-dasharray="1 1.4"/><circle r="2.6" fill="#1b1826"/><circle cx="-2" cy="-2.2" r="1.4" fill="#ffffff"/>`;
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
 * Each spell's emblem, so spells of one kind (the many "sight" spells, say) still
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
  // Levels 4 to 6.
  create_water: "drop", cure_serious_wounds: "cross", neutralize_poison: "poison", speak_with_plants: "plant", sticks_to_snakes: "snake",
  commune: "crown", create_food: "bread", dispel_evil: "sun", insect_plague: "bug", quest: "scroll", raise_dead: "ankh",
  charm_monster: "dragon", confusion: "question", dimension_door: "door", growth_of_plants: "leaf", hallucinatory_terrain: "mountain",
  massmorph: "person", polymorph_others: "spiral", polymorph_self: "wolf", wall_of_fire: "flame", wall_of_ice: "snowflake", wizard_eye: "eye",
  animate_dead: "skull", cloudkill: "cloud", conjure_elemental: "giant", contact_higher_plane: "star", feeblemind: "brain", hold_monster: "chain",
  magic_jar: "gem", pass_wall: "hole", telekinesis: "hand", teleport: "portal", transmute_rock_to_mud: "wave", wall_of_stone: "wall",
  anti_magic_shell: "shell", control_weather: "tornado", death_spell: "skull", disintegrate: "bolt", geas: "scroll", invisible_stalker: "ghost",
  lower_water: "down", move_earth: "mountain", part_water: "wave", projected_image: "mirror", reincarnation: "ankh", stone_to_flesh: "heart",
};

/** A tile showing a spell's effect: the spell list's icon, with the spell's emblem in a corner. */
export function spellIcon(spellId: string, size = 40): string {
  const fx = fxFor(spellId);
  const mark = SPELL_EMBLEMS[spellId.replace(/_(c|mu)$/, "")];
  const badge = mark ? `<circle cx="37" cy="37" r="8.5" fill="#1b1826" stroke="${fx.colour}" stroke-width="1.2"/>${emblem(mark, 31.5, 31.5, 11, fx.colour)}` : "";
  const id = uid("sp");
  const fin = frameFinish(id, 48, 48, 3, 1);
  return svg(
    "0 0 48 48",
    `<defs>${fin.defs}<radialGradient id="${id}-bg" cx="45%" cy="40%" r="70%"><stop offset="0" stop-color="${mix(fx.colour, "#142832", 0.78)}"/><stop offset="1" stop-color="#0d1923"/></radialGradient></defs><rect x="1" y="1" width="46" height="46" rx="3" fill="url(#${id}-bg)" stroke="#94734d"/><g transform="translate(${mark ? 21 : 24} ${mark ? 21 : 24}) scale(${mark ? 0.56 : 0.62})"><g fill="none" stroke="${fx.colour}" opacity=".54"><circle r="29" stroke-dasharray="13 2"/><circle r="26" stroke-dasharray="1 4"/><path d="M0 -32L3 -28L0 -24L-3 -28ZM-32 0L-28 -3L-24 0L-28 3Z"/></g>${impact(fx)}</g>${fin.over}${badge}`,
    size,
    ' class="spell-icon" aria-hidden="true"',
  );
}

/** What a thrown flask looks like in flight: a small stoppered bottle. */
export const FLASK = `<path d="M-4 -2 Q-6 7 0 8 Q6 7 4 -2 L2 -4 L2 -8 L-2 -8 L-2 -4 Z" fill="#c98a3a" stroke="#ffe0a6" stroke-width="1"/><rect x="-2.6" y="-10" width="5.2" height="3" rx="1" fill="#7a4a24"/>`;

/**
 * The look of magic on the battle grid: a spell by its id, or a flask, a breath or a wand by name.
 * Oil burns, holy water shines, breath is fire unless said otherwise.
 */
export function spellFx(look: string): Fx {
  switch (look) {
    case "oil":
      return K("fire", "#ff8a3d", true, true);
    case "holy_water":
      return K("holy", "#bff0ff", true);
    case "breath":
      return K("fire", "#ff6a2a", true, true);
    case "cold":
      return K("water", "#aee6ff", true, true);
    case "fear":
      return K("dark", "#9a4ae0", true, true);
    case "wand":
      return K("bolt", "#c6a6ff", true);
    case "burning":
      return K("fire", "#ff8a3d");
    case "gaze":
      return K("sight", "#b7f08a");
    default:
      return fxFor(look);
  }
}
