// Backdrops: the sky for any hour, the town scene, the combat board's backgrounds, the title
// banner and the compass. Everything here is drawn to a given width and height.
import { type Hex, esc, hash, mix, uid as uniq } from "./paint";

export interface SkyLook {
  top: Hex;
  horizon: Hex;
  orb?: { u: number; v: number; colour: Hex; r: number };
  stars?: boolean;
  /** 0 at midnight to 1 at noon: how lit the land is. */
  day: number;
}

// Key colours through the day: [hour, top, horizon].
const SKY_KEYS: [number, Hex, Hex][] = [
  [0, "#0b1030", "#1d2550"],
  [4, "#0e1438", "#2a2c5c"],
  [6, "#3a4a8a", "#f0a070"],
  [8, "#4a78c0", "#bfd8ef"],
  [12, "#3f7fd0", "#cfe6f7"],
  [16, "#4a78c0", "#d8e2e8"],
  [19, "#3a3a7a", "#f08a5a"],
  [21, "#141a44", "#3a2e5a"],
  [24, "#0b1030", "#1d2550"],
];

/** The sky at an hour of the day (0..23, fractions allowed). */
export function skyAt(hour: number): SkyLook {
  const h = ((hour % 24) + 24) % 24;
  let i = 0;
  while (SKY_KEYS[i + 1]![0] <= h) i++;
  const [h0, t0, z0] = SKY_KEYS[i]!;
  const [h1, t1, z1] = SKY_KEYS[i + 1]!;
  const t = (h - h0) / (h1 - h0);
  const top = mix(t0, t1, t);
  const horizon = mix(z0, z1, t);
  const daytime = h >= 6 && h < 19.5;
  const day = Math.max(0, Math.min(1, Math.sin(((h - 6) / 13.5) * Math.PI)));
  let orb: SkyLook["orb"];
  if (daytime) {
    const p = (h - 6) / 13.5;
    orb = { u: 0.1 + p * 0.8, v: Math.sin(p * Math.PI) * 0.85, colour: h < 8 || h > 17.5 ? "#ffc07a" : "#fff1b8", r: 16 };
  } else {
    const p = (((h + 24 - 19.5) % 24) / 10.5);
    orb = { u: 0.1 + p * 0.8, v: Math.sin(Math.min(1, p) * Math.PI) * 0.7, colour: "#e8ecf8", r: 11 };
  }
  return { top, horizon, orb, stars: !daytime, day: daytime ? 0.35 + day * 0.65 : 0.2 };
}

/** Parse a hex colour into an RGB triple, for the 3D view's fog. */
export function rgbOf(hex: Hex): [number, number, number] {
  const n = parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

/** The sky of an hour, `w` × `h`: its gradient, stars, the sun or moon in a soft halo, clouds and a haze low down. */
export function skyRect(id: string, sky: SkyLook, w: number, h: number): string {
  const halo = sky.orb ? `<radialGradient id="${id}-halo"><stop offset="0" stop-color="${sky.orb.colour}" stop-opacity="0.55"/><stop offset="0.35" stop-color="${sky.orb.colour}" stop-opacity="0.18"/><stop offset="1" stop-color="${sky.orb.colour}" stop-opacity="0"/></radialGradient>` : "";
  let out = `<defs><linearGradient id="${id}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${sky.top}"/><stop offset="1" stop-color="${sky.horizon}"/></linearGradient><linearGradient id="${id}-haze" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${sky.horizon}" stop-opacity="0"/><stop offset="1" stop-color="${mix(sky.horizon, "#ffffff", 0.25)}" stop-opacity="0.45"/></linearGradient>${halo}</defs><rect width="${w}" height="${h}" fill="url(#${id})"/>`;
  if (sky.stars) {
    let n = 4242;
    for (let i = 0; i < 70; i++) {
      n = (n * 16807) % 2147483647;
      const x = n % w;
      n = (n * 16807) % 2147483647;
      const y = n % Math.round(h * 0.55);
      out += `<circle cx="${x}" cy="${y}" r="${i % 9 ? 0.9 : 1.6}" fill="#fff" opacity="${0.35 + (i % 5) / 8}"/>`;
    }
  }
  if (sky.orb) {
    const x = sky.orb.u * w;
    const y = (1 - sky.orb.v) * h * 0.6;
    const r = sky.orb.r;
    out += `<circle cx="${x}" cy="${y}" r="${r * 6}" fill="url(#${id}-halo)"/>`;
    if (sky.stars) {
      // The moon: lit toward the sun's side, with a few seas on its face.
      out += `<circle cx="${x}" cy="${y}" r="${r * 1.5}" fill="${sky.orb.colour}"/><circle cx="${x + r * 0.35}" cy="${y - r * 0.2}" r="${r * 1.4}" fill="#fff" opacity="0.35"/><circle cx="${x - r * 0.5}" cy="${y + r * 0.3}" r="${r * 0.42}" fill="#b8bfd4" opacity="0.6"/><circle cx="${x + r * 0.3}" cy="${y + r * 0.55}" r="${r * 0.28}" fill="#b8bfd4" opacity="0.5"/><circle cx="${x + r * 0.1}" cy="${y - r * 0.6}" r="${r * 0.22}" fill="#b8bfd4" opacity="0.45"/>`;
    } else {
      // The sun: a bright disc with a white-hot middle.
      out += `<circle cx="${x}" cy="${y}" r="${r * 1.9}" fill="${sky.orb.colour}" opacity="0.5"/><circle cx="${x}" cy="${y}" r="${r * 1.35}" fill="${sky.orb.colour}"/><circle cx="${x}" cy="${y}" r="${r * 0.8}" fill="#fffdf0" opacity="0.8"/>`;
    }
  }
  // Clouds drifting low: bright by day, faint by night, warm at either end of it.
  const cloud = sky.stars ? mix(sky.top, "#ffffff", 0.12) : mix(sky.horizon, "#ffffff", 0.6);
  let n = 777;
  for (let i = 0; i < 5; i++) {
    n = (n * 16807) % 2147483647;
    const cx = ((n % 1000) / 1000) * w;
    n = (n * 16807) % 2147483647;
    const cy = h * (0.12 + ((n % 1000) / 1000) * 0.3);
    const s = (w / 640) * (0.7 + (i % 3) * 0.25);
    out += `<g opacity="${sky.stars ? 0.35 : 0.7}"><ellipse cx="${cx}" cy="${cy}" rx="${46 * s}" ry="${9 * s}" fill="${cloud}"/><ellipse cx="${cx - 14 * s}" cy="${cy - 6 * s}" rx="${20 * s}" ry="${10 * s}" fill="${cloud}"/><ellipse cx="${cx + 12 * s}" cy="${cy - 8 * s}" rx="${16 * s}" ry="${9 * s}" fill="${cloud}"/><ellipse cx="${cx}" cy="${cy + 4 * s}" rx="${44 * s}" ry="${4 * s}" fill="#000" opacity="0.08"/></g>`;
  }
  out += `<rect y="${h * 0.35}" width="${w}" height="${h * 0.65}" fill="url(#${id}-haze)"/>`;
  return out;
}

/** The town: rooftops against the sky of the hour, lit windows at night, and the town's name. */
export function townScene(name: string, hour: number, w = 640, h = 400): string {
  const sky = skyAt(hour);
  const night = !!sky.stars;
  const dim = (c: Hex) => mix("#0b0a14", c, 0.25 + sky.day * 0.75);
  const far = dim("#4a4870");
  const wall = dim("#d8c8a4");
  const timber = dim("#5a3a26");
  const roof = dim("#9a4a3a");
  const roof2 = dim("#6a5a8a");
  const ground = dim("#7a7468");
  const win = night ? "#ffd27a" : dim("#3a4a6a");
  let out = skyRect(uniq("town-sky"), sky, w, h);
  // Hills and a far line of roofs and a keep.
  out += `<path d="M0 ${h * 0.62} Q${w * 0.2} ${h * 0.5} ${w * 0.45} ${h * 0.58} Q${w * 0.7} ${h * 0.48} ${w} ${h * 0.56} L${w} ${h} L0 ${h} Z" fill="${dim("#3e5a4a")}"/>`;
  out += `<path d="M${w * 0.62} ${h * 0.6} L${w * 0.62} ${h * 0.36} L${w * 0.6} ${h * 0.36} L${w * 0.6} ${h * 0.32} L${w * 0.63} ${h * 0.32} L${w * 0.63} ${h * 0.34} L${w * 0.65} ${h * 0.34} L${w * 0.65} ${h * 0.32} L${w * 0.68} ${h * 0.32} L${w * 0.68} ${h * 0.36} L${w * 0.66} ${h * 0.36} L${w * 0.66} ${h * 0.6} Z" fill="${far}"/>`;
  out += `<path d="M${w * 0.645} ${h * 0.32} L${w * 0.645} ${h * 0.25}" stroke="${far}" stroke-width="2"/><path d="M${w * 0.645} ${h * 0.25} L${w * 0.675} ${h * 0.265} L${w * 0.645} ${h * 0.28} Z" fill="#c84a4a"/>`;
  // A nearer ridge with a fringe of trees.
  out += `<path d="M0 ${h * 0.7} Q${w * 0.3} ${h * 0.6} ${w * 0.55} ${h * 0.66} Q${w * 0.8} ${h * 0.6} ${w} ${h * 0.66} L${w} ${h} L0 ${h} Z" fill="${dim("#2e4a3a")}"/>`;
  for (let i = 0; i < 24; i++) {
    const tx = (i / 24) * w + (hash(`t${i}`) % 20);
    const ty = h * (0.66 + Math.sin(i) * 0.02);
    out += `<ellipse cx="${tx}" cy="${ty}" rx="${10 + (i % 3) * 3}" ry="${14 + (i % 4) * 3}" fill="${dim(i % 2 ? "#2a4430" : "#33503a")}"/>`;
  }
  // Houses along the street: gable ends with half-timbering.
  const houses = [
    [0.0, 0.2, 0.42],
    [0.17, 0.16, 0.5],
    [0.31, 0.2, 0.4],
    [0.5, 0.15, 0.47],
    [0.64, 0.19, 0.38],
    [0.81, 0.2, 0.46],
  ];
  const baseY = h * 0.76;
  for (const [i, [x0, hw, top]] of houses.entries()) {
    const x = x0! * w;
    const width = hw! * w;
    const eaves = top! * h + h * 0.1;
    const peak = top! * h;
    const r = i % 2 ? roof : roof2;
    out += `<rect x="${x}" y="${eaves}" width="${width}" height="${baseY - eaves}" fill="${wall}"/>`;
    out += `<path d="M${x} ${eaves} L${x + width} ${eaves} M${x} ${(eaves + baseY) / 2} L${x + width} ${(eaves + baseY) / 2} M${x + 2} ${eaves} L${x + 2} ${baseY} M${x + width - 2} ${eaves} L${x + width - 2} ${baseY} M${x + width / 2} ${eaves} L${x + width / 2} ${baseY}" stroke="${timber}" stroke-width="4"/>`;
    // The wall darkens toward one side and lies in the eaves' shadow; the house sits in its own shadow.
    out += `<rect x="${x + width * 0.55}" y="${eaves}" width="${width * 0.45}" height="${baseY - eaves}" fill="#000" opacity="0.12"/><rect x="${x}" y="${eaves}" width="${width}" height="${(baseY - eaves) * 0.12}" fill="#000" opacity="0.22"/><rect x="${x - 4}" y="${baseY - 4}" width="${width + 8}" height="8" rx="4" fill="#000" opacity="0.22"/>`;
    out += `<path d="M${x - 6} ${eaves + 2} L${x + width / 2} ${peak} L${x + width + 6} ${eaves + 2} Z" fill="${r}" stroke="${mix(r, "#000", 0.3)}" stroke-width="2" stroke-linejoin="round"/>`;
    // Courses of tiles across the roof, its shaded slope, and a lit ridge.
    const rows = 4;
    for (let k = 1; k < rows; k++) {
      const t = k / rows;
      out += `<path d="M${x + width / 2 - (width / 2 + 6) * t} ${peak + (eaves + 2 - peak) * t} L${x + width / 2 + (width / 2 + 6) * t} ${peak + (eaves + 2 - peak) * t}" stroke="${mix(r, "#000", 0.35)}" stroke-width="1.4" stroke-dasharray="7 2"/>`;
    }
    out += `<path d="M${x + width / 2} ${peak} L${x + width + 6} ${eaves + 2} L${x + width / 2} ${eaves + 2} Z" fill="#000" opacity="0.16"/><path d="M${x - 4} ${eaves + 1} L${x + width / 2} ${peak + 1}" stroke="#fff" stroke-width="1.6" opacity="${(0.1 + sky.day * 0.2).toFixed(2)}" stroke-linecap="round"/>`;
    if (hash(`${name}${i}`) % 2) {
      // A chimney, smoking.
      const cx = x + width * 0.7;
      out += `<rect x="${cx}" y="${peak + 6}" width="9" height="22" fill="${dim("#6a5a52")}"/><rect x="${cx - 1.5}" y="${peak + 4}" width="12" height="4" fill="${dim("#5a4a44")}"/><rect x="${cx + 5}" y="${peak + 8}" width="4" height="20" fill="#000" opacity="0.18"/>`;
      out += [0, 1, 2].map((k) => `<circle cx="${cx + 5 + k * 6}" cy="${peak - 2 - k * 9}" r="${5 + k * 2.5}" fill="${night ? "#8a8aa0" : "#ffffff"}" opacity="${((night ? 0.12 : 0.28) - k * 0.06).toFixed(2)}"/>`).join("");
    }
    // Windows and a door.
    const wy = eaves + (baseY - eaves) * 0.14;
    for (const wx of [x + width * 0.14, x + width * 0.62]) out += `<rect x="${wx}" y="${wy}" width="${width * 0.22}" height="${(baseY - eaves) * 0.22}" rx="3" fill="${win}" stroke="${timber}" stroke-width="2"/>${night ? `<rect x="${wx - 6}" y="${wy - 6}" width="${width * 0.22 + 12}" height="${(baseY - eaves) * 0.22 + 12}" rx="8" fill="#ffd27a" opacity="0.12"/>` : ""}`;
    out += `<path d="M${x + width * 0.36} ${baseY} L${x + width * 0.36} ${baseY - (baseY - eaves) * 0.36} Q${x + width * 0.5} ${baseY - (baseY - eaves) * 0.48} ${x + width * 0.64} ${baseY - (baseY - eaves) * 0.36} L${x + width * 0.64} ${baseY} Z" fill="${timber}"/>`;
  }
  // A sign over the inn, the street and a well.
  out += `<path d="M${w * 0.31 + 10} ${h * 0.56} L${w * 0.31 - 26} ${h * 0.56}" stroke="${timber}" stroke-width="3"/><rect x="${w * 0.31 - 30}" y="${h * 0.565}" width="30" height="20" rx="4" fill="${dim("#c89a3a")}" stroke="${timber}" stroke-width="2"/><path d="M${w * 0.31 - 22} ${h * 0.6} q7 -10 14 0" stroke="${timber}" stroke-width="2" fill="none"/>`;
  out += `<path d="M0 ${baseY} L${w} ${baseY} L${w} ${h} L0 ${h} Z" fill="${ground}"/>`;
  for (let row = 0; row < 4; row++)
    for (let i = 0; i < 16; i++) {
      const cx = (i + (row % 2) * 0.5) * (w / 15);
      const cy = baseY + 12 + row * 18;
      out += `<ellipse cx="${cx}" cy="${cy}" rx="${16 + row * 2}" ry="${5 + row}" fill="${mix(ground, "#000", 0.16)}" opacity="0.6"/>`;
    }
  out += `<g transform="translate(${w * 0.5} ${baseY + 20})"><ellipse cx="0" cy="20" rx="40" ry="8" fill="#000" opacity="0.25"/><rect x="-32" y="-10" width="64" height="30" rx="6" fill="${dim("#8a8478")}" stroke="${dim("#4a463e")}" stroke-width="2"/><path d="M-30 -2 L30 -2" stroke="${dim("#4a463e")}" stroke-width="2"/><path d="M-26 -10 L-26 -52 M26 -10 L26 -52" stroke="${timber}" stroke-width="5"/><path d="M-36 -48 L0 -66 L36 -48 Z" fill="${roof}"/><path d="M0 -52 L0 -26" stroke="${dim("#c8a46a")}" stroke-width="1.5"/><rect x="-6" y="-28" width="12" height="10" rx="2" fill="${timber}"/></g>`;
  if (night) out += `<rect width="${w}" height="${h}" fill="#0b1030" opacity="0.18"/>`;
  out += `<rect x="${w / 2 - 150}" y="${h - 62}" width="300" height="44" rx="22" fill="#0b0a14" opacity="0.72"/><text x="${w / 2}" y="${h - 33}" class="town-label">${esc(name)}</text>`;
  return out;
}

/** The compass for the viewport header: a rose whose needle points the way the party faces. */
export function compass(facing: string, size = 44): string {
  const angle = { north: 0, east: 90, south: 180, west: 270 }[facing] ?? 0;
  const letters = ["N", "E", "S", "W"]
    .map((l, i) => {
      const a = ((i * 90 - angle) * Math.PI) / 180;
      const x = 32 + Math.sin(a) * 22;
      const y = 32 - Math.cos(a) * 22 + 4;
      return `<text x="${x.toFixed(1)}" y="${y.toFixed(1)}" text-anchor="middle" font-size="11" font-weight="800" fill="${l === "N" ? "#ffb35c" : "#bdb6d6"}">${l}</text>`;
    })
    .join("");
  const id = uniq("cp");
  // Ticks round the dial, turning with the letters: long at the quarters, short between.
  const ticks = Array.from({ length: 16 }, (_, i) => {
    const a = ((i * 22.5 - angle) * Math.PI) / 180;
    const [r0, r1] = i % 4 ? [27, 28.6] : i % 2 ? [26, 28.6] : [25.5, 28.6];
    if (i % 4 === 0) return "";
    return `<path d="M${(32 + Math.sin(a) * r0).toFixed(1)} ${(32 - Math.cos(a) * r0).toFixed(1)} L${(32 + Math.sin(a) * r1).toFixed(1)} ${(32 - Math.cos(a) * r1).toFixed(1)}" stroke="#6a6488" stroke-width="${i % 2 ? 0.8 : 1.2}"/>`;
  }).join("");
  const defs = `<defs><radialGradient id="${id}-face" cx="45%" cy="40%" r="65%"><stop offset="0" stop-color="#2a2640"/><stop offset="1" stop-color="#141220"/></radialGradient><linearGradient id="${id}-rim" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#8a82b0"/><stop offset="0.5" stop-color="#4a4368"/><stop offset="1" stop-color="#2a2640"/></linearGradient></defs>`;
  // The needle: each half split into a lit and a shaded side, a jewel at its pivot, and a glint on the glass.
  const needle = `<path d="M32 11 L37 32 L32 29 Z" fill="#ffc77a"/><path d="M32 11 L27 32 L32 29 Z" fill="#e0893a"/><path d="M32 53 L37 32 L32 35 Z" fill="#6a6488"/><path d="M32 53 L27 32 L32 35 Z" fill="#4a4468"/><circle cx="32" cy="32" r="3.4" fill="#c9a14a" stroke="#5a3e14" stroke-width="0.6"/><circle cx="31.2" cy="31.2" r="1.2" fill="#fff6d8"/>`;
  return `<svg class="compass" viewBox="0 0 64 64" width="${size}" height="${size}" role="img" aria-label="Facing ${esc(facing)}">${defs}<circle cx="32" cy="33.5" r="30" fill="#000" opacity="0.3"/><circle cx="32" cy="32" r="30" fill="url(#${id}-face)" stroke="url(#${id}-rim)" stroke-width="3"/><circle cx="32" cy="32" r="28" fill="none" stroke="#000" stroke-opacity="0.4" stroke-width="1"/><circle cx="32" cy="32" r="14" fill="none" stroke="#3e3858" stroke-width="1"/>${ticks}${letters}${needle}<path d="M12 22 A22 22 0 0 1 30 9" stroke="#fff" stroke-opacity="0.22" stroke-width="2.2" fill="none" stroke-linecap="round"/></svg>`;
}

/** The title screen's banner: a torchlit dungeon arch with the name across it. */
export function titleBanner(title = "BX", subtitle = "", w = 720, h = 260): string {
  const fl = uniq("tb-flame");
  const door = uniq("tb-door");
  const clip = uniq("tb-clip");
  let stones = "";
  let n = 9001;
  for (let row = 0; row < 7; row++)
    for (let col = -1; col < 14; col++) {
      n = (n * 16807) % 2147483647;
      const x = col * 60 + (row % 2 ? 30 : 0);
      const y = row * 40;
      stones += `<rect x="${x + 2}" y="${y + 2}" width="56" height="36" rx="6" fill="hsl(250 12% ${16 + (n % 8)}%)"/><path d="M${x + 6} ${y + 3.5} L${x + 54} ${y + 3.5}" stroke="#fff" stroke-opacity="0.1" stroke-width="1.4" stroke-linecap="round"/><path d="M${x + 6} ${y + 37} L${x + 54} ${y + 37}" stroke="#000" stroke-opacity="0.35" stroke-width="2" stroke-linecap="round"/>`;
      if (n % 7 === 0) stones += `<path d="M${x + 14 + (n % 20)} ${y + 8} l5 9 l-3 6 l6 8" stroke="#0b0a14" stroke-opacity="0.45" stroke-width="1" fill="none"/>`;
    }
  const torch = (x: number) => `<g transform="translate(${x} 110)"><circle r="70" fill="url(#${fl})"/><rect x="-4" y="6" width="8" height="40" rx="3" fill="#5a3a26"/><rect x="-12" y="20" width="24" height="6" rx="2" fill="#5a5478"/><path d="M-9 8 Q-12 -14 0 -30 Q12 -14 9 8 Q0 14 -9 8 Z" fill="#ff9a3a"><animate attributeName="d" dur="0.9s" repeatCount="indefinite" values="M-9 8 Q-12 -14 0 -30 Q12 -14 9 8 Q0 14 -9 8 Z;M-9 8 Q-10 -12 3 -26 Q12 -12 9 8 Q0 14 -9 8 Z;M-9 8 Q-12 -14 0 -30 Q12 -14 9 8 Q0 14 -9 8 Z"/></path><path d="M-4 6 Q-4 -6 1 -14 Q5 -4 4 6 Z" fill="#ffe28a"/></g>`;
  return `<svg class="title-banner" viewBox="0 0 ${w} ${h}" role="img" aria-label="${esc(title)}"><defs><radialGradient id="${fl}"><stop offset="0" stop-color="#ffb35c" stop-opacity="0.5"/><stop offset="1" stop-color="#ffb35c" stop-opacity="0"/></radialGradient><radialGradient id="${door}" cx="50%" cy="85%" r="70%"><stop offset="0" stop-color="#3a2e5a"/><stop offset="1" stop-color="#0b0a14"/></radialGradient><clipPath id="${clip}"><rect width="${w}" height="${h}" rx="22"/></clipPath><linearGradient id="${clip}-gold" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff0b8"/><stop offset="0.45" stop-color="#ffd27a"/><stop offset="0.55" stop-color="#e0a040"/><stop offset="1" stop-color="#ffc86a"/></linearGradient><radialGradient id="${clip}-vig" cx="50%" cy="45%" r="75%"><stop offset="0.5" stop-color="#000" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity="0.55"/></radialGradient></defs><g clip-path="url(#${clip})"><rect width="${w}" height="${h}" fill="#14121f"/>${stones}<path d="M${w / 2 - 120} ${h} L${w / 2 - 120} 120 Q${w / 2 - 120} 30 ${w / 2} 30 Q${w / 2 + 120} 30 ${w / 2 + 120} 120 L${w / 2 + 120} ${h} Z" fill="url(#${door})" stroke="#5a5478" stroke-width="10"/>${Array.from({ length: 9 }, (_, i) => {
    // Voussoirs round the arch, each with a lit outer edge.
    const a0 = Math.PI + (i / 9) * Math.PI;
    const a1 = Math.PI + ((i + 1) / 9) * Math.PI;
    const p = (a: number, r: number) => `${(w / 2 + Math.cos(a) * r).toFixed(1)} ${(120 + Math.sin(a) * r * 0.75).toFixed(1)}`;
    return `<path d="M${p(a0 + 0.02, 124)} L${p(a0 + 0.02, 146)} L${p(a1 - 0.02, 146)} L${p(a1 - 0.02, 124)} Z" fill="hsl(250 12% ${24 + (i % 3) * 3}%)" stroke="#0b0a14" stroke-opacity="0.5" stroke-width="1.5"/><path d="M${p(a0 + 0.04, 145)} L${p(a1 - 0.04, 145)}" stroke="#fff" stroke-opacity="0.14" stroke-width="1.5"/>`;
  }).join("")}<path d="M${w / 2 - 14} 26 L${w / 2 + 14} 26 L${w / 2 + 10} 50 L${w / 2 - 10} 50 Z" fill="#6a6488"/><path d="M${w / 2 - 14} 26 L${w / 2 + 14} 26" stroke="#fff" stroke-opacity="0.3" stroke-width="1.5"/><path d="M${w / 2 + 14} 26 L${w / 2 + 10} 50 L${w / 2} 50 L${w / 2} 26 Z" fill="#000" opacity="0.2"/>${[0, 1, 2].map((k) => `<rect x="${w / 2 - 130 - k * 14}" y="${h - 22 + k * 8}" width="${260 + k * 28}" height="8" fill="hsl(250 12% ${22 - k * 3}%)"/><rect x="${w / 2 - 130 - k * 14}" y="${h - 22 + k * 8}" width="${260 + k * 28}" height="1.5" fill="#fff" opacity="0.1"/>`).join("")}${torch(w / 2 - 190)}${torch(w / 2 + 190)}<rect width="${w}" height="${h}" fill="url(#${clip}-vig)"/><text x="${w / 2}" y="${h / 2 + 40}" text-anchor="middle" class="title-text" font-size="96" fill="#000" opacity="0.45">${esc(title)}</text><text x="${w / 2}" y="${h / 2 + 34}" text-anchor="middle" class="title-text" font-size="96" fill="url(#${clip}-gold)" stroke="#3a1e0a" stroke-width="3" style="paint-order:stroke">${esc(title)}</text>${subtitle ? `<text x="${w / 2}" y="${h / 2 + 76}" text-anchor="middle" class="title-sub" font-size="20" fill="#ece8da">${esc(subtitle)}</text>` : ""}</g><rect x="1.5" y="1.5" width="${w - 3}" height="${h - 3}" rx="21" fill="none" stroke="#4a4368" stroke-width="3"/></svg>`;
}
