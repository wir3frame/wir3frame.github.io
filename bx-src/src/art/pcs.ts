// Player characters: a head-and-shoulders portrait and a round combat icon for each of the 7
// classes, in male and female variants, coloured by the player's choices (skin, hair, garb, icon).
import { type Hex, bodyGrad, esc, frameFinish, hash, mix, shade, shadeFills, svg, uid as uniq } from "./paint";

export type ClassId = "fighter" | "cleric" | "magic_user" | "thief" | "dwarf" | "elf" | "halfling";
export const CLASS_IDS: ClassId[] = ["fighter", "cleric", "magic_user", "thief", "dwarf", "elf", "halfling"];
export type HairStyle = "cropped" | "long" | "bald" | "hood" | "braids" | "helm";

export interface PcLook {
  skin: Hex;
  hair: Hex;
  garb: Hex;
  icon: Hex;
  style: HairStyle;
  female: boolean;
  /** A class id, or one of the NPC outfits (commoner, noble, priest). */
  classId: string;
  /** Things worn or carried over the outfit, for NPC portraits (see EXTRAS). */
  extras?: Extra[];
}

/** NPC outfits: the bust's body, where a class would put armour or robes. */
export const NPC_BODIES = ["commoner", "noble", "priest"] as const;
/** What an NPC portrait can add on top: headgear, faces and props. */
export const EXTRAS = ["apron", "mitre", "crown", "circlet", "wide_hat", "straw_hat", "cap", "eyepatch", "scar", "wrinkles", "moustache", "long_beard", "earrings", "spectacles", "veil", "pipe", "rags"] as const;
export type Extra = (typeof EXTRAS)[number];

/** Eye colours, picked by the look's colours so a character keeps theirs. */
const IRIS = ["#4f74a8", "#5d8a4c", "#7a5232", "#56506a", "#6c96a8", "#8a6a3a"];
const STEEL = "#aab3c2";
const GOLD = "#d9b24a";
const LEATHER = "#6e4a2e";

function cls(id: string): ClassId {
  const c = id.toLowerCase().replace(/[^a-z_]/g, "_").replace("magic-user", "magic_user");
  return (CLASS_IDS as string[]).includes(c) ? (c as ClassId) : "fighter";
}

/** The class's emblem, drawn in a 20 × 20 box. */
export function classEmblem(classId: string, colour = "#1b1826"): string {
  switch (cls(classId)) {
    case "fighter":
      return `<path d="M10 2 L12 4 L12 13 L8 13 L8 4 Z" fill="${colour}"/><path d="M5 13 L15 13" stroke="${colour}" stroke-width="2.4" stroke-linecap="round"/><path d="M10 14 L10 18" stroke="${colour}" stroke-width="2.4" stroke-linecap="round"/>`;
    case "cleric":
      return `<path d="M10 2 L10 18 M4 7 L16 7" stroke="${colour}" stroke-width="3" stroke-linecap="round"/>`;
    case "magic_user":
      return `<path d="M10 1.5 L12.3 7.2 L18.4 7.4 L13.6 11.2 L15.3 17.2 L10 13.8 L4.7 17.2 L6.4 11.2 L1.6 7.4 L7.7 7.2 Z" fill="${colour}"/>`;
    case "thief":
      return `<path d="M6 14 L15 3 L16.6 4.4 L8 15.4 Z" fill="${colour}"/><path d="M4 12.5 L9.5 18" stroke="${colour}" stroke-width="2.4" stroke-linecap="round"/>`;
    case "dwarf":
      return `<path d="M9 3 L9 18" stroke="${colour}" stroke-width="2.4" stroke-linecap="round"/><path d="M9 4 Q17 4 17 11 Q13 9 9 10 Z M9 4 Q2 5 3 10 Q6 8.5 9 9 Z" fill="${colour}"/>`;
    case "elf":
      return `<path d="M10 2 Q18 7 10 18 Q2 7 10 2 Z" fill="${colour}"/><path d="M10 5 L10 16" stroke="#ffffff" stroke-opacity="0.5" stroke-width="1"/>`;
    case "halfling":
      return `<path d="M5 9 Q5 18 10 18 Q15 18 15 9 Z" fill="${colour}"/><path d="M4 9 Q10 3 16 9 Z" fill="${colour}" opacity="0.75"/><path d="M10 5 L11 2" stroke="${colour}" stroke-width="1.6" stroke-linecap="round"/>`;
  }
}

/** The bust, in a 96 × 96 box, without a background. */
function bust(l: PcLook, id: string): { defs: string; art: string } {
  const c = cls(l.classId);
  const npc = (NPC_BODIES as readonly string[]).includes(l.classId) ? (l.classId as (typeof NPC_BODIES)[number]) : null;
  const skin = l.skin;
  const hair = l.hair;
  const garb = l.garb;
  const defs = [bodyGrad(`${id}-skin`, skin), bodyGrad(`${id}-garb`, garb), bodyGrad(`${id}-steel`, STEEL), bodyGrad(`${id}-hair`, hair)];
  const skinF = `url(#${id}-skin)`;
  const garbF = `url(#${id}-garb)`;
  const steelF = `url(#${id}-steel)`;
  const hairF = `url(#${id}-hair)`;
  const ol = shade(skin, -0.5);
  const small = c === "halfling";
  const wide = c === "dwarf";
  // Face geometry.
  const fx = 48;
  const fy = small ? 47 : 44;
  const rx = small ? 16 : wide ? 19.5 : l.female ? 16.5 : 17.5;
  const ry = small ? 17 : wide ? 19 : 20;
  let back = "";
  let body = "";
  let head = "";
  let front = "";

  // Hair behind the head.
  const style = l.style;
  if (style === "long" || (l.female && style === "cropped" && c !== "dwarf")) back += `<path d="M${fx - rx - 3} ${fy} Q${fx - rx - 6} ${fy + 34} ${fx - 12} ${fy + 38} L${fx + 12} ${fy + 38} Q${fx + rx + 6} ${fy + 34} ${fx + rx + 3} ${fy} Q${fx} ${fy - 30} ${fx - rx - 3} ${fy} Z" fill="${hairF}"/>`;
  if (style === "braids") back += `<rect x="${fx - rx - 5}" y="${fy - 4}" width="9" height="36" rx="4.5" fill="${hairF}"/><rect x="${fx + rx - 4}" y="${fy - 4}" width="9" height="36" rx="4.5" fill="${hairF}"/>`;
  if (style === "hood" && c !== "magic_user") back += `<path d="M${fx - rx - 8} ${fy + 26} Q${fx - rx - 10} ${fy - 28} ${fx} ${fy - 30} Q${fx + rx + 10} ${fy - 28} ${fx + rx + 8} ${fy + 26} Z" fill="${c === "thief" ? `url(#${id}-dark)` : garbF}"/>`;
  if (c === "thief") defs.push(bodyGrad(`${id}-dark`, shade(garb, -0.55)));

  // Shoulders and outfit.
  const shoulders = `M10 96 Q12 ${fy + 26} 48 ${fy + 23} Q84 ${fy + 26} 86 96 Z`;
  const smallMark = (tag: string) => /\sopacity=/.test(tag) || /<circle[^>]*\sr="(?:[01](?:\.\d+)?|2(?:\.\d+)?)"/.test(tag);
  const shaded = (art: string, key: string) => {
    const r = shadeFills(art, `${id}-${key}`, smallMark);
    defs.push(r.defs);
    return r.body;
  };
  if (npc) body += shaded(npcBody(npc, l, fy, shoulders, garbF), "nb");
  else switch (c) {
    case "fighter":
      body += `<path d="${shoulders}" fill="${steelF}" stroke="${shade(STEEL, -0.45)}" stroke-width="1.2"/>`;
      for (let y = fy + 32; y < 96; y += 5) body += `<path d="M18 ${y} Q48 ${y + 4} 78 ${y}" stroke="${shade(STEEL, -0.3)}" stroke-width="0.9" fill="none" stroke-dasharray="2 1.6"/>`;
      body += `<ellipse cx="19" cy="${fy + 36}" rx="12" ry="9" fill="${steelF}" stroke="${shade(STEEL, -0.45)}" stroke-width="1.2"/><ellipse cx="77" cy="${fy + 36}" rx="12" ry="9" fill="${steelF}" stroke="${shade(STEEL, -0.45)}" stroke-width="1.2"/>`;
      body += `<path d="M34 ${fy + 28} Q48 ${fy + 36} 62 ${fy + 28} L60 96 L36 96 Z" fill="${garbF}" opacity="0.92"/>`;
      body += `<path d="M34 ${fy + 28} Q48 ${fy + 36} 62 ${fy + 28} M35.5 ${fy + 33} L37 96 M60.5 ${fy + 33} L59 96" stroke="${GOLD}" stroke-width="1.1" fill="none" opacity="0.8"/>`;
      for (const x of [19, 77]) body += `<path d="M${x - 9} ${fy + 32} Q${x} ${fy + 26} ${x + 9} ${fy + 32}" stroke="#fff" stroke-width="1.2" fill="none" opacity="0.45" stroke-linecap="round"/>${[-6, 0, 6].map((d) => `<circle cx="${x + d}" cy="${fy + 40 - Math.abs(d) * 0.3}" r="0.9" fill="#eef2f8" stroke="${shade(STEEL, -0.5)}" stroke-width="0.3"/>`).join("")}`;
      break;
    case "cleric":
      body += `<path d="${shoulders}" fill="${steelF}" stroke="${shade(STEEL, -0.45)}" stroke-width="1.2"/>`;
      body += `<path d="M30 ${fy + 27} Q48 ${fy + 33} 66 ${fy + 27} L64 96 L32 96 Z" fill="${garbF}" stroke="${shade(garb, -0.4)}" stroke-width="1"/>`;
      for (let y = fy + 30; y < 96; y += 5) body += `<path d="M14 ${y} Q22 ${y + 2} 30 ${y + 1} M66 ${y + 1} Q74 ${y + 2} 82 ${y}" stroke="${shade(STEEL, -0.3)}" stroke-width="0.8" fill="none" stroke-dasharray="2 1.6"/>`;
      body += `<path d="M48 ${fy + 36} L48 ${fy + 50} M42 ${fy + 41} L54 ${fy + 41}" stroke="${GOLD}" stroke-width="3.4" stroke-linecap="round"/>`;
      body += `<path d="M47.4 ${fy + 37} L47.4 ${fy + 40} M43 ${fy + 40.4} L46 ${fy + 40.4}" stroke="#fff3c4" stroke-width="1" stroke-linecap="round" opacity="0.8"/><path d="M31 ${fy + 29} L33 96 M65 ${fy + 29} L63 96" stroke="${GOLD}" stroke-width="1.2" opacity="0.75"/>`;
      break;
    case "magic_user":
      body += `<path d="${shoulders}" fill="${garbF}" stroke="${shade(garb, -0.45)}" stroke-width="1.2"/>`;
      body += `<path d="M30 ${fy + 24} L40 ${fy + 34} L48 ${fy + 28} L56 ${fy + 34} L66 ${fy + 24} L70 ${fy + 16} L48 ${fy + 26} L26 ${fy + 16} Z" fill="${shade(garb, -0.25)}" stroke="${shade(garb, -0.5)}" stroke-width="1" stroke-linejoin="round"/>`;
      body += `<path d="M48 ${fy + 34} L48 96" stroke="${GOLD}" stroke-width="2"/><circle cx="48" cy="${fy + 40}" r="6" fill="#9cc3ff" opacity="0.25"/><circle cx="48" cy="${fy + 40}" r="3" fill="#9cc3ff" stroke="${GOLD}" stroke-width="0.8"/><circle cx="47" cy="${fy + 39}" r="0.9" fill="#fff"/>`;
      body += [[30, fy + 48], [24, fy + 62], [66, fy + 50], [72, fy + 64], [36, fy + 70]].map(([x, y]) => `<path d="M${x} ${y! - 2} L${x! + 0.6} ${y! - 0.6} L${x! + 2} ${y} L${x! + 0.6} ${y! + 0.6} L${x} ${y! + 2} L${x! - 0.6} ${y! + 0.6} L${x! - 2} ${y} L${x! - 0.6} ${y! - 0.6} Z" fill="${GOLD}" opacity="0.7"/>`).join("");
      break;
    case "thief":
      body += `<path d="${shoulders}" fill="url(#${id}-dark)" stroke="${shade(garb, -0.7)}" stroke-width="1.2"/>`;
      body += `<path d="M22 ${fy + 34} L70 96" stroke="${LEATHER}" stroke-width="5"/><path d="M60 ${fy + 34} L66 ${fy + 48}" stroke="${STEEL}" stroke-width="2.6" stroke-linecap="round"/><path d="M60.4 ${fy + 35} L63 ${fy + 41}" stroke="#fff" stroke-width="0.8" opacity="0.6" stroke-linecap="round"/>`;
      body += `<rect x="36" y="${fy + 47}" width="7" height="6" rx="1" fill="none" stroke="${GOLD}" stroke-width="1.3" transform="rotate(52 39.5 ${fy + 50})"/>${[0.2, 0.62, 0.8].map((t) => `<circle cx="${(22 + 48 * t).toFixed(1)}" cy="${(fy + 34 + (62 - fy) * t).toFixed(1)}" r="0.8" fill="#d8c89a"/>`).join("")}`;
      body += `<path d="M30 ${fy + 25} Q48 ${fy + 32} 66 ${fy + 25} Q60 ${fy + 34} 48 ${fy + 35} Q36 ${fy + 34} 30 ${fy + 25} Z" fill="${garbF}"/>`;
      break;
    case "dwarf":
      body += `<path d="M6 96 Q8 ${fy + 24} 48 ${fy + 22} Q88 ${fy + 24} 90 96 Z" fill="${steelF}" stroke="${shade(STEEL, -0.45)}" stroke-width="1.2"/>`;
      for (let y = fy + 30; y < 96; y += 5) if (y < fy + 37 || y > fy + 43) body += `<path d="M12 ${y} Q48 ${y + 4} 84 ${y}" stroke="${shade(STEEL, -0.3)}" stroke-width="0.8" fill="none" stroke-dasharray="2 1.6"/>`;
      body += `<path d="M14 ${fy + 40} L82 ${fy + 40}" stroke="${LEATHER}" stroke-width="4"/><rect x="43" y="${fy + 37}" width="10" height="7" rx="1.5" fill="${GOLD}" stroke="#7a5a1a" stroke-width="0.6"/><path d="M44.5 ${fy + 38.5} L49 ${fy + 38.5}" stroke="#fff3c4" stroke-width="0.9" opacity="0.8"/>`;
      body += `<path d="M28 ${fy + 26} Q48 ${fy + 32} 68 ${fy + 26} L66 96 L30 96 Z" fill="${garbF}" opacity="0.5"/>`;
      break;
    case "elf":
      body += `<path d="${shoulders}" fill="${garbF}" stroke="${shade(garb, -0.45)}" stroke-width="1.2"/>`;
      body += `<path d="M12 96 Q16 ${fy + 30} 34 ${fy + 25} L40 ${fy + 34} L22 96 Z M84 96 Q80 ${fy + 30} 62 ${fy + 25} L56 ${fy + 34} L74 96 Z" fill="${shade(garb, -0.3)}"/>`;
      body += `<path d="M38 ${fy + 28} Q48 ${fy + 34} 58 ${fy + 28}" stroke="${GOLD}" stroke-width="1.6" fill="none"/><path d="M48 ${fy + 30} Q52 ${fy + 34} 48 ${fy + 40} Q44 ${fy + 34} 48 ${fy + 30} Z" fill="#7fd1a0"/><circle cx="47" cy="${fy + 33}" r="0.8" fill="#fff"/>`;
      body += `<path d="M14 94 Q17 ${fy + 31} 34 ${fy + 26}" stroke="#fff" stroke-width="1" fill="none" opacity="0.3"/><path d="M48 ${fy + 40} L48 96" stroke="${shade(garb, -0.4)}" stroke-width="1" opacity="0.6"/>`;
      break;
    case "halfling":
      body += `<path d="M16 96 Q18 ${fy + 24} 48 ${fy + 22} Q78 ${fy + 24} 80 96 Z" fill="#efe6d2" stroke="#b9ab8c" stroke-width="1"/>`;
      body += `<path d="M18 96 Q20 ${fy + 30} 38 ${fy + 25} L44 96 Z M78 96 Q76 ${fy + 30} 58 ${fy + 25} L52 96 Z" fill="${garbF}" stroke="${shade(garb, -0.45)}" stroke-width="1"/>`;
      body += `<circle cx="42" cy="${fy + 38}" r="1.8" fill="${GOLD}"/><circle cx="54" cy="${fy + 38}" r="1.8" fill="${GOLD}"/><circle cx="41.4" cy="${fy + 37.4}" r="0.6" fill="#fff"/><circle cx="53.4" cy="${fy + 37.4}" r="0.6" fill="#fff"/>`;
      body += `<path d="M46 ${fy + 26} Q45 ${fy + 40} 47 96 M50 ${fy + 26} Q52 ${fy + 44} 49 96" stroke="#b9ab8c" stroke-width="0.8" fill="none" opacity="0.7"/>`;
      break;
  }
  // Light falls off down the body, so the face is what catches the eye.
  defs.push(`<linearGradient id="${id}-fall" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#0a0814" stop-opacity="0"/><stop offset="1" stop-color="#0a0814" stop-opacity="0.42"/></linearGradient>`);
  body += `<rect x="0" y="${fy + 30}" width="96" height="${66 - fy}" fill="url(#${id}-fall)"/>`;
  // Neck, in the shadow of the jaw.
  body += `<rect x="${fx - 6.5}" y="${fy + 12}" width="13" height="14" rx="5" fill="${skinF}"/><ellipse cx="${fx}" cy="${fy + ry - 2}" rx="${rx * 0.55}" ry="5" fill="${shade(skin, -0.5)}" opacity="0.45"/>`;

  // Ears (elves' are long and pointed).
  if (c === "elf") head += `<path d="M${fx - rx + 2} ${fy - 2} L${fx - rx - 12} ${fy - 14} L${fx - rx + 1} ${fy + 7} Z M${fx + rx - 2} ${fy - 2} L${fx + rx + 12} ${fy - 14} L${fx + rx - 1} ${fy + 7} Z" fill="${skinF}" stroke="${ol}" stroke-width="0.9" stroke-linejoin="round"/>`;
  else head += `<ellipse cx="${fx - rx + 1}" cy="${fy + 2}" rx="3.4" ry="5" fill="${skinF}"/><ellipse cx="${fx + rx - 1}" cy="${fy + 2}" rx="3.4" ry="5" fill="${skinF}"/>`;
  // The face.
  head += `<ellipse cx="${fx}" cy="${fy}" rx="${rx}" ry="${ry}" fill="${skinF}" stroke="${ol}" stroke-width="0.8"/>`;
  // Model the face: lit from the upper left, turning into shadow at the far cheek and the jaw.
  defs.push(`<radialGradient id="${id}-form" cx="40%" cy="34%" r="70%"><stop offset="0" stop-color="#fff6e6" stop-opacity="0.22"/><stop offset="0.45" stop-color="#fff6e6" stop-opacity="0"/><stop offset="0.78" stop-color="#1a1734" stop-opacity="0.05"/><stop offset="1" stop-color="#1a1734" stop-opacity="0.32"/></radialGradient>`);
  head += `<ellipse cx="${fx}" cy="${fy}" rx="${rx}" ry="${ry}" fill="url(#${id}-form)"/>`;
  head += `<ellipse cx="${fx - rx * 0.5}" cy="${fy + 3}" rx="${rx * 0.22}" ry="2.2" fill="#fff6e6" opacity="0.16"/><path d="M${fx + rx * 0.62} ${fy - ry * 0.72} A${rx} ${ry} 0 0 1 ${fx + rx * 0.72} ${fy + ry * 0.62}" stroke="#bcd0ff" stroke-width="1.1" fill="none" opacity="0.35" stroke-linecap="round"/><path d="M${fx - 5} ${fy + ry - 2.4} Q${fx} ${fy + ry - 0.6} ${fx + 5} ${fy + ry - 2.4}" stroke="${shade(skin, -0.45)}" stroke-width="1" fill="none" opacity="0.35" stroke-linecap="round"/>`;
  const blush = small ? 0.35 : l.female ? 0.2 : 0.1;
  head += `<circle cx="${fx - 9}" cy="${fy + 7}" r="${small ? 3.6 : 3.4}" fill="#e87a7a" opacity="${blush}"/><circle cx="${fx + 9}" cy="${fy + 7}" r="${small ? 3.6 : 3.4}" fill="#e87a7a" opacity="${blush}"/>`;
  const ey = fy + 1;
  // Eyes: whites, a coloured iris and a pupil with a catchlight, under a lid line.
  const iris = IRIS[hash(`${l.hair}${l.skin}${l.garb}`) % IRIS.length]!;
  const eye = (x: number) => `<ellipse cx="${x}" cy="${ey}" rx="3" ry="${l.female ? 2.5 : 2.2}" fill="#f3eee6"/><circle cx="${x}" cy="${ey + 0.1}" r="1.75" fill="${iris}"/><circle cx="${x}" cy="${ey + 0.1}" r="0.85" fill="#16121c"/><circle cx="${x + 0.6}" cy="${ey - 0.6}" r="0.55" fill="#fff"/><path d="M${x - 3.2} ${ey - 0.3} Q${x} ${ey - (l.female ? 3.4 : 3)} ${x + 3.2} ${ey - 0.3}" stroke="#2a2230" stroke-width="${l.female ? 1.2 : 1}" fill="none" stroke-linecap="round"/>`;
  head += eye(fx - 6.5) + eye(fx + 6.5);
  head += l.female
    ? `<path d="M${fx - 9.6} ${ey - 0.7} l-1.5 -1.3 M${fx + 9.6} ${ey - 0.7} l1.5 -1.3" stroke="#2a2230" stroke-width="1" stroke-linecap="round"/><path d="M${fx - 9} ${ey - 5.5} Q${fx - 6.5} ${ey - 7} ${fx - 4} ${ey - 5.6} M${fx + 9} ${ey - 5.5} Q${fx + 6.5} ${ey - 7} ${fx + 4} ${ey - 5.6}" stroke="${shade(hair, -0.2)}" stroke-width="1.1" fill="none" stroke-linecap="round"/><path d="M${fx - 4} ${fy + 10} Q${fx} ${fy + 13} ${fx + 4} ${fy + 10}" stroke="#b5525a" stroke-width="2" fill="none" stroke-linecap="round"/>`
    : `<path d="M${fx - 10} ${ey - 5} Q${fx - 6.5} ${ey - 7.5} ${fx - 3.5} ${ey - 5.5} M${fx + 10} ${ey - 5} Q${fx + 6.5} ${ey - 7.5} ${fx + 3.5} ${ey - 5.5}" stroke="${shade(hair, -0.2)}" stroke-width="2" fill="none" stroke-linecap="round"/><path d="M${fx - 4} ${fy + 10.5} Q${fx} ${fy + 12.5} ${fx + 4} ${fy + 10.5}" stroke="#7a4a3a" stroke-width="1.7" fill="none" stroke-linecap="round"/>`;
  head += `<path d="M${fx} ${ey + 2} Q${fx + 2.4} ${fy + 6.5} ${fx - 0.5} ${fy + 7}" stroke="${shade(skin, -0.3)}" stroke-width="1.1" fill="none" stroke-linecap="round"/><path d="M${fx - 1} ${ey + 2.5} L${fx - 1.2} ${fy + 5}" stroke="#fff" stroke-width="0.9" opacity="0.28" stroke-linecap="round"/>`;
  if (c === "thief" && style !== "helm") head += `<path d="M${fx - rx + 1} ${ey - 3} Q${fx} ${ey - 6} ${fx + rx - 1} ${ey - 3} L${fx + rx - 2} ${ey + 3} Q${fx} ${ey + 1} ${fx - rx + 2} ${ey + 3} Z" fill="${shade(garb, -0.6)}" opacity="0.92"/><ellipse cx="${fx - 6.5}" cy="${ey}" rx="2.4" ry="2.3" fill="#e8e4d8"/><ellipse cx="${fx + 6.5}" cy="${ey}" rx="2.4" ry="2.3" fill="#e8e4d8"/><circle cx="${fx - 6.5}" cy="${ey}" r="1.3" fill="#2a2230"/><circle cx="${fx + 6.5}" cy="${ey}" r="1.3" fill="#2a2230"/>`;

  // Beards: every male dwarf, and a male fighter or cleric with short hair.
  if (c === "dwarf" && !l.female) front += `<path d="M${fx - rx + 1} ${fy + 2} Q${fx - rx} ${fy + 34} ${fx} ${fy + 40} Q${fx + rx} ${fy + 34} ${fx + rx - 1} ${fy + 2} Q${fx + 9} ${fy + 14} ${fx} ${fy + 14} Q${fx - 9} ${fy + 14} ${fx - rx + 1} ${fy + 2} Z" fill="${hairF}" stroke="${shade(hair, -0.4)}" stroke-width="0.8"/><path d="M${fx - 7} ${fy + 9} Q${fx} ${fy + 6} ${fx + 7} ${fy + 9}" stroke="${shade(hair, -0.2)}" stroke-width="3.4" fill="none" stroke-linecap="round"/><path d="M${fx - 6} ${fy + 22} L${fx - 4} ${fy + 34} M${fx + 6} ${fy + 22} L${fx + 4} ${fy + 34}" stroke="${shade(hair, 0.2)}" stroke-width="1" opacity="0.6"/><path d="M${fx - 12} ${fy + 14} Q${fx - 11} ${fy + 24} ${fx - 7} ${fy + 31} M${fx + 12} ${fy + 14} Q${fx + 11} ${fy + 24} ${fx + 7} ${fy + 31} M${fx} ${fy + 18} L${fx} ${fy + 37} M${fx - 3} ${fy + 26} L${fx - 2} ${fy + 38} M${fx + 3} ${fy + 26} L${fx + 2} ${fy + 38}" stroke="${shade(hair, -0.38)}" stroke-width="0.8" fill="none" opacity="0.55"/>`;
  if (c === "dwarf" && l.female) front += `<path d="M${fx - rx + 1} ${fy + 2} Q${fx - rx - 1} ${fy + 18} ${fx - rx + 6} ${fy + 22} M${fx + rx - 1} ${fy + 2} Q${fx + rx + 1} ${fy + 18} ${fx + rx - 6} ${fy + 22}" stroke="${hairF}" stroke-width="5" fill="none" stroke-linecap="round"/>`;
  if ((c === "fighter" || c === "cleric") && !npc && !l.female && (style === "cropped" || style === "bald")) front += `<path d="M${fx - rx + 3} ${fy + 4} Q${fx - rx + 4} ${fy + 20} ${fx} ${fy + 22} Q${fx + rx - 4} ${fy + 20} ${fx + rx - 3} ${fy + 4} Q${fx + 8} ${fy + 15} ${fx} ${fy + 14.5} Q${fx - 8} ${fy + 15} ${fx - rx + 3} ${fy + 4} Z" fill="${hairF}" opacity="0.92"/>`;

  // Hair on top, or headgear.
  const top = fy - ry;
  if (style === "cropped" || style === "long" || style === "braids") {
    front +=
      c === "halfling"
        ? Array.from({ length: 7 }, (_, i) => `<circle cx="${fx - rx + 3 + i * ((2 * rx - 6) / 6)}" cy="${top + 6 + (i % 2) * 3}" r="5.6" fill="${hairF}"/>`).join("")
        : `<path d="M${fx - rx - 1} ${fy + 2} Q${fx - rx - 2} ${top - 2} ${fx} ${top - 3} Q${fx + rx + 2} ${top - 2} ${fx + rx + 1} ${fy + 2} Q${fx + rx - 4} ${top + 10} ${fx + 4} ${top + 9} Q${fx - 8} ${top + 9} ${fx - rx - 1} ${fy + 2} Z" fill="${hairF}"/>`;
  }
  if ((style === "cropped" || style === "long" || style === "braids") && c !== "halfling") {
    // A sheen where the light catches it, and a few strands.
    const strand = shade(hair, -0.35);
    front += `<path d="M${fx - rx + 3} ${top + 7} Q${fx - 6} ${top - 1} ${fx + 6} ${top}" stroke="${mix(hair, "#fff6e6", 0.45)}" stroke-width="1.8" fill="none" opacity="0.55" stroke-linecap="round"/>`;
    front += `<path d="M${fx - 3} ${top - 1} Q${fx - 9} ${top + 2} ${fx - rx + 2} ${top + 9} M${fx + 2} ${top - 1} Q${fx + 9} ${top + 2} ${fx + rx - 2} ${top + 10} M${fx + 7} ${top + 1} Q${fx + 3} ${top + 4} ${fx - 1} ${top + 8}" stroke="${strand}" stroke-width="0.8" fill="none" opacity="0.6" stroke-linecap="round"/>`;
  }
  if (style === "long" || (l.female && style === "cropped" && c !== "dwarf")) back += `<path d="M${fx - rx - 2} ${fy + 6} Q${fx - rx - 4} ${fy + 26} ${fx - 14} ${fy + 34} M${fx + rx + 2} ${fy + 6} Q${fx + rx + 4} ${fy + 26} ${fx + 14} ${fy + 34}" stroke="${shade(hair, -0.35)}" stroke-width="0.9" fill="none" opacity="0.55"/>`;
  if (style === "bald") front += `<ellipse cx="${fx - 6}" cy="${top + 6}" rx="6" ry="3" fill="#ffffff" opacity="0.18"/>`;
  if (style === "hood") {
    if (c === "magic_user") front += `<path d="M${fx - rx - 9} ${top + 12} Q${fx} ${top + 4} ${fx + rx + 9} ${top + 12} Q${fx} ${top + 17} ${fx - rx - 9} ${top + 12} Z" fill="${shade(garb, -0.25)}"/><path d="M${fx - rx + 2} ${top + 11} Q${fx - 2} ${top - 10} ${fx + 14} ${top - 26} Q${fx + 8} ${top - 6} ${fx + rx - 2} ${top + 11} Z" fill="${garbF}" stroke="${shade(garb, -0.5)}" stroke-width="1"/><path d="M${fx - rx + 3} ${top + 9} Q${fx} ${top + 12} ${fx + rx - 3} ${top + 9}" stroke="${GOLD}" stroke-width="2" fill="none"/><path d="M${fx + 2} ${top - 4} l1.2 -3 l1.2 3 l3 0.4 l-3 1 l-1.2 3 l-1.2 -3 l-3 -1 Z" fill="${GOLD}"/>`;
    else front += `<path d="M${fx - rx - 2} ${fy + 4} Q${fx - rx - 3} ${top - 6} ${fx} ${top - 7} Q${fx + rx + 3} ${top - 6} ${fx + rx + 2} ${fy + 4} Q${fx + rx - 2} ${top + 8} ${fx} ${top + 7} Q${fx - rx + 2} ${top + 8} ${fx - rx - 2} ${fy + 4} Z" fill="${c === "thief" ? `url(#${id}-dark)` : garbF}"/>`;
  }
  if (style === "helm") {
    const horns = c === "dwarf" ? `<path d="M${fx - rx} ${top + 8} Q${fx - rx - 12} ${top + 2} ${fx - rx - 9} ${top - 12} Q${fx - rx - 4} ${top} ${fx - rx + 6} ${top + 4} Z M${fx + rx} ${top + 8} Q${fx + rx + 12} ${top + 2} ${fx + rx + 9} ${top - 12} Q${fx + rx + 4} ${top} ${fx + rx - 6} ${top + 4} Z" fill="#efe6d2" stroke="#9a8c6a" stroke-width="0.8"/>` : "";
    front += `${horns}<path d="M${fx - rx - 2} ${fy - 1} Q${fx - rx - 2} ${top - 4} ${fx} ${top - 5} Q${fx + rx + 2} ${top - 4} ${fx + rx + 2} ${fy - 1} Z" fill="${steelF}" stroke="${shade(STEEL, -0.45)}" stroke-width="1"/><path d="M${fx - rx - 2} ${fy - 1} L${fx + rx + 2} ${fy - 1}" stroke="${shade(STEEL, -0.35)}" stroke-width="3" stroke-linecap="round"/><rect x="${fx - 2.2}" y="${fy - 6}" width="4.4" height="14" rx="2" fill="${shade(STEEL, -0.15)}"/>`;
  }
  if (c === "elf" && style !== "helm" && style !== "hood") front += `<path d="M${fx - rx + 1} ${top + 9} Q${fx} ${top + 3} ${fx + rx - 1} ${top + 9}" stroke="${GOLD}" stroke-width="1.8" fill="none"/><circle cx="${fx}" cy="${top + 5.5}" r="2.4" fill="#7fd1a0" stroke="${GOLD}" stroke-width="0.8"/>`;
  // An NPC's extras: the face first, then what's worn over the hair.
  const ex = new Set(l.extras ?? []);
  const geo = { fx, fy, rx, ry, top, ey, hair, hairF, skin, garb, female: l.female };
  if (ex.has("veil")) back = shaded(extraArt("veil", geo), "veil") + back;
  for (const e of EXTRAS) if (e !== "veil" && ex.has(e)) front += shaded(extraArt(e, geo), `x-${e}`);
  return { defs: defs.join(""), art: back + body + head + front };
}

/** The shoulders of an NPC outfit. */
function npcBody(kind: (typeof NPC_BODIES)[number], l: PcLook, fy: number, shoulders: string, garbF: string): string {
  const garb = l.garb;
  const edge = shade(garb, -0.45);
  switch (kind) {
    case "commoner":
      // A tunic with a laced collar.
      return `<path d="${shoulders}" fill="${garbF}" stroke="${edge}" stroke-width="1.2"/><path d="M40 ${fy + 24} L48 ${fy + 40} L56 ${fy + 24}" fill="${shade(garb, -0.3)}" stroke="${edge}" stroke-width="1"/><path d="M45 ${fy + 30} L51 ${fy + 32} M45 ${fy + 34} L51 ${fy + 36}" stroke="#e8dcc0" stroke-width="1"/>`;
    case "noble":
      // A doublet with a gold-trimmed high collar and a chain.
      return `<path d="${shoulders}" fill="${garbF}" stroke="${edge}" stroke-width="1.2"/><path d="M30 ${fy + 22} Q48 ${fy + 14} 66 ${fy + 22} L62 ${fy + 30} Q48 ${fy + 24} 34 ${fy + 30} Z" fill="${shade(garb, 0.2)}" stroke="${GOLD}" stroke-width="1.4"/><path d="M32 ${fy + 32} Q48 ${fy + 52} 64 ${fy + 32}" stroke="${GOLD}" stroke-width="2" fill="none" stroke-dasharray="3 1.5"/><circle cx="48" cy="${fy + 43}" r="3.4" fill="${GOLD}" stroke="${shade(GOLD, -0.4)}" stroke-width="0.8"/><path d="M48 ${fy + 34} L48 96" stroke="${GOLD}" stroke-width="1.2" opacity="0.6"/>`;
    case "priest":
      // Vestments: a robe with a stole hanging down the front.
      return `<path d="${shoulders}" fill="${garbF}" stroke="${edge}" stroke-width="1.2"/><path d="M36 ${fy + 24} L40 96 L48 96 L46 ${fy + 28} Z M60 ${fy + 24} L56 96 L48 96 L50 ${fy + 28} Z" fill="#e8dcc0" stroke="#a89a78" stroke-width="0.8"/><path d="M41 ${fy + 44} L45 ${fy + 44} M43 ${fy + 41} L43 ${fy + 48} M51 ${fy + 44} L55 ${fy + 44} M53 ${fy + 41} L53 ${fy + 48}" stroke="${GOLD}" stroke-width="1.4" stroke-linecap="round"/>`;
  }
}

interface FaceGeo {
  fx: number;
  fy: number;
  rx: number;
  ry: number;
  top: number;
  ey: number;
  hair: Hex;
  hairF: string;
  skin: Hex;
  garb: Hex;
  female: boolean;
}

function extraArt(e: Extra, g: FaceGeo): string {
  const { fx, fy, rx, ry, top, ey, hair, hairF, skin, garb } = g;
  switch (e) {
    case "apron":
      return `<path d="M30 96 L33 ${fy + 34} Q48 ${fy + 38} 63 ${fy + 34} L66 96 Z" fill="#ece4d0" stroke="#b0a488" stroke-width="1"/><path d="M33 ${fy + 34} L26 ${fy + 26} M63 ${fy + 34} L70 ${fy + 26}" stroke="#ece4d0" stroke-width="2.2"/><path d="M40 ${fy + 46} L56 ${fy + 46} L56 ${fy + 52} L40 ${fy + 52} Z" fill="none" stroke="#b0a488" stroke-width="0.9"/><path d="M41 ${fy + 47.5} L55 ${fy + 47.5}" stroke="#b0a488" stroke-width="0.5" stroke-dasharray="1 1"/><ellipse cx="58" cy="${fy + 60}" rx="3" ry="2" fill="#8a6a4a" opacity="0.3"/><path d="M34 ${fy + 40} Q35 ${fy + 60} 33 96 M62 ${fy + 40} Q61 ${fy + 60} 63 96" stroke="#b0a488" stroke-width="0.7" fill="none" opacity="0.6"/>`;
    case "mitre":
      return `<path d="M${fx - rx + 3} ${top + 8} L${fx - rx + 1} ${top - 12} Q${fx} ${top - 34} ${fx + rx - 1} ${top - 12} L${fx + rx - 3} ${top + 8} Q${fx} ${top + 4} ${fx - rx + 3} ${top + 8} Z" fill="#f2ead6" stroke="#b0a488" stroke-width="1"/><path d="M${fx} ${top - 24} L${fx} ${top + 5} M${fx - 6} ${top - 8} L${fx + 6} ${top - 8}" stroke="${GOLD}" stroke-width="2.4" stroke-linecap="round"/><path d="M${fx - rx + 2} ${top + 4} Q${fx} ${top} ${fx + rx - 2} ${top + 4}" stroke="${GOLD}" stroke-width="2" fill="none"/>`;
    case "crown":
      return `<path d="M${fx - rx} ${top + 8} L${fx - rx - 1} ${top - 8} L${fx - rx / 2} ${top} L${fx} ${top - 12} L${fx + rx / 2} ${top} L${fx + rx + 1} ${top - 8} L${fx + rx} ${top + 8} Z" fill="${GOLD}" stroke="${shade(GOLD, -0.45)}" stroke-width="1" stroke-linejoin="round"/><path d="M${fx - rx} ${top + 6.5} L${fx + rx} ${top + 6.5}" stroke="#fff3c4" stroke-width="0.9" opacity="0.7"/><path d="M${fx - rx} ${top + 1} L${fx + rx} ${top + 1}" stroke="${shade(GOLD, -0.4)}" stroke-width="0.7" opacity="0.6"/><circle cx="${fx - 0.8}" cy="${top + 2.2}" r="0.7" fill="#fff"/><circle cx="${fx}" cy="${top + 3}" r="2.4" fill="#d04a5a"/><circle cx="${fx - rx / 2 - 2}" cy="${top + 4}" r="1.6" fill="#4ab0e0"/><circle cx="${fx + rx / 2 + 2}" cy="${top + 4}" r="1.6" fill="#4ab0e0"/>`;
    case "circlet":
      return `<path d="M${fx - rx + 1} ${top + 11} Q${fx} ${top + 5} ${fx + rx - 1} ${top + 11}" stroke="${GOLD}" stroke-width="1.8" fill="none"/><path d="M${fx} ${top + 5} l2.4 3 l-2.4 3 l-2.4 -3 Z" fill="#c6a6ff" stroke="${GOLD}" stroke-width="0.7"/>`;
    case "wide_hat":
      return `<ellipse cx="${fx}" cy="${top + 7}" rx="${rx + 15}" ry="5.5" fill="${shade(garb, -0.35)}" stroke="${shade(garb, -0.6)}" stroke-width="1"/><path d="M${fx - rx - 13} ${top + 6} Q${fx} ${top + 0.5} ${fx + rx + 13} ${top + 6}" stroke="#fff" stroke-width="0.9" fill="none" opacity="0.25"/><path d="M${fx - rx + 2} ${top + 6} Q${fx - rx + 2} ${top - 14} ${fx} ${top - 14} Q${fx + rx - 2} ${top - 14} ${fx + rx - 2} ${top + 6} Z" fill="${shade(garb, -0.3)}" stroke="${shade(garb, -0.6)}" stroke-width="1"/><path d="M${fx - rx + 2} ${top + 2} L${fx + rx - 2} ${top + 2}" stroke="${GOLD}" stroke-width="2.2"/><path d="M${fx + rx - 4} ${top - 2} Q${fx + rx + 14} ${top - 20} ${fx + rx + 6} ${top - 26}" stroke="#d84a4a" stroke-width="2.4" fill="none" stroke-linecap="round"/>`;
    case "straw_hat":
      return `<ellipse cx="${fx}" cy="${top + 7}" rx="${rx + 13}" ry="5" fill="#e0c47a" stroke="#a88a48" stroke-width="1"/><ellipse cx="${fx}" cy="${top + 7}" rx="${rx + 9}" ry="3.4" fill="none" stroke="#a88a48" stroke-width="0.6" stroke-dasharray="1.4 1.2" opacity="0.7"/><path d="M${fx - rx + 4} ${top + 6} Q${fx - rx + 6} ${top - 9} ${fx} ${top - 9} Q${fx + rx - 6} ${top - 9} ${fx + rx - 4} ${top + 6} Z" fill="#e8cf88" stroke="#a88a48" stroke-width="1"/><path d="M${fx - rx + 4} ${top + 2} L${fx + rx - 4} ${top + 2}" stroke="#8a5a32" stroke-width="2"/><path d="M${fx - rx - 10} ${top + 8} L${fx + rx + 10} ${top + 8}" stroke="#a88a48" stroke-width="0.6" stroke-dasharray="1.5 2"/>`;
    case "cap":
      return `<path d="M${fx - rx - 1} ${top + 9} Q${fx - rx} ${top - 8} ${fx + 4} ${top - 7} Q${fx + rx + 10} ${top - 4} ${fx + rx + 6} ${top + 8} Z" fill="${shade(garb, -0.2)}" stroke="${shade(garb, -0.55)}" stroke-width="1"/><path d="M${fx - rx - 2} ${top + 9} L${fx + rx + 2} ${top + 9}" stroke="${shade(garb, -0.45)}" stroke-width="2.6" stroke-linecap="round"/>`;
    case "eyepatch":
      return `<path d="M${fx - rx + 1} ${ey - 7} L${fx + rx - 2} ${ey + 4}" stroke="#1e1a22" stroke-width="1.2"/><ellipse cx="${fx + 6.5}" cy="${ey}" rx="4.6" ry="4" fill="#1e1a22"/>`;
    case "scar":
      return `<path d="M${fx - 10} ${ey - 8} L${fx - 4} ${ey + 8}" stroke="${shade(skin, -0.35)}" stroke-width="1.4" stroke-linecap="round"/><path d="M${fx - 9} ${ey - 4} l2 -1 M${fx - 7.5} ${ey} l2 -1 M${fx - 6} ${ey + 4} l2 -1" stroke="${shade(skin, -0.35)}" stroke-width="0.9"/>`;
    case "wrinkles":
      return `<path d="M${fx - 8} ${top + 12} Q${fx} ${top + 10} ${fx + 8} ${top + 12} M${fx - 6} ${top + 15} Q${fx} ${top + 13.5} ${fx + 6} ${top + 15}" stroke="${shade(skin, -0.25)}" stroke-width="0.8" fill="none"/><path d="M${fx - 11} ${ey + 1} l-2.6 1.6 M${fx + 11} ${ey + 1} l2.6 1.6 M${fx - 7} ${fy + 6} Q${fx - 8} ${fy + 10} ${fx - 6} ${fy + 12} M${fx + 7} ${fy + 6} Q${fx + 8} ${fy + 10} ${fx + 6} ${fy + 12}" stroke="${shade(skin, -0.28)}" stroke-width="0.8" fill="none"/>`;
    case "moustache":
      return `<path d="M${fx} ${fy + 8.5} Q${fx - 5} ${fy + 6.5} ${fx - 11} ${fy + 12} Q${fx - 5} ${fy + 10.5} ${fx} ${fy + 10.5} Q${fx + 5} ${fy + 10.5} ${fx + 11} ${fy + 12} Q${fx + 5} ${fy + 6.5} ${fx} ${fy + 8.5} Z" fill="${hairF}" stroke="${shade(hair, -0.4)}" stroke-width="0.6"/>`;
    case "long_beard":
      return `<path d="M${fx - rx + 2} ${fy + 4} Q${fx - rx - 2} ${fy + 36} ${fx} ${fy + 50} Q${fx + rx + 2} ${fy + 36} ${fx + rx - 2} ${fy + 4} Q${fx + 8} ${fy + 15} ${fx} ${fy + 14} Q${fx - 8} ${fy + 15} ${fx - rx + 2} ${fy + 4} Z" fill="${hairF}" stroke="${shade(hair, -0.35)}" stroke-width="0.8"/><path d="M${fx - 6} ${fy + 9} Q${fx} ${fy + 6.5} ${fx + 6} ${fy + 9}" stroke="${hairF}" stroke-width="3.4" fill="none" stroke-linecap="round"/><path d="M${fx - 5} ${fy + 22} L${fx - 3} ${fy + 42} M${fx + 5} ${fy + 22} L${fx + 3} ${fy + 42} M${fx} ${fy + 20} L${fx} ${fy + 46}" stroke="${shade(hair, -0.2)}" stroke-width="0.9" opacity="0.7"/>`;
    case "earrings":
      return `<circle cx="${fx - rx + 1}" cy="${fy + 9}" r="2.2" fill="none" stroke="${GOLD}" stroke-width="1.3"/><circle cx="${fx + rx - 1}" cy="${fy + 9}" r="2.2" fill="none" stroke="${GOLD}" stroke-width="1.3"/>`;
    case "spectacles":
      return `<circle cx="${fx - 6.5}" cy="${ey}" r="4.4" fill="#e8f4ff" fill-opacity="0.25" stroke="#c9a14a" stroke-width="1.1"/><circle cx="${fx + 6.5}" cy="${ey}" r="4.4" fill="#e8f4ff" fill-opacity="0.25" stroke="#c9a14a" stroke-width="1.1"/><path d="M${fx - 2.1} ${ey} L${fx + 2.1} ${ey}" stroke="#c9a14a" stroke-width="1"/>`;
    case "veil":
      return `<path d="M${fx - rx - 6} 96 Q${fx - rx - 9} ${top - 4} ${fx} ${top - 7} Q${fx + rx + 9} ${top - 4} ${fx + rx + 6} 96 Z" fill="#f2ead6" stroke="#b0a488" stroke-width="1"/><path d="M${fx - rx - 4} ${fy + 10} Q${fx - rx - 5} ${fy + 30} ${fx - rx - 2} 96 M${fx + rx + 4} ${fy + 10} Q${fx + rx + 5} ${fy + 30} ${fx + rx + 2} 96" stroke="#b0a488" stroke-width="0.8" fill="none" opacity="0.6"/>`;
    case "pipe":
      return `<path d="M${fx + 3} ${fy + 11} Q${fx + 12} ${fy + 16} ${fx + 18} ${fy + 14}" stroke="#5a3a22" stroke-width="2" fill="none" stroke-linecap="round"/><path d="M${fx + 16} ${fy + 8} L${fx + 22} ${fy + 8} L${fx + 21} ${fy + 15} L${fx + 17} ${fy + 15} Z" fill="#6b4527" stroke="#3a2414" stroke-width="0.8"/><path d="M${fx + 19} ${fy + 6} Q${fx + 16} ${fy} ${fx + 21} ${fy - 6} Q${fx + 25} ${fy - 11} ${fx + 22} ${fy - 16}" stroke="#d8d4e0" stroke-width="1.6" fill="none" opacity="0.5" stroke-linecap="round"/>`;
    case "rags":
      return `<path d="M24 ${fy + 34} l6 4 l-3 6 M70 ${fy + 36} l-5 5 l4 4 M40 ${fy + 50} l5 2 l-2 5" stroke="${shade(garb, -0.55)}" stroke-width="1.4" fill="none"/><path d="M58 ${fy + 44} l8 -2 l1 7 l-8 1 Z M28 ${fy + 52} l7 0 l0 6 l-7 0 Z" fill="${shade(garb, 0.25)}" stroke="${shade(garb, -0.5)}" stroke-width="0.8"/>`;
  }
}

/** A portrait, square, with a soft background in the character's garb colour. */
export function pcPortrait(l: PcLook, size = 96, uid = ""): string {
  const id = uniq(`pc${uid}${l.classId}`);
  const { defs, art } = bust(l, id);
  const bg = shade(l.garb, -0.62);
  const fin = frameFinish(id, 96, 96, 18);
  return svg(
    "0 0 96 96",
    `<defs>${defs}${fin.defs}<radialGradient id="${id}-bg" cx="38%" cy="30%" r="80%"><stop offset="0" stop-color="${mix(shade(bg, 0.32), "#ffd9a0", 0.12)}"/><stop offset="0.6" stop-color="${bg}"/><stop offset="1" stop-color="${shade(bg, -0.45)}"/></radialGradient><clipPath id="${id}-clip"><rect width="96" height="96" rx="18"/></clipPath></defs>
    <rect width="96" height="96" rx="18" fill="url(#${id}-bg)"/><g clip-path="url(#${id}-clip)">${art}</g>${fin.over}`,
    size,
    ` class="portrait" aria-hidden="true"`,
  );
}

/** The round combat icon: the face in a ring of the player's colour, with the class's emblem. */
export function pcIcon(l: PcLook, size = 48, uid = ""): string {
  const id = uniq(`pi${uid}${l.classId}`);
  const { defs, art } = bust(l, id);
  return svg(
    "0 0 64 64",
    `<defs>${defs}<clipPath id="${id}-clip"><circle cx="32" cy="32" r="27"/></clipPath>
    <linearGradient id="${id}-ring" x1="0.2" y1="0" x2="0.8" y2="1"><stop offset="0" stop-color="${mix(l.icon, "#fff6e6", 0.45)}"/><stop offset="0.45" stop-color="${l.icon}"/><stop offset="1" stop-color="${shade(l.icon, -0.45)}"/></linearGradient>
    <radialGradient id="${id}-bg" cx="40%" cy="30%" r="75%"><stop offset="0" stop-color="${mix(shade(l.garb, -0.35), "#ffd9a0", 0.1)}"/><stop offset="1" stop-color="${shade(l.garb, -0.72)}"/></radialGradient>
    <radialGradient id="${id}-in" cx="50%" cy="50%" r="50%"><stop offset="0.78" stop-color="#000" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity="0.45"/></radialGradient></defs>
    <circle cx="32" cy="33" r="31" fill="#000" opacity="0.28"/><circle cx="32" cy="32" r="31" fill="url(#${id}-ring)"/><circle cx="32" cy="32" r="29" fill="none" stroke="${shade(l.icon, -0.35)}" stroke-width="0.8" opacity="0.7"/><circle cx="32" cy="32" r="27" fill="url(#${id}-bg)"/>
    <g clip-path="url(#${id}-clip)"><svg x="4" y="4" width="56" height="56" viewBox="14 4 68 68">${art}</svg><circle cx="32" cy="32" r="27" fill="url(#${id}-in)"/></g>
    <circle cx="32" cy="32" r="27" fill="none" stroke="rgba(0,0,0,.45)" stroke-width="1.5"/>
    <path d="M8.5 24 A25 25 0 0 1 55.5 24" fill="none" stroke="#fff" stroke-opacity="0.35" stroke-width="1.6" stroke-linecap="round"/><path d="M5 22 A29 29 0 0 1 22 4.6" fill="none" stroke="#fff" stroke-opacity="0.5" stroke-width="1.2" stroke-linecap="round"/><circle cx="32" cy="32" r="31" fill="none" stroke="rgba(0,0,0,.4)" stroke-width="1"/>
    <circle cx="51" cy="52.2" r="11" fill="#000" opacity="0.3"/><circle cx="51" cy="51" r="11" fill="url(#${id}-ring)" stroke="#1b1826" stroke-width="2"/><path d="M44 47 A8.5 8.5 0 0 1 52 42.6" fill="none" stroke="#fff" stroke-opacity="0.55" stroke-width="1.1" stroke-linecap="round"/><svg x="44" y="44" width="14" height="14" viewBox="0 0 20 20">${classEmblem(l.classId)}</svg>`,
    size,
    ` class="token" aria-hidden="true"`,
  );
}

export { esc };
