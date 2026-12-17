// Combat figures for the tactical battlefield (TACTICAL-PLAN.md §4, T3): full-body characters built from
// each member's look and what they wear and wield, and the monster figures, each seen from the front or
// from behind. Both come from the parametric figure builder in monsters.ts, so a fighter in plate and a
// hobgoblin in mail are drawn the same way.
import { type MonsterSpec, type Weapon, figureMarkup, specFigure } from "./monsters";
import { type PcLook } from "./pcs";
import { shade } from "./paint";

export type Armour = "none" | "leather" | "mail" | "plate";

/** What a figure shows of a character's gear. */
export interface Gear {
  weapon: Weapon;
  shield: boolean;
  armour: Armour;
}

const STEEL = "#b9c2d3";

/** A weapon's look, from its id or name. */
export function weaponLook(text: string): Weapon {
  const t = text.toLowerCase();
  if (/bow/.test(t)) return "bow";
  if (/staff|stave|rod|wand/.test(t)) return "staff";
  if (/dagger|knife|dirk/.test(t)) return "dagger";
  if (/spear|lance|javelin|pole|halberd|pike|trident/.test(t)) return "spear";
  if (/axe/.test(t)) return "axe";
  if (/mace|hammer|morning|flail/.test(t)) return "mace";
  if (/club|cudgel|torch/.test(t)) return "club";
  if (/sword|blade|scimitar|sabre/.test(t)) return "sword";
  return "none";
}

/** Armour's look, from its id or name. */
export function armourLook(text: string): Armour {
  const t = text.toLowerCase();
  if (/plate/.test(t)) return "plate";
  if (/chain|mail|scale|banded|ring/.test(t)) return "mail";
  if (/leather|hide|studded|padded/.test(t)) return "leather";
  return "none";
}

/** A class's figure when the character carries nothing in particular. */
export function defaultGear(classId: string): Gear {
  switch (classId) {
    case "fighter":
      return { weapon: "sword", shield: true, armour: "mail" };
    case "dwarf":
      return { weapon: "axe", shield: true, armour: "mail" };
    case "cleric":
      return { weapon: "mace", shield: true, armour: "mail" };
    case "elf":
      return { weapon: "sword", shield: false, armour: "leather" };
    case "thief":
      return { weapon: "dagger", shield: false, armour: "leather" };
    case "halfling":
      return { weapon: "sword", shield: true, armour: "leather" };
    default:
      return { weapon: "staff", shield: false, armour: "none" };
  }
}

/** A character as a figure spec: their look, in what they wear, holding what they wield. */
export function pcSpec(l: PcLook, gear: Gear): MonsterSpec {
  const c = l.classId;
  const small = c === "halfling";
  const dwarf = c === "dwarf";
  const garb = gear.armour === "plate" ? "plate" : gear.armour === "mail" ? "mail" : gear.armour === "leather" ? "leather" : c === "magic_user" ? "robe" : "tunic";
  const hair = l.style === "cropped" || l.style === "long" || l.style === "braids" ? l.hair : undefined;
  const beard = (dwarf && !l.female) || ((c === "fighter" || c === "cleric") && !l.female && (l.style === "cropped" || l.style === "bald")) ? l.hair : undefined;
  return {
    body: "humanoid",
    scale: small ? 0.66 : dwarf ? 0.8 : l.female ? 0.96 : 1,
    skin: l.skin,
    head: "human",
    playerStyle: l.style,
    bulk: dwarf ? 1.3 : small ? 0.95 : c === "fighter" && !l.female ? 1.08 : l.female ? 0.9 : 1,
    ears: c === "elf" ? "pointy" : "none",
    hair,
    beard,
    hood: l.style === "hood" ? (c === "thief" ? shade(l.garb, -0.55) : l.garb) : undefined,
    helm: l.style === "helm" ? STEEL : undefined,
    garb,
    // Plate takes its colour from the steel; anything else is the player's colour.
    cloth: garb === "plate" ? undefined : l.garb,
    weapon: gear.weapon,
    shield: gear.shield ? l.icon : undefined,
  };
}

/** A figure, ready for the battlefield: drawn `height` tall with its feet at the origin. */
export interface Figure {
  markup: string;
  /** Its height on screen, for what goes over its head. */
  height: number;
}

const cache = new Map<string, Figure>();

function place(markup: string, scale: number, base: number, mirror: boolean): Figure {
  const k = Math.min(2.2, Math.max(0.55, scale));
  const box = base * k;
  const flip = mirror ? ` transform="scale(-1 1)"` : "";
  return { height: box * 0.9, markup: `<g${flip}><svg x="${(-box / 2).toFixed(1)}" y="${(-box * 0.96).toFixed(1)}" width="${box.toFixed(1)}" height="${box.toFixed(1)}" viewBox="0 0 100 100" overflow="visible">${markup}</svg></g>` };
}

/** A character's figure: front or back, and mirrored to face left. */
export function pcFigure(l: PcLook, gear: Gear, opts: { back?: boolean; mirror?: boolean; base?: number } = {}): Figure {
  const key = JSON.stringify(["pc", l, gear, !!opts.back, !!opts.mirror, opts.base ?? 60]);
  let f = cache.get(key);
  if (!f) {
    const spec = pcSpec(l, gear);
    f = place(specFigure(spec, `pc-${l.classId}`, { back: opts.back }), spec.scale, opts.base ?? 60, !!opts.mirror);
    cache.set(key, f);
  }
  return f;
}

/** A monster's figure: front or back, mirrored to face left; big things stand taller. */
export function monsterFigure(family: string, opts: { back?: boolean; mirror?: boolean; base?: number } = {}): Figure {
  const key = JSON.stringify(["m", family, !!opts.back, !!opts.mirror, opts.base ?? 60]);
  let f = cache.get(key);
  if (!f) {
    const { markup, spec } = figureMarkup(family, { back: opts.back });
    f = place(markup, spec.scale, opts.base ?? 60, !!opts.mirror);
    cache.set(key, f);
  }
  return f;
}
