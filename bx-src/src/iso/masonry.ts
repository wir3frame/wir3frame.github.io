import { type Block, type WallStyle, rng } from "../view3d/wallset";

/** One five-foot edge. All sections of the same construction share bed
 * heights. Stagger the upright joints and vary their spacing within bounds
 * so a short end stone never degenerates into a sliver. */
export function masonrySection(style: WallStyle, seed: number, look = ""): Block[] {
  const brick = style === "brick" || style === "sewer";
  const rows = brick ? 7 : style === "castle" || style === "temple" ? 4 : 5;
  const rand = rng(seed);
  const stones: Block[] = [];
  const light = (rand() - 0.5) * 0.24;
  const gap = brick ? 0.013 : 0.017;
  for (let row = 0; row < rows; row++) {
    const odd = row % 2 === 1;
    const header = look === "header-bond" && odd;
    const small = look === "small-courses" || look === "small-blocks";
    const large = look === "big-blocks" || look === "large-brick";
    const count = header ? 4 : large ? 1 : brick || small ? 3 : 2;
    const v0 = row / rows + gap / 2;
    const v1 = (row + 1) / rows - gap / 2;
    const damp = style === "sewer" && row < (look === "deep-slime" ? 4 : 2);
    const band = look === "banded" && row === 2;
    let left = 0;
    const pieces = count + Number(odd);
    for (let i = 1; i <= pieces; i++) {
      const jitter = (rand() - 0.5) * (brick ? 0.1 : 0.32);
      const right = i === pieces ? 1 : (i - (odd ? 0.5 : 0) + jitter) / count;
      const tone = light + (rand() - 0.5) * (band ? 0.45 : 1.25) - (row === 0 ? 0.24 : band ? 0.35 : 0);
      stones.push({ u0: left + 0.012, u1: right - 0.012, v0, v1, tone, mat: damp ? "accent" : undefined });
      left = right;
    }
  }
  return stones;
}

/** Replace only the bedded stone. Keep the ten-foot reliefs, openings and
 * weathering in their original coordinates, including gaps from lost stones. */
export function sectionLayers(style: WallStyle, seed: number, original: Block[], look?: string) {
  if (!["stone", "brick", "castle", "sewer", "crypt", "temple"].includes(style) || !original.some((b) => b.masonry))
    return { base: [], details: original };
  return {
    base: masonrySection(style, seed, look),
    details: original.filter((b) => !b.masonry || b.mat === "hole"),
  };
}
