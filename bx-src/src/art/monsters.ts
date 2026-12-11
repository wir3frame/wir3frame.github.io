// The parametric monster builder (PLAN §2.6). A body archetype (humanoid, quadruped, insect,
// spider, serpent, lizard, flyer, blob, cube or worm) is combined with parts (heads, garb, weapons,
// wings, tails) and a palette. Each monster family gets one spec, drawn three ways: a combat icon,
// a sprite for the 3D view and a smallpic. Families the table doesn't know are guessed from their
// id, so any monster an adventure bundles still gets a sensible figure.
import { type Hex, bodyGrad, capsule, esc, f1, hash, hsl, mix, radial, shade, svg, uid as uniq } from "./paint";
import { monsterRef, sizedSvg } from "./registry";

export type Body = "humanoid" | "skeleton" | "quadruped" | "insect" | "spider" | "serpent" | "lizard" | "flyer" | "blob" | "cube" | "worm" | "dragon" | "hydra";
type Head = "human" | "pig" | "dog" | "hyena" | "bear" | "lizard" | "ape" | "blank" | "hag" | "fey" | "gargoyle" | "bull" | "owl" | "boar" | "cat" | "troll" | "mummy";
type Garb = "none" | "tunic" | "leather" | "mail" | "plate" | "robe" | "rags" | "loin" | "fur" | "dress" | "wraps" | "shroud";
export type Weapon = "sword" | "spear" | "club" | "axe" | "mace" | "bow" | "staff" | "dagger" | "claws" | "none";

export interface MonsterSpec {
  body: Body;
  /** Size beside a man (1). */
  scale: number;
  skin: Hex;
  eyes?: Hex;
  // Humanoids.
  head?: Head;
  bulk?: number;
  ears?: "none" | "pointy" | "long" | "round";
  horns?: Hex;
  tusks?: boolean;
  beard?: Hex;
  hair?: Hex;
  hood?: Hex;
  helm?: Hex;
  garb?: Garb;
  cloth?: Hex;
  weapon?: Weapon;
  shield?: Hex;
  wings?: "bat" | "bird" | "insect";
  tail?: Hex;
  hunch?: boolean;
  reach?: boolean;
  snakes?: boolean;
  crest?: Hex;
  ghost?: boolean;
  crystal?: boolean;
  glow?: Hex;
  // Beasts.
  kind?: string;
  pattern?: Hex;
  mane?: Hex;
  /** A breath weapon shown at the mouth: fire, frost or a petrifying cloud. */
  breath?: Hex;
  /** A faint copy beside the figure, for monsters that blink or seem to be elsewhere. */
  afterimage?: boolean;
  /** Tentacles from the shoulders, in this colour. */
  tentacles?: Hex;
  /** A hydra's number of heads. */
  heads?: number;
}

const HUMAN = "#d9a77c";
const IRON = "#8a93a6";
const STEEL = "#b9c2d3";
const LEATHER = "#7a4f2e";
const BONE = "#e8e0c8";

/** The families of the B/X dungeon encounter tables for levels 1 to 3, and a few more. */
export const FAMILIES: Record<string, MonsterSpec> = {
  // People and humanoids.
  acolyte: { body: "humanoid", scale: 1, skin: HUMAN, head: "human", garb: "robe", cloth: "#d8d2c0", weapon: "mace", hair: "#5a3b22" },
  bandit: { body: "humanoid", scale: 1, skin: HUMAN, head: "human", garb: "leather", cloth: "#4b4a5e", hood: "#3b3a4c", weapon: "sword" },
  berserker: { body: "humanoid", scale: 1.05, skin: "#e0a77e", head: "human", garb: "fur", cloth: "#8b6a46", weapon: "axe", beard: "#b4572e", hair: "#b4572e", bulk: 1.15 },
  trader: { body: "humanoid", scale: 1, skin: HUMAN, head: "human", garb: "tunic", cloth: "#2f7d6d", weapon: "staff", hair: "#3b2a1e", beard: "#3b2a1e" },
  noble: { body: "humanoid", scale: 1, skin: HUMAN, head: "human", garb: "tunic", cloth: "#7c3fa0", weapon: "sword", hair: "#d9b45a", helm: undefined },
  medium: { body: "humanoid", scale: 1, skin: HUMAN, head: "human", garb: "robe", cloth: "#3a4fa0", weapon: "staff", hair: "#222", glow: "#9cc3ff" },
  normal_human: { body: "humanoid", scale: 1, skin: HUMAN, head: "human", garb: "tunic", cloth: "#7a6a4a", weapon: "club", hair: "#5a3b22" },
  merchant: { body: "humanoid", scale: 1, skin: HUMAN, head: "human", garb: "robe", cloth: "#8a5a2a", weapon: "staff", hair: "#2e2418", beard: "#2e2418", bulk: 1.15 },
  brigand: { body: "humanoid", scale: 1, skin: "#c99670", head: "human", garb: "leather", cloth: "#5a3a3a", hood: "#4a2a2a", weapon: "axe", shield: "#4a3a2a" },
  veteran: { body: "humanoid", scale: 1, skin: HUMAN, head: "human", garb: "mail", helm: STEEL, weapon: "sword", shield: "#a83a3a" },
  adventurer: { body: "humanoid", scale: 1, skin: HUMAN, head: "human", garb: "mail", cloth: "#3c6e9e", helm: IRON, weapon: "sword", shield: "#3c6e9e" },
  dwarf_monster: { body: "humanoid", scale: 0.72, skin: "#d29a74", head: "human", bulk: 1.3, garb: "mail", helm: STEEL, beard: "#8a5a2b", weapon: "axe" },
  elf_monster: { body: "humanoid", scale: 0.95, skin: "#f0d2b2", head: "fey", ears: "long", garb: "leather", cloth: "#3f7a46", hair: "#e9d48a", weapon: "bow" },
  halfling_monster: { body: "humanoid", scale: 0.6, skin: "#e2ad85", head: "human", garb: "tunic", cloth: "#9a6b2e", hair: "#6b4423", weapon: "dagger" },
  gnome: { body: "humanoid", scale: 0.62, skin: "#d9a07a", head: "human", ears: "pointy", garb: "tunic", cloth: "#5a7a3a", hood: "#a33b3b", beard: "#e8e2d4", weapon: "club", bulk: 1.1 },
  neanderthal_caveman: { body: "humanoid", scale: 1.05, skin: "#b9895f", head: "ape", garb: "fur", cloth: "#7b5a3b", weapon: "club", hair: "#3b2a1e", bulk: 1.25, hunch: true },
  // Goblinoids and their kin.
  goblin: { body: "humanoid", scale: 0.78, skin: "#7d9a4a", head: "human", ears: "long", garb: "rags", cloth: "#5c4a36", weapon: "dagger", eyes: "#ffd166" },
  hobgoblin: { body: "humanoid", scale: 1.05, skin: "#c8733f", head: "human", ears: "pointy", garb: "leather", cloth: "#5a2e22", helm: IRON, weapon: "spear", shield: "#5a2e22", eyes: "#ffd166" },
  orc: { body: "humanoid", scale: 0.98, skin: "#8f8a5c", head: "pig", ears: "pointy", tusks: true, garb: "leather", cloth: "#4a3a2c", weapon: "axe", eyes: "#ff6b4a" },
  kobold: { body: "humanoid", scale: 0.68, skin: "#9a6b4a", head: "dog", horns: "#e8dcc0", garb: "loin", cloth: "#5c4a36", weapon: "spear", tail: "#9a6b4a", eyes: "#ff6b4a" },
  gnoll: { body: "humanoid", scale: 1.22, skin: "#b59261", head: "hyena", garb: "leather", cloth: "#5a3a26", weapon: "axe", pattern: "#6b4f2b", eyes: "#ffd166", bulk: 1.1 },
  bugbear: { body: "humanoid", scale: 1.3, skin: "#9a6a3c", head: "bear", garb: "fur", cloth: "#5d4126", weapon: "mace", bulk: 1.3, eyes: "#ffd166" },
  ogre: { body: "humanoid", scale: 1.6, skin: "#b38e62", head: "human", garb: "loin", cloth: "#6b4a2b", weapon: "club", bulk: 1.5, hair: "#2e2418", tusks: true },
  thoul: { body: "humanoid", scale: 1.1, skin: "#7a8c76", head: "human", ears: "pointy", garb: "rags", cloth: "#3c3a30", weapon: "claws", eyes: "#d8f070", hunch: true, tusks: true },
  troglodyte: { body: "humanoid", scale: 1, skin: "#6f8a6a", head: "lizard", crest: "#c0573a", garb: "none", weapon: "club", tail: "#6f8a6a", eyes: "#ffd166" },
  lizard_man: { body: "humanoid", scale: 1.05, skin: "#4f8f63", head: "lizard", crest: "#d0a24a", garb: "loin", cloth: "#6b4a2b", weapon: "spear", shield: "#7a5a32", tail: "#4f8f63", eyes: "#ffd166" },
  doppelganger: { body: "humanoid", scale: 1, skin: "#9c9aa8", head: "blank", garb: "none", weapon: "claws", eyes: "#e6f0ff" },
  medusa: { body: "humanoid", scale: 1, skin: "#8fb08a", head: "hag", snakes: true, garb: "dress", cloth: "#4a2e5a", weapon: "bow", eyes: "#ffe066" },
  harpy: { body: "humanoid", scale: 0.95, skin: "#c79a7a", head: "hag", hair: "#3b2a3b", garb: "none", wings: "bird", cloth: "#6b4a5a", weapon: "claws", eyes: "#ff6b4a" },
  gargoyle: { body: "humanoid", scale: 1, skin: "#7e7f86", head: "gargoyle", horns: "#5d5e66", wings: "bat", tail: "#7e7f86", weapon: "claws", hunch: true, eyes: "#ff6b4a" },
  pixie: { body: "humanoid", scale: 0.4, skin: "#c8e6ff", head: "fey", ears: "pointy", garb: "tunic", cloth: "#6fd3a6", hair: "#f6a6d6", wings: "insect", weapon: "dagger", glow: "#a6f0ff" },
  sprite: { body: "humanoid", scale: 0.38, skin: "#f6d8b8", head: "fey", ears: "pointy", garb: "tunic", cloth: "#9be37d", hair: "#f2d36b", wings: "insect", weapon: "bow", glow: "#ffe9a6" },
  // Undead.
  skeleton: { body: "skeleton", scale: 1, skin: BONE, weapon: "sword", shield: "#6b5a3a", eyes: "#ff7a4a" },
  zombie: { body: "humanoid", scale: 1, skin: "#8fa184", head: "human", garb: "rags", cloth: "#4f4a3e", weapon: "none", reach: true, eyes: "#e8f0b0", hair: "#3a3630" },
  ghoul: { body: "humanoid", scale: 0.95, skin: "#9aa39a", head: "human", ears: "pointy", garb: "rags", cloth: "#3c3a36", weapon: "claws", hunch: true, eyes: "#f04a4a", tusks: true },
  wight: { body: "humanoid", scale: 1, skin: "#b8c0c8", head: "human", garb: "mail", cloth: "#2c2f3a", helm: "#4a4f5c", weapon: "sword", eyes: "#7ad7ff", glow: "#7ad7ff" },
  shadow: { body: "humanoid", scale: 1, skin: "#1e1c2c", head: "blank", garb: "none", weapon: "claws", ghost: true, eyes: "#c6a6ff" },
  // Constructs.
  crystal_living_statue: { body: "humanoid", scale: 1, skin: "#a6e4f0", head: "blank", garb: "none", weapon: "none", crystal: true, eyes: "#ffffff" },
  iron_living_statue: { body: "humanoid", scale: 1, skin: "#6e7686", head: "blank", garb: "plate", cloth: "#6e7686", weapon: "none", eyes: "#ffb35c" },
  rock_living_statue: { body: "humanoid", scale: 1.05, skin: "#8a7f72", head: "blank", garb: "none", weapon: "none", bulk: 1.25, eyes: "#ff8a4a" },
  // Beasts.
  ape_white: { body: "humanoid", scale: 1.25, skin: "#e8e4dc", head: "ape", garb: "fur", cloth: "#ecebe6", weapon: "none", bulk: 1.4, hunch: true, eyes: "#ff8a4a" },
  rock_baboon: { body: "humanoid", scale: 0.95, skin: "#9a8a6e", head: "ape", garb: "fur", cloth: "#8a7a5e", weapon: "club", bulk: 1.15, hunch: true, eyes: "#ffd166" },
  normal_wolf: { body: "quadruped", kind: "wolf", scale: 0.8, skin: "#7d7a80", eyes: "#ffd166" },
  dire_wolf: { body: "quadruped", kind: "wolf", scale: 1.05, skin: "#4e4b55", eyes: "#ff6b4a" },
  mountain_lion: { body: "quadruped", kind: "cat", scale: 0.9, skin: "#c89a5e", eyes: "#9be37d" },
  lion: { body: "quadruped", kind: "cat", scale: 1, skin: "#d4a560", mane: "#8a5a2a", eyes: "#ffd166" },
  shrew_giant: { body: "quadruped", kind: "rodent", scale: 0.45, skin: "#7a5a46", eyes: "#ff4a4a" },
  giant_rat: { body: "quadruped", kind: "rodent", scale: 0.42, skin: "#6e6258", eyes: "#ff4a4a" },
  normal_rat: { body: "quadruped", kind: "rodent", scale: 0.3, skin: "#6e6258", eyes: "#ff4a4a" },
  ferret_giant: { body: "quadruped", kind: "ferret", scale: 0.55, skin: "#c8b08a", pattern: "#5a4632", eyes: "#2a2230" },
  toad_giant: { body: "quadruped", kind: "toad", scale: 0.6, skin: "#7a8a4a", pattern: "#4a5a2a", eyes: "#ffb04a" },
  normal_bat: { body: "flyer", kind: "bat", scale: 0.3, skin: "#5a4a4a", eyes: "#ff8a6a" },
  giant_bat: { body: "flyer", kind: "bat", scale: 0.6, skin: "#4a3e46", eyes: "#ff6b4a" },
  centipede_giant: { body: "worm", kind: "centipede", scale: 0.55, skin: "#9a4a2a", pattern: "#e0a040", eyes: "#2a2a2a" },
  leech_giant: { body: "worm", kind: "leech", scale: 0.7, skin: "#4a3e36", pattern: "#8a7a3a", eyes: "#2a2a2a" },
  cave_locust: { body: "insect", kind: "locust", scale: 0.6, skin: "#8a8a5a", pattern: "#5a5a3a" },
  insect_swarm: { body: "blob", kind: "swarm", scale: 1, skin: "#3a3428" },
  yellow_mould: { body: "blob", kind: "mould", scale: 0.6, skin: "#d8c040" },
  shrieker: { body: "blob", kind: "mushroom", scale: 0.8, skin: "#a88ac8", pattern: "#e8dcf0" },
  // Vermin.
  fire_beetle: { body: "insect", kind: "beetle", scale: 0.7, skin: "#8a2e22", glow: "#ffb04a" },
  oil_beetle: { body: "insect", kind: "beetle", scale: 0.75, skin: "#3c3a46", pattern: "#6b6a2a" },
  tiger_beetle: { body: "insect", kind: "beetle", scale: 0.9, skin: "#c88a2a", pattern: "#2a2018" },
  driver_ant: { body: "insect", kind: "ant", scale: 0.85, skin: "#3a2a22" },
  killer_bee: { body: "insect", kind: "bee", scale: 0.4, skin: "#e0b030", pattern: "#2a2018" },
  robber_fly: { body: "insect", kind: "fly", scale: 0.6, skin: "#4a4436", pattern: "#d0b040" },
  crab_spider: { body: "spider", kind: "crab", scale: 0.7, skin: "#e8e0b0", eyes: "#ff4a4a" },
  black_widow: { body: "spider", kind: "widow", scale: 0.8, skin: "#26222c", pattern: "#e03a3a", eyes: "#ff4a4a" },
  tarantella: { body: "spider", kind: "hairy", scale: 0.85, skin: "#6b4a32", pattern: "#c89a5e", eyes: "#ffd166" },
  spitting_cobra: { body: "serpent", kind: "cobra", scale: 0.7, skin: "#8a7a3a", pattern: "#3a3020", eyes: "#ffd166" },
  pit_viper: { body: "serpent", kind: "viper", scale: 0.65, skin: "#5a7a3a", pattern: "#2e3e1e", eyes: "#ffd166" },
  sea_snake: { body: "serpent", kind: "viper", scale: 0.7, skin: "#3a6a8a", pattern: "#e0e0d0", eyes: "#ffd166" },
  gecko: { body: "lizard", kind: "gecko", scale: 0.6, skin: "#6aa0a0", pattern: "#e0a040", eyes: "#ffd166" },
  draco: { body: "lizard", kind: "draco", scale: 0.75, skin: "#6a7a3a", pattern: "#c0a040", eyes: "#ffd166" },
  stirge: { body: "flyer", kind: "stirge", scale: 0.45, skin: "#8a4a4a", eyes: "#ffd166" },
  carcass_crawler: { body: "worm", scale: 0.95, skin: "#8aa070", pattern: "#c0d090", eyes: "#2a2a2a" },
  // Oozes.
  green_slime: { body: "blob", kind: "slime", scale: 0.7, skin: "#6fcf4a" },
  grey_ooze: { body: "blob", kind: "ooze", scale: 0.8, skin: "#8a8c94" },
  ochre_jelly: { body: "blob", kind: "jelly", scale: 0.9, skin: "#d09a3a" },
  gelatinous_cube: { body: "cube", scale: 1.5, skin: "#8fe0c0" },
  // Shape-changers.
  wererat: { body: "humanoid", scale: 0.95, skin: "#6e6258", head: "dog", ears: "round", garb: "rags", cloth: "#4a4038", weapon: "sword", tail: "#c8a0a0", eyes: "#ff4a4a" },
  werewolf: { body: "humanoid", scale: 1.15, skin: "#6a6670", head: "dog", ears: "pointy", garb: "rags", cloth: "#3e3a44", weapon: "claws", tail: "#6a6670", eyes: "#ffd166", hunch: true, bulk: 1.2 },
  wereboar: { body: "humanoid", scale: 1.1, skin: "#6a5040", head: "boar", ears: "pointy", garb: "rags", cloth: "#4a3a2e", weapon: "claws", eyes: "#ff6b4a", hunch: true, bulk: 1.35 },
  weretiger: { body: "humanoid", scale: 1.1, skin: "#d8883a", head: "cat", pattern: "#2a1a12", garb: "rags", cloth: "#3e3a44", weapon: "claws", tail: "#d8883a", eyes: "#9be37d", bulk: 1.1 },

  // Dungeon levels 4 to 6 (osrlib's level 4-5 and 6-7 tables).
  minotaur: { body: "humanoid", scale: 1.35, skin: "#7a4a2e", head: "bull", horns: "#e8dcc0", hair: "#3a2416", garb: "loin", cloth: "#6a2a22", weapon: "axe", bulk: 1.35, eyes: "#ff6b4a" },
  troll: { body: "humanoid", scale: 1.45, skin: "#6a8a5a", head: "troll", ears: "pointy", hair: "#2a3a2a", garb: "loin", cloth: "#5a4a3a", weapon: "claws", hunch: true, bulk: 1.05, eyes: "#ffb04a" },
  owl_bear: { body: "humanoid", scale: 1.4, skin: "#8a6a4a", head: "owl", pattern: "#e8dcc0", garb: "fur", cloth: "#7a5a3a", weapon: "claws", bulk: 1.55, hunch: true, eyes: "#ffd166" },
  mummy: { body: "humanoid", scale: 1, skin: "#c8b890", head: "mummy", garb: "wraps", weapon: "none", reach: true, eyes: "#ffd166" },
  wraith: { body: "humanoid", scale: 1.05, skin: "#6a6e7a", head: "blank", hood: "#2a2a34", garb: "shroud", cloth: "#34343e", weapon: "claws", ghost: true, eyes: "#9cf0ff", glow: "#9cf0ff" },
  spectre: { body: "humanoid", scale: 1.1, skin: "#a8b8d8", head: "blank", hood: "#7a8ab0", garb: "shroud", cloth: "#9aaad0", weapon: "none", reach: true, ghost: true, eyes: "#ffffff", glow: "#c8e0ff" },
  cave_bear: { body: "quadruped", kind: "bear", scale: 1.4, skin: "#6a4a32", eyes: "#ff8a4a" },
  gorgon: { body: "quadruped", kind: "bull", scale: 1.3, skin: "#7a8494", pattern: "#4a5262", horns: "#d8d0c0", breath: "#9be37d", eyes: "#ff6b4a" },
  blink_dog: { body: "quadruped", kind: "wolf", scale: 0.8, skin: "#c8a860", eyes: "#7ad7ff", afterimage: true },
  hellhound: { body: "quadruped", kind: "wolf", scale: 0.95, skin: "#5a2a22", eyes: "#ffb04a", breath: "#ff7a2a" },
  warp_beast: { body: "quadruped", kind: "cat", scale: 1.15, skin: "#2e2c3a", tentacles: "#3a3848", eyes: "#9be37d", afterimage: true },
  weasel_giant: { body: "quadruped", kind: "ferret", scale: 0.8, skin: "#8a5a32", pattern: "#3a2418", eyes: "#ff4a4a" },
  tuatara: { body: "lizard", kind: "tuatara", scale: 1, skin: "#5a6a4a", pattern: "#c8b070", eyes: "#ffd166" },
  basilisk: { body: "lizard", kind: "basilisk", scale: 1.15, skin: "#4a6a4a", pattern: "#2a3a2a", eyes: "#9bff7a" },
  flame_salamander: { body: "lizard", kind: "salamander", scale: 1.1, skin: "#c8502a", pattern: "#ffb04a", eyes: "#ffe28a" },
  caecilia: { body: "worm", kind: "caecilia", scale: 1.3, skin: "#7a7480" },
  rhagodessa: { body: "spider", kind: "solifuge", scale: 0.95, skin: "#9a5a32", pattern: "#e0b070", eyes: "#2a2230" },
  rust_monster: { body: "insect", kind: "rust", scale: 0.9, skin: "#a86a3a", pattern: "#6a3a22", eyes: "#2a2230" },
  scorpion_giant: { body: "insect", kind: "scorpion", scale: 1, skin: "#6a4226", pattern: "#3a2414", eyes: "#ff4a4a" },
  cockatrice: { body: "flyer", kind: "cockatrice", scale: 0.6, skin: "#c89a4a", pattern: "#5a8a3a", eyes: "#ff6b4a" },
  black_pudding: { body: "blob", kind: "pudding", scale: 1.1, skin: "#24202a" },
  white_dragon: { body: "dragon", scale: 1.8, skin: "#e8eef6", pattern: "#9cc8e8", horns: "#8aa0b8", breath: "#bfe6ff", eyes: "#5ab0ff" },
  hydra: { body: "hydra", scale: 1.6, skin: "#4a7a5a", pattern: "#c8c070", heads: 5, eyes: "#ffd166" },
};

/** Guess a spec for a family the table doesn't list, from words in its id. */
export function specFor(family: string): MonsterSpec {
  const known = FAMILIES[family];
  if (known) return known;
  const id = family.toLowerCase();
  const h = hash(id);
  const tint = hsl(h % 360, 30, 42);
  const rules: [RegExp, MonsterSpec][] = [
    [/npc|adventurer|party/, FAMILIES.adventurer!],
    [/dragon|wyrm|drake/, { ...FAMILIES.white_dragon!, skin: tint, pattern: mix(tint, "#ffffff", 0.4), breath: undefined }],
    [/hydra/, { ...FAMILIES.hydra!, skin: tint }],
    [/mummy/, FAMILIES.mummy!],
    [/wraith|spectre|spirit|ghost|phantom|banshee/, { ...FAMILIES.wraith!, cloth: mix("#34343e", tint, 0.3) }],
    [/bear/, { ...FAMILIES.cave_bear!, skin: tint }],
    [/gorgon|bull|ox\b|bison|cattle/, { ...FAMILIES.gorgon!, skin: tint, breath: undefined }],
    [/minotaur/, FAMILIES.minotaur!],
    [/scorpion/, { ...FAMILIES.scorpion_giant!, skin: tint }],
    [/cockatrice|chicken|rooster/, FAMILIES.cockatrice!],
    [/basilisk/, FAMILIES.basilisk!],
    [/salamander/, FAMILIES.flame_salamander!],
    [/troll/, FAMILIES.troll!],
    [/boar|pig|swine/, { ...FAMILIES.wereboar!, skin: tint }],
    [/tiger/, FAMILIES.weretiger!],
    [/pudding/, FAMILIES.black_pudding!],
    [/skelet|bone/, FAMILIES.skeleton!],
    [/zombie|mummy|ghoul/, { ...FAMILIES.zombie!, skin: mix("#8fa184", tint, 0.3) }],
    [/wight|wraith|spectre|ghost|shadow|phantom/, FAMILIES.wight!],
    [/spider/, { ...FAMILIES.tarantella!, skin: tint }],
    [/beetle/, { ...FAMILIES.oil_beetle!, skin: tint }],
    [/ant\b|_ant/, { ...FAMILIES.driver_ant!, skin: tint }],
    [/bee|wasp|fly|hornet/, { ...FAMILIES.killer_bee!, skin: tint }],
    [/snake|cobra|viper|serpent|python/, { ...FAMILIES.pit_viper!, skin: tint }],
    [/lizard|gecko|draco|croc|dragon/, { ...FAMILIES.draco!, skin: tint }],
    [/wolf|dog|jackal|hound/, { ...FAMILIES.normal_wolf!, skin: tint }],
    [/lion|cat|tiger|panther|leopard/, { ...FAMILIES.mountain_lion!, skin: tint }],
    [/rat|shrew|mouse|weasel/, { ...FAMILIES.giant_rat!, skin: tint }],
    [/swarm/, FAMILIES.insect_swarm!],
    [/\bbat\b|_bat\b|^bat/, { ...FAMILIES.giant_bat!, skin: tint }],
    [/stirge|bird|hawk|owl/, { ...FAMILIES.stirge!, skin: tint }],
    [/mold|mould|fungus|shroom/, { ...FAMILIES.yellow_mould!, skin: tint }],
    [/slime|ooze|jelly|pudding/, { ...FAMILIES.grey_ooze!, skin: tint }],
    [/cube/, FAMILIES.gelatinous_cube!],
    [/centipede|millipede/, { ...FAMILIES.centipede_giant!, skin: tint }],
    [/leech/, { ...FAMILIES.leech_giant!, skin: tint }],
    [/toad|frog/, { ...FAMILIES.toad_giant!, skin: tint }],
    [/locust|grasshopper|cricket/, { ...FAMILIES.cave_locust!, skin: tint }],
    [/worm|crawler/, { ...FAMILIES.carcass_crawler!, skin: tint }],
    [/statue|golem/, FAMILIES.rock_living_statue!],
    [/ape|baboon|gorilla/, { ...FAMILIES.rock_baboon!, skin: tint }],
    [/giant|ogre|troll/, { ...FAMILIES.ogre!, skin: mix("#b38e62", tint, 0.4) }],
    [/orc/, FAMILIES.orc!],
    [/goblin/, FAMILIES.goblin!],
    [/kobold/, FAMILIES.kobold!],
    [/dwarf/, FAMILIES.dwarf_monster!],
    [/elf/, FAMILIES.elf_monster!],
    [/halfling/, FAMILIES.halfling_monster!],
    [/fighter|veteran|guard|soldier|warrior|knight/, FAMILIES.veteran!],
    [/cleric|priest|acolyte|monk/, FAMILIES.acolyte!],
    [/mage|magic|wizard|witch|medium|seer/, FAMILIES.medium!],
    [/thief|bandit|brigand|robber|cutpurse/, FAMILIES.bandit!],
  ];
  for (const [re, spec] of rules) if (re.test(id)) return spec;
  // Anything else: a robed figure in the family's own colour, so families still differ.
  return { body: "humanoid", scale: 1, skin: shade(tint, 0.2), head: "human", garb: "robe", cloth: tint, weapon: "staff", eyes: "#ffd166" };
}

// Drawing ----------------------------------------------------------------------------------------

interface Ctx {
  id: string;
  defs: string[];
  /** Drawn from behind: the back of the head, what it holds behind its body. */
  back: boolean;
  /** Fill for a colour, shaded with a gradient. */
  g(c: Hex, key: string): string;
}

function ctx(id: string, back = false): Ctx {
  const defs: string[] = [];
  const seen = new Set<string>();
  return {
    id,
    defs,
    back,
    g(c, key) {
      const gid = `${id}-${key}`;
      if (!seen.has(gid)) {
        seen.add(gid);
        defs.push(bodyGrad(gid, c));
      }
      return `url(#${gid})`;
    },
  };
}

const line = (c: Hex) => shade(c, -0.55);
/** A point for a path, rounded. */
const pt = (x: number, y: number) => `${f1(x)} ${f1(y)}`;

/** A soft cloud of breath (steam, frost or smoke): overlapping puffs that fade at their edges. */
function breathCloud(c: Ctx, colour: Hex, puffs: readonly (readonly [number, number, number])[]): string {
  const gid = `${c.id}-breath`;
  if (!c.defs.some((d) => d.includes(`id="${gid}"`))) c.defs.push(radial(gid, colour, colour, 0.75, 0));
  return puffs.map(([x, y, r]) => `<circle cx="${x}" cy="${y}" r="${r}" fill="url(#${gid})"/>`).join("");
}

function eyesAt(x: number, y: number, gap: number, r: number, c: Hex, glow = true): string {
  const halo = glow ? `<circle cx="${f1(x - gap)}" cy="${f1(y)}" r="${f1(r * 2.4)}" fill="${c}" opacity="0.25"/><circle cx="${f1(x + gap)}" cy="${f1(y)}" r="${f1(r * 2.4)}" fill="${c}" opacity="0.25"/>` : "";
  return `${halo}<circle cx="${f1(x - gap)}" cy="${f1(y)}" r="${f1(r)}" fill="${c}"/><circle cx="${f1(x + gap)}" cy="${f1(y)}" r="${f1(r)}" fill="${c}"/>`;
}

function weaponArt(w: Weapon, hx: number, hy: number, k: number): string {
  const wood = "#8a5a32";
  const metal = "#d6dbe6";
  switch (w) {
    case "sword":
      return `${capsule(hx, hy + 2, hx - 3, hy - 30 * k, 3.2 * k, metal, "#4a4f5c", 0.8)}<path d="M${f1(hx - 6 * k)} ${f1(hy - 2)} L${f1(hx + 6 * k)} ${f1(hy - 1)}" stroke="#c9a14a" stroke-width="${f1(2.4 * k)}" stroke-linecap="round"/>`;
    case "dagger":
      return `${capsule(hx, hy + 1, hx - 2, hy - 14 * k, 2.6 * k, metal, "#4a4f5c", 0.7)}<path d="M${f1(hx - 4 * k)} ${f1(hy - 1)} L${f1(hx + 4 * k)} ${f1(hy)}" stroke="#c9a14a" stroke-width="${f1(2 * k)}" stroke-linecap="round"/>`;
    case "spear":
      return `${capsule(hx + 1, hy + 22 * k, hx - 2, hy - 44 * k, 2 * k, wood, "#3a2414", 0.6)}<path d="M${f1(hx - 2)} ${f1(hy - 54 * k)} L${f1(hx + 2.5 * k)} ${f1(hy - 43 * k)} L${f1(hx - 6.5 * k)} ${f1(hy - 43 * k)} Z" fill="${metal}" stroke="#4a4f5c" stroke-width="0.8" stroke-linejoin="round"/>`;
    case "club":
      return capsule(hx, hy + 2, hx - 8 * k, hy - 24 * k, 5 * k, "#7a5030", "#3a2414", 0.9) + `<circle cx="${f1(hx - 8 * k)}" cy="${f1(hy - 24 * k)}" r="${f1(4.6 * k)}" fill="#7a5030" stroke="#3a2414" stroke-width="0.9"/>`;
    case "axe":
      return `${capsule(hx, hy + 6, hx - 2, hy - 28 * k, 2.4 * k, wood, "#3a2414", 0.6)}<path d="M${f1(hx - 2)} ${f1(hy - 30 * k)} Q${f1(hx - 14 * k)} ${f1(hy - 28 * k)} ${f1(hx - 13 * k)} ${f1(hy - 16 * k)} Q${f1(hx - 7 * k)} ${f1(hy - 20 * k)} ${f1(hx - 1)} ${f1(hy - 19 * k)} Z" fill="${metal}" stroke="#4a4f5c" stroke-width="0.9" stroke-linejoin="round"/>`;
    case "mace":
      return `${capsule(hx, hy + 4, hx - 2, hy - 22 * k, 2.4 * k, wood, "#3a2414", 0.6)}<circle cx="${f1(hx - 2)}" cy="${f1(hy - 26 * k)}" r="${f1(5 * k)}" fill="${IRON}" stroke="#3c4250" stroke-width="0.9"/><circle cx="${f1(hx - 3.5 * k)}" cy="${f1(hy - 27.5 * k)}" r="${f1(1.6 * k)}" fill="#e6eaf2"/>`;
    case "staff":
      return `${capsule(hx + 1, hy + 28 * k, hx - 1, hy - 36 * k, 2.6 * k, wood, "#3a2414", 0.6)}<circle cx="${f1(hx - 1)}" cy="${f1(hy - 38 * k)}" r="${f1(3.6 * k)}" fill="#9cc3ff" opacity="0.9"/><circle cx="${f1(hx - 1)}" cy="${f1(hy - 38 * k)}" r="${f1(7 * k)}" fill="#9cc3ff" opacity="0.25"/>`;
    case "bow":
      return `<path d="M${f1(hx + 2)} ${f1(hy - 24 * k)} Q${f1(hx - 12 * k)} ${f1(hy)} ${f1(hx + 2)} ${f1(hy + 24 * k)}" fill="none" stroke="${wood}" stroke-width="${f1(2.6 * k)}" stroke-linecap="round"/><path d="M${f1(hx + 2)} ${f1(hy - 24 * k)} L${f1(hx + 2)} ${f1(hy + 24 * k)}" stroke="#e8e0c8" stroke-width="0.6"/>`;
    case "claws":
      return [-1, 0, 1].map((i) => `<path d="M${f1(hx + i * 1.8 * k)} ${f1(hy + 2 * k)} l${f1(i * 1.5 * k)} ${f1(4.5 * k)}" stroke="#f0ead8" stroke-width="${f1(1.2 * k)}" stroke-linecap="round"/>`).join("");
    default:
      return "";
  }
}

function headArt(s: MonsterSpec, c: Ctx, cx: number, cy: number, r: number): string {
  const skin = s.skin;
  const fill = c.g(skin, "skin");
  const ol = line(skin);
  const eye = s.eyes ?? "#2a2230";
  const glowEyes = !!s.eyes;
  let back = "";
  let out = "";
  // Ears behind the head.
  if (s.ears === "pointy") back += `<path d="M${f1(cx - r * 0.85)} ${f1(cy - r * 0.1)} L${f1(cx - r * 1.55)} ${f1(cy - r * 0.75)} L${f1(cx - r * 0.7)} ${f1(cy + r * 0.3)} Z M${f1(cx + r * 0.85)} ${f1(cy - r * 0.1)} L${f1(cx + r * 1.55)} ${f1(cy - r * 0.75)} L${f1(cx + r * 0.7)} ${f1(cy + r * 0.3)} Z" fill="${fill}" stroke="${ol}" stroke-width="1" stroke-linejoin="round"/>`;
  if (s.ears === "long") back += `<path d="M${f1(cx - r * 0.8)} ${f1(cy)} Q${f1(cx - r * 2.2)} ${f1(cy - r * 0.9)} ${f1(cx - r * 2.3)} ${f1(cy - r * 0.4)} Q${f1(cx - r * 1.6)} ${f1(cy + r * 0.2)} ${f1(cx - r * 0.7)} ${f1(cy + r * 0.35)} Z M${f1(cx + r * 0.8)} ${f1(cy)} Q${f1(cx + r * 2.2)} ${f1(cy - r * 0.9)} ${f1(cx + r * 2.3)} ${f1(cy - r * 0.4)} Q${f1(cx + r * 1.6)} ${f1(cy + r * 0.2)} ${f1(cx + r * 0.7)} ${f1(cy + r * 0.35)} Z" fill="${fill}" stroke="${ol}" stroke-width="1" stroke-linejoin="round"/>`;
  if (s.ears === "round" || s.head === "bear") back += `<circle cx="${f1(cx - r * 0.78)}" cy="${f1(cy - r * 0.72)}" r="${f1(r * 0.38)}" fill="${fill}" stroke="${ol}" stroke-width="1"/><circle cx="${f1(cx + r * 0.78)}" cy="${f1(cy - r * 0.72)}" r="${f1(r * 0.38)}" fill="${fill}" stroke="${ol}" stroke-width="1"/>`;
  if (s.snakes) {
    for (let i = 0; i < 7; i++) {
      const a = -Math.PI * (0.1 + (i / 6) * 0.8);
      const x1 = cx + Math.cos(a) * r * 0.7;
      const y1 = cy + Math.sin(a) * r * 0.7;
      const x2 = cx + Math.cos(a) * r * 1.9;
      const y2 = cy + Math.sin(a) * r * 1.7;
      back += `<path d="M${f1(x1)} ${f1(y1)} Q${f1((x1 + x2) / 2 + 3)} ${f1((y1 + y2) / 2 - 2)} ${f1(x2)} ${f1(y2)}" fill="none" stroke="#5a8a3a" stroke-width="${f1(r * 0.28)}" stroke-linecap="round"/><circle cx="${f1(x2)}" cy="${f1(y2)}" r="${f1(r * 0.2)}" fill="#6fa04a"/>`;
    }
  }
  if (s.horns && s.head !== "bull") back += `<path d="M${f1(cx - r * 0.5)} ${f1(cy - r * 0.7)} Q${f1(cx - r * 1.4)} ${f1(cy - r * 1.5)} ${f1(cx - r * 0.9)} ${f1(cy - r * 2)} Q${f1(cx - r * 0.9)} ${f1(cy - r * 1.3)} ${f1(cx - r * 0.15)} ${f1(cy - r * 0.9)} Z M${f1(cx + r * 0.5)} ${f1(cy - r * 0.7)} Q${f1(cx + r * 1.4)} ${f1(cy - r * 1.5)} ${f1(cx + r * 0.9)} ${f1(cy - r * 2)} Q${f1(cx + r * 0.9)} ${f1(cy - r * 1.3)} ${f1(cx + r * 0.15)} ${f1(cy - r * 0.9)} Z" fill="${s.horns}" stroke="${line(s.horns)}" stroke-width="0.9" stroke-linejoin="round"/>`;
  if (s.crest) back += `<path d="M${f1(cx - r * 0.3)} ${f1(cy - r * 0.8)} L${f1(cx)} ${f1(cy - r * 1.7)} L${f1(cx + r * 0.35)} ${f1(cy - r * 0.8)} L${f1(cx + r * 0.6)} ${f1(cy - r * 1.4)} L${f1(cx + r * 0.75)} ${f1(cy - r * 0.5)} Z" fill="${s.crest}" stroke="${line(s.crest)}" stroke-width="0.8" stroke-linejoin="round"/>`;
  if (s.hair && s.head !== "hag" && s.head !== "bull") back += `<ellipse cx="${f1(cx)}" cy="${f1(cy + r * 0.05)}" rx="${f1(r * 1.08)}" ry="${f1(r * 1.1)}" fill="${s.hair}"/>`;
  if (s.head === "hag" && s.hair) back += `<path d="M${f1(cx - r * 1.1)} ${f1(cy - r * 0.2)} Q${f1(cx - r * 1.6)} ${f1(cy + r * 1.6)} ${f1(cx - r * 0.6)} ${f1(cy + r * 2)} L${f1(cx + r * 0.6)} ${f1(cy + r * 2)} Q${f1(cx + r * 1.6)} ${f1(cy + r * 1.6)} ${f1(cx + r * 1.1)} ${f1(cy - r * 0.2)} Q${f1(cx)} ${f1(cy - r * 1.6)} ${f1(cx - r * 1.1)} ${f1(cy - r * 0.2)} Z" fill="${s.hair}"/>`;
  if (c.back) return back + backOfHead(s, c, cx, cy, r);
  if (s.hood) back += `<path d="M${f1(cx - r * 1.25)} ${f1(cy + r * 1.1)} Q${f1(cx - r * 1.4)} ${f1(cy - r * 1.5)} ${f1(cx)} ${f1(cy - r * 1.45)} Q${f1(cx + r * 1.4)} ${f1(cy - r * 1.5)} ${f1(cx + r * 1.25)} ${f1(cy + r * 1.1)} Z" fill="${c.g(s.hood, "hood")}" stroke="${line(s.hood)}" stroke-width="1"/>`;

  // The face.
  switch (s.head) {
    case "pig":
      out += `<circle cx="${f1(cx)}" cy="${f1(cy)}" r="${f1(r)}" fill="${fill}" stroke="${ol}" stroke-width="1.1"/><ellipse cx="${f1(cx)}" cy="${f1(cy + r * 0.35)}" rx="${f1(r * 0.42)}" ry="${f1(r * 0.3)}" fill="${shade(skin, 0.15)}" stroke="${ol}" stroke-width="0.8"/><circle cx="${f1(cx - r * 0.14)}" cy="${f1(cy + r * 0.36)}" r="${f1(r * 0.07)}" fill="${ol}"/><circle cx="${f1(cx + r * 0.14)}" cy="${f1(cy + r * 0.36)}" r="${f1(r * 0.07)}" fill="${ol}"/>`;
      out += eyesAt(cx, cy - r * 0.22, r * 0.36, r * 0.12, eye, glowEyes);
      out += `<path d="M${f1(cx - r * 0.75)} ${f1(cy - r * 0.42)} L${f1(cx - r * 0.15)} ${f1(cy - r * 0.32)} M${f1(cx + r * 0.75)} ${f1(cy - r * 0.42)} L${f1(cx + r * 0.15)} ${f1(cy - r * 0.32)}" stroke="${ol}" stroke-width="1.2" stroke-linecap="round"/>`;
      break;
    case "dog":
    case "hyena":
      out += `<circle cx="${f1(cx)}" cy="${f1(cy - r * 0.1)}" r="${f1(r * 0.92)}" fill="${fill}" stroke="${ol}" stroke-width="1.1"/><path d="M${f1(cx - r * 0.5)} ${f1(cy + r * 0.05)} Q${f1(cx)} ${f1(cy + r * 1.35)} ${f1(cx + r * 0.5)} ${f1(cy + r * 0.05)} Z" fill="${shade(skin, 0.12)}" stroke="${ol}" stroke-width="0.9" stroke-linejoin="round"/><circle cx="${f1(cx)}" cy="${f1(cy + r * 0.75)}" r="${f1(r * 0.15)}" fill="#1e1a22"/>`;
      if (s.head === "hyena") out += `<path d="M${f1(cx - r * 0.7)} ${f1(cy - r * 0.4)} L${f1(cx - r * 1.1)} ${f1(cy - r * 1.4)} L${f1(cx - r * 0.25)} ${f1(cy - r * 0.8)} Z M${f1(cx + r * 0.7)} ${f1(cy - r * 0.4)} L${f1(cx + r * 1.1)} ${f1(cy - r * 1.4)} L${f1(cx + r * 0.25)} ${f1(cy - r * 0.8)} Z" fill="${fill}" stroke="${ol}" stroke-width="0.9" stroke-linejoin="round"/>${s.pattern ? `<circle cx="${f1(cx - r * 0.45)}" cy="${f1(cy - r * 0.55)}" r="${f1(r * 0.12)}" fill="${s.pattern}"/><circle cx="${f1(cx + r * 0.4)}" cy="${f1(cy - r * 0.6)}" r="${f1(r * 0.1)}" fill="${s.pattern}"/>` : ""}`;
      out += eyesAt(cx, cy - r * 0.28, r * 0.36, r * 0.12, eye, glowEyes);
      break;
    case "bear":
      out += `<circle cx="${f1(cx)}" cy="${f1(cy)}" r="${f1(r)}" fill="${fill}" stroke="${ol}" stroke-width="1.1"/><ellipse cx="${f1(cx)}" cy="${f1(cy + r * 0.38)}" rx="${f1(r * 0.48)}" ry="${f1(r * 0.36)}" fill="${shade(skin, 0.25)}"/><ellipse cx="${f1(cx)}" cy="${f1(cy + r * 0.22)}" rx="${f1(r * 0.18)}" ry="${f1(r * 0.12)}" fill="#1e1a22"/>`;
      out += eyesAt(cx, cy - r * 0.2, r * 0.38, r * 0.12, eye, glowEyes);
      break;
    case "lizard":
      out += `<path d="M${f1(cx - r * 0.9)} ${f1(cy - r * 0.2)} Q${f1(cx - r * 0.9)} ${f1(cy - r * 1.05)} ${f1(cx)} ${f1(cy - r * 1.05)} Q${f1(cx + r * 0.9)} ${f1(cy - r * 1.05)} ${f1(cx + r * 0.9)} ${f1(cy - r * 0.2)} Q${f1(cx + r * 0.75)} ${f1(cy + r * 1.2)} ${f1(cx)} ${f1(cy + r * 1.3)} Q${f1(cx - r * 0.75)} ${f1(cy + r * 1.2)} ${f1(cx - r * 0.9)} ${f1(cy - r * 0.2)} Z" fill="${fill}" stroke="${ol}" stroke-width="1.1"/>`;
      out += `<path d="M${f1(cx - r * 0.35)} ${f1(cy + r * 0.85)} Q${f1(cx)} ${f1(cy + r * 1.0)} ${f1(cx + r * 0.35)} ${f1(cy + r * 0.85)}" stroke="${ol}" stroke-width="0.9" fill="none"/>`;
      out += `<ellipse cx="${f1(cx - r * 0.48)}" cy="${f1(cy - r * 0.3)}" rx="${f1(r * 0.2)}" ry="${f1(r * 0.13)}" fill="${eye}"/><ellipse cx="${f1(cx + r * 0.48)}" cy="${f1(cy - r * 0.3)}" rx="${f1(r * 0.2)}" ry="${f1(r * 0.13)}" fill="${eye}"/><path d="M${f1(cx - r * 0.48)} ${f1(cy - r * 0.42)} L${f1(cx - r * 0.48)} ${f1(cy - r * 0.18)} M${f1(cx + r * 0.48)} ${f1(cy - r * 0.42)} L${f1(cx + r * 0.48)} ${f1(cy - r * 0.18)}" stroke="#1e1a22" stroke-width="0.9"/>`;
      break;
    case "ape":
      out += `<circle cx="${f1(cx)}" cy="${f1(cy)}" r="${f1(r)}" fill="${fill}" stroke="${ol}" stroke-width="1.1"/><ellipse cx="${f1(cx)}" cy="${f1(cy + r * 0.32)}" rx="${f1(r * 0.62)}" ry="${f1(r * 0.48)}" fill="${shade(skin, -0.12)}"/><path d="M${f1(cx - r * 0.75)} ${f1(cy - r * 0.32)} Q${f1(cx)} ${f1(cy - r * 0.62)} ${f1(cx + r * 0.75)} ${f1(cy - r * 0.32)}" stroke="${ol}" stroke-width="${f1(r * 0.22)}" stroke-linecap="round" fill="none"/>`;
      out += eyesAt(cx, cy - r * 0.12, r * 0.32, r * 0.11, eye, glowEyes);
      out += `<path d="M${f1(cx - r * 0.3)} ${f1(cy + r * 0.55)} Q${f1(cx)} ${f1(cy + r * 0.68)} ${f1(cx + r * 0.3)} ${f1(cy + r * 0.55)}" stroke="${ol}" stroke-width="0.9" fill="none"/>`;
      break;
    case "blank":
      out += `<ellipse cx="${f1(cx)}" cy="${f1(cy)}" rx="${f1(r * 0.88)}" ry="${f1(r * 1.05)}" fill="${fill}" stroke="${ol}" stroke-width="1.1"/>`;
      out += `<path d="M${f1(cx - r * 0.55)} ${f1(cy - r * 0.1)} L${f1(cx - r * 0.18)} ${f1(cy - r * 0.04)} M${f1(cx + r * 0.55)} ${f1(cy - r * 0.1)} L${f1(cx + r * 0.18)} ${f1(cy - r * 0.04)}" stroke="${eye}" stroke-width="${f1(r * 0.16)}" stroke-linecap="round"/>`;
      break;
    case "gargoyle":
      out += `<path d="M${f1(cx - r)} ${f1(cy - r * 0.3)} L${f1(cx - r * 0.6)} ${f1(cy - r)} L${f1(cx + r * 0.6)} ${f1(cy - r)} L${f1(cx + r)} ${f1(cy - r * 0.3)} L${f1(cx + r * 0.6)} ${f1(cy + r)} L${f1(cx - r * 0.6)} ${f1(cy + r)} Z" fill="${fill}" stroke="${ol}" stroke-width="1.1" stroke-linejoin="round"/>`;
      out += eyesAt(cx, cy - r * 0.2, r * 0.36, r * 0.13, eye, true);
      out += `<path d="M${f1(cx - r * 0.45)} ${f1(cy + r * 0.45)} L${f1(cx + r * 0.45)} ${f1(cy + r * 0.45)}" stroke="${ol}" stroke-width="1.2"/><path d="M${f1(cx - r * 0.3)} ${f1(cy + r * 0.45)} l1 2 l1 -2 M${f1(cx + r * 0.1)} ${f1(cy + r * 0.45)} l1 2 l1 -2" stroke="#f0ead8" stroke-width="0.8" fill="none"/>`;
      break;
    case "bull": {
      // Horns sweeping out and up, a broad brow, a pale muzzle.
      const hc = s.horns ?? "#e8dcc0";
      back += `<path d="M${pt(cx - r * 0.6, cy - r * 0.55)} Q${pt(cx - r * 1.95, cy - r * 0.55)} ${pt(cx - r * 2.0, cy - r * 1.75)} Q${pt(cx - r * 1.5, cy - r * 0.95)} ${pt(cx - r * 0.5, cy - r * 0.1)} Z M${pt(cx + r * 0.6, cy - r * 0.55)} Q${pt(cx + r * 1.95, cy - r * 0.55)} ${pt(cx + r * 2.0, cy - r * 1.75)} Q${pt(cx + r * 1.5, cy - r * 0.95)} ${pt(cx + r * 0.5, cy - r * 0.1)} Z" fill="${c.g(hc, "horn")}" stroke="${line(hc)}" stroke-width="0.9" stroke-linejoin="round"/>`;
      back += `<ellipse cx="${f1(cx - r * 1.05)}" cy="${f1(cy - r * 0.05)}" rx="${f1(r * 0.45)}" ry="${f1(r * 0.2)}" transform="rotate(20 ${pt(cx - r * 1.05, cy - r * 0.05)})" fill="${fill}" stroke="${ol}" stroke-width="0.9"/><ellipse cx="${f1(cx + r * 1.05)}" cy="${f1(cy - r * 0.05)}" rx="${f1(r * 0.45)}" ry="${f1(r * 0.2)}" transform="rotate(-20 ${pt(cx + r * 1.05, cy - r * 0.05)})" fill="${fill}" stroke="${ol}" stroke-width="0.9"/>`;
      out += `<path d="M${pt(cx - r * 0.9, cy - r * 0.45)} Q${pt(cx, cy - r * 1.3)} ${pt(cx + r * 0.9, cy - r * 0.45)} L${pt(cx + r * 0.62, cy + r * 0.55)} Q${pt(cx, cy + r * 0.75)} ${pt(cx - r * 0.62, cy + r * 0.55)} Z" fill="${fill}" stroke="${ol}" stroke-width="1.1" stroke-linejoin="round"/>`;
      if (s.hair) out += `<path d="M${pt(cx - r * 0.45, cy - r * 0.85)} Q${pt(cx, cy - r * 0.2)} ${pt(cx + r * 0.45, cy - r * 0.85)} Q${pt(cx, cy - r * 1.2)} ${pt(cx - r * 0.45, cy - r * 0.85)} Z" fill="${s.hair}"/>`;
      out += `<ellipse cx="${f1(cx)}" cy="${f1(cy + r * 0.62)}" rx="${f1(r * 0.62)}" ry="${f1(r * 0.42)}" fill="${shade(skin, 0.25)}" stroke="${ol}" stroke-width="0.9"/><ellipse cx="${f1(cx - r * 0.22)}" cy="${f1(cy + r * 0.62)}" rx="${f1(r * 0.1)}" ry="${f1(r * 0.14)}" fill="${ol}"/><ellipse cx="${f1(cx + r * 0.22)}" cy="${f1(cy + r * 0.62)}" rx="${f1(r * 0.1)}" ry="${f1(r * 0.14)}" fill="${ol}"/>`;
      out += eyesAt(cx, cy - r * 0.2, r * 0.42, r * 0.12, eye, glowEyes);
      break;
    }
    case "owl": {
      // A feathered face disc, ear tufts, great round eyes and a hooked beak.
      back += `<path d="M${pt(cx - r * 0.7, cy - r * 0.55)} L${pt(cx - r * 1.05, cy - r * 1.55)} L${pt(cx - r * 0.2, cy - r * 0.9)} Z M${pt(cx + r * 0.7, cy - r * 0.55)} L${pt(cx + r * 1.05, cy - r * 1.55)} L${pt(cx + r * 0.2, cy - r * 0.9)} Z" fill="${fill}" stroke="${ol}" stroke-width="0.9" stroke-linejoin="round"/>`;
      out += `<circle cx="${f1(cx)}" cy="${f1(cy)}" r="${f1(r * 1.04)}" fill="${fill}" stroke="${ol}" stroke-width="1.1"/>`;
      const disc = s.pattern ?? shade(skin, 0.4);
      for (const d of [-1, 1]) {
        out += `<circle cx="${f1(cx + d * r * 0.42)}" cy="${f1(cy - r * 0.08)}" r="${f1(r * 0.52)}" fill="${disc}" stroke="${shade(disc, -0.35)}" stroke-width="0.7"/>`;
        out += `<circle cx="${f1(cx + d * r * 0.42)}" cy="${f1(cy - r * 0.08)}" r="${f1(r * 0.27)}" fill="${eye}"/><circle cx="${f1(cx + d * r * 0.42)}" cy="${f1(cy - r * 0.08)}" r="${f1(r * 0.13)}" fill="#1e1a22"/>`;
      }
      out += `<path d="M${pt(cx - r * 0.2, cy + r * 0.25)} L${pt(cx + r * 0.2, cy + r * 0.25)} L${pt(cx, cy + r * 0.8)} Z" fill="#d8b84a" stroke="#6a5420" stroke-width="0.8" stroke-linejoin="round"/>`;
      break;
    }
    case "boar": {
      // A bristling ridge, a long snout and tusks curling up.
      back += `<path d="M${pt(cx - r * 0.7, cy - r * 0.6)} l${f1(r * 0.15)} ${f1(-r * 0.7)} l${f1(r * 0.2)} ${f1(r * 0.45)} l${f1(r * 0.2)} ${f1(-r * 0.75)} l${f1(r * 0.2)} ${f1(r * 0.5)} l${f1(r * 0.2)} ${f1(-r * 0.7)} l${f1(r * 0.2)} ${f1(r * 0.55)} l${f1(r * 0.2)} ${f1(-r * 0.55)} l${f1(r * 0.05)} ${f1(r * 0.95)} Z" fill="${shade(skin, -0.35)}"/>`;
      out += `<circle cx="${f1(cx)}" cy="${f1(cy)}" r="${f1(r)}" fill="${fill}" stroke="${ol}" stroke-width="1.1"/>`;
      out += `<ellipse cx="${f1(cx)}" cy="${f1(cy + r * 0.55)}" rx="${f1(r * 0.5)}" ry="${f1(r * 0.38)}" fill="${shade(skin, 0.18)}" stroke="${ol}" stroke-width="0.9"/><circle cx="${f1(cx - r * 0.17)}" cy="${f1(cy + r * 0.58)}" r="${f1(r * 0.08)}" fill="${ol}"/><circle cx="${f1(cx + r * 0.17)}" cy="${f1(cy + r * 0.58)}" r="${f1(r * 0.08)}" fill="${ol}"/>`;
      out += `<path d="M${pt(cx - r * 0.42, cy + r * 0.8)} Q${pt(cx - r * 0.95, cy + r * 0.6)} ${pt(cx - r * 0.85, cy - r * 0.1)} Q${pt(cx - r * 0.7, cy + r * 0.5)} ${pt(cx - r * 0.3, cy + r * 0.62)} Z M${pt(cx + r * 0.42, cy + r * 0.8)} Q${pt(cx + r * 0.95, cy + r * 0.6)} ${pt(cx + r * 0.85, cy - r * 0.1)} Q${pt(cx + r * 0.7, cy + r * 0.5)} ${pt(cx + r * 0.3, cy + r * 0.62)} Z" fill="#f4eedc" stroke="#8a8270" stroke-width="0.6"/>`;
      out += eyesAt(cx, cy - r * 0.25, r * 0.38, r * 0.11, eye, glowEyes);
      out += `<path d="M${pt(cx - r * 0.72, cy - r * 0.48)} L${pt(cx - r * 0.15, cy - r * 0.36)} M${pt(cx + r * 0.72, cy - r * 0.48)} L${pt(cx + r * 0.15, cy - r * 0.36)}" stroke="${ol}" stroke-width="1.2" stroke-linecap="round"/>`;
      break;
    }
    case "cat": {
      // A big cat's head: tall ears, a pale muzzle, slit eyes and stripes.
      back += `<path d="M${pt(cx - r * 0.85, cy - r * 0.3)} L${pt(cx - r * 0.8, cy - r * 1.3)} L${pt(cx - r * 0.15, cy - r * 0.85)} Z M${pt(cx + r * 0.85, cy - r * 0.3)} L${pt(cx + r * 0.8, cy - r * 1.3)} L${pt(cx + r * 0.15, cy - r * 0.85)} Z" fill="${fill}" stroke="${ol}" stroke-width="0.9" stroke-linejoin="round"/>`;
      out += `<ellipse cx="${f1(cx)}" cy="${f1(cy)}" rx="${f1(r * 1.02)}" ry="${f1(r * 0.94)}" fill="${fill}" stroke="${ol}" stroke-width="1.1"/>`;
      if (s.pattern) out += `<path d="M${pt(cx, cy - r * 0.9)} L${pt(cx, cy - r * 0.5)} M${pt(cx - r * 0.3, cy - r * 0.86)} L${pt(cx - r * 0.2, cy - r * 0.55)} M${pt(cx + r * 0.3, cy - r * 0.86)} L${pt(cx + r * 0.2, cy - r * 0.55)} M${pt(cx - r * 1.0, cy + r * 0.05)} L${pt(cx - r * 0.6, cy + r * 0.1)} M${pt(cx - r * 0.98, cy + r * 0.35)} L${pt(cx - r * 0.62, cy + r * 0.3)} M${pt(cx + r * 1.0, cy + r * 0.05)} L${pt(cx + r * 0.6, cy + r * 0.1)} M${pt(cx + r * 0.98, cy + r * 0.35)} L${pt(cx + r * 0.62, cy + r * 0.3)}" stroke="${s.pattern}" stroke-width="${f1(r * 0.13)}" stroke-linecap="round"/>`;
      out += `<ellipse cx="${f1(cx)}" cy="${f1(cy + r * 0.45)}" rx="${f1(r * 0.52)}" ry="${f1(r * 0.34)}" fill="${shade(skin, 0.5)}"/><path d="M${pt(cx - r * 0.14, cy + r * 0.22)} L${pt(cx + r * 0.14, cy + r * 0.22)} L${pt(cx, cy + r * 0.38)} Z" fill="#3a2020"/><path d="M${pt(cx, cy + r * 0.38)} L${pt(cx, cy + r * 0.55)} M${pt(cx - r * 0.22, cy + r * 0.62)} Q${pt(cx, cy + r * 0.5)} ${pt(cx + r * 0.22, cy + r * 0.62)}" stroke="${ol}" stroke-width="0.8" fill="none"/>`;
      for (const d of [-1, 1]) out += `<ellipse cx="${f1(cx + d * r * 0.38)}" cy="${f1(cy - r * 0.14)}" rx="${f1(r * 0.19)}" ry="${f1(r * 0.14)}" fill="${eye}"/><path d="M${pt(cx + d * r * 0.38, cy - r * 0.27)} L${pt(cx + d * r * 0.38, cy - r * 0.01)}" stroke="#1e1a22" stroke-width="${f1(r * 0.07)}"/>`;
      break;
    }
    case "troll": {
      // A long face with a drooping nose, warts and a wide mouth.
      out += `<ellipse cx="${f1(cx)}" cy="${f1(cy + r * 0.1)}" rx="${f1(r * 0.84)}" ry="${f1(r * 1.12)}" fill="${fill}" stroke="${ol}" stroke-width="1.1"/>`;
      out += eyesAt(cx, cy - r * 0.28, r * 0.34, r * 0.12, eye, glowEyes);
      out += `<path d="M${pt(cx - r * 0.4, cy + r * 0.86)} Q${pt(cx, cy + r * 1.02)} ${pt(cx + r * 0.4, cy + r * 0.86)}" stroke="${ol}" stroke-width="1" fill="none"/><path d="M${pt(cx - r * 0.3, cy + r * 0.9)} l${f1(r * 0.06)} ${f1(-r * 0.22)} l${f1(r * 0.08)} ${f1(r * 0.24)} M${pt(cx + r * 0.16, cy + r * 0.94)} l${f1(r * 0.06)} ${f1(-r * 0.22)} l${f1(r * 0.08)} ${f1(r * 0.22)}" fill="#f0ead0"/>`;
      out += `<path d="M${pt(cx - r * 0.14, cy - r * 0.18)} Q${pt(cx - r * 0.08, cy + r * 0.7)} ${pt(cx + r * 0.02, cy + r * 0.78)} Q${pt(cx + r * 0.38, cy + r * 0.72)} ${pt(cx + r * 0.14, cy - r * 0.18)} Z" fill="${shade(skin, 0.1)}" stroke="${ol}" stroke-width="0.9" stroke-linejoin="round"/>`;
      out += `<circle cx="${f1(cx - r * 0.5)}" cy="${f1(cy + r * 0.3)}" r="${f1(r * 0.08)}" fill="${shade(skin, -0.3)}"/><circle cx="${f1(cx + r * 0.55)}" cy="${f1(cy + r * 0.45)}" r="${f1(r * 0.07)}" fill="${shade(skin, -0.3)}"/>`;
      break;
    }
    case "mummy": {
      // A head wrapped in linen, a dark gap where the eyes burn.
      out += `<ellipse cx="${f1(cx)}" cy="${f1(cy)}" rx="${f1(r * 0.9)}" ry="${f1(r)}" fill="${fill}" stroke="${ol}" stroke-width="1.1"/>`;
      for (let i = -3; i <= 3; i++) if (i !== 0) out += `<path d="M${pt(cx - r * 0.85, cy + i * r * 0.27 + r * 0.05)} L${pt(cx + r * 0.85, cy + i * r * 0.27 - r * 0.08)}" stroke="${shade(skin, -0.28)}" stroke-width="0.8"/>`;
      out += `<path d="M${pt(cx - r * 0.72, cy - r * 0.28)} L${pt(cx + r * 0.72, cy - r * 0.36)} L${pt(cx + r * 0.7, cy + r * 0.02)} L${pt(cx - r * 0.7, cy + r * 0.08)} Z" fill="#1e1a22"/>`;
      out += eyesAt(cx, cy - r * 0.14, r * 0.34, r * 0.11, eye, true);
      out += `<path d="M${pt(cx + r * 0.6, cy + r * 0.6)} q${f1(r * 0.5)} ${f1(r * 0.3)} ${f1(r * 0.4)} ${f1(r * 1.1)}" stroke="${skin}" stroke-width="${f1(r * 0.22)}" fill="none" stroke-linecap="round"/>`;
      break;
    }
    default: {
      // human, hag, fey
      const narrow = s.head === "fey" ? 0.86 : 1;
      out += `<ellipse cx="${f1(cx)}" cy="${f1(cy)}" rx="${f1(r * 0.9 * narrow)}" ry="${f1(r)}" fill="${fill}" stroke="${ol}" stroke-width="1.1"/>`;
      out += eyesAt(cx, cy - r * 0.08, r * 0.34, r * (s.eyes ? 0.13 : 0.1), eye, glowEyes);
      if (s.head === "hag") out += `<path d="M${f1(cx)} ${f1(cy)} L${f1(cx + r * 0.1)} ${f1(cy + r * 0.4)} L${f1(cx - r * 0.08)} ${f1(cy + r * 0.35)}" stroke="${ol}" stroke-width="0.9" fill="none" stroke-linejoin="round"/>`;
      out += `<path d="M${f1(cx - r * 0.28)} ${f1(cy + r * 0.52)} Q${f1(cx)} ${f1(cy + r * (s.tusks || s.eyes ? 0.48 : 0.64))} ${f1(cx + r * 0.28)} ${f1(cy + r * 0.52)}" stroke="${ol}" stroke-width="0.9" fill="none" stroke-linecap="round"/>`;
    }
  }
  if (s.tusks) out += `<path d="M${f1(cx - r * 0.3)} ${f1(cy + r * 0.55)} L${f1(cx - r * 0.36)} ${f1(cy + r * 0.2)} L${f1(cx - r * 0.18)} ${f1(cy + r * 0.52)} Z M${f1(cx + r * 0.3)} ${f1(cy + r * 0.55)} L${f1(cx + r * 0.36)} ${f1(cy + r * 0.2)} L${f1(cx + r * 0.18)} ${f1(cy + r * 0.52)} Z" fill="#f4eedc"/>`;
  if (s.beard) out += `<path d="M${f1(cx - r * 0.8)} ${f1(cy + r * 0.1)} Q${f1(cx - r * 0.9)} ${f1(cy + r * 1.7)} ${f1(cx)} ${f1(cy + r * 2)} Q${f1(cx + r * 0.9)} ${f1(cy + r * 1.7)} ${f1(cx + r * 0.8)} ${f1(cy + r * 0.1)} Q${f1(cx)} ${f1(cy + r * 0.85)} ${f1(cx - r * 0.8)} ${f1(cy + r * 0.1)} Z" fill="${c.g(s.beard, "beard")}" stroke="${line(s.beard)}" stroke-width="0.8"/>`;
  if (s.hair && !s.helm && !s.hood && s.head !== "hag" && s.head !== "bull") out += `<path d="M${f1(cx - r * 0.92)} ${f1(cy - r * 0.05)} Q${f1(cx - r)} ${f1(cy - r * 1.15)} ${f1(cx)} ${f1(cy - r * 1.08)} Q${f1(cx + r)} ${f1(cy - r * 1.15)} ${f1(cx + r * 0.92)} ${f1(cy - r * 0.05)} Q${f1(cx + r * 0.4)} ${f1(cy - r * 0.7)} ${f1(cx - r * 0.92)} ${f1(cy - r * 0.05)} Z" fill="${c.g(s.hair, "hair")}"/>`;
  if (s.helm) out += `<path d="M${f1(cx - r * 0.98)} ${f1(cy - r * 0.05)} Q${f1(cx - r)} ${f1(cy - r * 1.2)} ${f1(cx)} ${f1(cy - r * 1.18)} Q${f1(cx + r)} ${f1(cy - r * 1.2)} ${f1(cx + r * 0.98)} ${f1(cy - r * 0.05)} Z" fill="${c.g(s.helm, "helm")}" stroke="${line(s.helm)}" stroke-width="1"/><path d="M${f1(cx)} ${f1(cy - r * 0.1)} L${f1(cx)} ${f1(cy + r * 0.38)}" stroke="${s.helm}" stroke-width="${f1(r * 0.18)}" stroke-linecap="round"/>`;
  return back + out;
}

/** The back of a head: skin, then hair, a hood or a helm over it. No face. */
function backOfHead(s: MonsterSpec, c: Ctx, cx: number, cy: number, r: number): string {
  const fill = c.g(s.skin, "skin");
  let out = `<ellipse cx="${f1(cx)}" cy="${f1(cy)}" rx="${f1(r * 0.95)}" ry="${f1(r)}" fill="${fill}" stroke="${line(s.skin)}" stroke-width="1.1"/>`;
  const cap = (fillC: string, stroke: Hex, low: number) =>
    `<path d="M${pt(cx - r * 1.02, cy + r * low)} Q${pt(cx - r * 1.08, cy - r * 1.2)} ${pt(cx, cy - r * 1.16)} Q${pt(cx + r * 1.08, cy - r * 1.2)} ${pt(cx + r * 1.02, cy + r * low)} Q${pt(cx, cy + r * (low + 0.25))} ${pt(cx - r * 1.02, cy + r * low)} Z" fill="${fillC}" stroke="${line(stroke)}" stroke-width="1"/>`;
  if (s.hood) out += cap(c.g(s.hood, "hood"), s.hood, 1.05);
  else if (s.helm) out += cap(c.g(s.helm, "helm"), s.helm, 0.2);
  else if (s.hair && s.head !== "bull") out += cap(s.hair, s.hair, s.head === "hag" ? 1.6 : 0.75);
  if (s.mane) out += cap(s.mane, s.mane, 0.9);
  return out;
}

function wingsArt(s: MonsterSpec, c: Ctx, cx: number, top: number): string {
  if (!s.wings) return "";
  if (s.wings === "insect")
    return `<ellipse cx="${f1(cx - 15)}" cy="${f1(top + 16)}" rx="15" ry="7" transform="rotate(-30 ${f1(cx - 15)} ${f1(top + 16)})" fill="#e6f6ff" opacity="0.55" stroke="#ffffff" stroke-width="0.6"/><ellipse cx="${f1(cx + 15)}" cy="${f1(top + 16)}" rx="15" ry="7" transform="rotate(30 ${f1(cx + 15)} ${f1(top + 16)})" fill="#e6f6ff" opacity="0.55" stroke="#ffffff" stroke-width="0.6"/>`;
  const col = s.wings === "bird" ? (s.cloth ?? "#6b4a5a") : shade(s.skin, -0.15);
  const fill = c.g(col, "wing");
  const one = (dir: number) => {
    const x = (v: number) => f1(cx + dir * v);
    return s.wings === "bird"
      ? `<path d="M${x(6)} ${f1(top + 18)} Q${x(30)} ${f1(top - 6)} ${x(46)} ${f1(top + 2)} Q${x(40)} ${f1(top + 10)} ${x(44)} ${f1(top + 16)} Q${x(34)} ${f1(top + 20)} ${x(36)} ${f1(top + 28)} Q${x(24)} ${f1(top + 28)} ${x(10)} ${f1(top + 34)} Z" fill="${fill}" stroke="${line(col)}" stroke-width="1" stroke-linejoin="round"/>`
      : `<path d="M${x(6)} ${f1(top + 18)} L${x(26)} ${f1(top - 4)} L${x(46)} ${f1(top + 4)} Q${x(40)} ${f1(top + 14)} ${x(42)} ${f1(top + 24)} Q${x(34)} ${f1(top + 20)} ${x(30)} ${f1(top + 30)} Q${x(22)} ${f1(top + 24)} ${x(12)} ${f1(top + 34)} Z" fill="${fill}" stroke="${line(col)}" stroke-width="1" stroke-linejoin="round"/>`;
  };
  return one(-1) + one(1);
}

function humanoid(s: MonsterSpec, c: Ctx): string {
  const cx = 50;
  const bulk = s.bulk ?? 1;
  const drop = s.hunch ? 6 : 0;
  const headR = 10.5;
  const headY = 18 + drop;
  const sh = 14.5 * bulk;
  const hip = 10.5 * bulk;
  const shoulderY = 33 + drop;
  const hipY = 64;
  const skin = s.skin;
  const ol = line(skin);
  const skinFill = c.g(skin, "skin");
  const cloth = s.cloth ?? "#6a5a8a";
  const garb = s.garb ?? "tunic";
  const metal = s.garb === "plate" ? (s.cloth ?? STEEL) : IRON;
  let out = "";

  out += wingsArt(s, c, cx, shoulderY - 8);
  if (s.tail) out += `<path d="M${f1(cx + 4)} ${f1(hipY - 2)} Q${f1(cx + 30)} ${f1(hipY + 6)} ${f1(cx + 32)} ${f1(hipY + 28)} Q${f1(cx + 34)} ${f1(hipY + 34)} ${f1(cx + 26)} ${f1(hipY + 31)}" fill="none" stroke="${line(s.tail)}" stroke-width="7" stroke-linecap="round"/><path d="M${f1(cx + 4)} ${f1(hipY - 2)} Q${f1(cx + 30)} ${f1(hipY + 6)} ${f1(cx + 32)} ${f1(hipY + 28)} Q${f1(cx + 34)} ${f1(hipY + 34)} ${f1(cx + 26)} ${f1(hipY + 31)}" fill="none" stroke="${s.tail}" stroke-width="5" stroke-linecap="round"/>`;

  // Legs, unless a robe or dress hides them.
  const legW = 7.5 * bulk;
  const legC = garb === "mail" || garb === "plate" ? shade(metal, -0.2) : garb === "leather" || garb === "tunic" ? shade(cloth, -0.35) : skin;
  const gown = garb === "robe" || garb === "dress" || garb === "shroud";
  const wrapLines = (x1: number, y1: number, x2: number, y2: number, w: number) => {
    let o = "";
    for (let t = 0.12; t < 1; t += 0.16) {
      const x = x1 + (x2 - x1) * t;
      const y = y1 + (y2 - y1) * t;
      o += `<path d="M${pt(x - w, y + 1.2)} L${pt(x + w, y - 1.2)}" stroke="${shade(skin, -0.3)}" stroke-width="0.8"/>`;
    }
    return o;
  };
  if (!gown) {
    out += capsule(cx - 5.5 * bulk, hipY - 2, cx - 7 * bulk, 92, legW, c.g(legC, "leg"), line(legC));
    out += capsule(cx + 5.5 * bulk, hipY - 2, cx + 7 * bulk, 92, legW, c.g(legC, "leg"), line(legC));
    const boot = garb === "none" || garb === "loin" || garb === "rags" || garb === "fur" || garb === "wraps" ? skin : "#4a3020";
    out += `<ellipse cx="${f1(cx - 8 * bulk)}" cy="94" rx="${f1(5.5 * bulk)}" ry="3" fill="${boot}" stroke="${line(boot)}" stroke-width="1"/><ellipse cx="${f1(cx + 8 * bulk)}" cy="94" rx="${f1(5.5 * bulk)}" ry="3" fill="${boot}" stroke="${line(boot)}" stroke-width="1"/>`;
  }

  // Torso, then garb over it.
  const torso = `M${f1(cx - sh)} ${f1(shoulderY + 2)} Q${f1(cx)} ${f1(shoulderY - 4)} ${f1(cx + sh)} ${f1(shoulderY + 2)} L${f1(cx + hip)} ${f1(hipY)} Q${f1(cx)} ${f1(hipY + 4)} ${f1(cx - hip)} ${f1(hipY)} Z`;
  const torsoC = garb === "none" || garb === "loin" || garb === "rags" || garb === "wraps" ? skin : garb === "mail" || garb === "plate" ? metal : cloth;
  if (garb === "wraps") out += wrapLines(cx - 6 * bulk, hipY, cx - 7 * bulk, 90, legW * 0.5) + wrapLines(cx + 6 * bulk, hipY, cx + 7 * bulk, 90, legW * 0.5);
  if (garb === "shroud") {
    // A ghost's tattered robe, trailing off to nothing: no legs, no feet.
    out += `<path d="M${pt(cx - sh, shoulderY + 2)} Q${pt(cx, shoulderY - 4)} ${pt(cx + sh, shoulderY + 2)} L${pt(cx + sh + 8, 82)} L${pt(cx + sh + 2, 77)} L${pt(cx + sh - 2, 90)} L${pt(cx + 6, 79)} L${pt(cx, 93)} L${pt(cx - 6, 79)} L${pt(cx - sh + 2, 90)} L${pt(cx - sh - 2, 77)} L${pt(cx - sh - 8, 82)} Z" fill="${c.g(cloth, "cloth")}" stroke="${line(cloth)}" stroke-width="1.1" stroke-linejoin="round"/>`;
    out += `<path d="M${pt(cx - sh + 4, shoulderY + 8)} Q${pt(cx - 4, 60)} ${pt(cx - 8, 80)} M${pt(cx + sh - 4, shoulderY + 8)} Q${pt(cx + 4, 60)} ${pt(cx + 8, 80)}" stroke="${shade(cloth, -0.3)}" stroke-width="1" fill="none" opacity="0.7"/>`;
  } else if (garb === "robe" || garb === "dress") {
    out += `<path d="M${f1(cx - sh)} ${f1(shoulderY + 2)} Q${f1(cx)} ${f1(shoulderY - 4)} ${f1(cx + sh)} ${f1(shoulderY + 2)} L${f1(cx + sh + 6)} 94 Q${f1(cx)} 98 ${f1(cx - sh - 6)} 94 Z" fill="${c.g(cloth, "cloth")}" stroke="${line(cloth)}" stroke-width="1.1" stroke-linejoin="round"/>`;
    out += `<path d="M${f1(cx)} ${f1(shoulderY + 2)} L${f1(cx)} 94" stroke="${shade(cloth, -0.25)}" stroke-width="1"/><path d="M${f1(cx - hip)} ${f1(hipY - 6)} Q${f1(cx)} ${f1(hipY - 2)} ${f1(cx + hip)} ${f1(hipY - 6)}" stroke="#c9a14a" stroke-width="2.2" fill="none"/>`;
  } else {
    out += `<path d="${torso}" fill="${c.g(torsoC, "torso")}" stroke="${line(torsoC)}" stroke-width="1.1" stroke-linejoin="round"/>`;
    if (garb === "mail") {
      for (let y = shoulderY + 6; y < hipY; y += 4) out += `<path d="M${f1(cx - sh + 4)} ${f1(y)} Q${f1(cx)} ${f1(y + 2)} ${f1(cx + sh - 4)} ${f1(y)}" stroke="${shade(metal, -0.3)}" stroke-width="0.7" fill="none" stroke-dasharray="1.4 1.4"/>`;
      out += `<path d="M${f1(cx - hip - 2)} ${f1(hipY - 3)} L${f1(cx + hip + 2)} ${f1(hipY - 3)} L${f1(cx + hip + 4)} ${f1(hipY + 9)} L${f1(cx - hip - 4)} ${f1(hipY + 9)} Z" fill="${c.g(metal, "torso")}" stroke="${line(metal)}" stroke-width="1"/>`;
    }
    if (garb === "plate") out += `<path d="M${f1(cx - sh * 0.5)} ${f1(shoulderY + 6)} Q${f1(cx)} ${f1(shoulderY + 22)} ${f1(cx - 2)} ${f1(hipY - 6)}" stroke="${shade(metal, 0.5)}" stroke-width="2" fill="none" stroke-linecap="round"/><circle cx="${f1(cx - sh)}" cy="${f1(shoulderY + 3)}" r="${f1(6 * bulk)}" fill="${c.g(metal, "torso")}" stroke="${line(metal)}" stroke-width="1"/><circle cx="${f1(cx + sh)}" cy="${f1(shoulderY + 3)}" r="${f1(6 * bulk)}" fill="${c.g(metal, "torso")}" stroke="${line(metal)}" stroke-width="1"/>`;
    if (garb === "leather" || garb === "tunic") out += `<path d="M${f1(cx - hip - 2)} ${f1(hipY - 4)} L${f1(cx + hip + 2)} ${f1(hipY - 4)} L${f1(cx + hip + 5)} ${f1(hipY + 9)} Q${f1(cx)} ${f1(hipY + 12)} ${f1(cx - hip - 5)} ${f1(hipY + 9)} Z" fill="${c.g(cloth, "cloth")}" stroke="${line(cloth)}" stroke-width="1"/><path d="M${f1(cx - hip - 1)} ${f1(hipY - 4)} L${f1(cx + hip + 1)} ${f1(hipY - 4)}" stroke="${garb === "leather" ? "#3a2414" : "#c9a14a"}" stroke-width="2.4" stroke-linecap="round"/>`;
    if (garb === "fur") out += `<path d="M${f1(cx - sh - 1)} ${f1(shoulderY + 2)} L${f1(cx + sh + 1)} ${f1(shoulderY + 2)} L${f1(cx + hip + 4)} ${f1(hipY + 8)} l-3 -3 l-3 4 l-3 -4 l-3 4 l-3 -4 l-3 4 l-3 -4 l-3 4 l-3 -3 L${f1(cx - hip - 4)} ${f1(hipY + 8)} Z" fill="${c.g(cloth, "cloth")}" stroke="${line(cloth)}" stroke-width="1" stroke-linejoin="round"/>`;
    if (garb === "rags" || garb === "loin") {
      const top = garb === "rags" ? hipY - 10 : hipY - 3;
      out += `<path d="M${f1(cx - hip - 2)} ${f1(top)} L${f1(cx + hip + 2)} ${f1(top)} L${f1(cx + hip + 3)} ${f1(hipY + 8)} l-3 -4 l-3 6 l-4 -5 l-3 6 l-4 -6 l-3 5 L${f1(cx - hip - 3)} ${f1(hipY + 6)} Z" fill="${c.g(cloth, "cloth")}" stroke="${line(cloth)}" stroke-width="1" stroke-linejoin="round"/>`;
    }
    if (garb === "wraps") out += wrapLines(cx, shoulderY + 2, cx, hipY, sh * 0.85);
    if (s.pattern && s.head === "cat") out += `<path d="M${pt(cx - sh + 3, shoulderY + 8)} l6 2 M${pt(cx - sh + 2, shoulderY + 16)} l7 2 M${pt(cx + sh - 3, shoulderY + 8)} l-6 2 M${pt(cx + sh - 2, shoulderY + 16)} l-7 2 M${pt(cx - hip + 2, hipY - 10)} l5 1 M${pt(cx + hip - 2, hipY - 10)} l-5 1" stroke="${s.pattern}" stroke-width="2.2" stroke-linecap="round"/>`;
    if (s.pattern && s.head === "hyena") out += `<circle cx="${f1(cx - 5)}" cy="${f1(shoulderY + 10)}" r="1.6" fill="${s.pattern}"/><circle cx="${f1(cx + 6)}" cy="${f1(shoulderY + 14)}" r="1.4" fill="${s.pattern}"/>`;
  }

  // Arms and hands.
  const armW = 6.2 * bulk;
  const armC = garb === "mail" || garb === "plate" ? metal : gown || garb === "tunic" ? cloth : garb === "leather" ? cloth : skin;
  const lx = s.reach ? cx - sh + 4 : cx - sh - 5;
  const ly = s.reach ? shoulderY + 12 : 60;
  const rx = s.reach ? cx + sh - 4 : cx + sh + 5;
  const ry = s.reach ? shoulderY + 12 : 60;
  out += capsule(cx - sh + 1.5, shoulderY + 3, lx, ly, armW, c.g(armC, "arm"), line(armC));
  out += capsule(cx + sh - 1.5, shoulderY + 3, rx, ry, armW, c.g(armC, "arm"), line(armC));
  if (garb === "wraps") out += wrapLines(cx - sh + 1.5, shoulderY + 3, lx, ly, armW * 0.45) + wrapLines(cx + sh - 1.5, shoulderY + 3, rx, ry, armW * 0.45) + `<path d="M${pt(lx + 2, ly + 2)} q-2 8 3 12 M${pt(rx - 1, ry + 3)} q3 6 -1 11" stroke="${skin}" stroke-width="2.2" fill="none" stroke-linecap="round" opacity="0.9"/>`;
  let held = "";
  if (s.weapon === "bow") held += weaponArt("bow", lx, ly - 8, 1);
  if (!c.back) out += held;
  out += `<circle cx="${f1(lx)}" cy="${f1(ly)}" r="${f1(armW * 0.62)}" fill="${skinFill}" stroke="${ol}" stroke-width="1"/><circle cx="${f1(rx)}" cy="${f1(ry)}" r="${f1(armW * 0.62)}" fill="${skinFill}" stroke="${ol}" stroke-width="1"/>`;
  held = "";
  if (s.weapon && s.weapon !== "bow" && s.weapon !== "none") {
    held += weaponArt(s.weapon, lx, ly, 1);
    if (s.weapon === "claws") held += weaponArt("claws", rx, ry, 1);
  }
  if (s.shield) held += `<circle cx="${f1(rx + 1)}" cy="${f1(ry - 4)}" r="${f1(10 * Math.max(1, bulk * 0.9))}" fill="${c.g(s.shield, "shield")}" stroke="${line(s.shield)}" stroke-width="1.3"/><circle cx="${f1(rx + 1)}" cy="${f1(ry - 4)}" r="${f1(6.5 * Math.max(1, bulk * 0.9))}" fill="none" stroke="#c9a14a" stroke-width="1.2" opacity="0.8"/><circle cx="${f1(rx + 1)}" cy="${f1(ry - 4)}" r="2.4" fill="#e3c36a"/>`;

  // From the front, what it holds is in front of it; from behind, behind it.
  if (c.back) out = (s.weapon === "bow" ? weaponArt("bow", lx, ly - 8, 1) : "") + held + out;
  else out += held;
  // Neck and head.
  out += capsule(cx, shoulderY - 6, cx, shoulderY + 1, 6 * Math.min(bulk, 1.2), skinFill, ol, 0.9);
  out += headArt(s, c, cx, headY, headR);
  return out;
}

function skeleton(s: MonsterSpec, c: Ctx): string {
  const cx = 50;
  const bone = s.skin;
  const ol = shade(bone, -0.55);
  const b = (x1: number, y1: number, x2: number, y2: number, w = 3.2) => capsule(x1, y1, x2, y2, w, bone, ol, 0.9);
  let out = "";
  // Legs and pelvis.
  out += b(cx - 5, 64, cx - 7, 78) + b(cx - 7, 79, cx - 7, 92) + b(cx + 5, 64, cx + 7, 78) + b(cx + 7, 79, cx + 7, 92);
  out += `<ellipse cx="${cx - 9}" cy="94" rx="4.5" ry="2.2" fill="${bone}" stroke="${ol}"/><ellipse cx="${cx + 9}" cy="94" rx="4.5" ry="2.2" fill="${bone}" stroke="${ol}"/>`;
  out += `<path d="M${cx - 10} 60 Q${cx} 56 ${cx + 10} 60 L${cx + 7} 67 Q${cx} 64 ${cx - 7} 67 Z" fill="${bone}" stroke="${ol}" stroke-width="1"/>`;
  // Spine and ribs.
  out += b(cx, 33, cx, 60, 2.6);
  for (let i = 0; i < 4; i++) {
    const y = 37 + i * 5;
    const w = 11 - i * 1.2;
    out += `<path d="M${cx} ${y} Q${cx - w - 2} ${y + 1} ${cx - w + 1} ${y + 4} M${cx} ${y} Q${cx + w + 2} ${y + 1} ${cx + w - 1} ${y + 4}" stroke="${ol}" stroke-width="3.4" fill="none" stroke-linecap="round"/><path d="M${cx} ${y} Q${cx - w - 2} ${y + 1} ${cx - w + 1} ${y + 4} M${cx} ${y} Q${cx + w + 2} ${y + 1} ${cx + w - 1} ${y + 4}" stroke="${bone}" stroke-width="2" fill="none" stroke-linecap="round"/>`;
  }
  // Shoulders and arms.
  out += b(cx - 13, 35, cx + 13, 35, 2.8);
  out += b(cx - 13, 35, cx - 17, 48) + b(cx - 17, 49, cx - 19, 60) + b(cx + 13, 35, cx + 17, 48) + b(cx + 17, 49, cx + 19, 60);
  if (s.weapon && s.weapon !== "none") out += weaponArt(s.weapon, cx - 19, 60, 1);
  if (s.shield) out += `<circle cx="${cx + 20}" cy="57" r="9.5" fill="${c.g(s.shield, "shield")}" stroke="${line(s.shield)}" stroke-width="1.2"/><path d="M${cx + 14} 53 L${cx + 26} 61" stroke="${shade(s.shield, -0.4)}" stroke-width="1.2"/>`;
  // Skull.
  out += `<path d="M${cx - 9} 20 Q${cx - 10} 8 ${cx} 8 Q${cx + 10} 8 ${cx + 9} 20 Q${cx + 8} 25 ${cx + 5} 26 L${cx + 5} 30 L${cx - 5} 30 L${cx - 5} 26 Q${cx - 8} 25 ${cx - 9} 20 Z" fill="${c.g(bone, "skull")}" stroke="${ol}" stroke-width="1.1" stroke-linejoin="round"/>`;
  if (!c.back) {
    out += `<ellipse cx="${cx - 4}" cy="18" rx="3" ry="3.4" fill="#1a1620"/><ellipse cx="${cx + 4}" cy="18" rx="3" ry="3.4" fill="#1a1620"/>`;
    if (s.eyes) out += eyesAt(cx, 18, 4, 1.2, s.eyes, true);
    out += `<path d="M${cx} 21 L${cx - 1.4} 24 L${cx + 1.4} 24 Z" fill="#1a1620"/><path d="M${cx - 4} 27.5 L${cx + 4} 27.5 M${cx - 2} 26 L${cx - 2} 29.5 M${cx} 26 L${cx} 29.5 M${cx + 2} 26 L${cx + 2} 29.5" stroke="${ol}" stroke-width="0.7"/>`;
  }
  return out;
}

/** A squat toad, mouth wide, warts on its back. */
function toad(s: MonsterSpec, c: Ctx): string {
  const skin = s.skin;
  const ol = line(skin);
  const fill = c.g(skin, "skin");
  const eye = s.eyes ?? "#ffb04a";
  let out = "";
  // Hind legs folded at the sides.
  out += `<path d="M66 90 Q90 92 88 76 Q84 64 70 70 Z" fill="${c.g(shade(skin, -0.15), "legb")}" stroke="${ol}" stroke-width="1.1"/><path d="M72 92 l12 1 l-2 3 l-12 0 Z" fill="${shade(skin, -0.15)}" stroke="${ol}" stroke-width="0.8"/>`;
  out += `<path d="M18 74 Q14 46 46 42 Q78 40 84 70 Q86 92 52 93 Q20 94 18 74 Z" fill="${fill}" stroke="${ol}" stroke-width="1.2"/>`;
  out += `<path d="M24 78 Q50 92 80 78 Q70 92 50 92 Q30 92 24 78 Z" fill="${shade(skin, 0.35)}"/>`;
  out += `<path d="M20 66 Q40 74 62 64" stroke="${ol}" stroke-width="1.4" fill="none" stroke-linecap="round"/>`;
  if (s.pattern) for (const [x, y, r] of [[52, 52, 3], [64, 56, 2.4], [44, 58, 2], [72, 66, 2.6], [58, 46, 1.8]] as const) out += `<circle cx="${x}" cy="${y}" r="${r}" fill="${s.pattern}"/>`;
  // Front legs and eyes on top of the head.
  out += capsule(32, 78, 26, 92, 5, fill, ol) + capsule(48, 80, 48, 93, 5, fill, ol);
  for (const x of [28, 44]) out += `<circle cx="${x}" cy="46" r="6.5" fill="${fill}" stroke="${ol}" stroke-width="1.1"/><circle cx="${x}" cy="45" r="4" fill="${eye}"/><path d="M${x - 3} 45 L${x + 3} 45" stroke="#1e1a22" stroke-width="1.4" stroke-linecap="round"/>`;
  return out;
}

function quadruped(s: MonsterSpec, c: Ctx): string {
  if (s.kind === "toad") return toad(s, c);
  if (s.kind === "bear" || s.kind === "bull") return beast(s, c);
  const skin = s.skin;
  const ol = line(skin);
  const fill = c.g(skin, "skin");
  const ferret = s.kind === "ferret";
  const rodent = s.kind === "rodent" || ferret;
  const cat = s.kind === "cat";
  const eye = s.eyes ?? "#ffd166";
  const bodyY = rodent ? 74 : 62;
  const bodyRx = ferret ? 30 : rodent ? 22 : 27;
  const bodyRy = rodent ? 12 : 14;
  let out = "";
  // Tail.
  if (ferret) out += `<path d="M82 ${bodyY - 2} Q98 ${bodyY - 6} 97 ${bodyY + 10}" fill="none" stroke="${ol}" stroke-width="8" stroke-linecap="round"/><path d="M82 ${bodyY - 2} Q98 ${bodyY - 6} 97 ${bodyY + 10}" fill="none" stroke="${s.pattern ?? skin}" stroke-width="6" stroke-linecap="round"/>`;
  else if (rodent) out += `<path d="M76 ${bodyY} Q94 ${bodyY - 4} 96 ${bodyY + 12} Q97 ${bodyY + 20} 88 ${bodyY + 18}" fill="none" stroke="#c89a94" stroke-width="2.2" stroke-linecap="round"/>`;
  else if (cat) out += `<path d="M78 ${bodyY - 4} Q96 ${bodyY} 92 ${bodyY - 22}" fill="none" stroke="${ol}" stroke-width="5" stroke-linecap="round"/><path d="M78 ${bodyY - 4} Q96 ${bodyY} 92 ${bodyY - 22}" fill="none" stroke="${skin}" stroke-width="3.2" stroke-linecap="round"/><circle cx="92" cy="${bodyY - 22}" r="3.2" fill="${shade(skin, -0.35)}"/>`;
  else out += `<path d="M78 ${bodyY - 6} Q95 ${bodyY - 10} 96 ${bodyY + 8} Q90 ${bodyY + 2} 79 ${bodyY + 2} Z" fill="${fill}" stroke="${ol}" stroke-width="1" stroke-linejoin="round"/>`;
  // Far legs, body, near legs.
  const legs = (x: number, near: boolean) => {
    const col = near ? skin : shade(skin, -0.25);
    return capsule(x, bodyY + 4, x + (near ? -1 : 1), 92, rodent ? 4 : 6.5, c.g(col, near ? "leg" : "legb"), line(col)) + `<ellipse cx="${x - 2}" cy="94" rx="${rodent ? 3.5 : 5}" ry="2.2" fill="${col}" stroke="${line(col)}" stroke-width="0.9"/>`;
  };
  out += legs(38, false) + legs(72, false);
  out += `<ellipse cx="57" cy="${bodyY}" rx="${bodyRx}" ry="${bodyRy}" fill="${fill}" stroke="${ol}" stroke-width="1.2"/>`;
  out += `<path d="M38 ${bodyY + 6} Q57 ${bodyY + bodyRy + 2} 78 ${bodyY + 6}" stroke="${shade(skin, 0.25)}" stroke-width="3" fill="none" opacity="0.5"/>`;
  out += legs(44, true) + legs(78, true);
  if (s.tentacles) {
    // Two tentacles from the shoulders, ending in barbed pads.
    for (const d of ["M50 52 Q64 16 36 14", "M56 50 Q84 20 66 8"]) out += `<path d="${d}" fill="none" stroke="${line(s.tentacles)}" stroke-width="5" stroke-linecap="round"/><path d="${d}" fill="none" stroke="${s.tentacles}" stroke-width="3.2" stroke-linecap="round"/>`;
    for (const [x, y] of [[36, 14], [66, 8]] as const) out += `<ellipse cx="${x}" cy="${y}" rx="5" ry="3.4" fill="${s.tentacles}" stroke="${line(s.tentacles)}" stroke-width="1"/><path d="M${x - 4} ${y - 2} l-2 -2 M${x} ${y - 3.4} l0 -3 M${x + 4} ${y - 2} l2 -2" stroke="#e8e0c8" stroke-width="1" stroke-linecap="round"/>`;
  }
  // Head.
  const hx = rodent ? 32 : 28;
  const hy = rodent ? bodyY - 6 : bodyY - 20;
  if (s.mane) out += `<circle cx="${hx + 4}" cy="${hy + 2}" r="17" fill="${c.g(s.mane, "mane")}" stroke="${line(s.mane)}" stroke-width="1"/>`;
  if (!rodent) out += capsule(hx + 6, hy + 6, 42, bodyY - 4, 13, fill, ol, 1.1);
  if (cat) {
    out += `<path d="M${hx - 8} ${hy - 6} L${hx - 6} ${hy - 15} L${hx} ${hy - 9} Z M${hx + 6} ${hy - 9} L${hx + 11} ${hy - 15} L${hx + 12} ${hy - 5} Z" fill="${fill}" stroke="${ol}" stroke-width="0.9" stroke-linejoin="round"/>`;
    out += `<circle cx="${hx + 2}" cy="${hy}" r="11" fill="${fill}" stroke="${ol}" stroke-width="1.2"/><ellipse cx="${hx - 2}" cy="${hy + 5}" rx="6" ry="4.5" fill="${shade(skin, 0.3)}"/><path d="M${hx - 4} ${hy + 2} l2 2 l2 -2 Z" fill="#3a2020"/>`;
    out += `<ellipse cx="${hx - 3}" cy="${hy - 3}" rx="2" ry="2.6" fill="${eye}"/><ellipse cx="${hx + 5}" cy="${hy - 3}" rx="2" ry="2.6" fill="${eye}"/><path d="M${hx - 3} ${hy - 5} L${hx - 3} ${hy - 1} M${hx + 5} ${hy - 5} L${hx + 5} ${hy - 1}" stroke="#1e1a22" stroke-width="0.9"/>`;
  } else if (rodent) {
    out += `<circle cx="${hx + 6}" cy="${hy - 8}" r="4.5" fill="#d8a8a0" stroke="${ol}" stroke-width="0.9"/>`;
    out += `<path d="M${hx + 12} ${hy - 6} Q${hx + 6} ${hy - 10} ${hx - 4} ${hy + 2} Q${hx - 10} ${hy + 6} ${hx - 14} ${hy + 6} Q${hx - 8} ${hy + 10} ${hx + 2} ${hy + 10} Q${hx + 14} ${hy + 10} ${hx + 12} ${hy - 6} Z" fill="${fill}" stroke="${ol}" stroke-width="1.1" stroke-linejoin="round"/>`;
    out += `<circle cx="${hx - 14}" cy="${hy + 6}" r="1.8" fill="#e08a8a"/><circle cx="${hx - 1}" cy="${hy + 1}" r="1.8" fill="${eye}"/><circle cx="${hx - 1}" cy="${hy + 1}" r="3.6" fill="${eye}" opacity="0.25"/>`;
    out += `<path d="M${hx - 12} ${hy + 6} l-6 -2 M${hx - 12} ${hy + 7} l-6 2" stroke="${shade(skin, 0.5)}" stroke-width="0.5"/>`;
    if (ferret && s.pattern) out += `<path d="M${hx - 6} ${hy - 2} Q${hx - 1} ${hy - 4} ${hx + 4} ${hy - 1} Q${hx} ${hy + 4} ${hx - 6} ${hy + 2} Z" fill="${s.pattern}" opacity="0.85"/><circle cx="${hx - 1}" cy="${hy + 1}" r="1.6" fill="#e8dcc8"/>`;
  } else {
    // A wolf: long muzzle, tall ears.
    out += `<path d="M${hx - 2} ${hy - 6} L${hx} ${hy - 18} L${hx + 6} ${hy - 8} Z M${hx + 6} ${hy - 8} L${hx + 11} ${hy - 18} L${hx + 13} ${hy - 5} Z" fill="${fill}" stroke="${ol}" stroke-width="0.9" stroke-linejoin="round"/>`;
    out += `<path d="M${hx + 14} ${hy - 2} Q${hx + 12} ${hy - 12} ${hx + 2} ${hy - 10} Q${hx - 6} ${hy - 8} ${hx - 10} ${hy - 1} L${hx - 20} ${hy + 3} Q${hx - 22} ${hy + 8} ${hx - 16} ${hy + 9} L${hx - 4} ${hy + 9} Q${hx + 12} ${hy + 10} ${hx + 14} ${hy - 2} Z" fill="${fill}" stroke="${ol}" stroke-width="1.1" stroke-linejoin="round"/>`;
    out += `<circle cx="${hx - 19}" cy="${hy + 4}" r="2.2" fill="#1e1a22"/><path d="M${hx - 17} ${hy + 8} l1.2 2.4 l1.2 -2.4 M${hx - 12} ${hy + 8.5} l1.2 2.4 l1.2 -2.4" stroke="#f4eedc" stroke-width="0.9" fill="none"/>`;
    out += `<circle cx="${hx}" cy="${hy - 3}" r="2" fill="${eye}"/><circle cx="${hx}" cy="${hy - 3}" r="4" fill="${eye}" opacity="0.22"/>`;
    if (s.breath) out += `<path d="M${hx - 20} ${hy + 5} Q${hx - 30} ${hy + 2} ${hx - 27} ${hy - 8} Q${hx - 24} ${hy - 2} ${hx - 21} ${hy - 3} Q${hx - 25} ${hy - 9} ${hx - 20} ${hy - 15} Q${hx - 16} ${hy - 6} ${hx - 15} ${hy + 2} Z" fill="${s.breath}" opacity="0.9"/><path d="M${hx - 20} ${hy + 4} Q${hx - 25} ${hy + 1} ${hx - 23} ${hy - 4} Q${hx - 19} ${hy - 1} ${hx - 17} ${hy + 2} Z" fill="#ffe28a"/><circle cx="${hx - 26}" cy="${hy - 16}" r="1" fill="${s.breath}"/><circle cx="${hx - 13}" cy="${hy - 12}" r="0.8" fill="#ffe28a"/>`;
  }
  return out;
}

/** A heavy beast side on: a cave bear (hump, round ears, claws) or a bull (horns, hooves, plates). */
function beast(s: MonsterSpec, c: Ctx): string {
  const skin = s.skin;
  const ol = line(skin);
  const fill = c.g(skin, "skin");
  const far = shade(skin, -0.25);
  const eye = s.eyes ?? "#ffd166";
  const bull = s.kind === "bull";
  let out = "";
  const leg = (x: number, near: boolean) => {
    const col = near ? skin : far;
    let o = capsule(x, 66, x + (near ? -1 : 1), 90, near ? 11 : 10, c.g(col, near ? "leg" : "legb"), line(col));
    if (bull) o += `<path d="M${x - 5} 95 L${x - 4} 88 L${x + 3} 88 L${x + 4} 95 Z" fill="#2a2420" stroke="#14100e" stroke-width="0.8"/>`;
    else o += `<ellipse cx="${x - 2}" cy="93" rx="7" ry="3.2" fill="${col}" stroke="${line(col)}" stroke-width="0.9"/><path d="M${x - 9} 93 l-2 1.5 M${x - 7} 94.5 l-2 1.5 M${x - 5} 95 l-1.5 1.5" stroke="#f0ead8" stroke-width="1" stroke-linecap="round"/>`;
    return o;
  };
  if (bull) out += `<path d="M86 56 Q97 62 93 82" fill="none" stroke="${ol}" stroke-width="3.4" stroke-linecap="round"/><path d="M86 56 Q97 62 93 82" fill="none" stroke="${skin}" stroke-width="2" stroke-linecap="round"/><ellipse cx="93" cy="84" rx="3" ry="4.5" fill="${far}"/>`;
  else out += `<ellipse cx="88" cy="58" rx="5" ry="4" fill="${fill}" stroke="${ol}" stroke-width="1"/>`;
  out += leg(42, false) + leg(76, false);
  const body = bull ? "M26 58 Q28 38 48 38 Q70 36 82 42 Q92 50 88 66 Q84 78 70 78 L40 78 Q26 76 26 58 Z" : "M24 62 Q22 38 46 33 Q62 31 76 41 Q92 48 90 66 Q88 80 72 80 L38 80 Q24 78 24 62 Z";
  out += `<path d="${body}" fill="${fill}" stroke="${ol}" stroke-width="1.3"/>`;
  out += `<path d="M34 72 Q57 ${bull ? 80 : 82} 84 70" stroke="${shade(skin, 0.25)}" stroke-width="3" fill="none" opacity="0.45"/>`;
  if (bull && s.pattern) {
    for (let y = 46; y <= 70; y += 7) for (let x = 36 + ((y / 7) % 2) * 4; x <= 80; x += 8) out += `<path d="M${x} ${y} q4 -4.5 8 0" stroke="${s.pattern}" stroke-width="1.3" fill="none" opacity="0.9"/>`;
    out += `<path d="M38 44 Q60 38 82 46" stroke="${shade(skin, 0.45)}" stroke-width="2" fill="none" opacity="0.5"/>`;
  }
  if (!bull) for (const [x, y] of [[40, 36], [48, 34], [56, 34], [64, 37], [72, 40]] as const) out += `<path d="M${x} ${y + 2} l2 -4 l2 4" stroke="${ol}" stroke-width="1" fill="none"/>`;
  out += leg(48, true) + leg(80, true);
  if (bull) {
    // The head low, horns forward, a cloud of breath before it.
    const hx = 24;
    const hy = 50;
    out += capsule(42, 50, hx + 6, hy + 2, 17, fill, ol, 1.2);
    out += `<path d="M${hx + 11} ${hy - 7} Q${hx + 10} ${hy - 20} ${hx - 1} ${hy - 25} Q${hx + 5} ${hy - 16} ${hx + 5} ${hy - 6} Z" fill="${shade(s.horns ?? "#e8dcc0", -0.25)}" stroke="${line(s.horns ?? "#e8dcc0")}" stroke-width="0.9"/>`;
    out += `<path d="M${hx + 8} ${hy - 7} Q${hx - 6} ${hy - 12} ${hx - 13} ${hy - 1} L${hx - 16} ${hy + 10} Q${hx - 14} ${hy + 17} ${hx - 5} ${hy + 15} L${hx + 9} ${hy + 8} Z" fill="${fill}" stroke="${ol}" stroke-width="1.2" stroke-linejoin="round"/>`;
    out += `<path d="M${hx + 4} ${hy - 6} Q${hx + 2} ${hy - 21} ${hx - 11} ${hy - 23} Q${hx - 3} ${hy - 16} ${hx - 2} ${hy - 4} Z" fill="${c.g(s.horns ?? "#e8dcc0", "horn")}" stroke="${line(s.horns ?? "#e8dcc0")}" stroke-width="0.9"/>`;
    out += `<ellipse cx="${hx - 12}" cy="${hy + 10}" rx="6" ry="5" fill="${shade(skin, 0.2)}" stroke="${ol}" stroke-width="0.9"/><ellipse cx="${hx - 15}" cy="${hy + 9}" rx="1.4" ry="1.8" fill="#1e1a22"/>`;
    out += eyesAt(hx - 3, hy - 2, 0, 2, eye, true);
    if (s.breath) out += breathCloud(c, s.breath, [[8, 64, 10], [2, 56, 9], [10, 74, 8], [0, 68, 9], [4, 46, 7]]);
  } else {
    const hx = 24;
    const hy = 50;
    out += capsule(40, 50, hx + 4, hy + 2, 16, fill, ol, 1.2);
    for (const [x, y] of [[hx - 8, hy - 11], [hx + 6, hy - 12]] as const) out += `<circle cx="${x}" cy="${y}" r="5" fill="${fill}" stroke="${ol}" stroke-width="1"/><circle cx="${x}" cy="${y}" r="2.4" fill="${shade(skin, -0.3)}"/>`;
    out += `<circle cx="${hx}" cy="${hy}" r="13" fill="${fill}" stroke="${ol}" stroke-width="1.2"/>`;
    out += `<ellipse cx="${hx - 10}" cy="${hy + 5}" rx="9" ry="6.5" fill="${shade(skin, 0.3)}" stroke="${ol}" stroke-width="1"/><ellipse cx="${hx - 17}" cy="${hy + 2.5}" rx="3" ry="2.4" fill="#1e1a22"/>`;
    out += `<path d="M${hx - 17} ${hy + 9} Q${hx - 11} ${hy + 13} ${hx - 4} ${hy + 9}" stroke="${ol}" stroke-width="1.1" fill="none"/><path d="M${hx - 14} ${hy + 9.5} l1 2.4 l1 -2.2 M${hx - 8} ${hy + 10.5} l1 2.4 l1 -2.4" stroke="#f4eedc" stroke-width="0.9" fill="none"/>`;
    out += `<circle cx="${hx - 3}" cy="${hy - 4}" r="2" fill="${eye}"/><circle cx="${hx - 3}" cy="${hy - 4}" r="4" fill="${eye}" opacity="0.22"/>`;
  }
  return out;
}

/** A white dragon (or any dragon): a long neck and horned head, wings raised, a coiling tail. */
function dragon(s: MonsterSpec, c: Ctx): string {
  const skin = s.skin;
  const ol = line(skin);
  const fill = c.g(skin, "skin");
  const far = shade(skin, -0.22);
  const wingC = s.pattern ?? shade(skin, -0.15);
  const horn = s.horns ?? shade(skin, -0.3);
  const eye = s.eyes ?? "#ffd166";
  let out = "";
  // Far wing, behind everything.
  out += `<path d="M54 52 L40 10 L62 6 Q60 16 66 22 Q60 28 64 36 Z" fill="${c.g(shade(wingC, -0.25), "wingb")}" stroke="${line(wingC)}" stroke-width="1" stroke-linejoin="round"/>`;
  // Tail.
  const tail = "M80 72 Q98 74 96 88 Q92 96 72 94";
  out += `<path d="${tail}" fill="none" stroke="${ol}" stroke-width="10" stroke-linecap="round"/><path d="${tail}" fill="none" stroke="${skin}" stroke-width="7.6" stroke-linecap="round"/><path d="M74 94 L64 90 L66 98 Z" fill="${far}" stroke="${ol}" stroke-width="0.9"/>`;
  const leg = (x1: number, x2: number, near: boolean) => {
    const col = near ? skin : far;
    return capsule(x1, 72, x2, 91, near ? 9 : 8, c.g(col, near ? "leg" : "legb"), line(col)) + `<path d="M${x2 - 6} 95 l2 -4 M${x2 - 2} 96 l1 -4 M${x2 + 2} 96 l0 -4" stroke="${horn}" stroke-width="1.4" stroke-linecap="round"/><ellipse cx="${x2 - 1}" cy="93" rx="6" ry="3" fill="${col}" stroke="${line(col)}" stroke-width="0.9"/>`;
  };
  out += leg(66, 70, false) + leg(44, 40, false);
  out += `<ellipse cx="60" cy="68" rx="25" ry="14" fill="${fill}" stroke="${ol}" stroke-width="1.3"/>`;
  out += `<path d="M40 74 Q60 84 82 74" stroke="${wingC}" stroke-width="5" fill="none" opacity="0.7"/>${[46, 54, 62, 70, 76].map((x) => `<path d="M${x} ${x < 60 ? 76 : 77} l1 4" stroke="${shade(wingC, -0.3)}" stroke-width="0.8"/>`).join("")}`;
  for (const x of [48, 56, 64, 72]) out += `<path d="M${x - 3} ${55 + Math.abs(x - 60) / 4} L${x} ${48 + Math.abs(x - 60) / 4} L${x + 3} ${55 + Math.abs(x - 60) / 4} Z" fill="${horn}"/>`;
  out += leg(52, 50, true) + leg(76, 78, true);
  // The neck rising to the head.
  const neck = "M46 62 Q30 54 30 36";
  out += `<path d="${neck}" fill="none" stroke="${ol}" stroke-width="14" stroke-linecap="round"/><path d="${neck}" fill="none" stroke="${skin}" stroke-width="11.4" stroke-linecap="round"/><path d="M42 64 Q28 56 26 40" fill="none" stroke="${wingC}" stroke-width="3" opacity="0.7"/>`;
  out += `<path d="M32 22 L42 8 L35 24 Z M27 21 L31 6 L24 22 Z" fill="${c.g(horn, "horn")}" stroke="${line(horn)}" stroke-width="0.8" stroke-linejoin="round"/>`;
  out += `<path d="M37 30 Q36 19 26 19 Q17 19 11 25 L2 29 Q1 35 9 36 L26 38 Q37 38 37 30 Z" fill="${fill}" stroke="${ol}" stroke-width="1.2" stroke-linejoin="round"/>`;
  out += `<path d="M4 33 L24 34" stroke="${ol}" stroke-width="0.9"/><path d="M8 34 l1 2 l1 -2 M13 34.3 l1 2 l1 -2 M18 34.5 l1 2 l1 -2" stroke="#f4eedc" stroke-width="0.7" fill="none"/><circle cx="5" cy="29" r="1" fill="${ol}"/>`;
  out += `<path d="M18 25 L28 26" stroke="${ol}" stroke-width="1.2" stroke-linecap="round"/><circle cx="23" cy="26" r="1.8" fill="${eye}"/><circle cx="23" cy="26" r="4" fill="${eye}" opacity="0.25"/>`;
  if (s.breath) out += breathCloud(c, s.breath, [[2, 40, 7], [6, 48, 6], [0, 52, 5]]);
  // Near wing, raised behind the back.
  out += `<path d="M58 54 L62 2 L92 8 Q84 16 90 26 Q78 26 80 38 Q70 36 68 52 Z" fill="${c.g(wingC, "wing")}" stroke="${line(wingC)}" stroke-width="1.1" stroke-linejoin="round"/>`;
  out += `<path d="M60 52 L62 2 M60 52 L92 8 M60 52 L90 26 M60 52 L80 38" stroke="${shade(wingC, -0.35)}" stroke-width="1.1" fill="none"/>`;
  return out;
}

/** A hydra: a squat body and a fan of necks, each with its own head. */
function hydra(s: MonsterSpec, c: Ctx): string {
  const skin = s.skin;
  const ol = line(skin);
  const fill = c.g(skin, "skin");
  const far = shade(skin, -0.25);
  const eye = s.eyes ?? "#ffd166";
  const n = Math.max(2, Math.min(12, s.heads ?? 5));
  let out = "";
  out += `<path d="M78 82 Q96 82 95 94" fill="none" stroke="${ol}" stroke-width="8" stroke-linecap="round"/><path d="M78 82 Q96 82 95 94" fill="none" stroke="${skin}" stroke-width="5.6" stroke-linecap="round"/>`;
  for (const x of [40, 70]) out += capsule(x, 82, x + 1, 92, 8, c.g(far, "legb"), line(far));
  const heads = Array.from({ length: n }, (_, i) => {
    const t = n === 1 ? 0.5 : i / (n - 1);
    return { t, hx: 14 + t * 72, hy: 18 + Math.abs(t - 0.5) * 30, bx: 44 + t * 22 };
  }).sort((a, b) => Math.abs(b.t - 0.5) - Math.abs(a.t - 0.5));
  // Necks, outer ones first so the middle ones lie over them.
  const necks = heads.map(({ hx, hy, bx }) => {
    const d = `M${f1(bx)} 74 Q${f1(bx + (hx - bx) * 0.15)} ${f1((hy + 74) / 2 + 4)} ${f1(hx)} ${f1(hy + 4)}`;
    return `<path d="${d}" fill="none" stroke="${ol}" stroke-width="8" stroke-linecap="round"/><path d="${d}" fill="none" stroke="${skin}" stroke-width="5.8" stroke-linecap="round"/>`;
  });
  out += necks.join("");
  out += `<ellipse cx="56" cy="80" rx="27" ry="13" fill="${fill}" stroke="${ol}" stroke-width="1.3"/>`;
  if (s.pattern) out += `<path d="M34 86 Q56 96 80 86" stroke="${s.pattern}" stroke-width="4" fill="none" opacity="0.7"/>`;
  for (const x of [46, 76]) out += capsule(x, 84, x - 1, 92, 9, c.g(skin, "leg"), ol) + `<ellipse cx="${x - 2}" cy="94" rx="5.5" ry="2.6" fill="${skin}" stroke="${ol}" stroke-width="0.9"/>`;
  for (const { hx, hy } of heads) {
    const d = hx < 50 ? -1 : 1;
    out += `<ellipse cx="${f1(hx)}" cy="${f1(hy)}" rx="6.2" ry="4.8" fill="${fill}" stroke="${ol}" stroke-width="1"/><ellipse cx="${f1(hx + d * 5)}" cy="${f1(hy + 1.6)}" rx="4.6" ry="2.8" fill="${fill}" stroke="${ol}" stroke-width="0.9"/>`;
    out += `<path d="M${f1(hx + d * 2)} ${f1(hy + 2.4)} L${f1(hx + d * 9)} ${f1(hy + 2.6)}" stroke="${ol}" stroke-width="0.7"/><path d="M${f1(hx - d * 3)} ${f1(hy - 3)} l${-d * 3} -4" stroke="${shade(skin, 0.3)}" stroke-width="1.6" stroke-linecap="round"/>`;
    out += `<circle cx="${f1(hx + d * 1.4)}" cy="${f1(hy - 1.2)}" r="1.3" fill="${eye}"/>`;
  }
  return out;
}

/** A rust monster: an armoured bug with a propeller tail and feathery feelers. */
function rustMonster(s: MonsterSpec, c: Ctx): string {
  const skin = s.skin;
  const ol = line(skin);
  const fill = c.g(skin, "skin");
  const far = shade(skin, -0.25);
  let out = "";
  for (const x of [40, 70]) out += capsule(x, 74, x - 2, 91, 6, c.g(far, "legb"), line(far));
  out += `<path d="M82 64 Q94 62 94 52" stroke="${ol}" stroke-width="4" fill="none" stroke-linecap="round"/><path d="M82 64 Q94 62 94 52" stroke="${skin}" stroke-width="2.4" fill="none" stroke-linecap="round"/>`;
  out += `<ellipse cx="94" cy="50" rx="7" ry="2.2" transform="rotate(-30 94 50)" fill="${shade(skin, 0.25)}" stroke="${ol}" stroke-width="0.7"/><ellipse cx="94" cy="50" rx="7" ry="2.2" transform="rotate(40 94 50)" fill="${shade(skin, 0.25)}" stroke="${ol}" stroke-width="0.7"/>`;
  out += `<path d="M26 70 Q28 46 54 44 Q80 44 84 66 Q84 80 70 80 L36 80 Q26 80 26 70 Z" fill="${fill}" stroke="${ol}" stroke-width="1.2"/>`;
  for (let x = 36; x <= 76; x += 8) out += `<path d="M${x} 46 Q${x + 3} 62 ${x} 79" stroke="${s.pattern ?? shade(skin, -0.3)}" stroke-width="1.6" fill="none"/>`;
  out += `<path d="M34 52 Q54 44 74 50" stroke="${shade(skin, 0.4)}" stroke-width="2" fill="none" opacity="0.45"/>`;
  for (const x of [46, 76]) out += capsule(x, 76, x - 2, 92, 6.5, c.g(skin, "leg"), ol) + `<ellipse cx="${x - 3}" cy="94" rx="4.5" ry="2.2" fill="${skin}" stroke="${ol}" stroke-width="0.9"/>`;
  out += `<ellipse cx="24" cy="66" rx="10" ry="8.5" fill="${c.g(shade(skin, -0.1), "head")}" stroke="${ol}" stroke-width="1.1"/><circle cx="19" cy="63" r="1.9" fill="${s.eyes ?? "#2a2230"}"/><path d="M15 70 Q19 72 23 70" stroke="${ol}" stroke-width="0.9" fill="none"/>`;
  // Two long feelers, feathered along their length.
  for (const [x0, y0, x1, y1, x2, y2] of [[20, 58, 10, 36, 22, 22], [27, 58, 30, 34, 44, 26]] as const) {
    out += `<path d="M${x0} ${y0} Q${x1} ${y1} ${x2} ${y2}" stroke="${ol}" stroke-width="1.6" fill="none"/>`;
    for (let t = 0.25; t <= 1; t += 0.15) {
      const x = (1 - t) ** 2 * x0 + 2 * (1 - t) * t * x1 + t * t * x2;
      const y = (1 - t) ** 2 * y0 + 2 * (1 - t) * t * y1 + t * t * y2;
      out += `<path d="M${f1(x - 3)} ${f1(y - 1)} L${f1(x + 3)} ${f1(y + 1)}" stroke="${shade(skin, 0.35)}" stroke-width="1.4" stroke-linecap="round"/>`;
    }
  }
  return out;
}

/** A giant scorpion: pincers forward, its tail arched over its back with the sting poised. */
function scorpion(s: MonsterSpec, c: Ctx): string {
  const skin = s.skin;
  const ol = line(skin);
  const fill = c.g(skin, "skin");
  let out = "";
  for (let i = 0; i < 4; i++) for (const d of [-1, 1]) {
    const x = 40 + i * 9;
    out += `<path d="M${x} 80 L${x + d * 4 + 6} ${d < 0 ? 72 : 86} L${x + d * 6 + 8} 94" fill="none" stroke="${shade(skin, d < 0 ? -0.3 : 0)}" stroke-width="2.4" stroke-linejoin="round" stroke-linecap="round"/>`;
  }
  // The tail: a chain of segments up and over, ending in the sting.
  const segs: [number, number, number][] = [[72, 74, 6], [81, 64, 5.6], [84, 51, 5.2], [79, 39, 4.8], [69, 31, 4.4]];
  for (const [x, y, r] of segs) out += `<ellipse cx="${x}" cy="${y}" rx="${r}" ry="${r * 0.85}" fill="${fill}" stroke="${ol}" stroke-width="1"/>`;
  out += `<path d="M64 29 Q56 28 55 36 Q58 32 62 34 Z" fill="${shade(skin, -0.2)}" stroke="${ol}" stroke-width="0.9"/><path d="M55 36 L53 41" stroke="#e8e0c8" stroke-width="1.6" stroke-linecap="round"/><circle cx="53" cy="42" r="1.2" fill="#9be37d"/>`;
  out += `<ellipse cx="54" cy="78" rx="24" ry="9" fill="${fill}" stroke="${ol}" stroke-width="1.2"/>`;
  if (s.pattern) for (const x of [44, 52, 60, 68]) out += `<path d="M${x} 70 Q${x + 2} 78 ${x} 86" stroke="${s.pattern}" stroke-width="1.2" fill="none"/>`;
  out += `<ellipse cx="32" cy="78" rx="9" ry="7" fill="${c.g(shade(skin, -0.1), "head")}" stroke="${ol}" stroke-width="1.1"/>`;
  out += eyesAt(30, 74, 2.4, 1, s.eyes ?? "#ff4a4a", true);
  // Pincers.
  for (const [ax, ay, px, py] of [[28, 74, 14, 62], [28, 82, 12, 86]] as const) {
    out += capsule(ax, ay, px + 4, py, 4.5, fill, ol, 1);
    out += `<path d="M${px + 4} ${py - 4} Q${px - 8} ${py - 6} ${px - 8} ${py + 1} Q${px - 2} ${py - 1} ${px + 1} ${py} Q${px - 6} ${py + 2} ${px - 5} ${py + 6} Q${px + 2} ${py + 6} ${px + 6} ${py + 3} Z" fill="${fill}" stroke="${ol}" stroke-width="1" stroke-linejoin="round"/>`;
  }
  return out;
}

/** A cockatrice: a cock on scaly legs with a serpent's tail. */
function cockatrice(s: MonsterSpec, c: Ctx): string {
  const skin = s.skin;
  const ol = line(skin);
  const fill = c.g(skin, "skin");
  const snake = s.pattern ?? "#5a8a3a";
  const eye = s.eyes ?? "#ff6b4a";
  let out = "";
  const tail = "M64 64 Q86 68 86 50 Q86 36 77 36";
  out += `<path d="${tail}" fill="none" stroke="${line(snake)}" stroke-width="7" stroke-linecap="round"/><path d="${tail}" fill="none" stroke="${snake}" stroke-width="5" stroke-linecap="round"/>`;
  out += `<ellipse cx="74" cy="34" rx="5.5" ry="3.8" fill="${snake}" stroke="${line(snake)}" stroke-width="0.9"/><circle cx="72.5" cy="33" r="1" fill="#ffd166"/><path d="M69 35 l-3 1 M66 36 l-1.5 -1 M66 36 l-1.2 1.4" stroke="#d04040" stroke-width="0.7" stroke-linecap="round"/>`;
  for (const [x1, x2] of [[46, 44], [56, 58]] as const) out += `<path d="M${x1} 70 L${x2} 91" stroke="#c89a30" stroke-width="2.8" stroke-linecap="round"/><path d="M${x2} 92 l-5 1.5 M${x2} 92 l4 1.5 M${x2} 92 l0 3" stroke="#c89a30" stroke-width="1.6" stroke-linecap="round"/>`;
  out += `<ellipse cx="51" cy="62" rx="17" ry="13" fill="${fill}" stroke="${ol}" stroke-width="1.2"/>`;
  out += `<path d="M44 56 Q58 46 70 58 Q62 72 46 68 Z" fill="${c.g(shade(skin, -0.2), "wing")}" stroke="${ol}" stroke-width="1"/><path d="M50 60 Q58 56 64 60 M50 64 Q57 61 62 64" stroke="${ol}" stroke-width="0.8" fill="none"/>`;
  out += capsule(42, 56, 35, 40, 9, fill, ol, 1.1);
  out += `<path d="M28 29 q0.5 -6 3 -2 q1 -6 3.5 -1.5 q2 -5.5 3.5 0 Q35 32 28 29 Z" fill="#d03a2a" stroke="#7a1a12" stroke-width="0.7"/>`;
  out += `<circle cx="33" cy="35" r="7.5" fill="${fill}" stroke="${ol}" stroke-width="1.1"/><ellipse cx="29.5" cy="44" rx="2.4" ry="3.6" fill="#d03a2a"/>`;
  out += `<path d="M27 33 L19 35.5 L27 38 Z" fill="#e0b040" stroke="#7a5a1a" stroke-width="0.7" stroke-linejoin="round"/>`;
  out += `<circle cx="31" cy="33" r="1.8" fill="${eye}"/><circle cx="31" cy="33" r="3.6" fill="${eye}" opacity="0.25"/>`;
  return out;
}

function insect(s: MonsterSpec, c: Ctx): string {
  if (s.kind === "rust") return rustMonster(s, c);
  if (s.kind === "scorpion") return scorpion(s, c);
  const skin = s.skin;
  const ol = line(skin);
  const fill = c.g(skin, "skin");
  let out = "";
  const leg = (x1: number, y1: number, x2: number, y2: number, x3: number, y3: number) => `<path d="M${x1} ${y1} L${x2} ${y2} L${x3} ${y3}" fill="none" stroke="${ol}" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/>`;
  if (s.kind === "beetle") {
    for (const [d, y] of [[-1, 52], [-1, 64], [-1, 76], [1, 52], [1, 64], [1, 76]] as const) out += leg(50 + d * 18, y, 50 + d * 34, y - 6, 50 + d * 38, y + 16);
    out += `<ellipse cx="50" cy="66" rx="27" ry="24" fill="${fill}" stroke="${ol}" stroke-width="1.3"/>`;
    if (s.pattern) for (let i = 0; i < 3; i++) out += `<path d="M${30 + i * 2} ${56 + i * 9} Q50 ${60 + i * 9} ${70 - i * 2} ${56 + i * 9}" stroke="${s.pattern}" stroke-width="3" fill="none" opacity="0.8"/>`;
    out += `<path d="M50 44 L50 90" stroke="${ol}" stroke-width="1.2"/><ellipse cx="41" cy="56" rx="6" ry="9" fill="#ffffff" opacity="0.14"/>`;
    out += `<ellipse cx="50" cy="40" rx="12" ry="9" fill="${c.g(shade(skin, -0.2), "head")}" stroke="${ol}" stroke-width="1.1"/>`;
    out += `<path d="M44 33 Q36 22 30 22 M56 33 Q64 22 70 22" stroke="${ol}" stroke-width="1.4" fill="none" stroke-linecap="round"/><path d="M44 46 Q40 54 46 52 M56 46 Q60 54 54 52" stroke="${ol}" stroke-width="2.2" fill="none" stroke-linecap="round"/>`;
    if (s.glow) out += `<circle cx="44" cy="38" r="8" fill="${s.glow}" opacity="0.3"/><circle cx="56" cy="38" r="8" fill="${s.glow}" opacity="0.3"/><circle cx="44" cy="38" r="3.4" fill="${s.glow}"/><circle cx="56" cy="38" r="3.4" fill="${s.glow}"/><circle cx="50" cy="76" r="5" fill="${s.glow}" opacity="0.55"/>`;
    else out += eyesAt(50, 38, 6, 1.8, "#ffb35c", false);
    return out;
  }
  if (s.kind === "ant") {
    for (const [d, y] of [[-1, 58], [-1, 66], [-1, 74], [1, 58], [1, 66], [1, 74]] as const) out += leg(50 + d * 8, y, 50 + d * 26, y - 10, 50 + d * 34, y + 20);
    out += `<ellipse cx="50" cy="80" rx="15" ry="13" fill="${fill}" stroke="${ol}" stroke-width="1.2"/><ellipse cx="50" cy="62" rx="9" ry="8" fill="${fill}" stroke="${ol}" stroke-width="1.2"/><ellipse cx="50" cy="44" rx="12" ry="10" fill="${fill}" stroke="${ol}" stroke-width="1.2"/>`;
    out += `<path d="M43 37 Q34 24 28 26 M57 37 Q66 24 72 26" stroke="${ol}" stroke-width="1.4" fill="none" stroke-linecap="round"/><path d="M44 52 L38 58 M56 52 L62 58" stroke="#c9a14a" stroke-width="2.6" stroke-linecap="round"/>`;
    out += eyesAt(50, 42, 6, 2, "#ff6b4a", true);
    return out;
  }
  // Flying bugs: a bee or a fly, side on and hovering.
  if (s.kind === "locust") {
    let out = "";
    const fill = c.g(skin, "skin");
    // Big folded hind legs, a long body and wings laid along it.
    out += `<path d="M70 76 L82 58 L92 92" fill="none" stroke="${ol}" stroke-width="5" stroke-linejoin="round" stroke-linecap="round"/><path d="M70 76 L82 58 L92 92" fill="none" stroke="${skin}" stroke-width="3" stroke-linejoin="round" stroke-linecap="round"/>`;
    out += `<path d="M24 74 Q40 62 78 70 Q84 78 74 84 Q44 86 24 80 Z" fill="${fill}" stroke="${ol}" stroke-width="1.1"/>`;
    out += `<path d="M34 70 Q60 56 90 66 Q64 74 34 74 Z" fill="${s.pattern ?? shade(skin, -0.2)}" opacity="0.8" stroke="${ol}" stroke-width="0.8"/>`;
    out += `<ellipse cx="22" cy="74" rx="9" ry="8" fill="${fill}" stroke="${ol}" stroke-width="1.1"/><circle cx="19" cy="71" r="2.6" fill="#2a2a1a"/>`;
    out += `<path d="M18 68 Q10 52 4 50 M22 67 Q18 50 12 46" stroke="${ol}" stroke-width="1" fill="none"/>`;
    for (const x of [30, 40, 50]) out += `<path d="M${x} 82 l-3 10" stroke="${ol}" stroke-width="1.4" stroke-linecap="round"/>`;
    return out;
  }
  const bee = s.kind === "bee";
  out += `<ellipse cx="50" cy="96" rx="18" ry="2.6" fill="#000" opacity="0.25"/>`;
  out += `<ellipse cx="44" cy="40" rx="16" ry="8" transform="rotate(-25 44 40)" fill="#e6f6ff" opacity="0.5" stroke="#ffffff" stroke-width="0.6"/><ellipse cx="56" cy="38" rx="16" ry="8" transform="rotate(-50 56 38)" fill="#e6f6ff" opacity="0.4" stroke="#ffffff" stroke-width="0.6"/>`;
  out += `<ellipse cx="60" cy="60" rx="${bee ? 18 : 22}" ry="${bee ? 12 : 8}" fill="${fill}" stroke="${ol}" stroke-width="1.2"/>`;
  if (s.pattern) for (let i = 0; i < 3; i++) out += `<path d="M${54 + i * 7} ${bee ? 49 : 53} L${54 + i * 7} ${bee ? 71 : 67}" stroke="${s.pattern}" stroke-width="3.2"/>`;
  if (bee) out += `<path d="M77 60 L86 62 L77 64 Z" fill="#2a2018"/>`;
  out += `<ellipse cx="38" cy="58" rx="9" ry="8" fill="${c.g(shade(skin, -0.15), "thorax")}" stroke="${ol}" stroke-width="1.1"/><circle cx="27" cy="56" r="7" fill="${c.g(shade(skin, -0.25), "head")}" stroke="${ol}" stroke-width="1.1"/>`;
  out += `<circle cx="25" cy="54" r="3.6" fill="#c03a3a"/><circle cx="24" cy="53" r="1.2" fill="#fff" opacity="0.7"/>`;
  for (const x of [34, 39, 44]) out += `<path d="M${x} 64 L${x - 4} 74 L${x - 2} 80" stroke="${ol}" stroke-width="1.6" fill="none" stroke-linecap="round"/>`;
  return out;
}

function spider(s: MonsterSpec, c: Ctx): string {
  const skin = s.skin;
  const ol = line(skin);
  const fill = c.g(skin, "skin");
  const crab = s.kind === "crab";
  const eye = s.eyes ?? "#ff4a4a";
  let out = "";
  // Eight legs, bent at the knee, feet on the floor.
  for (let i = 0; i < 4; i++) {
    for (const d of [-1, 1]) {
      const kx = 50 + d * (24 + i * 6);
      const ky = 46 + i * 4 - (crab ? 4 : 10);
      const fx = 50 + d * (20 + i * 9 + (crab ? 6 : 0));
      out += `<path d="M${50 + d * 8} ${62 + i * 2} Q${kx} ${ky - 6} ${kx + d * 4} ${ky} L${fx + d * 6} 93" fill="none" stroke="${ol}" stroke-width="${s.kind === "hairy" ? 4.4 : 3.4}" stroke-linecap="round" stroke-linejoin="round"/><path d="M${50 + d * 8} ${62 + i * 2} Q${kx} ${ky - 6} ${kx + d * 4} ${ky} L${fx + d * 6} 93" fill="none" stroke="${shade(skin, 0.1)}" stroke-width="${s.kind === "hairy" ? 2.6 : 1.8}" stroke-linecap="round" stroke-linejoin="round"/>`;
    }
  }
  if (s.kind === "solifuge") {
    // A rhagodessa: a small body, a great head, crushing jaws and long feelers held forward.
    out += `<ellipse cx="50" cy="50" rx="16" ry="14" fill="${fill}" stroke="${ol}" stroke-width="1.2"/>`;
    if (s.pattern) out += `<path d="M38 46 Q50 40 62 46 M38 53 Q50 47 62 53" stroke="${s.pattern}" stroke-width="2" fill="none" stroke-linecap="round"/>`;
    for (const d of [-1, 1]) out += `<path d="M${50 + d * 10} 72 Q${50 + d * 30} 70 ${50 + d * 34} 86 L${50 + d * 38} 94" fill="none" stroke="${ol}" stroke-width="6" stroke-linecap="round" stroke-linejoin="round"/><path d="M${50 + d * 10} 72 Q${50 + d * 30} 70 ${50 + d * 34} 86 L${50 + d * 38} 94" fill="none" stroke="${s.pattern ?? skin}" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"/>`;
    out += `<ellipse cx="50" cy="68" rx="15" ry="12" fill="${c.g(shade(skin, -0.08), "head")}" stroke="${ol}" stroke-width="1.2"/>`;
    for (const d of [-1, 1]) out += `<path d="M${50 + d * 3} 74 Q${50 + d * 14} 84 ${50 + d * 5} 95 Q${50 + d * 3} 87 ${50 + d * 1} 80 Z" fill="${shade(skin, -0.2)}" stroke="${ol}" stroke-width="1"/><path d="M${50 + d * 7} 84 l${d * -2} 1 M${50 + d * 7} 88 l${d * -2} 1" stroke="#f0ead8" stroke-width="1"/>`;
    out += `<circle cx="47" cy="62" r="1.8" fill="${eye}"/><circle cx="53" cy="62" r="1.8" fill="${eye}"/>`;
    return out;
  }
  // The abdomen behind and above, then the head in front.
  out += `<ellipse cx="50" cy="${crab ? 56 : 50}" rx="${crab ? 24 : 20}" ry="${crab ? 15 : 19}" fill="${fill}" stroke="${ol}" stroke-width="1.3"/>`;
  if (s.kind === "widow" && s.pattern) out += `<path d="M46 44 L54 44 L50 50 L54 56 L46 56 L50 50 Z" fill="${s.pattern}"/>`;
  if (s.kind === "hairy" && s.pattern) out += `<path d="M38 44 Q50 38 62 44 M36 52 Q50 46 64 52" stroke="${s.pattern}" stroke-width="2.4" fill="none" stroke-linecap="round"/>`;
  if (crab) out += `<path d="M34 52 Q50 46 66 52" stroke="${shade(skin, -0.3)}" stroke-width="2" fill="none"/>`;
  out += `<ellipse cx="50" cy="70" rx="12" ry="10" fill="${c.g(shade(skin, -0.12), "head")}" stroke="${ol}" stroke-width="1.2"/>`;
  out += `<circle cx="46" cy="67" r="2.2" fill="${eye}"/><circle cx="54" cy="67" r="2.2" fill="${eye}"/><circle cx="43" cy="63.5" r="1.4" fill="${eye}"/><circle cx="57" cy="63.5" r="1.4" fill="${eye}"/><circle cx="50" cy="66" r="5" fill="${eye}" opacity="0.18"/>`;
  out += `<path d="M46 77 Q45 82 48 82 M54 77 Q55 82 52 82" stroke="${ol}" stroke-width="2" fill="none" stroke-linecap="round"/>`;
  return out;
}

function serpent(s: MonsterSpec, c: Ctx): string {
  const skin = s.skin;
  const ol = line(skin);
  const fill = c.g(skin, "skin");
  const eye = s.eyes ?? "#ffd166";
  let out = "";
  // Coils on the floor.
  out += `<ellipse cx="54" cy="86" rx="30" ry="9" fill="${fill}" stroke="${ol}" stroke-width="1.2"/><ellipse cx="54" cy="80" rx="22" ry="7" fill="${fill}" stroke="${ol}" stroke-width="1.2"/>`;
  if (s.pattern) out += `<path d="M30 86 l5 -3 l5 3 l5 -3 l5 3 l5 -3 l5 3 l5 -3 l5 3 l5 -3" stroke="${s.pattern}" stroke-width="1.6" fill="none"/>`;
  // The raised neck and head.
  out += `<path d="M58 78 Q70 64 58 52 Q46 40 52 28" fill="none" stroke="${ol}" stroke-width="12" stroke-linecap="round"/><path d="M58 78 Q70 64 58 52 Q46 40 52 28" fill="none" stroke="${skin}" stroke-width="9.6" stroke-linecap="round"/>`;
  out += `<path d="M60 74 Q66 64 57 54" fill="none" stroke="${shade(skin, 0.35)}" stroke-width="3" stroke-linecap="round" opacity="0.6"/>`;
  if (s.kind === "cobra") out += `<path d="M52 24 Q36 32 42 46 Q50 40 52 40 Q54 40 62 46 Q68 32 52 24 Z" fill="${fill}" stroke="${ol}" stroke-width="1.1"/>${s.pattern ? `<circle cx="47" cy="36" r="2.2" fill="${s.pattern}"/><circle cx="57" cy="36" r="2.2" fill="${s.pattern}"/>` : ""}`;
  out += `<path d="M44 26 Q44 16 52 15 Q60 16 60 26 Q58 32 52 33 Q46 32 44 26 Z" fill="${fill}" stroke="${ol}" stroke-width="1.2"/>`;
  out += eyesAt(52, 22, 4.2, 1.6, eye, true);
  out += `<path d="M52 33 L52 38 M52 38 l-2 2.5 M52 38 l2 2.5" stroke="#d04040" stroke-width="1" stroke-linecap="round"/>`;
  return out;
}

function lizard(s: MonsterSpec, c: Ctx): string {
  const skin = s.skin;
  const ol = line(skin);
  const fill = c.g(skin, "skin");
  const eye = s.eyes ?? "#ffd166";
  let out = "";
  if (s.kind === "draco") out += `<path d="M48 70 L36 44 L52 52 L58 40 L66 54 L72 46 L70 70 Z" fill="${c.g(shade(skin, 0.15), "wing")}" stroke="${ol}" stroke-width="1" stroke-linejoin="round" opacity="0.9"/>`;
  out += `<path d="M74 78 Q92 74 98 86 Q88 82 74 86 Z" fill="${fill}" stroke="${ol}" stroke-width="1"/>`;
  const extra = s.kind === "basilisk";
  if (s.kind === "salamander") out += breathCloud(c, s.pattern ?? "#ffb04a", [[54, 70, 40]]);
  for (const [x, d] of (extra ? [[36, -1], [50, -1], [58, 1], [66, 1]] : [[36, -1], [66, 1]]) as [number, number][]) out += `<path d="M${x} 80 L${x + d * 6} 88 L${x + d * 10} 92" fill="none" stroke="${ol}" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"/><path d="M${x} 80 L${x + d * 6} 88 L${x + d * 10} 92" fill="none" stroke="${shade(skin, -0.2)}" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/>`;
  out += `<ellipse cx="54" cy="78" rx="24" ry="9" fill="${fill}" stroke="${ol}" stroke-width="1.2"/>`;
  if (s.pattern) for (const x of [44, 52, 60, 68]) out += `<circle cx="${x}" cy="75" r="2" fill="${s.pattern}"/>`;
  if (s.kind === "tuatara" || s.kind === "basilisk") {
    // A ridge of spines down the back and over the head.
    const tall = s.kind === "basilisk" ? 7 : 5;
    for (let x = 34; x <= 74; x += 5) {
      const y = 78 - 9 * Math.sqrt(Math.max(0, 1 - ((x - 54) / 24) ** 2)) + 1;
      out += `<path d="M${x - 2} ${f1(y)} L${x} ${f1(y - tall)} L${x + 2} ${f1(y)} Z" fill="${s.kind === "basilisk" ? (s.pattern ?? ol) : shade(skin, 0.3)}" stroke="${ol}" stroke-width="0.6"/>`;
    }
    for (const x of [18, 23, 28]) out += `<path d="M${x - 2} 71 L${x} ${71 - tall * 0.8} L${x + 2} 71.5 Z" fill="${shade(skin, 0.3)}" stroke="${ol}" stroke-width="0.6"/>`;
  }
  if (s.kind === "salamander") {
    for (const x of [36, 46, 56, 66, 76]) {
      const y = 78 - 9 * Math.sqrt(Math.max(0, 1 - ((x - 54) / 24) ** 2)) + 2;
      out += `<path d="M${x - 4} ${f1(y)} Q${x - 5} ${f1(y - 8)} ${x} ${f1(y - 16)} Q${x + 1} ${f1(y - 8)} ${x + 4} ${f1(y - 10)} Q${x + 5} ${f1(y - 3)} ${x + 4} ${f1(y)} Z" fill="${s.pattern ?? "#ffb04a"}" opacity="0.9"/><path d="M${x - 2} ${f1(y)} Q${x - 2} ${f1(y - 5)} ${x} ${f1(y - 9)} Q${x + 2} ${f1(y - 4)} ${x + 2} ${f1(y)} Z" fill="#ffe28a"/>`;
    }
  }
  for (const [x, d] of (extra ? [[42, -1], [52, 1], [56, -1], [62, 1]] : [[42, -1], [62, 1]]) as [number, number][]) out += `<path d="M${x} 82 L${x + d * 5} 90 L${x + d * 9} 93" fill="none" stroke="${ol}" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"/><path d="M${x} 82 L${x + d * 5} 90 L${x + d * 9} 93" fill="none" stroke="${skin}" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/>`;
  out += `<path d="M34 74 Q20 68 12 76 Q16 84 32 82 Z" fill="${fill}" stroke="${ol}" stroke-width="1.2" stroke-linejoin="round"/>`;
  if (s.kind === "basilisk") out += `<path d="M20 74 L0 64 M20 74 L0 74 M20 74 L0 84" stroke="${eye}" stroke-width="1.2" opacity="0.5"/><circle cx="22" cy="74" r="6" fill="${eye}" opacity="0.3"/>`;
  out += `<circle cx="22" cy="74" r="${s.kind === "gecko" ? 3.2 : 2.2}" fill="${eye}"/><path d="M22 72 L22 76" stroke="#1e1a22" stroke-width="0.9"/><path d="M13 78 L24 79" stroke="${ol}" stroke-width="0.8"/>`;
  return out;
}

function flyer(s: MonsterSpec, c: Ctx): string {
  const skin = s.skin;
  const ol = line(skin);
  const fill = c.g(skin, "skin");
  const eye = s.eyes ?? "#ffd166";
  if (s.kind === "cockatrice") return cockatrice(s, c);
  if (s.kind === "bat") {
    const wing = c.g(shade(skin, -0.1), "wing");
    let bat = `<ellipse cx="50" cy="96" rx="18" ry="2.6" fill="#000" opacity="0.25"/>`;
    for (const d of [-1, 1]) {
      const x = (v: number) => f1(50 + d * v);
      bat += `<path d="M${x(6)} 50 Q${x(22)} 30 ${x(46)} 34 Q${x(40)} 42 ${x(44)} 50 Q${x(34)} 48 ${x(32)} 58 Q${x(24)} 52 ${x(18)} 62 Q${x(14)} 56 ${x(6)} 60 Z" fill="${wing}" stroke="${ol}" stroke-width="1" stroke-linejoin="round"/><path d="M${x(8)} 52 L${x(44)} 36 M${x(10)} 54 L${x(32)} 56 M${x(10)} 56 L${x(18)} 60" stroke="${ol}" stroke-width="0.8" opacity="0.7"/>`;
    }
    bat += `<ellipse cx="50" cy="56" rx="8" ry="10" fill="${fill}" stroke="${ol}" stroke-width="1.1"/>`;
    bat += `<path d="M44 44 L42 34 L48 41 Z M56 44 L58 34 L52 41 Z" fill="${fill}" stroke="${ol}" stroke-width="0.9" stroke-linejoin="round"/><circle cx="50" cy="46" r="6.5" fill="${fill}" stroke="${ol}" stroke-width="1"/>`;
    bat += eyesAt(50, 45, 2.6, 1.3, eye, true);
    bat += `<path d="M48 49.5 l0.8 2 l0.8 -2 M50.4 49.5 l0.8 2 l0.8 -2" stroke="#f4eedc" stroke-width="0.6" fill="none"/>`;
    return bat;
  }
  let out = `<ellipse cx="50" cy="96" rx="16" ry="2.6" fill="#000" opacity="0.25"/>`;
  out += `<path d="M44 52 L18 34 L22 46 L12 48 L24 56 L20 64 L42 60 Z M56 52 L82 34 L78 46 L88 48 L76 56 L80 64 L58 60 Z" fill="${c.g(shade(skin, -0.2), "wing")}" stroke="${ol}" stroke-width="1" stroke-linejoin="round"/>`;
  out += `<ellipse cx="50" cy="58" rx="12" ry="11" fill="${fill}" stroke="${ol}" stroke-width="1.2"/>`;
  out += `<path d="M50 52 L50 30" stroke="#3a2020" stroke-width="2" stroke-linecap="round"/><path d="M50 30 L50 24" stroke="#d04040" stroke-width="1.2" stroke-linecap="round"/>`;
  out += eyesAt(50, 54, 4.5, 1.8, eye, true);
  out += `<path d="M44 68 L40 76 M48 69 L47 78 M52 69 L53 78 M56 68 L60 76" stroke="${ol}" stroke-width="1.4" stroke-linecap="round"/>`;
  return out;
}

function blob(s: MonsterSpec, c: Ctx): string {
  const skin = s.skin;
  const ol = shade(skin, -0.45);
  const fill = c.g(skin, "skin");
  let out = "";
  if (s.kind === "swarm") {
    // A cloud of buzzing insects, thicker at the middle.
    const r = (n: number) => ((hash(`sw${n}`) % 1000) / 1000) * 2 - 1;
    out += `<ellipse cx="50" cy="56" rx="40" ry="30" fill="${skin}" opacity="0.12"/>`;
    for (let i = 0; i < 70; i++) {
      const k = Math.abs(r(i * 3)) ** 0.7;
      const a = r(i * 3 + 1) * Math.PI;
      const x = 50 + Math.cos(a) * 40 * k;
      const y = 56 + Math.sin(a) * 30 * k;
      out += `<ellipse cx="${f1(x)}" cy="${f1(y)}" rx="1.6" ry="1.1" fill="${skin}"/><path d="M${f1(x - 1.6)} ${f1(y - 1.4)} l1.2 1 M${f1(x + 1.6)} ${f1(y - 1.4)} l-1.2 1" stroke="#e8eef8" stroke-width="0.7" opacity="0.6"/>`;
    }
    return out;
  }
  if (s.kind === "mould") {
    // A furry patch on the floor, giving off spores.
    out += `<path d="M10 94 Q8 84 22 84 Q26 74 42 78 Q50 70 62 76 Q78 72 82 82 Q94 84 92 94 Z" fill="${fill}" stroke="${ol}" stroke-width="1.1"/>`;
    for (let i = 0; i < 18; i++) out += `<circle cx="${14 + i * 4.4}" cy="${86 + (i % 3) * 2}" r="${1.6 + (i % 2)}" fill="${shade(skin, 0.3)}"/>`;
    for (const [x, y, r] of [[30, 60, 2], [50, 50, 2.6], [64, 62, 1.8], [42, 40, 1.6], [58, 34, 1.4], [36, 26, 1.2]] as const) out += `<circle cx="${x}" cy="${y}" r="${r}" fill="${shade(skin, 0.2)}" opacity="0.7"/>`;
    return out;
  }
  if (s.kind === "mushroom") {
    // A fungus taller than a man: stalk, gills and a spotted cap.
    out += `<path d="M42 94 Q40 70 44 52 L56 52 Q60 70 58 94 Z" fill="${c.g(s.pattern ?? "#e8dcf0", "stalk")}" stroke="${shade(s.pattern ?? "#e8dcf0", -0.4)}" stroke-width="1.1"/>`;
    out += `<path d="M14 54 Q14 20 50 18 Q86 20 86 54 Q50 62 14 54 Z" fill="${fill}" stroke="${ol}" stroke-width="1.2"/>`;
    out += `<path d="M20 54 Q50 64 80 54" stroke="${shade(skin, -0.3)}" stroke-width="2" fill="none"/>`;
    for (const [x, y, r] of [[34, 34, 4], [56, 28, 5], [70, 42, 3.4], [46, 46, 2.6], [26, 46, 2.4]] as const) out += `<circle cx="${x}" cy="${y}" r="${r}" fill="${s.pattern ?? "#fff"}" opacity="0.85"/>`;
    out += `<ellipse cx="50" cy="95" rx="18" ry="2.4" fill="#000" opacity="0.3"/>`;
    return out;
  }
  if (s.kind === "pudding") {
    // A black pudding: a heaped, glistening mass reaching out with a pseudopod.
    out += `<path d="M4 94 Q2 76 18 70 Q22 52 42 54 Q56 38 72 50 Q92 54 92 74 Q98 86 94 94 Z" fill="${fill}" stroke="${ol}" stroke-width="1.2"/>`;
    out += `<path d="M86 70 Q98 62 96 50 Q94 46 92 50 Q92 60 82 64" fill="${fill}" stroke="${ol}" stroke-width="1"/>`;
    out += `<path d="M26 64 Q40 56 54 60" stroke="#ffffff" stroke-width="3" fill="none" opacity="0.22" stroke-linecap="round"/><path d="M62 54 Q70 52 76 56" stroke="#ffffff" stroke-width="2" fill="none" opacity="0.2" stroke-linecap="round"/>`;
    for (const [x, y, r] of [[30, 80, 3], [50, 72, 2.4], [68, 82, 3.4], [80, 70, 1.8], [40, 88, 2]] as const) out += `<circle cx="${x}" cy="${y}" r="${r}" fill="none" stroke="#8a7a9a" stroke-width="0.9" opacity="0.6"/><circle cx="${x - r * 0.3}" cy="${y - r * 0.3}" r="${r * 0.3}" fill="#ffffff" opacity="0.35"/>`;
  } else if (s.kind === "slime") {
    out += `<path d="M14 94 Q10 70 28 62 Q30 46 46 48 Q58 38 70 50 Q88 54 86 74 Q92 88 86 94 Z" fill="${fill}" stroke="${ol}" stroke-width="1.2" opacity="0.88"/>`;
    out += `<path d="M30 30 Q30 44 34 52 M58 22 Q56 34 58 44 M74 30 Q72 42 74 50" stroke="${skin}" stroke-width="4" stroke-linecap="round" opacity="0.7"/><circle cx="58" cy="20" r="3" fill="${skin}" opacity="0.8"/>`;
  } else if (s.kind === "jelly") {
    out += `<path d="M8 94 Q6 74 22 70 Q22 54 40 56 Q48 42 62 52 Q78 46 82 62 Q96 70 92 94 Z" fill="${fill}" stroke="${ol}" stroke-width="1.2" opacity="0.92"/>`;
    out += `<path d="M28 74 Q36 70 40 76 M58 66 Q66 62 70 70" stroke="${shade(skin, 0.35)}" stroke-width="2" fill="none" stroke-linecap="round"/>`;
  } else {
    out += `<path d="M6 94 Q4 82 20 80 Q30 70 48 74 Q62 66 76 74 Q96 76 94 94 Z" fill="${fill}" stroke="${ol}" stroke-width="1.2" opacity="0.9"/>`;
    for (const [x, y, r] of [[30, 84, 3], [54, 80, 2.2], [70, 86, 2.6]] as const) out += `<circle cx="${x}" cy="${y}" r="${r}" fill="none" stroke="${shade(skin, 0.4)}" stroke-width="0.9"/>`;
  }
  out += `<ellipse cx="36" cy="74" rx="10" ry="4" fill="#ffffff" opacity="0.2"/>`;
  return out;
}

function cube(s: MonsterSpec): string {
  const skin = s.skin;
  const ol = shade(skin, -0.4);
  let out = `<path d="M14 34 L50 20 L86 34 L86 82 L50 96 L14 82 Z" fill="${skin}" opacity="0.32" stroke="${ol}" stroke-width="1.2"/>`;
  out += `<path d="M14 34 L50 48 L86 34 M50 48 L50 96" stroke="${shade(skin, 0.4)}" stroke-width="1" fill="none" opacity="0.8"/>`;
  out += `<path d="M30 70 L40 64 M36 62 L34 74" stroke="#e8e0c8" stroke-width="2.4" stroke-linecap="round" opacity="0.8"/><circle cx="64" cy="70" r="5" fill="none" stroke="#e8e0c8" stroke-width="1.6" opacity="0.7"/><circle cx="58" cy="82" r="2" fill="#e3c36a"/><circle cx="66" cy="84" r="2" fill="#e3c36a"/>`;
  out += `<path d="M18 38 L46 27" stroke="#ffffff" stroke-width="2" opacity="0.4" stroke-linecap="round"/>`;
  return out;
}

function worm(s: MonsterSpec, c: Ctx): string {
  const skin = s.skin;
  const ol = line(skin);
  let out = "";
  if (s.kind === "caecilia") {
    // A huge eyeless worm, ringed, rearing with its maw open.
    const body = "M98 92 Q72 98 62 82 Q52 64 62 48 Q70 36 56 28";
    out += `<path d="${body}" fill="none" stroke="${ol}" stroke-width="20" stroke-linecap="round"/><path d="${body}" fill="none" stroke="${skin}" stroke-width="17" stroke-linecap="round"/>`;
    out += `<path d="${body}" fill="none" stroke="${shade(skin, -0.3)}" stroke-width="17" stroke-dasharray="1.2 5" opacity="0.7"/><path d="M90 90 Q70 92 64 80 Q58 66 66 52" fill="none" stroke="${shade(skin, 0.35)}" stroke-width="3" opacity="0.4" stroke-linecap="round"/>`;
    out += `<ellipse cx="50" cy="26" rx="13" ry="10" fill="${c.g(skin, "skin")}" stroke="${ol}" stroke-width="1.2"/>`;
    out += `<path d="M38 22 Q40 38 58 32 Q48 30 38 22 Z" fill="#3a1a1e" stroke="${ol}" stroke-width="1"/>`;
    for (const [x, y] of [[41, 25], [45, 29], [50, 31], [54, 32]] as const) out += `<path d="M${x} ${y} l1 2.2 l1 -2.2" fill="#f4eedc"/>`;
    out += `<path d="M39 20 q-5 -4 -8 -2 M41 18 q-3 -6 -7 -6" stroke="${ol}" stroke-width="1.2" fill="none" stroke-linecap="round"/>`;
    return out;
  }
  if (s.kind === "centipede") {
    // Low along the floor, rearing its head: many segments, a pair of legs on each.
    const segs: [number, number][] = [];
    for (let i = 0; i < 11; i++) segs.push([90 - i * 6.6, i < 8 ? 86 : 86 - (i - 7) * 9]);
    for (const [x, y] of segs.slice(0, 9)) out += `<path d="M${x} ${y + 3} l-3 8 M${x} ${y + 3} l3 8" stroke="${ol}" stroke-width="1.5" stroke-linecap="round"/>`;
    for (const [x, y] of segs) out += `<ellipse cx="${f1(x)}" cy="${f1(y)}" rx="5.4" ry="4.6" fill="${c.g(skin, "skin")}" stroke="${ol}" stroke-width="1"/>${s.pattern ? `<path d="M${f1(x - 3)} ${f1(y - 2.4)} L${f1(x + 3)} ${f1(y - 2.4)}" stroke="${s.pattern}" stroke-width="1.2"/>` : ""}`;
    const [hx, hy] = segs[segs.length - 1]!;
    out += `<path d="M${hx - 2} ${hy - 4} Q${hx - 10} ${hy - 16} ${hx - 16} ${hy - 14} M${hx + 2} ${hy - 4} Q${hx + 2} ${hy - 18} ${hx - 4} ${hy - 22}" stroke="${ol}" stroke-width="1.2" fill="none"/><path d="M${hx - 5} ${hy + 3} q-4 3 -2 6 M${hx + 1} ${hy + 4} q-1 4 2 6" stroke="#2a1a14" stroke-width="1.6" fill="none" stroke-linecap="round"/>`;
    out += eyesAt(hx, hy - 1, 2, 1, "#ffd166", false);
    return out;
  }
  if (s.kind === "leech") {
    const path = "M8 90 Q10 74 30 76 Q46 78 54 64 Q62 48 76 50 Q92 54 90 70 Q86 82 74 80 Q64 78 60 86 Q52 96 30 94 Q12 94 8 90 Z";
    out += `<path d="${path}" fill="${c.g(skin, "skin")}" stroke="${ol}" stroke-width="1.2"/>`;
    for (let i = 0; i < 6; i++) out += `<path d="M${18 + i * 11} ${84 - i * 5} q3 6 0 10" stroke="${shade(skin, 0.2)}" stroke-width="1" fill="none" opacity="0.6"/>`;
    if (s.pattern) out += `<path d="M16 86 Q34 82 52 72 Q64 58 80 58" stroke="${s.pattern}" stroke-width="2" fill="none" stroke-dasharray="4 3"/>`;
    out += `<circle cx="84" cy="62" r="6" fill="${shade(skin, -0.4)}" stroke="${ol}" stroke-width="1"/>${[0, 1, 2, 3, 4].map((i) => `<path d="M${f1(84 + Math.cos(i * 1.26) * 3)} ${f1(62 + Math.sin(i * 1.26) * 3)} l${f1(Math.cos(i * 1.26) * 2)} ${f1(Math.sin(i * 1.26) * 2)}" stroke="#e8dcc8" stroke-width="0.8"/>`).join("")}`;
    return out;
  }
  const segs: [number, number, number][] = [[64, 86, 11], [56, 78, 11], [50, 68, 11], [48, 57, 11], [50, 46, 11], [54, 36, 10]];
  for (const [x, y] of segs.slice(0, 5)) out += `<path d="M${x - 9} ${y + 4} l-5 6 M${x + 9} ${y + 4} l5 6" stroke="${ol}" stroke-width="1.6" stroke-linecap="round"/>`;
  for (const [x, y, r] of segs) out += `<ellipse cx="${x}" cy="${y}" rx="${r}" ry="${r * 0.72}" fill="${c.g(skin, "skin")}" stroke="${ol}" stroke-width="1.1"/>`;
  if (s.pattern) for (const [x, y] of segs) out += `<path d="M${x - 6} ${y - 2} Q${x} ${y - 5} ${x + 6} ${y - 2}" stroke="${s.pattern}" stroke-width="1.4" fill="none"/>`;
  for (let i = 0; i < 6; i++) {
    const a = -Math.PI / 2 + (i - 2.5) * 0.35;
    out += `<path d="M54 30 Q${f1(54 + Math.cos(a) * 10)} ${f1(30 + Math.sin(a) * 8)} ${f1(54 + Math.cos(a) * 18)} ${f1(30 + Math.sin(a) * 16)}" stroke="#d8c8a0" stroke-width="1.8" fill="none" stroke-linecap="round"/>`;
  }
  out += eyesAt(54, 36, 4, 1.4, s.eyes ?? "#2a2a2a", false);
  return out;
}

/** The figure in a 100 × 100 box, feet on y = 96, with its own gradients. */
export function figureMarkup(family: string, opts: { fleeing?: boolean; back?: boolean } = {}): { markup: string; spec: MonsterSpec } {
  // A module may draw this family as another family, or with a picture it imported.
  const ref = monsterRef(family);
  if (ref.svg) {
    const spec = { ...specFor(family), body: "blob" as Body, scale: 1 };
    const flip = opts.fleeing ? ` transform="translate(100 0) scale(-1 1)"` : "";
    return { spec, markup: `<g${flip}>${sizedSvg(ref.svg, 100, 100)}</g>` };
  }
  if (ref.id) family = ref.id;
  return { spec: specFor(family), markup: specFigure(specFor(family), family, opts) };
}

/** A figure drawn from a spec, in a 100 × 100 box, feet on y = 96: a monster's, or a character's. */
export function specFigure(spec: MonsterSpec, key: string, opts: { fleeing?: boolean; back?: boolean } = {}): string {
  const c = ctx(uniq(`m-${key}`), !!opts.back);
  let body: string;
  switch (spec.body) {
    case "skeleton":
      body = skeleton(spec, c);
      break;
    case "quadruped":
      body = quadruped(spec, c);
      break;
    case "insect":
      body = insect(spec, c);
      break;
    case "spider":
      body = spider(spec, c);
      break;
    case "serpent":
      body = serpent(spec, c);
      break;
    case "lizard":
      body = lizard(spec, c);
      break;
    case "flyer":
      body = flyer(spec, c);
      break;
    case "blob":
      body = blob(spec, c);
      break;
    case "cube":
      body = cube(spec);
      break;
    case "worm":
      body = worm(spec, c);
      break;
    case "dragon":
      body = dragon(spec, c);
      break;
    case "hydra":
      body = hydra(spec, c);
      break;
    default:
      body = humanoid(spec, c);
  }
  const floating = (spec.body === "flyer" && spec.kind !== "cockatrice") || (spec.body === "insect" && (spec.kind === "bee" || spec.kind === "fly")) || spec.wings === "insect" || spec.garb === "shroud";
  const wide = spec.body === "quadruped" || spec.body === "lizard" || spec.body === "dragon" || spec.body === "hydra";
  const shadow = floating || spec.body === "blob" || spec.body === "cube" ? "" : `<ellipse cx="50" cy="95" rx="${wide ? 36 : 22}" ry="3.2" fill="#000" opacity="0.32"/>`;
  let wrap = body;
  // A blink dog or warp beast: a faint double where it seems to be, or was a moment ago.
  if (spec.afterimage) wrap = `<g opacity="0.26" transform="translate(-12 -3)">${body}</g>${body}`;
  if (spec.ghost) {
    c.defs.push(`<filter id="${c.id}-blur" x="-20%" y="-20%" width="140%" height="140%"><feGaussianBlur stdDeviation="1.6"/></filter>`);
    wrap = `<g opacity="0.78" filter="url(#${c.id}-blur)">${body}</g>`;
  }
  if (spec.crystal) wrap = `<g opacity="0.82">${body}</g><path d="M40 40 L50 52 L60 40 M44 70 L50 60 L56 70" stroke="#ffffff" stroke-width="0.8" fill="none" opacity="0.8"/><path d="M30 22 l2 -5 l2 5 l5 2 l-5 2 l-2 5 l-2 -5 l-5 -2 Z" fill="#ffffff" opacity="0.9"/>`;
  const aura = spec.glow && spec.body === "humanoid" ? `<ellipse cx="50" cy="55" rx="34" ry="44" fill="url(#${c.id}-aura)"/>` : "";
  if (aura) c.defs.push(radial(`${c.id}-aura`, spec.glow!, spec.glow!, 0.35, 0));
  const flip = opts.fleeing ? ` transform="translate(100 0) scale(-1 1)"` : "";
  return `<defs>${c.defs.join("")}</defs>${aura}${shadow}<g${flip}>${wrap}</g>`;
}

/** The crop of the figure shown inside an icon or smallpic. */
function iconBox(spec: MonsterSpec): [number, number, number] {
  if (spec.body === "humanoid") return spec.hunch ? [16, 4, 68] : [17, 0, 66];
  if (spec.body === "skeleton") return [17, 2, 66];
  if (spec.body === "quadruped") return spec.kind === "rodent" ? [0, 40, 70] : [0, 22, 80];
  if (spec.body === "serpent") return [14, 8, 76];
  if (spec.body === "lizard") return [0, 40, 70];
  if (spec.body === "dragon") return [0, 2, 98];
  if (spec.body === "hydra") return [4, 8, 90];
  return [4, 14, 92];
}

/** Whether a family has a face to talk to: a humanoid or a skeleton, drawn as a bust. */
export function speaks(family: string): boolean {
  const b = specFor(monsterRef(family).id ?? family).body;
  return b === "humanoid" || b === "skeleton";
}

/** A square head-and-shoulders portrait of a monster, for NPC dialogs: humanoids close up. */
export function monsterPortrait(family: string, size = 96): string {
  const { markup, spec } = figureMarkup(family);
  const humanish = spec.body === "humanoid" || spec.body === "skeleton";
  const drop = spec.hunch ? 6 : 0;
  const [x, y, w] = humanish ? [22, Math.max(-6, drop - 4 - (spec.horns || spec.snakes || spec.crest ? 6 : 0)), 56] : iconBox(spec);
  const bg = mix(spec.skin, "#1b1826", 0.75);
  const id = uniq(`mp-${family}`);
  return svg(
    "0 0 96 96",
    `<defs><radialGradient id="${id}-bg" cx="50%" cy="35%" r="75%"><stop offset="0" stop-color="${shade(bg, 0.25)}"/><stop offset="1" stop-color="${shade(bg, -0.35)}"/></radialGradient><clipPath id="${id}-clip"><rect width="96" height="96" rx="18"/></clipPath></defs>
    <rect width="96" height="96" rx="18" fill="url(#${id}-bg)"/><g clip-path="url(#${id}-clip)"><svg x="0" y="0" width="96" height="96" viewBox="${x} ${y} ${w} ${w}">${markup}</svg></g>`,
    size,
    ` class="portrait" aria-hidden="true"`,
  );
}

/** A round combat token for a monster family. */
export function monsterIcon(family: string, size = 48, ring?: string): string {
  const { markup, spec } = figureMarkup(family);
  const [x, y, w] = iconBox(spec);
  const bg = mix(spec.skin, "#1b1826", 0.72);
  const id = uniq(`mi-${family}`);
  return svg(
    "0 0 64 64",
    `<defs>${radial(`${id}-bg`, shade(bg, 0.25), shade(bg, -0.3), 1, 1)}<clipPath id="${id}-clip"><circle cx="32" cy="32" r="29"/></clipPath></defs>
    <circle cx="32" cy="32" r="31" fill="${ring ?? shade(spec.skin, -0.2)}"/><circle cx="32" cy="32" r="29" fill="url(#${id}-bg)"/>
    <g clip-path="url(#${id}-clip)"><svg x="3" y="3" width="58" height="58" viewBox="${x} ${y} ${w} ${w}">${markup}</svg></g>
    <circle cx="32" cy="32" r="29" fill="none" stroke="#ffffff" stroke-opacity="0.18" stroke-width="1.2"/>`,
    size,
  );
}

/** The 3D view's sprite: the figure markup in a 100-unit box, with its size beside a man. */
export function monsterSprite(family: string, fleeing = false): { markup: string; scale: number } {
  const { markup, spec } = figureMarkup(family, { fleeing });
  return { markup, scale: spec.scale };
}

/** A framed small picture of a monster family: the encounter panel's portrait. */
export function monsterSmallpic(family: string, label = "", w = 160, h = 120): string {
  const { markup, spec } = figureMarkup(family);
  const id = uniq(`ms-${family}`);
  const glow = mix(spec.skin, "#ffb35c", 0.6);
  const big = Math.min(1.5, Math.max(0.55, spec.scale));
  const fh = 96 * (0.62 + big * 0.25);
  const fx = (w - fh) / 2;
  return svg(
    `0 0 ${w} ${h}`,
    `<defs><linearGradient id="${id}-wall" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#2a2540"/><stop offset="1" stop-color="#14121f"/></linearGradient>${radial(`${id}-glow`, glow, glow, 0.35, 0)}<clipPath id="${id}-clip"><rect x="2" y="2" width="${w - 4}" height="${h - 4}" rx="12"/></clipPath></defs>
    <g clip-path="url(#${id}-clip)"><rect width="${w}" height="${h}" fill="url(#${id}-wall)"/>
    <path d="M0 ${h * 0.78} L${w} ${h * 0.78} L${w} ${h} L0 ${h} Z" fill="#1d1a2c"/><ellipse cx="${w / 2}" cy="${h * 0.6}" rx="${w * 0.45}" ry="${h * 0.5}" fill="url(#${id}-glow)"/>
    <svg x="${f1(fx)}" y="${f1(h - fh - 4)}" width="${f1(fh)}" height="${f1(fh)}" viewBox="0 0 100 100">${markup}</svg></g>
    <rect x="2" y="2" width="${w - 4}" height="${h - 4}" rx="12" fill="none" stroke="#4a4368" stroke-width="2.5"/>
    ${label ? `<text x="${w / 2}" y="${h - 9}" text-anchor="middle" fill="#ece8da" font-size="11" font-weight="700" style="paint-order:stroke" stroke="#14121f" stroke-width="3">${esc(label)}</text>` : ""}`,
  );
}
