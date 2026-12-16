// Shared drawing primitives for the village panorama and town interiors.
export const ink = "#101921",
  gold = "#e5be79",
  paper = "#f2e3c4",
  teal = "#8de5cd",
  rust = "#b45337";
export const many = (n: number, f: (i: number) => string) => Array.from({ length: n }, (_, i) => f(i)).join("");
export const g = (x: number, y: number, s: number, body: string, t = "") => `<g transform="translate(${x} ${y}) scale(${s}) ${t}">${body}</g>`;
export const path = (d: string, c = ink, l = "none", w = 1) => `<path d="${d}" fill="${c}" stroke="${l}" stroke-width="${w}"/>`;
export const line = (d: string, c = gold, w = 1) => path(d, "none", c, w);
export const r = (x: number, y: number, w: number, h: number, c: string, l = "none") =>
  `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${c}" stroke="${l}"/>`;
export const oval = (x: number, y: number, a: number, b: number, c: string, l = "none") =>
  `<ellipse cx="${x}" cy="${y}" rx="${a}" ry="${b}" fill="${c}" stroke="${l}"/>`;
export const url = (id: string) => "url(#" + id + ")";
export const grad = (id: string, ...cs: string[]) =>
  `<linearGradient id="${id}" x2="0" y2="1">${cs.map((c, i) => `<stop offset="${i / (cs.length - 1)}" stop-color="${c}"/>`).join("")}</linearGradient>`;
export const diamond = (x: number, y: number, s = 5, c = gold) => path(`M${x} ${y - s}l${s} ${s} -${s} ${s} -${s} -${s}Z`, c);
