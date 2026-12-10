// The parametric monster builder (PLAN §2.6). A body archetype (humanoid, quadruped, insect,
// spider, serpent, lizard, flyer, blob, cube or worm) is combined with parts (heads, garb, weapons,
// wings, tails) and a palette. Each monster family gets one spec, drawn three ways: a combat icon,
// a sprite for the 3D view and a smallpic. Families the table doesn't know are guessed from their
// id, so any monster an adventure bundles still gets a sensible figure.
import { type Hex, bodyGrad, capsule, esc, f1, hash, hsl, mix, radial, shade, svg, uid as uniq } from "./paint";
import { monsterRef, sizedSvg } from "./registry";

export type Body = "humanoid" | "skeleton" | "quadruped" | "insect" | "spider" | "serpent" | "lizard" | "flyer" | "blob" | "cube" | "worm";
type Head = "human" | "pig" | "dog" | "hyena" | "bear" | "lizard" | "ape" | "blank" | "hag" | "fey" | "gargoyle";
type Garb = "none" | "tunic" | "leather" | "mail" | "plate" | "robe" | "rags" | "loin" | "fur" | "dress";
type Weapon = "sword" | "spear" | "club" | "axe" | "mace" | "bow" | "staff" | "dagger" | "claws" | "none";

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
  /** Fill for a colour, shaded with a gradient. */
  g(c: Hex, key: string): string;
}

function ctx(id: string): Ctx {
  const defs: string[] = [];
  const seen = new Set<string>();
  return {
    id,
    defs,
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
  if (s.horns) back += `<path d="M${f1(cx - r * 0.5)} ${f1(cy - r * 0.7)} Q${f1(cx - r * 1.4)} ${f1(cy - r * 1.5)} ${f1(cx - r * 0.9)} ${f1(cy - r * 2)} Q${f1(cx - r * 0.9)} ${f1(cy - r * 1.3)} ${f1(cx - r * 0.15)} ${f1(cy - r * 0.9)} Z M${f1(cx + r * 0.5)} ${f1(cy - r * 0.7)} Q${f1(cx + r * 1.4)} ${f1(cy - r * 1.5)} ${f1(cx + r * 0.9)} ${f1(cy - r * 2)} Q${f1(cx + r * 0.9)} ${f1(cy - r * 1.3)} ${f1(cx + r * 0.15)} ${f1(cy - r * 0.9)} Z" fill="${s.horns}" stroke="${line(s.horns)}" stroke-width="0.9" stroke-linejoin="round"/>`;
  if (s.crest) back += `<path d="M${f1(cx - r * 0.3)} ${f1(cy - r * 0.8)} L${f1(cx)} ${f1(cy - r * 1.7)} L${f1(cx + r * 0.35)} ${f1(cy - r * 0.8)} L${f1(cx + r * 0.6)} ${f1(cy - r * 1.4)} L${f1(cx + r * 0.75)} ${f1(cy - r * 0.5)} Z" fill="${s.crest}" stroke="${line(s.crest)}" stroke-width="0.8" stroke-linejoin="round"/>`;
  if (s.hair && s.head !== "hag") back += `<ellipse cx="${f1(cx)}" cy="${f1(cy + r * 0.05)}" rx="${f1(r * 1.08)}" ry="${f1(r * 1.1)}" fill="${s.hair}"/>`;
  if (s.head === "hag" && s.hair) back += `<path d="M${f1(cx - r * 1.1)} ${f1(cy - r * 0.2)} Q${f1(cx - r * 1.6)} ${f1(cy + r * 1.6)} ${f1(cx - r * 0.6)} ${f1(cy + r * 2)} L${f1(cx + r * 0.6)} ${f1(cy + r * 2)} Q${f1(cx + r * 1.6)} ${f1(cy + r * 1.6)} ${f1(cx + r * 1.1)} ${f1(cy - r * 0.2)} Q${f1(cx)} ${f1(cy - r * 1.6)} ${f1(cx - r * 1.1)} ${f1(cy - r * 0.2)} Z" fill="${s.hair}"/>`;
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
  if (s.hair && !s.helm && !s.hood && s.head !== "hag") out += `<path d="M${f1(cx - r * 0.92)} ${f1(cy - r * 0.05)} Q${f1(cx - r)} ${f1(cy - r * 1.15)} ${f1(cx)} ${f1(cy - r * 1.08)} Q${f1(cx + r)} ${f1(cy - r * 1.15)} ${f1(cx + r * 0.92)} ${f1(cy - r * 0.05)} Q${f1(cx + r * 0.4)} ${f1(cy - r * 0.7)} ${f1(cx - r * 0.92)} ${f1(cy - r * 0.05)} Z" fill="${c.g(s.hair, "hair")}"/>`;
  if (s.helm) out += `<path d="M${f1(cx - r * 0.98)} ${f1(cy - r * 0.05)} Q${f1(cx - r)} ${f1(cy - r * 1.2)} ${f1(cx)} ${f1(cy - r * 1.18)} Q${f1(cx + r)} ${f1(cy - r * 1.2)} ${f1(cx + r * 0.98)} ${f1(cy - r * 0.05)} Z" fill="${c.g(s.helm, "helm")}" stroke="${line(s.helm)}" stroke-width="1"/><path d="M${f1(cx)} ${f1(cy - r * 0.1)} L${f1(cx)} ${f1(cy + r * 0.38)}" stroke="${s.helm}" stroke-width="${f1(r * 0.18)}" stroke-linecap="round"/>`;
  return back + out;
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
  if (garb !== "robe" && garb !== "dress") {
    out += capsule(cx - 5.5 * bulk, hipY - 2, cx - 7 * bulk, 92, legW, c.g(legC, "leg"), line(legC));
    out += capsule(cx + 5.5 * bulk, hipY - 2, cx + 7 * bulk, 92, legW, c.g(legC, "leg"), line(legC));
    const boot = garb === "none" || garb === "loin" || garb === "rags" || garb === "fur" ? skin : "#4a3020";
    out += `<ellipse cx="${f1(cx - 8 * bulk)}" cy="94" rx="${f1(5.5 * bulk)}" ry="3" fill="${boot}" stroke="${line(boot)}" stroke-width="1"/><ellipse cx="${f1(cx + 8 * bulk)}" cy="94" rx="${f1(5.5 * bulk)}" ry="3" fill="${boot}" stroke="${line(boot)}" stroke-width="1"/>`;
  }

  // Torso, then garb over it.
  const torso = `M${f1(cx - sh)} ${f1(shoulderY + 2)} Q${f1(cx)} ${f1(shoulderY - 4)} ${f1(cx + sh)} ${f1(shoulderY + 2)} L${f1(cx + hip)} ${f1(hipY)} Q${f1(cx)} ${f1(hipY + 4)} ${f1(cx - hip)} ${f1(hipY)} Z`;
  const torsoC = garb === "none" || garb === "loin" || garb === "rags" ? skin : garb === "mail" || garb === "plate" ? metal : cloth;
  if (garb === "robe" || garb === "dress") {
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
    if (s.pattern && s.head === "hyena") out += `<circle cx="${f1(cx - 5)}" cy="${f1(shoulderY + 10)}" r="1.6" fill="${s.pattern}"/><circle cx="${f1(cx + 6)}" cy="${f1(shoulderY + 14)}" r="1.4" fill="${s.pattern}"/>`;
  }

  // Arms and hands.
  const armW = 6.2 * bulk;
  const armC = garb === "mail" || garb === "plate" ? metal : garb === "robe" || garb === "dress" || garb === "tunic" ? cloth : garb === "leather" ? cloth : skin;
  const lx = s.reach ? cx - sh + 4 : cx - sh - 5;
  const ly = s.reach ? shoulderY + 12 : 60;
  const rx = s.reach ? cx + sh - 4 : cx + sh + 5;
  const ry = s.reach ? shoulderY + 12 : 60;
  out += capsule(cx - sh + 1.5, shoulderY + 3, lx, ly, armW, c.g(armC, "arm"), line(armC));
  out += capsule(cx + sh - 1.5, shoulderY + 3, rx, ry, armW, c.g(armC, "arm"), line(armC));
  if (s.weapon === "bow") out += weaponArt("bow", lx, ly - 8, 1);
  out += `<circle cx="${f1(lx)}" cy="${f1(ly)}" r="${f1(armW * 0.62)}" fill="${skinFill}" stroke="${ol}" stroke-width="1"/><circle cx="${f1(rx)}" cy="${f1(ry)}" r="${f1(armW * 0.62)}" fill="${skinFill}" stroke="${ol}" stroke-width="1"/>`;
  if (s.weapon && s.weapon !== "bow" && s.weapon !== "none") {
    out += weaponArt(s.weapon, lx, ly, 1);
    if (s.weapon === "claws") out += weaponArt("claws", rx, ry, 1);
  }
  if (s.shield) out += `<circle cx="${f1(rx + 1)}" cy="${f1(ry - 4)}" r="${f1(10 * Math.max(1, bulk * 0.9))}" fill="${c.g(s.shield, "shield")}" stroke="${line(s.shield)}" stroke-width="1.3"/><circle cx="${f1(rx + 1)}" cy="${f1(ry - 4)}" r="${f1(6.5 * Math.max(1, bulk * 0.9))}" fill="none" stroke="#c9a14a" stroke-width="1.2" opacity="0.8"/><circle cx="${f1(rx + 1)}" cy="${f1(ry - 4)}" r="2.4" fill="#e3c36a"/>`;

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
  out += `<ellipse cx="${cx - 4}" cy="18" rx="3" ry="3.4" fill="#1a1620"/><ellipse cx="${cx + 4}" cy="18" rx="3" ry="3.4" fill="#1a1620"/>`;
  if (s.eyes) out += eyesAt(cx, 18, 4, 1.2, s.eyes, true);
  out += `<path d="M${cx} 21 L${cx - 1.4} 24 L${cx + 1.4} 24 Z" fill="#1a1620"/><path d="M${cx - 4} 27.5 L${cx + 4} 27.5 M${cx - 2} 26 L${cx - 2} 29.5 M${cx} 26 L${cx} 29.5 M${cx + 2} 26 L${cx + 2} 29.5" stroke="${ol}" stroke-width="0.7"/>`;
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
  }
  return out;
}

function insect(s: MonsterSpec, c: Ctx): string {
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
  for (const [x, d] of [[36, -1], [66, 1]] as const) out += `<path d="M${x} 80 L${x + d * 6} 88 L${x + d * 10} 92" fill="none" stroke="${ol}" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"/><path d="M${x} 80 L${x + d * 6} 88 L${x + d * 10} 92" fill="none" stroke="${shade(skin, -0.2)}" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/>`;
  out += `<ellipse cx="54" cy="78" rx="24" ry="9" fill="${fill}" stroke="${ol}" stroke-width="1.2"/>`;
  if (s.pattern) for (const x of [44, 52, 60, 68]) out += `<circle cx="${x}" cy="75" r="2" fill="${s.pattern}"/>`;
  for (const [x, d] of [[42, -1], [62, 1]] as const) out += `<path d="M${x} 82 L${x + d * 5} 90 L${x + d * 9} 93" fill="none" stroke="${ol}" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"/><path d="M${x} 82 L${x + d * 5} 90 L${x + d * 9} 93" fill="none" stroke="${skin}" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/>`;
  out += `<path d="M34 74 Q20 68 12 76 Q16 84 32 82 Z" fill="${fill}" stroke="${ol}" stroke-width="1.2" stroke-linejoin="round"/>`;
  out += `<circle cx="22" cy="74" r="${s.kind === "gecko" ? 3.2 : 2.2}" fill="${eye}"/><path d="M22 72 L22 76" stroke="#1e1a22" stroke-width="0.9"/><path d="M13 78 L24 79" stroke="${ol}" stroke-width="0.8"/>`;
  return out;
}

function flyer(s: MonsterSpec, c: Ctx): string {
  const skin = s.skin;
  const ol = line(skin);
  const fill = c.g(skin, "skin");
  const eye = s.eyes ?? "#ffd166";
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
  if (s.kind === "slime") {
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
export function figureMarkup(family: string, opts: { fleeing?: boolean } = {}): { markup: string; spec: MonsterSpec } {
  // A module may draw this family as another family, or with a picture it imported.
  const ref = monsterRef(family);
  if (ref.svg) {
    const spec = { ...specFor(family), body: "blob" as Body, scale: 1 };
    const flip = opts.fleeing ? ` transform="translate(100 0) scale(-1 1)"` : "";
    return { spec, markup: `<g${flip}>${sizedSvg(ref.svg, 100, 100)}</g>` };
  }
  if (ref.id) family = ref.id;
  const spec = specFor(family);
  const c = ctx(uniq(`m-${family}`));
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
    default:
      body = humanoid(spec, c);
  }
  const floating = spec.body === "flyer" || (spec.body === "insect" && (spec.kind === "bee" || spec.kind === "fly")) || spec.wings === "insect";
  const shadow = floating || spec.body === "blob" || spec.body === "cube" ? "" : `<ellipse cx="50" cy="95" rx="${spec.body === "quadruped" || spec.body === "lizard" ? 36 : 22}" ry="3.2" fill="#000" opacity="0.32"/>`;
  let wrap = body;
  if (spec.ghost) {
    c.defs.push(`<filter id="${c.id}-blur" x="-20%" y="-20%" width="140%" height="140%"><feGaussianBlur stdDeviation="1.6"/></filter>`);
    wrap = `<g opacity="0.78" filter="url(#${c.id}-blur)">${body}</g>`;
  }
  if (spec.crystal) wrap = `<g opacity="0.82">${body}</g><path d="M40 40 L50 52 L60 40 M44 70 L50 60 L56 70" stroke="#ffffff" stroke-width="0.8" fill="none" opacity="0.8"/><path d="M30 22 l2 -5 l2 5 l5 2 l-5 2 l-2 5 l-2 -5 l-5 -2 Z" fill="#ffffff" opacity="0.9"/>`;
  const aura = spec.glow && spec.body === "humanoid" ? `<ellipse cx="50" cy="55" rx="34" ry="44" fill="url(#${c.id}-aura)"/>` : "";
  if (aura) c.defs.push(radial(`${c.id}-aura`, spec.glow!, spec.glow!, 0.35, 0));
  const flip = opts.fleeing ? ` transform="translate(100 0) scale(-1 1)"` : "";
  return { spec, markup: `<defs>${c.defs.join("")}</defs>${aura}${shadow}<g${flip}>${wrap}</g>` };
}

/** The crop of the figure shown inside an icon or smallpic. */
function iconBox(spec: MonsterSpec): [number, number, number] {
  if (spec.body === "humanoid") return spec.hunch ? [16, 4, 68] : [17, 0, 66];
  if (spec.body === "skeleton") return [17, 2, 66];
  if (spec.body === "quadruped") return spec.kind === "rodent" ? [0, 40, 70] : [0, 22, 80];
  if (spec.body === "serpent") return [14, 8, 76];
  if (spec.body === "lizard") return [0, 40, 70];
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
