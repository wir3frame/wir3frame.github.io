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
    const solid = b.alpha == null && b.mat !== "hole" && b.mat !== "liquid";
    if (b.poly) out += `<path d="M${b.poly.map(([u, v]) => `${(x + u * w).toFixed(1)} ${(y + (1 - v) * h).toFixed(1)}`).join(" L")} Z" ${fill}${solid ? ` stroke="#000" stroke-opacity="0.22" stroke-width="0.8" stroke-linejoin="round"` : ""}/>`;
    else {
      const [l, t, bw, bh] = [x + b.u0 * w, y + (1 - b.v1) * h, (b.u1 - b.u0) * w, (b.v1 - b.v0) * h];
      out += `<rect x="${l.toFixed(1)}" y="${t.toFixed(1)}" width="${bw.toFixed(1)}" height="${bh.toFixed(1)}" rx="1.5" ${fill}/>`;
      if (solid && bw > 4 && bh > 4) {
        const f = (n: number) => n.toFixed(1);
        out += `<path d="M${f(l + 1)} ${f(t + bh - 1.5)} L${f(l + 1)} ${f(t + 1)} L${f(l + bw - 1.5)} ${f(t + 1)}" stroke="#fff" stroke-opacity="0.2" stroke-width="1" fill="none" stroke-linecap="round"/><path d="M${f(l + 1.5)} ${f(t + bh - 0.8)} L${f(l + bw - 0.8)} ${f(t + bh - 0.8)} L${f(l + bw - 0.8)} ${f(t + 1.5)}" stroke="#000" stroke-opacity="0.3" stroke-width="1.2" fill="none" stroke-linecap="round"/>`;
      }
    }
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
      out += `<path d="M${x + P * 0.45} ${wallH * 0.12} L${x + P * 0.55} ${wallH * 0.12} L${x + P * 0.57} ${wallH * 0.02} L${x + P * 0.43} ${wallH * 0.02} Z" fill="${rgb(tone(ws.stone, 0.4, 0.15))}"/><path d="M${x + P * 0.43} ${wallH * 0.02} L${x + P * 0.57} ${wallH * 0.02}" stroke="#fff" stroke-opacity="0.3" stroke-width="1"/>`;
      // The way through darkens with depth, and the arch's inner edge catches the light.
      if (!ws.outdoor) out += `<path d="M${x + P * 0.09} ${wallH} L${x + P * 0.09} ${wallH * 0.28 + 20} Q${x + P / 2} ${wallH * 0.12} ${x + P * 0.91} ${wallH * 0.28 + 20} L${x + P * 0.91} ${wallH} Z" fill="url(#ws-${ws.id}-deep)"/>`;
      out += `<path d="M${x + P * 0.09 + 1.5} ${wallH} L${x + P * 0.09 + 1.5} ${wallH * 0.28 + 20} Q${x + P / 2} ${wallH * 0.12 + 3} ${x + P * 0.91 - 1.5} ${wallH * 0.28 + 20}" stroke="#fff" stroke-opacity="0.16" stroke-width="1.4" fill="none"/>`;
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
      const top = wallH * (1 - frame.v1);
      // Grain down each plank, rivets on the bands, a lit edge on the ring, and the door's frame.
      for (let k = 0; k < DOOR.planks; k++) {
        const px = fx + 4 + (k * (fw - 8)) / DOOR.planks;
        const pw = (fw - 8) / DOOR.planks - 2;
        out += `<path d="M${(px + pw * 0.3).toFixed(1)} ${top + 8} q2 ${wallH * 0.3} -1 ${wallH * 0.6} M${(px + pw * 0.7).toFixed(1)} ${top + 14} q-2 ${wallH * 0.25} 1 ${wallH * 0.5}" stroke="${rgb(ws.woodDark, 0.8)}" stroke-width="0.8" fill="none" opacity="0.6"/><path d="M${px.toFixed(1)} ${top + 4} L${px.toFixed(1)} ${wallH}" stroke="#fff" stroke-opacity="0.12" stroke-width="1"/>`;
      }
      for (const [v0, v1] of DOOR.bands) {
        const by = wallH * (1 - (v0 + v1) / 2);
        out += `<path d="M${fx + 4} ${(wallH * (1 - v1) + 0.6).toFixed(1)} L${fx + fw - 4} ${(wallH * (1 - v1) + 0.6).toFixed(1)}" stroke="#fff" stroke-opacity="0.25" stroke-width="0.8"/>`;
        for (let k = 0; k < 4; k++) out += `<circle cx="${(fx + 10 + (k * (fw - 20)) / 3).toFixed(1)}" cy="${by.toFixed(1)}" r="1.5" fill="${rgb(ws.iron, 1.5)}" stroke="${rgb(ws.iron, 0.5)}" stroke-width="0.5"/>`;
      }
      out += `<path d="M${x + DOOR.ring.u * P - 3.5} ${wallH * (1 - DOOR.ring.v) - 3.5} A5 5 0 0 1 ${x + DOOR.ring.u * P + 2} ${wallH * (1 - DOOR.ring.v) - 4.6}" stroke="#fff" stroke-opacity="0.5" stroke-width="1" fill="none"/>`;
      out += `<rect x="${fx}" y="${top}" width="${fw}" height="${wallH - top}" fill="none" stroke="${rgb(ws.woodDark, 0.55)}" stroke-width="3"/><path d="M${fx - 1.5} ${wallH} L${fx - 1.5} ${top - 1.5} L${fx + fw + 1.5} ${top - 1.5}" stroke="#fff" stroke-opacity="0.18" stroke-width="1" fill="none"/>`;
    } else if (ws.decor) {
      // A torch in its sconce, and a niche.
      out += `<g transform="translate(${x + P * 0.3} ${wallH * 0.42})"><circle r="46" fill="url(#ws-${ws.id}-torch)"/><rect x="-3" y="0" width="6" height="22" rx="2" fill="${rgb(ws.woodDark)}"/><rect x="-7" y="10" width="14" height="4" rx="1" fill="${rgb(ws.iron)}"/><path d="M-6 2 Q-8 -10 0 -20 Q8 -10 6 2 Q0 6 -6 2 Z" fill="#ff9a3a"/><path d="M-3 1 Q-3 -6 0 -11 Q3 -6 3 1 Z" fill="#ffe28a"/></g>`;
      out += `<path d="M${x + P * 0.62} ${wallH * 0.66} L${x + P * 0.62} ${wallH * 0.42} Q${x + P * 0.74} ${wallH * 0.3} ${x + P * 0.86} ${wallH * 0.42} L${x + P * 0.86} ${wallH * 0.66} Z" fill="${rgb(ws.mortar, 0.6)}"/><rect x="${x + P * 0.6}" y="${wallH * 0.66}" width="${P * 0.28}" height="4" fill="${rgb(tone(ws.stone, 0.4, 0.1))}"/><ellipse cx="${x + P * 0.74}" cy="${wallH * 0.62}" rx="6" ry="5.4" fill="#ddd2be"/>`;
    }
  }
  const id = `ws-${ws.id}`;
  out += `<rect y="${wallH - 14}" width="${W}" height="14" fill="url(#${id}-foot)"/><rect y="${wallH}" width="${W}" height="${H - wallH}" fill="url(#${id}-floor)"/><rect width="${W}" height="${H}" fill="url(#${id}-air)"/>`;
  const defs = `<clipPath id="${id}"><rect width="${W}" height="${H}" rx="14"/></clipPath>
<linearGradient id="${id}-foot" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#000" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity="0.35"/></linearGradient>
<linearGradient id="${id}-floor" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#000" stop-opacity="0.4"/><stop offset="0.5" stop-color="#000" stop-opacity="0.08"/><stop offset="1" stop-color="#000" stop-opacity="0.2"/></linearGradient>
<linearGradient id="${id}-deep" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#000" stop-opacity="0.55"/><stop offset="1" stop-color="#000" stop-opacity="0.15"/></linearGradient>
<radialGradient id="${id}-torch"><stop offset="0" stop-color="#ffc06a" stop-opacity="0.5"/><stop offset="0.5" stop-color="#ffb35c" stop-opacity="0.18"/><stop offset="1" stop-color="#ffb35c" stop-opacity="0"/></radialGradient>
<radialGradient id="${id}-air" cx="50%" cy="25%" r="80%"><stop offset="0" stop-color="#fff4dc" stop-opacity="${ws.outdoor ? 0.06 : 0.1}"/><stop offset="0.55" stop-color="#000" stop-opacity="0"/><stop offset="1" stop-color="#0a0812" stop-opacity="0.45"/></radialGradient>`;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${size}" height="${(size * H) / W}" aria-hidden="true"><defs>${defs}</defs><g clip-path="url(#${id})">${out}</g></svg>`;
}

/** One wall look of a wallset, two stretches of wall face on, as the 3D view lays them out. */
export function wallLookSwatch(ws: Wallset, look: WallLook, size = 240): string {
  const W = 240;
  const H = 120;
  const id = `wl-${ws.id}-${look.id}`;
  const wallH = H - 12;
  let out = `<rect width="${W}" height="${H}" fill="${ws.outdoor ? "#8ab4d8" : rgb(ws.mortar)}"/>`;
  for (let i = 0; i < 2; i++) out += blocks(ws, look.layout(hash(`${look.id}${i}`)), i * 120, 0, 120, wallH);
  // Grain over the stone: fine specks, placed the same way each time for a look.
  if (!ws.outdoor) {
    let n = hash(`g${look.id}`) || 1;
    const next = () => ((n = (n * 16807) % 2147483647), n / 2147483647);
    for (let i = 0; i < 70; i++) out += `<circle cx="${(next() * W).toFixed(1)}" cy="${(next() * wallH).toFixed(1)}" r="${(0.4 + next() * 0.6).toFixed(2)}" fill="${i % 3 ? "#000" : "#fff"}" opacity="${(0.08 + next() * 0.1).toFixed(2)}"/>`;
  }
  // A strip of floor along the foot, then the light: a torch's pool on each panel, shade at the top and
  // the wall's foot, and the corner where the two panels meet.
  out += `<rect y="${wallH}" width="${W}" height="${H - wallH}" fill="${rgb(ws.floor)}"/><rect y="${wallH}" width="${W}" height="${H - wallH}" fill="url(#${id}-floor)"/><path d="M0 ${wallH} L${W} ${wallH}" stroke="#fff" stroke-opacity="0.12"/>`;
  out += `<rect width="${W}" height="${wallH}" fill="url(#${id}-light)"/><rect width="${W}" height="${wallH}" fill="url(#${id}-light)" transform="translate(120 0)"/><rect width="${W}" height="${wallH}" fill="url(#${id}-shade)"/>`;
  out += `<rect x="112" width="16" height="${wallH}" fill="url(#${id}-corner)"/><line x1="120" y1="0" x2="120" y2="${wallH}" stroke="rgb(0 0 0 / .4)"/>`;
  const defs = `<defs><clipPath id="${id}-clip"><rect width="${W}" height="${H}" rx="8"/></clipPath>
<radialGradient id="${id}-light" cx="60" cy="${wallH * 0.35}" r="80" gradientUnits="userSpaceOnUse"><stop offset="0" stop-color="#ffd9a0" stop-opacity="${ws.outdoor ? 0.06 : 0.14}"/><stop offset="1" stop-color="#ffd9a0" stop-opacity="0"/></radialGradient>
<linearGradient id="${id}-shade" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#0a0812" stop-opacity="0.35"/><stop offset="0.3" stop-color="#0a0812" stop-opacity="0"/><stop offset="0.8" stop-color="#0a0812" stop-opacity="0"/><stop offset="1" stop-color="#0a0812" stop-opacity="0.35"/></linearGradient>
<linearGradient id="${id}-floor" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#000" stop-opacity="0.45"/><stop offset="1" stop-color="#000" stop-opacity="0.1"/></linearGradient>
<linearGradient id="${id}-corner" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#000" stop-opacity="0"/><stop offset="0.5" stop-color="#000" stop-opacity="0.3"/><stop offset="1" stop-color="#000" stop-opacity="0"/></linearGradient></defs>`;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${size}" height="${(size * H) / W}" aria-hidden="true">${defs}<g clip-path="url(#${id}-clip)">${out}</g><rect x="0.75" y="0.75" width="${W - 1.5}" height="${H - 1.5}" rx="7.5" fill="none" stroke="#fff" stroke-opacity="0.12" stroke-width="1.5"/></svg>`;
}
