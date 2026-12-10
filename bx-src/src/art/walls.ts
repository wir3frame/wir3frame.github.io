// Flat swatches of the 3D view's wallsets, for the gallery and the manifest: a stretch of wall face
// on, with a door, an arch and, where the set has them, a torch and a niche.
import { type Block, DOOR, type RGB, type Wallset, floorLayout, hash, matColour, tone, wallLayout } from "../view3d/wallset";
import type { WallLook } from "../view3d/wall-looks";

const rgb = (c: RGB, k = 1) => `rgb(${c.map((v) => Math.max(0, Math.min(255, Math.round(v * k)))).join(",")})`;

function blocks(ws: Wallset, list: Block[], x: number, y: number, w: number, h: number, skip?: (b: Block) => boolean, base?: RGB): string {
  let out = "";
  for (const b of list) {
    if (skip?.(b)) continue;
    const c = rgb(tone(b.mat || !base ? matColour(ws, b.mat) : base, b.tone, b.mat && b.mat !== "stone" ? 0.04 : ws.stoneVariance));
    const fill = b.alpha != null ? `fill="${c}" fill-opacity="${b.alpha}"` : `fill="${c}"`;
    if (b.poly) out += `<path d="M${b.poly.map(([u, v]) => `${(x + u * w).toFixed(1)} ${(y + (1 - v) * h).toFixed(1)}`).join(" L")} Z" ${fill}/>`;
    else out += `<rect x="${(x + b.u0 * w).toFixed(1)}" y="${(y + (1 - b.v1) * h).toFixed(1)}" width="${((b.u1 - b.u0) * w).toFixed(1)}" height="${((b.v1 - b.v0) * h).toFixed(1)}" rx="1.5" ${fill}/>`;
  }
  return out;
}

/** Three wall panels (plain with decor, a door, an arch) over a strip of floor. */
export function wallsetSwatch(ws: Wallset, size = 360): string {
  const W = 360;
  const H = 200;
  const P = 120;
  const wallH = 150;
  let out = `<rect width="${W}" height="${H}" fill="${ws.outdoor ? "#8ab4d8" : rgb(ws.fog)}"/>`;
  // Floor.
  out += `<rect x="0" y="${wallH}" width="${W}" height="${H - wallH}" fill="${rgb(ws.floorGap)}"/>`;
  for (let i = 0; i < 6; i++) out += blocks(ws, floorLayout(ws.style, hash(`f${i}`)), i * 60, wallH, 60, H - wallH, undefined, ws.floor);
  for (let i = 0; i < 3; i++) {
    const x = i * P;
    const layout = wallLayout(ws.style, hash(`w${i}`));
    const { frame } = DOOR;
    if (ws.style !== "forest") out += `<rect x="${x}" y="0" width="${P}" height="${wallH}" fill="${rgb(ws.mortar)}"/>`;
    if (i === 2) {
      // An arch: jambs and a curved lintel, open between.
      out += blocks(ws, layout, x, 0, P, wallH, (b) => b.u1 > 0.09 && b.u0 < 0.91 && b.v0 < 0.9);
      const stone = rgb(tone(ws.style === "forest" ? ws.wood : ws.stone, 0.15, 0.1));
      out += `<path d="M${x} ${wallH} L${x} ${wallH * 0.28} L${x + P} ${wallH * 0.28} L${x + P} ${wallH} L${x + P * 0.91} ${wallH} L${x + P * 0.91} ${wallH * 0.28 + 20} Q${x + P / 2} ${wallH * 0.12} ${x + P * 0.09} ${wallH * 0.28 + 20} L${x + P * 0.09} ${wallH} Z" fill="${stone}" stroke="${rgb(ws.mortar)}" stroke-width="2"/>`;
      out += `<path d="M${x + P * 0.45} ${wallH * 0.12} L${x + P * 0.55} ${wallH * 0.12} L${x + P * 0.57} ${wallH * 0.02} L${x + P * 0.43} ${wallH * 0.02} Z" fill="${rgb(tone(ws.stone, 0.4, 0.15))}"/>`;
      continue;
    }
    out += blocks(ws, layout, x, 0, P, wallH);
    if (i === 1) {
      const fx = x + frame.u0 * P;
      const fw = (frame.u1 - frame.u0) * P;
      out += `<rect x="${fx}" y="${wallH * (1 - frame.v1)}" width="${fw}" height="${wallH * frame.v1}" fill="${rgb(ws.woodDark)}"/>`;
      for (let k = 0; k < DOOR.planks; k++) out += `<rect x="${fx + 4 + (k * (fw - 8)) / DOOR.planks}" y="${wallH * (1 - frame.v1) + 4}" width="${(fw - 8) / DOOR.planks - 2}" height="${wallH * frame.v1 - 4}" fill="${rgb(tone(ws.wood, k % 2 ? 0.5 : -0.4, 0.1))}"/>`;
      for (const [v0, v1] of DOOR.bands) out += `<rect x="${fx + 4}" y="${wallH * (1 - v1)}" width="${fw - 8}" height="${wallH * (v1 - v0)}" fill="${rgb(ws.iron)}"/>`;
      out += `<circle cx="${x + DOOR.ring.u * P}" cy="${wallH * (1 - DOOR.ring.v)}" r="5" fill="none" stroke="${rgb(ws.iron, 1.3)}" stroke-width="2"/>`;
    } else if (ws.decor) {
      // A torch in its sconce, and a niche.
      out += `<g transform="translate(${x + P * 0.3} ${wallH * 0.42})"><circle r="34" fill="#ffb35c" opacity="0.22"/><rect x="-3" y="0" width="6" height="22" rx="2" fill="${rgb(ws.woodDark)}"/><rect x="-7" y="10" width="14" height="4" rx="1" fill="${rgb(ws.iron)}"/><path d="M-6 2 Q-8 -10 0 -20 Q8 -10 6 2 Q0 6 -6 2 Z" fill="#ff9a3a"/><path d="M-3 1 Q-3 -6 0 -11 Q3 -6 3 1 Z" fill="#ffe28a"/></g>`;
      out += `<path d="M${x + P * 0.62} ${wallH * 0.66} L${x + P * 0.62} ${wallH * 0.42} Q${x + P * 0.74} ${wallH * 0.3} ${x + P * 0.86} ${wallH * 0.42} L${x + P * 0.86} ${wallH * 0.66} Z" fill="${rgb(ws.mortar, 0.6)}"/><rect x="${x + P * 0.6}" y="${wallH * 0.66}" width="${P * 0.28}" height="4" fill="${rgb(tone(ws.stone, 0.4, 0.1))}"/><ellipse cx="${x + P * 0.74}" cy="${wallH * 0.62}" rx="6" ry="5.4" fill="#ddd2be"/>`;
    }
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${size}" height="${(size * H) / W}" aria-hidden="true"><defs><clipPath id="ws-${ws.id}"><rect width="${W}" height="${H}" rx="14"/></clipPath></defs><g clip-path="url(#ws-${ws.id})">${out}</g></svg>`;
}

/** One wall look of a wallset, two stretches of wall face on, as the 3D view lays them out. */
export function wallLookSwatch(ws: Wallset, look: WallLook, size = 240): string {
  const W = 240;
  const H = 120;
  let out = `<rect width="${W}" height="${H}" fill="${ws.outdoor ? "#8ab4d8" : rgb(ws.mortar)}"/>`;
  for (let i = 0; i < 2; i++) out += blocks(ws, look.layout(hash(`${look.id}${i}`)), i * 120, 0, 120, H);
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${size}" height="${(size * H) / W}" aria-hidden="true">${out}<line x1="120" y1="0" x2="120" y2="${H}" stroke="rgb(0 0 0 / .35)"/></svg>`;
}
