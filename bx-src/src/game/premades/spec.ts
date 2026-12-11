// The premade first-level characters the sample party draws from: four for each class. The
// documents in premades.json are made from these by `MAKE_PREMADES=1 npx vitest run test/premades.test.ts`,
// which rolls each until the scores suit the class and the purse covers the kit.

export interface Premade {
  name: string;
  class_id: string;
  alignment: "lawful" | "neutral" | "chaotic";
  /** Bought and worn or wielded: armour, shield, weapon. */
  equip: string[];
  /** Bought and carried. */
  carry: string[];
  spells?: string[];
}

export const CLASS_NAMES: Record<string, string> = { fighter: "Fighter", cleric: "Cleric", thief: "Thief", magic_user: "Magic-User", elf: "Elf", dwarf: "Dwarf", halfling: "Halfling" };

export const PREMADES: Premade[] = [
  { name: "Brenna", class_id: "fighter", alignment: "lawful", equip: ["chainmail", "shield", "sword"], carry: ["torch", "tinder_box", "backpack"] },
  { name: "Garrick", class_id: "fighter", alignment: "neutral", equip: ["chainmail", "two_handed_sword"], carry: ["rope", "torch", "tinder_box"] },
  { name: "Sela", class_id: "fighter", alignment: "lawful", equip: ["chainmail", "shield", "spear"], carry: ["javelin", "oil_flask"] },
  { name: "Ragnor", class_id: "fighter", alignment: "chaotic", equip: ["chainmail", "battle_axe"], carry: ["hand_axe", "torch"] },

  { name: "Tomas", class_id: "cleric", alignment: "lawful", equip: ["chainmail", "shield", "mace"], carry: ["holy_symbol", "torch"] },
  { name: "Aldith", class_id: "cleric", alignment: "lawful", equip: ["leather", "shield", "war_hammer"], carry: ["holy_symbol", "holy_water"] },
  { name: "Benedek", class_id: "cleric", alignment: "neutral", equip: ["chainmail", "mace"], carry: ["holy_symbol", "garlic", "stakes_and_mallet"] },
  { name: "Morwen", class_id: "cleric", alignment: "chaotic", equip: ["leather", "shield", "club"], carry: ["holy_symbol", "sling", "sling_stones"] },

  { name: "Wren", class_id: "thief", alignment: "neutral", equip: ["leather", "dagger"], carry: ["thieves_tools", "rope"] },
  { name: "Pip", class_id: "thief", alignment: "chaotic", equip: ["leather", "short_sword"], carry: ["thieves_tools", "sling", "sling_stones"] },
  { name: "Corvin", class_id: "thief", alignment: "neutral", equip: ["leather", "sword"], carry: ["thieves_tools", "crowbar"] },
  { name: "Lissa", class_id: "thief", alignment: "neutral", equip: ["leather", "short_sword"], carry: ["thieves_tools", "short_bow", "arrows"] },

  { name: "Imra", class_id: "magic_user", alignment: "lawful", equip: ["dagger"], carry: ["torch", "tinder_box", "oil_flask"], spells: ["sleep"] },
  { name: "Aurel", class_id: "magic_user", alignment: "neutral", equip: ["dagger"], carry: ["lantern", "oil_flask"], spells: ["magic_missile"] },
  { name: "Mirelle", class_id: "magic_user", alignment: "neutral", equip: ["dagger"], carry: ["backpack", "oil_flask"], spells: ["charm_person"] },
  { name: "Vesk", class_id: "magic_user", alignment: "chaotic", equip: ["dagger"], carry: ["torch", "silver_dagger"], spells: ["sleep"] },

  { name: "Ilse", class_id: "elf", alignment: "neutral", equip: ["leather", "sword"], carry: ["short_bow", "arrows"], spells: ["sleep"] },
  { name: "Faelan", class_id: "elf", alignment: "lawful", equip: ["chainmail", "shield", "sword"], carry: [], spells: ["magic_missile"] },
  { name: "Ithil", class_id: "elf", alignment: "neutral", equip: ["leather", "sword"], carry: ["long_bow", "arrows"], spells: ["charm_person"] },
  { name: "Sorrel", class_id: "elf", alignment: "chaotic", equip: ["chainmail", "spear"], carry: ["javelin"], spells: ["sleep"] },

  { name: "Durgin", class_id: "dwarf", alignment: "lawful", equip: ["chainmail", "shield", "war_hammer"], carry: ["torch", "tinder_box"] },
  { name: "Helga", class_id: "dwarf", alignment: "neutral", equip: ["chainmail", "battle_axe"], carry: ["crowbar", "torch"] },
  { name: "Bram", class_id: "dwarf", alignment: "lawful", equip: ["chainmail", "shield", "hand_axe"], carry: ["crossbow", "crossbow_bolts"] },
  { name: "Orsk", class_id: "dwarf", alignment: "neutral", equip: ["leather", "shield", "mace"], carry: ["iron_spikes", "hammer", "rope"] },

  { name: "Tobin", class_id: "halfling", alignment: "lawful", equip: ["leather", "shield", "short_sword"], carry: ["sling", "sling_stones"] },
  { name: "Poppy", class_id: "halfling", alignment: "neutral", equip: ["leather", "short_sword"], carry: ["short_bow", "arrows"] },
  { name: "Fenwick", class_id: "halfling", alignment: "lawful", equip: ["chainmail", "shield", "short_sword"], carry: ["torch"] },
  { name: "Hazel", class_id: "halfling", alignment: "neutral", equip: ["leather", "shield", "hand_axe"], carry: ["sling", "sling_stones", "rations_standard"] },
];
