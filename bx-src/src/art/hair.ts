// Hair in two layers around a face centred at (0, 0), with radii 18 × 20.
import { mix, shade, type Hex } from "./paint";
import type { HairStyle } from "./pcs";

export function locks(style: HairStyle, hair: Hex, fill: string, curls: boolean, x: number, y: number, rx: number, ry: number) {
  const dark = shade(hair, -0.47),
    light = mix(hair, "#ffdfa7", 0.45);
  const frame = (art: string) =>
    art ? `<g transform="translate(${x} ${y}) scale(${rx / 18} ${ry / 20})" stroke-linejoin="round" stroke-linecap="round">${art}</g>` : "";
  const strand = (d: string, shine = false) =>
    `<path d="${d}" stroke="${shine ? light : dark}" fill="none" stroke-width="${shine ? 1.18 : 0.79}" opacity=".67"/>`;
  const lock = (d: string) => `<path d="${d}" fill="${fill}" stroke="${dark}" stroke-width=".8"/>`;
  let back = "",
    front = "";
  const pair = (art: string) => art + `<g transform="scale(-1 1)">${art}</g>`;
  if (style === "long") {
    back =
      lock(
        "M-20 -4C-20 -28 19 -30 20 -4C24 12 18 14 26 27Q24 27 21 24Q23 33 17 37Q9 32 0 35Q-10 32 -21 36Q-18 31 -23 26L-26 28C-18 13 -25 10 -20 -4Z",
      ) + pair(strand("M19 3C16 16 22 19 19 29M16 10Q14 19 16 24") + strand("M20 5Q19 13 21 18", true));
    front =
      lock("M-18 11C-25 -3 -20 -26 3 -23C20 -24 25 -5 18 10Q19 -7 4 -15C-3 -5 -15 -11 -18 11Z") +
      strand("M4 -20C1 -11 -11 -15 -17 -5M6 -20Q17 -16 18 -7M3 -18Q-2 -11 -9 -11") +
      strand("M-16 -11Q-10 -20 0 -20M9 -18L13 -15", true) +
      pair(
        lock("M17 -5C24 5 15 13 21 20C25 25 24 33 19 35Q22 29 17 24C10 16 20 10 17 -5Z") +
          strand("M19 2C19 9 14 15 18 20M20 24Q23 29 21 32", true),
      );
  } else if (style === "braids") {
    const plait = Array.from(
      { length: 5 },
      (_, i) => `<g transform="translate(${18 + i * 0.44} ${3 + i * 5})">
      ${lock("M0 -3Q8 -2 0 5Q-8 -2 0 -3Z")}${strand("M-3 -1Q0 0 1 3")}${strand("M1 0L2 -1", true)}</g>`,
    ).join("");
    front =
      pair(
        plait +
          lock("M19 27Q25 30 21 37L19 34L16 36Q15 31 19 27Z") +
          '<rect x="16.8" y="26" rx="1" width="6" height="3" fill="#efbd61" stroke="#734029" stroke-width=".7"/>',
      ) +
      lock("M-18 5C-25 -11 -12 -26 0 -22C12 -26 25 -11 18 5Q16 -7 0 -14Q-17 -7 -18 5Z") +
      pair(strand("M1 -19Q5 -13 17 -9M3 -21Q13 -18 17 -13M1 -16Q5 -11 14 -8") + strand("M4 -19Q8 -15 13 -14", true));
  } else if (style === "cropped") {
    front =
      lock("M-18 4Q-23 -7 -17 -14L-20 -13Q-17 -21 -7 -22L-10 -24Q0 -27 9 -22Q21 -21 20 -5L17 3Q17 -8 10 -14Q5 -7 -7 -8L-3 -12Q-9 -8 -14 -9Z") +
      strand("M-18 -4Q-17 -14 -5 -16M-14 -11C-8 -16 2 -13 7 -19M-3 -9Q4 -10 9 -17M10 -20Q18 -17 18 -8") +
      strand("M-14 -16Q-8 -21 2 -21M-8 -17Q-1 -18 1 -19M13 -16L15 -13", true);
    if (curls) {
      front =
        lock("M-18 3C-29 -12 -10 -24 0 -22Q23 -23 18 4L13 -10H-13Z") +
        Array.from(
          { length: 6 },
          (_, i) => `<g transform="translate(${(i - 2.5) * 6.1} ${-16 + Math.abs(i - 2.5) ** 2 * 1.16 + (i % 2)})">
       ${lock("M-4 2C-10 -5 2 -11 5 -3Q8 4 1 5Q-4 5 -4 2Z")}${strand("M3 0Q1 5 -1 2Q-2 0 0 0")}${strand("M-3 -2Q-2 -5 1 -4", true)}</g>`,
        ).join("");
    }
  }
  // Split highlights on the outer locks leave the hairline clear.
  if (style === "long") front += pair(strand("M17 -3Q21 4 17 13M17 15Q17 18 19 21") +
    strand("M20 4Q20 8 18 11M19 19L21 22",true));
  if (style === "braids") front += pair('<path d="M17 27H22L20 30Z" fill="#a14832" stroke="#ffe096" stroke-width=".65"/>');
  if (style === "cropped" && !curls) front += strand("M-11 -15Q-7 -19 -1 -19M4 -18Q10 -17 13 -13",true);
  return { back: frame(back), front: frame(front) };
}
