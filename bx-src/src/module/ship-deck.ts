// Where a fight at sea is fought (WILDERNESS-PLAN W8c): the party's own deck, with another ship's lashed
// alongside when the foes came in one. In the set pieces' format, like module/battleground.ts, and the same
// ship and seed always give the same decks. The sea all round is deep water, so nobody leaves the field.
import { dice } from "./battleground";
import type { FoeKind, ShipKind } from "./sea";
import type { SetPiece } from "./setpiece";

/** Length and beam in five-foot squares, near the middle of the rules' sizes. Beams are a little generous, to leave room to fight. */
const HULLS: Record<ShipKind, { long: number; beam: number; masts: number }> = {
  boat: { long: 10, beam: 4, masts: 1 },
  small: { long: 16, beam: 5, masts: 1 },
  warship: { long: 17, beam: 5, masts: 1 },
  longship: { long: 18, beam: 4, masts: 1 },
  large: { long: 24, beam: 6, masts: 2 },
};
const MARGIN = 3;

/** The decks for a fight aboard `ours`. `theirs` is the ship the foes came in, or null when they came out of the water. */
export function shipDeck(ours: ShipKind, foe: FoeKind, theirs: ShipKind | null, seed: string): SetPiece {
  const roll = dice(`${seed}|${ours}|${theirs}`);
  const hulls = [ours, ...(foe === "ship" && theirs ? [theirs] : [])].map((k) => HULLS[k]);
  const width = Math.max(...hulls.map((x) => x.long)) + 2 * MARGIN + 2;
  const height = hulls.reduce((n, x) => n + x.beam, 0) + 2 * MARGIN;
  const grid = Array.from({ length: height }, () => Array.from({ length: width }, () => "w"));
  let top = MARGIN;
  const middles: { x: number; y: number; long: number; x0: number }[] = [];
  hulls.forEach((s, i) => {
    const x0 = MARGIN + Math.floor((width - 2 * MARGIN - s.long) / 2) + (hulls.length > 1 ? Math.round(roll() * 2) - 1 : 0);
    const mid = (s.beam - 1) / 2;
    for (let j = 0; j < s.beam; j++) {
      // The bow comes to a blunt point; the stern only loses its corners.
      const out = Math.abs(j - mid) / Math.max(1, mid);
      const [bow, stern] = [Math.round(out ** 1.5 * s.beam * 0.75), out > 0.9 ? 1 : 0];
      for (let x = x0 + stern; x < x0 + s.long - bow; x++) grid[top + j]![x] = i ? "+" : "-";
    }
    const keel = top + Math.floor(mid);
    for (let m = 0; m < s.masts; m++) grid[keel]![x0 + Math.round((s.long * (m + 1)) / (s.masts + 1)) + (s.masts === 1 ? 2 : 0)] = "l";
    // Stores lashed along the stern, on the side away from the other ship.
    const away = i ? top + s.beam - 1 : top;
    if (s.beam > 4) for (const x of [x0 + 2, x0 + 3, x0 + 2 + Math.floor(roll() * 3) + 3]) grid[away]![x] = roll() < 0.5 ? "O" : "X";
    middles.push({ x: x0 + Math.floor(s.long / 2) - 1, y: keel, long: s.long, x0 });
    top += s.beam;
  });
  const [us, them] = middles as [(typeof middles)[0], (typeof middles)[0] | undefined];
  if (them) {
    grid[us.y]![us.x] = "@";
    grid[them.y]![them.x] = "M";
  } else {
    // Whatever climbs aboard comes over the bow, and the party stands by the tiller.
    grid[us.y]![us.x0 + 2] = "@";
    grid[us.y]![us.x0 + us.long - 3] = "M";
  }
  const flip = roll() < 0.5;
  return { ground: "water", rows: grid.map((r) => (flip ? r.reverse() : r).join("")) };
}
