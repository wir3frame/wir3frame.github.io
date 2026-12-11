// Portraits and combat icons: BX's own presentation, kept beside the engine's characters in
// localStorage. The choices (skin, hair, garb, icon colour, face) are stored here; the art is drawn
// by src/art/pcs.ts in the class's outfit.
import { type PcLook, pcIcon, pcPortrait } from "../art/pcs";

export interface Look {
  skin: number;
  hair: number;
  hairColour: number;
  garb: number;
  icon: number;
  /** Drawn with a woman's face; older saved looks have no answer and get a man's. */
  female?: boolean;
}

export const SKINS = ["#f3d2b3", "#e2b48e", "#c68b62", "#8d5a3b", "#5e3b28"];
export const HAIR_COLOURS = ["#2b211c", "#5b3a24", "#a0662f", "#d8b26a", "#b8b4ad", "#9b3b2a"];
export const GARBS = ["#4a6fa5", "#7c4a8f", "#3f7d5a", "#9a4b3c", "#6b6f7a", "#a07b2f"];
export const ICON_COLOURS = ["#e0a458", "#6fb3d2", "#9ccc65", "#e57373", "#b39ddb", "#f06292", "#4db6ac", "#cfd8dc"];
export const HAIRS = ["cropped", "long", "bald", "hood", "braids", "helm"] as const;

const KEY = "bx.looks";

function all(): Record<string, Look> {
  try {
    return JSON.parse(localStorage.getItem(KEY) ?? "{}") as Record<string, Look>;
  } catch {
    return {};
  }
}

/** A stable default for a name, so a character without a chosen look still gets the same one. */
export function defaultLook(name: string): Look {
  let n = 2166136261;
  for (const c of name) n = Math.imul(n ^ c.charCodeAt(0), 16777619) >>> 0;
  const pick = (k: number, mod: number) => Math.floor(n / k) % mod;
  return { skin: pick(1, SKINS.length), hair: pick(7, HAIRS.length), hairColour: pick(53, HAIR_COLOURS.length), garb: pick(311, GARBS.length), icon: pick(1777, ICON_COLOURS.length), female: pick(4099, 2) === 1 };
}

/** Remember a character's look, by stored character id and by name (sessions know only the name). */
export function saveLook(characterId: string, name: string, look: Look) {
  const looks = all();
  looks[characterId] = look;
  looks[`name:${name}`] = look;
  localStorage.setItem(KEY, JSON.stringify(looks));
}

export function lookFor(name: string, characterId?: string): Look {
  const looks = all();
  return (characterId && looks[characterId]) || looks[`name:${name}`] || defaultLook(name);
}

/** A look as the art draws it, in a class's outfit. */
export function pcLookOf(look: Look, classId: string): PcLook {
  return {
    skin: SKINS[look.skin % SKINS.length]!,
    hair: HAIR_COLOURS[look.hairColour % HAIR_COLOURS.length]!,
    garb: GARBS[look.garb % GARBS.length]!,
    icon: ICON_COLOURS[look.icon % ICON_COLOURS.length]!,
    style: HAIRS[look.hair % HAIRS.length]!,
    female: look.female ?? false,
    classId,
  };
}

/** A head-and-shoulders portrait in the class's outfit. */
export function portraitSvg(look: Look, size = 96, classId = "fighter"): string {
  return pcPortrait(pcLookOf(look, classId), size);
}

/** The round token that stands for a member in battle: the face, the player's colour and the class emblem. */
export function iconSvg(look: Look, classId: string, size = 40): string {
  return pcIcon(pcLookOf(look, classId), size);
}

/** An element holding trusted SVG markup built above. */
export function svgEl(markup: string): HTMLElement {
  const span = document.createElement("span");
  span.className = "svgbox";
  span.innerHTML = markup;
  return span;
}
