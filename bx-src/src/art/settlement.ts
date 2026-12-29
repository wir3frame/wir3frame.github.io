// A settlement's panorama, put together from its size, the ground it stands on and what stands in it
// (WILDERNESS-PLAN W5). The pieces are the ones BX's own towns are drawn with (expedition-towns.ts).
import type { Ground, Look, Size } from "../module/settlement";
import { appleTree, arch, birds, cottage, cypress, glow, lamp, parts, pennant, sail } from "./expedition-towns";
import { skyAt, skyRect } from "./backdrops";
import { uid } from "./paint";
import { diamond, gold, g, grad, ink, line, many, oval, paper, path, r, rust, url } from "./scenery";

interface Country {
  far: string;
  near: string;
  ground: [string, string, string];
  road: string;
  roofs: string[];
  walls: string[];
}
const COUNTRY: Record<Ground, Country> = {
  grassland: { far: "#80936a", near: "#526543", ground: ["#9ba348", "#5a752f", "#263623"], road: "#c89754", roofs: ["#993f30", "#73442a", "#a8763a"], walls: ["#edcd95", "#e4d3b0"] },
  forest: { far: "#4e6e5a", near: "#28473a", ground: ["#7d8f47", "#3f5c30", "#1b2c20"], road: "#a07c4c", roofs: ["#5c4a2c", "#4d5b34", "#7a4a2c"], walls: ["#d9bd8a", "#c9a878"] },
  hills: { far: "#7d8a78", near: "#5d6a4a", ground: ["#a4a05a", "#6c7440", "#2f3826"], road: "#c2a06c", roofs: ["#5b6472", "#7a4a38", "#4d5663"], walls: ["#d8cbb0", "#c4b79c"] },
  mountains: { far: "#7f8ca0", near: "#4d586a", ground: ["#8c8f80", "#5c6158", "#2a2f30"], road: "#b0a288", roofs: ["#364256", "#4a4f5c", "#5a4238"], walls: ["#c8c2b4", "#aaa79c"] },
  swamp: { far: "#6f8478", near: "#40584a", ground: ["#71803e", "#40562f", "#1a2a22"], road: "#8a7048", roofs: ["#6b5a34", "#54492f", "#7a6a3e"], walls: ["#c2ab7c", "#a99870"] },
  desert: { far: "#d2a878", near: "#b07c50", ground: ["#f0c884", "#d09a5c", "#85552f"], road: "#f4dcaa", roofs: ["#b8683e", "#c98a52", "#9c4f34"], walls: ["#f2dcae", "#e6c48c"] },
  snow: { far: "#9fb2cc", near: "#6d84a4", ground: ["#e9f1f6", "#b4c8df", "#7d93b2"], road: "#a1b3cd", roofs: ["#e3edf3", "#d3e1ec", "#eef5f9"], walls: ["#edcd95", "#a5674c"] },
};
const STONE = "#8d8f92";
const DARK = "#5d626b";

/** Numbers from a seed, so that a town always looks the same. */
function dice(seed: number) {
  let n = ((seed * 7919 + 13) % 2147483646) + 1;
  return () => (n = (n * 16807) % 2147483647) / 2147483647;
}

const fir = (x: number, y: number, s: number, snow: boolean) =>
  g(
    x,
    y,
    s,
    r(-4, -20, 8, 20, "#4a3224", ink) +
      many(
        3,
        (i) =>
          path(`M${-30 + i * 6} ${-14 - i * 24}L0 ${-64 - i * 22}L${30 - i * 6} ${-14 - i * 24}Z`, i % 2 ? "#23503f" : "#1b4236", ink) +
          (snow ? path(`M${-14 + i * 3} ${-44 - i * 24}L0 ${-64 - i * 22}L${14 - i * 3} ${-44 - i * 24}L0 ${-48 - i * 24}Z`, "#e3edf3") : ""),
      ),
  );
const reeds = (x: number, y: number, s: number) =>
  g(
    x,
    y,
    s,
    many(7, (i) => line(`M${i * 5 - 15} 0Q${i * 5 - 17 + (i % 3) * 3} -22 ${i * 6 - 18} ${-34 - (i % 3) * 9}`, "#8c9a4a", 2) + oval(i * 6 - 18, -36 - (i % 3) * 9, 2.4, 6, "#5c3b26")),
  );
const cactus = (x: number, y: number, s: number) => g(x, y, s, line("M0 0V-52M0 -18H-15V-36M0 -26H14V-44", ink, 13) + line("M0 0V-51M0 -18H-15V-35M0 -26H14V-43", "#4f7a48", 9));

/** The land behind: ridges for hills and mountains, a tree line for woods, dunes for desert. */
function horizon(ground: Ground, c: Country): string {
  const snow = "#e3edf3";
  if (ground === "mountains" || ground === "snow")
    return (
      path("M0 112L49 146L160 28L262 152L402 97L485 17L640 161V295H0Z", c.far) +
      path("M160 28L206 84L176 74L158 90L138 73L112 84ZM485 17L546 73L512 66L490 88L462 62L440 58Z", snow) +
      path("M0 150L124 201L230 162L366 204L497 126L640 176V302H0Z", c.near)
    );
  if (ground === "hills") return path("M0 118Q90 48 196 128Q300 60 420 132Q520 74 640 124V300H0Z", c.far) + path("M0 172Q130 96 268 180Q420 110 640 184V300H0Z", c.near);
  if (ground === "desert") return path("M0 160L92 150L110 118H190L206 152L430 158L452 104H548L566 156L640 150V300H0Z", c.far) + path("M0 190Q160 138 330 192T640 176V300H0Z", c.near);
  const rise = path("M0 142Q101 78 272 146T640 118V315H0Z", c.far) + path("M0 170Q387 205 640 158V313H0Z", c.near);
  if (ground === "forest") return rise + many(30, (i) => fir(i * 23 - 10, 204 + (i % 3) * 5, 0.62 + (i % 5) * 0.08, false));
  return rise + many(20, (i) => oval(i * 35, 192 + (i % 3) * 4, 17 + (i % 4) * 5, 10, c.near));
}

const castle = (x: number, y: number) =>
  g(
    x,
    y,
    1,
    path("M-120 60Q-60 -6 0 -6T120 60Z", "#5a6a4c", ink) +
      r(-46, -62, 92, 60, STONE, ink) +
      many(6, (i) => r(-46 + i * 16.4, -70, 10, 9, STONE, ink)) +
      many(3, (i) =>
        g(
          -50 + i * 50,
          0,
          1,
          r(-13, i === 1 ? -108 : -88, 26, i === 1 ? 106 : 88, i === 1 ? "#9da0a4" : DARK, ink) +
            path(`M-18 ${i === 1 ? -106 : -86}L0 ${i === 1 ? -142 : -118}L18 ${i === 1 ? -106 : -86}Z`, "#4a3a5c", ink) +
            r(-3, i === 1 ? -92 : -74, 6, 13, gold, ink) +
            pennant(0, i === 1 ? -136 : -112, 0.6),
        ),
      ) +
      arch(0, -2, 20, 30, ink),
  );
const temple = (x: number, y: number, s: number) =>
  g(
    x,
    y,
    s,
    r(-52, -58, 104, 58, "#d9cdb4", ink) +
      path("M-60 -56L0 -92L60 -56Z", "#a5553c", ink, 2) +
      many(5, (i) => r(-46 + i * 21.5, -52, 8, 52, paper, ink)) +
      r(-15, -118, 30, 32, "#d9cdb4", ink) +
      path("M-17 -116A17 21 0 0 1 17 -116Z", "#6fa79a", ink, 2) +
      line("M0 -137V-152M-6 -146H6", gold, 3) +
      arch(0, 0, 20, 34, ink) +
      oval(0, -72, 8, 8, gold, ink),
  );
const tower = (x: number, y: number, s: number) =>
  g(
    x,
    y,
    s,
    r(-17, -132, 34, 132, STONE, ink) +
      many(5, (i) => line(`M-17 ${-20 - i * 24}H17`, DARK, 1)) +
      r(-22, -142, 44, 14, DARK, ink) +
      path("M-23 -141L0 -190L23 -141Z", "#3c4a78", ink, 2) +
      r(-5, -118, 10, 17, gold, ink) +
      arch(0, 0, 14, 24, ink),
  );
const mill = (x: number, y: number, s: number) =>
  g(
    x,
    y,
    s,
    path("M-28 0L-18 -78H18L29 0Z", "#edcd95", ink, 2) +
      path("M-24 -74L0 -106L25 -74Z", "#993f30", ink, 2) +
      arch(0, 0, 16, 32, "#60392c") +
      g(
        0,
        -72,
        1,
        many(4, (i) => g(0, 0, 1, path("M0 -12L-13 -24V-72H0Z", paper, "#60392c", 2) + line("M0 0V-74M-13 -44H0M-13 -58H0", "#60392c", 3), `rotate(${i * 90 + 24})`)) +
          oval(0, 0, 7, 7, "#60392c", gold),
      ),
  );
const lighthouse = (x: number, y: number, s: number) =>
  g(
    x,
    y,
    s,
    path("M-24 0L-13 -98H13L24 0Z", "#edcd95", ink, 2) +
      line("M-18 -62H18M-21 -32H21", "#993f30", 13) +
      r(-16, -123, 32, 26, ink) +
      r(-12, -120, 24, 17, gold) +
      glow(0, -112, 45) +
      path("M-21 -123L0 -146L21 -123Z", "#993f30", ink, 2) +
      arch(0, 0, 11, 21, ink),
  );
const stall = (x: number, y: number, s: number, c: string) =>
  g(
    x,
    y,
    s,
    r(-36, -30, 72, 30, "#60392c", ink) +
      many(9, (i) => oval(-30 + i * 7.5, -32 - (i % 2) * 3, 4, 4, i % 3 ? rust : gold, ink)) +
      line("M-34 -30V-62M34 -30V-62", ink, 3) +
      many(6, (i) => path(`M${-42 + i * 14} -72h14v16q-7 8 -14 0Z`, i % 2 ? paper : c, ink)),
  );
/** The wall runs the width of the picture, with a gate on the road. */
const cityWall = (y: number) =>
  r(0, y - 44, 640, 44, STONE, ink) +
  many(33, (i) => r(i * 20, y - 53, 11, 10, STONE, ink)) +
  many(40, (i) => r((i * 83) % 636, y - 38 + ((i * 7) % 5) * 8, 15, 5, i % 2 ? "#7c7f84" : "#a2a4a6")) +
  [96, 262, 378, 560].map((x) => r(x - 17, y - 74, 34, 74, DARK, ink) + many(3, (i) => r(x - 19 + i * 14, y - 83, 10, 10, DARK, ink)) + r(x - 3, y - 58, 6, 15, gold, ink)).join("") +
  r(280, y - 62, 80, 62, STONE, ink) +
  arch(320, y, 42, 48, ink) +
  line(`M306 ${y - 40}V${y}M320 ${y - 47}V${y}M334 ${y - 40}V${y}M300 ${y - 26}H340M300 ${y - 12}H340`, "#6b5a44", 3) +
  pennant(290, y - 58, 0.8) +
  pennant(350, y - 58, 0.8, "#24605c");

/** The whole picture, at any hour. */
export function settlementScene(look: { ground: Ground; features: Look[]; seed?: number }, size: Size, hour: number, w = 640, h = 400): string {
  const id = uid("settlement");
  const c = COUNTRY[look.ground] ?? COUNTRY.grassland;
  const has = (x: Look) => look.features.includes(x);
  const roll = dice(look.seed ?? 1);
  const of = <T>(list: T[]) => list[Math.floor(roll() * list.length)]!;
  const sky = skyAt(hour);
  const windows: [number, number, number][] = [];
  const snow = look.ground === "snow";

  // Rows of houses, far to near. They leave a gap for the road and the river, and a wall hides their lights.
  const row = (n: number, y: number, s: number, clear: [number, number]) =>
    Array.from({ length: n }, (_, i) => {
      const x = ((i + 0.5) * 640) / n + (roll() - 0.5) * (300 / n);
      const scale = s * (0.88 + roll() * 0.28);
      const wall0 = size === "city" ? 284 : 290;
      // Rooflines may rise above a curtain wall. House foundations stay behind it.
      const down = Math.min(y + roll() * 8 * s, has("walls") ? wall0 - 6 : Infinity);
      const [roof, wall] = [of(c.roofs), of(c.walls)];
      if (x > clear[0] && x < clear[1]) return "";
      if (has("river") && y > 240 && x > 440 && x < 625) return "";
      if (!has("walls") || down - 31 * scale < wall0 - 58) windows.push([x + 26 * scale, down - 31 * scale, 20 * scale]);
      return oval(x + 8 * scale, down, 42 * scale, 5 * scale, "#15201d48") + cottage(x, down, scale, roof, wall);
    }).join("");
  const rows = {
    village: () => row(8, 235, 0.62, [285, 356]) + row(5, 259, 0.83, [275, 370]) + (has("harbour") ? "" : row(4, 298, 1.12, [240, 400])),
    town: () => row(13, 224, 0.5, [-1, -1]) + row(8, 256, 0.82, [290, 350]) + row(5, 304, 1.12, [230, 410]),
    city: () => row(22, 208, 0.42, [-1, -1]) + row(17, 228, 0.56, [-1, -1]) + row(11, 252, 0.8, [295, 345]) + (has("walls") ? "" : row(6, 304, 1.1, [230, 410])),
  };
  const back = (has("castle") ? castle(150, 188) : "") + (has("tower") ? tower(size === "village" ? 214 : 470, 226, size === "village" ? 0.72 : 0.85) : "");
  const midst = has("temple") ? temple(size === "village" ? 332 : 392, size === "village" ? 240 : 246, size === "village" ? 0.6 : 0.95) : "";
  // The sea keeps to the front right, so that the road and the houses on the left have dry ground.
  const sea = has("harbour")
    ? path("M640 262Q520 268 452 300Q380 336 330 400H640Z", url("water"), ink, 2) +
      many(36, (i) => r(470 + ((i * 47) % 168), 288 + ((i * 29) % 106), 6 + ((i * 13) % 24), 1.5, i % 4 ? "#badac855" : "#ffdc95a6")) +
      r(440, 304, 124, 7, "#452a24", ink) +
      many(6, (i) => r(446 + i * 22, 304, 6, 26, "#60392c", ink)) +
      sail(592, 324, 0.6, "#b8492e") +
      sail(508, 382, 0.72, "#dfbf89")
    : "";
  const stream = has("river")
    ? path("M596 226Q470 252 500 292Q540 340 402 400H520Q640 338 566 290Q540 258 616 228Z", url("water"), "#33506a", 2) + many(14, (i) => r(490 + ((i * 31) % 60), 300 + i * 6, 16, 1.5, "#badac877"))
    : "";
  const front =
    (has("walls") ? cityWall(size === "city" ? 284 : 290) : "") +
    (has("market") ? stall(196, 340, 0.95, rust) + stall(118, 362, 1.12, "#347469") + (sea || stream ? "" : stall(452, 344, 0.98, "#8a5a9a")) : "") +
    (has("mill") ? mill(size === "village" ? 112 : 58, size === "village" ? 268 : 278, size === "village" ? 1.12 : 0.9) : "") +
    (has("lighthouse") ? lighthouse(612, has("harbour") ? 278 : 250, 1.05) : "") +
    (has("orchard") ? appleTree(52, 386, 1.15) + appleTree(154, 394, 0.92) + (sea || stream ? "" : appleTree(590, 388, 1.1)) : "");
  // What grows by the road in front, where nothing else stands.
  const spots: [number, number][] = [
    [24, 392],
    [92, 396],
    [206, 398],
    ...(sea || stream
      ? []
      : ([
          [478, 396],
          [548, 392],
          [622, 396],
        ] as [number, number][])),
  ];
  const plants = has("orchard")
    ? ""
    : spots
        .map(([x, y], i) => {
          const s = 0.7 + roll() * 0.4;
          if (look.ground === "swamp") return reeds(x, y, s * 1.3);
          if (look.ground === "desert") return i % 2 ? cactus(x, y, s * 1.1) : cypress(x, y, s * 0.7);
          if (look.ground === "grassland") return i % 2 ? "" : appleTree(x, y, s * 0.62);
          return look.ground === "hills" ? oval(x, y - 6, 24 * s, 12 * s, "#6d7358", ink) : fir(x, y, s * 1.1, snow);
        })
        .join("");
  const lamps: [number, number][] =
    size === "village"
      ? [[262, 322]]
      : [
          [250, 326],
          [398, 320],
        ];
  const body =
    horizon(look.ground, c) +
    (has("harbour") ? birds(420, 92) : birds(230, 84)) +
    path("M0 206Q330 190 640 204V400H0Z", url("ground")) +
    back +
    path("M309 218H329L336 262Q352 318 452 400H196Q300 318 306 262Z", c.road) +
    many(26, (i) => r(262 + ((i * 53) % 112), 316 + ((i * 31) % 80), 7 + (i % 5), 1.5, "#ffffff44")) +
    // Wagon tracks follow the road's perspective beneath bridges and market stalls.
    line("M316 269Q307 325 248 400M328 269Q338 328 402 400","#36211c45",3) +
    line("M319 269Q310 325 253 400M331 269Q341 328 407 400","#ffeac532",1.8) +
    rows[size]() +
    midst +
    stream +
    sea +
    front +
    plants +
    lamps.map(([x, y]) => r(x - 2, y, 5, 34, "#60392c", ink) + lamp(x, y, 0.62)).join("") +
    (snow ? many(60, (i) => oval((i * 167) % 640, (i * 71) % 377, 1 + (i % 2), 1 + (i % 2), "#fff")) : "");
  const defs = grad("water", "#729da2", "#33637a", "#172f45") + grad("ground", ...c.ground) + parts;
  const lit = [...windows, ...lamps.map(([x, y]): [number, number, number] => [x, y, 42]), ...(has("lighthouse") ? [[612, (has("harbour") ? 278 : 250) - 118, 80] as [number, number, number]] : [])];
  const plate =
    `<defs>${defs}</defs>` +
    body +
    `<g opacity="${(1 - sky.day) * 0.59}">${r(0, 0, 640, 400, "#081331")}</g><g opacity="${1 - sky.day}">${lit.map(([x, y, s]) => glow(x, y, s) + diamond(x, y, Math.min(4, s / 5), paper)).join("")}</g>` +
    r(0, 0, 640, 400, url("corners"));
  return `<svg width="${w}" height="${h}" viewBox="0 0 640 400" preserveAspectRatio="xMidYMid slice" overflow="hidden">${skyRect(uid("town"), sky, 640, 280)}${plate.replaceAll('id="', `id="${id}-`).replaceAll("url(#", `url(#${id}-`)}</svg>`;
}
