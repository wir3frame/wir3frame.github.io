// Original panoramic plates for the standalone expeditions. The skyline is
// drawn over the game's sky. Windows and lanterns are lit after the night wash.
import { uid } from "./paint";
import { ink, gold, paper, teal, rust, many, g, path, line, r, oval, url, grad, diamond } from "./scenery";

export const places = ["Siltwick", "Pippin End", "Vesper Cross", "Drymere", "Lastlight"] as const;
export type Place = (typeof places)[number];
export function isPlace(name: string): name is Place {
  return places.some((p) => p === name);
}
const wood = "#60392c",
  cream = "#edcd95",
  tile = "#993f30",
  slate = "#364256";
const tint = (alpha: number, body: string) => `<g opacity="${alpha}">${body}</g>`;
export const glow = (x: number, y: number, s: number) => oval(x, y, s, s, url("lantern"));
export const arch = (x: number, y: number, w: number, h: number, c: string) =>
  path(`M${x - w / 2} ${y}v-${h - w / 2}a${w / 2} ${w / 2} 0 0 1 ${w} 0V${y}Z`, c, ink, 1.5);
export const pennant = (x: number, y: number, s: number, col = rust) =>
  g(x, y, s, line("M0 0V-36", ink, 2) + path("M1 -35Q12 -43 31 -32L21 -29L28 -22Q10 -31 1 -24Z", col, ink));
export const birds = (x: number, y: number) =>
  many(7, (i) => g(x + ((i * 43) % 128), y + ((i * 17) % 39), 0.55 + (i % 3) * 0.23, path("M-12 -4Q-6 -7 0 0Q6 -8 15 -6Q5 -4 0 4Z")));
export const cottage = (x: number, y: number, s: number, roof: string, face = cream) =>
  g(
    x,
    y,
    s,
    r(-28, -48, 68, 48, wood, ink) +
      r(-26, -46, 42, 45, face) +
      path("M-27 -47L-7 -82L16 -47Z", face, ink, 2) +
      r(19, -91, 7, 32, wood, ink) +
      path("M-7 -84H27L49 -46H16Z", roof, ink, 2) +
      path("M-7 -84H27L49 -46H16Z", url("hatch")) +
      line("M-34 -45L-7 -84L20 -45M-6 -80V-26M-27 -45H16V0M-28 -24H38M-27 -43L-7 -25L15 -44", ink, 3) +
      arch(-7, 0, 13, 23, ink) +
      r(22, -38, 9, 13, gold, ink) +
      r(-21, -39, 7, 11, ink) +
      r(3, -39, 7, 11, ink) +
      r(30, -16, 5, 9, ink) +
      line("M-6 -83H27M-32 -45L-7 -81L17 -46M-25 -22H14", "#f3c583", 1.2) +
      line("M23 -31H30M26 -38V-25M-7 -15V-1", wood, 1.4) +
      path("M-19 -37H-16V-31H-19ZM5 -37H8V-31H5Z", gold) +
      r(17,-93,11,4,wood,ink) + oval(-4,-8,1,1,gold),
  );
const rope = (x: number, y: number, n: number, w: number, cols: string[]) =>
  g(
    x,
    y,
    1,
    line(`M0 0q${w / 2} 75 ${w} 0`, ink, 2) +
      many(n, (i) => {
        const u = (i + 0.5) / n;
        return g(w * u, 150 * u * (1 - u), 1, path("M-8 0L0 20L8 0Z", cols[i % cols.length]!, ink), `rotate(${30 - 60 * u})`);
      }),
  );
export const lamp = (x: number, y: number, s: number) =>
  g(
    x,
    y,
    s,
    glow(0, 0, 52) +
      path("M-11 -14H11L7 12H-7Z", "#ffc56a", ink, 3) +
      line("M0 -12V11", paper, 4) +
      path("M-14 -14L0 -28L14 -14ZM-11 12H11L6 17H-6Z"),
  );
const water = (y: number) =>
  r(0, y, 640, 400 - y, url("water")) +
  many(106, (i) => r((i * 71) % 639, y + ((i * 47) % (400 - y)), 4 + ((i * 13) % 41), i % 3 ? 1 : 2, i % 4 ? "#badac855" : "#ffdc95a6"));
export const sail = (x: number, y: number, s: number, color: string) =>
  g(
    x,
    y,
    s,
    line("M-76 -20L0 -137L71 -18M-60 -22L0 -96", wood, 1) +
      line("M0 -9V-144", wood, 5) +
      pennant(0, -123, 0.74) +
      path("M-6 -126Q-21 -71 -69 -35L-7 -36Z", paper, wood, 2) +
      path("M6 -126Q70 -123 72 -64Q78 -46 57 -34L6 -30Q31 -73 6 -126Z", color, wood, 2) +
      line("M16 -117Q70 -67 35 -35M22 -112Q90 -52 53 -40", gold, 1.4) +
      path("M-91 -29Q-6 -15 88 -32L61 -1H-66Z", wood, ink, 3) +
      line("M-81 -23Q-3 -8 80 -25", gold, 3) +
      many(7, (i) => r(-56 + i * 17, -14, 7, 6, ink)) +
      many(7, (i) => r(-68 + i * 7, 3 + i * 4, 125 - i * 14, 2, i % 2 ? ink : "#9f5637")),
  );
function harbour() {
  const wharf = (x: number, y: number, s: number) =>
    g(
      x,
      y,
      s,
      many(7, (i) => r(i * 24, -18, 9, 61, wood, ink)) +
        line("M0 0L52 40L101 0L145 39", ink, 5) +
        r(-7, -7, 166, 14, "#452a24", ink) +
        r(-7, -7, 166, 3, gold),
    );
  return (
    path("M0 125L77 98L135 140L190 120L307 175L403 129L442 146L580 91L640 125V218H0Z", "#667682") +
    path("M0 156L163 136L271 196L386 173L611 142L640 171V220H0Z", "#365160") +
    birds(253, 68) +
    many(13, (i) => cottage(i * 54, 214, 0.42 + (i % 3) * 0.1, i % 2 ? slate : tile)) +
    r(0, 205, 640, 17, slate, ink) +
    water(220) +
    g(
      485,
      211,
      1,
      path("M-24 0L-13 -98H13L24 0Z", cream, ink, 2) +
        path("M6 -95H13L24 0H6Z", wood) +
        r(-16, -123, 32, 26, ink) +
        r(-12, -120, 24, 17, gold) +
        glow(0, -112, 45) +
        path("M-23 -123L0 -149L23 -123Z", tile, ink, 2) +
        line("M-18 -68H17M-20 -39H19", tile, 14) +
        arch(0, 0, 11, 21, ink),
    ) +
    sail(423, 246, 0.52, "#dfbf89") +
    sail(312, 296, 1.16, "#b8492e") +
    cottage(84, 258, 1.63, slate) +
    cottage(7, 269, 2.19, tile) +
    wharf(-20, 274, 1.26) +
    cottage(606, 252, 1.7, slate) +
    wharf(502, 257, 1.2) +
    g(
      546,
      251,
      1,
      line("M0 0V-149L-96 -93H26M-17 -94L0 -121L15 -94", ink, 10) +
        line("M-91 -92V-53M-110 -39L-91 -60L-72 -39", ink, 2) +
        r(-111, -42, 40, 35, wood, ink) +
        line("M-109 -40L-73 -9M-109 -10L-74 -40", gold, 3),
    ) +
    many(2, (j) =>
      many(4, (i) =>
        g(
          (j ? 418 : 229) + (j ? 1 : -1) * i * 30,
          325 + i * 16,
          1 + i * 0.11,
          r(-6, -40, 12, 45, wood, ink) +
            oval(0, -40, 6, 3, cream, ink) +
            line("M-7 -32H8M-7 -27H8", gold, 3) +
            line("M-11 4H11M-15 9H16", teal, 1.3),
        ),
      ),
    ) +
    path("M0 325L194 349L110 400H0ZM640 306L512 335L563 400H640Z", "#50362c", ink, 4) +
    many(7, (i) => line(`M${5 + i * 31} ${327 + i * 4}l-123 71M${512 + i * 22} ${337 - i * 5}l56 70`, ink, 2)) +
    line("M38 400V238H116V255M38 292L89 238", ink, 11) +
    lamp(116, 273, 1.2) +
    rope(19, 83, 10, 212, [rust, cream, "#296063"])
  );
}

export function appleTree(x: number, y: number, s: number) {
  return g(
    x,
    y,
    s,
    oval(0, 0, 52, 8, "#26372988") +
      path("M-13 0L-5 -14L-9 -59L-38 -88L-29 -91L-4 -74L1 -111L9 -64L37 -93L43 -85L9 -46L8 -9L21 0Z", wood, ink, 2) +
      many(10, (i) =>
        oval(((i * 29) % 91) - 46, -86 - ((i * 23) % 55), 31 + (i % 3) * 6, 33, ["#294637", "#416235", "#768537", "#94a742"][Math.floor(i / 3)]!),
      ) +
      many(19, (i) =>
        g(
          ((i * 37) % 113) - 58,
          -78 - ((i * 31) % 69),
          0.65 + (i % 4) * 0.18,
          oval(0, 0, 5, 6, i % 4 ? "#c64425" : "#f6ad38", wood) + oval(-1, -2, 1.6, 1.4, cream),
        ),
      ),
  );
}
function fair() {
  const stall = (x: number, y: number, s: number, c: string) =>
    g(
      x,
      y,
      s,
      r(-72, -78, 144, 75, wood, ink) +
        r(-67, -72, 134, 46, ink) +
        many(
          6,
          (i) =>
            r(i * 23 - 69, -26, 23, 26, wood, ink) +
            many(3, (j) => oval(i * 23 + j * 7 - 65, -29 - (j % 2) * 5, 6, 6, (i + j) % 3 ? rust : gold, ink)),
        ) +
        many(7, (i) => path(`M${i * 17 - 60} -116h17l${(i - 2) * 5} 46q-11 18 -22 0Z`, i % 2 ? paper : c, wood, 1.5)) +
        pennant(-55, -117, 0.9, c),
    );
  return (
    path("M0 132Q101 58 272 139T640 102V315H0Z", "#80936a") +
    path("M0 121Q387 225 640 127V313H0Z", "#526543") +
    many(18, (i) => appleTree(i * 39, 197 + (i % 3) * 10, 0.29 + (i % 4) * 0.033)) +
    g(
      458,
      200,
      1,
      path("M-42 0L-27 -113H26L44 0Z", cream, wood, 2) +
        path("M-37 -105L0 -153L38 -105Z", tile, wood, 2) +
        arch(0, 0, 23, 49, wood) +
        g(
          0,
          -99,
          1,
          many(4, (i) =>
            g(0, 0, 1, path("M0 -19L-19 -35V-102H0Z", paper, wood, 2) + line("M0 0V-105M-19 -62H0M-19 -82H0", wood, 3), `rotate(${i * 90 + 33})`),
          ) + oval(0, 0, 10, 10, wood, gold),
        ),
    ) +
    many(7, (i) => cottage(102 + i * 72, 236 + (i % 2) * 9, 0.89 + (i % 3) * 0.14, i % 2 ? tile : "#73442a")) +
    path("M0 212Q330 272 640 216V400H0Z", url("grass")) +
    path("M170 400Q365 340 273 239H336Q368 302 514 400Z", "#c89754") +
    many(80, (i) => r((i * 73) % 630, 249 + ((i * 47) % 136), 5 + (i % 6), 1.5, "#ffd58b99")) +
    stall(164, 283, 0.95, rust) +
    stall(493, 289, 0.89, "#347469") +
    rope(112, 164, 16, 330, [rust, cream, "#427883", gold]) +
    path("M174 345L199 320L307 308L348 322L407 312L466 344L403 365L298 373L267 360L207 368Z", "#744529", ink, 3) +
    path("M188 346L228 331L301 332L323 343L398 328L446 344L380 360L282 351L224 362Z", ink) +
    g(313, 342, 0.64, appleTree(0, 0, 1), "rotate(21)") +
    appleTree(62, 362, 1.63) +
    appleTree(600, 354, 1.48) +
    many(2, (j) =>
      g(j ? 461 : 0, 382, 1, line("M0 -23H186M0 2H186", wood, 9) + many(4, (i) => path(`M${i * 51} 26v-73l8 -11l8 11v73Z`, wood, ink, 2))),
    ) +
    many(14, (i) => oval(i < 7 ? 16 + i * 27 : 441 + (i - 7) * 31, 375 + ((i * 17) % 28), 8, 8, i % 2 ? rust : gold, ink))
  );
}

export const cypress = (x: number, y: number, s: number) =>
  g(
    x,
    y,
    s,
    path("M-4 0V-21Q-31 -42 -10 -119L-3 -174L5 -131Q12 -68 21 -50Q23 -32 5 -21V0Z", "#152830", ink, 2) +
      path("M-12 -36Q-26 -56 -4 -146L-2 -68L-8 -81Z", "#32514e"),
  );
function theatre() {
  const tower = (x: number, y: number, s: number) =>
    g(
      x,
      y,
      s,
      r(-24, -113, 48, 113, "#525068", ink) +
        r(4, -112, 18, 112, "#302941") +
        path("M-30 -112L-13 -140L0 -211L14 -138L31 -112Z", ink) +
        line("M0 -199V-230M-10 -221H10", ink, 3) +
        many(3, (i) => arch(i * 14 - 14, -71, 8, 32, i % 2 ? gold : ink)) +
        r(-28, -67, 56, 7, slate, ink),
    );
  const mask = (x: number, frown: boolean) =>
    g(
      x,
      146,
      0.66,
      path("M-36 -27Q0 -45 36 -27Q34 31 0 47Q-33 33 -36 -27Z", cream, ink, 3) +
        path("M-25 -12Q-14 -13 -7 -2Q-23 4 -25 -12M7 -2Q20 -15 25 -12Q21 5 7 -2", ink) +
        line(frown ? "M-13 27Q0 9 14 27" : "M-16 16Q0 36 16 16", ink, 5),
      frown ? "rotate(12)" : "rotate(-12)",
    );
  return (
    tint(0.39, r(0, 0, 640, 250, "#583f70")) +
    birds(268, 26) +
    path("M0 122L110 157L267 95L427 150L531 92L640 143V301H0Z", "#655974") +
    many(13, (i) => tower(i * 53, 222, 0.36 + ((i * 37) % 43) / 100)) +
    tower(157, 240, 0.92) +
    tower(499, 252, 0.79) +
    many(11, (i) => cottage(23 + i * 60, 259, 0.89 + (i % 4) * 0.19, i % 3 ? slate : ink, "#897480")) +
    r(0, 251, 640, 149, "#34404b") +
    many(4, (i) => cypress(95 + i * 151, 278, 0.65 + (i % 2) * 0.39)) +
    g(
      320,
      288,
      1,
      r(-144, -113, 288, 114, "#63545a", ink) +
        path("M-158 -111L0 -201L158 -111Z", "#5d3844", ink, 6) +
        line("M-142 -116L0 -192L142 -116M-153 -109H153", gold, 3) +
        r(-159, -108, 318, 11, "#a88466", ink) +
        many(7, (i) => diamond(i * 44 - 132, -103, 4, gold)) +
        many(6, (i) =>
          g(
            [-135, -92, -53, 53, 92, 135][i]!,
            0,
            1,
            r(-8, -98, 16, 98, "#c4a582", ink) + r(1, -98, 7, 98, "#6f5358") + r(-13, -98, 26, 8, cream, ink) + r(-14, -12, 28, 12, "#a88466", ink),
          ),
        ) +
        arch(0, 0, 88, 94, ink) +
        path("M-42 0V-53Q0 -126 42 -53V0H22Q1 -43 10 -81Q-3 -45 -19 0Z", "#9a3342") +
        line("M-37 -5L-2 -84L34 -5", gold, 2) +
        [-73, 73].map((x) => g(x, -89, 1, path("M-13 0H13V53L0 70L-13 53Z", "#852a45", gold) + diamond(0, 28, 8))).join(""),
    ) +
    mask(294, false) +
    mask(347, true) +
    many(5, (i) => r(189 - i * 10, 288 + i * 7, 262 + i * 20, 7, i % 2 ? "#846970" : "#ad9182", ink)) +
    path("M255 324H385L479 400H163Z", "#6a283b", ink, 3) +
    line("M268 324L194 400M370 324L441 400", gold, 3) +
    many(20, (i) =>
      g(
        i % 2 ? 495 + ((i * 71) % 174) : 4 + ((i * 77) % 169),
        284 + i * 6,
        1 + i * 0.037,
        arch(0, 0, 26, 35, "#606176") + line("M0 -27V-8M-6 -21H6", ink, 3),
      ),
    ) +
    tint(0.29, path("M0 314Q92 293 271 328L57 324L201 342H0ZM640 294Q567 300 438 353L571 328L506 351H640Z", "#dfd9e6")) +
    many(4, (i) => g([192, 450, 116, 532][i]!, [302, 302, 393, 393][i]!, i < 2 ? 0.68 : 1.33, r(-6, -59, 12, 62, ink) + lamp(0, -73, 1))) +
    cypress(25, 399, 2.2) +
    cypress(616, 393, 2.1) +
    many(2, (j) =>
      g(j ? 493 : 0, 400, 1, line("M0 -26H150M0 -47H150", ink, 5) + many(8, (i) => g(i * 21, -64, 1, r(-2, 0, 4, 64, ink) + diamond(0, 0, 6, ink)))),
    )
  );
}
function mint() {
  const turret = (x: number, y: number, s: number) =>
    g(
      x,
      y,
      s,
      r(-18, -62, 36, 62, "#735147", ink) +
        r(-17, -62, 12, 62, "#d39963") +
        r(-23, -63, 46, 13, wood, ink) +
        many(4, (i) => r(-23 + i * 13, -71, 8, 9, wood, ink)) +
        arch(0, -21, 7, 18, gold) +
        line("M0 -62V-104", ink, 3) +
        diamond(0, -99, 5, gold),
    );
  const block = (x: number, y: number, s: number) =>
    g(
      x,
      y,
      s,
      r(-33, -57, 67, 57, "#cd8a53", wood) +
        r(10, -55, 24, 53, "#884734") +
        r(-38, -60, 77, 7, cream, wood) +
        many(5, (i) => r(-28 + i * 13, -54, 6, 6, wood)) +
        arch(-12, 0, 16, 31, wood) +
        r(16, -33, 8, 14, ink),
    );
  return (
    path("M0 0H640V56Q550 32 521 60Q466 84 426 62Q334 107 278 58Q221 74 167 42Q101 75 0 46Z", "#41435a") +
    path("M0 0H640V31Q524 6 454 47Q358 95 271 37Q157 15 104 42L0 24Z", "#252e43") +
    line("M348 35L309 79L333 76L303 118", paper, 4) +
    glow(309, 89, 58) +
    path("M0 132L107 170L142 146L253 223L443 127L532 154L640 112V260H0Z", "#986553") +
    path("M71 253L206 185L234 152L394 149L444 201L639 266Z", "#784841", ink, 2) +
    path("M87 249L212 184L240 157H288L246 187L251 198L163 247Z", "#ce8853") +
    many(9, (i) => line(`M${248 + 14 * i} 163l${i * 8 - 39} 59`, "#54393a", 4)) +
    r(238, 116, 157, 41, wood, ink) +
    many(11, (i) => r(239 + i * 14, 109, 9, 10, wood, ink)) +
    turret(243, 158, 0.82) +
    turret(379, 160, 0.93) +
    turret(304, 157, 1.24) +
    path("M0 214Q143 234 301 212T640 214V400H0Z", url("dust")) +
    many(10, (i) => block(21 + i * 69, 244 + 12 * (i % 3), 0.75 + (i % 4) * 0.21)) +
    many(5, (i) => block([48, 148, 478, 550, 637][i]!, 303 + (i % 2) * 11, 1.45 + (i % 2) * 0.32)) +
    rope(23, 206, 7, 183, [tile, "#2a6266", cream]) +
    rope(457, 187, 7, 194, ["#2b6165", gold, wood]) +
    many(16, (i) =>
      g((i * 109) % 620, 317 + ((i * 41) % 84), 0.46 + (i % 5) * 0.18, line("M-37 19L-16 0L2 7L35 -27M2 8L28 20M-16 0L-21 -20", "#704338", 2)),
    ) +
    g(
      328,
      356,
      1,
      oval(0, 0, 117, 16, "#261b2077") +
        r(-77, -40, 154, 42, "#925338", wood) +
        line("M-77 -21H77M0 -21V0M-43 -20V0M49 -20V0", wood, 3) +
        oval(0, -41, 81, 20, cream, wood) +
        oval(0, -41, 62, 13, ink) +
        line("M-64 -41V-140H65V-41", wood, 12) +
        line("M-81 -110H81", ink, 7) +
        r(-10, -118, 20, 16, brassColor, wood) +
        line("M0 -106V-53", gold, 3) +
        path("M-106 -130L-57 -178H62L110 -130Z", tile, wood, 4) +
        path("M-106 -130L-57 -178H62L110 -130Z", url("hatch")) +
        line("M-103 -129H107", cream, 4) +
        path("M-34 -128L22 -125L17 -73L-37 -80Z", paper, wood) +
        many(5, (i) => line(`M-28 ${-118 + i * 7}l41 3`, wood, 2)) +
        oval(1, -85, 8, 8, rust, gold),
    ) +
    many(2, (i) =>
      g(
        i ? 562 : 38,
        368,
        i ? 1 : 1.4,
        path("M-21 0Q-37 -39 -14 -56L-18 -69H18L13 -56Q38 -29 21 0Z", "#ad4e32", ink, 2) +
          oval(0, -69, 20, 5, wood, gold) +
          line("M-23 -39H25M-25 -28H24", gold, 4),
      ),
    )
  );
}
const brassColor = "#bb803c";

function winter() {
  const snow = "#e3edf3",
    blue = "#738aa7";
  const fir = (x: number, y: number, s: number) =>
    g(
      x,
      y,
      s,
      r(-5, -61, 10, 61, wood, ink) +
        many(3, (i) =>
          g(0, -i * 37, 1 - i * 0.15, path("M-42 -21L0 -96L42 -21Z", "#194452", ink, 2) + path("M-31 -40L0 -96L32 -40L9 -52L-6 -45L-11 -54Z", snow)),
        ),
    );
  return (
    path("M0 112L49 146L160 28L262 152L402 97L485 17L640 161V295H0Z", blue) +
    path("M160 28L262 152L158 82L137 99L138 73L85 108ZM485 17L618 140L492 74L471 102L453 80L402 97Z", snow) +
    path("M0 150L124 211L230 162L366 204L497 116L640 166V302H0Z", slate) +
    many(21, (i) => fir(30 * i, 232 + (i % 3) * 7, 0.39 + (i % 4) * 0.09)) +
    path("M0 217Q274 267 640 208V400H0Z", "#b4c8df") +
    many(7, (i) => cottage(31 + i * 93, 271 + (i % 2) * 9, 1.18 + (i % 2) * 0.23, snow, i % 2 ? cream : "#a5674c")) +
    path("M275 284V108H363V284Z", slate, ink, 4) +
    r(285, 114, 67, 164, "#814f42", ink) +
    path("M257 115L320 17L382 115Z", snow, ink, 4) +
    path("M320 23L339 83L356 92L379 113H361Z", blue) +
    line("M271 115H369M274 208H365", wood, 10) +
    oval(319, 154, 37, 37, ink, gold) +
    oval(319, 154, 31, 31, cream, gold) +
    many(12, (i) => g(319, 154, 1, line("M0 -29V-23", ink, 3), "rotate(" + i * 30 + ")")) +
    line("M319 132V154L314 134", ink, 4) +
    arch(319, 284, 37, 61, ink) +
    path("M0 277Q185 264 301 284L339 284Q523 263 640 281V400H0Z", snow) +
    path("M301 284H339Q439 311 374 343L526 400H240Q396 327 301 284Z", "#a1b3cd") +
    fir(62, 385, 1.76) +
    fir(141, 361, 1.16) +
    fir(585, 389, 1.84) +
    fir(521, 341, 1.17) +
    [204, 437].map((x) => r(x - 4, 291, 8, 57, wood, ink) + lamp(x, 295, 1.1)).join("") +
    many(78, (i) => oval((i * 167) % 640, (i * 71) % 377, 1 + (i % 2), 1 + (i % 2), snow))
  );
}
/** The paints every panorama needs: a roof's hatching, lantern light, and the dark at the corners. */
export const parts =
  '<pattern id="hatch" width="5" height="6" patternUnits="userSpaceOnUse"><path d="M0 6L5 0" stroke="#100e19" opacity=".3"/></pattern><radialGradient id="lantern"><stop stop-color="#ffdf78" stop-opacity=".88"/><stop offset="1" stop-color="#ff8e38" stop-opacity="0"/></radialGradient><radialGradient id="corners" r="68%"><stop offset=".57" stop-color="#101520" stop-opacity="0"/><stop offset="1" stop-color="#0b101c" stop-opacity=".61"/></radialGradient>';
export function district(name: Place, day: number) {
  const id = uid("district");
  const buildings = {
    Siltwick: harbour,
    "Pippin End": fair,
    "Vesper Cross": theatre,
    Drymere: mint,
    Lastlight: winter,
  }[name]();
  const defs =
    grad("water", "#729da2", "#33637a", "#172f45") +
    grad("grass", "#9ba348", "#5a752f", "#263623") +
    grad("dust", "#f6c47a", "#c5824d", "#754636") +
    parts;
  const lights: Record<Place, number[][]> = {
    Siltwick: [
      [116, 273],
      [485, 99],
      [394, 218],
    ],
    "Pippin End": [
      [157, 222],
      [474, 240],
      [286, 204],
    ],
    "Vesper Cross": [
      [116, 296],
      [532, 296],
      [192, 252],
      [450, 252],
    ],
    Lastlight: [
      [319, 154],
      [204, 295],
      [437, 295],
    ],
    Drymere: [
      [304, 118],
      [378, 133],
      [128, 272],
    ],
  };
  return (
    "<defs>" +
    defs +
    "</defs>" +
    buildings +
    tint((1 - day) * 0.59, r(0, 0, 640, 400, "#081331")) +
    tint(1 - day, lights[name].map(([x, y]) => glow(x!, y!, 42) + diamond(x!, y!, 4, paper)).join("")) +
    r(0, 0, 640, 400, url("corners"))
  )
    .replaceAll('id="', 'id="' + id + "-")
    .replaceAll("url(#", "url(#" + id + "-");
}
