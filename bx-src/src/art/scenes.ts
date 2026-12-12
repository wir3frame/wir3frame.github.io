// Event scenes (PLAN §2.6): framed pictures a module's events and areas can show, for the places
// an adventure of dungeon levels 1 to 6 keeps returning to: a tavern, a shrine, a dungeon's gate, a
// hoard, a dark altar and so on. Each is drawn in a 160 × 120 box and framed like a smallpic.
import { type Hex, esc, frameFinish, hash, radial, svg, uid as uniq } from "./paint";

interface Scene {
  name: string;
  /** What the picture shows, for the editor's list. */
  about: string;
  draw: (u: string) => { defs: string; body: string };
  /** The scene's main light: where it is, its colour and what drifts in it. */
  light?: { x: number; y: number; c: Hex; motes: "embers" | "dust" | "sparks" };
}

/** A vertical (or, with `across`, horizontal) linear gradient. */
function lin(id: string, stops: [number, Hex, number?][], across = false): string {
  return `<linearGradient id="${id}" x1="0" y1="0" x2="${across ? 1 : 0}" y2="${across ? 0 : 1}">${stops.map(([o, c, op]) => `<stop offset="${o}" stop-color="${c}"${op === undefined ? "" : ` stop-opacity="${op}"`}/>`).join("")}</linearGradient>`;
}

/** A soft glow, for radial(…) gradients that fade out at the edge. */
const glow = (id: string, c: Hex, o = 0.55) => radial(id, c, c, o, 0);

/** A flame at (x, y) (its base), `s` times the usual size. */
function flame(x: number, y: number, s = 1): string {
  const p = (dx: number, dy: number) => `${(x + dx * s).toFixed(1)} ${(y + dy * s).toFixed(1)}`;
  return `<path d="M${p(-5, 0)} Q${p(-7, -8)} ${p(0, -16)} Q${p(1, -9)} ${p(4, -11)} Q${p(7, -5)} ${p(5, 0)} Z" fill="#ff8a3a"/><path d="M${p(-2.6, 0)} Q${p(-3, -5)} ${p(0, -9)} Q${p(2.6, -5)} ${p(2.6, 0)} Z" fill="#ffe28a"/>`;
}

/** A pseudo-random sequence for a scene, so its stars and books stay put. */
function seq(seed: string): () => number {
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
function blocks(x0: number, y0: number, x1: number, y1: number, c: Hex, rowH = 12, seed = "b"): string {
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
        out += `<rect x="${l}" y="${t}" width="${w2}" height="${h.toFixed(1)}" rx="1.4" fill="${c}" opacity="${(0.75 + r() * 0.25).toFixed(2)}"/>`;
        out += `<path d="M${(a + 2).toFixed(1)} ${(y + 1.4).toFixed(1)} L${(b - 2).toFixed(1)} ${(y + 1.4).toFixed(1)}" stroke="#fff" stroke-width="0.6" opacity="0.13"/><path d="M${(a + 1.6).toFixed(1)} ${(y + h + 0.3).toFixed(1)} L${(b - 1.6).toFixed(1)} ${(y + h + 0.3).toFixed(1)}" stroke="#000" stroke-width="0.8" opacity="0.28"/>`;
      }
      x += w;
    }
  }
  return out;
}

export const SCENES: Record<string, Scene> = {
  tavern: {
    name: "Tavern",
    about: "A warm common room: the bar, a lantern and a fire",
    light: { x: 132, y: 80, c: "#ffb35c", motes: "embers" },
    draw: (u) => ({
      defs: lin(`${u}-wall`, [[0, "#5a3a22"], [1, "#2e1d12"]]) + glow(`${u}-lamp`, "#ffb35c", 0.5) + glow(`${u}-fire`, "#ff8a3a", 0.6),
      body: `<rect width="160" height="120" fill="url(#${u}-wall)"/>${Array.from({ length: 10 }, (_, i) => `<path d="M${i * 16 + 8} 10 L${i * 16 + 8} 92" stroke="#24160c" stroke-width="1.2" opacity="0.6"/>`).join("")}
<rect width="160" height="10" fill="#2a1a0e"/><rect y="9" width="160" height="3" fill="#3a2414"/>
<rect y="92" width="160" height="28" fill="#3a2616"/>${[98, 106, 114].map((y) => `<path d="M0 ${y} L160 ${y}" stroke="#24160c" stroke-width="0.8"/>`).join("")}
<path d="M110 92 L110 46 L154 46 L154 92 Z" fill="#6a625a"/>${blocks(110, 46, 154, 92, "#7a7268", 9, "tav")}<path d="M116 92 L116 66 Q132 54 148 66 L148 92 Z" fill="#160e0a"/><rect x="106" y="42" width="52" height="5" rx="1.5" fill="#4a3020"/>
<circle cx="132" cy="80" r="44" fill="url(#${u}-fire)"/><path d="M120 91 L144 86 M122 86 L142 91" stroke="#4a2a14" stroke-width="3.2" stroke-linecap="round"/>${flame(128, 89, 1.1)}${flame(136, 89, 0.9)}
<path d="M8 40 L92 40" stroke="#24160c" stroke-width="2.4"/>${[[14, "#3a6a3a"], [22, "#8a2a2a"], [30, "#3a4a8a"], [44, "#6a5a2a"], [52, "#3a6a3a"], [70, "#8a2a2a"], [80, "#5a3a6a"]].map(([x, c]) => `<path d="M${x} 39 L${x} 31 Q${x} 29 ${(x as number) + 1.5} 28 L${(x as number) + 1.5} 25 L${(x as number) + 3.5} 25 L${(x as number) + 3.5} 28 Q${(x as number) + 5} 29 ${(x as number) + 5} 31 L${(x as number) + 5} 39 Z" fill="${c}"/>`).join("")}
<rect x="8" y="70" width="88" height="22" fill="#6a4228"/><rect x="5" y="65" width="94" height="6" rx="2" fill="#8a5a32"/>${[24, 48, 72].map((x) => `<rect x="${x - 9}" y="74" width="18" height="14" rx="1.5" fill="none" stroke="#4a2a16" stroke-width="1.2"/>`).join("")}
${[20, 34, 70].map((x) => `<rect x="${x}" y="56" width="8" height="9" rx="1.2" fill="#b08850" stroke="#5a3a1a" stroke-width="0.8"/><path d="M${x + 8} 58 q3.5 2 0 5" fill="none" stroke="#5a3a1a" stroke-width="1"/><ellipse cx="${x + 4}" cy="56" rx="4.6" ry="1.8" fill="#f4eedc"/>`).join("")}
<circle cx="60" cy="26" r="32" fill="url(#${u}-lamp)"/><path d="M60 10 L60 18" stroke="#2a1a0e" stroke-width="1"/><path d="M55 18 L65 18 L63 30 L57 30 Z" fill="#ffd28a" stroke="#4a3020" stroke-width="1.2"/><path d="M54 18 L66 18" stroke="#4a3020" stroke-width="1.6"/>`,
    }),
  },
  shrine: {
    name: "Shrine",
    about: "A saint's statue in a niche, candles on the altar",
    light: { x: 80, y: 48, c: "#ffe08a", motes: "dust" },
    draw: (u) => ({
      defs: lin(`${u}-bg`, [[0, "#2a2640"], [1, "#14121f"]]) + glow(`${u}-holy`, "#ffe08a", 0.5) + glow(`${u}-candle`, "#ffd28a", 0.5),
      body: `<rect width="160" height="120" fill="url(#${u}-bg)"/>${blocks(0, 0, 160, 96, "#3a3650", 13, "shr")}
<circle cx="80" cy="48" r="46" fill="url(#${u}-holy)"/><path d="M54 90 L54 40 Q80 8 106 40 L106 90 Z" fill="#1e1a2e" stroke="#5a5670" stroke-width="2"/>
<circle cx="80" cy="33" r="10" fill="none" stroke="#ffe08a" stroke-width="1.8"/><circle cx="80" cy="34" r="6" fill="#d8d0b8"/><path d="M68 86 Q70 52 80 42 Q90 52 92 86 Z" fill="#c8c0a8"/><path d="M80 46 L80 84 M74 60 Q80 64 86 60" stroke="#9a927e" stroke-width="1" fill="none"/>
<rect x="38" y="84" width="84" height="5" rx="1.5" fill="#6a667e"/><rect x="42" y="88" width="76" height="9" fill="#4e4a64"/><rect y="96" width="160" height="24" fill="#262236"/>
${[48, 58, 102, 112].map((x) => `<circle cx="${x + 1.2}" cy="74" r="12" fill="url(#${u}-candle)"/><rect x="${x}" y="${x % 2 ? 76 : 78}" width="2.4" height="${x % 2 ? 8 : 6}" fill="#f0e8d0"/>${flame(x + 1.2, x % 2 ? 76 : 78, 0.4)}`).join("")}`,
    }),
  },
  dungeon_gate: {
    name: "Dungeon gate",
    about: "A stone doorway into a hillside at dusk, torches burning",
    light: { x: 80, y: 70, c: "#ffb35c", motes: "embers" },
    draw: (u) => {
      const r = seq("gate");
      return {
        defs: lin(`${u}-sky`, [[0, "#232452"], [0.7, "#a05a6a"], [1, "#f08a5a"]]) + lin(`${u}-hill`, [[0, "#3a4a2e"], [1, "#161e12"]]) + glow(`${u}-torch`, "#ffb35c", 0.6),
        body: `<rect width="160" height="120" fill="url(#${u}-sky)"/>${Array.from({ length: 14 }, () => `<circle cx="${(r() * 160).toFixed(1)}" cy="${(r() * 30).toFixed(1)}" r="${(0.4 + r() * 0.6).toFixed(1)}" fill="#fff" opacity="${(0.4 + r() * 0.5).toFixed(2)}"/>`).join("")}
<path d="M0 60 Q30 44 60 52 Q90 40 120 50 Q140 44 160 50 L160 70 L0 70 Z" fill="#2a2a40"/><path d="M0 120 L0 62 Q40 30 90 34 Q140 38 160 58 L160 120 Z" fill="url(#${u}-hill)"/>
<path d="M60 102 L60 64 Q80 42 100 64 L100 102 Z" fill="#6a6a72" stroke="#3a3a44" stroke-width="1.2"/><path d="M60 72 L68 72 M92 72 L100 72 M60 86 L68 86 M92 86 L100 86 M71 56 L74 62 M89 56 L86 62 M80 52 L80 58" stroke="#3a3a44" stroke-width="1"/>
<path d="M68 102 L68 68 Q80 56 92 68 L92 102 Z" fill="#0c0a12"/><rect x="62" y="102" width="36" height="4" fill="#5a5a62"/><rect x="58" y="106" width="44" height="4" fill="#4a4a52"/>
<path d="M66 110 Q56 116 44 120 L116 120 Q104 116 94 110 Z" fill="#5a5a48" opacity="0.5"/>
${[54, 106].map((x) => `<circle cx="${x}" cy="66" r="18" fill="url(#${u}-torch)"/><path d="M${x} 82 L${x} 70" stroke="#4a3020" stroke-width="2.4" stroke-linecap="round"/>${flame(x, 71, 0.6)}`).join("")}
${[12, 30, 128, 146].map((x) => `<path d="M${x} 118 l2 -6 l2 6 M${x + 3} 118 l2 -5 l2 5" stroke="#4a6a3a" stroke-width="1.2" fill="none"/>`).join("")}`,
      };
    },
  },
  treasure_hoard: {
    name: "Treasure hoard",
    about: "A heap of gold, gems and an open chest",
    light: { x: 80, y: 74, c: "#ffe28a", motes: "sparks" },
    draw: (u) => {
      const r = seq("hoard");
      let coins = "";
      for (let i = 0; i < 60; i++) {
        const x = 26 + r() * 108;
        const top = 112 - (1 - ((x - 80) / 56) ** 2) * 38;
        const y = top + r() * (112 - top);
        coins += `<ellipse cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" rx="3.4" ry="1.8" fill="#f0c84e" stroke="#9a7420" stroke-width="0.5"/>`;
      }
      return {
        defs: radial(`${u}-bg`, "#2e2640", "#0c0a14", 1, 1) + lin(`${u}-gold`, [[0, "#f6d26a"], [1, "#8a6418"]]) + glow(`${u}-glow`, "#ffd166", 0.5),
        body: `<rect width="160" height="120" fill="url(#${u}-bg)"/><ellipse cx="80" cy="86" rx="84" ry="52" fill="url(#${u}-glow)"/>
<path d="M58 50 L62 36 L104 34 L102 48 Z" fill="#6a3e22" stroke="#3a1e10" stroke-width="1"/><path d="M62 38 L102 36" stroke="#c9a14a" stroke-width="2"/>
<rect x="58" y="50" width="44" height="26" rx="2" fill="#7a4a28" stroke="#3a1e10" stroke-width="1.2"/><path d="M58 58 L102 58 M66 50 L66 76 M94 50 L94 76" stroke="#c9a14a" stroke-width="2.2"/><rect x="76" y="56" width="8" height="7" rx="1" fill="#c9a14a"/>
<ellipse cx="80" cy="50" rx="20" ry="4" fill="#ffe28a" opacity="0.8"/>
<path d="M18 114 Q36 76 80 70 Q124 76 142 114 Z" fill="url(#${u}-gold)"/>${coins}
${[[44, 96, "#e04a4a"], [100, 90, "#4a8ae0"], [70, 84, "#4ac07a"], [118, 102, "#c06ae0"], [56, 106, "#4a8ae0"]].map(([x, y, c]) => `<path d="M${x} ${(y as number) - 4} L${(x as number) + 4} ${y} L${x} ${(y as number) + 4} L${(x as number) - 4} ${y} Z" fill="${c}" stroke="#fff" stroke-width="0.6"/>`).join("")}
<path d="M30 84 L32 74 L36 80 L40 72 L44 80 L48 74 L50 84 Z" fill="#e0b84e" stroke="#8a6418" stroke-width="0.8"/><circle cx="40" cy="80" r="1.6" fill="#e04a4a"/>
<path d="M116 80 L128 80 L125 90 L119 90 Z M122 90 L122 96 M117 96 L127 96" fill="#e0b84e" stroke="#8a6418" stroke-width="1"/>
${[[52, 78], [96, 74], [126, 92], [74, 98], [36, 100]].map(([x, y]) => `<path d="M${x} ${(y as number) - 5} L${(x as number) + 1.2} ${(y as number) - 1.2} L${(x as number) + 5} ${y} L${(x as number) + 1.2} ${(y as number) + 1.2} L${x} ${(y as number) + 5} L${(x as number) - 1.2} ${(y as number) + 1.2} L${(x as number) - 5} ${y} L${(x as number) - 1.2} ${(y as number) - 1.2} Z" fill="#fff" opacity="0.9"/>`).join("")}`,
      };
    },
  },
  dark_altar: {
    name: "Dark altar",
    about: "An evil idol over a stained altar, lit red",
    light: { x: 80, y: 54, c: "#ff7a5a", motes: "embers" },
    draw: (u) => ({
      defs: lin(`${u}-bg`, [[0, "#2a1420"], [1, "#0e0810"]]) + glow(`${u}-red`, "#e04a4a", 0.5) + lin(`${u}-col`, [[0, "#2e2026"], [0.5, "#4a3840"], [1, "#2e2026"]], true),
      body: `<rect width="160" height="120" fill="url(#${u}-bg)"/><circle cx="80" cy="54" r="56" fill="url(#${u}-red)"/>
<rect x="8" y="0" width="18" height="120" fill="url(#${u}-col)"/><rect x="134" y="0" width="18" height="120" fill="url(#${u}-col)"/><rect x="5" y="14" width="24" height="5" fill="#3a2a30"/><rect x="131" y="14" width="24" height="5" fill="#3a2a30"/>
<path d="M66 70 L66 42 Q66 30 80 28 Q94 30 94 42 L94 70 Z" fill="#1a1016"/><path d="M68 34 Q60 22 64 14 Q68 24 74 28 Z M92 34 Q100 22 96 14 Q92 24 86 28 Z" fill="#1a1016"/>
<circle cx="74" cy="40" r="2.4" fill="#ff4a4a"/><circle cx="86" cy="40" r="2.4" fill="#ff4a4a"/><circle cx="74" cy="40" r="6" fill="#ff4a4a" opacity="0.3"/><circle cx="86" cy="40" r="6" fill="#ff4a4a" opacity="0.3"/>
<rect x="44" y="68" width="72" height="6" rx="1.5" fill="#5a484e"/><rect x="48" y="74" width="64" height="24" fill="#3e3036"/><path d="M58 68 L102 68 L100 90 Q92 86 86 92 Q80 86 74 92 Q66 86 60 90 Z" fill="#8a1a22"/>
<rect y="98" width="160" height="22" fill="#1a1016"/>${[[30, 108], [128, 110], [112, 104]].map(([x, y]) => `<path d="M${(x as number) - 3.6} ${y} Q${(x as number) - 4} ${(y as number) - 6} ${x} ${(y as number) - 6} Q${(x as number) + 4} ${(y as number) - 6} ${(x as number) + 3.6} ${y} Z" fill="#c8bea8"/><circle cx="${(x as number) - 1.4}" cy="${(y as number) - 3}" r="0.9" fill="#1a1016"/><circle cx="${(x as number) + 1.4}" cy="${(y as number) - 3}" r="0.9" fill="#1a1016"/>`).join("")}
${[50, 110].map((x) => `<rect x="${x - 1.6}" y="58" width="3.2" height="10" fill="#2a2228"/>${flame(x, 58, 0.45)}`).join("")}`,
    }),
  },
  throne_room: {
    name: "Throne room",
    about: "Pillars, a long carpet and a throne on its dais",
    light: { x: 80, y: 40, c: "#ffe8b0", motes: "dust" },
    draw: (u) => ({
      defs: lin(`${u}-bg`, [[0, "#2a2440"], [1, "#16131f"]]) + lin(`${u}-floor`, [[0, "#2a2436"], [1, "#4a4258"]]) + lin(`${u}-carpet`, [[0, "#7a1a2a"], [1, "#b02a3a"]]) + glow(`${u}-light`, "#ffe8b0", 0.35),
      body: `<rect width="160" height="120" fill="url(#${u}-bg)"/><path d="M0 72 L160 72 L160 120 L0 120 Z" fill="url(#${u}-floor)"/><circle cx="80" cy="40" r="50" fill="url(#${u}-light)"/>
${[[0, 22, 1], [138, 22, 1], [30, 14, 0.7], [116, 14, 0.7], [50, 9, 0.5], [101, 9, 0.5]].map(([x, w, k]) => `<rect x="${x}" y="${72 - 72 * (k as number)}" width="${w}" height="${120 * (k as number)}" fill="#4a4258" opacity="${0.5 + (k as number) * 0.5}"/><rect x="${(x as number) - 2}" y="${72 - 72 * (k as number)}" width="${(w as number) + 4}" height="${5 * (k as number)}" fill="#5a5270"/>`).join("")}
${[40, 120].map((x) => `<path d="M${x - 5} 10 L${x + 5} 10 L${x + 5} 38 L${x} 34 L${x - 5} 38 Z" fill="#8a1a2a"/><circle cx="${x}" cy="22" r="2.6" fill="#e0b84e"/>`).join("")}
<path d="M74 72 L86 72 L118 120 L42 120 Z" fill="url(#${u}-carpet)"/><path d="M76 72 L84 72 L112 120 L48 120" fill="none" stroke="#e0b84e" stroke-width="0.8"/>
<rect x="56" y="66" width="48" height="4" fill="#6a5a7a"/><rect x="60" y="62" width="40" height="4" fill="#7a6a8a"/>
<path d="M70 62 L70 34 Q80 22 90 34 L90 62 Z" fill="#c9a14a" stroke="#7a5a20" stroke-width="1"/><path d="M73 60 L73 36 Q80 28 87 36 L87 60 Z" fill="#7a2a3a"/><rect x="66" y="52" width="28" height="7" rx="1.5" fill="#c9a14a" stroke="#7a5a20" stroke-width="0.8"/>
<path d="M76 26 L78 21 L80 25 L82 21 L84 26 Z" fill="#e0b84e"/>`,
    }),
  },
  prison_cell: {
    name: "Prison cell",
    about: "A barred window letting in moonlight, chains and straw",
    light: { x: 82, y: 74, c: "#bcd6ff", motes: "dust" },
    draw: (u) => ({
      defs: lin(`${u}-bg`, [[0, "#3a3a46"], [1, "#1c1c24"]]) + lin(`${u}-beam`, [[0, "#9cc3ff", 0.28], [1, "#9cc3ff", 0]]),
      body: `<rect width="160" height="120" fill="url(#${u}-bg)"/>${blocks(0, 0, 160, 92, "#44444f", 12, "cell")}<rect y="92" width="160" height="28" fill="#24242c"/>
<path d="M66 40 L94 40 L124 120 L40 120 Z" fill="url(#${u}-beam)"/>
<rect x="64" y="12" width="32" height="28" fill="#2a3e6a"/><circle cx="88" cy="20" r="4" fill="#e8eef8"/>${[70, 76, 82, 88].map((x) => `<path d="M${x + 1} 12 L${x + 1} 40" stroke="#2a2a30" stroke-width="2.2"/>`).join("")}<rect x="62" y="10" width="36" height="32" fill="none" stroke="#2a2a30" stroke-width="3"/>
${[18, 34].map((x) => `<circle cx="${x}" cy="30" r="2.4" fill="none" stroke="#6a6e7a" stroke-width="1.6"/>${[36, 42, 48, 54].map((y) => `<ellipse cx="${x}" cy="${y}" rx="1.6" ry="2.6" fill="none" stroke="#6a6e7a" stroke-width="1.2"/>`).join("")}<ellipse cx="${x}" cy="62" rx="4.6" ry="3.2" fill="none" stroke="#7a7e8a" stroke-width="1.8"/>`).join("")}
<path d="M4 120 Q8 100 26 102 Q40 96 52 108 Q58 114 56 120 Z" fill="#a89048"/>${[10, 18, 26, 34, 42, 50].map((x) => `<path d="M${x} 118 l4 -12" stroke="#c8b060" stroke-width="0.8"/>`).join("")}
<path d="M126 104 L142 104 L140 118 L128 118 Z" fill="#5a4a3a" stroke="#2a2018" stroke-width="1"/><path d="M126 108 L142 108" stroke="#2a2018" stroke-width="1"/>`,
    }),
  },
  campfire: {
    name: "Campfire",
    about: "A camp at night under the stars, among the pines",
    light: { x: 80, y: 92, c: "#ffb35c", motes: "embers" },
    draw: (u) => {
      const r = seq("camp");
      return {
        defs: lin(`${u}-sky`, [[0, "#0b1030"], [1, "#2a2c5c"]]) + glow(`${u}-fire`, "#ffb35c", 0.55),
        body: `<rect width="160" height="120" fill="url(#${u}-sky)"/>${Array.from({ length: 30 }, () => `<circle cx="${(r() * 160).toFixed(1)}" cy="${(r() * 60).toFixed(1)}" r="${(0.4 + r() * 0.7).toFixed(1)}" fill="#fff" opacity="${(0.4 + r() * 0.6).toFixed(2)}"/>`).join("")}
<circle cx="130" cy="22" r="9" fill="#f0eedc"/><circle cx="134" cy="19" r="8" fill="#141a40"/>
${[[6, 50], [20, 40], [34, 54], [112, 48], [126, 38], [146, 50], [158, 44]].map(([x, h]) => `<path d="M${(x as number) - 10} 88 L${x} ${88 - (h as number)} L${(x as number) + 10} 88 Z" fill="#0e1420"/>`).join("")}
<rect y="86" width="160" height="34" fill="#1a2016"/><ellipse cx="80" cy="96" rx="70" ry="40" fill="url(#${u}-fire)"/>
<ellipse cx="36" cy="104" rx="18" ry="5" fill="#5a3a5a"/><ellipse cx="124" cy="104" rx="18" ry="5" fill="#3a5a7a"/><ellipse cx="22" cy="102" rx="5" ry="3.4" fill="#d8ccb0"/>
${[[-1, 0], [1, 0]].map(([d]) => `<path d="M${80 - (d as number) * 14} 104 L${80 + (d as number) * 12} 96" stroke="#5a3418" stroke-width="4" stroke-linecap="round"/>`).join("")}${[68, 74, 80, 86, 92].map((x) => `<circle cx="${x}" cy="106" r="2.6" fill="#4a4a52"/>`).join("")}
${flame(80, 100, 1.4)}${flame(74, 101, 0.8)}${flame(86, 101, 0.9)}${[[76, 72], [86, 66], [82, 60], [72, 64]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="0.9" fill="#ffd28a"/>`).join("")}`,
      };
    },
  },
  library: {
    name: "Library",
    about: "Shelves of old books, a candle burning over an open tome",
    light: { x: 104, y: 66, c: "#ffd28a", motes: "dust" },
    draw: (u) => {
      const r = seq("lib");
      const colours = ["#8a2a2a", "#2a5a3a", "#3a4a8a", "#6a5a2a", "#5a3a6a", "#8a6a3a", "#2a4a5a"];
      const shelf = (x0: number, x1: number) => {
        let out = `<rect x="${x0}" y="0" width="${x1 - x0}" height="98" fill="#3a2414"/>`;
        for (let y = 8; y < 92; y += 20) {
          let x = x0 + 3;
          while (x < x1 - 4) {
            const w = 3 + r() * 3;
            const h = 12 + r() * 5;
            out += `<rect x="${x.toFixed(1)}" y="${(y + 17 - h).toFixed(1)}" width="${w.toFixed(1)}" height="${h.toFixed(1)}" fill="${colours[Math.floor(r() * colours.length)]}"/>`;
            x += w + 0.6;
          }
          out += `<rect x="${x0}" y="${y + 17}" width="${x1 - x0}" height="3" fill="#5a3a22"/>`;
        }
        return out;
      };
      return {
        defs: lin(`${u}-bg`, [[0, "#3a2a1e"], [1, "#1a120c"]]) + glow(`${u}-candle`, "#ffd28a", 0.55),
        body: `<rect width="160" height="120" fill="url(#${u}-bg)"/>${shelf(0, 46)}${shelf(114, 160)}
<path d="M60 14 L100 14 L100 66 L60 66 Z" fill="#5a2a3a"/><path d="M64 18 L96 18 L96 62 L64 62 Z" fill="none" stroke="#c9a14a" stroke-width="1"/><circle cx="80" cy="38" r="8" fill="none" stroke="#c9a14a" stroke-width="1.2"/><path d="M80 30 L80 46 M72 38 L88 38" stroke="#c9a14a" stroke-width="1"/>
<rect y="98" width="160" height="22" fill="#24180e"/><circle cx="104" cy="70" r="40" fill="url(#${u}-candle)"/>
<rect x="44" y="82" width="72" height="6" rx="1.5" fill="#6a4228"/><path d="M50 88 L50 112 M110 88 L110 112" stroke="#4a2c18" stroke-width="4"/>
<path d="M58 82 Q68 76 80 80 Q92 76 102 82 Z" fill="#f0e8d0" stroke="#8a7a5a" stroke-width="0.8"/><path d="M80 80 L80 82" stroke="#8a7a5a"/>${[0, 1, 2].map((i) => `<path d="M${63 + i} ${79.5 - i * 0.2} L${76} ${78.5 - i * 0.4} M${84} ${78.5 - i * 0.4} L${97 - i} ${79.5 - i * 0.2}" stroke="#8a7a5a" stroke-width="0.5"/>`).join("")}
<rect x="102" y="72" width="3.4" height="10" fill="#f0e8d0"/>${flame(103.7, 72, 0.5)}`,
      };
    },
  },
  underground_lake: {
    name: "Underground lake",
    about: "Still black water in a cavern, a boat moored, glowing fungus",
    light: { x: 80, y: 66, c: "#9ce8ff", motes: "sparks" },
    draw: (u) => ({
      defs: lin(`${u}-bg`, [[0, "#1a2430"], [1, "#0a0e14"]]) + lin(`${u}-water`, [[0, "#1e3a4a"], [1, "#081418"]]) + glow(`${u}-fungus`, "#7ad7ff", 0.6),
      body: `<rect width="160" height="120" fill="url(#${u}-bg)"/><ellipse cx="96" cy="58" rx="34" ry="20" fill="#2a3a4a" opacity="0.6"/>
<path d="M0 0 L160 0 L160 30 L150 22 L144 36 L136 18 L128 28 L120 14 L110 24 L100 12 L90 22 L80 10 L70 20 L60 12 L50 26 L40 14 L30 28 L20 16 L10 30 L0 22 Z" fill="#141a22"/>
<path d="M0 120 L0 40 Q14 46 22 64 Q30 78 26 120 Z" fill="#1e2630"/><path d="M160 120 L160 44 Q146 52 140 70 Q136 84 140 120 Z" fill="#1e2630"/>
<rect y="70" width="160" height="50" fill="url(#${u}-water)"/>${[76, 84, 94, 106].map((y, i) => `<path d="M${30 + i * 6} ${y} L${70 + i * 10} ${y}" stroke="#7ab0c8" stroke-width="0.8" opacity="${0.4 - i * 0.06}"/>`).join("")}
<path d="M82 84 Q96 92 116 84 L112 90 Q98 94 86 90 Z" fill="#6a4a2a" stroke="#2a1a0e" stroke-width="1"/><path d="M104 78 L96 96" stroke="#8a6a3a" stroke-width="1.4"/><path d="M84 92 Q98 98 114 92" stroke="#4a6a7a" stroke-width="0.8" opacity="0.5" fill="none"/>
${[[12, 60], [20, 70], [8, 78], [146, 66], [150, 76]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="10" fill="url(#${u}-fungus)"/><path d="M${(x as number) - 3} ${y} Q${x} ${(y as number) - 5} ${(x as number) + 3} ${y} Z" fill="#9ce8ff"/><path d="M${x} ${y} L${x} ${(y as number) + 3}" stroke="#9ce8ff" stroke-width="1"/>`).join("")}`,
    }),
  },
  chasm_bridge: {
    name: "Chasm bridge",
    about: "A rope bridge across a chasm with fire far below",
    light: { x: 80, y: 96, c: "#ff9a4a", motes: "embers" },
    draw: (u) => {
      const planks = Array.from({ length: 13 }, (_, i) => {
        const t = (i + 0.5) / 13;
        const x = 46 + t * 68;
        const y = 58 + Math.sin(t * Math.PI) * 10;
        return `<rect x="${(x - 2.2).toFixed(1)}" y="${(y - 1).toFixed(1)}" width="4.4" height="3" fill="#8a6a3a" stroke="#3a2a14" stroke-width="0.5"/>`;
      }).join("");
      return {
        defs: lin(`${u}-pit`, [[0, "#0e0c14"], [0.6, "#3a1810"], [1, "#ff7a2a"]]) + glow(`${u}-glow`, "#ff8a3a", 0.6),
        body: `<rect width="160" height="120" fill="#100e18"/><rect x="40" y="40" width="80" height="80" fill="url(#${u}-pit)"/><ellipse cx="80" cy="124" rx="50" ry="36" fill="url(#${u}-glow)"/>
<path d="M0 0 L160 0 L160 40 Q120 34 80 38 Q40 34 0 40 Z" fill="#1a1824"/>
<path d="M0 50 L50 56 L44 74 L50 92 L40 120 L0 120 Z" fill="#3a3440"/><path d="M50 56 L44 74 L50 92 L40 120" fill="none" stroke="#6a4a3a" stroke-width="1.6"/><path d="M160 48 L110 56 L118 76 L110 96 L122 120 L160 120 Z" fill="#3a3440"/><path d="M110 56 L118 76 L110 96 L122 120" fill="none" stroke="#6a4a3a" stroke-width="1.6"/>
<path d="M46 58 Q80 78 114 58" fill="none" stroke="#5a4020" stroke-width="1.2"/>${planks}<path d="M46 44 Q80 62 114 44" fill="none" stroke="#c8a46a" stroke-width="1.2"/>${Array.from({ length: 7 }, (_, i) => {
          const t = (i + 0.5) / 7;
          const x = 46 + t * 68;
          return `<path d="M${x.toFixed(1)} ${(44 + Math.sin(t * Math.PI) * 9).toFixed(1)} L${x.toFixed(1)} ${(58 + Math.sin(t * Math.PI) * 10).toFixed(1)}" stroke="#c8a46a" stroke-width="0.6"/>`;
        }).join("")}<path d="M46 44 L46 60 M114 44 L114 60" stroke="#6a4a2a" stroke-width="3" stroke-linecap="round"/>`,
      };
    },
  },
  magic_portal: {
    name: "Magic portal",
    about: "A ring of carved stone around a swirling gate",
    light: { x: 80, y: 56, c: "#d8c4ff", motes: "sparks" },
    draw: (u) => ({
      defs: lin(`${u}-bg`, [[0, "#1a1630"], [1, "#0c0a16"]]) + radial(`${u}-gate`, "#e6d6ff", "#4a2a90", 1, 1) + glow(`${u}-glow`, "#c6a6ff", 0.5),
      body: `<rect width="160" height="120" fill="url(#${u}-bg)"/><rect y="96" width="160" height="24" fill="#1e1a2e"/><ellipse cx="80" cy="100" rx="54" ry="10" fill="url(#${u}-glow)"/><circle cx="80" cy="56" r="60" fill="url(#${u}-glow)"/>
<ellipse cx="80" cy="56" rx="26" ry="36" fill="url(#${u}-gate)"/>${[0, 1, 2].map((i) => `<path d="M80 56 Q${90 + i * 4} ${44 - i * 6} ${78 - i * 2} ${36 - i * 4} Q${62 - i * 3} ${44 - i * 2} ${68 - i * 2} ${62 + i * 4}" fill="none" stroke="#ffffff" stroke-width="${1.6 - i * 0.4}" opacity="${0.7 - i * 0.2}"/>`).join("")}
<ellipse cx="80" cy="56" rx="31" ry="41" fill="none" stroke="#5a5470" stroke-width="10"/><ellipse cx="80" cy="56" rx="31" ry="41" fill="none" stroke="#7a7490" stroke-width="2" stroke-dasharray="10 6"/>
${Array.from({ length: 8 }, (_, i) => {
  const a = (i / 8) * Math.PI * 2;
  const x = 80 + Math.cos(a) * 31;
  const y = 56 + Math.sin(a) * 41;
  return `<path d="M${(x - 1.5).toFixed(1)} ${(y - 3).toFixed(1)} L${(x - 1.5).toFixed(1)} ${(y + 3).toFixed(1)} M${(x - 1.5).toFixed(1)} ${(y - 1).toFixed(1)} L${(x + 2).toFixed(1)} ${(y - 3).toFixed(1)}" stroke="#d8c8ff" stroke-width="1.2"/>`;
}).join("")}
<path d="M40 98 L44 66 L52 64 L54 98 Z M120 98 L116 70 L108 68 L106 98 Z" fill="#3a3650"/>`,
    }),
  },
  graveyard: {
    name: "Graveyard",
    about: "Tombstones and a dead tree under the moon, fog rising",
    light: { x: 60, y: 80, c: "#dfe6f2", motes: "dust" },
    draw: (u) => ({
      defs: lin(`${u}-sky`, [[0, "#141a3a"], [1, "#3a3a6a"]]) + glow(`${u}-moon`, "#e8eef8", 0.4) + glow(`${u}-fog`, "#c8d0e0", 0.25),
      body: `<rect width="160" height="120" fill="url(#${u}-sky)"/><circle cx="40" cy="28" r="26" fill="url(#${u}-moon)"/><circle cx="40" cy="28" r="11" fill="#eef2f8"/><circle cx="36" cy="25" r="2" fill="#d0d6e2"/><circle cx="44" cy="31" r="1.5" fill="#d0d6e2"/>
<path d="M0 84 Q40 72 80 80 Q120 70 160 78 L160 120 L0 120 Z" fill="#1e2232"/>
<path d="M132 84 L130 52 Q124 40 114 36 M130 56 Q138 44 150 40 M128 66 Q118 60 110 62 M131 48 L134 34 M118 38 L112 30 M146 41 L152 34" stroke="#0e0c14" stroke-width="2.4" fill="none" stroke-linecap="round"/><path d="M128 86 L130 50 L134 86 Z" fill="#0e0c14"/>
${[[30, 92, 10], [58, 88, 12], [92, 94, 9], [112, 98, 11]].map(([x, y, w]) => `<path d="M${x} ${y} L${x} ${(y as number) - (w as number) * 1.3} Q${(x as number) + (w as number) / 2} ${(y as number) - (w as number) * 1.9} ${(x as number) + (w as number)} ${(y as number) - (w as number) * 1.3} L${(x as number) + (w as number)} ${y} Z" fill="#6a6e7a" stroke="#2a2c36" stroke-width="1"/><path d="M${(x as number) + (w as number) / 2 - 2} ${(y as number) - (w as number) * 1.1} L${(x as number) + (w as number) / 2 + 2} ${(y as number) - (w as number) * 1.1}" stroke="#3a3e4a" stroke-width="0.8"/>`).join("")}
<path d="M76 100 L76 82 M70 87 L82 87" stroke="#6a6e7a" stroke-width="3" stroke-linecap="round"/>
<ellipse cx="50" cy="104" rx="56" ry="10" fill="url(#${u}-fog)"/><ellipse cx="118" cy="108" rx="50" ry="9" fill="url(#${u}-fog)"/>
<path d="M0 112 L160 112" stroke="#14121c" stroke-width="1.6"/>${Array.from({ length: 21 }, (_, i) => `<path d="M${i * 8 + 2} 120 L${i * 8 + 2} 104 M${i * 8} 106 L${i * 8 + 2} 102 L${i * 8 + 4} 106" stroke="#14121c" stroke-width="1.4" fill="none"/>`).join("")}`,
    }),
  },
};

export const SCENE_IDS = Object.keys(SCENES);

/** What drifts in a scene's light: embers rising from a fire, dust hanging in a beam, glinting sparks. */
function motes(seed: string, l: NonNullable<Scene["light"]>): string {
  const r = seq(`motes-${seed}`);
  let out = "";
  for (let i = 0; i < 18; i++) {
    const a = r() * Math.PI * 2;
    const d = 6 + r() * 34;
    const x = l.x + Math.cos(a) * d;
    // Embers rise above the fire; dust and sparks hang all round the light.
    const y = l.motes === "embers" ? l.y - 6 - r() * 46 : l.y + Math.sin(a) * d * 0.8;
    const ex = l.motes === "embers" ? l.x + (x - l.x) * 0.5 : x;
    const o = (0.35 + r() * 0.55) * (1 - d / 50);
    const at = `${ex.toFixed(1)} ${y.toFixed(1)}`;
    if (l.motes === "sparks" && i % 3 === 0) {
      const k = 1.4 + r() * 1.4;
      out += `<path d="M${at} m0 ${-k} l${k * 0.25} ${k * 0.75} l${k * 0.75} ${k * 0.25} l${-k * 0.75} ${k * 0.25} l${-k * 0.25} ${k * 0.75} l${-k * 0.25} ${-k * 0.75} l${-k * 0.75} ${-k * 0.25} l${k * 0.75} ${-k * 0.25} Z" fill="#fff" opacity="${o.toFixed(2)}"/>`;
    } else out += `<circle cx="${ex.toFixed(1)}" cy="${y.toFixed(1)}" r="${(l.motes === "embers" ? 0.5 + r() * 0.7 : 0.35 + r() * 0.55).toFixed(2)}" fill="${l.motes === "embers" ? (i % 2 ? "#ffd28a" : "#ff9a4a") : l.c}" opacity="${o.toFixed(2)}"/>`;
  }
  return out;
}

/** A framed event scene, `w` × `h`, with an optional label along the bottom. */
export function sceneArt(id: string, w = 160, h = 120, label = ""): string {
  const scene = SCENES[id] ?? SCENES.dungeon_gate!;
  const u = uniq(`sc-${id}`);
  const { defs, body } = scene.draw(u);
  const shade = `<linearGradient id="${u}-shade" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#0a0812" stop-opacity="0.32"/><stop offset="0.2" stop-color="#0a0812" stop-opacity="0"/><stop offset="0.78" stop-color="#0a0812" stop-opacity="0"/><stop offset="1" stop-color="#0a0812" stop-opacity="0.42"/></linearGradient>`;
  const air = `${scene.light ? motes(id, scene.light) : ""}<rect width="160" height="120" fill="url(#${u}-shade)"/>`;
  const fin = frameFinish(u, w, h, 12, 2);
  return svg(
    `0 0 ${w} ${h}`,
    `<defs>${defs}${shade}${fin.defs}<clipPath id="${u}-clip"><rect x="2" y="2" width="${w - 4}" height="${h - 4}" rx="12"/></clipPath></defs>
    <g clip-path="url(#${u}-clip)"><svg width="${w}" height="${h}" viewBox="0 0 160 120" preserveAspectRatio="xMidYMid slice">${body}${air}</svg></g>${fin.over}
    <rect x="2" y="2" width="${w - 4}" height="${h - 4}" rx="12" fill="none" stroke="#4a4368" stroke-width="2.5"/>
    ${label ? `<text x="${w / 2}" y="${h - 9}" text-anchor="middle" fill="#ece8da" font-size="11" font-weight="700" style="paint-order:stroke" stroke="#14121f" stroke-width="3">${esc(label)}</text>` : ""}`,
  );
}
