// Item icons: the equipment catalog's weapons, armour, gear and ammunition, a generic set for magic
// items by kind, and treasure. Each is drawn in a 48 × 48 box on a rounded tile.
import { emblem } from "./emblems";
import { type Hex, esc, hash, hsl, shade, shadeFills, svg, uid as uniq } from "./paint";
import { itemRef, sizedSvg } from "./registry";

/**
 * The tile an item sits on: lit from above, with a bevel, and a soft shadow under the item so it
 * lifts off the tile. `id` names the gradients and the shadow filter.
 */
function tile(id: string): { defs: string; back: string; front: string; lift: string } {
  return {
    defs: `<linearGradient id="${id}-tile" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#314454"/><stop offset="1" stop-color="#0e1921"/></linearGradient><filter id="${id}-lift" x="-20%" y="-20%" width="150%" height="150%"><feDropShadow dx="0.7" dy="1.3" stdDeviation="0.8" flood-color="#06050c" flood-opacity="0.6"/></filter>`,
    back: `<rect x="1" y="1" width="46" height="46" rx="3" fill="url(#${id}-tile)" stroke="#987547" stroke-width="1"/>
      <path d="M4 16L16 4H32L44 16V32L32 44H16L4 32Z" stroke="#8096a1" fill="#101f29" opacity=".38" stroke-width=".65"/>
      <path d="M4 11V4H11M37 4H44V11M44 37V44H37M11 44H4V37" fill="none" stroke="#c7a56b" stroke-width="1.15"/>`,
    front: `<path d="M10 2 H38" stroke="#fff" stroke-opacity="0.16" stroke-width="1" stroke-linecap="round"/>`,
    lift: `url(#${id}-lift)`,
  };
}

const WOOD = "#9a6a3e";
const DARKWOOD = "#6b4527";
const STEEL = "#c9d1de";
const IRON = "#8a93a6";
const GOLD = "#e0b84e";
const LEATHER = "#8a5a34";
const CLOTH = "#c8b88e";
const ROPE = "#c8a46a";

const o = (c: Hex) => shade(c, -0.5);

/** A blade from the hilt at (x, y) up to its tip, `len` long, `w` wide, tilted 45° up-right. */
function blade(len: number, w: number, hiltX = 12, hiltY = 36): string {
  const k = Math.SQRT1_2;
  const tx = hiltX + len * k;
  const ty = hiltY - len * k;
  const n = w * k;
  const sx = tx - 3 * k;
  const sy = ty + 3 * k;
  // The lower bevel falls into shadow; a fuller runs down the middle, with the light along its edge.
  const fx = hiltX + (sx - hiltX) * 0.72;
  const fy = hiltY + (sy - hiltY) * 0.72;
  return `<path d="M${hiltX + n} ${hiltY + n} L${sx + n} ${sy + n} L${tx} ${ty} L${sx - n} ${sy - n} L${hiltX - n} ${hiltY - n} Z" fill="${STEEL}" stroke="${o(STEEL)}" stroke-width="1" stroke-linejoin="round"/><path d="M${hiltX} ${hiltY} L${sx} ${sy} L${tx} ${ty} L${sx + n} ${sy + n} L${hiltX + n} ${hiltY + n} Z" fill="#3a4258" opacity="0.28"/><path d="M${hiltX + 1.5 * k} ${hiltY - 1.5 * k} L${fx} ${fy}" stroke="${o(STEEL)}" stroke-width="${Math.max(0.6, w * 0.32)}" opacity="0.55" stroke-linecap="round"/><path d="M${hiltX - n * 0.45} ${hiltY - n * 0.45} L${sx - n * 0.45} ${sy - n * 0.45}" stroke="#ffffff" stroke-width="0.8" opacity="0.7"/>`;
}

function hilt(x = 12, y = 36, guard = 7, grip = 7, pommel = GOLD): string {
  const k = Math.SQRT1_2;
  return `<path d="M${x - guard * k} ${y - guard * k} L${x + guard * k} ${y + guard * k}" stroke="${o(GOLD)}" stroke-width="4.2" stroke-linecap="round"/><path d="M${x - guard * k} ${y - guard * k} L${x + guard * k} ${y + guard * k}" stroke="${GOLD}" stroke-width="3" stroke-linecap="round"/><path d="M${x - guard * k * 0.8} ${y - guard * k * 0.8 - 0.6} L${x} ${y - 0.6}" stroke="#fff6d8" stroke-width="0.8" opacity="0.7" stroke-linecap="round"/><path d="M${x} ${y} L${x - grip * k} ${y + grip * k}" stroke="${o(LEATHER)}" stroke-width="4.4" stroke-linecap="round"/><path d="M${x} ${y} L${x - grip * k} ${y + grip * k}" stroke="${LEATHER}" stroke-width="3.4" stroke-linecap="round"/><path d="M${x} ${y} L${x - grip * k} ${y + grip * k}" stroke="${shade(LEATHER, -0.4)}" stroke-width="3.4" stroke-dasharray="0.7 1.2"/><circle cx="${x - (grip + 1.5) * k}" cy="${y + (grip + 1.5) * k}" r="2.4" fill="${pommel}" stroke="${o(pommel)}" stroke-width="0.8"/>`;
}

function haft(x1: number, y1: number, x2: number, y2: number, w = 3, c = WOOD): string {
  // The light side: a strip offset toward the upper left, so the shaft reads as round.
  const len = Math.hypot(x2 - x1, y2 - y1) || 1;
  let nx = (y1 - y2) / len;
  let ny = (x2 - x1) / len;
  if (nx + ny > 0) [nx, ny] = [-nx, -ny];
  const d = w * 0.24;
  const at = (t: number, off: number) => `${(x1 + (x2 - x1) * t + nx * off).toFixed(1)} ${(y1 + (y2 - y1) * t + ny * off).toFixed(1)}`;
  const grain = c === WOOD || c === DARKWOOD ? `<path d="M${at(0.22, -d)} L${at(0.34, -d)} M${at(0.55, d * 0.6)} L${at(0.7, d * 0.6)}" stroke="${shade(c, -0.35)}" stroke-width="0.6" opacity="0.7"/>` : "";
  return `<path d="M${x1} ${y1} L${x2} ${y2}" stroke="${o(c)}" stroke-width="${w + 1.6}" stroke-linecap="round"/><path d="M${x1} ${y1} L${x2} ${y2}" stroke="${c}" stroke-width="${w}" stroke-linecap="round"/><path d="M${at(0.06, d)} L${at(0.94, d)}" stroke="${shade(c, 0.35)}" stroke-width="${(w * 0.3).toFixed(2)}" opacity="0.7" stroke-linecap="round"/>${grain}`;
}

const ART: Record<string, () => string> = {
  // Weapons.
  sword: () => blade(26, 2.6) + hilt(),
  short_sword: () => blade(19, 2.6, 15, 33) + hilt(15, 33),
  two_handed_sword: () => blade(32, 3, 10, 38) + hilt(10, 38, 9, 10),
  dagger: () => blade(13, 2.4, 19, 30) + hilt(19, 30, 5, 6),
  silver_dagger: () => blade(13, 2.4, 19, 30).replace(new RegExp(STEEL, "g"), "#eef2fa") + hilt(19, 30, 5, 6, "#d8dde8") + `<circle cx="32" cy="16" r="1.4" fill="#fff"/>`,
  battle_axe: () => haft(12, 42, 34, 8) + `<path d="M30 10 Q42 8 42 22 Q36 18 31 21 Q30 30 22 28 Q26 22 24 16 Z" fill="${STEEL}" stroke="${o(STEEL)}" stroke-width="1" stroke-linejoin="round"/>`,
  hand_axe: () => haft(14, 40, 30, 14) + `<path d="M27 12 Q38 12 37 23 Q32 20 28 22 Z" fill="${STEEL}" stroke="${o(STEEL)}" stroke-width="1" stroke-linejoin="round"/>`,
  mace: () => haft(13, 40, 29, 17) + `<circle cx="31" cy="15" r="7" fill="${IRON}" stroke="${o(IRON)}" stroke-width="1"/>${[0, 1, 2, 3, 4, 5].map((i) => `<circle cx="${31 + Math.cos(i) * 7}" cy="${15 + Math.sin(i) * 7}" r="1.8" fill="${IRON}" stroke="${o(IRON)}" stroke-width="0.6"/>`).join("")}<circle cx="29" cy="13" r="2" fill="#fff" opacity="0.5"/>`,
  war_hammer: () => haft(13, 41, 30, 14) + `<rect x="22" y="7" width="18" height="10" rx="2" transform="rotate(45 31 12)" fill="${IRON}" stroke="${o(IRON)}" stroke-width="1"/>`,
  club: () => `<path d="M11 40 L29 12 Q34 8 37 12 Q38 16 33 18 L15 42 Z" fill="${WOOD}" stroke="${o(WOOD)}" stroke-width="1.1" stroke-linejoin="round"/><circle cx="31" cy="15" r="1.2" fill="${DARKWOOD}"/><circle cx="27" cy="22" r="1" fill="${DARKWOOD}"/>`,
  staff: () => haft(10, 42, 38, 6, 3.4) + `<circle cx="38" cy="6" r="3" fill="${DARKWOOD}"/>`,
  spear: () => haft(10, 42, 34, 12, 2.6) + `<path d="M40 6 L36 16 L30 12 Z" fill="${STEEL}" stroke="${o(STEEL)}" stroke-width="1" stroke-linejoin="round"/>`,
  javelin: () => haft(12, 40, 34, 14, 2) + `<path d="M39 8 L35 15 L31 12 Z" fill="${STEEL}" stroke="${o(STEEL)}" stroke-width="1"/>`,
  lance: () => haft(8, 44, 32, 14, 3) + `<path d="M40 6 L34 18 L28 12 Z" fill="${STEEL}" stroke="${o(STEEL)}" stroke-width="1"/><path d="M10 34 Q18 34 16 42" fill="none" stroke="${GOLD}" stroke-width="3"/>`,
  pole_arm: () => haft(10, 42, 34, 10, 2.6) + `<path d="M30 8 Q42 6 42 18 Q36 14 33 16 Z M36 6 L40 2 L38 8 Z" fill="${STEEL}" stroke="${o(STEEL)}" stroke-width="1" stroke-linejoin="round"/>`,
  short_bow: () => `<path d="M14 8 Q36 12 36 34" fill="none" stroke="${WOOD}" stroke-width="3.4" stroke-linecap="round"/><path d="M14 8 L36 34" stroke="#eee6d0" stroke-width="0.9"/>`,
  long_bow: () => `<path d="M8 6 Q40 8 42 40" fill="none" stroke="${WOOD}" stroke-width="3.4" stroke-linecap="round"/><path d="M8 6 L42 40" stroke="#eee6d0" stroke-width="0.9"/><path d="M22 14 l3 3" stroke="${LEATHER}" stroke-width="4"/>`,
  crossbow: () => `${haft(12, 38, 32, 18, 4, DARKWOOD)}<path d="M20 10 Q30 18 38 28" fill="none" stroke="${IRON}" stroke-width="3" stroke-linecap="round"/><path d="M20 10 L26 24 L38 28" fill="none" stroke="#eee6d0" stroke-width="0.9"/>`,
  sling: () => `<path d="M10 10 Q18 26 22 30 M38 10 Q30 26 26 30" fill="none" stroke="${LEATHER}" stroke-width="1.8"/><ellipse cx="24" cy="32" rx="6" ry="4" fill="${LEATHER}" stroke="${o(LEATHER)}" stroke-width="1"/><circle cx="24" cy="30" r="2.6" fill="#a8a4a0"/>`,
  // Ammunition.
  arrows: () => [0, 1, 2].map((i) => `${haft(10 + i * 5, 40, 30 + i * 5, 12, 1.4, "#c8a46a")}<path d="M${33 + i * 5} 8 L${28 + i * 5} 12 L${31 + i * 5} 15 Z" fill="${STEEL}"/><path d="M${10 + i * 5} 40 l-2 -5 M${10 + i * 5} 40 l5 -1" stroke="#c84a4a" stroke-width="2"/>`).join(""),
  silver_tipped_arrow: () => `${haft(12, 40, 34, 12, 1.6, "#c8a46a")}<path d="M38 7 L32 11 L36 15 Z" fill="#f4f6fc" stroke="#9aa3b5" stroke-width="0.8"/><path d="M12 40 l-2 -6 M12 40 l6 -1" stroke="#4a8ac8" stroke-width="2.2"/>`,
  crossbow_bolts: () => [0, 1].map((i) => `${haft(14 + i * 7, 38, 30 + i * 7, 16, 2, DARKWOOD)}<path d="M${34 + i * 7} 12 L${28 + i * 7} 16 L${32 + i * 7} 19 Z" fill="${STEEL}"/>`).join(""),
  sling_stones: () => [[18, 28, 6], [30, 30, 5.4], [24, 20, 5]].map(([x, y, r]) => `<circle cx="${x}" cy="${y}" r="${r}" fill="#a8a4a0" stroke="#5e5a56" stroke-width="1"/><circle cx="${x! - 1.5}" cy="${y! - 1.5}" r="1.4" fill="#fff" opacity="0.5"/>`).join(""),
  // Armour.
  leather: () => `<path d="M14 10 L20 8 Q24 12 28 8 L34 10 L38 20 L33 22 L33 40 L15 40 L15 22 L10 20 Z" fill="${LEATHER}" stroke="${o(LEATHER)}" stroke-width="1.1" stroke-linejoin="round"/><path d="M15 30 L33 30" stroke="${DARKWOOD}" stroke-width="2"/><circle cx="24" cy="30" r="1.6" fill="${GOLD}"/>`,
  chainmail: () => `<path d="M14 10 L20 8 Q24 12 28 8 L34 10 L38 22 L33 23 L34 41 L14 41 L15 23 L10 22 Z" fill="${IRON}" stroke="${o(IRON)}" stroke-width="1.1" stroke-linejoin="round"/>${Array.from({ length: 6 }, (_, i) => `<path d="M16 ${15 + i * 4.5} L32 ${15 + i * 4.5}" stroke="${shade(IRON, -0.3)}" stroke-width="1.2" stroke-dasharray="1.6 1.4"/>`).join("")}`,
  plate_mail: () => `<path d="M14 11 Q24 6 34 11 L35 26 Q24 32 13 26 Z" fill="${STEEL}" stroke="${o(STEEL)}" stroke-width="1.1"/><path d="M15 28 Q24 33 33 28 L32 40 L16 40 Z" fill="${shade(STEEL, -0.1)}" stroke="${o(STEEL)}" stroke-width="1.1"/><ellipse cx="11" cy="14" rx="5" ry="4" fill="${STEEL}" stroke="${o(STEEL)}"/><ellipse cx="37" cy="14" rx="5" ry="4" fill="${STEEL}" stroke="${o(STEEL)}"/><path d="M20 13 Q22 20 20 25" stroke="#fff" stroke-width="1.4" opacity="0.6" fill="none"/>`,
  shield: () => `<path d="M24 6 Q34 8 40 10 Q40 30 24 42 Q8 30 8 10 Q14 8 24 6 Z" fill="#9a3a3a" stroke="${o("#9a3a3a")}" stroke-width="1.2"/><path d="M24 9 L24 39 M11 16 L37 16" stroke="${GOLD}" stroke-width="2.4"/><path d="M24 6 Q34 8 40 10 Q40 30 24 42 Q8 30 8 10 Q14 8 24 6 Z" fill="none" stroke="${GOLD}" stroke-width="1.4" opacity="0.7"/>`,
  // Gear.
  backpack: () => `<path d="M14 16 Q14 10 24 10 Q34 10 34 16 L36 40 Q24 43 12 40 Z" fill="${LEATHER}" stroke="${o(LEATHER)}" stroke-width="1.1"/><path d="M15 18 Q24 22 33 18 L33 24 Q24 28 15 24 Z" fill="${shade(LEATHER, -0.2)}"/><rect x="22" y="22" width="4" height="5" rx="1" fill="${GOLD}"/><path d="M18 10 Q24 4 30 10" fill="none" stroke="${DARKWOOD}" stroke-width="2"/>`,
  crowbar: () => `<path d="M12 40 L32 12 Q35 8 38 11" fill="none" stroke="${o(IRON)}" stroke-width="4.6" stroke-linecap="round"/><path d="M12 40 L32 12 Q35 8 38 11" fill="none" stroke="${IRON}" stroke-width="3" stroke-linecap="round"/>`,
  garlic: () => `<path d="M24 12 Q36 18 34 30 Q32 40 24 40 Q16 40 14 30 Q12 18 24 12 Z" fill="#f2ecdc" stroke="#b8ad92" stroke-width="1.1"/><path d="M24 14 Q22 26 24 40 M20 16 Q16 28 19 39 M28 16 Q32 28 29 39" stroke="#d6cbb0" stroke-width="1" fill="none"/><path d="M24 12 L24 6" stroke="#9ab070" stroke-width="2" stroke-linecap="round"/>`,
  grappling_hook: () => `<path d="M24 8 L24 32" stroke="${IRON}" stroke-width="3" stroke-linecap="round"/><path d="M24 32 Q14 34 12 24 M24 32 Q34 34 36 24 M24 32 Q24 40 24 40" fill="none" stroke="${IRON}" stroke-width="3" stroke-linecap="round"/><circle cx="24" cy="7" r="3" fill="none" stroke="${IRON}" stroke-width="2"/><path d="M24 4 Q34 -2 40 8" fill="none" stroke="${ROPE}" stroke-width="2"/>`,
  hammer: () => haft(14, 40, 28, 18) + `<rect x="20" y="10" width="16" height="8" rx="1.5" transform="rotate(35 28 14)" fill="${IRON}" stroke="${o(IRON)}" stroke-width="1"/>`,
  holy_symbol: () => `<path d="M24 6 L24 42 M12 17 L36 17" stroke="${o(GOLD)}" stroke-width="7" stroke-linecap="round"/><path d="M24 6 L24 42 M12 17 L36 17" stroke="${GOLD}" stroke-width="5" stroke-linecap="round"/><circle cx="24" cy="17" r="3" fill="#fff8d8"/>`,
  holy_water: () => `<path d="M20 8 L28 8 L28 15 Q36 20 35 32 Q34 42 24 42 Q14 42 13 32 Q12 20 20 15 Z" fill="#cfe8ff" fill-opacity="0.75" stroke="#7aa6d0" stroke-width="1.1"/><path d="M16 30 Q24 26 32 30 L32 34 Q24 40 16 34 Z" fill="#7ac0ff" opacity="0.6"/><path d="M24 22 L24 30 M20.5 25 L27.5 25" stroke="${GOLD}" stroke-width="1.8" stroke-linecap="round"/><rect x="19" y="5" width="10" height="4" rx="1.5" fill="${DARKWOOD}"/>`,
  iron_spikes: () => [0, 1, 2].map((i) => `<path d="M${14 + i * 8} 10 L${18 + i * 8} 10 L${16 + i * 8} 40 Z" fill="${IRON}" stroke="${o(IRON)}" stroke-width="1" stroke-linejoin="round"/>`).join(""),
  lantern: () => `<path d="M17 14 L31 14 L33 36 L15 36 Z" fill="#ffd77a" fill-opacity="0.85" stroke="${IRON}" stroke-width="2"/><circle cx="24" cy="26" r="9" fill="#ffd77a" opacity="0.35"/><path d="M24 22 Q27 26 24 30 Q21 26 24 22 Z" fill="#ff9a3a"/><path d="M15 14 L33 14 L30 10 L18 10 Z M15 36 L33 36 L31 40 L17 40 Z" fill="${IRON}"/><path d="M18 10 Q24 2 30 10" fill="none" stroke="${IRON}" stroke-width="2"/>`,
  mirror: () => `<ellipse cx="24" cy="20" rx="12" ry="14" fill="#cfe2f0" stroke="${GOLD}" stroke-width="3"/><path d="M18 14 Q20 10 24 10" stroke="#fff" stroke-width="2" fill="none"/>${haft(24, 34, 24, 44, 4, GOLD)}`,
  oil_flask: () => `<path d="M20 8 L28 8 L28 15 Q36 20 35 32 Q34 42 24 42 Q14 42 13 32 Q12 20 20 15 Z" fill="#7a5a2a" stroke="${o("#7a5a2a")}" stroke-width="1.1"/><path d="M16 30 Q24 26 32 30 L32 34 Q24 40 16 34 Z" fill="#d89a3a" opacity="0.7"/><rect x="19" y="5" width="10" height="4" rx="1.5" fill="${CLOTH}"/><ellipse cx="18" cy="24" rx="2" ry="5" fill="#fff" opacity="0.3"/>`,
  pole: () => haft(6, 44, 42, 4, 3),
  rations_iron: () => `<rect x="10" y="16" width="28" height="20" rx="3" fill="#7a7466" stroke="${o("#7a7466")}" stroke-width="1.1"/><path d="M10 22 L38 22" stroke="${shade("#7a7466", -0.3)}" stroke-width="1"/><rect x="18" y="26" width="12" height="6" rx="1" fill="${CLOTH}"/>`,
  rations_standard: () => `<path d="M10 24 Q24 14 38 24 L36 36 Q24 40 12 36 Z" fill="#c89a5e" stroke="${o("#c89a5e")}" stroke-width="1.1"/><path d="M16 24 L16 34 M24 20 L24 37 M32 24 L32 34" stroke="${shade("#c89a5e", -0.25)}" stroke-width="1"/><circle cx="34" cy="16" r="5" fill="#e8d26a" stroke="#a89040"/>`,
  rope: () => `<ellipse cx="24" cy="26" rx="15" ry="13" fill="none" stroke="${o(ROPE)}" stroke-width="6"/><ellipse cx="24" cy="26" rx="15" ry="13" fill="none" stroke="${ROPE}" stroke-width="4.4" stroke-dasharray="3 1.4"/><ellipse cx="24" cy="26" rx="8" ry="7" fill="none" stroke="${ROPE}" stroke-width="3.6" stroke-dasharray="3 1.4"/>`,
  sack_large: () => `<path d="M16 14 Q12 30 14 40 Q24 44 34 40 Q36 30 32 14 Z" fill="${CLOTH}" stroke="${o(CLOTH)}" stroke-width="1.1"/><path d="M16 14 Q24 10 32 14 L30 8 Q24 12 18 8 Z" fill="${shade(CLOTH, -0.1)}" stroke="${o(CLOTH)}" stroke-width="1"/><path d="M17 14 Q24 17 31 14" stroke="${ROPE}" stroke-width="2" fill="none"/>`,
  sack_small: () => `<path d="M18 20 Q14 32 16 40 Q24 43 32 40 Q34 32 30 20 Z" fill="${CLOTH}" stroke="${o(CLOTH)}" stroke-width="1.1"/><path d="M18 20 Q24 17 30 20 L28 14 Q24 17 20 14 Z" fill="${shade(CLOTH, -0.1)}" stroke="${o(CLOTH)}"/><path d="M19 20 Q24 22 29 20" stroke="${ROPE}" stroke-width="2" fill="none"/>`,
  stakes_and_mallet: () => `${haft(30, 42, 30, 20, 3)}<rect x="22" y="10" width="16" height="10" rx="2" fill="${WOOD}" stroke="${o(WOOD)}"/><path d="M10 12 L16 12 L13 40 Z M17 14 L22 14 L19.5 38 Z" fill="${WOOD}" stroke="${o(WOOD)}" stroke-linejoin="round"/>`,
  thieves_tools: () => `<rect x="8" y="16" width="32" height="20" rx="4" fill="${LEATHER}" stroke="${o(LEATHER)}" stroke-width="1.1"/>${[14, 20, 26, 32].map((x, i) => `<path d="M${x} 12 L${x} 30" stroke="${STEEL}" stroke-width="1.8" stroke-linecap="round"/>${i % 2 ? `<path d="M${x} 12 l2 0" stroke="${STEEL}" stroke-width="1.6"/>` : `<circle cx="${x}" cy="12" r="1.6" fill="none" stroke="${STEEL}"/>`}`).join("")}`,
  tinder_box: () => `<rect x="10" y="18" width="28" height="18" rx="3" fill="${DARKWOOD}" stroke="${o(DARKWOOD)}" stroke-width="1.1"/><rect x="10" y="14" width="28" height="6" rx="2" fill="${WOOD}" stroke="${o(WOOD)}"/><path d="M30 10 l3 -4 l1 4 l4 -1 l-3 4" fill="#ffb04a"/>`,
  torch: () => `${haft(14, 42, 28, 18, 4, WOOD)}<path d="M26 20 L34 12" stroke="${CLOTH}" stroke-width="7" stroke-linecap="round"/><circle cx="34" cy="10" r="9" fill="#ffb04a" opacity="0.25"/><path d="M33 16 Q26 10 32 2 Q34 8 38 6 Q40 12 33 16 Z" fill="#ff9a3a"/><path d="M33 14 Q30 10 33 6 Q35 10 33 14 Z" fill="#ffe28a"/>`,
  waterskin: () => `<path d="M14 14 Q8 30 16 40 Q24 44 32 40 Q40 30 30 14 Q24 10 14 14 Z" fill="${LEATHER}" stroke="${o(LEATHER)}" stroke-width="1.1"/><rect x="19" y="6" width="7" height="8" rx="2" fill="${DARKWOOD}"/><ellipse cx="20" cy="26" rx="3" ry="7" fill="#fff" opacity="0.18"/>`,
  wine: () => `<path d="M20 4 L28 4 L28 14 Q36 18 36 28 L36 40 Q24 44 12 40 L12 28 Q12 18 20 14 Z" fill="#5a1e3a" stroke="${o("#5a1e3a")}" stroke-width="1.1"/><rect x="14" y="24" width="20" height="10" rx="1.5" fill="${CLOTH}"/><rect x="19" y="2" width="10" height="4" rx="1" fill="${DARKWOOD}"/>`,
  wolfsbane: () => `<path d="M24 42 L24 18" stroke="#5a8a3a" stroke-width="2"/><path d="M24 30 Q14 28 12 20 Q20 22 24 28 M24 34 Q34 32 36 24 Q28 26 24 32" fill="#5a8a3a"/>${[[24, 12], [19, 16], [29, 16]].map(([x, y]) => `<path d="M${x} ${y! - 5} Q${x! + 4} ${y! - 4} ${x! + 3} ${y! + 2} Q${x} ${y! + 4} ${x! - 3} ${y! + 2} Q${x! - 4} ${y! - 4} ${x} ${y! - 5} Z" fill="#7a5ac8" stroke="#4a3488" stroke-width="0.8"/>`).join("")}`,
  // Treasure.
  coins: () => [[16, 32], [28, 34], [22, 26], [32, 24]].map(([x, y]) => `<ellipse cx="${x}" cy="${y}" rx="8" ry="5" fill="${GOLD}" stroke="${o(GOLD)}" stroke-width="1"/><ellipse cx="${x}" cy="${y! - 1}" rx="5" ry="2.6" fill="none" stroke="#fff2b8" stroke-width="0.8"/>`).join(""),
  gem: () => `<path d="M14 18 L20 10 L28 10 L34 18 L24 40 Z" fill="#4ac0e0" stroke="#1e6a8a" stroke-width="1.1" stroke-linejoin="round"/><path d="M14 18 L34 18 M20 10 L24 18 L28 10 M24 18 L24 40" stroke="#bff0ff" stroke-width="0.8" fill="none"/>`,
  jewellery: () => `<ellipse cx="24" cy="22" rx="12" ry="10" fill="none" stroke="${GOLD}" stroke-width="3"/><path d="M24 32 L20 38 L24 44 L28 38 Z" fill="#e04a6a" stroke="#8a1e3a" stroke-width="1"/><circle cx="14" cy="26" r="1.6" fill="#fff"/><circle cx="34" cy="26" r="1.6" fill="#fff"/>`,
  idol: () => `<path d="M18 42 L30 42 L32 38 L16 38 Z" fill="#2e7a5a" stroke="#14422e" stroke-width="1"/><path d="M18 38 Q14 28 18 22 Q16 14 24 8 Q32 14 30 22 Q34 28 30 38 Z" fill="#3aa07a" stroke="#14422e" stroke-width="1.1"/><circle cx="21" cy="18" r="1.6" fill="#e0f0a0"/><circle cx="27" cy="18" r="1.6" fill="#e0f0a0"/><path d="M20 28 Q24 32 28 28" stroke="#14422e" stroke-width="1.2" fill="none"/><path d="M20 12 Q22 24 20 34" stroke="#bff0d8" stroke-width="1" fill="none" opacity="0.6"/>`,
  // Magic items by kind.
  potion: () => `<path d="M20 6 L28 6 L28 14 Q38 20 37 31 Q36 42 24 42 Q12 42 11 31 Q10 20 20 14 Z" fill="#e8f0ff" fill-opacity="0.35" stroke="#a8b8d8" stroke-width="1.1"/><path d="M12 28 Q24 24 36 28 Q36 41 24 41 Q12 41 12 28 Z" fill="__C__"/><path d="M13 28 Q24 24.6 35 28" stroke="#fff" stroke-width="0.9" fill="none" opacity="0.45"/><circle cx="20" cy="33" r="1.6" fill="#fff" opacity="0.7"/><circle cx="27" cy="30" r="1" fill="#fff" opacity="0.6"/><rect x="19" y="3" width="10" height="5" rx="1.5" fill="${DARKWOOD}"/><ellipse cx="17" cy="22" rx="2" ry="5" fill="#fff" opacity="0.35"/>`,
  scroll: () => `<rect x="12" y="10" width="24" height="28" fill="#f2e6c4" stroke="#a8946a" stroke-width="1"/><path d="M16 16 L32 16 M16 21 L30 21 M16 26 L32 26 M16 31 L27 31" stroke="__C__" stroke-width="1.6" stroke-linecap="round"/><rect x="9" y="6" width="30" height="6" rx="3" fill="#d8c8a0" stroke="#a8946a"/><rect x="9" y="36" width="30" height="6" rx="3" fill="#d8c8a0" stroke="#a8946a"/><circle cx="24" cy="39" r="3" fill="#b03a3a"/>`,
  ring: () => `<ellipse cx="24" cy="28" rx="12" ry="11" fill="none" stroke="${o(GOLD)}" stroke-width="5.6"/><ellipse cx="24" cy="28" rx="12" ry="11" fill="none" stroke="${GOLD}" stroke-width="4"/><path d="M14.5 22 A12 11 0 0 1 20 17.6" stroke="#fff6d8" stroke-width="1.1" fill="none" opacity="0.75" stroke-linecap="round"/><path d="M33 34 A12 11 0 0 1 28 38.6" stroke="${o(GOLD)}" stroke-width="1.2" fill="none" opacity="0.6" stroke-linecap="round"/><path d="M18 14 L24 8 L30 14 L24 20 Z" fill="__C__" stroke="#ffffff" stroke-opacity="0.6" stroke-width="0.8"/><path d="M24 8 L21 14 L24 20 M18 14 L30 14" stroke="#fff" stroke-width="0.5" opacity="0.45" fill="none"/>`,
  wand: () => `${haft(10, 40, 34, 14, 3, "#4a3a5a")}<circle cx="36" cy="12" r="3.4" fill="__C__"/><path d="M36 4 L36 8 M36 16 L36 20 M28 12 L32 12 M40 12 L44 12" stroke="__C__" stroke-width="1.2" stroke-linecap="round"/>`,
  rod: () => `${haft(10, 42, 34, 14, 4.2, GOLD)}<circle cx="35" cy="13" r="5" fill="__C__" stroke="${o(GOLD)}" stroke-width="1"/><circle cx="33.5" cy="11.5" r="1.6" fill="#fff" opacity="0.7"/>`,
  magic_staff: () => `${haft(10, 42, 34, 10, 3.4)}<circle cx="35" cy="9" r="5" fill="__C__"/><circle cx="35" cy="9" r="9" fill="__C__" opacity="0.3"/>`,
  amulet: () => `<path d="M12 6 Q24 26 36 6" fill="none" stroke="${GOLD}" stroke-width="1.6"/><circle cx="24" cy="30" r="10" fill="${GOLD}" stroke="${o(GOLD)}" stroke-width="1"/><circle cx="24" cy="30" r="6" fill="__C__"/><circle cx="22" cy="28" r="1.6" fill="#fff" opacity="0.7"/>`,
  misc_magic: () => `<path d="M24 6 L28 18 L40 18 L30 26 L34 38 L24 30 L14 38 L18 26 L8 18 L20 18 Z" fill="__C__" stroke="#ffffff" stroke-opacity="0.6" stroke-width="1" stroke-linejoin="round"/>`,
  // Magic items with drawings of their own (the rest are built from the shapes above).
  treasure_map: () => `<path d="M7 11 L18 8 L30 11 L41 8 L41 38 L30 41 L18 38 L7 41 Z" fill="#efe0b8" stroke="#a8946a" stroke-width="1" stroke-linejoin="round"/><path d="M18 8 L18 38 M30 11 L30 41" stroke="#c8b488" stroke-width="0.9"/><path d="M11 34 Q16 26 22 30 Q28 34 30 24 Q32 18 36 16" fill="none" stroke="#b03a3a" stroke-width="1.4" stroke-dasharray="2 2"/><path d="M33 13 L39 19 M39 13 L33 19" stroke="#b03a3a" stroke-width="2" stroke-linecap="round"/><path d="M10 14 Q13 12 15 15 M22 20 l2 -3 l2 3 Z" stroke="#6a5a3a" stroke-width="0.9" fill="none"/>`,
  bag_of_holding: () => `<path d="M14 16 Q9 30 12 40 Q24 45 36 40 Q39 30 34 16 Z" fill="#6a4a8a" stroke="#3a2a4e" stroke-width="1.1"/><path d="M14 16 Q24 12 34 16 L32 9 Q24 13 16 9 Z" fill="#7e5aa0" stroke="#3a2a4e" stroke-width="1"/><path d="M15 17 Q24 21 33 17" stroke="${GOLD}" stroke-width="2" fill="none"/><path d="M24 24 L25.8 28.6 L30.6 28.8 L26.9 31.8 L28.2 36.5 L24 33.8 L19.8 36.5 L21.1 31.8 L17.4 28.8 L22.2 28.6 Z" fill="__C__"/>`,
  elven_cloak: () => `<path d="M24 6 Q15 7 13 16 L9 42 Q24 46 39 42 L35 16 Q33 7 24 6 Z" fill="#3f7a46" stroke="#1f4a26" stroke-width="1.1"/><path d="M17 15 Q24 4 31 15 Q24 22 17 15 Z" fill="#2e5e34"/><path d="M16 22 Q15 32 14 42 M32 22 Q33 32 34 42 M24 22 L24 44" stroke="#2e5e34" stroke-width="1" fill="none"/><path d="M24 17 Q27 20 24 24 Q21 20 24 17 Z" fill="#9be37d" stroke="${GOLD}" stroke-width="0.8"/>`,
  boots: () => `<path d="M10 10 L20 10 L20 32 L28 34 Q31 36 29 40 L10 40 Z" fill="${LEATHER}" stroke="${o(LEATHER)}" stroke-width="1.1" stroke-linejoin="round"/><path d="M22 8 L32 8 L32 30 L40 32 Q43 34 41 38 L30 38" fill="${shade(LEATHER, -0.15)}" stroke="${o(LEATHER)}" stroke-width="1.1" stroke-linejoin="round"/><path d="M10 14 L20 14 M22 12 L32 12" stroke="${GOLD}" stroke-width="1.6"/>`,
  gauntlet: () => `<path d="M14 42 L14 26 Q12 20 15 18 L16 10 Q17 7 19 9 L20 16 L21 7 Q23 5 24 8 L25 16 L26 8 Q28 6 29 9 L29 17 L31 11 Q33 10 33 13 L32 26 L32 42 Z" fill="${IRON}" stroke="${o(IRON)}" stroke-width="1.1" stroke-linejoin="round"/><path d="M14 34 L32 34 M14 38 L32 38" stroke="${o(IRON)}" stroke-width="1"/><path d="M16 22 Q23 20 31 22" stroke="#ffffff" stroke-width="1" opacity="0.5" fill="none"/>`,
  helm: () => `<path d="M10 32 Q10 10 24 9 Q38 10 38 32 L33 34 L33 26 L15 26 L15 34 Z" fill="${STEEL}" stroke="${o(STEEL)}" stroke-width="1.1" stroke-linejoin="round"/><path d="M15 26 L33 26 L33 30 L26 30 L26 40 L22 40 L22 30 L15 30 Z" fill="#26223a"/><path d="M24 9 L24 25" stroke="${o(STEEL)}" stroke-width="1.6"/><path d="M14 18 Q18 12 24 11" stroke="#ffffff" stroke-width="1.2" opacity="0.6" fill="none"/>`,
  bag_maw: () => `<path d="M13 18 Q8 30 11 40 Q24 46 37 40 Q40 30 35 18 Z" fill="#4a3a3e" stroke="#24181c" stroke-width="1.1"/><path d="M13 18 Q24 9 35 18 Q30 26 24 26 Q18 26 13 18 Z" fill="#1a0e12" stroke="#24181c" stroke-width="1"/>${[15, 19, 23, 27, 31].map((x) => `<path d="M${x} 19 l2 4 l2 -4" fill="#f0e8d0"/>`).join("")}${[18, 22, 26, 30].map((x) => `<path d="M${x} 25 l1.6 -3.4 l1.6 3.4" fill="#f0e8d0"/>`).join("")}<circle cx="24" cy="22" r="3" fill="__C__" opacity="0.5"/>`,
  broom: () => `<path d="M36 6 L18 30" stroke="${o(WOOD)}" stroke-width="4.4" stroke-linecap="round"/><path d="M36 6 L18 30" stroke="${WOOD}" stroke-width="2.8" stroke-linecap="round"/><path d="M20 26 L14 22 Q6 32 6 42 Q12 40 14 44 Q18 38 24 40 Q22 34 26 32 Z" fill="#d8b860" stroke="#7a5a20" stroke-width="1" stroke-linejoin="round"/><path d="M14 28 L9 40 M17 30 L13 42 M20 31 L18 40" stroke="#9a7a30" stroke-width="0.9"/><path d="M17 27 L23 31" stroke="#b03a3a" stroke-width="2.2" stroke-linecap="round"/><path d="M38 14 Q42 12 44 16 M34 20 Q40 20 40 24" stroke="__C__" stroke-width="1.6" fill="none" stroke-linecap="round" opacity="0.8"/>`,
  displacer_cloak: () => `<g opacity="0.35" transform="translate(-6 0)"><path d="M24 6 Q15 7 13 16 L9 42 Q24 46 39 42 L35 16 Q33 7 24 6 Z" fill="__C__"/></g><path d="M26 6 Q17 7 15 16 L11 42 Q26 46 41 42 L37 16 Q35 7 26 6 Z" fill="#3a3a52" stroke="#1e1e2e" stroke-width="1.1"/><path d="M19 15 Q26 4 33 15 Q26 22 19 15 Z" fill="#2a2a3e"/><path d="M18 22 Q17 32 16 42 M34 22 Q35 32 36 42 M26 22 L26 44" stroke="__C__" stroke-width="1" fill="none" opacity="0.7"/><path d="M26 17 Q29 20 26 24 Q23 20 26 17 Z" fill="__C__" stroke="${GOLD}" stroke-width="0.8"/>`,
  drum: () => `<path d="M10 16 L10 34 Q24 42 38 34 L38 16 Z" fill="#8a3a2a" stroke="#4a1a12" stroke-width="1.1"/><ellipse cx="24" cy="16" rx="14" ry="5" fill="#e8dcc0" stroke="#7a6a4a" stroke-width="1.1"/><path d="M10 18 L17 34 L24 20 L31 36 L38 18" stroke="${GOLD}" stroke-width="1.2" fill="none"/><path d="M8 6 L18 14 M40 4 L31 13" stroke="${WOOD}" stroke-width="2.4" stroke-linecap="round"/><circle cx="8" cy="6" r="2.6" fill="#e8dcc0"/><circle cx="40" cy="4" r="2.6" fill="#e8dcc0"/>`,
  bottle: () => `<path d="M18 4 L30 4 L29 9 Q36 12 36 20 L36 38 Q36 44 24 44 Q12 44 12 38 L12 20 Q12 12 19 9 Z" fill="#b8884a" stroke="#5a3a1a" stroke-width="1.1"/><path d="M12 24 L36 24 M12 34 L36 34" stroke="${GOLD}" stroke-width="1.6"/><path d="M16 15 Q18 12 22 11" stroke="#ffffff" stroke-width="1.4" opacity="0.5" fill="none"/><path d="M24 4 Q20 -2 26 -4 Q30 -1 26 2" stroke="__C__" stroke-width="2" fill="none" opacity="0.8" stroke-linecap="round"/><path d="M20 28 Q24 31 28 28" stroke="#5a3a1a" stroke-width="1" fill="none"/>`,
  censer: () => `<path d="M24 2 L24 10" stroke="${GOLD}" stroke-width="1.2"/><path d="M12 18 Q12 10 24 10 Q36 10 36 18 Z" fill="${GOLD}" stroke="${o(GOLD)}" stroke-width="1"/><path d="M10 18 L38 18 Q38 32 24 34 Q10 32 10 18 Z" fill="#c8a040" stroke="${o(GOLD)}" stroke-width="1.1"/>${[16, 22, 28, 34].map((x) => `<circle cx="${x - 2}" cy="24" r="1.4" fill="#5a4010"/>`).join("")}<path d="M24 34 L24 40 M16 42 L32 42" stroke="${GOLD}" stroke-width="2.4" stroke-linecap="round"/><path d="M8 12 Q2 8 6 4 M40 12 Q46 8 42 4" stroke="__C__" stroke-width="2" fill="none" opacity="0.8" stroke-linecap="round"/>`,
  elemental_stone: () => `<path d="M8 36 L12 18 L22 10 L34 12 L42 24 L38 38 L22 42 Z" fill="#8a7a62" stroke="#4a3e2e" stroke-width="1.2" stroke-linejoin="round"/><path d="M12 18 L22 22 L34 12 M22 22 L22 42 M22 22 L42 24" stroke="#4a3e2e" stroke-width="0.9" fill="none" opacity="0.7"/><path d="M14 30 L18 26 L20 32 M28 30 L32 26 L34 32" stroke="__C__" stroke-width="1.6" fill="none" stroke-linecap="round"/><path d="M16 16 L22 12" stroke="#ffffff" stroke-width="1.2" opacity="0.4"/>`,
  brazier: () => `<path d="M8 20 L40 20 Q38 30 24 32 Q10 30 8 20 Z" fill="#5a5a66" stroke="#2a2a32" stroke-width="1.1"/><path d="M14 31 L10 44 M34 31 L38 44 M24 32 L24 44" stroke="#5a5a66" stroke-width="2.4" stroke-linecap="round"/><path d="M12 20 Q12 10 18 6 Q18 14 22 12 Q20 4 26 0 Q28 10 32 10 Q36 12 36 20 Z" fill="#ff8a3a"/><path d="M18 20 Q18 14 22 12 Q24 16 26 10 Q30 16 30 20 Z" fill="#ffe28a"/>`,
  bowl: () => `<path d="M6 20 L42 20 Q40 38 24 40 Q8 38 6 20 Z" fill="#7a9ab8" stroke="#3a4a5e" stroke-width="1.1"/><ellipse cx="24" cy="20" rx="18" ry="5" fill="#4a7ab0" stroke="#3a4a5e" stroke-width="1"/><path d="M12 20 Q15 17.5 18 20 T24 20 T30 20 T36 20" stroke="#bfe6ff" stroke-width="1.2" fill="none"/><path d="M18 40 L16 45 L32 45 L30 40" fill="#5a7a98" stroke="#3a4a5e" stroke-width="1"/><path d="M10 26 Q12 32 16 34" stroke="#ffffff" stroke-width="1.2" opacity="0.4" fill="none"/>`,
  carpet: () => `<path d="M4 22 Q14 16 24 22 Q34 28 44 22 L44 36 Q34 42 24 36 Q14 30 4 36 Z" fill="#a83a3a" stroke="#5a1a1a" stroke-width="1.1"/><path d="M8 25 Q16 21 24 26 Q32 31 40 26 L40 33 Q32 38 24 33 Q16 28 8 32 Z" fill="none" stroke="${GOLD}" stroke-width="1.2"/><path d="M24 26 L27 29.5 L24 33 L21 29.5 Z" fill="__C__"/>${[4, 44].map((x) => `<path d="M${x} 24 l-2 2 M${x} 28 l-2 2 M${x} 32 l-2 2" stroke="${GOLD}" stroke-width="1"/>`).join("")}<path d="M10 14 Q14 10 18 14 M30 12 Q34 8 38 12" stroke="__C__" stroke-width="1.4" fill="none" opacity="0.7" stroke-linecap="round"/>`,
  girdle: () => `<path d="M4 18 Q24 12 44 18 L44 30 Q24 24 4 30 Z" fill="${LEATHER}" stroke="${o(LEATHER)}" stroke-width="1.1"/><path d="M4 21 Q24 15 44 21 M4 27 Q24 21 44 27" stroke="${shade(LEATHER, 0.25)}" stroke-width="0.8" fill="none"/><rect x="18" y="14" width="12" height="14" rx="2" fill="${GOLD}" stroke="${o(GOLD)}" stroke-width="1.1"/><rect x="21" y="17" width="6" height="8" rx="1" fill="${LEATHER}"/><path d="M24 17 L24 25" stroke="${STEEL}" stroke-width="1.4"/>${[9, 13, 35, 39].map((x) => `<circle cx="${x}" cy="${x < 24 ? 23 : 23}" r="1.4" fill="${GOLD}"/>`).join("")}`,
  horn: () => `<path d="M6 36 Q4 26 12 18 Q22 8 38 6 Q42 6 42 10 L40 14 Q26 16 20 24 Q16 30 16 38 Z" fill="#e8dcc0" stroke="#7a6a4a" stroke-width="1.1" stroke-linejoin="round"/><path d="M38 6 Q44 8 40 14" fill="${GOLD}" stroke="${o(GOLD)}" stroke-width="1"/><path d="M6 36 L16 38" stroke="${GOLD}" stroke-width="3" stroke-linecap="round"/><path d="M12 22 L18 26 M18 15 L23 20 M26 10 L29 16" stroke="${GOLD}" stroke-width="1.4"/><path d="M4 40 Q0 44 2 46 M10 42 Q8 46 10 48" stroke="__C__" stroke-width="1.6" fill="none" opacity="0.8" stroke-linecap="round"/>`,
  life_mirror: () => `<ellipse cx="24" cy="20" rx="14" ry="17" fill="${GOLD}" stroke="${o(GOLD)}" stroke-width="1.1"/><ellipse cx="24" cy="20" rx="10.5" ry="13.5" fill="#c8d8f0" stroke="${o(GOLD)}" stroke-width="0.8"/><ellipse cx="24" cy="20" rx="10.5" ry="13.5" fill="__C__" opacity="0.35"/><path d="M18 12 Q20 9 24 9" stroke="#ffffff" stroke-width="1.6" opacity="0.7" fill="none"/><path d="M22 37 L22 45 M26 37 L26 45 M16 45 L32 45" stroke="${GOLD}" stroke-width="2.4" stroke-linecap="round"/><circle cx="21" cy="21" r="1.4" fill="#1b1826" opacity="0.5"/><circle cx="27" cy="21" r="1.4" fill="#1b1826" opacity="0.5"/>`,
  crystal_ball: () => `<path d="M14 42 L34 42 L31 36 L17 36 Z" fill="${GOLD}" stroke="${o(GOLD)}" stroke-width="1"/><circle cx="24" cy="22" r="14" fill="__C__" fill-opacity="0.45" stroke="#e8f0ff" stroke-width="1.2"/><circle cx="24" cy="22" r="8" fill="__C__" opacity="0.5"/><ellipse cx="19" cy="16" rx="4" ry="2.6" fill="#fff" opacity="0.6" transform="rotate(-30 19 16)"/>`,
  unknown: () => `<rect x="12" y="12" width="24" height="24" rx="6" fill="#6a6480" stroke="#3e3a50" stroke-width="1.2"/><path d="M20 21 Q20 16 24 16 Q28 16 28 20 Q28 23 24 25 L24 28" stroke="#ece8da" stroke-width="2.4" fill="none" stroke-linecap="round"/><circle cx="24" cy="32" r="1.6" fill="#ece8da"/>`,
};

/** Every drawn item id, for the manifest. */
export const ITEM_IDS = Object.keys(ART);

/** Which drawing stands for an item: its template id, or a guess from its name or kind. */
export function itemArtId(idOrName: string, kind = ""): string {
  const id = idOrName.toLowerCase();
  if (ART[id]) return id;
  const words = `${id} ${kind.toLowerCase()}`;
  const rules: [RegExp, string][] = [
    [/potion|philter|elixir/, "potion"],
    [/scroll/, "scroll"],
    [/\bring\b|ring_of/, "ring"],
    [/wand/, "wand"],
    [/\brod\b|rod_of/, "rod"],
    [/staff/, "magic_staff"],
    [/amulet|medallion|necklace|scarab|talisman/, "amulet"],
    [/idol|statuette/, "idol"],
    [/gem|ruby|emerald|diamond|sapphire|pearl|opal|jade|onyx|jet|agate|amber/, "gem"],
    [/jewel|bracelet|brooch|crown|circlet|chain|earring|goblet|chalice/, "jewellery"],
    [/coin|gold|silver|copper|electrum|platinum|\bgp\b/, "coins"],
    [/two_handed|two-handed/, "two_handed_sword"],
    [/sword/, "sword"],
    [/dagger|knife/, "dagger"],
    [/axe/, "battle_axe"],
    [/mace/, "mace"],
    [/hammer/, "war_hammer"],
    [/spear|lance|javelin/, "spear"],
    [/bow/, "long_bow"],
    [/arrow/, "arrows"],
    [/bolt/, "crossbow_bolts"],
    [/shield/, "shield"],
    [/plate/, "plate_mail"],
    [/chain|mail/, "chainmail"],
    [/armour|armor|leather/, "leather"],
    [/cloak|boots|gauntlet|girdle|helm|bag|carpet|broom|drum|bottle|ball|device/, "misc_magic"],
  ];
  for (const [re, art] of rules) if (re.test(words)) return art;
  return "unknown";
}

// Magic items by template id -------------------------------------------------------------------

export interface MagicLook {
  /** The drawing it's built on. */
  art: string;
  /** The liquid, gem or glow colour. */
  colour: Hex;
  /** An emblem: on a potion's label, a scroll's seal, or a badge in the corner. */
  emblem?: string;
  /** A short tag in the corner: "+1", "−2", a spell level or a map number. */
  badge?: string;
  cursed?: boolean;
}

const POTIONS: Record<string, [Hex, string]> = {
  clairaudience: ["#7ac0e0", "ear"], clairvoyance: ["#c6a6ff", "eye"], control_animal: ["#b08a5a", "paw"], control_dragon: ["#d04a3a", "dragon"],
  control_giant: ["#a08a6a", "giant"], control_human: ["#e8a888", "person"], control_plant: ["#5aa04a", "plant"], control_undead: ["#9aa39a", "ghost"],
  delusion: ["#e0a0d0", "question"], diminution: ["#7ab0d0", "down"], esp: ["#f6a6d6", "eye"], fire_resistance: ["#ff8a4a", "flame"],
  flying: ["#bff0ff", "wing"], gaseous_form: ["#c8c8d8", "cloud"], giant_strength: ["#c88a4a", "fist"], growth: ["#7be39a", "up"],
  healing: ["#e04a5a", "heart"], heroism: ["#ffd166", "lion"], invisibility: ["#e6f0ff", "mask"], invulnerability: ["#b9c2d3", "shield"],
  levitation: ["#9cc3ff", "feather"], longevity: ["#e8d88a", "hourglass"], poison: ["#7a9a3a", "poison"], polymorph_self: ["#a06ad0", "spiral"],
  speed: ["#ffb35c", "speed"], treasure_finding: ["#e0b84e", "coin"],
};
const RINGS: Record<string, [Hex, string, boolean?]> = {
  controlling_animals: ["#b08a5a", "paw"], controlling_humans: ["#e8a888", "person"], controlling_plants: ["#5aa04a", "plant"], delusion: ["#e0a0d0", "question", true],
  djinni_summoning: ["#7ac0ff", "cloud"], fire_resistance: ["#ff6a3a", "flame"], invisibility: ["#e6f0ff", "mask"], protection: ["#4a8ae0", "shield"],
  protection_5_radius: ["#4a8ae0", "shield"], regeneration: ["#e04a5a", "heart"], spell_storing: ["#c6a6ff", "book"], spell_turning: ["#9cc3ff", "mirror"],
  telekinesis: ["#ffd166", "hand"], water_walking: ["#3aa0e0", "drop"], weakness: ["#7a5a9a", "down", true], wishes: ["#ffe08a", "star"], x_ray_vision: ["#bfe6ff", "eye"],
};
const WANDS: Record<string, [Hex, string]> = {
  cold: ["#9ce0ff", "snowflake"], enemy_detection: ["#e05a5a", "eye"], fear: ["#9a4ae0", "skull"], fire_balls: ["#ff8a3a", "flame"], illusion: ["#f6a6d6", "mask"],
  lightning_bolts: ["#bfe6ff", "lightning"], magic_detection: ["#c6a6ff", "star"], metal_detection: ["#b9c2d3", "metal"], negation: ["#e6f0ff", "rune"],
  paralysation: ["#9cc3ff", "chain"], polymorph: ["#a06ad0", "spiral"], secret_door_detection: ["#e0b84e", "door"], trap_detection: ["#ffb35c", "trap"],
};
const STAVES: Record<string, [Hex, string]> = {
  commanding: ["#ffd166", "crown"], healing: ["#7be39a", "heart"], power: ["#bfe6ff", "lightning"], snakes: ["#7ab04a", "spiral"],
  striking: ["#ffb35c", "fist"], withering: ["#9a8a6a", "hourglass"], wizardry: ["#c6a6ff", "star"],
};
const PROTECTION: Record<string, [Hex, string]> = { elementals: ["#ff8a4a", "flame"], lycanthropes: ["#c0c0c8", "wolf"], magic: ["#c6a6ff", "star"], undead: ["#e8e0c8", "skull"] };
/** The one-off wondrous items, each with a look of its own. */
const MISC: Record<string, MagicLook> = {
  bag_of_holding: { art: "bag_of_holding", colour: "#ffe08a" },
  elven_cloak_and_boots: { art: "elven_cloak", colour: "#9be37d", emblem: "leaf" },
  rope_of_climbing: { art: "rope", colour: "#ffd166", emblem: "up" },
  boots_of_levitation: { art: "boots", colour: "#9cc3ff", emblem: "feather" },
  gauntlets_of_ogre_power: { art: "gauntlet", colour: "#c88a4a", emblem: "fist" },
  helm_of_reading_languages_and_magic: { art: "helm", colour: "#c6a6ff", emblem: "book" },
  medallion_of_esp_30: { art: "amulet", colour: "#f6a6d6", emblem: "eye", badge: "30" },
  medallion_of_esp_90: { art: "amulet", colour: "#f6a6d6", emblem: "eye", badge: "90" },
  scarab_of_protection: { art: "amulet", colour: "#3aa07a", emblem: "shield" },
  crystal_ball: { art: "crystal_ball", colour: "#9cc3ff" },
  // Dungeon levels 4 to 6.
  amulet_of_protection_against_scrying: { art: "amulet", colour: "#4a5ab0", emblem: "shell" },
  bag_of_devouring: { art: "bag_maw", colour: "#9a4ae0", cursed: true },
  boots_of_speed: { art: "boots", colour: "#ffd166", emblem: "speed" },
  boots_of_travelling_and_leaping: { art: "boots", colour: "#9be37d", emblem: "up" },
  broom_of_flying: { art: "broom", colour: "#bff0ff", emblem: "wing" },
  crystal_ball_with_clairaudience: { art: "crystal_ball", colour: "#7ad7ff", emblem: "ear" },
  crystal_ball_with_esp: { art: "crystal_ball", colour: "#f6a6d6", emblem: "brain" },
  displacer_cloak: { art: "displacer_cloak", colour: "#9cc3ff", emblem: "mirror" },
  drums_of_panic: { art: "drum", colour: "#e05a5a", emblem: "skull" },
  efreeti_bottle: { art: "bottle", colour: "#ff8a3a", emblem: "flame" },
  elemental_summoning_device_air: { art: "censer", colour: "#bff0ff", emblem: "tornado" },
  elemental_summoning_device_earth: { art: "elemental_stone", colour: "#c8a060", emblem: "mountain" },
  elemental_summoning_device_fire: { art: "brazier", colour: "#ff8a3a", emblem: "flame" },
  elemental_summoning_device_water: { art: "bowl", colour: "#7ac0ff", emblem: "wave" },
  flying_carpet: { art: "carpet", colour: "#ffd166", emblem: "wing" },
  girdle_of_giant_strength: { art: "girdle", colour: "#c88a4a", emblem: "giant" },
  helm_of_alignment_changing: { art: "helm", colour: "#9a4ae0", emblem: "spiral", cursed: true },
  helm_of_telepathy: { art: "helm", colour: "#f6a6d6", emblem: "brain" },
  helm_of_teleportation: { art: "helm", colour: "#9cc3ff", emblem: "portal" },
  horn_of_blasting: { art: "horn", colour: "#ffb35c", emblem: "bell" },
  mirror_of_life_trapping: { art: "life_mirror", colour: "#c6a6ff", emblem: "ghost" },
};
const WEAPON_ART: Record<string, string> = { arrows: "arrows", axe: "battle_axe", bow: "long_bow", crossbow_bolts: "crossbow_bolts", dagger: "dagger", mace: "mace", sling: "sling", spear: "spear", war_hammer: "war_hammer", sword: "sword" };
const SWORD_POWERS: [RegExp, string][] = [
  [/flaming/, "flame"], [/_light$/, "sun"], [/locate_objects/, "eye"], [/lycanthropes/, "wolf"], [/spell_users/, "star"], [/dragons/, "dragon"],
  [/enchanted/, "rune"], [/regenerating/, "heart"], [/undead/, "skull"], [/energy_drain/, "ghost"], [/wishes/, "star"], [/charm_person/, "heart"], [/orcs/, "sword"], [/thrower/, "arrow"],
];
const ROMAN = ["", "i", "ii", "iii", "iv", "v", "vi", "vii", "viii", "ix", "x", "xi", "xii"];

/** A magic item's look, from its template id (osrlib's magic item catalog), or null. */
export function magicLook(id: string): MagicLook | null {
  let m: RegExpExecArray | null;
  if ((m = /^potion_of_(\w+)$/.exec(id)) && POTIONS[m[1]!]) return { art: "potion", colour: POTIONS[m[1]!]![0], emblem: POTIONS[m[1]!]![1] };
  if ((m = /^ring_of_(\w+)$/.exec(id)) && RINGS[m[1]!]) return { art: "ring", colour: RINGS[m[1]!]![0], emblem: RINGS[m[1]!]![1], cursed: RINGS[m[1]!]![2] };
  if ((m = /^wand_of_(\w+)$/.exec(id)) && WANDS[m[1]!]) return { art: "wand", colour: WANDS[m[1]!]![0], emblem: WANDS[m[1]!]![1] };
  if ((m = /^staff_of_(\w+)$/.exec(id)) && STAVES[m[1]!]) return { art: "magic_staff", colour: STAVES[m[1]!]![0], emblem: STAVES[m[1]!]![1] };
  if (id === "rod_of_cancellation") return { art: "rod", colour: "#e6f0ff", emblem: "rune" };
  if ((m = /^scroll_of_protection_from_(\w+)$/.exec(id)) && PROTECTION[m[1]!]) return { art: "scroll", colour: PROTECTION[m[1]!]![0], emblem: PROTECTION[m[1]!]![1] };
  if ((m = /^spell_scroll_(\d+)$/.exec(id))) return { art: "scroll", colour: "#6a5aa8", emblem: "rune", badge: m[1] };
  if ((m = /^treasure_map_([ivx]+)$/.exec(id))) return { art: "treasure_map", colour: "#b03a3a", badge: m[1]!.toUpperCase() };
  if (id === "cursed_scroll") return { art: "scroll", colour: "#7a3a9a", emblem: "skull", cursed: true };
  if ((m = /^(cursed_)?(armour|shield)_(plus|minus)_(\d)$/.exec(id))) return { art: m[2] === "shield" ? "shield" : "chainmail", colour: m[1] ? "#9a4ae0" : "#9cc3ff", badge: `${m[3] === "plus" ? "+" : "−"}${m[4]}`, cursed: !!m[1] };
  if ((m = /^cursed_(armour|shield)_ac_(\d)$/.exec(id))) return { art: m[1] === "shield" ? "shield" : "chainmail", colour: "#9a4ae0", badge: `AC${m[2]}`, cursed: true };
  if ((m = /^(sword|arrows|axe|bow|crossbow_bolts|dagger|mace|sling|spear|war_hammer)_(plus|minus)_(\d)(.*)$/.exec(id))) {
    const cursed = m[2] === "minus";
    const power = SWORD_POWERS.find(([re]) => re.test(m![4]!))?.[1];
    return { art: WEAPON_ART[m[1]!]!, colour: cursed ? "#9a4ae0" : power === "flame" ? "#ff8a3a" : "#9cc3ff", emblem: power, badge: `${cursed ? "−" : "+"}${m[3]}`, cursed };
  }
  return MISC[id] ?? null;
}

/** Turn a shown name ("Potion of Healing", "Sword +1") into a template-style id. */
function idFromName(name: string): string {
  return name
    .toLowerCase()
    .replace(/\+(\d)/g, " plus $1")
    .replace(/[−-](\d)/g, " minus $1")
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^_|_$/g, "");
}

/** The magic item drawn with a look of its own, if there is one: by id, by name, or by seed. */
function magicFor(idOrName: string, seed?: string): MagicLook | null {
  return magicLook(idOrName) ?? magicLook(idFromName(idOrName)) ?? (seed ? magicLook(seed) : null);
}

/** Every magic item id the table gives a look of its own, for the manifest and tests. */
export const MAGIC_ART_IDS: string[] = [
  ...Object.keys(POTIONS).map((k) => `potion_of_${k}`),
  ...Object.keys(RINGS).map((k) => `ring_of_${k}`),
  ...Object.keys(WANDS).map((k) => `wand_of_${k}`),
  ...Object.keys(STAVES).map((k) => `staff_of_${k}`),
  "rod_of_cancellation",
  ...Object.keys(PROTECTION).map((k) => `scroll_of_protection_from_${k}`),
  "spell_scroll_1", "spell_scroll_2", "spell_scroll_3", "cursed_scroll",
  ...ROMAN.slice(1).map((r) => `treasure_map_${r}`),
  "armour_plus_1", "shield_plus_1", "cursed_armour_ac_9", "cursed_armour_minus_1", "cursed_shield_ac_9",
  "sword_plus_1", "dagger_plus_1", "mace_plus_1", "axe_plus_1", "spear_plus_1", "war_hammer_plus_1", "bow_plus_1", "arrows_plus_1", "crossbow_bolts_plus_1", "sling_plus_1",
  "sword_minus_1_cursed", "sword_plus_1_light", "sword_plus_1_locate_objects", "sword_plus_1_flaming", "sword_plus_1_plus_3_vs_undead", "sword_plus_1_plus_2_vs_lycanthropes", "sword_plus_1_plus_2_vs_spell_users", "dagger_plus_2_plus_3_vs_orcs_goblins_and_kobolds",
  ...Object.keys(MISC),
];

/** The parts drawn over a magic item's base: a potion's label, a badge, a cursed mark. */
function magicMarks(m: MagicLook): string {
  let out = "";
  if (m.emblem && m.art === "potion") out += `<circle cx="24" cy="33" r="6.6" fill="#f2e6c4" stroke="#a8946a" stroke-width="0.8"/>${emblem(m.emblem, 19, 28, 10, "#3a2a1e")}`;
  else if (m.emblem && m.art === "scroll") out += `<circle cx="24" cy="39" r="5.6" fill="${m.cursed ? "#4a1a3a" : "#b03a3a"}" stroke="#5a1a1a" stroke-width="0.8"/>${emblem(m.emblem, 20, 35, 8, "#f2e6c4")}`;
  else if (m.emblem) out += `<circle cx="38" cy="38" r="8" fill="#1b1826" stroke="${m.colour}" stroke-width="1.4"/><path d="M32.4 35.2 A6.6 6.6 0 0 1 38.6 31.4" stroke="#fff" stroke-width="0.8" fill="none" opacity="0.4" stroke-linecap="round"/>${emblem(m.emblem, 32.5, 32.5, 11, m.colour)}`;
  if (m.badge) {
    const x = m.emblem && m.art !== "potion" && m.art !== "scroll" ? 10 : 38;
    const w = Math.max(14, m.badge.length * 6 + 4);
    out += `<rect x="${x - w / 2}" y="32" width="${w}" height="12" rx="6" fill="${m.cursed ? "#4a1a3a" : "#1b1826"}" stroke="${m.cursed ? "#e05a8a" : "#e0b84e"}" stroke-width="1"/><path d="M${x - w / 2 + 4} 33.6 L${x + w / 2 - 4} 33.6" stroke="#fff" stroke-width="0.7" opacity="0.3" stroke-linecap="round"/><text x="${x}" y="41" text-anchor="middle" font-size="8.5" font-weight="700" font-family="system-ui, sans-serif" fill="${m.cursed ? "#ffb0c8" : "#ffe08a"}">${esc(m.badge)}</text>`;
  }
  return out;
}

/**
 * What marks an item as enchanted, over its glow: a faint ring of runes and a few glints in its colour, or
 * for a cursed one, a wisp of dark smoke. Placed by the item's seed, so each keeps its own.
 */
function enchantment(seed: string, colour: Hex, cursed: boolean): string {
  let n = hash(seed) || 1;
  const next = () => ((n = (n * 16807) % 2147483647), n / 2147483647);
  if (cursed) return `<path d="M12 40 Q8 30 14 24 Q20 18 15 10" stroke="#5a2a7a" stroke-width="2.4" fill="none" opacity="0.4" stroke-linecap="round"/><path d="M36 10 Q42 16 38 22" stroke="#5a2a7a" stroke-width="1.8" fill="none" opacity="0.35" stroke-linecap="round"/>`;
  const turn = Math.round(next() * 360);
  let out = `<circle cx="24" cy="24" r="20.5" fill="none" stroke="${colour}" stroke-width="0.7" stroke-dasharray="1.2 2.4 3 2.4" opacity="0.35" transform="rotate(${turn} 24 24)"/>`;
  // Glints round the item, kept clear of the badge corners at the bottom.
  const spots = [[8, 9], [40, 8], [6, 24], [42, 22], [24, 5]];
  for (let i = 0; i < 3; i++) {
    const [x, y] = spots[Math.floor(next() * spots.length)]!;
    const k = 1.6 + next() * 1.4;
    const c = i === 0 ? "#ffffff" : colour;
    out += `<path d="M${x} ${y! - k} L${x! + k * 0.25} ${y! - k * 0.25} L${x! + k} ${y} L${x! + k * 0.25} ${y! + k * 0.25} L${x} ${y! + k} L${x! - k * 0.25} ${y! + k * 0.25} L${x! - k} ${y} L${x! - k * 0.25} ${y! - k * 0.25} Z" fill="${c}" opacity="${(0.6 + next() * 0.35).toFixed(2)}"/>`;
  }
  return out;
}

/** The glow colour of a magic item, stable per item. */
function magicColour(seed: string): Hex {
  return hsl(hash(seed) % 360, 70, 62);
}

/**
 * An item's icon. `magic` adds a glow behind ordinary gear (a sword +1) and colours the generic
 * magic shapes; `seed` picks that colour, so each potion keeps its own.
 */
export function itemIcon(idOrName: string, opts: { size?: number; magic?: boolean; seed?: string; kind?: string; title?: string } = {}): string {
  // A module may draw this item with another drawing, or with a picture it imported.
  const ref = itemRef(idOrName);
  if (ref.svg) {
    const t = tile(uniq("it"));
    return svg("0 0 48 48", `<defs>${t.defs}</defs>${t.back}<g filter="${t.lift}">${sizedSvg(ref.svg, 40, 40, 'x="4" y="4"')}</g>${t.front}${opts.title ? `<title>${esc(opts.title)}</title>` : ""}`, opts.size ?? 32, ' class="item-icon" aria-hidden="true"');
  }
  const look = ref.id && ART[ref.id] ? null : magicFor(ref.id ?? idOrName, opts.seed);
  const art = ref.id && ART[ref.id] ? ref.id : (look?.art ?? itemArtId(idOrName, opts.kind));
  const colour = look?.colour ?? magicColour(opts.seed ?? idOrName);
  const magicShape = !!look || ["potion", "scroll", "ring", "wand", "rod", "magic_staff", "amulet", "misc_magic"].includes(art);
  const gid = uniq(`ig-${art}`);
  const shaded = shadeFills(ART[art]!().replace(/__C__/g, colour) + (look ? magicMarks(look) : ""), gid);
  const body = shaded.body;
  const glow = opts.magic || magicShape ? `<circle cx="24" cy="24" r="20" fill="url(#${gid})" />` : "";
  const t = tile(gid);
  const defs = `<defs>${t.defs}${shaded.defs}${glow ? `<radialGradient id="${gid}"><stop offset="0" stop-color="${look?.cursed ? "#9a4ae0" : opts.magic && !magicShape ? "#c6a6ff" : colour}" stop-opacity="0.45"/><stop offset="1" stop-color="${colour}" stop-opacity="0"/></radialGradient>` : ""}</defs>`;
  const sparkle = glow ? enchantment(opts.seed ?? idOrName, colour, !!look?.cursed) : "";
  return svg("0 0 48 48", `${defs}${t.back}${glow}<g filter="${t.lift}">${body}</g>${sparkle}${t.front}${opts.title ? `<title>${esc(opts.title)}</title>` : ""}`, opts.size ?? 32, ' class="item-icon" aria-hidden="true"');
}
