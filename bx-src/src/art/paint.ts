// Shared helpers for BX's SVG art: colour maths, gradients and small shape builders. Every piece of
// art is drawn from code, so it stays crisp at any size and can be recoloured.

export type Hex = string;

function toRgb(hex: Hex): [number, number, number] {
  const h = hex.replace("#", "");
  const n = parseInt(h.length === 3 ? [...h].map((c) => c + c).join("") : h, 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

function toHex(r: number, g: number, b: number): Hex {
  const c = (v: number) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, "0");
  return `#${c(r)}${c(g)}${c(b)}`;
}

/** Lighten (k > 0) or darken (k < 0) a colour by mixing it with white or black. */
export function shade(hex: Hex, k: number): Hex {
  const [r, g, b] = toRgb(hex);
  const t = k > 0 ? 255 : 0;
  const a = Math.abs(k);
  return toHex(r + (t - r) * a, g + (t - g) * a, b + (t - b) * a);
}

/** Mix two colours: t = 0 gives a, 1 gives b. */
export function mix(a: Hex, b: Hex, t: number): Hex {
  const x = toRgb(a);
  const y = toRgb(b);
  return toHex(x[0] + (y[0] - x[0]) * t, x[1] + (y[1] - x[1]) * t, x[2] + (y[2] - x[2]) * t);
}

export function hsl(h: number, s: number, l: number): Hex {
  s /= 100;
  l /= 100;
  const k = (n: number) => (n + h / 30) % 12;
  const a = s * Math.min(l, 1 - l);
  const f = (n: number) => l - a * Math.max(-1, Math.min(k(n) - 3, Math.min(9 - k(n), 1)));
  return toHex(f(0) * 255, f(8) * 255, f(4) * 255);
}

/** FNV-1a: a stable number from a string, for picking variations. */
export function hash(text: string): number {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 16777619);
  return h >>> 0;
}

/** Warm torchlight on the lit side, and a cool dusk in the shadow, as a painter would shade. */
const KEY_LIGHT = "#fff0d4";
const SHADOW = "#162635";

/**
 * A light-from-the-top-left gradient for a body colour. The light side warms and the shadow side
 * cools as well as darkens, so forms read as round without going muddy.
 */
export function bodyGrad(id: string, c: Hex): string {
  return `<linearGradient id="${id}" x1="0.15" y1="0" x2="0.85" y2="1"><stop offset="0" stop-color="${mix(c, KEY_LIGHT, 0.36)}"/><stop offset=".24" stop-color="${mix(c, KEY_LIGHT, .13)}"/><stop offset=".32" stop-color="${c}"/><stop offset=".6" stop-color="${mix(c, SHADOW, .06)}"/><stop offset=".64" stop-color="${mix(c, SHADOW, .24)}"/><stop offset=".91" stop-color="${mix(c, SHADOW, .49)}"/><stop offset="1" stop-color="${mix(c, "#89b3bd", .24)}"/></linearGradient>`;
}

/**
 * The finish over a framed picture (a portrait, a smallpic): a vignette that darkens the corners,
 * and a bevel, light along the top edge and dark along the bottom, so it sits in its frame.
 */
export function frameFinish(id: string, w: number, h: number, rx: number, inset = 0): { defs: string; over: string } {
  const defs =
    `<radialGradient id="${id}-vig" cx="50%" cy="42%" r="72%"><stop offset="0.55" stop-color="#000" stop-opacity="0"/><stop offset="1" stop-color="#0a0814" stop-opacity="0.55"/></radialGradient>` +
    `<linearGradient id="${id}-bevel" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff" stop-opacity="0.32"/><stop offset="0.25" stop-color="#fff" stop-opacity="0.06"/><stop offset="0.8" stop-color="#000" stop-opacity="0.1"/><stop offset="1" stop-color="#000" stop-opacity="0.45"/></linearGradient>`;
  const r = (k: number) => `x="${inset + k}" y="${inset + k}" width="${w - 2 * (inset + k)}" height="${h - 2 * (inset + k)}" rx="${Math.max(0, rx - k)}"`;
  const over = `<rect ${r(0)} fill="url(#${id}-vig)"/><rect ${r(0.75)} fill="none" stroke="url(#${id}-bevel)" stroke-width="1.5"/>`;
  const corners = [0, w]
    .flatMap((x) =>
      [0, h].map(
        (y) => `<g transform="translate(${x} ${y}) scale(${x ? -1 : 1} ${y ? -1 : 1}) scale(${Math.min(1, w/80, h/80)})">
          <path d="M4 19V4H19L14 6H10L6 10V14Z" fill="#b78a4f" stroke="#33242a" stroke-width=".85"/>
          <path d="M5 13V5H14M7 13L13 7" fill="none" stroke="#f9d999" stroke-width=".85"/>
          <path d="M10 8L12 10L10 12L8 10Z" fill="#ebbd6e" stroke="#593529" stroke-width=".55"/></g>`,
      ),
    )
    .join("");
  return { defs, over: over + corners };
}

/**
 * Shade a drawing's flat fills: each solid colour becomes a `bodyGrad` of itself, so every shape
 * reads as round. Strokes stay flat (a gradient on a straight line has no box to fill), and so do
 * see-through fills (glass would muddy), and any shape `keep` picks out (an eye's glint, say).
 */
export function shadeFills(body: string, id: string, keep?: (tag: string) => boolean): { defs: string; body: string } {
  const grads = new Map<string, string>();
  const out = body.replace(/<[^>]*\bfill="#[0-9a-fA-F]{6}"[^>]*>/g, (tag) =>
    tag.includes("fill-opacity") || keep?.(tag)
      ? tag
      : tag.replace(/\bfill="(#[0-9a-fA-F]{6})"/, (_m, c: string) => {
          const key = c.toLowerCase();
          if (!grads.has(key)) grads.set(key, `${id}-f${grads.size}`);
          return `fill="url(#${grads.get(key)})"`;
        }),
  );
  return { defs: [...grads].map(([c, gid]) => bodyGrad(gid, c)).join(""), body: out };
}

export function radial(id: string, inner: Hex, outer: Hex, innerOpacity = 1, outerOpacity = 0): string {
  return `<radialGradient id="${id}"><stop offset="0" stop-color="${inner}" stop-opacity="${innerOpacity}"/><stop offset="1" stop-color="${outer}" stop-opacity="${outerOpacity}"/></radialGradient>`;
}

export const f1 = (n: number) => (Math.round(n * 10) / 10).toString();

/** A capsule (rounded line) from one point to another. */
export function capsule(x1: number, y1: number, x2: number, y2: number, w: number, fill: string, stroke: string, sw = 1.2): string {
  return `<path d="M${f1(x1)} ${f1(y1)} L${f1(x2)} ${f1(y2)}" stroke="${stroke}" stroke-width="${f1(w + sw * 2)}" stroke-linecap="round"/><path d="M${f1(x1)} ${f1(y1)} L${f1(x2)} ${f1(y2)}" stroke="${fill}" stroke-width="${f1(w)}" stroke-linecap="round"/>`;
}

export function esc(s: string): string {
  return s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);
}

/** Wrap art in an <svg> element string. */
export function svg(viewBox: string, body: string, size?: number, extra = ""): string {
  const dim = size ? ` width="${size}" height="${size}"` : "";
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${viewBox}"${dim}${extra}>${body}</svg>`;
}

let serial = 0;
/**
 * A gradient or clip id no other drawing on the page shares. Chrome resolves url(#id) to the first
 * element with that id, so a copy inside a hidden screen would blank out every visible one.
 */
export function uid(base: string): string {
  serial = (serial + 1) % 1e9;
  return `${base.replace(/[^a-z0-9_-]/gi, "")}-${serial.toString(36)}`;
}
