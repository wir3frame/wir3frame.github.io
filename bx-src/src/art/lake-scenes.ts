// Scenes for "The Day the Lake Went Out": the depth marks, a brass leaf, a wheel, and the lake's three endings.
import { type Hex } from "./paint";
import { type Scene, flame, glow, lin, seq } from "./scene-kit";

const f = (n: number) => n.toFixed(1);
const shape = (d: string, fill: string, stroke = "none", w = 1, more = "") => `<path d="${d}" fill="${fill}" stroke="${stroke}" stroke-width="${w}" stroke-linejoin="round" ${more}/>`;
const line = (d: string, c: Hex, w = 1, more = "") => shape(d, "none", c, w, `stroke-linecap="round" ${more}`);
const INK: Hex = "#1b1c26";

/** The far shore all the pictures share, with Highwater's quay and lamps on the left of it. */
const shore = (lit = false) =>
  shape("M0 50 L18 34 L34 44 L58 26 L82 42 L104 30 L128 45 L160 33 V66 H0Z", "#5d6f86") +
  shape("M0 56 Q30 46 62 55 T122 53 T160 50 V70 H0Z", "#54704f") +
  [8, 16, 25, 33]
    .map((x, i) => `${shape(`M${x} 56 V${50 - (i % 2) * 2} l3.5 -4 l3.5 4 V56Z`, "#e2d2ac", INK, 0.7)}${lit ? `<rect x="${x + 2.4}" y="52" width="2" height="2.4" fill="#ffd66e"/>` : ""}`)
    .join("");

/** A boat with her keel at x, y. `tip` is how far she leans, in degrees. */
const boat = (x: number, y: number, s: number, tip: number, sail: Hex | null, hull: Hex = "#9a4f34") =>
  `<g transform="translate(${x} ${y}) rotate(${tip}) scale(${s})">${line("M0 -6 V-32", "#4a2f1e", 1.8)}${sail ? shape("M1.5 -31 Q15 -20 12 -9 H1.5Z M-1.5 -28 L-10 -9 H-1.5Z", sail, INK, 0.8) : line("M0 -30 L12 -8 M0 -30 L-11 -8", "#6b5038", 0.7)}${shape("M-16 -8 H17 L11 0 H-10Z", hull, INK, 1.1)}${line("M-13 -5.4 H14", "#e6b176", 1)}</g>`;

/** Ripples left in mud, or on water. */
const ripples = (seed: string, y0: number, n: number, c: Hex, o = 0.6) => {
  const r = seq(seed);
  return `<g opacity="${o}">${Array.from({ length: n }, () => {
    const [x, y, w] = [r() * 150, y0 + r() * (118 - y0), 6 + r() * 14];
    return line(`M${f(x)} ${f(y)} q${f(w / 4)} -2 ${f(w / 2)} 0 t${f(w / 2)} 0`, c, 0.9);
  }).join("")}</g>`;
};

const day = (u: string) =>
  lin(`${u}-sky`, [
    [0, "#6fa3c8"],
    [0.6, "#c9dcd8"],
    [1, "#f3e2b8"],
  ]);
const sky = (u: string) => `<rect width="160" height="120" fill="url(#${u}-sky)"/>`;
const gull = (x: number, y: number, s = 1) => line(`M${x - 5 * s} ${y - 1} Q${x - 2} ${y - 4 * s} ${x} ${y} Q${x + 2} ${y - 4 * s} ${x + 5 * s} ${y - 1}`, "#fbfbf4", 1.3);

export const LAKE_SCENES: Record<string, Scene> = {
  lake_mark: {
    name: "The lake bed",
    about: "A tall marked post on bare mud, with stranded boats behind it",
    light: { x: 116, y: 26, c: "#ffe6ae", motes: "dust" },
    draw: (u) => ({
      defs:
        lin(`${u}-sky`, [
          [0, "#8a86a6"],
          [0.6, "#e0b48e"],
          [1, "#f5d9a0"],
        ]) +
        lin(`${u}-mud`, [
          [0, "#a58a68"],
          [1, "#4d3f3c"],
        ]) +
        glow(`${u}-sun`, "#fff0c0", 0.9),
      body: `${sky(u)}<circle cx="116" cy="28" r="34" fill="url(#${u}-sun)"/>${shore()}
${shape("M0 64 Q46 58 88 66 T160 62 V120 H0Z", `url(#${u}-mud)`)}${ripples("mark", 74, 30, "#e0bd8c", 0.45)}
${boat(34, 80, 0.8, 24, null)}${boat(136, 84, 0.95, -28, null, "#3f6672")}${boat(112, 72, 0.45, 18, null, "#6e7a44")}
${shape("M20 104 Q34 98 50 104 Q36 111 20 104Z M104 108 Q124 101 146 108 Q124 116 104 108Z", "#8fb2b8", "#54483f", 0.8)}
<ellipse cx="80" cy="110" rx="17" ry="4.5" fill="#2c2428" opacity=".5"/>${shape("M71 110 L73 26 L80 19 L87 26 L89 110Z", "#aeb0a6", INK, 1.6)}${shape("M80 19 L87 26 L89 110 H81Z", "#6f7376", "none", 0, 'opacity=".55"')}
${line("M72.6 44 H87.4 M72.3 58 H87.7 M72 72 H88 M71.6 86 H88.4", INK, 1.3)}${line("M73 34 H87", "#c4572f", 3)}${line("M75 91 q3 6 0 13 M84 88 q-3 8 1 16", "#4f7a4a", 2.4)}`,
    }),
  },
  lake_leaf: {
    name: "A brass leaf",
    about: "A piece of green brass, cut like part of a puzzle and covered in small letters",
    light: { x: 48, y: 24, c: "#ffdc90", motes: "dust" },
    draw: (u) => ({
      defs:
        lin(`${u}-dark`, [
          [0, "#14202c"],
          [1, "#30443f"],
        ]) +
        lin(`${u}-brass`, [
          [0, "#e2c579"],
          [0.5, "#8aa07a"],
          [1, "#3f7468"],
        ]) +
        glow(`${u}-lamp`, "#ffdc90", 0.65),
      body: `<rect width="160" height="120" fill="url(#${u}-dark)"/><circle cx="46" cy="26" r="78" fill="url(#${u}-lamp)"/>
${shape("M0 78 L160 66 V120 H0Z", "#4c352c")}${line("M0 90 L160 77 M0 107 L160 92", "#2c1d1c", 2)}
<ellipse cx="84" cy="99" rx="54" ry="9" fill="#120e14" opacity=".6"/>
<g transform="rotate(-7 80 60)">${shape("M34 24 H72 q-3 9 7 9 t7 -9 H124 V54 q-10 -3 -10 6 t10 6 V96 H92 q3 -10 -8 -10 t-8 10 H34 V66 q9 3 9 -6 t-9 -6Z", `url(#${u}-brass)`, INK, 2.2)}
${line("M37 27 H70 M89 27 H121 V51", "#fff0b4", 1.4)}
${[40, 47, 54, 61, 68, 75].map((y, i) => line(`M${i > 1 && i < 4 ? 50 : 42} ${y} H${i > 1 && i < 4 ? 108 : 117}`, "#22433f", 2, `stroke-dasharray="${3 + (i % 3)} 1.6 ${6 - (i % 2)} 2.2 2 1.4"`)).join("")}
${line("M56 88 q6 -5 12 0 t12 0", "#22433f", 1.6)}</g>`,
    }),
  },
  lake_wheel: {
    name: "A lakewrights' wheel",
    about: "A bronze wheel as wide as a street, half out of black mud, with small people pushing at it",
    light: { x: 30, y: 30, c: "#cfe6e2", motes: "dust" },
    draw: (u) => ({
      defs:
        lin(`${u}-sky`, [
          [0, "#26323f"],
          [0.7, "#6f8584"],
          [1, "#a8a88c"],
        ]) +
        lin(`${u}-bronze`, [
          [0, "#9cc2a4"],
          [0.5, "#4e8272"],
          [1, "#234840"],
        ]),
      body: `${sky(u)}${shape("M0 70 Q60 60 160 68 V120 H0Z", "#2c272d")}${ripples("wheel", 82, 20, "#7a7474", 0.5)}
<g fill="none" stroke-linecap="round"><ellipse cx="80" cy="70" rx="62" ry="38" stroke="${INK}" stroke-width="15"/><ellipse cx="80" cy="70" rx="62" ry="38" stroke="url(#${u}-bronze)" stroke-width="11"/><ellipse cx="80" cy="67" rx="62" ry="38" stroke="#c5e2c0" stroke-width="1.3" opacity=".7"/></g>
${Array.from({ length: 8 }, (_, i) => {
  const a = (i * Math.PI) / 4 + 0.3;
  return (
    line(`M${f(80 + 12 * Math.cos(a))} ${f(70 + 7 * Math.sin(a))} L${f(80 + 57 * Math.cos(a))} ${f(70 + 34 * Math.sin(a))}`, INK, 7) +
    line(`M${f(80 + 12 * Math.cos(a))} ${f(69 + 7 * Math.sin(a))} L${f(80 + 57 * Math.cos(a))} ${f(69 + 34 * Math.sin(a))}`, "#5b9080", 4)
  );
}).join("")}<ellipse cx="80" cy="69" rx="16" ry="10" fill="url(#${u}-bronze)" stroke="${INK}" stroke-width="2"/><ellipse cx="80" cy="67" rx="7" ry="4" fill="#15211f"/>
${shape("M0 98 Q44 88 84 101 T160 96 V120 H0Z", "#1f1b22")}
${[
  [34, 100, "#c4572f"],
  [43, 102, "#e2c579"],
  [52, 103, "#5d8fb4"],
  [112, 102, "#8a5aa0"],
  [121, 101, "#e0e0d0"],
  [130, 99, "#6e9a4e"],
]
  .map(([x, y, c]) => `${shape(`M${Number(x) - 3} ${y} l2 -11 h4 l2 11Z`, String(c), INK, 0.8)}<circle cx="${x}" cy="${Number(y) - 13.5}" r="2.6" fill="#e8b896" stroke="${INK}" stroke-width=".8"/>`)
  .join("")}`,
    }),
  },
  lake_full: {
    name: "The lake, come home",
    about: "Lake Orrin full again, with a village of boats afloat on it and lamps burning green below",
    light: { x: 112, y: 24, c: "#fff0c0", motes: "sparks" },
    draw: (u) => ({
      defs:
        day(u) +
        lin(`${u}-lake`, [
          [0, "#9fd0d4"],
          [0.4, "#3d86a0"],
          [1, "#123a56"],
        ]) +
        glow(`${u}-deep`, "#a6ffc4", 0.8) +
        glow(`${u}-sun`, "#fff6d0", 0.95),
      body: `${sky(u)}<circle cx="112" cy="24" r="30" fill="url(#${u}-sun)"/>${shore()}<rect y="60" width="160" height="60" fill="url(#${u}-lake)"/>${ripples("full", 64, 30, "#e6f6f0", 0.55)}
${[
  [30, 108],
  [48, 113],
  [70, 107],
  [96, 112],
  [118, 106],
  [138, 113],
]
  .map(
    ([x, y]) =>
      `<circle cx="${x}" cy="${y}" r="7" fill="url(#${u}-deep)"/>${shape(`M${x! - 4} ${y! + 4} v-5 l4 -4 l4 4 v5Z`, "#1c5060", "#0f2c40", 0.7, 'opacity=".8"')}<rect x="${x! - 1}" y="${y! - 1}" width="2" height="2.6" fill="#d8ffc8"/>`,
  )
  .join("")}
${boat(58, 76, 0.5, 2, "#f4ead0", "#3f6672")}${boat(100, 74, 0.45, -2, "#e8b04a")}${boat(134, 80, 0.7, 3, "#c4572f", "#6e7a44")}${boat(82, 92, 1, -3, "#fbf4e0")}${boat(26, 88, 0.8, 2, "#7fb0a0")}
${line("M82 60 L134 57 M58 60 L82 60", "#5a4a40", 0.6)}${gull(44, 20)}${gull(58, 28, 0.8)}${gull(76, 14, 0.7)}`,
    }),
  },
  lake_half: {
    name: "The lake, halfway",
    about: "A smaller lake with a beach and fields round it, and a donkey",
    light: { x: 112, y: 24, c: "#fff0c0", motes: "dust" },
    draw: (u) => ({
      defs:
        day(u) +
        lin(`${u}-lake`, [
          [0, "#a6d4d2"],
          [1, "#2d6f8c"],
        ]) +
        glow(`${u}-sun`, "#fff6d0", 0.95),
      body: `${sky(u)}<circle cx="112" cy="24" r="30" fill="url(#${u}-sun)"/>${shore()}${shape("M0 60 H160 V120 H0Z", "#8ea35a")}
${line("M4 70 L40 64 M2 78 L52 67 M0 87 L50 73 M112 66 L158 74 M116 71 L160 82", "#5f7a3a", 1.4)}
${shape("M22 92 Q70 62 134 72 Q170 82 160 120 H0 V108 Q8 98 22 92Z", "#e6cf98", "#a58a58", 1)}${shape("M40 98 Q82 74 134 82 Q164 92 160 120 H20 Q24 106 40 98Z", `url(#${u}-lake)`, "#d8f0e6", 1.6)}${ripples("half", 92, 14, "#eefaf2", 0.6)}
${boat(74, 98, 0.7, -2, "#fbf4e0")}${boat(120, 102, 0.85, 3, "#c4572f", "#3f6672")}${boat(34, 76, 0.55, 14, null, "#6e7a44")}${boat(112, 71, 0.4, -12, null)}
<g transform="translate(27 104)">${line("M-5 0 V8 M-2 0 V8 M6 0 V8 M9 0 V8", "#4f4a50", 1.8)}${shape("M-8 -5 Q2 -8 11 -4 L17 -12 L16 -18 L19 -13 L21 -18 L21 -12 L26 -8 L23 -5 L18 -5 L12 3 H-7Z", "#8a8488", INK, 1)}${shape("M-2 -6 H7 L8 0 H-3Z", "#c4572f", INK, 0.7)}</g>
${gull(50, 18)}${gull(66, 26, 0.8)}`,
    }),
  },
  lake_dry: {
    name: "The new valley",
    about: "Barley where the lake was, a slanting village, and a line of grey people coming up the road with lamps",
    light: { x: 34, y: 44, c: "#ffcf80", motes: "embers" },
    draw: (u) => ({
      defs:
        lin(`${u}-sky`, [
          [0, "#33395e"],
          [0.55, "#a2607a"],
          [1, "#f0ad6a"],
        ]) +
        lin(`${u}-corn`, [
          [0, "#d9ac4e"],
          [1, "#7a5a2c"],
        ]) +
        glow(`${u}-lamp`, "#c4ffd8", 0.75) +
        glow(`${u}-dusk`, "#ffd48a", 0.6),
      body: `${sky(u)}<circle cx="30" cy="48" r="44" fill="url(#${u}-dusk)"/>${shore(true)}${shape("M0 62 Q60 56 160 64 V120 H0Z", `url(#${u}-corn)`)}
${ripples("dry", 68, 46, "#f4d688", 0.6)}${boat(122, 78, 0.8, 16, null)}${boat(144, 84, 0.7, -12, null, "#3f6672")}${boat(102, 74, 0.5, 12, null, "#6e7a44")}
${shape("M22 60 Q40 74 62 82 Q104 96 118 120 H70 Q66 104 44 88 Q22 74 16 60Z", "#8d765a", "#54443a", 1)}
${[
  [30, 71, 0.5],
  [40, 78, 0.6],
  [52, 85, 0.75],
  [67, 93, 0.9],
  [84, 105, 1.1],
]
  .map(
    ([x, y, s]) =>
      `<g transform="translate(${x} ${y}) scale(${s})"><circle cx="9" cy="-9" r="11" fill="url(#${u}-lamp)"/>${shape("M-6 0 L-3 -15 H3 L6 0Z", "#6f8a90", INK, 1)}<circle cy="-18.5" r="3.6" fill="#b8ccc8" stroke="${INK}"/>${shape("M-5.5 -20.5 H5.5 M-3 -20.5 V-25 H3 V-20.5Z", "#2c3644", INK, 1)}${line("M3 -12 L9 -12 V-9", INK, 1)}</g>${flame(Number(x) + 9 * Number(s), Number(y) - 5 * Number(s), 0.22)}`,
  )
  .join("")}`,
    }),
  },
};
