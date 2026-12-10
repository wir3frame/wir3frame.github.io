// Small emblems drawn in a 20 × 20 box, shared by magic item icons (a potion's label, a ring's
// badge) and spell icons, so a Potion of Healing and Cure Light Wounds both carry a heart.
import type { Hex } from "./paint";

type Draw = (c: Hex) => string;

const S = (d: string, w = 1.8) => (c: Hex) => `<path d="${d}" fill="none" stroke="${c}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round"/>`;
const F = (d: string) => (c: Hex) => `<path d="${d}" fill="${c}"/>`;

export const EMBLEMS: Record<string, Draw> = {
  heart: F("M10 17 C2 11 3 4 7 4 C9 4 10 6 10 7 C10 6 11 4 13 4 C17 4 18 11 10 17 Z"),
  eye: (c) => `<path d="M2 10 Q10 2 18 10 Q10 18 2 10 Z" fill="none" stroke="${c}" stroke-width="1.6"/><circle cx="10" cy="10" r="3" fill="${c}"/>`,
  ear: S("M7 16 Q4 16 5 12 Q4 6 9 4 Q15 3 15 9 Q15 12 12 13 Q11 14 11 16 Q10 18 7 16 M9 9 Q11 7 12 9 Q12 11 10 11"),
  feather: (c) => `<path d="M4 17 Q6 8 16 3 Q15 12 6 15 Z" fill="${c}"/><path d="M3 18 L14 6" stroke="#1b1826" stroke-width="0.9" opacity="0.5"/>`,
  wing: F("M2 14 Q4 4 18 4 Q14 7 15 8 Q11 9 12 11 Q8 11 9 13 Q5 13 2 14 Z"),
  flame: F("M10 2 Q15 8 14 12 Q14 17 10 18 Q6 17 6 12 Q6 9 8 7 Q8 10 10 10 Q9 6 10 2 Z"),
  snowflake: S("M10 2 L10 18 M3 6 L17 14 M3 14 L17 6 M8 3 L10 5 L12 3 M8 17 L10 15 L12 17", 1.5),
  shield: F("M10 2 L17 4 Q17 13 10 18 Q3 13 3 4 Z"),
  skull: (c) => `<path d="M10 2 Q17 2 17 9 Q17 12 14 13 L14 17 L6 17 L6 13 Q3 12 3 9 Q3 2 10 2 Z" fill="${c}"/><circle cx="7.4" cy="9" r="2" fill="#1b1826"/><circle cx="12.6" cy="9" r="2" fill="#1b1826"/><path d="M8 15 L8 17 M10 15 L10 17 M12 15 L12 17" stroke="#1b1826" stroke-width="0.9"/>`,
  star: F("M10 1.5 L12.3 7.2 L18.4 7.4 L13.6 11.2 L15.3 17.2 L10 13.8 L4.7 17.2 L6.4 11.2 L1.6 7.4 L7.7 7.2 Z"),
  hand: F("M6 18 L5 10 Q5 8 6.5 8 L7 4 Q8 3 9 4 L9.5 3 Q10.5 2 11.5 3 L12 4 Q13 3 14 4 L14 8 Q15 7 16 8 L15 14 Q14 18 10 18 Z"),
  paw: (c) => `<ellipse cx="10" cy="13" rx="4.5" ry="3.8" fill="${c}"/><circle cx="4.5" cy="8.5" r="2" fill="${c}"/><circle cx="8" cy="5" r="2" fill="${c}"/><circle cx="12" cy="5" r="2" fill="${c}"/><circle cx="15.5" cy="8.5" r="2" fill="${c}"/>`,
  leaf: (c) => `<path d="M3 17 Q3 4 17 3 Q17 16 3 17 Z" fill="${c}"/><path d="M3 17 L13 7" stroke="#1b1826" stroke-width="0.9" opacity="0.5"/>`,
  crown: F("M3 15 L2 5 L6.5 9 L10 3 L13.5 9 L18 5 L17 15 Z"),
  sword: (c) => `<path d="M10 1 L12 4 L12 13 L8 13 L8 4 Z" fill="${c}"/><path d="M5 13 L15 13 M10 14 L10 18" stroke="${c}" stroke-width="2.2" stroke-linecap="round"/>`,
  moon: F("M13 2 Q5 3 5 10 Q5 17 13 18 Q8 15 8 10 Q8 5 13 2 Z"),
  sun: (c) => `<circle cx="10" cy="10" r="4" fill="${c}"/><path d="M10 1 L10 4 M10 16 L10 19 M1 10 L4 10 M16 10 L19 10 M3.6 3.6 L5.7 5.7 M14.3 14.3 L16.4 16.4 M3.6 16.4 L5.7 14.3 M14.3 5.7 L16.4 3.6" stroke="${c}" stroke-width="1.6" stroke-linecap="round"/>`,
  cloud: F("M5 15 Q1 15 2 11 Q3 8 6 9 Q6 4 11 4 Q15 4 15 8 Q19 8 18 12 Q18 15 15 15 Z"),
  speed: S("M2 6 L10 6 M4 10 L14 10 M2 14 L10 14 M12 4 L18 10 L12 16"),
  up: S("M10 18 L10 3 M4 9 L10 3 L16 9", 2.2),
  down: S("M10 2 L10 17 M4 11 L10 17 L16 11", 2.2),
  coin: (c) => `<circle cx="10" cy="10" r="7.5" fill="${c}"/><circle cx="10" cy="10" r="5" fill="none" stroke="#1b1826" stroke-width="0.9" opacity="0.5"/>`,
  book: (c) => `<path d="M2 4 Q6 2 10 5 Q14 2 18 4 L18 16 Q14 14 10 17 Q6 14 2 16 Z" fill="${c}"/><path d="M10 5 L10 17" stroke="#1b1826" stroke-width="1" opacity="0.6"/>`,
  key: (c) => `<circle cx="6" cy="6" r="4" fill="none" stroke="${c}" stroke-width="2"/><path d="M9 9 L17 17 M13 13 L15 11 M15 15 L17 13" stroke="${c}" stroke-width="2" stroke-linecap="round"/>`,
  door: (c) => `<path d="M4 18 L4 5 Q10 0 16 5 L16 18 Z" fill="${c}"/><circle cx="13" cy="12" r="1.1" fill="#1b1826"/>`,
  trap: S("M2 14 L18 14 M3 14 L5 8 L7 14 L9 8 L11 14 L13 8 L15 14 L17 8", 1.5),
  lightning: F("M11 1 L4 11 L9 11 L7 19 L16 8 L11 8 L13 1 Z"),
  mask: (c) => `<path d="M2 6 Q10 3 18 6 Q18 14 10 16 Q2 14 2 6 Z" fill="${c}"/><ellipse cx="6.5" cy="9" rx="2.2" ry="1.6" fill="#1b1826"/><ellipse cx="13.5" cy="9" rx="2.2" ry="1.6" fill="#1b1826"/>`,
  ghost: (c) => `<path d="M4 18 L4 9 Q4 2 10 2 Q16 2 16 9 L16 18 L13.5 16 L11 18 L9 16 L6.5 18 Z" fill="${c}"/><circle cx="7.6" cy="8.5" r="1.4" fill="#1b1826"/><circle cx="12.4" cy="8.5" r="1.4" fill="#1b1826"/>`,
  wolf: F("M3 3 L7 7 L13 7 L17 3 L17 10 Q17 16 10 18 Q3 16 3 10 Z"),
  drop: F("M10 2 Q16 10 16 13 Q16 18 10 18 Q4 18 4 13 Q4 10 10 2 Z"),
  question: S("M6 7 Q6 3 10 3 Q14 3 14 7 Q14 10 10 11 L10 13 M10 16.5 L10 17", 2),
  spiral: S("M10 10 Q12 10 12 8 Q12 6 10 6 Q7 6 7 9 Q7 13 11 13 Q15 13 15 8 Q15 3 10 3 Q4 3 4 9 Q4 16 11 17", 1.5),
  hourglass: (c) => `<path d="M5 2 L15 2 L15 4 Q15 8 11 10 Q15 12 15 16 L15 18 L5 18 L5 16 Q5 12 9 10 Q5 8 5 4 Z" fill="${c}"/>`,
  fist: F("M5 17 L5 9 Q5 6 8 6 L8 4 Q9 3 10 4 L10 6 L11 4 Q12 3 13 4 L13 6 Q15 5 16 7 L16 13 Q16 17 12 18 Z"),
  lion: (c) => `<circle cx="10" cy="10" r="8" fill="${c}"/><circle cx="10" cy="11" r="4.6" fill="#1b1826" opacity="0.35"/><circle cx="8.3" cy="10" r="0.9" fill="#1b1826"/><circle cx="11.7" cy="10" r="0.9" fill="#1b1826"/>`,
  dragon: F("M2 15 Q4 7 10 6 L12 2 L13 6 Q17 6 18 10 L14 10 Q16 13 13 16 Q10 13 8 15 Q5 17 2 15 Z"),
  plant: (c) => `<path d="M10 18 L10 7" stroke="${c}" stroke-width="1.8"/><path d="M10 12 Q4 12 3 6 Q8 6 10 11 M10 9 Q16 9 17 3 Q12 3 10 8" fill="${c}"/>`,
  person: (c) => `<circle cx="10" cy="5" r="3.4" fill="${c}"/><path d="M3 18 Q3 10 10 10 Q17 10 17 18 Z" fill="${c}"/>`,
  giant: (c) => `<circle cx="10" cy="4" r="2.8" fill="${c}"/><path d="M4 19 L5 9 Q5 7 10 7 Q15 7 15 9 L16 19 L12 19 L11 13 L9 13 L8 19 Z" fill="${c}"/>`,
  poison: (c) => `<path d="M7 2 L13 2 L13 6 Q17 8 17 12 Q17 18 10 18 Q3 18 3 12 Q3 8 7 6 Z" fill="${c}"/><path d="M7 10 L13 16 M13 10 L7 16" stroke="#1b1826" stroke-width="1.6" stroke-linecap="round"/>`,
  gem: (c) => `<path d="M3 7 L7 3 L13 3 L17 7 L10 18 Z" fill="${c}"/><path d="M3 7 L17 7 M7 3 L10 7 L13 3 M10 7 L10 18" stroke="#1b1826" stroke-width="0.8" opacity="0.4"/>`,
  metal: (c) => `<path d="M2 14 L6 6 L18 6 L14 14 Z" fill="${c}"/><path d="M6 6 L4 10 L16 10" stroke="#1b1826" stroke-width="0.8" opacity="0.4" fill="none"/>`,
  sleep: (c) => `<path d="M3 4 L9 4 L3 11 L9 11 M11 9 L16 9 L11 15 L16 15" fill="none" stroke="${c}" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/>`,
  chain: (c) => `<ellipse cx="6" cy="10" rx="4" ry="2.6" fill="none" stroke="${c}" stroke-width="1.8" transform="rotate(-35 6 10)"/><ellipse cx="14" cy="10" rx="4" ry="2.6" fill="none" stroke="${c}" stroke-width="1.8" transform="rotate(-35 14 10)"/>`,
  web: S("M10 2 L10 18 M2 10 L18 10 M4 4 L16 16 M16 4 L4 16 M10 5 L15 10 L10 15 L5 10 Z", 1),
  arrow: S("M3 17 L16 4 M10 4 L16 4 L16 10 M3 17 L3 13 M3 17 L7 17", 1.8),
  bolt: (c) => `<circle cx="10" cy="10" r="3.4" fill="${c}"/><path d="M2 18 L8 12" stroke="${c}" stroke-width="2.4" stroke-linecap="round" opacity="0.6"/><path d="M10 2 L10 5 M18 10 L15 10 M15.6 4.4 L13.5 6.5" stroke="${c}" stroke-width="1.4" stroke-linecap="round"/>`,
  bell: (c) => `<path d="M4 15 Q5 13 5 9 Q5 3 10 3 Q15 3 15 9 Q15 13 16 15 Z" fill="${c}"/><circle cx="10" cy="17" r="1.8" fill="${c}"/>`,
  lock: (c) => `<rect x="4" y="9" width="12" height="9" rx="2" fill="${c}"/><path d="M6.5 9 L6.5 6 Q6.5 2.5 10 2.5 Q13.5 2.5 13.5 6 L13.5 9" fill="none" stroke="${c}" stroke-width="1.8"/>`,
  mirror: (c) => `<ellipse cx="7" cy="8" rx="4" ry="5.5" fill="none" stroke="${c}" stroke-width="1.6"/><ellipse cx="13" cy="12" rx="4" ry="5.5" fill="${c}" opacity="0.6"/>`,
  rune: S("M6 2 L6 18 M6 6 L14 2 M6 10 L14 14 L14 18", 1.8),
  cross: F("M7.5 2 L12.5 2 L12.5 7.5 L18 7.5 L18 12.5 L12.5 12.5 L12.5 18 L7.5 18 L7.5 12.5 L2 12.5 L2 7.5 L7.5 7.5 Z"),
  snake: (c) => `<path d="M4 17 Q2 13 6 12 Q12 11 12 8 Q12 5 8 6" fill="none" stroke="${c}" stroke-width="2.6" stroke-linecap="round"/><ellipse cx="9.5" cy="4.5" rx="3.6" ry="2.6" fill="${c}"/><path d="M13 4.5 L16 3.5 M16 3.5 l1.5 -1 M16 3.5 l1.5 1" stroke="${c}" stroke-width="0.8"/>`,
  bread: (c) => `<path d="M2 13 Q2 6 10 6 Q18 6 18 13 L18 16 L2 16 Z" fill="${c}"/><path d="M6 8 L5 12 M10 7 L10 11 M14 8 L15 12" stroke="#1b1826" stroke-width="1" opacity="0.5"/>`,
  bug: (c) => `<ellipse cx="10" cy="12" rx="4.5" ry="6" fill="${c}"/><circle cx="10" cy="5" r="2.6" fill="${c}"/><path d="M5 9 L2 7 M5 12 L1.5 12 M5 15 L2 17 M15 9 L18 7 M15 12 L18.5 12 M15 15 L18 17 M9 3 L7 1 M11 3 L13 1" stroke="${c}" stroke-width="1.2" stroke-linecap="round"/><path d="M10 7 L10 17.5" stroke="#1b1826" stroke-width="0.8" opacity="0.5"/>`,
  scroll: (c) => `<path d="M5 3 L16 3 L16 15 Q16 17 14 17 L4 17 Q2 17 2 15 L5 15 Z" fill="${c}"/><path d="M7 7 L13 7 M7 10 L13 10 M7 13 L11 13" stroke="#1b1826" stroke-width="1" opacity="0.55"/>`,
  ankh: (c) => `<ellipse cx="10" cy="5.5" rx="3.4" ry="4" fill="none" stroke="${c}" stroke-width="2.2"/><path d="M10 9.5 L10 19 M4 11 L16 11" stroke="${c}" stroke-width="2.4" stroke-linecap="round"/>`,
  mountain: F("M1 17 L7 6 L10 10 L13 4 L19 17 Z"),
  brain: (c) => `<path d="M10 4 Q6 2 4 5 Q1 6 2 10 Q1 14 5 15 Q7 18 10 16 Q13 18 15 15 Q19 14 18 10 Q19 6 16 5 Q14 2 10 4 Z" fill="${c}"/><path d="M10 4 L10 16 M6 7 Q8 9 6 11 M14 7 Q12 9 14 11" stroke="#1b1826" stroke-width="0.9" fill="none" opacity="0.55"/>`,
  hole: (c) => `<ellipse cx="10" cy="12" rx="8" ry="4.5" fill="${c}"/><ellipse cx="10" cy="12" rx="5.5" ry="2.8" fill="#1b1826"/><path d="M10 2 L10 8 M7 5 L10 8 L13 5" stroke="${c}" stroke-width="1.8" fill="none" stroke-linecap="round"/>`,
  portal: (c) => `<ellipse cx="10" cy="10" rx="6" ry="8.5" fill="none" stroke="${c}" stroke-width="2"/><path d="M10 10 Q12 9 11.5 7 Q10 5 8 6.5 Q6 9 8 12.5 Q10.5 15 13 12" fill="none" stroke="${c}" stroke-width="1.4" stroke-linecap="round"/>`,
  wall: (c) => `<path d="M2 4 L18 4 L18 17 L2 17 Z" fill="${c}"/><path d="M2 8.5 L18 8.5 M2 13 L18 13 M8 4 L8 8.5 M14 4 L14 8.5 M5 8.5 L5 13 M11 8.5 L11 13 M17 8.5 L17 13 M8 13 L8 17 M14 13 L14 17" stroke="#1b1826" stroke-width="0.9" opacity="0.6"/>`,
  wave: S("M1 8 Q4 4 7 8 T13 8 T19 8 M1 14 Q4 10 7 14 T13 14 T19 14", 1.8),
  shell: (c) => `<circle cx="10" cy="10" r="8" fill="none" stroke="${c}" stroke-width="1.8"/><circle cx="10" cy="10" r="4.6" fill="none" stroke="${c}" stroke-width="1.4" stroke-dasharray="2 1.6"/><path d="M4.5 4.5 L15.5 15.5" stroke="${c}" stroke-width="1.8"/>`,
  tornado: S("M2 4 L18 4 M4 8 L16 8 M6 12 L13 12 M8 16 L11 16 M10 18.5 L10.5 18.5", 2),
};

export type EmblemId = keyof typeof EMBLEMS;

/** An emblem at (x, y), `size` across, in a colour. */
export function emblem(id: string, x: number, y: number, size: number, colour: Hex): string {
  const draw = EMBLEMS[id];
  if (!draw) return "";
  const k = size / 20;
  return `<g transform="translate(${x} ${y}) scale(${k})">${draw(colour)}</g>`;
}
