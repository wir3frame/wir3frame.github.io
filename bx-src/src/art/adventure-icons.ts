// Adventure icons: a small picture for each adventure on the title screen, chosen by name in the
// module's sidecar (`title.icon`). Each is a little scene in a 96 × 96 tile with its own sky.
import { postSeal } from "./post-scenes";
import { frameFinish, shadeFills } from "./paint";

export interface AdventureIcon {
  id: string;
  name: string;
  /** Top and bottom of the tile's sky. */
  sky: [string, string];
  /** The scene, drawn over the sky, in a 96 × 96 box. `u` makes gradient ids unique. */
  draw: (u: string) => string;
}

const INK = "#15121f";
const STARS = `<g fill="#fff" opacity=".7"><circle cx="14" cy="14" r="1"/><circle cx="30" cy="8" r=".8"/><circle cx="72" cy="12" r="1"/><circle cx="84" cy="26" r=".8"/><circle cx="58" cy="6" r=".7"/></g>`;
const hill = (fill: string, d = "M0 78 Q30 62 52 70 Q74 60 96 72 L96 96 L0 96 Z") => `<path d="${d}" fill="${fill}"/>`;
const glow = (u: string, color: string, cx = 48, cy = 48, r = 34) =>
  `<defs><radialGradient id="${u}-glow"><stop offset="0" stop-color="${color}" stop-opacity=".75"/><stop offset="1" stop-color="${color}" stop-opacity="0"/></radialGradient></defs><circle cx="${cx}" cy="${cy}" r="${r}" fill="url(#${u}-glow)"/>`;

export const ADVENTURE_ICONS: AdventureIcon[] = [
  {
    id: "door",
    name: "Dungeon door",
    sky: ["#3a3048", "#1c1726"],
    draw: (u) =>
      `${glow(u, "#ffb35c", 22, 40, 16)}${glow(`${u}b`, "#ffb35c", 74, 40, 16)}<path d="M0 0 H96 V96 H0 Z" fill="#4a4258" opacity=".35"/><g stroke="#2a2434" stroke-width="1.4" opacity=".6"><path d="M0 24 H96 M0 48 H96 M0 72 H96 M20 0 V24 M60 0 V24 M40 24 V48 M80 24 V48 M20 48 V72 M60 48 V72 M40 72 V96 M80 72 V96"/></g><path d="M30 92 V48 Q48 26 66 48 V92 Z" fill="#6b4426" stroke="#2a1a10" stroke-width="2.5"/><path d="M39 92 V40 M48 92 V34 M57 92 V40" stroke="#4a2e18" stroke-width="2"/><path d="M30 60 H66 M30 78 H66" stroke="#3a3a44" stroke-width="3.5"/><g fill="#c9c2b0"><circle cx="34" cy="60" r="1.6"/><circle cx="62" cy="60" r="1.6"/><circle cx="34" cy="78" r="1.6"/><circle cx="62" cy="78" r="1.6"/></g><circle cx="59" cy="69" r="3" fill="none" stroke="#c9a24a" stroke-width="1.8"/><path d="M20 44 L24 44 L23 54 L21 54 Z M72 44 L76 44 L75 54 L73 54 Z" fill="#3a3a44"/><path d="M22 44 Q18 38 22 32 Q26 38 22 44 Z M74 44 Q70 38 74 32 Q78 38 74 44 Z" fill="#ffd27a"/>`,
  },
  {
    id: "winter-post",
    name: "The winter post",
    sky: ["#132639","#629592"],
    draw: (u) => STARS + glow(u,"#f3cb86",30,32) +
      '<path d="M0 72L16 28L33 49L60 9L96 58V96H0Z" fill="#294352"/><path d="M43 34L60 9L77 32L62 24L58 29L55 24Z" fill="#d2dfdb"/>' +
      '<g transform="rotate(-13 48 57)"><path d="M14 34H82V81H14Z" fill="#f4d498" stroke="#3d2830" stroke-width="3"/><path d="M15 80L48 49L81 80M14 35L48 63L82 35" fill="#ffe9bd" stroke="#986742" stroke-width="2"/>' +
      `<g transform="translate(48 60)">${postSeal}</g></g>`,
  },
  {
    id: "lake",
    name: "The lake that went out",
    sky: ["#8f8aa8", "#f0c48c"],
    draw: (u) =>
      `${glow(u, "#fff0c0", 70, 24, 26)}<circle cx="70" cy="24" r="9" fill="#fff4cc"/><path d="M0 46 L16 32 L30 43 L48 27 L66 44 L82 34 L96 43 V60 H0 Z" fill="#5d6f86"/><path d="M0 54 Q48 46 96 54 V96 H0 Z" fill="#94785a"/><path d="M14 74 Q48 58 84 74 Q74 92 48 92 Q22 92 14 74 Z" fill="#5a463e"/><path d="M26 77 Q48 67 72 77 Q64 88 48 88 Q32 88 26 77 Z" fill="#2c2430"/><ellipse cx="48" cy="80" rx="10" ry="4" fill="${INK}"/><path d="M6 62 q6 -3 12 0 t12 0 M66 60 q6 -3 12 0 t12 0" stroke="#d8b888" stroke-width="1.4" fill="none"/><g transform="rotate(20 32 64)"><path d="M32 60 V22" stroke="#4a2f1e" stroke-width="2.4"/><path d="M34 24 Q52 36 48 54 H34 Z" fill="#fbf0d4"/><path d="M30 28 L18 54 H30 Z" fill="#e8b04a"/><path d="M10 56 H54 L46 68 H18 Z" fill="#b0482f"/></g>`,
  },
  {
    id: "keep",
    name: "Ruined keep",
    sky: ["#2a2f5a", "#6a4a6e"],
    draw: () =>
      `${STARS}<circle cx="74" cy="20" r="8" fill="#f3e6c4"/><circle cx="78" cy="17" r="7" fill="#2f335e"/>${hill("#1f2a24", "M0 80 Q24 58 48 60 Q72 58 96 76 L96 96 L0 96 Z")}<path d="M24 62 V36 H30 V32 H34 V36 H38 V32 H42 V40 H54 V30 H58 V26 H62 V30 H66 V26 H70 V44 L66 50 V62 Z" fill="${INK}"/><path d="M60 26 L64 20 L66 26" fill="${INK}"/><rect x="32" y="44" width="4" height="7" rx="2" fill="#ffcf6b"/><rect x="60" y="38" width="3" height="5" rx="1.5" fill="#ffcf6b"/><path d="M44 62 V54 Q48 50 52 54 V62 Z" fill="#000" opacity=".6"/>`,
  },
  {
    id: "sunstone",
    name: "Sunstone",
    sky: ["#3a1e3e", "#120e1c"],
    draw: (u) =>
      `${glow(u, "#ffc24a", 48, 46, 44)}<g stroke="#ffd27a" stroke-width="2.4" stroke-linecap="round" opacity=".85"><path d="M48 6 V16 M48 76 V86 M8 46 H18 M78 46 H88 M20 18 L27 25 M69 67 L76 74 M20 74 L27 67 M69 25 L76 18"/></g><path d="M48 22 L66 36 L60 62 L36 62 L30 36 Z" fill="#ffb02e"/><path d="M48 22 L66 36 L48 42 L30 36 Z" fill="#ffe28a"/><path d="M48 42 L60 62 L36 62 Z" fill="#e08a1e"/><path d="M48 22 L48 42 M30 36 L48 42 L66 36" stroke="#fff4c8" stroke-width="1" opacity=".7"/><path d="M28 70 H68 L64 80 H32 Z" fill="#3a2a2a"/><path d="M34 70 Q48 64 62 70" fill="none" stroke="#5a4038" stroke-width="2"/>`,
  },
  {
    id: "bell",
    name: "Bell",
    sky: ["#3c5a5a", "#16262a"],
    draw: (u) =>
      `<g fill="#cfe3dd" opacity=".18"><ellipse cx="22" cy="80" rx="30" ry="6"/><ellipse cx="74" cy="72" rx="30" ry="5"/></g>${glow(u, "#e9c46a", 48, 48, 30)}<path d="M20 22 H76" stroke="#4a3520" stroke-width="5" stroke-linecap="round"/><path d="M46 22 V28 M50 22 V28" stroke="#3a2a18" stroke-width="2"/><path d="M48 28 Q34 28 32 46 Q31 60 24 66 H72 Q65 60 64 46 Q62 28 48 28 Z" fill="#c8963c"/><path d="M48 28 Q40 30 39 46 Q38 58 33 66 H42 Q44 54 44 44 Q44 32 48 28 Z" fill="#e6bb6a" opacity=".8"/><path d="M24 66 H72" stroke="#8a6024" stroke-width="3" stroke-linecap="round"/><circle cx="48" cy="72" r="5" fill="#8a6024"/><path d="M14 52 Q8 56 12 62 M82 52 Q88 56 84 62" fill="none" stroke="#e9c46a" stroke-width="2" stroke-linecap="round" opacity=".7"/>`,
  },
  {
    id: "chapel",
    name: "Chapel on a hill",
    sky: ["#4a5a8a", "#e7a77a"],
    draw: () =>
      `${hill("#2f4a32", "M0 74 Q40 56 96 70 L96 96 L0 96 Z")}<path d="M30 70 V46 L48 34 L66 46 V70 Z" fill="#d8cdb4"/><path d="M28 47 L48 32 L68 47" fill="none" stroke="#7a3a2a" stroke-width="4" stroke-linejoin="round"/><path d="M42 46 V28 L48 20 L54 28 V46 Z" fill="#c9bea4"/><path d="M48 8 V20 M44 12 H52" stroke="#e9c46a" stroke-width="2.2" stroke-linecap="round"/><path d="M45 70 V60 Q48 56 51 60 V70 Z" fill="#5a3a24"/><path d="M36 52 Q38 48 40 52 V58 H36 Z M56 52 Q58 48 60 52 V58 H56 Z" fill="#ffcf6b"/><path d="M70 74 Q74 66 78 74 M14 78 Q18 70 22 78" fill="#3a5a38"/>`,
  },
  {
    id: "barrow",
    name: "Barrow mound",
    sky: ["#5a4a6a", "#c9805a"],
    draw: () =>
      `<circle cx="70" cy="30" r="12" fill="#f0b46a" opacity=".85"/>${hill("#2a3a2a", "M0 84 Q48 82 96 84 L96 96 L0 96 Z")}<path d="M10 84 Q20 46 48 44 Q76 46 86 84 Z" fill="#3e5236"/><path d="M38 84 V66 Q48 58 58 66 V84 Z" fill="${INK}"/><path d="M36 84 V64 Q48 54 60 64 V84" fill="none" stroke="#8a8478" stroke-width="3"/><path d="M8 84 V62 L13 60 L15 84 Z M82 84 L83 58 L89 60 L88 84 Z" fill="#7a7468"/><path d="M48 64 L49.5 70 L48 72 L46.5 70 Z" fill="#e9c46a" opacity=".9"/>`,
  },
  {
    id: "cave",
    name: "Cave mouth",
    sky: ["#5a5048", "#2a241e"],
    draw: () =>
      `<path d="M0 96 V40 Q10 20 30 18 Q48 6 66 16 Q88 18 96 40 V96 Z" fill="#6e6256"/><path d="M0 60 Q14 50 22 58 M74 30 Q84 26 92 36 M30 30 Q36 24 44 28" fill="none" stroke="#4e443a" stroke-width="2"/><path d="M18 96 Q16 58 34 46 Q48 36 62 46 Q80 58 78 96 Z" fill="${INK}"/><path d="M30 52 L33 60 L36 52 M58 50 L61 58 L64 50" fill="#6e6256"/><g fill="#ffd14a"><ellipse cx="42" cy="70" rx="2.6" ry="1.6"/><ellipse cx="52" cy="70" rx="2.6" ry="1.6"/></g><path d="M0 88 Q20 84 34 92 L0 96 Z M96 86 Q80 84 66 94 L96 96 Z" fill="#4e443a"/>`,
  },
  {
    id: "tower",
    name: "Wizard's tower",
    sky: ["#1e2050", "#3a2a6a"],
    draw: (u) =>
      `${STARS}${glow(u, "#9cc3ff", 48, 26, 18)}${hill("#1a1f2e", "M0 86 Q48 76 96 86 L96 96 L0 96 Z")}<path d="M38 86 L40 34 H56 L58 86 Z" fill="#4a4660"/><path d="M36 36 L48 10 L60 36 Z" fill="#3a2a6a"/><path d="M36 36 H60" stroke="#2a2440" stroke-width="3"/><rect x="45" y="44" width="6" height="9" rx="3" fill="#bfe3ff"/><rect x="44" y="62" width="5" height="7" rx="2.5" fill="#ffcf6b"/><path d="M46 86 V78 Q48 75 50 78 V86 Z" fill="${INK}"/><path d="M48 10 L48 4" stroke="#9cc3ff" stroke-width="1.6"/><circle cx="48" cy="3.5" r="2" fill="#dff0ff"/>`,
  },
  {
    id: "crown",
    name: "Crown",
    sky: ["#4a1e2a", "#1a1018"],
    draw: (u) =>
      `${glow(u, "#e9c46a", 48, 46, 36)}<path d="M18 76 H78 L74 86 H22 Z" fill="#6a1e2a"/><path d="M14 74 Q48 66 82 74 Q84 82 82 84 Q48 78 14 84 Q12 80 14 74 Z" fill="#8a2a3a"/><path d="M24 66 L20 34 L34 48 L48 24 L62 48 L76 34 L72 66 Z" fill="#e0aa3e"/><path d="M24 66 H72" stroke="#a8761e" stroke-width="4"/><g fill="#d33a4a"><circle cx="48" cy="52" r="4"/></g><g fill="#3aa0d3"><circle cx="34" cy="58" r="3"/><circle cx="62" cy="58" r="3"/></g><g fill="#fff2c4"><circle cx="20" cy="33" r="3"/><circle cx="48" cy="23" r="3.4"/><circle cx="76" cy="33" r="3"/></g>`,
  },
  {
    id: "dragon",
    name: "Dragon",
    sky: ["#5a1e1e", "#1e0e10"],
    draw: (u) =>
      `${glow(u, "#ff7a3a", 30, 66, 30)}<path d="M96 30 Q78 22 66 26 Q58 16 50 18 Q56 24 54 28 Q44 30 38 40 Q30 44 22 44 Q26 50 34 50 Q30 56 34 62 Q42 54 52 54 Q62 60 72 58 Q86 58 96 70 Z" fill="${INK}"/><path d="M62 24 L66 12 L70 26 M74 26 L82 16 L80 30" fill="${INK}"/><circle cx="56" cy="36" r="2.4" fill="#ffd14a"/><path d="M36 50 Q26 58 14 58 Q22 64 12 72 Q24 72 30 66 Q30 76 22 84 Q36 78 38 62 Z" fill="#ff8a3a"/><path d="M34 54 Q26 60 20 62 Q26 64 24 70 Q30 66 34 60 Z" fill="#ffd27a"/>`,
  },
  {
    id: "warband",
    name: "War band",
    sky: ["#5a2a24", "#1a1012"],
    draw: (u) =>
      `${glow(u, "#ff8a3c", 48, 60, 40)}<path d="M0 96 V70 L18 58 L30 66 L46 50 L62 62 L78 52 L96 64 V96 Z" fill="#241a1e"/><path d="M22 10 V84" stroke="#3a2a20" stroke-width="3"/><path d="M23 12 H58 L52 22 L58 32 H23 Z" fill="#a8261e"/><path d="M28 18 L31 26 L34 18 L37 26 L40 18 L43 26 L46 18" fill="none" stroke="#d8d4cc" stroke-width="1.8" stroke-linejoin="round"/><path d="M34 74 Q32 44 52 40 Q72 44 70 74 Z" fill="#4a4650"/><path d="M52 40 Q66 44 68 62 L60 62 Q60 48 52 44 Z" fill="#6a6670"/><path d="M38 60 H66 V66 H38 Z" fill="${INK}"/><path d="M44 62 H48 M56 62 H60" stroke="#ffb347" stroke-width="2.4" stroke-linecap="round"/><path d="M52 40 V30 M48 32 L52 26 L56 32" stroke="#4a4650" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" fill="none"/><path d="M36 72 Q26 74 22 64 Q30 66 36 66 Z M68 72 Q78 74 82 64 Q74 66 68 66 Z" fill="#e8e0c8"/><path d="M34 74 H70" stroke="#2a2630" stroke-width="3"/>`,
  },
  {
    id: "skull",
    name: "Skull and candles",
    sky: ["#2e2a3a", "#121018"],
    draw: (u) =>
      `${glow(u, "#ffb35c", 20, 50, 18)}${glow(`${u}b`, "#ffb35c", 76, 50, 18)}<path d="M0 80 H96 V96 H0 Z" fill="#2a2434"/><path d="M48 22 Q70 22 70 46 Q70 56 62 60 V72 H34 V60 Q26 56 26 46 Q26 22 48 22 Z" fill="#e8e0c8"/><ellipse cx="39" cy="46" rx="6" ry="7" fill="${INK}"/><ellipse cx="57" cy="46" rx="6" ry="7" fill="${INK}"/><path d="M48 52 L45 60 H51 Z" fill="${INK}"/><path d="M40 66 V72 M44 66 V72 M48 66 V72 M52 66 V72 M56 66 V72" stroke="${INK}" stroke-width="1.6"/><rect x="16" y="58" width="8" height="22" rx="1" fill="#efe6cc"/><rect x="72" y="62" width="8" height="18" rx="1" fill="#efe6cc"/><path d="M20 58 Q16 50 20 44 Q24 50 20 58 Z M76 62 Q72 54 76 48 Q80 54 76 62 Z" fill="#ffd27a"/>`,
  },
  {
    id: "sword",
    name: "Sword in the stone",
    sky: ["#3a5a8a", "#9ab4c8"],
    draw: (u) =>
      `${glow(u, "#ffffff", 48, 30, 28)}${hill("#3e5236", "M0 82 Q48 74 96 82 L96 96 L0 96 Z")}<path d="M22 84 Q24 64 40 62 L60 62 Q74 66 74 84 Z" fill="#8a8478"/><path d="M28 70 Q36 66 44 68 M58 70 Q64 70 68 76" fill="none" stroke="#6a645a" stroke-width="2"/><path d="M45 64 V24 L48 16 L51 24 V64 Z" fill="#dfe6ee"/><path d="M48 16 V64" stroke="#a8b4c2" stroke-width="1"/><path d="M36 26 H60" stroke="#c9a24a" stroke-width="5" stroke-linecap="round"/><path d="M48 26 V10" stroke="#5a3a24" stroke-width="5" stroke-linecap="round"/><circle cx="48" cy="8" r="3.4" fill="#c9a24a"/>`,
  },
  {
    id: "ship",
    name: "Ship at sea",
    sky: ["#2a4a7a", "#e8b07a"],
    draw: () =>
      `<circle cx="22" cy="56" r="10" fill="#ffd9a0" opacity=".9"/><path d="M0 64 H96 V96 H0 Z" fill="#1e3a5a"/><path d="M24 62 H74 L66 74 H32 Z" fill="#5a3a24"/><path d="M48 62 V18 M62 62 V28" stroke="#3a2618" stroke-width="2.4"/><path d="M48 20 Q64 32 48 46 Z M50 22 Q34 34 50 52 Z" fill="#efe6cc"/><path d="M62 30 Q74 40 62 52 Z" fill="#e0d6bc"/><path d="M48 18 L56 21 L48 24 Z" fill="#d33a4a"/><path d="M0 78 Q12 74 24 78 T48 78 T72 78 T96 78 M0 88 Q12 84 24 88 T48 88 T72 88 T96 88" fill="none" stroke="#8ab4d8" stroke-width="1.6" opacity=".6"/>`,
  },
  {
    id: "forest",
    name: "Dark forest",
    sky: ["#2a3a3a", "#5a6a5a"],
    draw: () => {
      const pine = (x: number, y: number, s: number, c: string) => `<path d="M${x} ${y - 34 * s} L${x + 12 * s} ${y - 14 * s} H${x + 7 * s} L${x + 15 * s} ${y} H${x - 15 * s} L${x - 7 * s} ${y - 14 * s} H${x - 12 * s} Z" fill="${c}"/>`;
      return `<circle cx="70" cy="20" r="9" fill="#dfe6d8" opacity=".7"/>${pine(18, 70, 1.2, "#2e4636")}${pine(80, 72, 1.3, "#2e4636")}${pine(36, 80, 1.5, "#1e3226")}${pine(64, 84, 1.6, "#1e3226")}<path d="M0 84 Q48 76 96 86 L96 96 L0 96 Z" fill="#14221a"/><path d="M42 96 Q46 86 50 82 Q52 88 56 96 Z" fill="#6a5a3e"/><g fill="#ffd14a"><circle cx="26" cy="74" r="1.3"/><circle cx="30" cy="74" r="1.3"/></g>${pine(48, 66, 1.1, "#2e4636")}`;
    },
  },
  {
    id: "mountain",
    name: "Mountain pass",
    sky: ["#5a7ab4", "#cfe0ee"],
    draw: () =>
      `<path d="M-4 82 L30 28 L50 56 L64 38 L100 82 Z" fill="#5a6478"/><path d="M30 28 L40 44 L34 42 L28 48 L22 40 Z M64 38 L72 50 L66 48 L60 52 L56 48 Z" fill="#f2f6fa"/><path d="M-4 82 L30 28 L34 82 Z" fill="#4a5266" opacity=".6"/><path d="M0 96 V80 Q30 70 52 80 Q76 72 96 82 V96 Z" fill="#3a4a3a"/><path d="M40 96 Q48 86 56 82 Q60 80 66 80" fill="none" stroke="#a8946a" stroke-width="3" stroke-linecap="round"/><path d="M76 20 Q80 16 84 20 M84 20 Q88 16 92 20" fill="none" stroke="${INK}" stroke-width="1.4"/>`,
  },
  {
    id: "chest",
    name: "Treasure chest",
    sky: ["#3a2a1a", "#120e0a"],
    draw: (u) =>
      `${glow(u, "#ffcf4a", 48, 48, 40)}<path d="M14 54 H82 V84 H14 Z" fill="#7a4a24"/><path d="M14 54 Q14 30 48 28 Q82 30 82 54" fill="#8a5a2e" transform="rotate(-14 14 54)"/><path d="M18 56 Q30 40 48 44 Q66 40 78 56 Z" fill="#ffcf4a"/><g fill="#ffe28a"><circle cx="34" cy="50" r="4"/><circle cx="44" cy="46" r="4"/><circle cx="56" cy="48" r="4"/><circle cx="64" cy="52" r="4"/></g><circle cx="50" cy="44" r="3" fill="#d33a4a"/><path d="M14 66 H82" stroke="#4a2c14" stroke-width="3"/><path d="M28 54 V84 M68 54 V84" stroke="#c9a24a" stroke-width="3"/><rect x="43" y="62" width="10" height="10" rx="2" fill="#c9a24a"/>`,
  },
  {
    id: "eye",
    name: "Watching eye",
    sky: ["#2a1e4a", "#0e0a1a"],
    draw: (u) =>
      `${glow(u, "#b48aff", 48, 48, 40)}<path d="M8 48 Q48 8 88 48 Q48 88 8 48 Z" fill="#e8e0f0"/><circle cx="48" cy="48" r="17" fill="#7a3ad3"/><circle cx="48" cy="48" r="17" fill="none" stroke="#3a1a6a" stroke-width="2"/><ellipse cx="48" cy="48" rx="4" ry="12" fill="${INK}"/><circle cx="42" cy="42" r="3.4" fill="#fff" opacity=".85"/><path d="M8 48 Q48 8 88 48" fill="none" stroke="${INK}" stroke-width="2.4"/>`,
  },
  {
    id: "ruins",
    name: "Ruined temple",
    sky: ["#c97a4a", "#5a3a5a"],
    draw: () =>
      `<circle cx="48" cy="62" r="20" fill="#ffb46a" opacity=".8"/>${hill("#3a2a2a", "M0 80 H96 V96 H0 Z")}<path d="M10 80 V38 H22 V80 Z M30 80 V50 H42 V80 Z M58 80 V30 H70 V80 Z M78 80 V58 H88 V80 Z" fill="#d8c8a8"/><path d="M6 38 H26 V32 H6 Z M54 30 H74 V24 H54 Z" fill="#c8b898"/><path d="M14 38 V80 M18 38 V80 M34 50 V80 M38 50 V80 M62 30 V80 M66 30 V80" stroke="#b8a888" stroke-width="1.2"/><path d="M28 50 L44 46 L46 50 Z" fill="#c8b898"/><path d="M40 82 L56 78 L58 84 L42 86 Z" fill="#c8b898"/>`,
  },
];

export const ADVENTURE_ICON_IDS = new Set(ADVENTURE_ICONS.map((i) => i.id));

/** The icon an adventure shows: its own choice, or the dungeon door. */
export function adventureIconId(chosen?: string): string {
  return chosen && ADVENTURE_ICON_IDS.has(chosen) ? chosen : "door";
}

let serial = 0;
/** An adventure icon as an SVG, `size` pixels square. */
export function adventureIcon(id: string, size = 96): string {
  const icon = ADVENTURE_ICONS.find((i) => i.id === id) ?? ADVENTURE_ICONS[0]!;
  const u = `adv-${icon.id}-${++serial}`;
  // Every solid shape is shaded, lit from above and falling into cool shadow; see-through glows, stars and
  // small marks keep their flat colour. A haze lies over the foot of the tile and a soft light over its top.
  const keep = (tag: string) => /\sopacity=/.test(tag) || /<circle[^>]*\sr="(?:[01](?:\.\d+)?|2(?:\.[0-5]\d*)?)"/.test(tag) || /<(?:text|g)\b/.test(tag);
  const scene = shadeFills(icon.draw(u), `${u}-sh`, keep);
  const air = `<linearGradient id="${u}-air" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff4dc" stop-opacity=".14"/><stop offset=".3" stop-color="#fff4dc" stop-opacity="0"/><stop offset=".72" stop-color="${icon.sky[1]}" stop-opacity="0"/><stop offset="1" stop-color="${icon.sky[1]}" stop-opacity=".3"/></linearGradient>`;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 96 96" width="${size}" height="${size}" role="img" aria-label="${icon.name}"><defs><linearGradient id="${u}-sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${icon.sky[0]}"/><stop offset="1" stop-color="${icon.sky[1]}"/></linearGradient><clipPath id="${u}-clip"><rect width="96" height="96" rx="4"/></clipPath>${frameFinish(u, 96, 96, 4).defs}${scene.defs}${air}</defs><g clip-path="url(#${u}-clip)"><rect width="96" height="96" fill="url(#${u}-sky)"/>${scene.body}<rect width="96" height="96" fill="url(#${u}-air)"/>${frameFinish(u,96,96,4).over}<rect width="96" height="96" fill="none" stroke="#000" stroke-opacity=".25" stroke-width="3" rx="4"/><rect x="1.5" y="1.5" width="93" height="93" rx="2.5" fill="none" stroke="url(#${u}-bevel)" stroke-width="1.5"/></g></svg>`;
}
