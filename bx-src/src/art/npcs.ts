// NPC portraits (PLAN §2.6): the townsfolk and dungeon folk of levels 1 to 6, drawn with the
// character builder's bust in NPC outfits (commoner, noble, priest) or a class's gear, with extras
// such as hats, beards and an eyepatch. A module's NPC picks one by id, and may recolour it.
import type { Hex } from "./paint";
import { type PcLook, pcPortrait } from "./pcs";

export interface NpcPreset {
  name: string;
  /** Where a module would use it. */
  role: string;
  look: Omit<PcLook, "icon">;
}

const SKIN = { pale: "#f0cfb0", fair: "#e8b896", tan: "#c98e6a", brown: "#9a6646", dark: "#6e4630" } satisfies Record<string, Hex>;
const HAIR = { black: "#2a2220", brown: "#5a3b22", auburn: "#8a3e1e", blond: "#d9b45a", grey: "#a8a6a4", white: "#e8e4dc" } satisfies Record<string, Hex>;

const P = (name: string, role: string, look: NpcPreset["look"]): NpcPreset => ({ name, role, look });

export const NPC_PRESETS: Record<string, NpcPreset> = {
  post_nell: P("Nell Two-Pence", "Rushwick post", { classId: "commoner", female: true, skin: SKIN.tan, hair: HAIR.grey, garb: "#216057", style: "braids", extras: ["earrings", "spectacles"] }),
  post_ivo: P("Ivo the Inkman", "Sedge ink works", { classId: "commoner", female: false, skin: SKIN.brown, hair: HAIR.black, garb: "#48507a", style: "cropped", extras: ["moustache", "apron"] }),
  post_linn: P("Sister Linn", "Cairnwatch archive", { classId: "priest", female: true, skin: SKIN.dark, hair: HAIR.black, garb: "#8b4430", style: "long", extras: ["circlet"] }),
  post_orra: P("Marshal Orra", "Highwax guard", { classId: "fighter", female: true, skin: SKIN.fair, hair: HAIR.auburn, garb: "#384862", style: "cropped", extras: ["cap", "earrings"] }),
  innkeeper: P("Innkeeper", "town: tavern", { classId: "commoner", female: false, skin: SKIN.fair, hair: HAIR.brown, garb: "#7a5a3a", style: "bald", extras: ["apron", "moustache"] }),
  barmaid: P("Barmaid", "town: tavern", { classId: "commoner", female: true, skin: SKIN.fair, hair: HAIR.auburn, garb: "#3a6a5a", style: "braids", extras: ["apron"] }),
  priest: P("Priest", "town: temple", { classId: "priest", female: false, skin: SKIN.tan, hair: HAIR.grey, garb: "#d8d0bc", style: "cropped", extras: ["mitre", "wrinkles"] }),
  priestess: P("Priestess", "town: temple", { classId: "priest", female: true, skin: SKIN.brown, hair: HAIR.black, garb: "#4a5aa0", style: "long", extras: ["veil", "circlet"] }),
  acolyte: P("Acolyte", "temple, level 1", { classId: "priest", female: false, skin: SKIN.pale, hair: HAIR.brown, garb: "#8a7a5a", style: "cropped" }),
  guard: P("Town guard", "town: gate", { classId: "fighter", female: false, skin: SKIN.tan, hair: HAIR.brown, garb: "#a83a3a", style: "helm" }),
  captain: P("Guard captain", "town: castle", { classId: "fighter", female: true, skin: SKIN.fair, hair: HAIR.blond, garb: "#3a4a8a", style: "braids" }),
  merchant: P("Merchant", "town: market", { classId: "noble", female: false, skin: SKIN.brown, hair: HAIR.black, garb: "#2f7d6d", style: "cropped", extras: ["cap", "earrings", "moustache"] }),
  smith: P("Smith", "town: forge", { classId: "commoner", female: false, skin: SKIN.dark, hair: HAIR.black, garb: "#5a4a3a", style: "bald", extras: ["apron", "long_beard"] }),
  sage: P("Sage", "town: library", { classId: "magic_user", female: false, skin: SKIN.pale, hair: HAIR.white, garb: "#4a3a7a", style: "hood", extras: ["long_beard", "spectacles", "wrinkles"] }),
  hedge_witch: P("Hedge witch", "wilderness hut", { classId: "magic_user", female: true, skin: SKIN.tan, hair: HAIR.grey, garb: "#3a5a3a", style: "long", extras: ["wide_hat", "wrinkles", "earrings"] }),
  farmer: P("Farmer", "village", { classId: "commoner", female: false, skin: SKIN.tan, hair: HAIR.auburn, garb: "#8a7a4a", style: "cropped", extras: ["straw_hat"] }),
  lord: P("Lord", "town: castle", { classId: "noble", female: false, skin: SKIN.fair, hair: HAIR.grey, garb: "#6a2a5a", style: "cropped", extras: ["crown", "moustache"] }),
  lady: P("Lady", "town: castle", { classId: "noble", female: true, skin: SKIN.pale, hair: HAIR.auburn, garb: "#2a4a7a", style: "long", extras: ["circlet", "earrings"] }),
  beggar: P("Beggar", "town: streets", { classId: "commoner", female: false, skin: SKIN.tan, hair: HAIR.grey, garb: "#6a6050", style: "long", extras: ["rags", "wrinkles"] }),
  fence: P("Fence", "thieves' den", { classId: "thief", female: false, skin: SKIN.brown, hair: HAIR.black, garb: "#3a3a4a", style: "hood", extras: ["eyepatch"] }),
  hermit: P("Hermit", "cave or ruin", { classId: "priest", female: false, skin: SKIN.tan, hair: HAIR.white, garb: "#6a5a40", style: "bald", extras: ["long_beard", "wrinkles"] }),
  minstrel: P("Minstrel", "tavern or road", { classId: "noble", female: true, skin: SKIN.brown, hair: HAIR.black, garb: "#a85a2a", style: "long", extras: ["wide_hat", "earrings"] }),
  dwarf_smith: P("Dwarf smith", "town: forge", { classId: "dwarf", female: false, skin: SKIN.fair, hair: HAIR.auburn, garb: "#5a4a3a", style: "cropped", extras: ["apron"] }),
  elf_scout: P("Elf scout", "forest", { classId: "elf", female: true, skin: SKIN.pale, hair: HAIR.blond, garb: "#3f7a46", style: "long" }),
  halfling_cook: P("Halfling cook", "tavern", { classId: "halfling", female: false, skin: SKIN.fair, hair: HAIR.brown, garb: "#9a6b2e", style: "cropped", extras: ["apron", "pipe"] }),
  prisoner: P("Prisoner", "dungeon, level 1–3", { classId: "commoner", female: true, skin: SKIN.fair, hair: HAIR.brown, garb: "#7a7466", style: "long", extras: ["rags"] }),
  lost_adventurer: P("Lost adventurer", "dungeon, level 1–3", { classId: "fighter", female: false, skin: SKIN.brown, hair: HAIR.black, garb: "#3c6e9e", style: "cropped" }),
  cult_leader: P("Cult leader", "dungeon, level 2–3", { classId: "priest", female: false, skin: SKIN.pale, hair: HAIR.black, garb: "#3a1a2a", style: "hood", extras: ["wrinkles"] }),
  // Dungeon levels 4 to 6 and the folk an Expert party deals with.
  knight: P("Knight", "castle or road", { classId: "fighter", female: false, skin: SKIN.fair, hair: HAIR.brown, garb: "#3a5a9a", style: "helm", extras: ["moustache"] }),
  mercenary: P("Mercenary", "dungeon, level 4–6", { classId: "fighter", female: true, skin: SKIN.dark, hair: HAIR.black, garb: "#6a3a2a", style: "braids", extras: ["earrings"] }),
  apprentice: P("Wizard's apprentice", "tower, level 4–6", { classId: "magic_user", female: true, skin: SKIN.fair, hair: HAIR.auburn, garb: "#5a4aa0", style: "long", extras: ["spectacles"] }),
  alchemist: P("Alchemist", "town: laboratory", { classId: "magic_user", female: false, skin: SKIN.tan, hair: HAIR.grey, garb: "#7a3a2a", style: "bald", extras: ["apron", "spectacles", "wrinkles"] }),
  necromancer: P("Necromancer", "crypt, level 4–6", { classId: "magic_user", female: false, skin: SKIN.pale, hair: HAIR.black, garb: "#1e1a28", style: "hood", extras: ["wrinkles"] }),
  cultist: P("Cultist", "temple, level 4–6", { classId: "priest", female: true, skin: SKIN.pale, hair: HAIR.black, garb: "#5a1a2a", style: "hood" }),
  jailer: P("Jailer", "dungeon, level 4–6", { classId: "commoner", female: false, skin: SKIN.tan, hair: HAIR.black, garb: "#4a4038", style: "bald", extras: ["eyepatch", "moustache"] }),
  huntsman: P("Huntsman", "wilderness", { classId: "thief", female: false, skin: SKIN.brown, hair: HAIR.brown, garb: "#4a5a2a", style: "cropped", extras: ["cap", "long_beard"] }),
  dwarf_lord: P("Dwarf lord", "dwarven hall", { classId: "dwarf", female: false, skin: SKIN.fair, hair: HAIR.grey, garb: "#5a3a6a", style: "helm", extras: ["crown"] }),
  elf_mage: P("Elf mage", "forest or tower", { classId: "elf", female: false, skin: SKIN.pale, hair: HAIR.white, garb: "#2a6a7a", style: "long", extras: ["circlet"] }),
};

/** An NPC preset's portrait, with any colours the module chose instead. */
export function npcLook(id: string, over: Partial<Pick<PcLook, "skin" | "hair" | "garb">> = {}): PcLook {
  const p = NPC_PRESETS[id] ?? NPC_PRESETS.innkeeper!;
  return { ...p.look, ...Object.fromEntries(Object.entries(over).filter(([, v]) => v)), icon: "#ffb35c" };
}

export function npcPresetPortrait(id: string, size = 96, over: Partial<Pick<PcLook, "skin" | "hair" | "garb">> = {}): string {
  return pcPortrait(npcLook(id, over), size, `npc-${id}`);
}
