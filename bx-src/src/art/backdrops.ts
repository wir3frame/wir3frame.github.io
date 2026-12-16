import { dungeonBanner } from "./dungeon-banner";
import { district, isPlace } from "./expedition-towns";
import { landscape } from "./landscape";
// Backdrops: the sky for any hour, the town scene, the combat board's backgrounds, the title
// banner and the compass. Everything here is drawn to a given width and height.
import { type Hex, esc, mix, uid as uniq } from "./paint";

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
    orb = {
      u: 0.1 + p * 0.8,
      v: Math.sin(p * Math.PI) * 0.85,
      colour: h < 8 || h > 17.5 ? "#ffc07a" : "#fff1b8",
      r: 16,
    };
  } else {
    const p = ((h + 24 - 19.5) % 24) / 10.5;
    orb = {
      u: 0.1 + p * 0.8,
      v: Math.sin(Math.min(1, p) * Math.PI) * 0.7,
      colour: "#e8ecf8",
      r: 11,
    };
  }
  return {
    top,
    horizon,
    orb,
    stars: !daytime,
    day: daytime ? 0.35 + day * 0.65 : 0.2,
  };
}

/** Parse a hex colour into an RGB triple, for the 3D view's fog. */
export function rgbOf(hex: Hex): [number, number, number] {
  const n = parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

/** The sky of an hour, `w` × `h`: its gradient, stars, the sun or moon in a soft halo, clouds and a haze low down. */
export function skyRect(id: string, sky: SkyLook, w: number, h: number): string {
  const halo = sky.orb
    ? `<radialGradient id="${id}-halo"><stop offset="0" stop-color="${sky.orb.colour}" stop-opacity="0.55"/><stop offset="0.35" stop-color="${sky.orb.colour}" stop-opacity="0.18"/><stop offset="1" stop-color="${sky.orb.colour}" stop-opacity="0"/></radialGradient>`
    : "";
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

/** The town: rooftops against the sky of the hour, with the Wardring reflecting quest progress. */
export function townScene(name: string, hour: number, w = 640, h = 400, stones: readonly boolean[] = []): string {
  if (isPlace(name)) {
    const sky = skyAt(hour);
    return `<svg width="${w}" height="${h}" viewBox="0 0 640 400" preserveAspectRatio="xMidYMid slice" overflow="hidden">${skyRect(uniq("town"), sky, 640, 280)}${district(name, sky.day)}</svg>`;
  }
  return `<svg width="${w}" height="${h}" viewBox="0 0 900 480" preserveAspectRatio="xMidYMid slice" overflow="hidden">${landscape(name, skyAt(hour), stones)}</svg>`;
}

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

/** A gilt seal beside the torchlit dungeon entrance. */
export function titleBanner(title = "BX", subtitle = "", w = 720, h = 260): string {
  const id = uniq("seal");
  const ticks = Array.from(
    { length: 32 },
    (_, i) => `<path transform="rotate(${i * 11.25} 143 128)" d="M143 22l3 5 -3 5 -3 -5Z" fill="#dfbb78" opacity="${i % 4 ? 0.45 : 1}"/>`,
  ).join("");
  return `<svg class="title-banner" viewBox="0 0 720 260" width="${w}" height="${h}" role="img" aria-label="${esc(title)}">
    <defs><linearGradient id="${id}" x2="0" y2="1"><stop stop-color="#ffedb6"/><stop offset="1" stop-color="#b68042"/></linearGradient></defs>
    ${dungeonBanner(id)}
    <path d="M0 0H257L288 32V228L257 260H0Z" fill="#101921" fill-opacity=".96" stroke="#bc9259"/>
    <g fill="none" stroke="#927142"><circle cx="143" cy="128" r="96"/><circle cx="143" cy="128" r="106"/></g>${ticks}
    <text x="143" y="162" text-anchor="middle" class="title-text" font-size="95" fill="url(#${id})">${esc(title)}</text>
    <text x="143" y="192" text-anchor="middle" fill="#efd698" font-size="15">${esc(subtitle)}</text>
    <rect x="2" y="2" width="716" height="256" fill="none" stroke="#bb975f"/></svg>`;
}
