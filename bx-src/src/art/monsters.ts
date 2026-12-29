import { locks } from "./hair";
import type { HairStyle } from "./pcs";
import { cameo } from "./cameos";
import { setting } from "./settings";
// The parametric monster builder (PLAN §2.6). A body archetype (humanoid, quadruped, insect,
// spider, serpent, lizard, flyer, blob, cube or worm) is combined with parts (heads, garb, weapons,
// wings, tails) and a palette. Each monster family gets one spec, drawn three ways: a combat icon,
// a sprite for the 3D view and a smallpic. Families the table doesn't know are guessed from their
// id, so any monster an adventure bundles still gets a sensible figure.
import { type Hex, bodyGrad, capsule, esc, f1, frameFinish, hash, hsl, mix, radial, shade, shadeFills, svg, uid as uniq } from "./paint";
import { monsterRef, sizedSvg } from "./registry";

export type Body = "humanoid" | "skeleton" | "quadruped" | "insect" | "spider" | "serpent" | "lizard" | "flyer" | "blob" | "cube" | "worm" | "dragon" | "hydra" | "fish" | "cephalopod" | "biped";
type Head = "human" | "pig" | "dog" | "hyena" | "bear" | "lizard" | "ape" | "blank" | "hag" | "fey" | "gargoyle" | "bull" | "owl" | "boar" | "cat" | "troll" | "mummy" | "cyclops" | "treant";
type Garb = "none" | "tunic" | "leather" | "mail" | "plate" | "robe" | "rags" | "loin" | "fur" | "dress" | "wraps" | "shroud" | "fishtail" | "whirl" | "cloak";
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
  playerStyle?: HairStyle;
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
  /** Barely there: an invisible stalker, glimpsed as a shimmer. */
  faint?: boolean;
  /** A centaur's man's body. */
  torso?: Hex;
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
  // Dungeon levels 7 and up, the wilderness and the sea (Phase 12).
  // People.
  buccaneer: { body: "humanoid", scale: 1, skin: HUMAN, head: "human", garb: "tunic", cloth: "#e8e0c8", hood: "#a83a3a", weapon: "sword", hair: "#3b2a1e" },
  pirate: { body: "humanoid", scale: 1, skin: "#c99670", head: "human", garb: "leather", cloth: "#2a2a3a", hood: "#1e1e26", weapon: "sword", beard: "#2e2418" },
  dervish: { body: "humanoid", scale: 1, skin: "#b5835a", head: "human", garb: "robe", cloth: "#ece6d6", hood: "#ece6d6", weapon: "sword", beard: "#2a2018" },
  nomad: { body: "humanoid", scale: 1, skin: "#b5835a", head: "human", garb: "robe", cloth: "#c8a870", hood: "#8a5a2a", weapon: "spear" },
  // Giants.
  hill_giant: { body: "humanoid", scale: 2, skin: "#c9956a", head: "human", garb: "fur", cloth: "#7a5a3a", weapon: "club", bulk: 1.35, hair: "#4a3020", hunch: true },
  stone_giant: { body: "humanoid", scale: 2.2, skin: "#8e8a84", head: "human", garb: "loin", cloth: "#5a5650", weapon: "club", bulk: 1.3, eyes: "#e8e0c8" },
  frost_giant: { body: "humanoid", scale: 2.4, skin: "#c8dcee", head: "human", garb: "fur", cloth: "#e8eef6", helm: STEEL, beard: "#f0f4fa", hair: "#f0f4fa", weapon: "axe", bulk: 1.3 },
  fire_giant: { body: "humanoid", scale: 2.3, skin: "#2e2a30", head: "human", garb: "plate", cloth: "#8a5a3a", hair: "#ff6a2a", weapon: "sword", bulk: 1.35, eyes: "#ffd166", glow: "#ff8a3a" },
  cloud_giant: { body: "humanoid", scale: 2.7, skin: "#e6e2ea", head: "human", garb: "tunic", cloth: "#9ab0d8", hair: "#c8c8d8", weapon: "mace", bulk: 1.2 },
  storm_giant: { body: "humanoid", scale: 3, skin: "#a8c0b0", head: "human", garb: "mail", cloth: "#3a5a7a", hair: "#d8dce8", beard: "#d8dce8", weapon: "sword", glow: "#bfe6ff", bulk: 1.25 },
  cyclops: { body: "humanoid", scale: 2.4, skin: "#b89070", head: "cyclops", garb: "fur", cloth: "#6a4a2a", weapon: "club", bulk: 1.4, hunch: true, hair: "#3a2a1a" },
  // Fey, merfolk and the trees.
  dryad: { body: "humanoid", scale: 0.95, skin: "#c8d8a0", head: "fey", ears: "pointy", garb: "dress", cloth: "#4a7a3a", hair: "#5a8a3a", weapon: "none", glow: "#c8f0a0" },
  nixie: { body: "humanoid", scale: 0.5, skin: "#b8d8d0", head: "fey", ears: "pointy", garb: "fishtail", tail: "#3a8a8a", hair: "#3a7a5a", weapon: "dagger" },
  merman: { body: "humanoid", scale: 1, skin: "#a8c8b8", head: "human", garb: "fishtail", tail: "#3a7a9a", hair: "#2a4a3a", beard: "#2a4a3a", weapon: "spear" },
  treant: { body: "humanoid", scale: 2.4, skin: "#6a4a2e", head: "treant", hair: "#4a7a2a", garb: "none", weapon: "none", bulk: 1.4, eyes: "#c8f070" },
  // Genies, the invisible and the undead lord.
  djinni_lesser: { body: "humanoid", scale: 1.2, skin: "#9ab8e0", head: "human", garb: "whirl", cloth: "#c8e0f8", hair: "#2a2a40", weapon: "sword", glow: "#bfe6ff", bulk: 1.15 },
  efreeti_lesser: { body: "humanoid", scale: 1.3, skin: "#c8502a", head: "human", horns: "#2a1a14", garb: "whirl", cloth: "#ff8a3a", weapon: "sword", eyes: "#ffe28a", glow: "#ff8a3a", bulk: 1.25 },
  invisible_stalker_monster: { body: "humanoid", scale: 1.1, skin: "#d8e4f0", head: "blank", garb: "none", weapon: "claws", faint: true, eyes: "#ffffff" },
  vampire: { body: "humanoid", scale: 1, skin: "#d8d4dc", head: "human", garb: "cloak", cloth: "#1e1a26", hair: "#1a1418", eyes: "#ff3a3a", weapon: "claws", tusks: true },
  werebear: { body: "humanoid", scale: 1.3, skin: "#6a4a32", head: "bear", garb: "rags", cloth: "#4a3a2e", weapon: "claws", bulk: 1.5, hunch: true, eyes: "#ffb04a" },
  // Elementals: one figure for each element, whatever its strength.
  air_elemental: { body: "blob", kind: "whirlwind", scale: 1.6, skin: "#c8dcf0", eyes: "#ffffff" },
  earth_elemental: { body: "humanoid", scale: 1.8, skin: "#8a7a62", head: "blank", garb: "none", weapon: "none", bulk: 1.6, hunch: true, eyes: "#ffb04a" },
  fire_elemental: { body: "blob", kind: "flame", scale: 1.6, skin: "#ff7a2a", pattern: "#ffe28a" },
  water_elemental: { body: "blob", kind: "wave", scale: 1.6, skin: "#3a8ac8", pattern: "#bfe6ff", eyes: "#e6f6ff" },
  // Golems.
  amber_golem: { body: "quadruped", kind: "cat", scale: 1.2, skin: "#e0a030", crystal: true, eyes: "#fff3c0" },
  bone_golem: { body: "skeleton", scale: 1.5, skin: BONE, weapon: "sword", shield: "#5a4a3a", eyes: "#ff3a3a" },
  bronze_golem: { body: "humanoid", scale: 1.8, skin: "#b87a3a", head: "blank", garb: "plate", cloth: "#b87a3a", weapon: "none", eyes: "#ff8a3a", glow: "#ff8a3a", bulk: 1.3 },
  wood_golem: { body: "humanoid", scale: 1, skin: "#a07a4a", head: "blank", garb: "none", weapon: "none", eyes: "#ffd166", bulk: 0.95 },
  // Horses and their kin.
  riding_horse: { body: "quadruped", kind: "horse", scale: 1.2, skin: "#8a5a32", mane: "#2e1e14" },
  war_horse: { body: "quadruped", kind: "horse", scale: 1.3, skin: "#3a3236", mane: "#1a1418", cloth: "#7a2a2a", bulk: 1.1 },
  draft_horse: { body: "quadruped", kind: "horse", scale: 1.35, skin: "#b08a5a", mane: "#e8dcc0", bulk: 1.3 },
  wild_horse: { body: "quadruped", kind: "horse", scale: 1.15, skin: "#c8a070", mane: "#5a3a22" },
  mule: { body: "quadruped", kind: "horse", scale: 1.05, skin: "#7a6a5a", mane: "#3a3028", ears: "long" },
  pegasus: { body: "quadruped", kind: "horse", scale: 1.2, skin: "#f0f0f4", mane: "#d8dce8", wings: "bird", cloth: "#f4f4f8" },
  unicorn: { body: "quadruped", kind: "horse", scale: 1.15, skin: "#f4f2f8", mane: "#d8c8f0", horns: "#f0d070" },
  hippogriff: { body: "quadruped", kind: "hippogriff", scale: 1.2, skin: "#a87a4a", mane: "#5a3a22", pattern: "#e8dcc0", wings: "bird", cloth: "#8a6a4a", eyes: "#ffb04a" },
  griffon: { body: "quadruped", kind: "griffon", scale: 1.3, skin: "#c89a4a", pattern: "#f0ead8", wings: "bird", cloth: "#8a6a3a", eyes: "#ffb04a" },
  centaur: { body: "quadruped", kind: "centaur", scale: 1.3, skin: "#8a5a32", mane: "#3a2416", torso: HUMAN, hair: "#3a2416", beard: "#3a2416", weapon: "bow" },
  camel: { body: "quadruped", kind: "camel", scale: 1.25, skin: "#c8a46a" },
  small_herd_animal: { body: "quadruped", kind: "deer", scale: 0.8, skin: "#b0834e", horns: "#d8c8a8", pattern: "#f0e6d0" },
  medium_herd_animal: { body: "quadruped", kind: "deer", scale: 1.05, skin: "#8a5a32", horns: "#d8c8a8" },
  large_herd_animal: { body: "quadruped", kind: "bull", scale: 1.3, skin: "#5a3a22", horns: "#e8dcc0" },
  // Heavy beasts and dinosaurs.
  elephant: { body: "quadruped", kind: "elephant", scale: 2, skin: "#8a8a90", horns: "#f4eedc" },
  mastodon: { body: "quadruped", kind: "elephant", scale: 2.2, skin: "#6a4a32", horns: "#f4eedc", mane: "#4a3020" },
  normal_rhinoceros: { body: "quadruped", kind: "rhino", scale: 1.5, skin: "#8a8680", horns: "#d8d0c0" },
  woolly_rhinoceros: { body: "quadruped", kind: "rhino", scale: 1.7, skin: "#6a4a2e", mane: "#4a3020", horns: "#d8d0c0" },
  titanothere: { body: "quadruped", kind: "titanothere", scale: 2.2, skin: "#7a6a5a", horns: "#a89a80" },
  boar: { body: "quadruped", kind: "boar", scale: 0.8, skin: "#5a4a3a", horns: "#f4eedc" },
  devil_swine: { body: "quadruped", kind: "boar", scale: 1.1, skin: "#6a3a3a", horns: "#f4eedc", eyes: "#ff3a3a" },
  triceratops: { body: "quadruped", kind: "triceratops", scale: 2.4, skin: "#6a7a4a", pattern: "#c8a070", horns: "#e8dcc0" },
  stegosaurus: { body: "quadruped", kind: "stegosaurus", scale: 2.3, skin: "#5a7a5a", pattern: "#c86a3a", horns: "#e8dcc0" },
  tyrannosaurus_rex: { body: "biped", kind: "rex", scale: 2.6, skin: "#6a5a3a", pattern: "#a88a4a" },
  black_bear: { body: "quadruped", kind: "bear", scale: 1, skin: "#2e2a2e", eyes: "#ffb04a" },
  grizzly_bear: { body: "quadruped", kind: "bear", scale: 1.25, skin: "#8a6a4a", eyes: "#ffb04a" },
  polar_bear: { body: "quadruped", kind: "bear", scale: 1.35, skin: "#ece8e0", eyes: "#2a2230" },
  // Great cats and the beasts made of them.
  tiger: { body: "quadruped", kind: "cat", scale: 1.1, skin: "#d8883a", pattern: "#2a1a12", eyes: "#9be37d" },
  panther: { body: "quadruped", kind: "cat", scale: 0.95, skin: "#26222a", eyes: "#ffd166" },
  sabre_toothed_tiger: { body: "quadruped", kind: "cat", scale: 1.25, skin: "#c89a5e", pattern: "#6a4a2a", tusks: true, eyes: "#ffd166" },
  chimera: { body: "quadruped", kind: "chimera", scale: 1.4, skin: "#c8a060", mane: "#8a5a2a", wings: "bat", horns: "#d8d0c0", tail: "#4a7a3a", breath: "#ff7a2a", eyes: "#ffd166" },
  manticore: { body: "quadruped", kind: "manticore", scale: 1.4, skin: "#b8784a", mane: "#6a3a22", wings: "bat", tail: "#8a5a3a", eyes: "#ffd166" },
  // Reptiles.
  normal_crocodile: { body: "lizard", kind: "croc", scale: 1, skin: "#5a6a3a", eyes: "#ffd166" },
  large_crocodile: { body: "lizard", kind: "croc", scale: 1.4, skin: "#4a5a32", eyes: "#ffd166" },
  giant_crocodile: { body: "lizard", kind: "croc", scale: 2, skin: "#3e4a2a", eyes: "#ff8a4a" },
  horned_chameleon: { body: "lizard", kind: "chameleon", scale: 1, skin: "#6aa04a", pattern: "#d8c040", horns: "#e8dcc0", eyes: "#ffd166" },
  frost_salamander: { body: "lizard", kind: "salamander", scale: 1.2, skin: "#8ab0d8", pattern: "#e6f6ff", eyes: "#5ab0ff" },
  giant_rattler: { body: "serpent", kind: "rattler", scale: 0.9, skin: "#b0905a", pattern: "#5a4028", eyes: "#ffd166" },
  rock_python: { body: "serpent", kind: "python", scale: 1.1, skin: "#8a7a4a", pattern: "#4a3a22", eyes: "#ffd166" },
  sea_serpent_lesser: { body: "serpent", kind: "sea", scale: 1.6, skin: "#3a6a7a", pattern: "#9ad0c0", crest: "#c84a3a", eyes: "#ffd166" },
  // Birds and flying reptiles.
  normal_hawk: { body: "flyer", kind: "bird", scale: 0.35, skin: "#8a5a32", pattern: "#f0e6d0" },
  giant_hawk: { body: "flyer", kind: "bird", scale: 0.8, skin: "#7a4a2a", pattern: "#e8dcc0" },
  small_roc: { body: "flyer", kind: "bird", scale: 1.4, skin: "#6a4a2e", pattern: "#d8c8a8" },
  large_roc: { body: "flyer", kind: "bird", scale: 2, skin: "#5a3e26", pattern: "#c8b090" },
  giant_roc: { body: "flyer", kind: "bird", scale: 2.6, skin: "#4a3220", pattern: "#e8d8b0" },
  pteranodon: { body: "flyer", kind: "ptero", scale: 1.3, skin: "#a87a5a", crest: "#c84a3a", eyes: "#ffd166" },
  pterodactyl: { body: "flyer", kind: "ptero", scale: 0.7, skin: "#8a7a6a", crest: "#a88a4a", eyes: "#ffd166" },
  giant_vampire_bat: { body: "flyer", kind: "bat", scale: 0.7, skin: "#3a2a30", eyes: "#ff3a3a" },
  // Dragons.
  black_dragon: { body: "dragon", scale: 1.8, skin: "#2e2a32", pattern: "#5a6a3a", horns: "#c8c0a8", breath: "#9bdc4a", eyes: "#9bdc4a" },
  blue_dragon: { body: "dragon", kind: "lightning", scale: 2, skin: "#3a6ac8", pattern: "#9cc8f0", horns: "#e8e0d0", breath: "#e6f4ff", eyes: "#ffe28a" },
  green_dragon: { body: "dragon", scale: 1.9, skin: "#3a8a4a", pattern: "#c8d060", horns: "#e0d8b0", breath: "#b8e070", eyes: "#ffd166" },
  red_dragon: { body: "dragon", scale: 2.2, skin: "#b8322a", pattern: "#e8a040", horns: "#2a1a14", breath: "#ff7a2a", eyes: "#ffd166" },
  gold_dragon: { body: "dragon", kind: "gold", scale: 2.4, skin: "#e0b040", pattern: "#fff0a0", horns: "#a87a20", breath: "#ffb04a", eyes: "#ff6b4a" },
  sea_dragon: { body: "dragon", kind: "sea", scale: 2, skin: "#2a7a7a", pattern: "#8ad0c0", horns: "#e0e0d0", breath: "#9be37d", eyes: "#ffd166" },
  wyvern: { body: "dragon", kind: "wyvern", scale: 1.8, skin: "#6a5a3a", pattern: "#a88a5a", horns: "#d8d0b8", eyes: "#ff6b4a" },
  dragon_turtle: { body: "dragon", kind: "turtle", scale: 3, skin: "#4a7a5a", pattern: "#7a6a3a", horns: "#d8d0b8", breath: "#e8f4ff", eyes: "#ffd166" },
  // The sea and the rivers.
  bull_shark: { body: "fish", kind: "shark", scale: 1, skin: "#7a8494" },
  mako_shark: { body: "fish", kind: "shark", scale: 1.2, skin: "#4a6a9a" },
  great_white_shark: { body: "fish", kind: "shark", scale: 1.8, skin: "#8a93a6" },
  killer_whale: { body: "fish", kind: "orca", scale: 2.2, skin: "#1e1e26", pattern: "#f4f4f8" },
  sperm_whale: { body: "fish", kind: "sperm", scale: 3, skin: "#5a5a66" },
  narwhal: { body: "fish", kind: "narwhal", scale: 1.5, skin: "#9aa0aa", pattern: "#5a6070", horns: "#f4eedc" },
  giant_bass: { body: "fish", kind: "bass", scale: 0.9, skin: "#5a7a3a", pattern: "#e8e0b0" },
  giant_catfish: { body: "fish", kind: "catfish", scale: 1.2, skin: "#6a5a4a", pattern: "#c8b8a0" },
  giant_piranha: { body: "fish", kind: "piranha", scale: 0.6, skin: "#8a8a9a", pattern: "#d04a3a", eyes: "#ff3a3a" },
  giant_rockfish: { body: "fish", kind: "rockfish", scale: 0.8, skin: "#b0583a", pattern: "#e8a070" },
  giant_sturgeon: { body: "fish", kind: "sturgeon", scale: 1.6, skin: "#6a7078", pattern: "#c8c8c0" },
  octopus_giant: { body: "cephalopod", kind: "octopus", scale: 1.6, skin: "#b0584a", eyes: "#ffd166" },
  squid_giant: { body: "cephalopod", kind: "squid", scale: 1.8, skin: "#d0887a", eyes: "#2a2230" },
  crab_giant: { body: "spider", kind: "pincer", scale: 1, skin: "#c0502a", pattern: "#e88a5a", eyes: "#2a2230" },
  freshwater_termite: { body: "insect", kind: "termite", scale: 0.6, skin: "#c8b08a", pattern: "#6a4a2a" },
  saltwater_termite: { body: "insect", kind: "termite", scale: 0.65, skin: "#b8c0a0", pattern: "#4a5a3a" },
  swamp_termite: { body: "insect", kind: "termite", scale: 0.6, skin: "#8a7a4a", pattern: "#3a3020" },
  purple_worm: { body: "worm", kind: "purple", scale: 3, skin: "#7a4a9a", pattern: "#c89ad8" },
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

/** Eye colours for faces whose eyes don't glow: people's, then beasts'. Picked by the spec's colours. */
const HUMAN_IRIS = ["#4f74a8", "#5d8a4c", "#7a5232", "#56506a", "#6c96a8", "#8a6a3a"];
const BEAST_IRIS = ["#8a5a2a", "#9a7a32", "#6a4a2a", "#a0682a"];

/** A catchlight: the light's glint on a wet eye, up and to the left of where it looks. */
function catchlight(x: number, y: number, r: number): string {
  return `<circle cx="${f1(x - r * 0.32)}" cy="${f1(y - r * 0.34)}" r="${f1(Math.max(0.25, r * 0.28))}" fill="#fff" opacity="0.9"/>`;
}

/**
 * A pair of eyes, `gap` either side of x, each of radius r. Glowing eyes burn: a halo, a hot pale
 * core and a slit. A person's (`human`) have whites, an iris, a pupil and a lid; a beast's are an
 * iris round a pupil. All catch the light.
 */
function eyesAt(x: number, y: number, gap: number, r: number, c: Hex, glow = true, human = false): string {
  const one = (ex: number): string => {
    if (glow)
      return `<circle cx="${f1(ex)}" cy="${f1(y)}" r="${f1(r * 2.4)}" fill="${c}" opacity="0.25"/><circle cx="${f1(ex)}" cy="${f1(y)}" r="${f1(r)}" fill="${c}"/><circle cx="${f1(ex)}" cy="${f1(y)}" r="${f1(r * 0.55)}" fill="${mix(c, "#fff8e0", 0.6)}"/><ellipse cx="${f1(ex)}" cy="${f1(y)}" rx="${f1(r * 0.2)}" ry="${f1(r * 0.68)}" fill="#1e1a22" opacity="0.75"/>${catchlight(ex, y, r)}`;
    if (human)
      return `<ellipse cx="${f1(ex)}" cy="${f1(y)}" rx="${f1(r * 1.45)}" ry="${f1(r * 1.05)}" fill="#f3eee6"/><circle cx="${f1(ex)}" cy="${f1(y + r * 0.05)}" r="${f1(r * 0.85)}" fill="${c}"/><circle cx="${f1(ex)}" cy="${f1(y + r * 0.05)}" r="${f1(r * 0.42)}" fill="#16121c"/>${catchlight(ex, y, r)}<path d="M${pt(ex - r * 1.5, y - r * 0.1)} Q${pt(ex, y - r * 1.75)} ${pt(ex + r * 1.5, y - r * 0.1)}" stroke="#2a2230" stroke-width="${f1(Math.max(0.4, r * 0.26))}" fill="none" stroke-linecap="round"/>`;
    return `<circle cx="${f1(ex)}" cy="${f1(y)}" r="${f1(r)}" fill="${shade(c, -0.55)}"/><circle cx="${f1(ex)}" cy="${f1(y)}" r="${f1(r * 0.78)}" fill="${c}"/><circle cx="${f1(ex)}" cy="${f1(y)}" r="${f1(r * 0.45)}" fill="#120e14"/>${catchlight(ex, y, r)}`;
  };
  return gap ? one(x - gap) + one(x + gap) : one(x);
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
  const glowEyes = !!s.eyes;
  const people = !s.head || s.head === "human" || s.head === "hag" || s.head === "fey" || s.head === "troll";
  const palette = people ? HUMAN_IRIS : BEAST_IRIS;
  const eye = s.eyes ?? palette[hash(`${s.skin}${s.cloth ?? ""}${s.hair ?? ""}`) % palette.length]!;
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
  const cut = s.playerStyle && s.hair ? locks(s.playerStyle, s.hair, c.g(s.hair,"hair"), s.scale < .75, cx, cy, r, r) : null;
  if (cut) back += cut.back;
  else if (s.hair && s.head !== "hag" && s.head !== "bull") back += `<ellipse cx="${f1(cx)}" cy="${f1(cy + r * 0.05)}" rx="${f1(r * 1.08)}" ry="${f1(r * 1.1)}" fill="${s.hair}"/>`;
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
      out += `<ellipse cx="${f1(cx - r * 0.48)}" cy="${f1(cy - r * 0.3)}" rx="${f1(r * 0.2)}" ry="${f1(r * 0.13)}" fill="${eye}"/><ellipse cx="${f1(cx + r * 0.48)}" cy="${f1(cy - r * 0.3)}" rx="${f1(r * 0.2)}" ry="${f1(r * 0.13)}" fill="${eye}"/><path d="M${f1(cx - r * 0.48)} ${f1(cy - r * 0.42)} L${f1(cx - r * 0.48)} ${f1(cy - r * 0.18)} M${f1(cx + r * 0.48)} ${f1(cy - r * 0.42)} L${f1(cx + r * 0.48)} ${f1(cy - r * 0.18)}" stroke="#1e1a22" stroke-width="0.9"/>${catchlight(cx - r * 0.48, cy - r * 0.3, r * 0.15)}${catchlight(cx + r * 0.48, cy - r * 0.3, r * 0.15)}`;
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
        out += `<circle cx="${f1(cx + d * r * 0.42)}" cy="${f1(cy - r * 0.08)}" r="${f1(r * 0.27)}" fill="${eye}"/><circle cx="${f1(cx + d * r * 0.42)}" cy="${f1(cy - r * 0.08)}" r="${f1(r * 0.13)}" fill="#1e1a22"/>${catchlight(cx + d * r * 0.42, cy - r * 0.08, r * 0.27)}`;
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
      for (const d of [-1, 1]) out += `<ellipse cx="${f1(cx + d * r * 0.38)}" cy="${f1(cy - r * 0.14)}" rx="${f1(r * 0.19)}" ry="${f1(r * 0.14)}" fill="${eye}"/><path d="M${pt(cx + d * r * 0.38, cy - r * 0.27)} L${pt(cx + d * r * 0.38, cy - r * 0.01)}" stroke="#1e1a22" stroke-width="${f1(r * 0.07)}"/>${catchlight(cx + d * r * 0.38, cy - r * 0.14, r * 0.15)}`;
      break;
    }
    case "troll": {
      // A long face with a drooping nose, warts and a wide mouth.
      out += `<ellipse cx="${f1(cx)}" cy="${f1(cy + r * 0.1)}" rx="${f1(r * 0.84)}" ry="${f1(r * 1.12)}" fill="${fill}" stroke="${ol}" stroke-width="1.1"/>`;
      out += eyesAt(cx, cy - r * 0.28, r * 0.34, r * (glowEyes ? 0.12 : 0.115), eye, glowEyes, true);
      out += `<path d="M${pt(cx - r * 0.4, cy + r * 0.86)} Q${pt(cx, cy + r * 1.02)} ${pt(cx + r * 0.4, cy + r * 0.86)}" stroke="${ol}" stroke-width="1" fill="none"/><path d="M${pt(cx - r * 0.3, cy + r * 0.9)} l${f1(r * 0.06)} ${f1(-r * 0.22)} l${f1(r * 0.08)} ${f1(r * 0.24)} M${pt(cx + r * 0.16, cy + r * 0.94)} l${f1(r * 0.06)} ${f1(-r * 0.22)} l${f1(r * 0.08)} ${f1(r * 0.22)}" fill="#f0ead0"/>`;
      out += `<path d="M${pt(cx - r * 0.14, cy - r * 0.18)} Q${pt(cx - r * 0.08, cy + r * 0.7)} ${pt(cx + r * 0.02, cy + r * 0.78)} Q${pt(cx + r * 0.38, cy + r * 0.72)} ${pt(cx + r * 0.14, cy - r * 0.18)} Z" fill="${shade(skin, 0.1)}" stroke="${ol}" stroke-width="0.9" stroke-linejoin="round"/>`;
      out += `<circle cx="${f1(cx - r * 0.5)}" cy="${f1(cy + r * 0.3)}" r="${f1(r * 0.08)}" fill="${shade(skin, -0.3)}"/><circle cx="${f1(cx + r * 0.55)}" cy="${f1(cy + r * 0.45)}" r="${f1(r * 0.07)}" fill="${shade(skin, -0.3)}"/>`;
      break;
    }
    case "cyclops": {
      out += `<ellipse cx="${f1(cx)}" cy="${f1(cy)}" rx="${f1(r * 0.92)}" ry="${f1(r)}" fill="${fill}" stroke="${ol}" stroke-width="1.1"/>`;
      out += `<path d="M${pt(cx - r * 0.6, cy - r * 0.42)} Q${pt(cx, cy - r * 0.72)} ${pt(cx + r * 0.6, cy - r * 0.42)}" stroke="${ol}" stroke-width="${f1(r * 0.16)}" fill="none" stroke-linecap="round"/>`;
      out += `<ellipse cx="${f1(cx)}" cy="${f1(cy - r * 0.12)}" rx="${f1(r * 0.36)}" ry="${f1(r * 0.28)}" fill="#f4eedc" stroke="${ol}" stroke-width="0.8"/><circle cx="${f1(cx)}" cy="${f1(cy - r * 0.12)}" r="${f1(r * 0.16)}" fill="${s.eyes ?? "#3a6a8a"}"/><circle cx="${f1(cx)}" cy="${f1(cy - r * 0.12)}" r="${f1(r * 0.07)}" fill="#1e1a22"/>${catchlight(cx, cy - r * 0.12, r * 0.16)}<path d="M${pt(cx - r * 0.38, cy - r * 0.1)} Q${pt(cx, cy - r * 0.5)} ${pt(cx + r * 0.38, cy - r * 0.1)}" stroke="${ol}" stroke-width="1" fill="none" stroke-linecap="round"/>`;
      out += `<path d="M${pt(cx - r * 0.1, cy + r * 0.1)} L${pt(cx + r * 0.05, cy + r * 0.35)} L${pt(cx - r * 0.12, cy + r * 0.32)}" stroke="${ol}" stroke-width="0.9" fill="none"/><path d="M${pt(cx - r * 0.38, cy + r * 0.6)} Q${pt(cx, cy + r * 0.48)} ${pt(cx + r * 0.38, cy + r * 0.6)}" stroke="${ol}" stroke-width="1" fill="none"/>`;
      break;
    }
    case "treant": {
      // Branches spreading from the crown, heavy with leaves; a face in the bark.
      const leaf = s.hair ?? "#4a7a2a";
      for (const [dx, dy] of [[-1.6, -1.8], [-0.6, -2.4], [0.5, -2.5], [1.5, -1.9]] as const) back += `<path d="M${pt(cx + dx * r * 0.3, cy - r * 0.6)} L${pt(cx + dx * r, cy + dy * r)}" stroke="${ol}" stroke-width="${f1(r * 0.28)}" stroke-linecap="round"/>`;
      for (const [dx, dy, rr] of [[-1.7, -2.0, 0.75], [-0.7, -2.6, 0.85], [0.5, -2.7, 0.8], [1.6, -2.1, 0.75], [-1.1, -1.4, 0.6], [1.1, -1.5, 0.6], [0, -1.9, 0.7]] as const) back += `<circle cx="${f1(cx + dx * r)}" cy="${f1(cy + dy * r)}" r="${f1(rr * r)}" fill="${c.g(leaf, "leaf")}" stroke="${line(leaf)}" stroke-width="0.8"/>`;
      out += `<path d="M${pt(cx - r * 0.85, cy - r * 0.9)} L${pt(cx + r * 0.85, cy - r * 0.9)} L${pt(cx + r * 0.75, cy + r * 1.1)} L${pt(cx - r * 0.75, cy + r * 1.1)} Z" fill="${fill}" stroke="${ol}" stroke-width="1.1" stroke-linejoin="round"/>`;
      for (const dx of [-0.5, -0.15, 0.25, 0.6]) out += `<path d="M${pt(cx + dx * r, cy - r * 0.85)} q${f1(r * 0.1)} ${f1(r * 0.9)} 0 ${f1(r * 1.9)}" stroke="${shade(skin, -0.35)}" stroke-width="0.8" fill="none"/>`;
      out += `<ellipse cx="${f1(cx - r * 0.35)}" cy="${f1(cy - r * 0.2)}" rx="${f1(r * 0.2)}" ry="${f1(r * 0.14)}" fill="#1e1a14"/><ellipse cx="${f1(cx + r * 0.35)}" cy="${f1(cy - r * 0.2)}" rx="${f1(r * 0.2)}" ry="${f1(r * 0.14)}" fill="#1e1a14"/>`;
      out += eyesAt(cx, cy - r * 0.2, r * 0.35, r * 0.07, eye, glowEyes);
      out += `<path d="M${pt(cx - r * 0.35, cy + r * 0.55)} Q${pt(cx, cy + r * 0.75)} ${pt(cx + r * 0.35, cy + r * 0.55)} Q${pt(cx, cy + r * 0.62)} ${pt(cx - r * 0.35, cy + r * 0.55)} Z" fill="#1e1a14"/>`;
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
      out += `<g transform="translate(${cx} ${cy}) scale(${r*narrow} ${r})">
        <path d="M-.93 -.12Q-.91 -1 0 -1Q.9 -.96 .93 -.1L.77 .51L.26 .96H-.25L-.74 .52Z" fill="${fill}" stroke="${ol}" stroke-width=".12"/>
        <path d="M.35 -.87Q1 -.19 .18 .92Q.88 .56 .89 -.1Q.86 -.68 .35 -.87Z" opacity=".3" fill="#311727"/>
        <path d="M-.68 -.27Q-.53 -.47 -.13 -.38L-.13 -.29Q-.46 -.36 -.68 -.27M.68 -.27Q.53 -.47 .13 -.38L.13 -.29Q.46 -.36 .68 -.27" fill="#1a1721"/>
      </g>`;
      out += eyesAt(cx, cy - r * 0.08, r * 0.34, r * (s.eyes ? 0.13 : 0.115), eye, glowEyes, true);
      if (s.head === "hag") out += `<path d="M${f1(cx)} ${f1(cy)} L${f1(cx + r * 0.1)} ${f1(cy + r * 0.4)} L${f1(cx - r * 0.08)} ${f1(cy + r * 0.35)}" stroke="${ol}" stroke-width="0.9" fill="none" stroke-linejoin="round"/>`;
      out += `<path d="M${f1(cx - r * 0.28)} ${f1(cy + r * 0.52)} Q${f1(cx)} ${f1(cy + r * (s.tusks || s.eyes ? 0.48 : 0.64))} ${f1(cx + r * 0.28)} ${f1(cy + r * 0.52)}" stroke="${ol}" stroke-width="0.9" fill="none" stroke-linecap="round"/>`;
    }
  }
  if (s.tusks) out += `<path d="M${f1(cx - r * 0.3)} ${f1(cy + r * 0.55)} L${f1(cx - r * 0.36)} ${f1(cy + r * 0.2)} L${f1(cx - r * 0.18)} ${f1(cy + r * 0.52)} Z M${f1(cx + r * 0.3)} ${f1(cy + r * 0.55)} L${f1(cx + r * 0.36)} ${f1(cy + r * 0.2)} L${f1(cx + r * 0.18)} ${f1(cy + r * 0.52)} Z" fill="#f4eedc"/>`;
  if (s.beard) out += `<path d="M${f1(cx - r * 0.8)} ${f1(cy + r * 0.1)} Q${f1(cx - r * 0.9)} ${f1(cy + r * 1.7)} ${f1(cx)} ${f1(cy + r * 2)} Q${f1(cx + r * 0.9)} ${f1(cy + r * 1.7)} ${f1(cx + r * 0.8)} ${f1(cy + r * 0.1)} Q${f1(cx)} ${f1(cy + r * 0.85)} ${f1(cx - r * 0.8)} ${f1(cy + r * 0.1)} Z" fill="${c.g(s.beard, "beard")}" stroke="${line(s.beard)}" stroke-width="0.8"/>`;
  if (cut) out += cut.front;
  else if (s.hair && !s.helm && !s.hood && s.head !== "hag" && s.head !== "bull") out += `<path d="M${f1(cx - r * 0.92)} ${f1(cy - r * 0.05)} Q${f1(cx - r)} ${f1(cy - r * 1.15)} ${f1(cx)} ${f1(cy - r * 1.08)} Q${f1(cx + r)} ${f1(cy - r * 1.15)} ${f1(cx + r * 0.92)} ${f1(cy - r * 0.05)} Q${f1(cx + r * 0.4)} ${f1(cy - r * 0.7)} ${f1(cx - r * 0.92)} ${f1(cy - r * 0.05)} Z" fill="${c.g(s.hair, "hair")}"/>`;
  if (s.helm) out += `<path d="M${f1(cx - r * 0.98)} ${f1(cy - r * (s.playerStyle ? .48 : .05))} Q${f1(cx - r)} ${f1(cy - r * 1.2)} ${f1(cx)} ${f1(cy - r * 1.18)} Q${f1(cx + r)} ${f1(cy - r * 1.2)} ${f1(cx + r * 0.98)} ${f1(cy - r * (s.playerStyle ? .48 : .05))} Z" fill="${c.g(s.helm, "helm")}" stroke="${line(s.helm)}" stroke-width="1"/><path d="M${f1(cx)} ${f1(cy - r * (s.playerStyle ? .5 : .1))} L${f1(cx)} ${f1(cy + r * 0.38)}" stroke="${s.helm}" stroke-width="${f1(r * 0.18)}" stroke-linecap="round"/>`;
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
  const headR = s.hunch ? 10.5 : 9.7;
  const headY = 18 + drop;
  const sh = 16 * bulk;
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
  const gown = garb === "robe" || garb === "dress" || garb === "shroud" || garb === "fishtail" || garb === "whirl";
  if (garb === "cloak") {
    // A long cape behind, its high collar standing up around the neck; red inside.
    out += `<path d="M${pt(cx - sh - 4, shoulderY - 10)} L${pt(cx - sh + 2, shoulderY + 2)} L${pt(cx - sh - 10, 92)} Q${pt(cx, 97)} ${pt(cx + sh + 10, 92)} L${pt(cx + sh - 2, shoulderY + 2)} L${pt(cx + sh + 4, shoulderY - 10)} Q${pt(cx, shoulderY - 2)} ${pt(cx - sh - 4, shoulderY - 10)} Z" fill="${c.g(cloth, "cape")}" stroke="${line(cloth)}" stroke-width="1.1" stroke-linejoin="round"/>`;
    out += `<path d="M${pt(cx - sh + 2, shoulderY + 2)} L${pt(cx - sh - 8, 90)} L${pt(cx - sh - 3, 90)} Z M${pt(cx + sh - 2, shoulderY + 2)} L${pt(cx + sh + 8, 90)} L${pt(cx + sh + 3, 90)} Z" fill="#7a1a2a"/>`;
  }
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
    out += capsule(cx - 5.5 * bulk, hipY - 2, cx - 10 * bulk, 92, legW, c.g(legC, "leg"), line(legC));
    out += capsule(cx + 5.5 * bulk, hipY - 2, cx + 10 * bulk, 92, legW, c.g(legC, "leg"), line(legC));
    const boot = garb === "none" || garb === "loin" || garb === "rags" || garb === "fur" || garb === "wraps" ? skin : "#4a3020";
    out += `<ellipse cx="${f1(cx - 11 * bulk)}" cy="94" rx="${f1(5.5 * bulk)}" ry="3" fill="${boot}" stroke="${line(boot)}" stroke-width="1"/><ellipse cx="${f1(cx + 11 * bulk)}" cy="94" rx="${f1(5.5 * bulk)}" ry="3" fill="${boot}" stroke="${line(boot)}" stroke-width="1"/>`;
  }

  // Torso, then garb over it.
  const torso = `M${f1(cx - sh)} ${f1(shoulderY + 2)} Q${f1(cx)} ${f1(shoulderY - 4)} ${f1(cx + sh)} ${f1(shoulderY + 2)} L${f1(cx + hip)} ${f1(hipY)} Q${f1(cx)} ${f1(hipY + 4)} ${f1(cx - hip)} ${f1(hipY)} Z`;
  const torsoC = garb === "none" || garb === "loin" || garb === "rags" || garb === "wraps" ? skin : garb === "mail" || garb === "plate" ? metal : garb === "cloak" ? shade(cloth, 0.25) : cloth;
  if (garb === "wraps") out += wrapLines(cx - 6 * bulk, hipY, cx - 7 * bulk, 90, legW * 0.5) + wrapLines(cx + 6 * bulk, hipY, cx + 7 * bulk, 90, legW * 0.5);
  if (garb === "fishtail") {
    // From the waist down a fish's tail, curling to a fin on the floor.
    const tc = s.tail ?? cloth;
    out += `<path d="M${pt(cx - hip, hipY - 4)} Q${pt(cx - hip - 4, 84)} ${pt(cx + 6, 90)} Q${pt(cx + 22, 92)} ${pt(cx + 26, 84)} L${pt(cx + 18, 84)} Q${pt(cx + 6, 84)} ${pt(cx + hip, hipY - 4)} Z" fill="${c.g(tc, "tail")}" stroke="${line(tc)}" stroke-width="1.1" stroke-linejoin="round"/>`;
    out += `<path d="M${pt(cx + 24, 85)} L${pt(cx + 36, 74)} L${pt(cx + 32, 88)} L${pt(cx + 40, 96)} L${pt(cx + 24, 90)} Z" fill="${c.g(shade(tc, 0.15), "fin")}" stroke="${line(tc)}" stroke-width="1" stroke-linejoin="round"/>`;
    for (let y = hipY + 2; y < 86; y += 5) out += `<path d="M${pt(cx - hip + 2, y)} q4 3 8 0 q4 3 8 0" stroke="${shade(tc, 0.3)}" stroke-width="0.8" fill="none" opacity="0.7"/>`;
    out += `<path d="${torso}" fill="${c.g(skin, "torso")}" stroke="${ol}" stroke-width="1.1" stroke-linejoin="round"/>`;
  } else if (garb === "whirl") {
    // A genie: a bare chest and a sash, and below the waist a column of swirling smoke.
    const sc = cloth;
    out += `<path d="M${pt(cx - hip - 4, hipY - 2)} Q${pt(cx - hip - 8, 78)} ${pt(cx - 2, 86)} Q${pt(cx + 8, 92)} ${pt(cx + 2, 97)} Q${pt(cx + 14, 90)} ${pt(cx + 8, 82)} Q${pt(cx + hip + 8, 74)} ${pt(cx + hip + 4, hipY - 2)} Z" fill="${c.g(sc, "smoke")}" stroke="${line(sc)}" stroke-width="1" opacity="0.92"/>`;
    for (const y of [70, 78, 85]) out += `<path d="M${pt(cx - hip + (y - 66) / 2, y)} Q${pt(cx, y + 4)} ${pt(cx + hip - (y - 66) / 2, y - 1)}" stroke="${shade(sc, 0.35)}" stroke-width="1.2" fill="none" opacity="0.8"/>`;
    out += `<path d="${torso}" fill="${c.g(skin, "torso")}" stroke="${ol}" stroke-width="1.1" stroke-linejoin="round"/><path d="M${pt(cx - hip - 1, hipY - 5)} Q${pt(cx, hipY - 1)} ${pt(cx + hip + 1, hipY - 5)}" stroke="#c9a14a" stroke-width="3" fill="none" stroke-linecap="round"/>`;
  } else if (garb === "shroud") {
    // A ghost's tattered robe, trailing off to nothing: no legs, no feet.
    out += `<path d="M${pt(cx - sh, shoulderY + 2)} Q${pt(cx, shoulderY - 4)} ${pt(cx + sh, shoulderY + 2)} L${pt(cx + sh + 8, 82)} L${pt(cx + sh + 2, 77)} L${pt(cx + sh - 2, 90)} L${pt(cx + 6, 79)} L${pt(cx, 93)} L${pt(cx - 6, 79)} L${pt(cx - sh + 2, 90)} L${pt(cx - sh - 2, 77)} L${pt(cx - sh - 8, 82)} Z" fill="${c.g(cloth, "cloth")}" stroke="${line(cloth)}" stroke-width="1.1" stroke-linejoin="round"/>`;
    out += `<path d="M${pt(cx - sh + 4, shoulderY + 8)} Q${pt(cx - 4, 60)} ${pt(cx - 8, 80)} M${pt(cx + sh - 4, shoulderY + 8)} Q${pt(cx + 4, 60)} ${pt(cx + 8, 80)}" stroke="${shade(cloth, -0.3)}" stroke-width="1" fill="none" opacity="0.7"/>`;
  } else if (garb === "robe" || garb === "dress") {
    out += `<path d="M${f1(cx - sh)} ${f1(shoulderY + 2)} Q${f1(cx)} ${f1(shoulderY - 4)} ${f1(cx + sh)} ${f1(shoulderY + 2)} L${f1(cx + sh + 6)} 94 Q${f1(cx)} 98 ${f1(cx - sh - 6)} 94 Z" fill="${c.g(cloth, "cloth")}" stroke="${line(cloth)}" stroke-width="1.1" stroke-linejoin="round"/>`;
    out += `<path d="M${f1(cx)} ${f1(shoulderY + 2)} L${f1(cx)} 94" stroke="${shade(cloth, -0.25)}" stroke-width="1"/><path d="M${f1(cx - hip)} ${f1(hipY - 6)} Q${f1(cx)} ${f1(hipY - 2)} ${f1(cx + hip)} ${f1(hipY - 6)}" stroke="#c9a14a" stroke-width="2.2" fill="none"/>`;
    // Folds falling from the belt, lit on one edge, and a trimmed hem.
    out += `<path d="M${pt(cx - hip * 0.55, hipY - 3)} Q${pt(cx - hip * 0.8, hipY + 14)} ${pt(cx - sh - 1, 93)} M${pt(cx + hip * 0.55, hipY - 3)} Q${pt(cx + hip * 0.8, hipY + 14)} ${pt(cx + sh + 1, 93)} M${pt(cx - hip * 0.2, hipY)} Q${pt(cx - hip * 0.3, hipY + 16)} ${pt(cx - hip * 0.45, 94)}" stroke="${shade(cloth, -0.35)}" stroke-width="0.9" fill="none" opacity="0.7"/><path d="M${pt(cx + hip * 0.2, hipY)} Q${pt(cx + hip * 0.3, hipY + 16)} ${pt(cx + hip * 0.45, 94)}" stroke="${mix(cloth, "#fff0d4", 0.4)}" stroke-width="0.8" fill="none" opacity="0.6"/><path d="M${pt(cx - sh - 5.4, 92.4)} Q${pt(cx, 96.4)} ${pt(cx + sh + 5.4, 92.4)}" stroke="#c9a14a" stroke-width="1.4" fill="none" opacity="0.85"/>`;
  } else {
    out += `<path d="${torso}" fill="${c.g(torsoC, "torso")}" stroke="${line(torsoC)}" stroke-width="1.1" stroke-linejoin="round"/>`;
    if (garb === "mail") {
      for (let y = shoulderY + 6; y < hipY; y += 4) out += `<path d="M${f1(cx - sh + 4)} ${f1(y)} Q${f1(cx)} ${f1(y + 2)} ${f1(cx + sh - 4)} ${f1(y)}" stroke="${shade(metal, -0.3)}" stroke-width="0.7" fill="none" stroke-dasharray="1.4 1.4"/>`;
      out += `<path d="M${f1(cx - hip - 2)} ${f1(hipY - 3)} L${f1(cx + hip + 2)} ${f1(hipY - 3)} L${f1(cx + hip + 4)} ${f1(hipY + 9)} L${f1(cx - hip - 4)} ${f1(hipY + 9)} Z" fill="${c.g(metal, "torso")}" stroke="${line(metal)}" stroke-width="1"/>`;
    }
    if (garb === "plate") {
      for (let i = 1; i <= 3; i++) {
        const y = hipY - 2 - i * 4.2;
        out += `<path d="M${pt(cx - hip, y)} Q${pt(cx, y + 2)} ${pt(cx + hip, y)}" stroke="${shade(metal, -0.35)}" stroke-width="0.8" fill="none"/>`;
      }
      out += [-1, 1].map((d) => `<circle cx="${f1(cx + d * (sh - 3))}" cy="${f1(shoulderY + 9)}" r="0.9" fill="${shade(metal, 0.45)}" stroke="${shade(metal, -0.4)}" stroke-width="0.4"/>`).join("");
    }
    if (garb === "plate") out += `<path d="M${f1(cx - sh * 0.5)} ${f1(shoulderY + 6)} Q${f1(cx)} ${f1(shoulderY + 22)} ${f1(cx - 2)} ${f1(hipY - 6)}" stroke="${shade(metal, 0.5)}" stroke-width="2" fill="none" stroke-linecap="round"/><circle cx="${f1(cx - sh)}" cy="${f1(shoulderY + 3)}" r="${f1(6 * bulk)}" fill="${c.g(metal, "torso")}" stroke="${line(metal)}" stroke-width="1"/><circle cx="${f1(cx + sh)}" cy="${f1(shoulderY + 3)}" r="${f1(6 * bulk)}" fill="${c.g(metal, "torso")}" stroke="${line(metal)}" stroke-width="1"/>`;
    if (garb === "leather" || garb === "tunic" || garb === "cloak") out += `<path d="M${f1(cx - hip - 2)} ${f1(hipY - 4)} L${f1(cx + hip + 2)} ${f1(hipY - 4)} L${f1(cx + hip + 5)} ${f1(hipY + 9)} Q${f1(cx)} ${f1(hipY + 12)} ${f1(cx - hip - 5)} ${f1(hipY + 9)} Z" fill="${c.g(cloth, "cloth")}" stroke="${line(cloth)}" stroke-width="1"/><path d="M${f1(cx - hip - 1)} ${f1(hipY - 4)} L${f1(cx + hip + 1)} ${f1(hipY - 4)}" stroke="${garb === "leather" ? "#3a2414" : "#c9a14a"}" stroke-width="2.4" stroke-linecap="round"/>`;
    if (garb === "leather") {
      out += `<path d="M${pt(cx, shoulderY + 3)} L${pt(cx, hipY - 5)}" stroke="${shade(cloth, -0.45)}" stroke-width="0.7" stroke-dasharray="1.2 1.2"/>`;
      for (const [u, v] of [[-0.55, 0.3], [0.55, 0.3], [-0.45, 0.62], [0.45, 0.62], [-0.3, 0.9], [0.3, 0.9]] as const) out += `<circle cx="${f1(cx + u * sh)}" cy="${f1(shoulderY + 4 + v * (hipY - shoulderY - 10))}" r="0.9" fill="#c9b07a" stroke="#4a3220" stroke-width="0.4"/>`;
    }
    if (garb === "tunic") out += `<path d="M${pt(cx - 4, shoulderY + 1)} L${pt(cx, shoulderY + 7)} L${pt(cx + 4, shoulderY + 1)}" stroke="${shade(cloth, -0.45)}" stroke-width="1" fill="none" stroke-linejoin="round"/><path d="M${pt(cx - 1.5, shoulderY + 4)} l3 1 M${pt(cx - 1.2, shoulderY + 6)} l2.4 0.8" stroke="#e8dcc0" stroke-width="0.6"/>`;
    if (garb === "fur") out += `<path d="M${f1(cx - sh - 1)} ${f1(shoulderY + 2)} L${f1(cx + sh + 1)} ${f1(shoulderY + 2)} L${f1(cx + hip + 4)} ${f1(hipY + 8)} l-3 -3 l-3 4 l-3 -4 l-3 4 l-3 -4 l-3 4 l-3 -4 l-3 4 l-3 -3 L${f1(cx - hip - 4)} ${f1(hipY + 8)} Z" fill="${c.g(cloth, "cloth")}" stroke="${line(cloth)}" stroke-width="1" stroke-linejoin="round"/>`;
    if (garb === "rags" || garb === "loin") {
      const top = garb === "rags" ? hipY - 10 : hipY - 3;
      out += `<path d="M${f1(cx - hip - 2)} ${f1(top)} L${f1(cx + hip + 2)} ${f1(top)} L${f1(cx + hip + 3)} ${f1(hipY + 8)} l-3 -4 l-3 6 l-4 -5 l-3 6 l-4 -6 l-3 5 L${f1(cx - hip - 3)} ${f1(hipY + 6)} Z" fill="${c.g(cloth, "cloth")}" stroke="${line(cloth)}" stroke-width="1" stroke-linejoin="round"/>`;
    }
    if (garb === "wraps") out += wrapLines(cx, shoulderY + 2, cx, hipY, sh * 0.85);
    if (s.pattern && s.head === "cat") out += `<path d="M${pt(cx - sh + 3, shoulderY + 8)} l6 2 M${pt(cx - sh + 2, shoulderY + 16)} l7 2 M${pt(cx + sh - 3, shoulderY + 8)} l-6 2 M${pt(cx + sh - 2, shoulderY + 16)} l-7 2 M${pt(cx - hip + 2, hipY - 10)} l5 1 M${pt(cx + hip - 2, hipY - 10)} l-5 1" stroke="${s.pattern}" stroke-width="2.2" stroke-linecap="round"/>`;
    if (s.pattern && s.head === "hyena") out += `<circle cx="${f1(cx - 5)}" cy="${f1(shoulderY + 10)}" r="1.6" fill="${s.pattern}"/><circle cx="${f1(cx + 6)}" cy="${f1(shoulderY + 14)}" r="1.4" fill="${s.pattern}"/>`;
  }

  // Clothing follows the torso, so a hunched or broad figure keeps its kit.
  const chest = (art: string) => `<g transform="translate(${cx} ${shoulderY}) scale(${bulk} ${(hipY-shoulderY)/31})">${art}</g>`;
  if (garb === "leather" || garb === "mail") {
    out += chest(`<path d="M-13 2L-9 1L11 25L9 30Z" fill="#694533" stroke="#302027" stroke-width="1.1"/>
      <path d="M-10 3L9 26" stroke="#dca567" stroke-width=".8" stroke-dasharray="2 2"/>
      <path d="M-5 10L-1 7L3 12L-1 15Z" fill="none" stroke="#e4bb6c" stroke-width="1.3"/>`);
  }
  if (s.head === "hyena") {
    out += chest(`<path d="M-13 0L-5 5L6 4L13 0L15 11L10 9L7 15L4 11L0 16L-4 11L-9 14L-11 9L-15 11Z" fill="#392833" stroke="#1e1a22"/>
      <path d="M-11 4L-7 9L-7 5L-1 10L4 6L6 9L11 3" fill="none" stroke="#ba7753" stroke-width="1.6"/>
      <path d="M-3 12L-1 20L1 12L5 10L4 16L8 9Z" fill="#eed6a6"/>`);
  } else if (s.head === "lizard") {
    out += chest(`<path d="M-8 0Q0 6 8 0L5 27H-5Z" fill="#b4b568" opacity=".83"/>
      ${[5,10,15,20].map(y => `<path d="M-6 ${y}q6 5 12 0" stroke="#527047" fill="none"/>`).join("")}
      <path d="M-12 1L-8 6L-5 4L0 8L5 4L8 6L12 1" stroke="#deab55" stroke-width="2" fill="none"/>`);
  } else if (garb === "wraps" && !c.back) {
    out += chest(`<path d="M-12 1Q0 10 12 1L9 10L0 15L-9 10Z" fill="#264958" stroke="#edba57" stroke-width="1.3"/>
      <path d="M-8 6L0 10L8 6" fill="none" stroke="#6ac3ab" stroke-width="2"/>
      <path d="M0 8L4 12L0 18L-4 12Z" fill="#bd492e" stroke="#f8c568"/>`);
  }

  // Arms and hands.
  const armW = 6.2 * bulk;
  const armC = garb === "fishtail" || garb === "whirl" ? skin : garb === "mail" || garb === "plate" ? metal : gown || garb === "tunic" ? cloth : garb === "leather" || garb === "cloak" ? cloth : skin;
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
  if (s.shield) held += `<circle cx="${f1(rx + 1)}" cy="${f1(ry - 4)}" r="${f1(10 * Math.max(1, bulk * 0.9))}" fill="${c.g(s.shield, "shield")}" stroke="${line(s.shield)}" stroke-width="1.3"/><circle cx="${f1(rx + 1)}" cy="${f1(ry - 4)}" r="${f1(6.5 * Math.max(1, bulk * 0.9))}" fill="none" stroke="#c9a14a" stroke-width="1.2" opacity="0.8"/><circle cx="${f1(rx + 1)}" cy="${f1(ry - 4)}" r="2.4" fill="#e3c36a"/>${shieldDetail(rx + 1, ry - 4, 10 * Math.max(1, bulk * 0.9))}`;

  // From the front, what it holds is in front of it; from behind, behind it.
  if (c.back) out = (s.weapon === "bow" ? weaponArt("bow", lx, ly - 8, 1) : "") + held + out;
  else out += held;
  // Neck and head.
  out += capsule(cx, shoulderY - 6, cx, shoulderY + 1, 6 * Math.min(bulk, 1.2), skinFill, ol, 0.9);
  out += headArt(s, c, cx, headY, headR);
  return out;
}

/** A round shield's finish: rivets round the rim, a glint along its lit edge, a shine on the boss. */
function shieldDetail(x: number, y: number, r: number): string {
  let out = `<g transform="translate(${x} ${y}) scale(${r/10})" stroke="#33212b" stroke-width=".4">
    <path d="M0 -6L1 -2L6 0L1 1L0 6L-1 1L-6 0L-1 -2Z" fill="#ecc579"/>
    <circle r="2.4" fill="#a76b42"/><circle cx="-.35" cy="-.4" r="1.9" fill="#e8bc67"/></g>`;
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2 + 0.3;
    out += `<circle cx="${f1(x + Math.cos(a) * r * 0.84)}" cy="${f1(y + Math.sin(a) * r * 0.84)}" r="0.7" fill="#e8e2d0" stroke="#5a5040" stroke-width="0.3"/>`;
  }
  out += `<path d="M${pt(x - r * 0.92, y - r * 0.3)} A${f1(r * 0.97)} ${f1(r * 0.97)} 0 0 1 ${pt(x - r * 0.2, y - r * 0.95)}" stroke="#fff" stroke-width="1" fill="none" opacity="0.5" stroke-linecap="round"/><circle cx="${f1(x - 0.7)}" cy="${f1(y - 0.8)}" r="0.8" fill="#fff8e0" opacity="0.9"/>`;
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
  if (["horse", "deer", "camel", "hippogriff", "griffon", "centaur"].includes(s.kind ?? "")) return hoofed(s, c);
  if (["elephant", "rhino", "titanothere", "boar", "triceratops", "stegosaurus"].includes(s.kind ?? "")) return heavy(s, c);
  const skin = s.skin;
  const ol = line(skin);
  const fill = c.g(skin, "skin");
  const ferret = s.kind === "ferret";
  const rodent = s.kind === "rodent" || ferret;
  const cat = s.kind === "cat" || s.kind === "chimera" || s.kind === "manticore";
  const eye = s.eyes ?? "#ffd166";
  const bodyY = rodent ? 74 : 62;
  const bodyRx = ferret ? 30 : rodent ? 22 : 27;
  const bodyRy = rodent ? 12 : 14;
  let out = "";
  // Tail.
  if (ferret) out += `<path d="M82 ${bodyY - 2} Q98 ${bodyY - 6} 97 ${bodyY + 10}" fill="none" stroke="${ol}" stroke-width="8" stroke-linecap="round"/><path d="M82 ${bodyY - 2} Q98 ${bodyY - 6} 97 ${bodyY + 10}" fill="none" stroke="${s.pattern ?? skin}" stroke-width="6" stroke-linecap="round"/>`;
  else if (rodent) out += `<path d="M76 ${bodyY} Q94 ${bodyY - 4} 96 ${bodyY + 12} Q97 ${bodyY + 20} 88 ${bodyY + 18}" fill="none" stroke="#c89a94" stroke-width="2.2" stroke-linecap="round"/>`;
  else if (s.kind === "chimera") out += `<path d="M78 ${bodyY - 4} Q98 ${bodyY} 92 ${bodyY - 20} Q88 ${bodyY - 30} 96 ${bodyY - 34}" fill="none" stroke="${line(s.tail ?? skin)}" stroke-width="5" stroke-linecap="round"/><path d="M78 ${bodyY - 4} Q98 ${bodyY} 92 ${bodyY - 20} Q88 ${bodyY - 30} 96 ${bodyY - 34}" fill="none" stroke="${s.tail ?? skin}" stroke-width="3.4" stroke-linecap="round"/><ellipse cx="96" cy="${bodyY - 36}" rx="4" ry="3" fill="${s.tail ?? skin}" stroke="${line(s.tail ?? skin)}" stroke-width="0.8"/><circle cx="95" cy="${bodyY - 37}" r="0.9" fill="#ffd166"/><path d="M92 ${bodyY - 36} l-3 1 l1 1.4" stroke="#d04040" stroke-width="0.8" fill="none"/>`;
  else if (s.kind === "manticore") out += `<path d="M78 ${bodyY - 4} Q98 ${bodyY - 6} 94 ${bodyY - 28} Q90 ${bodyY - 36} 82 ${bodyY - 36}" fill="none" stroke="${ol}" stroke-width="6.4" stroke-linecap="round"/><path d="M78 ${bodyY - 4} Q98 ${bodyY - 6} 94 ${bodyY - 28} Q90 ${bodyY - 36} 82 ${bodyY - 36}" fill="none" stroke="${s.tail ?? skin}" stroke-width="4.6" stroke-linecap="round"/>${[[86, bodyY - 38], [80, bodyY - 40], [90, bodyY - 36], [84, bodyY - 33]].map(([x, y]) => `<path d="M${x} ${y} l-2 -5 l3 3 Z" fill="#e8e0c8" stroke="#6a6050" stroke-width="0.5"/>`).join("")}`;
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
  // Form: the back catches the light and the belly falls into shadow; a furry coat bristles along the back.
  out += `<ellipse cx="57" cy="${f1(bodyY + bodyRy * 0.42)}" rx="${f1(bodyRx * 0.82)}" ry="${f1(bodyRy * 0.5)}" fill="#1a1734" opacity="0.2"/><path d="M${pt(57 - bodyRx * 0.7, bodyY - bodyRy * 0.6)} Q${pt(57, bodyY - bodyRy - 1.5)} ${pt(57 + bodyRx * 0.7, bodyY - bodyRy * 0.6)}" stroke="${mix(skin, "#fff0d4", 0.45)}" stroke-width="1.6" fill="none" opacity="0.5" stroke-linecap="round"/>`;
  if (["wolf", "bear", "rodent", "ferret", "boar"].includes(s.kind ?? "") && !s.crystal) {
    let fur = "";
    for (let x = 57 - bodyRx * 0.78; x <= 57 + bodyRx * 0.78; x += bodyRx / 6) {
      const t = (x - 57) / bodyRx;
      const y = bodyY - bodyRy * Math.sqrt(Math.max(0, 1 - t * t)) + 2.2;
      fur += `M${pt(x, y)} l1.4 -2.6 M${pt(x + 1.6, y + bodyRy * 0.55)} l1.2 -2.2 `;
    }
    out += `<path d="${fur}" stroke="${shade(skin, -0.4)}" stroke-width="0.8" fill="none" opacity="0.7" stroke-linecap="round"/><path d="${fur.replace(/l1\.4 -2\.6/g, "l1 -1.8")}" stroke="${mix(skin, "#fff0d4", 0.35)}" stroke-width="0.5" fill="none" opacity="0.45" stroke-linecap="round" transform="translate(-0.8 0.4)"/>`;
  }
  if (cat && s.pattern) for (const x of [42, 50, 58, 66, 74]) out += `<path d="M${x} ${bodyY - 12} q-3 6 0 ${f1(10 + (x % 3))}" stroke="${s.pattern}" stroke-width="2.4" fill="none" stroke-linecap="round" opacity="0.85"/>`;
  out += legs(44, true) + legs(78, true);
  if (cat && s.wings) {
    const wc = shade(skin, -0.12);
    out += `<path d="M56 ${bodyY - 10} L58 ${bodyY - 54} L90 ${bodyY - 46} Q82 ${bodyY - 38} 88 ${bodyY - 28} Q76 ${bodyY - 30} 78 ${bodyY - 18} Q68 ${bodyY - 20} 66 ${bodyY - 8} Z" fill="${c.g(wc, "wing")}" stroke="${line(wc)}" stroke-width="1.1" stroke-linejoin="round"/><path d="M58 ${bodyY - 10} L58 ${bodyY - 54} M58 ${bodyY - 10} L90 ${bodyY - 46} M58 ${bodyY - 10} L88 ${bodyY - 28} M58 ${bodyY - 10} L78 ${bodyY - 18}" stroke="${shade(wc, -0.35)}" stroke-width="1" fill="none"/>`;
  }
  if (s.kind === "chimera") {
    // A goat's head rising from the back, horned.
    const gc = shade(skin, 0.1);
    out += capsule(52, bodyY - 8, 50, bodyY - 24, 6, c.g(gc, "goat"), line(gc));
    out += `<path d="M52 ${bodyY - 30} Q60 ${bodyY - 44} 68 ${bodyY - 36} Q60 ${bodyY - 38} 56 ${bodyY - 28} Z" fill="${s.horns ?? "#d8d0c0"}" stroke="${line(s.horns ?? "#d8d0c0")}" stroke-width="0.8"/><path d="M54 ${bodyY - 30} Q46 ${bodyY - 32} 40 ${bodyY - 24} Q44 ${bodyY - 20} 50 ${bodyY - 22} Q56 ${bodyY - 24} 54 ${bodyY - 30} Z" fill="${c.g(gc, "goat")}" stroke="${line(gc)}" stroke-width="1"/><path d="M41 ${bodyY - 22} l1 5 l2 -4" fill="${shade(gc, 0.4)}"/><circle cx="48" cy="${bodyY - 27}" r="1.2" fill="#ffd166"/>`;
  }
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
  if (s.kind === "manticore") {
    // A man's face in a lion's mane.
    const face = s.torso ?? "#d9a77c";
    out += `<ellipse cx="${hx + 2}" cy="${hy}" rx="9" ry="10.5" fill="${c.g(face, "face")}" stroke="${line(face)}" stroke-width="1.1"/>`;
    out += eyesAt(hx + 2, hy - 2, 3.4, 1.3, eye, true);
    out += `<path d="M${hx + 1} ${hy} l-1 4 l2 0" stroke="${line(face)}" stroke-width="0.8" fill="none"/><path d="M${hx - 2} ${hy + 6} Q${hx + 2} ${hy + 9} ${hx + 6} ${hy + 6} Z" fill="#5a1a1e"/><path d="M${hx - 1} ${hy + 6} l1 2 l1 -2 M${hx + 3} ${hy + 6} l1 2 l1 -2" fill="#f4eedc"/>`;
    out += `<path d="M${hx - 6} ${hy - 7} Q${hx + 2} ${hy - 13} ${hx + 10} ${hy - 7}" stroke="${s.mane ?? ol}" stroke-width="3" fill="none"/>`;
  } else if (cat) {
    out += `<path d="M${hx - 8} ${hy - 6} L${hx - 6} ${hy - 15} L${hx} ${hy - 9} Z M${hx + 6} ${hy - 9} L${hx + 11} ${hy - 15} L${hx + 12} ${hy - 5} Z" fill="${fill}" stroke="${ol}" stroke-width="0.9" stroke-linejoin="round"/>`;
    out += `<circle cx="${hx + 2}" cy="${hy}" r="11" fill="${fill}" stroke="${ol}" stroke-width="1.2"/><ellipse cx="${hx - 2}" cy="${hy + 5}" rx="6" ry="4.5" fill="${shade(skin, 0.3)}"/><path d="M${hx - 4} ${hy + 2} l2 2 l2 -2 Z" fill="#3a2020"/>`;
    out += `<ellipse cx="${hx - 3}" cy="${hy - 3}" rx="2" ry="2.6" fill="${eye}"/><ellipse cx="${hx + 5}" cy="${hy - 3}" rx="2" ry="2.6" fill="${eye}"/><path d="M${hx - 3} ${hy - 5} L${hx - 3} ${hy - 1} M${hx + 5} ${hy - 5} L${hx + 5} ${hy - 1}" stroke="#1e1a22" stroke-width="0.9"/>`;
    if (s.tusks) out += `<path d="M${hx - 5} ${hy + 7} L${hx - 4} ${hy + 17} L${hx - 2} ${hy + 7} Z M${hx + 1} ${hy + 7} L${hx + 2} ${hy + 16} L${hx + 4} ${hy + 7} Z" fill="#f4eedc" stroke="#8a8270" stroke-width="0.5"/>`;
    if (s.breath) out += breathCloud(c, s.breath, [[hx - 14, hy + 8, 7], [hx - 20, hy + 2, 6], [hx - 22, hy + 12, 5]]);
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
  if (s.kind === "turtle") return dragonTurtle(s, c);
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
  const wyvern = s.kind === "wyvern";
  out += leg(66, 70, false) + (wyvern ? "" : leg(44, 40, false));
  if (wyvern) out += `<path d="M72 94 Q62 98 60 92 L66 90 Z" fill="${horn}" stroke="${line(horn)}" stroke-width="0.9"/><path d="M60 92 L54 88 L62 90" fill="${horn}" stroke="${line(horn)}" stroke-width="0.8"/>`;
  out += `<ellipse cx="60" cy="68" rx="25" ry="14" fill="${fill}" stroke="${ol}" stroke-width="1.3"/>`;
  // Scales over the flank, in rows of little arcs, and the light along the back.
  let scales = "";
  for (const [y, off] of [[60, 0], [65, 2.5], [70, 0]] as const)
    for (let x = 40 + off; x <= 78; x += 5) if (((x + 2.5 - 60) / 25) ** 2 + ((y - 68) / 14) ** 2 < 0.8) scales += `M${x} ${y} q2.5 2.6 5 0 `;
  out += `<path d="${scales}" stroke="${shade(skin, -0.32)}" stroke-width="0.7" fill="none" opacity="0.6"/><path d="M42 60 Q60 51 78 60" stroke="${mix(skin, "#fff0d4", 0.45)}" stroke-width="1.6" fill="none" opacity="0.5" stroke-linecap="round"/>`;
  out += `<path d="M40 74 Q60 84 82 74" stroke="${wingC}" stroke-width="5" fill="none" opacity="0.7"/>${[46, 54, 62, 70, 76].map((x) => `<path d="M${x} ${x < 60 ? 76 : 77} l1 4" stroke="${shade(wingC, -0.3)}" stroke-width="0.8"/>`).join("")}`;
  for (const x of [48, 56, 64, 72]) out += `<path d="M${x - 3} ${55 + Math.abs(x - 60) / 4} L${x} ${48 + Math.abs(x - 60) / 4} L${x + 3} ${55 + Math.abs(x - 60) / 4} Z" fill="${horn}"/>`;
  out += (wyvern ? "" : leg(52, 50, true)) + leg(76, 78, true);
  if (s.kind === "sea") for (let i = 0; i < 6; i++) out += `<path d="M${30 + i * 3} ${56 - i * 4} l${-5 - i} -2 l4 5 Z" fill="${wingC}" stroke="${line(wingC)}" stroke-width="0.6"/>`;
  // The neck rising to the head.
  const neck = "M46 62 Q30 54 30 36";
  out += `<path d="${neck}" fill="none" stroke="${ol}" stroke-width="14" stroke-linecap="round"/><path d="${neck}" fill="none" stroke="${skin}" stroke-width="11.4" stroke-linecap="round"/><path d="M42 64 Q28 56 26 40" fill="none" stroke="${wingC}" stroke-width="3" opacity="0.7"/>`;
  out += `<path d="M32 22 L42 8 L35 24 Z M27 21 L31 6 L24 22 Z" fill="${c.g(horn, "horn")}" stroke="${line(horn)}" stroke-width="0.8" stroke-linejoin="round"/>`;
  out += `<path d="M37 30 Q36 19 26 19 Q17 19 11 25 L2 29 Q1 35 9 36 L26 38 Q37 38 37 30 Z" fill="${fill}" stroke="${ol}" stroke-width="1.2" stroke-linejoin="round"/>`;
  out += `<path d="M4 33 L24 34" stroke="${ol}" stroke-width="0.9"/><path d="M8 34 l1 2 l1 -2 M13 34.3 l1 2 l1 -2 M18 34.5 l1 2 l1 -2" stroke="#f4eedc" stroke-width="0.7" fill="none"/><circle cx="5" cy="29" r="1" fill="${ol}"/>`;
  out += `<path d="M18 25 L28 26" stroke="${ol}" stroke-width="1.2" stroke-linecap="round"/><circle cx="23" cy="26" r="1.8" fill="${eye}"/><circle cx="23" cy="26" r="4" fill="${eye}" opacity="0.25"/><ellipse cx="23" cy="26" rx="0.4" ry="1.3" fill="#1e1a22" opacity="0.8"/>${catchlight(23, 26, 1.8)}`;
  if (s.kind === "gold") out += `<path d="M8 34 Q2 42 6 48 M12 35 Q8 44 12 50" stroke="${wingC}" stroke-width="1.4" fill="none" stroke-linecap="round"/><path d="M30 24 Q40 16 44 26 Q38 24 34 30 Z" fill="${wingC}" stroke="${line(wingC)}" stroke-width="0.7"/>`;
  if (s.breath && s.kind === "lightning") out += `<path d="M2 34 L-4 42 L2 42 L-6 54 L6 40 L0 40 L6 32 Z" fill="${s.breath}" stroke="#ffffff" stroke-width="0.6"/><circle cx="2" cy="38" r="6" fill="${s.breath}" opacity="0.3"/>`;
  else if (s.breath) out += breathCloud(c, s.breath, [[2, 40, 7], [6, 48, 6], [0, 52, 5]]);
  if (s.kind === "sea") out += `<path d="M0 88 Q10 82 20 88 T40 88 T60 88 T80 88 T100 88 L100 98 L0 98 Z" fill="#3a7ab0" opacity="0.5"/>`;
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
  if (s.kind === "ant" || s.kind === "termite") {
    for (const [d, y] of [[-1, 58], [-1, 66], [-1, 74], [1, 58], [1, 66], [1, 74]] as const) out += leg(50 + d * 8, y, 50 + d * 26, y - 10, 50 + d * 34, y + 20);
    out += `<ellipse cx="50" cy="80" rx="15" ry="13" fill="${fill}" stroke="${ol}" stroke-width="1.2"/><ellipse cx="50" cy="62" rx="9" ry="8" fill="${fill}" stroke="${ol}" stroke-width="1.2"/><ellipse cx="50" cy="44" rx="12" ry="10" fill="${fill}" stroke="${ol}" stroke-width="1.2"/>`;
    out += `<path d="M43 37 Q34 24 28 26 M57 37 Q66 24 72 26" stroke="${ol}" stroke-width="1.4" fill="none" stroke-linecap="round"/><path d="M44 52 L38 58 M56 52 L62 58" stroke="#c9a14a" stroke-width="2.6" stroke-linecap="round"/>`;
    if (s.kind === "termite") out += `<path d="M44 50 Q34 56 38 64 M56 50 Q66 56 62 64" stroke="${s.pattern ?? "#6a4a2a"}" stroke-width="3.4" fill="none" stroke-linecap="round"/>${s.pattern ? `<path d="M38 78 Q50 74 62 78 M38 84 Q50 80 62 84" stroke="${s.pattern}" stroke-width="1.4" fill="none" opacity="0.6"/>` : ""}`;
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
  if (s.kind === "pincer") return giantCrab(s, c);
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
  if (s.pattern && s.kind === "python") for (const [x, y] of [[32, 86], [44, 88], [58, 88], [72, 86], [40, 80], [56, 78], [68, 81]] as const) out += `<ellipse cx="${x}" cy="${y}" rx="4" ry="2.4" fill="${s.pattern}" opacity="0.85"/>`;
  else if (s.pattern) out += `<path d="M30 86 l5 -3 l5 3 l5 -3 l5 3 l5 -3 l5 3 l5 -3 l5 3 l5 -3" stroke="${s.pattern}" stroke-width="1.6" fill="none"/>`;
  if (s.kind === "rattler") out += [0, 1, 2, 3].map((i) => `<ellipse cx="${86 + i * 3.4}" cy="${84 - i * 2}" rx="2.4" ry="3" fill="#d8c8a0" stroke="#6a5a3a" stroke-width="0.7"/>`).join("") + `<path d="M92 72 q3 -2 2 -6 M97 76 q4 -1 4 -5" stroke="#d8c8a0" stroke-width="0.8" fill="none" opacity="0.7"/>`;
  if (s.kind === "sea" && s.crest) out += `<path d="M62 74 Q72 62 62 52 Q52 42 56 30 L48 24 Q44 40 54 50 Q62 60 56 72 Z" fill="${c.g(s.crest, "crest")}" stroke="${line(s.crest)}" stroke-width="0.9" opacity="0.9"/>`;
  // The raised neck and head.
  out += `<path d="M58 78 Q70 64 58 52 Q46 40 52 28" fill="none" stroke="${ol}" stroke-width="12" stroke-linecap="round"/><path d="M58 78 Q70 64 58 52 Q46 40 52 28" fill="none" stroke="${skin}" stroke-width="9.6" stroke-linecap="round"/>`;
  out += `<path d="M60 74 Q66 64 57 54" fill="none" stroke="${shade(skin, 0.35)}" stroke-width="3" stroke-linecap="round" opacity="0.6"/>`;
  if (s.kind === "cobra") out += `<path d="M52 24 Q36 32 42 46 Q50 40 52 40 Q54 40 62 46 Q68 32 52 24 Z" fill="${fill}" stroke="${ol}" stroke-width="1.1"/>${s.pattern ? `<circle cx="47" cy="36" r="2.2" fill="${s.pattern}"/><circle cx="57" cy="36" r="2.2" fill="${s.pattern}"/>` : ""}`;
  out += `<path d="M44 26 Q44 16 52 15 Q60 16 60 26 Q58 32 52 33 Q46 32 44 26 Z" fill="${fill}" stroke="${ol}" stroke-width="1.2"/>`;
  out += eyesAt(52, 22, 4.2, 1.6, eye, true);
  out += `<path d="M52 33 L52 38 M52 38 l-2 2.5 M52 38 l2 2.5" stroke="#d04040" stroke-width="1" stroke-linecap="round"/>`;
  if (s.kind === "sea") out += `<path d="M0 84 Q12 78 24 84 T48 84 T72 84 T96 84 L100 96 L0 96 Z" fill="#3a7ab0" opacity="0.55"/><path d="M0 84 Q12 78 24 84 T48 84 T72 84 T96 84" stroke="#bfe6ff" stroke-width="1.4" fill="none" opacity="0.8"/>`;
  return out;
}

function lizard(s: MonsterSpec, c: Ctx): string {
  const skin = s.skin;
  const ol = line(skin);
  const fill = c.g(skin, "skin");
  const eye = s.eyes ?? "#ffd166";
  let out = "";
  if (s.kind === "draco") out += `<path d="M48 70 L36 44 L52 52 L58 40 L66 54 L72 46 L70 70 Z" fill="${c.g(shade(skin, 0.15), "wing")}" stroke="${ol}" stroke-width="1" stroke-linejoin="round" opacity="0.9"/>`;
  if (s.kind === "chameleon") out += `<path d="M74 78 Q94 76 94 90 Q94 98 86 96 Q80 94 84 88 Q88 86 88 90" fill="none" stroke="${ol}" stroke-width="5.4" stroke-linecap="round"/><path d="M74 78 Q94 76 94 90 Q94 98 86 96 Q80 94 84 88 Q88 86 88 90" fill="none" stroke="${skin}" stroke-width="3.6" stroke-linecap="round"/>`;
  else out += `<path d="M74 78 Q92 74 98 86 Q88 82 74 86 Z" fill="${fill}" stroke="${ol}" stroke-width="1"/>`;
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
  if (s.kind === "croc") {
    // Scutes along the back, and a long snout full of teeth.
    for (let x = 34; x <= 76; x += 4) out += `<path d="M${x - 1.6} ${f1(78 - 9 * Math.sqrt(Math.max(0, 1 - ((x - 54) / 24) ** 2)) + 1)} l1.6 -3 l1.6 3" fill="${shade(skin, -0.2)}" stroke="${ol}" stroke-width="0.5"/>`;
    out += `<path d="M34 72 Q24 70 2 75 Q0 80 4 81 L32 83 Z" fill="${fill}" stroke="${ol}" stroke-width="1.2" stroke-linejoin="round"/><path d="M3 78 L30 79" stroke="${ol}" stroke-width="0.8"/>`;
    for (const x of [6, 10, 14, 18, 22, 26]) out += `<path d="M${x} 78 l1 2.2 l1 -2.2" fill="#f4eedc"/>`;
    out += `<circle cx="24" cy="72" r="2.6" fill="${fill}" stroke="${ol}" stroke-width="0.8"/><circle cx="24" cy="72" r="1.4" fill="${eye}"/>`;
    return out;
  }
  if (s.kind === "chameleon") {
    // A casque and three horns; a turret eye.
    out += `<path d="M34 68 Q26 58 16 66 Q10 72 14 80 Q24 84 34 80 Z" fill="${fill}" stroke="${ol}" stroke-width="1.2" stroke-linejoin="round"/><path d="M34 68 Q30 54 22 58 Q26 62 26 66 Z" fill="${shade(skin, -0.15)}" stroke="${ol}" stroke-width="0.9"/>`;
    const hc = s.horns ?? "#e8dcc0";
    for (const [x, y, x2, y2] of [[16, 68, 2, 64], [20, 64, 8, 56], [20, 72, 6, 74]] as const) out += `<path d="M${x} ${y - 1.6} L${x2} ${y2} L${x} ${y + 1.6} Z" fill="${hc}" stroke="${line(hc)}" stroke-width="0.6"/>`;
    out += `<circle cx="24" cy="71" r="4" fill="${fill}" stroke="${ol}" stroke-width="0.9"/><circle cx="23" cy="71" r="1.5" fill="${eye}"/><path d="M14 78 Q22 80 30 78" stroke="${ol}" stroke-width="0.8" fill="none"/>`;
    if (s.pattern) for (const x of [44, 54, 64]) out += `<path d="M${x} 70 q2 8 0 16" stroke="${s.pattern}" stroke-width="2.4" fill="none" opacity="0.7"/>`;
    return out;
  }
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
  if (s.kind === "bird") {
    // Wings spread wide, a fanned tail, a hooked beak and talons out.
    const wc = shade(skin, -0.05);
    let bird = `<ellipse cx="50" cy="96" rx="20" ry="2.6" fill="#000" opacity="0.22"/>`;
    bird += `<path d="M44 66 L40 82 L50 78 L60 82 L56 66 Z" fill="${c.g(shade(skin, -0.15), "tail")}" stroke="${ol}" stroke-width="1" stroke-linejoin="round"/>`;
    for (const d of [-1, 1]) {
      const x = (v: number) => f1(50 + d * v);
      bird += `<path d="M${x(6)} 48 Q${x(24)} 26 ${x(48)} 22 L${x(46)} 30 L${x(50)} 34 L${x(44)} 38 L${x(47)} 44 L${x(38)} 46 L${x(40)} 52 L${x(28)} 54 Q${x(16)} 58 ${x(8)} 60 Z" fill="${c.g(wc, "wing")}" stroke="${ol}" stroke-width="1" stroke-linejoin="round"/>`;
      bird += `<path d="M${x(10)} 52 Q${x(28)} 40 ${x(44)} 36 M${x(12)} 56 Q${x(26)} 48 ${x(38)} 48" stroke="${shade(wc, -0.3)}" stroke-width="0.8" fill="none"/>`;
    }
    const chest = s.pattern ?? shade(skin, 0.4);
    bird += `<ellipse cx="50" cy="56" rx="9" ry="13" fill="${fill}" stroke="${ol}" stroke-width="1.1"/><ellipse cx="50" cy="58" rx="5.6" ry="9" fill="${chest}" opacity="0.9"/>`;
    for (const y of [54, 58, 62]) bird += `<path d="M47 ${y} l1.5 1.4 l1.5 -1.4 M51 ${y + 1} l1.5 1.4 l1.5 -1.4" stroke="${shade(chest, -0.3)}" stroke-width="0.6" fill="none"/>`;
    bird += `<circle cx="50" cy="40" r="7" fill="${c.g(s.pattern && s.scale > 1.2 ? chest : skin, "head")}" stroke="${ol}" stroke-width="1"/>`;
    bird += `<path d="M47 42 Q50 52 53 42 Q50 44 47 42 Z" fill="#e8c04a" stroke="#6a5420" stroke-width="0.7"/>`;
    bird += eyesAt(50, 38, 3.2, 1.3, s.eyes ?? "#ffb04a", false);
    bird += `<path d="M46 67 L44 74 M54 67 L56 74" stroke="#d8b84a" stroke-width="2.2" stroke-linecap="round"/><path d="M41 76 l3 -2 l3 2 M53 76 l3 -2 l3 2" stroke="#2a2018" stroke-width="1.2" fill="none" stroke-linecap="round"/>`;
    return bird;
  }
  if (s.kind === "ptero") {
    // Leathery wings on long fingers, a long toothless beak and a crest behind.
    const wc = shade(skin, -0.1);
    let p = `<ellipse cx="50" cy="96" rx="20" ry="2.6" fill="#000" opacity="0.22"/>`;
    for (const d of [-1, 1]) {
      const x = (v: number) => f1(50 + d * v);
      p += `<path d="M${x(6)} 50 L${x(26)} 34 L${x(48)} 40 Q${x(36)} 50 ${x(34)} 60 Q${x(22)} 56 ${x(8)} 62 Z" fill="${c.g(wc, "wing")}" stroke="${ol}" stroke-width="1" stroke-linejoin="round" opacity="0.95"/><path d="M${x(6)} 50 L${x(26)} 34 L${x(48)} 40" stroke="${ol}" stroke-width="2" fill="none" stroke-linejoin="round"/>`;
    }
    p += `<ellipse cx="50" cy="56" rx="7" ry="10" fill="${fill}" stroke="${ol}" stroke-width="1.1"/>`;
    p += `<path d="M46 66 L44 72 M54 66 L56 72" stroke="${ol}" stroke-width="1.6" stroke-linecap="round"/>`;
    p += `<path d="M54 42 Q66 30 62 22 Q58 30 52 38 Z" fill="${s.crest ?? wc}" stroke="${line(s.crest ?? wc)}" stroke-width="0.9"/>`;
    p += `<path d="M54 44 Q50 36 44 40 L16 42 L44 46 Q50 48 54 44 Z" fill="${fill}" stroke="${ol}" stroke-width="1" stroke-linejoin="round"/><circle cx="48" cy="41" r="1.4" fill="${eye}"/>`;
    return p;
  }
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
  if (s.kind === "whirlwind" || s.kind === "flame" || s.kind === "wave") return elemental(s, c);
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
  if (s.kind === "caecilia" || s.kind === "purple") {
    // A huge eyeless worm, ringed, rearing with its maw open.
    const body = "M98 92 Q72 98 62 82 Q52 64 62 48 Q70 36 56 28";
    out += `<path d="${body}" fill="none" stroke="${ol}" stroke-width="20" stroke-linecap="round"/><path d="${body}" fill="none" stroke="${skin}" stroke-width="17" stroke-linecap="round"/>`;
    out += `<path d="${body}" fill="none" stroke="${shade(skin, -0.3)}" stroke-width="17" stroke-dasharray="1.2 5" opacity="0.7"/><path d="M90 90 Q70 92 64 80 Q58 66 66 52" fill="none" stroke="${shade(skin, 0.35)}" stroke-width="3" opacity="0.4" stroke-linecap="round"/>`;
    out += `<ellipse cx="50" cy="26" rx="13" ry="10" fill="${c.g(skin, "skin")}" stroke="${ol}" stroke-width="1.2"/>`;
    out += `<path d="M38 22 Q40 38 58 32 Q48 30 38 22 Z" fill="#3a1a1e" stroke="${ol}" stroke-width="1"/>`;
    for (const [x, y] of [[41, 25], [45, 29], [50, 31], [54, 32]] as const) out += `<path d="M${x} ${y} l1 2.2 l1 -2.2" fill="#f4eedc"/>`;
    out += `<path d="M39 20 q-5 -4 -8 -2 M41 18 q-3 -6 -7 -6" stroke="${ol}" stroke-width="1.2" fill="none" stroke-linecap="round"/>`;
    if (s.kind === "purple") out += `<path d="M96 86 Q102 72 94 62 L92 66 Q96 74 92 82 Z" fill="${s.pattern ?? shade(skin, 0.3)}" stroke="${ol}" stroke-width="1"/><path d="M94 62 L90 54 L96 60" fill="#f4eedc" stroke="#8a8270" stroke-width="0.6"/>`;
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

// Phase 12: the wilderness, sea and high-level families -------------------------------------------

/** Long-legged beasts side on: horses (winged, horned or barded), deer, camels, the hippogriff, the griffon and the centaur. */
function hoofed(s: MonsterSpec, c: Ctx): string {
  const skin = s.skin;
  const ol = line(skin);
  const fill = c.g(skin, "skin");
  const far = shade(skin, -0.25);
  const k = s.kind ?? "horse";
  const bird = k === "hippogriff" || k === "griffon";
  const heavy = s.bulk ?? 1;
  const bodyY = 54;
  const wingC = s.cloth ?? shade(skin, -0.1);
  let out = "";
  // The far wing, raised behind the back.
  if (s.wings === "bird") out += `<path d="M60 48 Q52 20 62 6 Q68 16 76 14 Q76 24 86 26 Q80 34 88 40 Q76 40 72 50 Z" fill="${c.g(shade(wingC, -0.25), "wingb")}" stroke="${line(wingC)}" stroke-width="1" stroke-linejoin="round"/>`;
  // The tail: a horse's flowing hair, a lion's tufted tail, or a deer's or camel's short one.
  if (k === "horse" || k === "centaur" || k === "hippogriff") {
    const tc = s.mane ?? shade(skin, -0.35);
    out += `<path d="M80 ${bodyY - 7} Q97 ${bodyY - 2} 93 ${bodyY + 32} Q88 ${bodyY + 20} 84 ${bodyY + 26} Q84 ${bodyY + 8} 80 ${bodyY + 2} Z" fill="${c.g(tc, "tail")}" stroke="${line(tc)}" stroke-width="1" stroke-linejoin="round"/>`;
  } else if (k === "griffon") {
    out += `<path d="M80 ${bodyY - 4} Q96 ${bodyY} 94 ${bodyY - 22}" fill="none" stroke="${ol}" stroke-width="5" stroke-linecap="round"/><path d="M80 ${bodyY - 4} Q96 ${bodyY} 94 ${bodyY - 22}" fill="none" stroke="${skin}" stroke-width="3.2" stroke-linecap="round"/><path d="M94 ${bodyY - 22} l-3 -6 l4 2 l2 -5 l1 6 Z" fill="${shade(skin, -0.35)}"/>`;
  } else out += `<path d="M81 ${bodyY - 6} Q88 ${bodyY - 4} 86 ${bodyY + 6} Q82 ${bodyY + 2} 80 ${bodyY} Z" fill="${s.pattern ?? fill}" stroke="${ol}" stroke-width="0.9"/>`;
  const legW = (k === "deer" ? 4.4 : k === "camel" ? 5 : 5.6) * heavy;
  const leg = (x: number, near: boolean, talon = false) => {
    const col = near ? skin : far;
    let o = capsule(x, bodyY + 6, x + (near ? -1 : 1), 91, legW, c.g(col, near ? "leg" : "legb"), line(col));
    if (talon) o += `<path d="M${x - 6} 95 l2 -4 M${x - 2} 96 l1 -4 M${x + 2} 96 l0 -4" stroke="#e8d070" stroke-width="1.6" stroke-linecap="round"/><ellipse cx="${x - 1}" cy="93" rx="5" ry="2.6" fill="#d8b84a" stroke="#6a5420" stroke-width="0.8"/>`;
    else if (k === "griffon") o += `<ellipse cx="${x - 2}" cy="93" rx="5.5" ry="2.6" fill="${col}" stroke="${line(col)}" stroke-width="0.9"/>`;
    else o += `<path d="M${x - 4.5} 96 L${x - 3.5} 90 L${x + 3} 90 L${x + 4} 96 Z" fill="#2a2420" stroke="#14100e" stroke-width="0.8"/>`;
    return o;
  };
  out += leg(40, false, bird) + leg(74, false);
  out += `<ellipse cx="58" cy="${bodyY}" rx="25" ry="${f1(12 * heavy)}" fill="${fill}" stroke="${ol}" stroke-width="1.2"/>`;
  out += `<path d="M38 ${bodyY + 6} Q58 ${bodyY + 14} 78 ${bodyY + 6}" stroke="${shade(skin, 0.25)}" stroke-width="3" fill="none" opacity="0.45"/>`;
  if (k === "camel") out += `<path d="M46 ${bodyY - 9} Q52 ${bodyY - 30} 62 ${bodyY - 22} Q66 ${bodyY - 32} 74 ${bodyY - 9} Z" fill="${fill}" stroke="${ol}" stroke-width="1.1" stroke-linejoin="round"/>`;
  if (k === "deer" && s.pattern) for (const [x, y] of [[50, bodyY - 4], [58, bodyY - 6], [66, bodyY - 4], [54, bodyY + 2], [62, bodyY + 1]] as const) out += `<circle cx="${x}" cy="${y}" r="1.6" fill="${s.pattern}"/>`;
  if (k === "horse" && s.cloth && !s.wings) {
    // Barding: a caparison over the back, fringed at the hem.
    out += `<path d="M40 ${bodyY - 10} Q58 ${bodyY - 16} 78 ${bodyY - 10} L80 ${bodyY + 8} Q58 ${bodyY + 12} 38 ${bodyY + 8} Z" fill="${c.g(s.cloth, "cloth")}" stroke="${line(s.cloth)}" stroke-width="1"/><path d="M38 ${bodyY + 8} Q58 ${bodyY + 12} 80 ${bodyY + 8}" stroke="#c9a14a" stroke-width="2" fill="none"/><path d="M50 ${bodyY - 12} L66 ${bodyY - 12}" stroke="#4a3020" stroke-width="3" stroke-linecap="round"/>`;
  }
  if (bird && s.pattern) out += `<path d="M34 ${bodyY - 6} Q30 ${bodyY + 4} 38 ${bodyY + 10} Q42 ${bodyY} 40 ${bodyY - 8} Z" fill="${s.pattern}" opacity="0.9"/>`;
  out += leg(46, true, bird) + leg(80, true);
  if (k === "centaur") {
    // A man's body where the horse's neck would be.
    const torso = s.torso ?? HUMAN;
    const tf = c.g(torso, "torso");
    out += `<path d="M30 ${bodyY - 2} Q28 ${bodyY - 18} 32 ${bodyY - 30} L48 ${bodyY - 30} Q50 ${bodyY - 16} 46 ${bodyY - 2} Z" fill="${tf}" stroke="${line(torso)}" stroke-width="1.1" stroke-linejoin="round"/>`;
    out += `<path d="M33 ${bodyY - 22} Q40 ${bodyY - 19} 47 ${bodyY - 22}" stroke="${shade(torso, -0.25)}" stroke-width="0.9" fill="none"/>`;
    out += capsule(33, bodyY - 28, 22, bodyY - 16, 5, tf, line(torso)) + capsule(47, bodyY - 28, 54, bodyY - 14, 5, tf, line(torso));
    if (s.weapon && s.weapon !== "none") out += weaponArt(s.weapon, 22, bodyY - 18, 0.9);
    out += capsule(40, bodyY - 36, 40, bodyY - 29, 4.5, tf, line(torso));
    out += headArt({ ...s, skin: torso, head: "human", eyes: undefined }, c, 40, bodyY - 42, 7.5);
    return out;
  }
  // The neck and head.
  const hx = k === "camel" ? 22 : 26;
  const hy = k === "camel" ? bodyY - 34 : k === "deer" ? bodyY - 34 : bodyY - 32;
  const neckW = (k === "deer" ? 8 : bird ? 9 : 10.5) * heavy;
  if (k === "camel") out += `<path d="M44 ${bodyY - 2} Q26 ${bodyY + 2} 26 ${hy + 6}" fill="none" stroke="${ol}" stroke-width="${f1(neckW + 2.4)}" stroke-linecap="round"/><path d="M44 ${bodyY - 2} Q26 ${bodyY + 2} 26 ${hy + 6}" fill="none" stroke="${skin}" stroke-width="${f1(neckW)}" stroke-linecap="round"/>`;
  else out += capsule(44, bodyY - 4, hx + 6, hy + 6, neckW, fill, ol, 1.1);
  if (s.mane && !bird) out += `<path d="M46 ${bodyY - 10} Q38 ${bodyY - 18} ${hx + 8} ${hy - 4}" fill="none" stroke="${line(s.mane)}" stroke-width="6.4" stroke-linecap="round"/><path d="M46 ${bodyY - 10} Q38 ${bodyY - 18} ${hx + 8} ${hy - 4}" fill="none" stroke="${s.mane}" stroke-width="4.6" stroke-linecap="round"/>`;
  if (bird) {
    // An eagle's head: white feathers, a hooked beak, a fierce eye.
    const fc = s.pattern ?? "#f0ead8";
    out += `<path d="M${hx + 10} ${hy + 10} Q${hx + 12} ${hy - 4} ${hx + 2} ${hy - 9} Q${hx - 8} ${hy - 10} ${hx - 9} ${hy} Q${hx - 6} ${hy + 10} ${hx + 10} ${hy + 10} Z" fill="${c.g(fc, "head")}" stroke="${line(fc)}" stroke-width="1.1"/>`;
    out += `<path d="M${hx - 8} ${hy - 3} Q${hx - 18} ${hy - 3} ${hx - 19} ${hy + 6} Q${hx - 14} ${hy + 3} ${hx - 9} ${hy + 4} Z" fill="#e8c04a" stroke="#6a5420" stroke-width="0.9" stroke-linejoin="round"/>`;
    out += `<path d="M${hx - 1} ${hy - 5} L${hx + 6} ${hy - 7}" stroke="${line(fc)}" stroke-width="1.2" stroke-linecap="round"/><circle cx="${hx - 1}" cy="${hy - 2}" r="2" fill="${s.eyes ?? "#ffb04a"}"/><circle cx="${hx - 1}" cy="${hy - 2}" r="0.9" fill="#1e1a22"/>`;
  } else {
    const small = k === "deer" ? 0.8 : k === "camel" ? 0.85 : 1;
    const x = (v: number) => f1(hx + v * small);
    const y = (v: number) => f1(hy + v * small);
    // Ears, then a long face angled down to the muzzle.
    const tall = s.ears === "long" ? 14 : 8;
    out += `<path d="M${x(2)} ${y(-6)} L${x(4)} ${y(-6 - tall)} L${x(8)} ${y(-5)} Z M${x(6)} ${y(-5)} L${x(10)} ${y(-5 - tall)} L${x(11)} ${y(-3)} Z" fill="${fill}" stroke="${ol}" stroke-width="0.9" stroke-linejoin="round"/>`;
    if (s.horns && k === "deer") {
      // Antlers: a beam with tines, bigger on a bigger beast.
      const a = s.scale > 1 ? 1.4 : 0.8;
      for (const dx of [4, 9]) out += `<path d="M${x(dx)} ${y(-6)} Q${f1(hx + dx - 6 * a)} ${f1(hy - 20 * a)} ${f1(hx + dx + 4 * a)} ${f1(hy - 28 * a)} M${f1(hx + dx - 2 * a)} ${f1(hy - 14 * a)} l${f1(-6 * a)} ${f1(-5 * a)} M${f1(hx + dx + 1 * a)} ${f1(hy - 22 * a)} l${f1(-5 * a)} ${f1(-6 * a)}" stroke="${s.horns}" stroke-width="2" fill="none" stroke-linecap="round"/>`;
    }
    out += `<path d="M${x(12)} ${y(-2)} Q${x(8)} ${y(-10)} ${x(-2)} ${y(-8)} Q${x(-8)} ${y(-4)} ${x(-12)} ${y(6)} L${x(-15)} ${y(14)} Q${x(-15)} ${y(20)} ${x(-8)} ${y(20)} L${x(0)} ${y(16)} Q${x(12)} ${y(8)} ${x(12)} ${y(-2)} Z" fill="${fill}" stroke="${ol}" stroke-width="1.1" stroke-linejoin="round"/>`;
    out += `<ellipse cx="${x(-10)}" cy="${y(16)}" rx="${f1(5 * small)}" ry="${f1(3.6 * small)}" fill="${shade(skin, k === "horse" ? -0.15 : 0.2)}"/><circle cx="${x(-12)}" cy="${y(15)}" r="${f1(1.1 * small)}" fill="#1e1a22"/>`;
    out += `<circle cx="${x(0)}" cy="${y(-2)}" r="${f1(1.8 * small)}" fill="${s.eyes ?? "#2a2230"}"/>`;
    if (s.mane && k === "horse") out += `<path d="M${x(4)} ${y(-7)} Q${x(-2)} ${y(-6)} ${x(-4)} ${y(0)} Q${x(0)} ${y(-3)} ${x(5)} ${y(-3)} Z" fill="${s.mane}"/>`;
    if (s.horns && k === "horse") {
      // A unicorn's spiral horn.
      out += `<path d="M${x(-2)} ${y(-7)} L${x(-14)} ${y(-30)} L${x(2)} ${y(-9)} Z" fill="${c.g(s.horns, "horn")}" stroke="${line(s.horns)}" stroke-width="0.9" stroke-linejoin="round"/>`;
      for (let i = 1; i < 5; i++) out += `<path d="M${x(-2 - i * 2.6)} ${y(-8 - i * 4.6)} l${f1(3.4 - i * 0.5)} ${f1(1.2)}" stroke="${line(s.horns)}" stroke-width="0.8"/>`;
      out += `<circle cx="${x(-14)}" cy="${y(-30)}" r="3" fill="#ffffff" opacity="0.6"/>`;
    }
  }
  // The near wing, raised over the back.
  if (s.wings === "bird") {
    out += `<path d="M54 50 Q40 18 52 0 Q60 10 68 6 Q68 16 80 14 Q76 24 88 26 Q78 34 86 40 Q72 40 70 50 Z" fill="${c.g(wingC, "wing")}" stroke="${line(wingC)}" stroke-width="1.1" stroke-linejoin="round"/>`;
    out += `<path d="M58 46 Q52 26 56 10 M62 46 Q62 28 70 16 M66 46 Q70 34 80 26 M68 48 Q76 42 84 38" stroke="${shade(wingC, -0.3)}" stroke-width="1" fill="none"/>`;
  }
  return out;
}

/** Heavy beasts side on: elephants and mastodons, rhinos and titanotheres, boars, and the horned and plated dinosaurs. */
function heavy(s: MonsterSpec, c: Ctx): string {
  const skin = s.skin;
  const ol = line(skin);
  const fill = c.g(skin, "skin");
  const far = shade(skin, -0.25);
  const eye = s.eyes ?? "#2a2230";
  const k = s.kind!;
  const horn = s.horns ?? "#e8dcc0";
  const dino = k === "triceratops" || k === "stegosaurus";
  let out = "";
  const legW = k === "boar" ? 7 : 11.5;
  const leg = (x: number, near: boolean) => {
    const col = near ? skin : far;
    let o = capsule(x, 66, x + (near ? -1 : 1), 90, legW, c.g(col, near ? "leg" : "legb"), line(col));
    if (k === "boar") o += `<path d="M${x - 4} 95 L${x - 3} 89 L${x + 3} 89 L${x + 4} 95 Z" fill="#2a2420" stroke="#14100e" stroke-width="0.8"/>`;
    else o += `<ellipse cx="${x - 1}" cy="93" rx="${f1(legW * 0.62)}" ry="3.2" fill="${col}" stroke="${line(col)}" stroke-width="0.9"/>${[-4, 0, 4].map((d) => `<path d="M${x - 1 + d - 1.2} 95.4 q1.2 -2 2.4 0" fill="${shade(col, 0.4)}"/>`).join("")}`;
    return o;
  };
  // Tails: a dinosaur's long one (spiked on a stegosaurus), or a short tuft.
  if (dino) {
    out += `<path d="M82 60 Q98 66 99 84 Q92 74 80 74 Z" fill="${fill}" stroke="${ol}" stroke-width="1.1" stroke-linejoin="round"/>`;
    if (k === "stegosaurus") for (const [x, y, a] of [[95, 74, -40], [97, 80, -10], [94, 70, -70]] as const) out += `<path d="M${x} ${y} l${f1(Math.cos((a * Math.PI) / 180) * 10)} ${f1(Math.sin((a * Math.PI) / 180) * 10)}" stroke="${horn}" stroke-width="2.6" stroke-linecap="round"/>`;
  } else out += `<path d="M86 52 Q94 58 92 72" fill="none" stroke="${ol}" stroke-width="2.6" stroke-linecap="round"/><path d="M92 72 l-2 6 l3 -2 l2 4 l0 -7 Z" fill="${shade(skin, -0.35)}"/>`;
  out += leg(42, false) + leg(76, false);
  const body = k === "boar" ? "M24 62 Q24 42 46 38 Q66 34 80 42 Q92 50 88 66 Q84 78 70 78 L40 78 Q26 76 24 62 Z" : "M24 62 Q22 38 46 33 Q62 31 76 41 Q92 48 90 66 Q88 80 72 80 L38 80 Q24 78 24 62 Z";
  out += `<path d="${body}" fill="${fill}" stroke="${ol}" stroke-width="1.3"/>`;
  out += `<path d="M34 72 Q57 82 84 70" stroke="${shade(skin, 0.25)}" stroke-width="3" fill="none" opacity="0.45"/>`;
  if (s.mane) for (let x = 32; x <= 84; x += 5) out += `<path d="M${x} ${44 + Math.abs(x - 56) / 3} q2 12 -1 22" stroke="${s.mane}" stroke-width="2.2" fill="none" opacity="0.8" stroke-linecap="round"/>`;
  if (k === "boar") for (let x = 38; x <= 78; x += 4) out += `<path d="M${x} ${40 - Math.max(0, 6 - Math.abs(x - 52) / 3)} l2 -5 l2 5" stroke="${shade(skin, -0.4)}" stroke-width="1.2" fill="none"/>`;
  if (k === "triceratops" && s.pattern) for (let x = 40; x <= 80; x += 8) out += `<path d="M${x} 44 q4 4 0 10" stroke="${s.pattern}" stroke-width="2.4" fill="none" opacity="0.6"/>`;
  if (k === "stegosaurus") {
    // Plates in two staggered rows along the back.
    const pc = s.pattern ?? "#c86a3a";
    for (const [x, h] of [[34, 12], [42, 18], [50, 22], [58, 24], [66, 20], [74, 16], [82, 10]] as const) {
      const y = 38 + Math.abs(x - 58) / 3;
      out += `<path d="M${x - 5} ${f1(y + 3)} Q${x - 4} ${f1(y - h)} ${x} ${f1(y - h - 2)} Q${x + 5} ${f1(y - h)} ${x + 5} ${f1(y + 3)} Z" fill="${c.g(pc, "plate")}" stroke="${line(pc)}" stroke-width="0.9"/>`;
    }
  }
  out += leg(48, true) + leg(80, true);
  const hx = 24;
  const hy = 50;
  switch (k) {
    case "elephant": {
      // A great ear, a trunk curling down, tusks sweeping forward (up and round on a mastodon).
      out += capsule(40, 48, hx + 6, hy - 2, 16, fill, ol, 1.2);
      out += `<path d="M${hx} ${hy - 8} Q${hx - 10} ${hy + 8} ${hx - 12} ${hy + 22} Q${hx - 13} ${hy + 34} ${hx - 18} ${hy + 36} Q${hx - 22} ${hy + 34} ${hx - 19} ${hy + 30}" fill="none" stroke="${ol}" stroke-width="10" stroke-linecap="round"/><path d="M${hx} ${hy - 8} Q${hx - 10} ${hy + 8} ${hx - 12} ${hy + 22} Q${hx - 13} ${hy + 34} ${hx - 18} ${hy + 36} Q${hx - 22} ${hy + 34} ${hx - 19} ${hy + 30}" fill="none" stroke="${skin}" stroke-width="7.6" stroke-linecap="round"/>`;
      for (let i = 0; i < 6; i++) out += `<path d="M${f1(hx - 6 - i * 1.4)} ${hy + i * 5} l5 1" stroke="${shade(skin, -0.3)}" stroke-width="0.7"/>`;
      out += `<circle cx="${hx + 2}" cy="${hy - 6}" r="13" fill="${fill}" stroke="${ol}" stroke-width="1.2"/>`;
      if (s.mane) out += `<path d="M${hx - 6} ${hy - 16} Q${hx + 2} ${hy - 26} ${hx + 14} ${hy - 16}" stroke="${s.mane}" stroke-width="5" fill="none" stroke-linecap="round"/>`;
      out += `<path d="M${hx + 8} ${hy - 16} Q${hx + 26} ${hy - 18} ${hx + 24} ${hy + 4} Q${hx + 20} ${hy + 18} ${hx + 8} ${hy + 10} Z" fill="${c.g(shade(skin, -0.1), "ear")}" stroke="${ol}" stroke-width="1.1"/>`;
      const tusk = s.mane ? `M${hx - 6} ${hy + 4} Q${hx - 24} ${hy + 12} ${hx - 22} ${hy - 6} Q${hx - 18} ${hy + 6} ${hx - 4} ${hy + 1} Z` : `M${hx - 6} ${hy + 4} Q${hx - 18} ${hy + 14} ${hx - 22} ${hy + 8} Q${hx - 14} ${hy + 8} ${hx - 4} ${hy + 1} Z`;
      out += `<path d="${tusk}" fill="${c.g(horn, "horn")}" stroke="${line(horn)}" stroke-width="0.8"/>`;
      out += `<circle cx="${hx - 3}" cy="${hy - 8}" r="1.8" fill="${eye}"/>`;
      break;
    }
    case "rhino":
    case "titanothere": {
      out += capsule(40, 52, hx + 4, hy + 6, 15, fill, ol, 1.2);
      out += `<path d="M${hx + 10} ${hy - 4} Q${hx} ${hy - 8} ${hx - 10} ${hy + 2} L${hx - 18} ${hy + 10} Q${hx - 18} ${hy + 18} ${hx - 10} ${hy + 18} L${hx + 8} ${hy + 16} Q${hx + 14} ${hy + 6} ${hx + 10} ${hy - 4} Z" fill="${fill}" stroke="${ol}" stroke-width="1.2" stroke-linejoin="round"/>`;
      out += `<path d="M${hx + 6} ${hy - 4} l2 -7 l3 6 Z" fill="${fill}" stroke="${ol}" stroke-width="0.9"/>`;
      if (k === "titanothere") out += `<path d="M${hx - 14} ${hy + 6} L${hx - 20} ${hy - 10} L${hx - 16} ${hy - 8} L${hx - 12} ${hy - 14} L${hx - 10} ${hy - 2} Z" fill="${c.g(horn, "horn")}" stroke="${line(horn)}" stroke-width="0.9" stroke-linejoin="round"/>`;
      else out += `<path d="M${hx - 16} ${hy + 8} Q${hx - 22} ${hy - 6} ${hx - 18} ${hy - 14} Q${hx - 14} ${hy - 2} ${hx - 10} ${hy + 4} Z" fill="${c.g(horn, "horn")}" stroke="${line(horn)}" stroke-width="0.9"/><path d="M${hx - 8} ${hy + 1} l-1 -7 l4 5 Z" fill="${horn}" stroke="${line(horn)}" stroke-width="0.7"/>`;
      out += `<circle cx="${hx - 2}" cy="${hy + 2}" r="1.6" fill="${eye}"/><path d="M${hx - 17} ${hy + 15} L${hx - 8} ${hy + 15}" stroke="${ol}" stroke-width="0.9"/>`;
      break;
    }
    case "boar": {
      out += capsule(40, 54, hx + 6, hy + 8, 14, fill, ol, 1.2);
      out += `<path d="M${hx + 12} ${hy} Q${hx} ${hy - 4} ${hx - 10} ${hy + 6} L${hx - 16} ${hy + 12} Q${hx - 17} ${hy + 18} ${hx - 12} ${hy + 18} L${hx + 6} ${hy + 18} Q${hx + 14} ${hy + 10} ${hx + 12} ${hy} Z" fill="${fill}" stroke="${ol}" stroke-width="1.2" stroke-linejoin="round"/>`;
      out += `<ellipse cx="${hx - 15}" cy="${hy + 14}" rx="3" ry="4" fill="${shade(skin, 0.2)}" stroke="${ol}" stroke-width="0.8"/><path d="M${hx - 10} ${hy + 16} Q${hx - 16} ${hy + 10} ${hx - 14} ${hy + 4} Q${hx - 10} ${hy + 10} ${hx - 7} ${hy + 13} Z" fill="${c.g(horn, "horn")}" stroke="${line(horn)}" stroke-width="0.7"/>`;
      out += `<path d="M${hx + 4} ${hy - 1} l3 -7 l2 7 Z" fill="${fill}" stroke="${ol}" stroke-width="0.9"/><circle cx="${hx - 2}" cy="${hy + 5}" r="1.7" fill="${s.eyes ?? "#2a2230"}"/>`;
      if (s.eyes) out += `<circle cx="${hx - 2}" cy="${hy + 5}" r="4" fill="${s.eyes}" opacity="0.25"/>`;
      break;
    }
    case "triceratops": {
      // A bony frill, two long brow horns and a short one on the beak.
      const fc = s.pattern ?? shade(skin, 0.2);
      out += `<path d="M${hx + 18} ${hy + 14} Q${hx + 26} ${hy - 6} ${hx + 14} ${hy - 22} Q${hx + 2} ${hy - 30} ${hx - 4} ${hy - 16} Z" fill="${c.g(fc, "frill")}" stroke="${line(fc)}" stroke-width="1.1"/>`;
      for (let i = 0; i < 5; i++) out += `<circle cx="${f1(hx + 18 - i * 4)}" cy="${f1(hy + 4 - i * 6)}" r="1.4" fill="${horn}"/>`;
      out += `<path d="M${hx + 12} ${hy - 6} Q${hx} ${hy - 10} ${hx - 10} ${hy + 2} L${hx - 18} ${hy + 12} Q${hx - 16} ${hy + 18} ${hx - 8} ${hy + 18} L${hx + 10} ${hy + 18} Q${hx + 18} ${hy + 6} ${hx + 12} ${hy - 6} Z" fill="${fill}" stroke="${ol}" stroke-width="1.2" stroke-linejoin="round"/>`;
      out += `<path d="M${hx - 17} ${hy + 12} L${hx - 22} ${hy + 16} L${hx - 15} ${hy + 17} Z" fill="#3a3028"/>`;
      for (const dx of [0, 5]) out += `<path d="M${hx + dx - 2} ${hy - 4} Q${hx + dx - 14} ${hy - 14} ${hx + dx - 26} ${hy - 14} Q${hx + dx - 12} ${hy - 8} ${hx + dx + 2} ${hy - 1} Z" fill="${c.g(horn, "horn")}" stroke="${line(horn)}" stroke-width="0.8"/>`;
      out += `<path d="M${hx - 12} ${hy + 4} l-3 -8 l6 6 Z" fill="${horn}" stroke="${line(horn)}" stroke-width="0.7"/><circle cx="${hx}" cy="${hy + 2}" r="1.8" fill="${s.eyes ?? "#ffd166"}"/>`;
      break;
    }
    default: {
      // stegosaurus: a small low head on a short neck.
      out += capsule(34, 64, 16, 74, 8, fill, ol, 1.1);
      out += `<path d="M20 68 Q10 66 4 74 Q6 80 14 80 Q22 80 22 74 Z" fill="${fill}" stroke="${ol}" stroke-width="1.1"/><circle cx="12" cy="72" r="1.4" fill="${s.eyes ?? "#2a2230"}"/><path d="M5 77 L14 78" stroke="${ol}" stroke-width="0.8"/>`;
    }
  }
  return out;
}

/** Fish, sharks and whales, side on and swimming: the figure floats in its water. */
function fish(s: MonsterSpec, c: Ctx): string {
  const skin = s.skin;
  const ol = line(skin);
  const fill = c.g(skin, "skin");
  const k = s.kind ?? "fish";
  const belly = s.pattern ?? shade(skin, 0.45);
  const eye = s.eyes ?? "#1e1a22";
  let out = "";
  const deep = k === "piranha" ? 1.5 : k === "sturgeon" ? 0.75 : k === "sperm" || k === "orca" ? 1.15 : 1;
  const top = f1(56 - 16 * deep);
  const bot = f1(56 + 15 * deep);
  // Bubbles rising.
  for (const [x, y, r] of [[18, 26, 1.8], [24, 18, 1.2], [14, 12, 1.4]] as const) out += `<circle cx="${x}" cy="${y}" r="${r}" fill="none" stroke="#bfe6ff" stroke-width="0.8" opacity="0.7"/>`;
  // The tail: flukes on a whale, a crescent on a shark, a fan on a fish.
  const whale = k === "orca" || k === "sperm" || k === "narwhal";
  if (whale) out += `<path d="M80 54 Q90 50 92 40 Q96 50 100 48 Q96 56 100 64 Q94 62 92 72 Q90 60 80 58 Z" fill="${c.g(shade(skin, -0.1), "fin")}" stroke="${ol}" stroke-width="1" stroke-linejoin="round"/>`;
  else if (k === "shark") out += `<path d="M80 54 L98 30 Q94 50 98 74 L80 58 Z" fill="${c.g(shade(skin, -0.1), "fin")}" stroke="${ol}" stroke-width="1" stroke-linejoin="round"/>`;
  else out += `<path d="M80 55 L98 ${k === "sturgeon" ? 38 : 40} Q94 56 98 72 Z" fill="${c.g(shade(skin, -0.1), "fin")}" stroke="${ol}" stroke-width="1" stroke-linejoin="round"/>${[44, 52, 64].map((y) => `<path d="M84 56 L96 ${y}" stroke="${ol}" stroke-width="0.6" opacity="0.6"/>`).join("")}`;
  // Fins on the back.
  if (k === "shark" || k === "orca") out += `<path d="M44 ${f1(+top + 2)} L${k === "orca" ? 54 : 56} ${k === "orca" ? 12 : 22} L64 ${f1(+top + 3)} Z" fill="${c.g(shade(skin, -0.1), "fin")}" stroke="${ol}" stroke-width="1" stroke-linejoin="round"/>`;
  else if (k === "rockfish") for (let i = 0; i < 7; i++) out += `<path d="M${40 + i * 5} ${f1(+top + 2)} L${42 + i * 5} ${f1(+top - 10 + (i % 2) * 2)} L${44 + i * 5} ${f1(+top + 2)}" fill="${shade(belly, -0.1)}" stroke="${ol}" stroke-width="0.8"/>`;
  else if (!whale) out += `<path d="M42 ${f1(+top + 2)} Q54 ${f1(+top - 14)} 68 ${f1(+top + 4)} Z" fill="${c.g(shade(skin, -0.1), "fin")}" stroke="${ol}" stroke-width="1"/>`;
  else if (k !== "sperm") out += `<path d="M54 ${f1(+top + 2)} Q60 ${f1(+top - 6)} 66 ${f1(+top + 3)} Z" fill="${shade(skin, -0.1)}" stroke="${ol}" stroke-width="0.9"/>`;
  // The body.
  let body: string;
  if (k === "sperm") body = `M4 ${top} Q4 ${f1(+top - 4)} 20 ${f1(+top - 4)} L50 ${top} Q76 ${f1(+top + 8)} 84 56 Q74 ${bot} 50 ${bot} L16 ${bot} Q6 ${bot} 6 ${f1(+bot - 8)} Z`;
  else if (k === "shark") body = `M2 58 Q16 ${top} 48 ${top} Q74 ${f1(+top + 4)} 84 56 Q74 ${bot} 48 ${bot} Q18 ${bot} 2 58 Z`;
  else body = `M${k === "sturgeon" ? 2 : 8} 56 Q${k === "piranha" ? 14 : 22} ${top} 52 ${top} Q76 ${f1(+top + 4)} 84 56 Q76 ${bot} 52 ${bot} Q22 ${bot} ${k === "sturgeon" ? 2 : 8} 56 Z`;
  out += `<path d="${body}" fill="${fill}" stroke="${ol}" stroke-width="1.2" stroke-linejoin="round"/>`;
  // Belly and markings.
  if (k === "orca") out += `<path d="M14 62 Q40 ${f1(+bot + 2)} 70 62 Q44 66 14 62 Z" fill="${belly}"/><ellipse cx="26" cy="48" rx="6" ry="3" fill="${belly}"/><path d="M60 46 Q66 42 72 48 Q66 50 60 46 Z" fill="${shade(belly, -0.25)}"/>`;
  else if (k === "narwhal") for (const [x, y] of [[30, 48], [42, 52], [56, 46], [66, 54], [48, 60], [36, 58], [60, 62]] as const) out += `<circle cx="${x}" cy="${y}" r="2" fill="${belly}" opacity="0.7"/>`;
  else if (k === "sturgeon") for (let x = 20; x <= 76; x += 7) out += `<path d="M${x} 50 l3 -3 l3 3 l-3 3 Z M${x + 2} 62 l2 -2 l2 2 l-2 2 Z" fill="${belly}"/>`;
  else if (k === "rockfish") for (const [x, y, r] of [[30, 52, 3], [44, 48, 2.4], [56, 58, 3.2], [68, 52, 2], [38, 62, 2.2]] as const) out += `<circle cx="${x}" cy="${y}" r="${r}" fill="${belly}" opacity="0.8"/>`;
  else if (k === "bass") out += `<path d="M14 56 Q44 52 80 56" stroke="${shade(skin, -0.35)}" stroke-width="2.4" fill="none" stroke-dasharray="5 2"/><path d="M14 60 Q44 ${f1(+bot - 2)} 78 60" stroke="${belly}" stroke-width="5" fill="none" opacity="0.6"/>`;
  else if (k === "sperm") for (let i = 0; i < 4; i++) out += `<path d="M${30 + i * 12} 44 q2 6 0 12" stroke="${shade(skin, -0.3)}" stroke-width="0.8" fill="none"/>`;
  else out += `<path d="M${k === "shark" ? 8 : 14} 60 Q44 ${f1(+bot + 1)} 78 60 Q44 ${f1(+bot - 5)} ${k === "shark" ? 8 : 14} 60 Z" fill="${belly}" opacity="0.8"/>`;
  if (k === "shark") for (const x of [30, 34, 38]) out += `<path d="M${x} 50 q-2 5 0 10" stroke="${ol}" stroke-width="0.9" fill="none"/>`;
  // A pectoral fin.
  out += `<path d="M30 62 Q34 ${f1(+bot + 10)} 44 64 Z" fill="${c.g(shade(skin, -0.15), "fin")}" stroke="${ol}" stroke-width="0.9"/>`;
  // The face: eye, mouth and whatever the kind has.
  const ex = k === "sperm" ? 26 : k === "shark" ? 16 : 18;
  out += `<circle cx="${ex}" cy="${k === "sperm" ? 58 : 52}" r="${k === "piranha" ? 3 : 2.2}" fill="${k === "shark" || whale ? eye : "#f4eedc"}"/>${k === "shark" || whale ? "" : `<circle cx="${ex}" cy="52" r="1.2" fill="${eye}"/>`}`;
  if (k === "shark") out += `<path d="M6 62 Q14 66 24 62" stroke="${ol}" stroke-width="1" fill="none"/>${[9, 13, 17, 21].map((x) => `<path d="M${x} 63 l1 2.6 l1 -2.6" fill="#f4eedc"/>`).join("")}`;
  else if (k === "piranha") out += `<path d="M4 58 Q12 66 22 62" stroke="${ol}" stroke-width="1" fill="none"/>${[6, 10, 14, 18].map((x) => `<path d="M${x} 61 l1.4 -3 l1.4 3" fill="#f4eedc"/>`).join("")}`;
  else if (k === "sperm") out += `<path d="M8 ${f1(+bot - 6)} L28 ${f1(+bot - 4)}" stroke="${ol}" stroke-width="1.2"/>${[10, 14, 18, 22].map((x) => `<path d="M${x} ${f1(+bot - 6)} l1 -2.4 l1 2.4" fill="#f4eedc"/>`).join("")}`;
  else out += `<path d="M${k === "sturgeon" ? 6 : 10} 58 Q16 60 20 57" stroke="${ol}" stroke-width="1" fill="none"/>`;
  if (k === "catfish" || k === "sturgeon") for (const [x2, y2] of (k === "catfish" ? [[0, 70], [2, 76], [0, 52]] : [[4, 66], [8, 68]]) as [number, number][]) out += `<path d="M12 59 Q8 64 ${x2} ${y2}" stroke="${ol}" stroke-width="1.2" fill="none" stroke-linecap="round"/>`;
  if (k === "narwhal") out += `<path d="M14 54 L0 41 L13 58 Z" fill="${c.g(s.horns ?? "#f4eedc", "horn")}" stroke="${line(s.horns ?? "#f4eedc")}" stroke-width="0.8"/>${[0, 1, 2].map((i) => `<path d="M${9 - i * 3.6} ${50.5 - i * 3.2} l1.6 3" stroke="${line(s.horns ?? "#f4eedc")}" stroke-width="0.7"/>`).join("")}`;
  if (whale && k !== "narwhal") out += `<path d="M${k === "sperm" ? 14 : 34} ${f1(+top + 1)} q-3 -6 -6 -8 m6 8 q2 -7 6 -9" stroke="#bfe6ff" stroke-width="1.2" fill="none" opacity="0.8"/>`;
  return out;
}

/** An octopus or a squid: a soft mantle and arms reaching out. */
function cephalopod(s: MonsterSpec, c: Ctx): string {
  const skin = s.skin;
  const ol = line(skin);
  const fill = c.g(skin, "skin");
  const eye = s.eyes ?? "#ffd166";
  const sucker = shade(skin, 0.4);
  let out = "";
  const arm = (d: string, w: number) => `<path d="${d}" fill="none" stroke="${ol}" stroke-width="${w + 2}" stroke-linecap="round"/><path d="${d}" fill="none" stroke="${skin}" stroke-width="${w}" stroke-linecap="round"/><path d="${d}" fill="none" stroke="${sucker}" stroke-width="${f1(w * 0.35)}" stroke-dasharray="0.1 ${f1(w * 0.9)}" stroke-linecap="round"/>`;
  if (s.kind === "squid") {
    // A long mantle pointing up with fins, eight arms and two long tentacles with clubs.
    for (const d of ["M44 62 Q30 78 14 74 Q6 70 10 62", "M56 62 Q72 82 90 78 Q98 74 92 66"]) out += arm(d, 3.2);
    for (const [x2, y2] of [[30, 94], [40, 96], [48, 96], [56, 96], [64, 96], [72, 92]] as const) out += arm(`M50 64 Q${f1((50 + x2) / 2 + (x2 < 50 ? -6 : 6))} 80 ${x2} ${y2}`, 4);
    for (const [x, y] of [[10, 62], [92, 66]] as const) out += `<ellipse cx="${x}" cy="${y}" rx="5" ry="3.4" fill="${fill}" stroke="${ol}" stroke-width="0.9"/>`;
    out += `<path d="M50 2 L64 16 L60 22 Q62 46 58 60 Q50 66 42 60 Q38 46 40 22 L36 16 Z" fill="${fill}" stroke="${ol}" stroke-width="1.2" stroke-linejoin="round"/>`;
    out += `<path d="M44 26 Q50 40 46 56" stroke="${shade(skin, 0.3)}" stroke-width="2.4" fill="none" opacity="0.6"/>`;
    out += `<circle cx="43" cy="56" r="4" fill="#f4eedc" stroke="${ol}" stroke-width="0.8"/><circle cx="57" cy="56" r="4" fill="#f4eedc" stroke="${ol}" stroke-width="0.8"/><circle cx="43" cy="56" r="2" fill="${eye}"/><circle cx="57" cy="56" r="2" fill="${eye}"/>`;
    return out;
  }
  // An octopus: a great domed head, arms curling out across the floor.
  const arms = ["M40 54 Q20 60 14 78 Q10 92 22 90", "M44 58 Q30 76 34 92", "M50 60 Q48 80 54 94", "M56 58 Q70 74 66 92", "M60 54 Q82 60 86 78 Q90 92 78 90", "M38 50 Q12 46 6 62", "M62 50 Q88 46 94 62", "M52 58 Q60 82 46 92"];
  arms.forEach((d, i) => (out += arm(d, i > 4 ? 4.4 : 5.6)));
  out += `<path d="M28 44 Q24 8 50 6 Q76 8 72 44 Q66 58 50 58 Q34 58 28 44 Z" fill="${fill}" stroke="${ol}" stroke-width="1.3"/>`;
  out += `<path d="M38 16 Q44 10 52 12" stroke="#ffffff" stroke-width="2.4" fill="none" opacity="0.3" stroke-linecap="round"/>`;
  for (const [x, y, r] of [[40, 30, 2], [58, 24, 2.6], [62, 38, 1.8], [46, 22, 1.4]] as const) out += `<circle cx="${x}" cy="${y}" r="${r}" fill="${shade(skin, -0.2)}" opacity="0.7"/>`;
  for (const x of [38, 62]) out += `<ellipse cx="${x}" cy="46" rx="5" ry="4" fill="#f4eedc" stroke="${ol}" stroke-width="0.9"/><rect x="${x - 3}" y="45" width="6" height="2" rx="1" fill="${eye}"/>`;
  return out;
}

/** A great flesh-eater on two legs: huge jaws, a heavy hind leg, little arms, a tail held out behind. */
function biped(s: MonsterSpec, c: Ctx): string {
  const skin = s.skin;
  const ol = line(skin);
  const fill = c.g(skin, "skin");
  const far = shade(skin, -0.25);
  const eye = s.eyes ?? "#ffd166";
  let out = "";
  out += `<path d="M60 50 Q84 46 99 60 Q90 62 64 66 Z" fill="${fill}" stroke="${ol}" stroke-width="1.1" stroke-linejoin="round"/>`;
  out += capsule(62, 60, 66, 82, 10, c.g(far, "legb"), line(far)) + capsule(66, 82, 60, 92, 6, c.g(far, "legb"), line(far)) + `<path d="M52 95 L62 89 L66 95 Z" fill="${far}" stroke="${line(far)}" stroke-width="0.8"/>`;
  out += `<path d="M28 40 Q40 30 60 42 Q72 50 68 64 Q60 74 46 68 Q32 60 28 40 Z" fill="${fill}" stroke="${ol}" stroke-width="1.2"/>`;
  if (s.pattern) for (const [x, y] of [[44, 42], [52, 46], [60, 50], [48, 52], [56, 58]] as const) out += `<path d="M${x} ${y} l4 -2" stroke="${s.pattern}" stroke-width="2.4" stroke-linecap="round" opacity="0.8"/>`;
  out += `<path d="M34 52 Q48 66 64 64" stroke="${shade(skin, 0.3)}" stroke-width="3" fill="none" opacity="0.4"/>`;
  out += capsule(54, 58, 50, 80, 11, c.g(skin, "leg"), ol) + capsule(50, 80, 44, 92, 6.5, c.g(skin, "leg"), ol) + `<path d="M34 96 L44 88 L50 96 Z" fill="${skin}" stroke="${ol}" stroke-width="0.9"/><path d="M34 96 l-2 0 M40 96 l-1 0" stroke="#f0ead8" stroke-width="2" stroke-linecap="round"/>`;
  out += `<path d="M32 50 L26 58 L22 56" fill="none" stroke="${ol}" stroke-width="3.6" stroke-linecap="round" stroke-linejoin="round"/><path d="M32 50 L26 58 L22 56" fill="none" stroke="${skin}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>`;
  // The head: a long skull, the jaws open.
  out += `<path d="M34 34 Q30 16 14 16 Q2 18 2 26 L4 30 L24 30 Q30 30 34 34 Z" fill="${fill}" stroke="${ol}" stroke-width="1.2" stroke-linejoin="round"/>`;
  out += `<path d="M34 36 Q26 42 8 42 Q4 40 6 36 L26 34 Z" fill="${fill}" stroke="${ol}" stroke-width="1.1" stroke-linejoin="round"/><path d="M5 30 L26 32 L8 40 Z" fill="#5a1a1e"/>`;
  for (const x of [7, 11, 15, 19, 23]) out += `<path d="M${x} 30 l1.2 3 l1.2 -3" fill="#f4eedc"/><path d="M${x + 1} 39 l1.2 -2.6 l1.2 2.6" fill="#f4eedc"/>`;
  out += `<circle cx="20" cy="22" r="2.2" fill="${eye}"/><circle cx="20" cy="22" r="4.6" fill="${eye}" opacity="0.22"/><path d="M14 19 L24 18" stroke="${ol}" stroke-width="1.4" stroke-linecap="round"/>`;
  return out;
}

/** A giant crab: a broad shell, great claws raised, eyes on stalks. */
function giantCrab(s: MonsterSpec, c: Ctx): string {
  const skin = s.skin;
  const ol = line(skin);
  const fill = c.g(skin, "skin");
  const eye = s.eyes ?? "#1e1a22";
  let out = "";
  for (let i = 0; i < 3; i++) for (const d of [-1, 1]) out += `<path d="M${50 + d * 18} ${70 + i * 3} Q${50 + d * (32 + i * 4)} ${60 + i * 4} ${50 + d * (38 + i * 4)} ${94}" fill="none" stroke="${ol}" stroke-width="4.4" stroke-linecap="round"/><path d="M${50 + d * 18} ${70 + i * 3} Q${50 + d * (32 + i * 4)} ${60 + i * 4} ${50 + d * (38 + i * 4)} ${94}" fill="none" stroke="${shade(skin, 0.1)}" stroke-width="2.6" stroke-linecap="round"/>`;
  out += `<path d="M18 70 Q20 50 50 48 Q80 50 82 70 Q72 84 50 84 Q28 84 18 70 Z" fill="${fill}" stroke="${ol}" stroke-width="1.3"/>`;
  if (s.pattern) out += `<path d="M28 62 Q50 54 72 62" stroke="${s.pattern}" stroke-width="2.4" fill="none" opacity="0.7"/>${[36, 50, 64].map((x) => `<circle cx="${x}" cy="70" r="2" fill="${s.pattern}" opacity="0.7"/>`).join("")}`;
  for (const d of [-1, 1]) {
    out += capsule(50 + d * 22, 62, 50 + d * 30, 42, 6, fill, ol) + capsule(50 + d * 30, 42, 50 + d * 22, 30, 6, fill, ol);
    out += `<path d="M${50 + d * 22} 30 Q${50 + d * 34} 14 ${50 + d * 22} 8 Q${50 + d * 14} 14 ${50 + d * 18} 24 Q${50 + d * 10} 24 ${50 + d * 12} 30 Q${50 + d * 18} 36 ${50 + d * 22} 30 Z" fill="${fill}" stroke="${ol}" stroke-width="1.2" stroke-linejoin="round"/>`;
    out += `<path d="M${50 + d * 6} 50 L${50 + d * 8} 40" stroke="${ol}" stroke-width="2" stroke-linecap="round"/><circle cx="${50 + d * 8}" cy="39" r="2.6" fill="${eye}"/>`;
  }
  out += `<path d="M44 80 l2 3 l2 -3 l2 3 l2 -3 l2 3" stroke="${ol}" stroke-width="0.9" fill="none"/>`;
  return out;
}

/** An elemental of air, fire or water (earth is a figure of stone): a whirlwind, a pillar of flame, a rearing wave. */
function elemental(s: MonsterSpec, c: Ctx): string {
  const skin = s.skin;
  const eye = s.eyes ?? "#ffffff";
  const hi = s.pattern ?? shade(skin, 0.45);
  let out = "";
  if (s.kind === "whirlwind") {
    for (let i = 0; i < 9; i++) {
      const y = 12 + i * 9.4;
      const rx = 38 - i * 3.6;
      const cx = 50 + Math.sin(i * 0.9) * 4;
      out += `<ellipse cx="${f1(cx)}" cy="${f1(y)}" rx="${f1(rx)}" ry="${f1(4 + (8 - i) * 0.3)}" fill="none" stroke="${i % 2 ? hi : skin}" stroke-width="${f1(3.2 - i * 0.2)}" opacity="${f1(0.85 - i * 0.04)}"/>`;
    }
    for (const [x, y] of [[20, 30], [80, 22], [74, 46], [26, 54], [62, 70]] as const) out += `<path d="M${x} ${y} l3 -2 l1 3 Z" fill="#8a7a62" opacity="0.8"/>`;
    out += eyesAt(50, 22, 8, 2.2, eye, true);
    return out;
  }
  if (s.kind === "flame") {
    out += `<path d="M18 94 Q10 70 24 54 Q20 36 34 20 Q36 34 44 32 Q42 14 54 2 Q58 20 66 22 Q72 12 76 18 Q72 30 80 40 Q92 58 82 94 Z" fill="${c.g(skin, "skin")}" stroke="${shade(skin, -0.3)}" stroke-width="1"/>`;
    out += `<path d="M30 94 Q24 74 36 60 Q36 48 46 38 Q48 50 56 46 Q58 34 64 30 Q64 46 70 54 Q78 70 70 94 Z" fill="${hi}"/>`;
    out += `<path d="M40 94 Q36 80 46 70 Q50 78 54 72 Q58 82 60 94 Z" fill="#fff6d0"/>`;
    for (const [x, y, r] of [[22, 30, 1.6], [86, 34, 1.4], [16, 50, 1.2], [70, 8, 1.4]] as const) out += `<circle cx="${x}" cy="${y}" r="${r}" fill="${hi}"/>`;
    out += `<path d="M40 50 l7 3 M60 50 l-7 3" stroke="#3a1408" stroke-width="2.4" stroke-linecap="round"/><path d="M44 64 Q50 70 56 64 Q50 66 44 64 Z" fill="#3a1408"/>`;
    return out;
  }
  // A wave: a curling crest of water, foam along its lip.
  out += `<path d="M4 94 Q6 70 24 54 Q36 24 66 16 Q92 14 94 34 Q84 26 72 32 Q86 40 80 52 Q70 44 62 50 Q74 70 96 94 Z" fill="${c.g(skin, "skin")}" stroke="${shade(skin, -0.35)}" stroke-width="1.1"/>`;
  out += `<path d="M24 54 Q36 24 66 16 Q92 14 94 34 Q84 26 72 32" fill="none" stroke="${hi}" stroke-width="4" stroke-linecap="round"/>`;
  for (const [x, y, r] of [[70, 12, 2.4], [80, 10, 1.8], [90, 18, 2], [60, 14, 1.4]] as const) out += `<circle cx="${x}" cy="${y}" r="${r}" fill="${hi}"/>`;
  out += `<path d="M14 80 Q30 70 46 78 M30 88 Q46 80 62 88" stroke="${hi}" stroke-width="1.6" fill="none" opacity="0.6"/>`;
  out += eyesAt(44, 50, 7, 2.4, eye, true);
  return out;
}

/** A dragon turtle: a great domed shell, a dragon's head on a long neck, flippers. */
function dragonTurtle(s: MonsterSpec, c: Ctx): string {
  const skin = s.skin;
  const ol = line(skin);
  const fill = c.g(skin, "skin");
  const shell = s.pattern ?? "#7a6a3a";
  const horn = s.horns ?? "#d8d0b8";
  const eye = s.eyes ?? "#ffd166";
  let out = "";
  out += `<path d="M84 76 Q98 78 96 90 Q90 86 82 86 Z" fill="${fill}" stroke="${ol}" stroke-width="1"/>`;
  for (const x of [36, 74]) out += `<path d="M${x} 80 Q${x - 8} 94 ${x + 4} 95 Q${x + 12} 92 ${x + 8} 80 Z" fill="${shade(skin, -0.2)}" stroke="${ol}" stroke-width="1"/>`;
  out += `<path d="M22 84 Q20 36 58 32 Q94 34 92 84 Z" fill="${c.g(shell, "shell")}" stroke="${line(shell)}" stroke-width="1.4"/>`;
  for (const [x, y] of [[40, 52], [58, 44], [76, 52], [48, 70], [68, 70], [32, 72], [84, 72]] as const) out += `<path d="M${x - 7} ${y} L${x - 4} ${y - 6} L${x + 4} ${y - 6} L${x + 7} ${y} L${x + 4} ${y + 6} L${x - 4} ${y + 6} Z" fill="${shade(shell, 0.15)}" stroke="${line(shell)}" stroke-width="0.9"/><path d="M${x} ${y - 4} l-2 -6 l4 0 Z" fill="${horn}"/>`;
  out += `<path d="M20 84 Q56 92 94 84" stroke="${shade(shell, -0.3)}" stroke-width="3" fill="none"/>`;
  for (const x of [28, 62]) out += `<path d="M${x} 82 Q${x - 10} 96 ${x + 2} 96 Q${x + 12} 94 ${x + 10} 82 Z" fill="${fill}" stroke="${ol}" stroke-width="1"/>`;
  const neck = "M28 66 Q14 58 16 38";
  out += `<path d="${neck}" fill="none" stroke="${ol}" stroke-width="13" stroke-linecap="round"/><path d="${neck}" fill="none" stroke="${skin}" stroke-width="10.6" stroke-linecap="round"/>`;
  out += `<path d="M18 26 L26 12 L21 28 Z M13 25 L15 10 L10 26 Z" fill="${c.g(horn, "horn")}" stroke="${line(horn)}" stroke-width="0.8" stroke-linejoin="round"/>`;
  out += `<path d="M24 34 Q23 23 14 23 Q6 23 2 29 L0 33 Q0 39 6 39 L14 40 Q24 40 24 34 Z" fill="${fill}" stroke="${ol}" stroke-width="1.1" stroke-linejoin="round"/>`;
  out += `<path d="M2 35 L16 36" stroke="${ol}" stroke-width="0.9"/><circle cx="12" cy="29" r="1.6" fill="${eye}"/><circle cx="12" cy="29" r="3.6" fill="${eye}" opacity="0.25"/>`;
  if (s.breath) out += breathCloud(c, s.breath, [[2, 44, 6], [6, 52, 5]]);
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
    case "fish":
      body = fish(spec, c);
      break;
    case "cephalopod":
      body = cephalopod(spec, c);
      break;
    case "biped":
      body = biped(spec, c);
      break;
    default:
      body = humanoid(spec, c);
  }
  // Shade the flat fills the builders left (teeth, claws, horns, gear, patterns) as the skin is
  // shaded. Eyes and other small marks keep their colour, so they still glint.
  const shaded = shadeFills(body, `${c.id}-sh`, smallMark);
  c.defs.push(shaded.defs);
  body = shaded.body;
  const floating = spec.body === "fish" || (spec.body === "flyer" && spec.kind !== "cockatrice") || (spec.body === "insect" && (spec.kind === "bee" || spec.kind === "fly")) || spec.wings === "insect" || spec.garb === "shroud";
  const wide = spec.body === "quadruped" || spec.body === "lizard" || spec.body === "dragon" || spec.body === "hydra" || spec.body === "biped" || spec.body === "cephalopod";
  // A soft contact shadow, darkest under the feet.
  if (!floating) c.defs.push(radial(`${c.id}-shadow`, "#000000", "#000000", 0.5, 0));
  const shadow = floating ? "" : `<ellipse cx="50" cy="95" rx="${wide ? 27 : 15}" ry="1.7" fill="#101321" opacity=".32"/><ellipse cx="50" cy="95" rx="${wide ? 42 : spec.body === "blob" || spec.body === "cube" ? 34 : 27}" ry="4.6" fill="url(#${c.id}-shadow)"/>`;
  let wrap = body;
  // A blink dog or warp beast: a faint double where it seems to be, or was a moment ago.
  if (spec.afterimage) wrap = `<g opacity="0.26" transform="translate(-12 -3)">${body}</g>${body}`;
  if (spec.ghost) {
    c.defs.push(`<filter id="${c.id}-blur" x="-20%" y="-20%" width="140%" height="140%"><feGaussianBlur stdDeviation="1.6"/></filter>`);
    wrap = `<g opacity="0.78" filter="url(#${c.id}-blur)">${body}</g>`;
  }
  if (spec.faint) {
    c.defs.push(`<filter id="${c.id}-shimmer" x="-20%" y="-20%" width="140%" height="140%"><feGaussianBlur stdDeviation="0.9"/></filter>`);
    wrap = `<g opacity="0.38" filter="url(#${c.id}-shimmer)">${body}</g><g opacity="0.5" fill="none">${body.replace(/fill="[^"]*"/g, 'fill="none"')}</g>`;
  }
  if (spec.crystal) wrap = `<g opacity="0.82">${body}</g><path d="M40 40 L50 52 L60 40 M44 70 L50 60 L56 70" stroke="#ffffff" stroke-width="0.8" fill="none" opacity="0.8"/><path d="M30 22 l2 -5 l2 5 l5 2 l-5 2 l-2 5 l-2 -5 l-5 -2 Z" fill="#ffffff" opacity="0.9"/>`;
  const aura = spec.glow && spec.body === "humanoid" ? `<ellipse cx="50" cy="55" rx="34" ry="44" fill="url(#${c.id}-aura)"/>` : "";
  if (aura) c.defs.push(radial(`${c.id}-aura`, spec.glow!, spec.glow!, 0.35, 0));
  const flip = opts.fleeing ? ` transform="translate(100 0) scale(-1 1)"` : "";
  return `<defs>${c.defs.join("")}</defs>${aura}${shadow}<g${flip}>${wrap}</g>`;
}

/** A mark too small to shade, or meant to glow: an eye, a stud, a glint, anything faded. */
function smallMark(tag: string): boolean {
  if (/\sopacity="/.test(tag)) return true;
  const r = /\s(?:r|rx)="([\d.]+)"/.exec(tag);
  return !!r && /^<(circle|ellipse)\b/.test(tag) && Number(r[1]) < 2.6;
}

/** The crop of the figure shown inside an icon or smallpic. */
function iconBox(spec: MonsterSpec): [number, number, number] {
  if (spec.body === "humanoid") return spec.hunch ? [16, 4, 68] : [17, 0, 66];
  if (spec.body === "skeleton") return [17, 2, 66];
  if (spec.body === "quadruped") return spec.kind === "rodent" ? [0, 40, 70] : ["horse", "deer", "camel", "hippogriff", "griffon", "centaur"].includes(spec.kind ?? "") || spec.wings ? [0, 4, 96] : [0, 22, 80];
  if (spec.body === "fish") return [0, 8, 100];
  if (spec.body === "cephalopod" || spec.body === "biped") return [0, 2, 98];
  if (spec.body === "serpent") return [14, 8, 76];
  if (spec.body === "lizard") return [0, 40, 70];
  if (spec.body === "dragon") return spec.kind === "turtle" ? [0, 8, 100] : [0, 2, 98];
  if (spec.body === "hydra") return [4, 8, 90];
  return [4, 14, 92];
}

/** Whether a family has a face to talk to: a humanoid or a skeleton, drawn as a bust. */
export function speaks(family: string): boolean {
  const b = specFor(monsterRef(family).id ?? family).body;
  return b === "humanoid" || b === "skeleton";
}

/** Dust in the light behind a portrait's subject, placed the same way each time for a family. */
function portraitMotes(seed: string, c: string): string {
  let n = hash(`pm${seed}`) || 1;
  const next = () => ((n = (n * 16807) % 2147483647), n / 2147483647);
  let out = "";
  for (let i = 0; i < 9; i++) out += `<circle cx="${f1(10 + next() * 76)}" cy="${f1(8 + next() * 50)}" r="${(0.4 + next() * 0.5).toFixed(2)}" fill="${mix(c, "#fff4dc", 0.7)}" opacity="${(0.2 + next() * 0.35).toFixed(2)}"/>`;
  return out;
}

/** A square head-and-shoulders portrait of a monster, for NPC dialogs: humanoids close up. */
export function monsterPortrait(family: string, size = 96): string {
  const close = monsterRef(family) ? undefined : cameo(family);
  const { markup, spec } = figureMarkup(family);
  const humanish = spec.body === "humanoid" || spec.body === "skeleton";
  const drop = spec.hunch ? 6 : 0;
  const [x, y, w] = humanish ? [22, Math.max(-6, drop - 4 - (spec.horns || spec.snakes || spec.crest ? 6 : 0)), 56] : iconBox(spec);
  const bg = mix(spec.skin, "#1b1826", 0.75);
  const id = uniq(`mp-${family}`);
  const fin = frameFinish(id, 96, 96, 4);
  return svg(
    "0 0 96 96",
    `<defs>${fin.defs}<radialGradient id="${id}-bg" cx="38%" cy="30%" r="80%"><stop offset="0" stop-color="${mix(shade(bg, 0.32), "#ffd9a0", 0.12)}"/><stop offset="0.6" stop-color="${bg}"/><stop offset="1" stop-color="${shade(bg, -0.45)}"/></radialGradient><clipPath id="${id}-clip"><rect width="96" height="96" rx="4"/></clipPath>
    <radialGradient id="${id}-back"><stop offset="0" stop-color="${mix(spec.skin, "#ffe6b8", 0.6)}" stop-opacity="0.38"/><stop offset="1" stop-color="${mix(spec.skin, "#ffe6b8", 0.6)}" stop-opacity="0"/></radialGradient>
    <linearGradient id="${id}-fall" x1="0" y1="0" x2="0" y2="1"><stop offset="0.55" stop-color="#0a0814" stop-opacity="0"/><stop offset="1" stop-color="#0a0814" stop-opacity="0.45"/></linearGradient>
    <filter id="${id}-lift" x="-10%" y="-10%" width="120%" height="120%"><feDropShadow dx="1.2" dy="1.6" stdDeviation="1.6" flood-color="#05040a" flood-opacity="0.55"/></filter></defs>
    <rect width="96" height="96" rx="4" fill="url(#${id}-bg)"/><g clip-path="url(#${id}-clip)">${setting(family)}<circle cx="46" cy="${humanish ? 34 : 44}" r="38" fill="url(#${id}-back)"/>${portraitMotes(family, spec.skin)}<g filter="url(#${id}-lift)"><svg x="0" y="0" width="96" height="96" viewBox="${close ? '0 0 100 100' : [x, y, w, w].join(' ')}">${close ?? markup}</svg></g><rect width="96" height="96" fill="url(#${id}-fall)"/></g>${fin.over}`,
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
  const ringC = ring ?? shade(spec.skin, -0.2);
  return svg(
    "0 0 64 64",
    `<defs><radialGradient id="${id}-bg" cx="40%" cy="30%" r="75%"><stop offset="0" stop-color="${mix(shade(bg, 0.3), "#ffd9a0", 0.1)}"/><stop offset="1" stop-color="${shade(bg, -0.4)}"/></radialGradient><clipPath id="${id}-clip"><circle cx="32" cy="32" r="29"/></clipPath>
    <linearGradient id="${id}-ring" x1="0.2" y1="0" x2="0.8" y2="1"><stop offset="0" stop-color="${mix(ringC, "#fff6e6", 0.4)}"/><stop offset="0.45" stop-color="${ringC}"/><stop offset="1" stop-color="${shade(ringC, -0.45)}"/></linearGradient>
    <radialGradient id="${id}-in" cx="50%" cy="50%" r="50%"><stop offset="0.76" stop-color="#000" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity="0.45"/></radialGradient></defs>
    <circle cx="32" cy="33" r="31" fill="#000" opacity="0.28"/><circle cx="32" cy="32" r="31" fill="url(#${id}-ring)"/><circle cx="32" cy="32" r="30" fill="none" stroke="${shade(ringC, -0.35)}" stroke-width="0.7" opacity="0.7"/><circle cx="32" cy="32" r="29" fill="url(#${id}-bg)"/>
    <g clip-path="url(#${id}-clip)"><svg x="3" y="3" width="58" height="58" viewBox="${x} ${y} ${w} ${w}">${markup}</svg><circle cx="32" cy="32" r="29" fill="url(#${id}-in)"/></g>
    <circle cx="32" cy="32" r="29" fill="none" stroke="rgba(0,0,0,.4)" stroke-width="1.2"/>
    <path d="M6.5 24 A27 27 0 0 1 57.5 24" fill="none" stroke="#fff" stroke-opacity="0.3" stroke-width="1.4" stroke-linecap="round"/><path d="M5 22 A29 29 0 0 1 22 4.6" fill="none" stroke="#fff" stroke-opacity="0.45" stroke-width="1.1" stroke-linecap="round"/><circle cx="32" cy="32" r="31" fill="none" stroke="rgba(0,0,0,.4)" stroke-width="1"/>`,
    size,
  );
}

/** The 3D view's sprite: the figure markup in a 100-unit box, with its size beside a man. */
export function monsterSprite(family: string, fleeing = false): { markup: string; scale: number } {
  const { markup, spec } = figureMarkup(family, { fleeing });
  return { markup, scale: spec.scale };
}

/** A framed small picture of a monster family: the encounter panel's portrait. */
/** The back wall of a smallpic: faint courses of stone, laid out the same way each time for a family. */
function smallpicStones(seed: string, w: number, h: number): string {
  let n = hash(seed) || 1;
  const next = () => ((n = (n * 16807) % 2147483647), n / 2147483647);
  let out = "";
  for (let y = 0, row = 0; y < h * 0.78; y += 13, row++)
    for (let x = row % 2 ? -12 : 0; x < w; ) {
      const bw = 20 + next() * 14;
      const bh = Math.min(13, h * 0.78 - y) - 1.6;
      if (bh > 2) out += `<rect x="${f1(x + 0.8)}" y="${f1(y + 0.8)}" width="${f1(bw - 1.6)}" height="${f1(bh)}" rx="1.4" fill="#fff" opacity="${(0.025 + next() * 0.03).toFixed(3)}"/><path d="M${f1(x + 2)} ${f1(y + bh + 0.6)} L${f1(x + bw - 2)} ${f1(y + bh + 0.6)}" stroke="#000" stroke-opacity="0.25" stroke-width="0.8"/>`;
      x += bw;
    }
  return out;
}

/** Flagstones on a smallpic's floor, their joints running toward the back. */
function smallpicFlags(w: number, h: number): string {
  const y0 = h * 0.78;
  let out = "";
  for (let i = -4; i <= 4; i++) out += `<path d="M${f1(w / 2 + i * w * 0.09)} ${f1(y0)} L${f1(w / 2 + i * w * 0.2)} ${h}" stroke="#000" stroke-opacity="0.3" stroke-width="0.8"/>`;
  for (const t of [0.3, 0.65]) out += `<path d="M0 ${f1(y0 + (h - y0) * t)} L${w} ${f1(y0 + (h - y0) * t)}" stroke="#000" stroke-opacity="0.25" stroke-width="0.8"/>`;
  return out;
}

/** Dust hanging in the light round the creature. */
function smallpicMotes(seed: string, w: number, h: number, c: string): string {
  let n = hash(`m${seed}`) || 1;
  const next = () => ((n = (n * 16807) % 2147483647), n / 2147483647);
  let out = "";
  for (let i = 0; i < 12; i++) out += `<circle cx="${f1(w * (0.15 + next() * 0.7))}" cy="${f1(h * (0.15 + next() * 0.55))}" r="${(0.4 + next() * 0.6).toFixed(2)}" fill="${c}" opacity="${(0.25 + next() * 0.4).toFixed(2)}"/>`;
  return out;
}

export function monsterSmallpic(family: string, label = "", w = 160, h = 120): string {
  const close = monsterRef(family) ? undefined : cameo(family);
  const { markup, spec } = figureMarkup(family);
  const id = uniq(`ms-${family}`);
  const glow = mix(spec.skin, "#ffb35c", 0.6);
  const big = Math.min(1.5, Math.max(0.55, spec.scale));
  const fh = close ? Math.min(w, h) : 96 * (0.62 + big * 0.25);
  const fx = (w - fh) / 2;
  const smallFin = frameFinish(id, w, h, 4, 2);
  return svg(
    `0 0 ${w} ${h}`,
    `<defs>${smallFin.defs}<linearGradient id="${id}-wall" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#2a2540"/><stop offset="1" stop-color="#14121f"/></linearGradient><linearGradient id="${id}-floor" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#161422"/><stop offset="1" stop-color="#24203a"/></linearGradient><linearGradient id="${id}-foot" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#000" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity="0.35"/></linearGradient><radialGradient id="${id}-pool"><stop offset="0" stop-color="#000" stop-opacity="0.5"/><stop offset="1" stop-color="#000" stop-opacity="0"/></radialGradient><linearGradient id="${id}-shade" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#0a0812" stop-opacity="0.35"/><stop offset="0.25" stop-color="#0a0812" stop-opacity="0"/></linearGradient>${radial(`${id}-glow`, glow, glow, 0.35, 0)}<clipPath id="${id}-clip"><rect x="2" y="2" width="${w - 4}" height="${h - 4}" rx="4"/></clipPath></defs>
    <g clip-path="url(#${id}-clip)"><rect width="${w}" height="${h}" fill="url(#${id}-wall)"/>
    ${/construct|golem|gargoyle/.test(family) ? smallpicStones(family,w,h) : setting(family,family,w,h*.78)}<path d="M0 ${h * 0.78} L${w} ${h * 0.78} L${w} ${h} L0 ${h} Z" fill="url(#${id}-floor)"/>${smallpicFlags(w, h)}<path d="M0 ${f1(h * 0.78)} L${w} ${f1(h * 0.78)}" stroke="#fff" stroke-opacity="0.1" stroke-width="1"/><rect y="${f1(h * 0.78 - 10)}" width="${w}" height="10" fill="url(#${id}-foot)"/><ellipse cx="${w / 2}" cy="${h * 0.6}" rx="${w * 0.45}" ry="${h * 0.5}" fill="url(#${id}-glow)"/>
    <ellipse cx="${w / 2}" cy="${f1(h - 7)}" rx="${f1(fh * 0.36)}" ry="${f1(4 + big * 2)}" fill="url(#${id}-pool)"/>
    <svg x="${f1(fx)}" y="${f1(h - fh - (close ? 0 : 4))}" width="${f1(fh)}" height="${f1(fh)}" viewBox="0 0 100 100">${close ?? markup}</svg>${smallpicMotes(family, w, h, glow)}<rect width="${w}" height="${h}" fill="url(#${id}-shade)"/></g>
    ${smallFin.over}<rect x="2" y="2" width="${w - 4}" height="${h - 4}" rx="4" fill="none" stroke="#96754d" stroke-width="2.5"/>
    ${label ? `<text x="${w / 2}" y="${h - 9}" text-anchor="middle" fill="#ece8da" font-size="11" font-weight="700" style="paint-order:stroke" stroke="#14121f" stroke-width="3">${esc(label)}</text>` : ""}`,
  );
}
