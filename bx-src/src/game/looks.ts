// Portraits and combat icons: BX's own presentation, kept beside the engine's characters in
// localStorage. Placeholder art in the modern rounded style: a head-and-shoulders bust and a round
// token, both drawn as SVG from a handful of choices.

export interface Look {
  skin: number;
  hair: number;
  hairColour: number;
  garb: number;
  icon: number;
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
  return { skin: pick(1, SKINS.length), hair: pick(7, HAIRS.length), hairColour: pick(53, HAIR_COLOURS.length), garb: pick(311, GARBS.length), icon: pick(1777, ICON_COLOURS.length) };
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

/** A head-and-shoulders portrait, 96×96. */
export function portraitSvg(look: Look, size = 96): string {
  const skin = SKINS[look.skin % SKINS.length];
  const hair = HAIR_COLOURS[look.hairColour % HAIR_COLOURS.length];
  const garb = GARBS[look.garb % GARBS.length];
  const style = HAIRS[look.hair % HAIRS.length];
  const back =
    style === "long"
      ? `<path d="M26 44 Q24 76 34 82 L62 82 Q72 76 70 44 Z" fill="${hair}"/>`
      : style === "braids"
        ? `<rect x="25" y="40" width="9" height="34" rx="4.5" fill="${hair}"/><rect x="62" y="40" width="9" height="34" rx="4.5" fill="${hair}"/>`
        : style === "hood"
          ? `<path d="M22 50 Q20 18 48 16 Q76 18 74 50 L74 70 L22 70 Z" fill="${garb}" opacity="0.92"/>`
          : "";
  const front =
    style === "cropped"
      ? `<path d="M29 40 Q30 20 48 19 Q66 20 67 40 Q60 30 48 30 Q36 30 29 40 Z" fill="${hair}"/>`
      : style === "long" || style === "braids"
        ? `<path d="M28 44 Q28 18 48 18 Q68 18 68 44 Q64 30 48 29 Q32 30 28 44 Z" fill="${hair}"/>`
        : style === "hood"
          ? `<path d="M28 42 Q30 24 48 23 Q66 24 68 42" fill="none" stroke="${garb}" stroke-width="4"/>`
          : style === "helm"
            ? `<path d="M27 42 Q28 17 48 16 Q68 17 69 42 Z" fill="#9aa3ad"/><rect x="45.5" y="30" width="5" height="18" rx="2" fill="#7d8690"/><path d="M27 42 L69 42" stroke="#7d8690" stroke-width="3"/>`
            : "";
  return `<svg viewBox="0 0 96 96" width="${size}" height="${size}" xmlns="http://www.w3.org/2000/svg" class="portrait" aria-hidden="true">
  <rect width="96" height="96" rx="18" fill="#232036"/>
  ${back}
  <path d="M14 96 Q16 70 48 68 Q80 70 82 96 Z" fill="${garb}"/>
  <path d="M40 64 L48 74 L56 64" fill="none" stroke="rgba(0,0,0,.25)" stroke-width="2.5" stroke-linejoin="round"/>
  <rect x="42" y="56" width="12" height="12" rx="5" fill="${skin}"/>
  <ellipse cx="48" cy="44" rx="18" ry="20" fill="${skin}"/>
  <circle cx="41.5" cy="45" r="2.3" fill="#2a2230"/><circle cx="54.5" cy="45" r="2.3" fill="#2a2230"/>
  <path d="M43 54 Q48 57 53 54" fill="none" stroke="#7a4a3a" stroke-width="1.8" stroke-linecap="round"/>
  ${front}
</svg>`;
}

/** The round token that stands for a member on the battle map, with the class's initial. */
export function iconSvg(look: Look, letter: string, size = 40): string {
  const c = ICON_COLOURS[look.icon % ICON_COLOURS.length];
  return `<svg viewBox="0 0 40 40" width="${size}" height="${size}" xmlns="http://www.w3.org/2000/svg" class="token" aria-hidden="true">
  <circle cx="20" cy="20" r="18" fill="${c}"/><circle cx="20" cy="20" r="18" fill="none" stroke="rgba(0,0,0,.35)" stroke-width="2"/>
  <circle cx="20" cy="20" r="13.5" fill="none" stroke="rgba(255,255,255,.45)" stroke-width="1.5"/>
  <text x="20" y="25.5" text-anchor="middle" font-family="system-ui, sans-serif" font-weight="700" font-size="15" fill="#1b1826">${letter.slice(0, 1).toUpperCase()}</text>
</svg>`;
}

/** An element holding trusted SVG markup built above. */
export function svgEl(markup: string): HTMLElement {
  const span = document.createElement("span");
  span.className = "svgbox";
  span.innerHTML = markup;
  return span;
}
