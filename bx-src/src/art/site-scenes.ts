// The scene at a site's door (WILDERNESS-PLAN W6), one for each kind the site builder makes but the dungeon,
// which has the gate in scenes.ts: what the party sees before it goes in. Each has its own hour and weather.
import { type Hex } from "./paint";
import { type Scene, blocks, flame, glow, lin, seq } from "./scene-kit";

const f = (n: number) => n.toFixed(1);
const sky = (u: string, ...stops: [number, Hex][]) => lin(`${u}-sky`, stops);
const back = (u: string) => `<rect width="160" height="120" fill="url(#${u}-sky)"/>`;
const shape = (d: string, fill: string, stroke = "none", w = 1, more = "") => `<path d="${d}" fill="${fill}" stroke="${stroke}" stroke-width="${w}" ${more}/>`;
const line = (d: string, stroke: Hex, w = 1, more = "") => shape(d, "none", stroke, w, `stroke-linecap="round" ${more}`);

/** Far hills, one behind another. */
const hills = (y: number, far: Hex, near: Hex) =>
  shape(`M0 ${y} Q24 ${y - 16} 52 ${y - 5} Q84 ${y - 22} 114 ${y - 7} Q138 ${y - 17} 160 ${y - 4} V120 H0Z`, far) +
  shape(`M0 ${y + 9} Q36 ${y - 3} 76 ${y + 7} Q122 ${y - 5} 160 ${y + 8} V120 H0Z`, near);
const tufts = (seed: string, n: number, y: number, c: Hex) => {
  const r = seq(seed);
  return Array.from({ length: n }, () => {
    const [x, t, k] = [r() * 160, y + r() * (118 - y), 2.5 + r() * 3];
    return line(`M${f(x)} ${f(t)} l-1.4 ${f(-k)} M${f(x)} ${f(t)} l0.5 ${f(-k * 1.2)} M${f(x)} ${f(t)} l2 ${f(-k * 0.9)}`, c, 0.9);
  }).join("");
};
const stars = (seed: string, n: number, y: number) => {
  const r = seq(seed);
  return Array.from({ length: n }, () => `<circle cx="${f(r() * 160)}" cy="${f(r() * y)}" r="${f(0.4 + r() * 0.6)}" fill="#fff" opacity="${(0.35 + r() * 0.5).toFixed(2)}"/>`).join("");
};
const path = (c: Hex, x = 80, y = 92, w = 9) => shape(`M${x - w} ${y} H${x + w} Q${x + w + 8} ${(y + 120) / 2} ${x + 34} 120 H${x - 34} Q${x - w - 8} ${(y + 120) / 2} ${x - w} ${y}Z`, c);
const crow = (x: number, y: number, s = 1) =>
  line(`M${f(x - 5 * s)} ${f(y - 1.5 * s)} Q${f(x - 2.5 * s)} ${f(y - 4 * s)} ${x} ${y} Q${f(x + 2.5 * s)} ${f(y - 4 * s)} ${f(x + 5 * s)} ${f(y - 1.5 * s)}`, "#14141c", 1.2 * s);
const rock = (x: number, y: number, w: number, h: number, c: Hex) =>
  shape(`M${f(x - w)} ${y} L${f(x - w * 0.8)} ${f(y - h * 0.65)} L${f(x - w * 0.2)} ${f(y - h)} L${f(x + w * 0.55)} ${f(y - h * 0.8)} L${f(x + w)} ${y}Z`, c, "#1a1a20", 0.9) +
  shape(`M${f(x - w * 0.8)} ${f(y - h * 0.65)} L${f(x - w * 0.2)} ${f(y - h)} L${f(x + w * 0.55)} ${f(y - h * 0.8)} L${f(x)} ${f(y - h * 0.55)}Z`, "#ffffff", "none", 0, 'opacity="0.14"');
const pine = (x: number, y: number, s: number, c: Hex) =>
  line(`M${x} ${y} V${f(y - 6 * s)}`, "#2a1c14", 2 * s) +
  [0, 1, 2]
    .map((i) => shape(`M${f(x - (9 - i * 2.2) * s)} ${f(y - (5 + i * 7) * s)} L${x} ${f(y - (17 + i * 7) * s)} L${f(x + (9 - i * 2.2) * s)} ${f(y - (5 + i * 7) * s)}Z`, c, "#101812", 0.5))
    .join("");
const battlements = (x0: number, x1: number, y: number, c: Hex, w = 5) => {
  let out = "";
  for (let x = x0; x + w <= x1 + 0.1; x += w * 1.75) out += `<rect x="${f(x)}" y="${f(y - w)}" width="${w}" height="${w + 0.5}" fill="${c}" stroke="#22242c" stroke-width="0.7"/>`;
  return out;
};
const slit = (x: number, y: number, lit = false) => `<rect x="${x - 1.2}" y="${y}" width="2.4" height="7" rx="1" fill="${lit ? "#ffcf6a" : "#12121a"}"/>`;

export const SITE_SCENES: Record<string, Scene> = {
  site_ruin: {
    name: "Ruin",
    about: "Roofless walls and a broken arch, with crows over them",
    light: { x: 104, y: 40, c: "#ffe2a8", motes: "dust" },
    draw: (u) => ({
      defs: sky(u, [0, "#6d86a8"], [0.6, "#d8b48c"], [1, "#f0d2a0"]) + glow(`${u}-sun`, "#fff0c0", 0.9),
      body: `${back(u)}<circle cx="104" cy="40" r="34" fill="url(#${u}-sun)"/>${hills(62, "#8a8a98", "#6d7a5a")}
${shape("M14 98 V46 L22 42 L27 50 L36 38 V56 L44 60 V98Z", "#8b8577", "#3a3832", 1.2)}${blocks(16, 62, 43, 97, "#9a9484", 8, "ru1")}${shape("M23 78 V68 Q28 61 33 68 V78Z", "#d8b48c", "#3a3832", 1)}
${shape("M112 98 V58 L118 52 L124 60 L131 44 L138 48 V34 L146 38 V98Z", "#8b8577", "#3a3832", 1.2)}${blocks(114, 64, 145, 97, "#9a9484", 8, "ru2")}
${shape("M56 98 V58 Q80 26 104 58 V98 H95 V61 Q80 41 65 61 V98Z", "#a39b88", "#3a3832", 1.2)}${line("M65 61 Q80 41 95 61 M60 70 H65 M60 84 H65 M95 70 H102 M95 84 H102 M69 44 L73 52 M91 44 L87 52 M80 38 V46", "#4a463c", 1)}
${shape("M0 96 Q50 90 160 95 V120 H0Z", "#5f6b42")}${path("#a08c66", 80, 97, 11)}
${rock(42, 104, 9, 7, "#8b8577")}${rock(118, 108, 11, 8, "#7d776a")}${rock(60, 112, 6, 5, "#9a9484")}
${line("M36 56 Q42 66 38 78 Q46 84 42 96 M138 48 Q130 60 136 72 Q128 82 133 94", "#3f6a38", 2.2)}${line("M39 70 l5 -2 M40 82 l-5 -2 M134 66 l-5 -2 M133 80 l6 -2", "#5a8a48", 2)}
${tufts("ruin", 26, 100, "#46552f")}${crow(60, 26)}${crow(74, 18, 0.8)}${crow(48, 34, 0.7)}${crow(131, 40, 0.8)}`,
    }),
  },
  site_lair: {
    name: "Lair",
    about: "A cave mouth with eyes in it, and bones before the door",
    light: { x: 80, y: 40, c: "#c8d4ff", motes: "dust" },
    draw: (u) => ({
      defs:
        sky(u, [0, "#161c36"], [1, "#4a4a72"]) +
        lin(`${u}-crag`, [
          [0, "#5a5a66"],
          [1, "#25252e"],
        ]) +
        glow(`${u}-moon`, "#dfe8ff", 0.5),
      body: `${back(u)}${stars("lair", 26, 40)}<circle cx="130" cy="22" r="26" fill="url(#${u}-moon)"/><circle cx="130" cy="22" r="9" fill="#e8ecf8"/><circle cx="127" cy="20" r="2" fill="#c4cade"/>
${shape("M0 120 V56 L16 40 L30 46 L46 22 L66 30 L82 14 L102 30 L118 28 L134 50 L148 48 L160 62 V120Z", `url(#${u}-crag)`, "#15151c", 1.2)}
${line("M46 22 L52 44 L44 58 M82 14 L78 34 M102 30 L108 50 L104 60 M118 28 L122 46 M16 40 L22 60 L16 78 M134 50 L138 74", "#15151c", 1.2)}${line("M30 46 L46 22 L66 30 L82 14 L102 30 L118 28", "#8a8a9a", 1)}
${shape("M46 102 Q42 74 58 62 Q70 50 88 54 Q112 60 114 102Z", "#0a090e", "#3a3a44", 2.4)}
${shape("M58 62 L63 74 L67 59Z M74 54 L78 68 L83 54Z M94 57 L96 71 L102 62Z", "#4a4a56", "#15151c", 0.8)}
<g fill="#ffd23f"><ellipse cx="72" cy="83" rx="3.4" ry="2"/><ellipse cx="86" cy="83" rx="3.4" ry="2"/><ellipse cx="99" cy="92" rx="1.9" ry="1.2" opacity="0.8"/><ellipse cx="106" cy="92" rx="1.9" ry="1.2" opacity="0.8"/></g><path d="M72 81.2 v3.6 M86 81.2 v3.6 M99 91 v2 M106 91 v2" stroke="#0a090e" stroke-width="1.1"/>
${shape("M0 101 Q80 95 160 102 V120 H0Z", "#33302e")}
${line("M58 112 L70 108 M94 110 L104 114 M34 110 L42 112", "#ded6c0", 2.6)}<g fill="#ded6c0"><circle cx="57" cy="111" r="1.9"/><circle cx="58" cy="114" r="1.7"/><circle cx="71" cy="107" r="1.8"/><circle cx="105" cy="113" r="1.8"/><circle cx="93" cy="109" r="1.7"/></g>
${shape("M76 112 Q76 104 83 104 Q90 104 90 111 L88 115 H79Z", "#e8e0ca", "#5a5446", 0.8)}<circle cx="80.5" cy="110" r="1.8" fill="#1a1612"/><circle cx="86" cy="110" r="1.8" fill="#1a1612"/><path d="M81 114 v2 M83.5 114 v2 M86 114 v2" stroke="#5a5446" stroke-width="0.8"/>
${rock(24, 106, 12, 11, "#4a4a56")}${rock(134, 107, 14, 13, "#4a4a56")}${tufts("lair", 14, 106, "#4a5040")}`,
    }),
  },
  site_fort: {
    name: "Fort",
    about: "A palisade of sharpened logs with a gate and watchtowers",
    light: { x: 80, y: 78, c: "#ffb35c", motes: "embers" },
    draw: (u) => {
      const log = (x: number, top: number, w = 7) =>
        shape(`M${x} 100 V${top + 7} L${x + w / 2} ${top} L${x + w} ${top + 7} V100Z`, "#7a5836", "#2c1d10", 1) + line(`M${x + w * 0.32} ${top + 12} V96`, "#a07a4c", 0.9);
      const r = seq("fort");
      const logs = Array.from({ length: 23 }, (_, i) => i * 7)
        .filter((x) => x < 60 || x > 92)
        .map((x) => log(x, 55 + r() * 4))
        .join("");
      const tower = (x: number) =>
        `${line(`M${x - 10} 100 L${x - 6} 38 M${x + 10} 100 L${x + 6} 38 M${x - 9} 82 L${x + 8} 62 M${x + 9} 82 L${x - 8} 62`, "#4c341f", 2.8)}${shape(`M${x - 13} 42 H${x + 13} V28 H${x - 13}Z`, "#6d4d2e", "#24170c", 1.1)}${line(`M${x - 8} 29 V41 M${x - 3} 29 V41 M${x + 3} 29 V41 M${x + 8} 29 V41`, "#3a2614", 0.8)}${shape(`M${x - 17} 22 L${x} 8 L${x + 17} 22Z`, "#8f7440", "#2e2210", 1.1)}${line(`M${x - 11} 28 V21 M${x + 11} 28 V21`, "#4c341f", 2)}`;
      return {
        defs: sky(u, [0, "#4c5f86"], [0.55, "#c08a72"], [1, "#f0b878"]) + glow(`${u}-fire`, "#ffb35c", 0.6),
        body: `${back(u)}${hills(64, "#7a6f82", "#5d6248")}${line("M112 58 Q106 44 114 34 Q122 24 116 6", "#e8dccb", 6, 'opacity="0.35"')}${tower(30)}${tower(130)}${logs}
<rect x="60" y="48" width="33" height="6" fill="#5a3f24" stroke="#24170c"/><path d="M58 100 V46 H64 V100Z M89 100 V46 H95 V100Z" fill="#69492b" stroke="#24170c"/>
${shape("M64 100 V56 H89 V100Z", "#1a1210")}${shape("M64 100 V56 L73 60 V103Z", "#7d5a36", "#24170c")}${line("M64 68 L73 70 M64 86 L73 88 M68.5 59 V101", "#2c1d10", 1.2)}<circle cx="80" cy="86" r="17" fill="url(#${u}-fire)"/>${flame(80, 96, 0.8)}
${line("M76 46 V30", "#4c341f", 1.8)}${shape("M77 30 L96 33 L88 37 L96 42 L77 41Z", "#a02c28", "#3a100e", 0.9)}<circle cx="83" cy="35.5" r="2.4" fill="#efe6cf"/>
${shape("M0 99 Q80 95 160 99 V120 H0Z", "#5c5836")}${path("#8a6f4a", 78, 100, 13)}${line("M14 116 L25 102 M20 116 L15 103 M132 116 L145 102 M140 117 L134 103", "#5a3f24", 2.6)}${tufts("fort", 20, 104, "#474a28")}`,
      };
    },
  },
  site_keep: {
    name: "Keep",
    about: "A square tower behind a curtain wall and a gatehouse",
    light: { x: 80, y: 30, c: "#fff0c8", motes: "dust" },
    draw: (u) => ({
      defs:
        sky(u, [0, "#5a88b8"], [0.7, "#bcd4e0"], [1, "#e8e4cc"]) +
        lin(
          `${u}-tower`,
          [
            [0, "#a2a2a0"],
            [1, "#6e7078"],
          ],
          true,
        ),
      body: `${back(u)}<g fill="#fff" opacity="0.6"><ellipse cx="28" cy="24" rx="18" ry="5"/><ellipse cx="38" cy="20" rx="11" ry="5"/><ellipse cx="136" cy="32" rx="16" ry="4"/></g>${hills(64, "#8fa3a4", "#6f8a58")}
${shape("M58 92 V22 H102 V92Z", `url(#${u}-tower)`, "#2c2e36", 1.3)}${blocks(60, 28, 101, 76, "#a8a8a4", 9, "kp1")}${battlements(56, 105, 22, "#96979a", 6)}${shape("M55 22 H105 V26 H55Z", "#85868c", "#2c2e36", 0.9)}
${slit(70, 34)}${slit(90, 34, true)}${slit(70, 54, true)}${slit(90, 54)}${line("M80 17 V2", "#3a3a44", 1.6)}${shape("M81 2 L99 5 L92 9 L99 13 L81 13Z", "#2f5f9c", "#142a48", 0.9)}
${shape("M4 100 V66 H62 V100Z M98 100 V66 H156 V100Z", "#85868a", "#2c2e36", 1.2)}${blocks(5, 70, 61, 99, "#94958f", 8, "kp2")}${blocks(99, 70, 155, 99, "#94958f", 8, "kp3")}${battlements(4, 60, 66, "#85868a")}${battlements(103, 158, 66, "#85868a")}
${[60, 100].map((x) => `${shape(`M${x - 9} 102 V54 H${x + 9} V102Z`, "#97989a", "#2c2e36", 1.2)}${blocks(x - 8, 58, x + 8, 100, "#a4a5a0", 8, `kp${x}`)}${battlements(x - 10, x + 11, 54, "#97989a", 4.6)}${slit(x, 70)}`).join("")}
${shape("M69 102 V78 Q80 64 91 78 V102Z", "#15151c", "#2c2e36", 1.6)}${line("M74 74 V94 M80 70 V95 M86 74 V94 M70 82 H90 M70 90 H90", "#5a4a34", 1.5)}
${shape("M0 100 Q80 96 160 100 V120 H0Z", "#6d8447")}${path("#b8a47c", 80, 101, 11)}${pine(16, 112, 0.9, "#355236")}${pine(148, 114, 1, "#355236")}${tufts("keep", 18, 105, "#4e6432")}`,
    }),
  },
  site_temple: {
    name: "Temple",
    about: "Steps and pillars before a pair of shut doors",
    light: { x: 80, y: 70, c: "#ffd98a", motes: "dust" },
    draw: (u) => ({
      defs:
        sky(u, [0, "#2c2a54"], [0.6, "#8a5a7c"], [1, "#e0a07c"]) +
        glow(`${u}-lamp`, "#ffd98a", 0.7) +
        lin(
          `${u}-col`,
          [
            [0, "#f0e6cc"],
            [0.5, "#cbbd9c"],
            [1, "#8d8068"],
          ],
          true,
        ),
      body: `${back(u)}${stars("temple", 14, 24)}${hills(66, "#5c4c6c", "#46503f")}
${shape("M22 44 L80 14 L138 44Z", "#d2c5a4", "#4a4234", 1.4)}${shape("M36 41 L80 19 L124 41Z", "#a89a7c", "#5a5040", 0.9)}<circle cx="80" cy="33" r="6.5" fill="#e8c25a" stroke="#5a4418"/>${Array.from({ length: 8 }, (_, i) => line(`M${f(80 + 8 * Math.cos((i * Math.PI) / 4))} ${f(33 + 8 * Math.sin((i * Math.PI) / 4))} L${f(80 + 11 * Math.cos((i * Math.PI) / 4))} ${f(33 + 11 * Math.sin((i * Math.PI) / 4))}`, "#e8c25a", 1.4)).join("")}
<rect x="20" y="44" width="120" height="7" fill="#e0d4b4" stroke="#4a4234"/><rect x="28" y="51" width="104" height="46" fill="#3a3034"/>${blocks(29, 52, 131, 96, "#564a4c", 9, "tm")}
<circle cx="80" cy="74" r="30" fill="url(#${u}-lamp)"/>${shape("M66 97 V62 Q80 50 94 62 V97Z", "#7a4c2a", "#2a180c", 1.8)}${line("M80 55 V97 M70 66 H78 M82 66 H90 M70 82 H78 M82 82 H90", "#3a2212", 1.3)}<circle cx="77" cy="77" r="1.5" fill="#e8c25a"/><circle cx="83" cy="77" r="1.5" fill="#e8c25a"/>
${[30, 48, 104, 122].map((x) => `<rect x="${x}" y="54" width="9" height="41" fill="url(#${u}-col)" stroke="#4a4234"/>${line(`M${x + 3} 57 V93 M${x + 6} 57 V93`, "#8d8068", 0.7)}<rect x="${x - 2}" y="50" width="13" height="4.5" fill="#e8dcbc" stroke="#4a4234" stroke-width="0.9"/><rect x="${x - 2}" y="93" width="13" height="4.5" fill="#e8dcbc" stroke="#4a4234" stroke-width="0.9"/>`).join("")}
${[0, 1, 2, 3].map((i) => `<rect x="${22 - i * 5}" y="${97 + i * 4.5}" width="${116 + i * 10}" height="4.7" fill="${["#ddd0ae", "#cdbf9d", "#bcae8c", "#ab9d7d"][i]}" stroke="#4a4234" stroke-width="0.8"/>`).join("")}
${[60, 100].map((x) => `${shape(`M${x - 4} 97 L${x - 2} 87 H${x + 2} L${x + 4} 97Z`, "#6a5a3a", "#2a2212", 0.8)}${flame(x, 87, 0.55)}`).join("")}${shape("M0 115 H160 V120 H0Z", "#3e4434")}`,
    }),
  },
  site_tower: {
    name: "Tower",
    about: "One tall tower on a crag, with a light at the top",
    light: { x: 80, y: 24, c: "#9affd8", motes: "sparks" },
    draw: (u) => ({
      defs:
        sky(u, [0, "#10142c"], [0.7, "#3a3a6a"], [1, "#6a5a86"]) +
        glow(`${u}-top`, "#8affd0", 0.8) +
        lin(
          `${u}-stone`,
          [
            [0, "#8a8c9a"],
            [1, "#3e4052"],
          ],
          true,
        ),
      body: `${back(u)}${stars("tower", 34, 60)}${hills(82, "#2c2c4c", "#23283a")}${line("M20 2 L28 16 L22 19 L34 38", "#dfe8ff", 1.4, 'opacity="0.75"')}<circle cx="80" cy="26" r="40" fill="url(#${u}-top)"/>
${shape("M66 98 L70 30 H90 L94 98Z", `url(#${u}-stone)`, "#14141e", 1.4)}${blocks(71, 38, 89, 96, "#777a8c", 7, "tw")}${shape("M64 34 H96 L93 27 H67Z", "#6a6c7e", "#14141e", 1.1)}${shape("M66 27 V18 H94 V27Z", "#7d8092", "#14141e", 1.1)}
${[70, 77, 84].map((x) => `<rect x="${x}" y="19.5" width="5.5" height="7" rx="2.6" fill="#b8ffe4" stroke="#14141e" stroke-width="0.8"/>`).join("")}${shape("M61 19 L80 -6 L99 19Z", "#3a4a7a", "#14141e", 1.3)}${line("M80 -4 L74 18 M80 -4 L87 18", "#5c70a8", 0.9)}
${[
  [78, 44, 0],
  [84, 58, 1],
  [76, 71, 0],
]
  .map(([x, y, lit]) => slit(x!, y!, !!lit))
  .join("")}${shape("M74 100 V87 Q80 79 86 87 V100Z", "#1a1410", "#14141e", 1.3)}${line("M80 84 V99", "#4a3420", 1)}
${shape("M34 120 L44 104 L58 98 L70 96 H92 L106 100 L118 108 L128 120Z", "#3c3e4c", "#14141e", 1.2)}${line("M58 98 L54 110 M106 100 L108 114 M44 104 L46 114", "#22242e", 1.2)}${line("M80 100 Q92 106 78 111 Q66 115 74 120", "#8c8a90", 2.6)}
${pine(18, 116, 1, "#1c2c2c")}${pine(144, 117, 1.15, "#1c2c2c")}${pine(131, 112, 0.7, "#243634")}${crow(112, 34, 0.8)}${crow(122, 27, 0.6)}`,
    }),
  },
  site_cave: {
    name: "Cave",
    about: "A low cave mouth beside a waterfall, hung with ferns",
    light: { x: 112, y: 70, c: "#d8f4ff", motes: "sparks" },
    draw: (u) => ({
      defs:
        sky(u, [0, "#86b0c4"], [1, "#d8e4cc"]) +
        lin(`${u}-rock`, [
          [0, "#8a8878"],
          [1, "#4a4c46"],
        ]) +
        lin(`${u}-fall`, [
          [0, "#f4fcff"],
          [1, "#8cc4d8"],
        ]),
      body: `${back(u)}${shape("M0 120 V22 L18 12 L42 18 L60 6 L92 14 L112 8 L138 20 L160 14 V120Z", `url(#${u}-rock)`, "#2a2c28", 1.2)}
${line("M18 12 L24 36 L14 58 M42 18 L46 40 M60 6 L64 28 L58 40 M92 14 L88 34 M138 20 L142 48 L136 66 M0 60 L16 66", "#3a3c36", 1.2)}${shape("M0 24 L18 12 L42 18 L60 6 L92 14 L112 8 L138 20 L160 14 V21 L138 27 L112 15 L92 21 L60 13 L42 25 L18 19 L0 31Z", "#5c8a48", "#2f4a26", 0.8)}
${shape("M32 102 Q30 72 48 62 Q66 54 84 66 Q94 76 92 102Z", "#0c0e12", "#3a3c36", 2.2)}${shape("M44 65 L48 78 L52 61Z M62 58 L65 74 L70 59Z M78 63 L79 73 L85 68Z", "#6a6a5e", "#2a2c28", 0.8)}${line("M42 102 Q62 88 84 102", "#22262c", 3)}
${shape("M106 17 H120 L123 96 H102Z", `url(#${u}-fall)`)}${line("M109 20 L107 92 M113 18 V94 M117 20 L119 92", "#ffffff", 1.1, 'opacity="0.8"')}${shape("M88 101 Q112 90 142 101 L160 106 V120 H70 Q92 112 88 101Z", "#5e9cb4", "#2c5466", 1)}<g fill="#fff" opacity="0.75"><ellipse cx="112" cy="97" rx="14" ry="3.4"/><ellipse cx="102" cy="99" rx="6" ry="2.2"/><ellipse cx="124" cy="100" rx="6" ry="2"/></g>${line("M96 110 H114 M122 113 H142 M106 116 H122", "#b8e0ec", 1)}
${shape("M0 102 Q50 98 88 102 Q92 112 74 120 H0Z", "#64804a", "#2f4a26", 0.9)}${[
        [36, 66],
        [54, 58],
        [76, 60],
        [90, 72],
      ]
        .map(([x, y]) => line(`M${x} ${y} q-4 6 -6 12 M${x} ${y} q0 7 -1 13 M${x} ${y} q4 6 5 11`, "#3f7038", 1.6))
        .join("")}${rock(20, 108, 11, 9, "#7a7a6c")}${rock(144, 110, 10, 9, "#6a6c62")}${tufts("cave", 18, 105, "#40602e")}`,
    }),
  },
  site_mine: {
    name: "Mine",
    about: "A timbered adit with rails, a cart and a lantern",
    light: { x: 104, y: 66, c: "#ffc86a", motes: "dust" },
    draw: (u) => ({
      defs:
        sky(u, [0, "#7a8494"], [1, "#d2bfa0"]) +
        lin(`${u}-hill`, [
          [0, "#8a7458"],
          [1, "#4a3c2e"],
        ]) +
        glow(`${u}-lamp`, "#ffc86a", 0.75),
      body: `${back(u)}${shape("M0 120 V52 L20 40 L40 44 L66 20 L94 16 L118 34 L140 32 L160 50 V120Z", `url(#${u}-hill)`, "#2a2018", 1.2)}${line("M66 20 L62 40 M94 16 L98 34 M20 40 L26 66 M140 32 L134 60 M118 34 L122 50", "#3a2e22", 1.2)}
${shape("M52 102 V52 H108 V102Z", "#0c0a0a")}${shape("M62 100 V60 H98 V100Z", "none", "#3a2a1a", 3)}${shape("M69 99 V67 H91 V99Z", "none", "#2a1e14", 2.2)}
${shape("M48 104 L52 50 H60 L58 104Z M102 104 L100 50 H108 L112 104Z", "#86623c", "#2a1a0c", 1.2)}${shape("M42 52 V42 H118 V52Z", "#93703f", "#2a1a0c", 1.3)}${line("M46 47 H70 M80 45 H112 M54 60 L55 96 M105 60 L106 96", "#5a3e22", 1)}${line("M60 60 L68 52 M100 60 L92 52", "#6a4a2a", 3.4)}<rect x="64" y="34" width="32" height="11" fill="#c8a878" stroke="#2a1a0c" transform="rotate(-4 80 40)"/>${line("M69 40 H84 M70 43 H91", "#4a3420", 1.1, 'transform="rotate(-4 80 40)"')}
<circle cx="104" cy="68" r="22" fill="url(#${u}-lamp)"/>${line("M104 54 V62", "#1a1410", 1.2)}<rect x="100.5" y="62" width="7" height="10" rx="1.4" fill="#ffe09a" stroke="#1a1410" stroke-width="1.3"/>
${shape("M0 102 H160 V120 H0Z", "#6a5642")}${[104, 108.5, 114].map((y, i) => line(`M${60 - i * 6} ${y} H${100 + i * 6}`, "#4a3420", 2.6)).join("")}${line("M70 100 L54 120 M90 100 L106 120", "#a8a8b0", 2)}
${shape("M16 92 H46 L42 108 H20Z", "#6c7078", "#1c1e24", 1.4)}${line("M18 97 H44", "#94989f", 1.1)}${shape("M18 92 L24 85 L30 88 L36 83 L44 92Z", "#8a6a48", "#2a1a0c", 0.9)}<g fill="#3a3c44" stroke="#14161a"><circle cx="24" cy="110" r="4"/><circle cx="38" cy="110" r="4"/></g>
${line("M132 112 L142 90", "#7a5a34", 2.6)}${line("M133 92 Q143 86 151 94", "#a8acb4", 2.6)}${rock(120, 113, 8, 7, "#8a7458")}${rock(150, 115, 10, 10, "#7a6650")}`,
    }),
  },
  site_barrow: {
    name: "Barrow",
    about: "A green mound with a stone doorway, ringed with standing stones",
    light: { x: 80, y: 60, c: "#cfe6ff", motes: "dust" },
    draw: (u) => {
      const stone = (x: number, y: number, h: number, lean = 0) =>
        shape(`M${x - 5} ${y} L${x - 4 + lean} ${y - h * 0.9} Q${x + lean} ${y - h - 2} ${x + 4 + lean} ${y - h * 0.85} L${x + 5} ${y}Z`, "#8c8e92", "#26282e", 1.1) +
        line(`M${x - 2 + lean * 0.6} ${y - h * 0.75} L${x - 2} ${y - 3}`, "#b8bac0", 1);
      return {
        defs:
          sky(u, [0, "#3a4a64"], [0.6, "#8aa0a8"], [1, "#d0d4c0"]) +
          lin(`${u}-mound`, [
            [0, "#6f8a4c"],
            [1, "#3c5030"],
          ]) +
          lin(`${u}-mist`, [
            [0, "#e8f0f0", 0],
            [0.5, "#e8f0f0", 0.55],
            [1, "#e8f0f0", 0],
          ]),
        body: `${back(u)}<circle cx="122" cy="24" r="8" fill="#f0f0e0" opacity="0.85"/>${hills(74, "#74868c", "#5c7058")}${stone(18, 86, 20, 1)}${stone(142, 86, 22, -2)}
${shape("M14 104 Q26 40 80 36 Q134 40 146 104Z", `url(#${u}-mound)`, "#22301a", 1.3)}${line("M36 78 Q50 52 72 46 M100 48 Q120 58 128 82", "#8aa85e", 1.3, 'opacity="0.7"')}
${shape("M58 104 V72 L66 70 V104Z M94 104 V70 L102 72 V104Z", "#9a9c9e", "#26282e", 1.3)}${shape("M52 72 L56 62 L104 60 L109 71 L104 74 H56Z", "#a8aaac", "#26282e", 1.4)}${shape("M66 104 V73 H94 V104Z", "#0a0a10")}${line("M66 88 H94", "#1c1c26", 1)}
<g fill="none" stroke="#5a5c62" stroke-width="1.2"><path d="M76 67 a3 3 0 1 1 3 -3 a5 5 0 0 1 -5 4 M88 67 a3 3 0 1 0 -3 -3 a5 5 0 0 0 5 4"/></g>${shape("M98 104 L104 80 Q112 76 116 84 L118 106Z", "#86888c", "#26282e", 1.3)}
${shape("M0 102 Q80 97 160 102 V120 H0Z", "#4c6238")}${path("#8a8a6a", 80, 103, 12)}${stone(34, 112, 19, -2)}${stone(130, 114, 21, 2)}<rect y="84" width="160" height="26" fill="url(#${u}-mist)"/>${tufts("barrow", 26, 106, "#34482a")}${crow(36, 30, 0.8)}`,
      };
    },
  },
  site_shrine: {
    name: "Wayside shrine",
    about: "A small stone chapel under a tree, its lamp lit",
    light: { x: 80, y: 66, c: "#ffe09a", motes: "dust" },
    draw: (u) => ({
      defs: sky(u, [0, "#7aa8c0"], [0.7, "#e4d8a8"], [1, "#f4e8c0"]) + glow(`${u}-lamp`, "#ffe09a", 0.8),
      body: `${back(u)}${hills(70, "#94aa94", "#7a9458")}${line("M126 104 Q122 76 130 52 M127 72 Q118 62 112 56 M128 66 Q138 56 144 52", "#54402a", 5)}<g fill="#5c8a44" stroke="#2c4a22"><ellipse cx="112" cy="46" rx="19" ry="14"/><ellipse cx="142" cy="42" rx="20" ry="16"/><ellipse cx="127" cy="28" rx="23" ry="17"/></g><g fill="#84b05c" opacity="0.75"><ellipse cx="121" cy="22" rx="12" ry="6"/><ellipse cx="107" cy="41" rx="9" ry="5"/><ellipse cx="144" cy="35" rx="10" ry="5"/></g>
${shape("M52 102 V62 H108 V102Z", "#d8ccb0", "#4a4030", 1.3)}${blocks(53, 63, 107, 101, "#e2d8be", 8, "sh")}${shape("M44 64 L80 32 L116 64Z", "#8a4a38", "#3a1c14", 1.4)}${line("M54 58 H106 M63 50 H97 M71 43 H89", "#5e2e22", 1)}${line("M80 32 V20 M75 24 H85", "#c8a448", 2.2)}
<circle cx="80" cy="76" r="24" fill="url(#${u}-lamp)"/>${shape("M69 102 V76 Q80 64 91 76 V102Z", "#2c2018", "#4a4030", 1.5)}${shape("M75 100 V88 Q75 82 80 82 Q85 82 85 88 V100Z", "#e8e0cc", "#5a5040", 0.8)}<circle cx="80" cy="79" r="3" fill="#e8e0cc" stroke="#5a5040" stroke-width="0.8"/>${line("M98 70 V74", "#2a2018", 1.2)}<rect x="95" y="74" width="6" height="8" rx="1.4" fill="#fff0b0" stroke="#2a2018" stroke-width="1.1"/>
${shape("M0 101 Q80 97 160 101 V120 H0Z", "#7a9450")}${path("#c8b48c", 80, 102, 10)}${shape("M58 110 Q64 116 70 110 L68 107 H60Z", "#a8a294", "#4a4438", 1)}${tufts("shrine", 18, 104, "#54703a")}
${[
  [24, 110, "#d85a6a"],
  [32, 114, "#f0c84a"],
  [40, 108, "#e8e0f0"],
  [118, 113, "#d85a6a"],
  [128, 110, "#f0c84a"],
  [138, 115, "#e8e0f0"],
  [16, 115, "#f0c84a"],
]
  .map(([x, y, c]) => `${line(`M${x} ${y} v4`, "#3a5a2a", 0.9)}<circle cx="${x}" cy="${y}" r="1.9" fill="${c}"/>`)
  .join("")}`,
    }),
  },
};
