// What the framed scenes are drawn with: gradients, glows, flames and courses of stone, in a 160 × 120 box.
import { type Hex, hash, radial } from "./paint";

export interface Scene {
  name: string;
  /** What the picture shows, for the editor's list. */
  about: string;
  draw: (u: string) => { defs: string; body: string };
  /** The scene's main light: where it is, its colour and what drifts in it. */
  light?: { x: number; y: number; c: Hex; motes: "embers" | "dust" | "sparks" };
}

/** A vertical (or, with `across`, horizontal) linear gradient. */
export function lin(id: string, stops: [number, Hex, number?][], across = false): string {
  return `<linearGradient id="${id}" x1="0" y1="0" x2="${across ? 1 : 0}" y2="${across ? 0 : 1}">${stops.map(([o, c, op]) => `<stop offset="${o}" stop-color="${c}"${op === undefined ? "" : ` stop-opacity="${op}"`}/>`).join("")}</linearGradient>`;
}

/** A soft glow, for radial(…) gradients that fade out at the edge. */
export const glow = (id: string, c: Hex, o = 0.55) => radial(id, c, c, o, 0);

/** A flame at (x, y) (its base), `s` times the usual size. */
export function flame(x: number, y: number, s = 1): string {
  const p = (dx: number, dy: number) => `${(x + dx * s).toFixed(1)} ${(y + dy * s).toFixed(1)}`;
  return `<path d="M${p(-5, 0)} Q${p(-7, -8)} ${p(0, -16)} Q${p(1, -9)} ${p(4, -11)} Q${p(7, -5)} ${p(5, 0)} Z" fill="#ff8a3a"/><path d="M${p(-2.6, 0)} Q${p(-3, -5)} ${p(0, -9)} Q${p(2.6, -5)} ${p(2.6, 0)} Z" fill="#ffe28a"/>`;
}

/** A pseudo-random sequence for a scene, so its stars and books stay put. */
export function seq(seed: string): () => number {
  let s = hash(seed) || 1;
  return () => {
    s ^= s << 13;
    s >>>= 0;
    s ^= s >>> 17;
    s ^= s << 5;
    s >>>= 0;
    return s / 2 ** 32;
  };
}

/** Courses of stone blocks over a rectangle, in a colour. */
export function blocks(x0: number, y0: number, x1: number, y1: number, c: Hex, rowH = 12, seed = "b"): string {
  const r = seq(seed);
  let out = "";
  for (let y = y0, row = 0; y < y1; y += rowH, row++) {
    let x = x0 - (row % 2 ? 8 + r() * 6 : 0);
    while (x < x1) {
      const w = 16 + r() * 12;
      const a = Math.max(x0, x);
      const b = Math.min(x1, x + w);
      const h = Math.min(rowH, y1 - y) - 1.6;
      if (b - a > 3 && h > 1) {
        const [l, t, w2] = [(a + 0.8).toFixed(1), (y + 0.8).toFixed(1), (b - a - 1.6).toFixed(1)];
        if (h>6 && b-a>13 && (row+Math.floor(a))%3===0) {
          // A chip at the bed joint, always within this stone.
          out += `<path d="M${l} ${t}h6l-3 3Z" fill="#181922" opacity=".56"/>`;
        }
        out += `<rect x="${l}" y="${t}" width="${w2}" height="${h.toFixed(1)}" rx="1.4" fill="${c}" opacity="${(0.75 + r() * 0.25).toFixed(2)}"/>`;
        out += `<path d="M${(a + 2).toFixed(1)} ${(y + 1.4).toFixed(1)} L${(b - 2).toFixed(1)} ${(y + 1.4).toFixed(1)}" stroke="#fff" stroke-width="0.6" opacity="0.13"/><path d="M${(a + 1.6).toFixed(1)} ${(y + h + 0.3).toFixed(1)} L${(b - 1.6).toFixed(1)} ${(y + h + 0.3).toFixed(1)}" stroke="#000" stroke-width="0.8" opacity="0.28"/>`;
      }
      x += w;
    }
  }
  return out;
}
