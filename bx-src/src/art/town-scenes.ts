// Town stage, 640 × 400. Work and wares on the left, a full-size speaker on the right.
import { skyAt, skyRect } from "./backdrops";
import { npcLook } from "./npcs";
import { uid } from "./paint";
import { townBust, type PcLook } from "./pcs";
import { ink, gold, paper, teal, rust, many, g, path, line, r, oval, url, grad, diamond } from "./scenery";

export const hosts = { shop: "smith", magic: "hedge_witch", temple: "acolyte", sell: "merchant", tavern: "barmaid", inn: "halfling_cook" };
export type Service = keyof typeof hosts;
const oak = "#603923",
  brass = "#ae7539",
  slate = "#465561";
const turn = (a: number, body: string) => `<g transform="rotate(${a})">${body}</g>`;
const rays = (n: number, body: string) => many(n, (i) => turn((i * 360) / n, body));
const ring = (radius: number, c: string, w: number) => `<circle r="${radius}" fill="none" stroke="${c}" stroke-width="${w}"/>`;
const shelf = (y: number) => r(0, y, 640, 16, "#271b19") + r(0, y, 640, 4, brass) + line(`M0 ${y + 7}h640`, oak, 3);
const books = () =>
  many(14, (i) => {
    const h = 45 + ((i * 13) % 32);
    return g(
      i * 22,
      0,
      1,
      r(0, -h, 21, h, ["#7e3930", "#275154", "#745132", "#38465d"][i % 4]!, ink) +
        line(`M2 -9h17 M2 -14h17 M2 ${6 - h}h17`, gold, 2) +
        diamond(10, -h / 2, 4),
    );
  });
const shield = (color: string) =>
  path("M-65 -68Q0 -90 65 -68L59 14Q48 64 0 92Q-48 64 -59 14Z", color, ink, 8) +
  line("M-59 -63Q0 -83 59 -63L53 13Q44 59 0 85Q-44 59 -53 13Z", gold, 5) +
  path("M0 -62L12 -15L44 -5L12 5L0 62L-12 5L-44 -5L-12 -15Z", gold) +
  oval(0, -5, 12, 12, brass, paper);
const wheel = (mill: boolean) =>
  rays(
    12,
    r(-5, -100, 10, 100, oak, ink) + line("M-3 -95V0", brass, 2) + (mill ? r(-24, -111, 48, 20, oak, ink) + r(-23, -111, 47, 4, brass) : ""),
  ) +
  ring(90, ink, 16) +
  ring(90, oak, 11) +
  ring(85, brass, 2) +
  oval(0, 0, 20, 20, brass, ink) +
  oval(0, 0, 12, 12, oak, ink);
const book = () =>
  path("M-125 0L-97 -56H100L125 0L0 12Z", rust, ink, 5) +
  path("M0 4Q-36 -14 -118 -5L-94 -60Q-27 -71 0 -52Q30 -71 94 -60L118 -5Q36 -14 0 4", paper, brass, 3) +
  many(6, (i) => line(`M${-85 - i * 3} ${i * 7 - 53}q42 -4 73 6M12 ${i * 7 - 47}q30 -10 ${72 + i * 3} -6`, "#956946", 2)) +
  path("M-2 -50L-9 23L0 18L8 23Z", rust);
const mug = () =>
  line("M20 -60Q66 -66 51 -32Q45 -17 22 -18", gold, 10) +
  path("M-28 -65H28V-4Q0 4 -28 -4Z", oak, ink, 3) +
  many(4, (i) => r(i * 12 - 20, -60, 3, 54, brass)) +
  line("M-30 -12H30M-30 -54H30", gold, 6) +
  oval(0, -65, 30, 7, paper, brass) +
  oval(0, -65, 23, 4, "#b46423");
const bottle = (c: string) =>
  path("M-9 -78H9V-54C10 -43 27 -41 24 -18Q23 0 15 0H-15Q-31 -22 -21 -37L-9 -54Z", c, ink, 3) +
  r(-11, -80, 22, 10, brass, ink) +
  line("M-5 -65V-52L-16 -36V-26", paper, 3) +
  diamond(5, -21, 10, paper);
const scroll = () =>
  r(-74, -22, 148, 23, paper, brass) +
  oval(-74, -11, 7, 12, gold, brass) +
  oval(-74, -11, 4, 7, oak) +
  r(-8, -23, 16, 25, rust) +
  oval(0, -9, 11, 11, "#982b22", gold) +
  diamond(0, -9);
const cask = () =>
  oval(0, 0, 72, 72, oak, ink) +
  many(9, (i) => {
    const x = i * 14 - 56,
      h = Math.sqrt(65 * 65 - x * x);
    return line(`M${x} -${h}V${h}`, "#382020", 3);
  }) +
  ring(68, slate, 9) +
  ring(63, gold, 2) +
  oval(0, 24, 12, 12, brass, ink) +
  r(-5, 21, 10, 25, gold, oak);
const fire = (x: number, y: number, s: number) =>
  g(
    x,
    y,
    s,
    path("M-14 0Q-19 -20 -10 -33L-7 -21Q5 -31 0 -54Q22 -34 14 -19L21 -25Q24 -7 14 0Z", "#d75a22") +
      path("M-11 0Q-15 -6 -10 -21L-5 -12Q6 -22 4 -40Q18 -15 11 0Z", "#ffb642") +
      path("M-6 0Q-4 -13 4 -18L7 0Z", paper),
  );
const flame = path("M0 0Q-14 -5 2 -32Q1 -21 7 -14Q13 -5 0 0", "#ffa232") + oval(0, -7, 4, 8, "#fffdd6");
const banner = (c: string) => path("M-65 -10H65V192L0 240L-65 192Z", c, ink, 5) + line("M-55 0V187L0 226L55 187V0", gold, 3);
const stone = () =>
  many(10, (j) =>
    many(8, (i) =>
      g(
        i * 98 - 49 * (j % 2),
        j * 39,
        1,
        path("M2 1H93L97 5V34L92 38H4L1 34Z", ["#414249", "#4b4850", "#393b43", "#504a49"][(i * 3 + j * j + j * i) % 4]!, ink) +
          line("M4 3H91", "#726462", 2),
      ),
    ),
  );
const timber = () =>
  many(12, (i) => r(i * 55, 0, 55, 360, i % 3 ? "#56382c" : "#633f2c", "#37231e")) +
  line("M0 200L210 0M640 210L430 0M335 0V340", ink, 39) +
  line("M0 200L210 0M640 210L430 0M335 0V340", oak, 30) +
  shelf(12);

// Dress recurring character types for their jobs while retaining the module's colours.
function costume(place: string, look: PcLook): PcLook {
  switch (place) {
    case "elspeth":
      return { ...look, female: true, style: "long", extras: ["circlet", "wrinkles"] };
    case "nell":
      return { ...look, classId: "commoner", garb: "#863e25", style: "braids", extras: ["apron", "spectacles"] };
    case "halvard":
      return { ...look, style: "cropped", extras: ["scar", "cap"] };
    case "brannoc":
      return { ...look, style: "long", extras: ["cap", "moustache", "wrinkles"] };
    case "odo":
      return { ...look, extras: ["straw_hat", "long_beard", "apron"] };
    case "tobin":
      return { ...look, style: "bald", extras: ["wrinkles", "spectacles"] };
    case "tolliver":
      return { ...look, extras: ["moustache", "apron", "wrinkles"] };
    default:
      return look;
  }
}

export function townVisit(place: string, guest: PcLook | string | null, hour: number, stones: readonly boolean[]) {
  const id = uid("visit"),
    paint = (key: string) => url(id + key);
  const defs =
    grad(id + "wood", "#ba7743", "#794127", "#3b221b") +
    grad(id + "glass", "#326692", "#75c3bc", "#ffe599") +
    grad(id + "metal", "#f9d58c", "#945429", "#d89244") +
    `<radialGradient id="${id}light"><stop stop-color="#ffe5a6" stop-opacity=".85"/><stop offset="1" stop-color="#fc8a2a" stop-opacity="0"/></radialGradient>
 <radialGradient id="${id}shade" r="68%"><stop offset=".49" stop-color="#100d20" stop-opacity="0"/><stop offset="1" stop-color="#0c0918" stop-opacity=".64"/></radialGradient>`;
  const glow = (x: number, y: number, size: number) => oval(x, y, size, size, paint("light"));
  const candle = (x: number, y: number, s = 1) =>
    g(
      x,
      y,
      s,
      oval(0, 0, 27, 6, brass, ink) + r(-10, -60, 20, 59, paper, brass) + r(-9, -58, 5, 54, gold) + glow(0, -68, 77) + g(0, -60, 1, flame),
    );
  const windowPane = () =>
    path("M-46 205V76Q-45 30 0 0Q45 30 46 76V205Z", paint("glass"), ink, 13) +
    line("M0 6V205M-45 78H45M-45 147H45", ink, 5) +
    many(3, (i) => g(0, 78 + i * 35, 1, line("M-45 0L0 35L45 0M-45 35L0 0L45 35", "#4f6361", 2)));
  const sun = () => rays(12, path("M-7 -30L0 -71L7 -30Z", gold, brass)) + oval(0, 0, 31, 31, paint("metal"), paper) + oval(0, 0, 21, 21, gold);
  const outdoors = ["odo", "elspeth", "brannoc"].includes(place);
  let wall = outdoors
    ? skyRect(id + "sky", skyAt(hour), 640, 250) +
      path("M0 157L87 96L106 107L172 72L311 158L500 93L640 136V288H0Z", "#435666") +
      path("M0 177Q100 116 321 181T640 155V400H0Z", "#39584a") +
      path("M0 223Q223 176 640 237V400H0Z", "#768148")
    : ["temple", "tobin", "nell", "halvard", "maren"].includes(place)
      ? stone()
      : timber();
  let front = "";
  switch (place) {
    case "shop":
      wall +=
        shelf(227) +
        g(198, 135, 0.92, shield("#235258")) +
        many(3, (i) => g(42 + i * 22, 222, 1, line("M0 0V-123", brass, 8) + path("M0 -175L-9 -119H9Z", slate, paper, 2))) +
        many(4, (i) => g(44 + i * 75, 320, 0.72, r(-37, -83, 74, 83, oak, ink) + line("M-36 -80L36 -4M36 -80L-36 -4", brass, 7)));
      front =
        g(
          114,
          364,
          1,
          path("M-73 0V-49Q-68 -83 -18 -84H40Q66 -84 66 -48V0Z", paint("wood"), ink, 4) +
            line("M-48 -77V0M41 -79V0", gold, 9) +
            line("M-72 -38H65", ink, 6) +
            r(-9, -48, 24, 26, brass, ink) +
            diamond(3, -35, 6, ink),
        ) + g(232, 377, 0.78, turn(-8, scroll()));
      break;
    case "magic":
      wall +=
        r(0, 0, 640, 340, "#202037") +
        many(
          3,
          (i) =>
            shelf(102 + i * 102) +
            (i === 1
              ? g(18, 204, 1, books())
              : many(6, (j) => g(36 + j * 52, 102 + i * 102, 0.74 + (j % 3) * 0.13, bottle(["#294e71", "#774058", "#257266"][(i + j) % 3]!)))),
        ) +
        g(
          190,
          159,
          1,
          oval(0, 0, 102, 102, "#16263a", gold) +
            ring(95, brass, 2) +
            rays(24, line("M0 -90V-81", gold, 2)) +
            turn(32, oval(0, 0, 35, 88, "none", teal) + oval(0, 0, 88, 32, "none", teal)) +
            sun(),
        );
      front = g(149, 371, 1, book()) + g(302, 374, 0.85, turn(9, scroll())) + g(42, 378, 0.84, bottle("#40857e"));
      break;
    case "temple":
      wall +=
        many(3, (i) => g(62 + i * 110, 18, 1.04, windowPane())) +
        g(172, 129, 0.86, glow(0, 0, 142) + sun()) +
        r(0, 248, 640, 94, slate, ink) +
        r(0, 244, 640, 10, "#a59986") +
        r(75, 251, 196, 94, "#7b3234", gold);
      front = many(5, (i) => candle(43 + i * 50, 365 + (i % 2) * 12, [0.9, 1.4, 1.1, 1.65, 0.86][i]!));
      break;
    case "sell":
      wall +=
        g(173, 0, 1.32, banner("#284746")) +
        g(
          173,
          328,
          1,
          r(-69, -12, 138, 12, brass, ink) +
            r(-6, -227, 12, 216, gold, ink) +
            line("M-104 -178L0 -209L104 -178", gold, 8) +
            oval(0, -208, 12, 12, brass, paper) +
            diamond(0, -234, 15) +
            [-100, 100]
              .map((x) => g(x, -180, 1, line("M-47 104L0 0L47 104", gold, 3) + path("M-53 104H53Q0 163 -53 104", paint("metal"), ink, 3)))
              .join(""),
        );
      front =
        many(6, (i) =>
          g(
            53 + i * 36,
            366 + (i % 2) * 14,
            1,
            many(2 + (i % 4), (j) => oval(0, -j * 7, 22, 6, gold, oak)),
          ),
        ) +
        g(
          303,
          377,
          1,
          path("M-44 -34L-26 -52H24L44 -34L0 0Z", "#19967e", ink, 3) +
            path("M-41 -34L-19 -34L0 0L22 -34L8 -51H-8L-19 -34", teal) +
            line("M-42 -34H43", paper, 2),
        );
      break;
    case "tavern":
      wall +=
        path("M0 313V192A153 153 0 0 1 306 192V313Z", "#211b21", oak, 22) +
        glow(151, 235, 174) +
        many(8, (i) => fire(42 + i * 29, 291, 1 + ((i * 7) % 5) / 4)) +
        line("M15 306L285 278M50 275L250 306", oak, 18) +
        line("M151 52V152", ink, 6) +
        path("M89 156Q151 118 213 156Q206 236 151 234Q96 236 89 156", ink) +
        oval(151, 155, 62, 10, slate, ink);
      front =
        g(57, 378, 1.2, mug()) +
        g(
          221,
          368,
          1,
          oval(0, 0, 89, 14, oak, gold) +
            oval(0, -15, 75, 30, paint("wood"), oak) +
            many(3, (i) => g(i * 33 - 30, -40, 1, line("M0 0L-10 23", gold, 6))),
        );
      break;
    case "inn":
      wall +=
        r(36, 42, 259, 266, "#241e29", ink) +
        g(165, 64, 0.77, windowPane()) +
        path("M30 42H305L255 103L295 295H229L212 99Q160 126 112 99L90 295H34L79 103Z", "#74343b", gold, 3) +
        path("M55 263L99 197H238L286 263Z", "#be9263", oak, 3) +
        oval(166, 211, 64, 14, paper) +
        r(50, 259, 241, 52, oak, ink) +
        line("M40 180V320M300 180V320", brass, 20) +
        oval(40, 181, 14, 14, gold) +
        oval(300, 181, 14, 14, gold);
      front = g(125, 357, 1.15, turn(-12, ring(21, gold, 8) + line("M18 0H109M97 0V18M80 0V14", gold, 9))) + candle(36, 374, 1.4);
      break;
    case "elspeth":
      wall += oval(165, 273, 148, 49, "#526746", "#adac68") + oval(165, 273, 105, 31, "#798951", "#adac68");
      for (const i of [0, 1, 5, 2, 4, 3]) {
        const a = (i * Math.PI) / 3 + 0.21,
          s = 1 - 0.18 * Math.cos(a);
        wall += g(
          165 + 133 * Math.sin(a),
          271 - 45 * Math.cos(a),
          s,
          oval(4, 0, 28, 6, "#374633") +
            path("M-20 0L-18 -103L-8 -118L13 -115L20 -100L23 0Z", "#65686a", ink, 3) +
            path("M-18 -102L-8 -118L13 -115L6 -105L-9 -99L-12 -3H-19Z", "#aba893") +
            diamond(2, -78, 15, ink) +
            line("M2 -57V-23M-6 -45L2 -37L10 -45", "#a7a594", 2) +
            (stones[i] ? `<g opacity=".22">${oval(2, -78, 36, 36, teal)}</g>` + diamond(2, -78, 11, teal) + diamond(2, -78, 5, paper) : ""),
        );
      }
      break;
    case "odo":
      wall +=
        r(0, 257, 640, 143, "#426e76") +
        many(18, (i) => r((i * 97) % 318, 275 + i * 7, 30 + (i % 4) * 12, 2, "#8cb4aa")) +
        path("M-10 241V68L89 12L194 65V241Z", "#d0b284", oak, 10) +
        line("M-8 123H193M96 28V224M-5 73L85 122L190 70", oak, 11) +
        line("M-15 77L89 8L211 74", "#71362a", 22) +
        r(60, 66, 54, 44, ink, oak) +
        g(170, 209, 1.08, wheel(true)) +
        many(8, (i) => g(i * 30, 320 + (i % 2) * 14, 1, line("M0 0l15 -9l9 3", paper, 3)));
      front = many(7, (i) =>
        g(
          61 + i * 25,
          412,
          1,
          turn(
            i * 8 - 23,
            line("M0 0V-96", gold, 3) + many(5, (j) => g(0, -78 - j * 9, 1, path("M0 0Q-15 -3 -10 -14L0 -4L10 -14Q15 -3 0 0", gold, brass))),
          ),
        ),
      );
      break;
    case "brannoc":
      wall +=
        r(0, 48, 640, 150, oak) +
        many(8, (i) => r(6 + i * 87, 64, 70, 134, "#2c2020")) +
        path("M-10 60L55 6H600L650 60Z", "#863f2b", ink, 6) +
        path("M0 217Q320 191 640 246V400H0Z", "#b09262") +
        path("M31 230V127Q45 49 224 89Q268 104 267 217Z", "#cbb795", oak, 5) +
        path("M35 202V129Q69 32 117 135V209Z", "#463230", brass, 6) +
        many(4, (i) => r(15, 183 + i * 16, 263, 16, oak, ink)) +
        g(93, 256, 0.67, wheel(false)) +
        g(248, 247, 0.54, wheel(false));
      front = line("M0 364L365 351", oak, 25) + line("M0 353L365 340", brass, 4) + many(3, (i) => r(20 + i * 140, 318, 26, 90, oak, ink));
      break;
    case "nell":
      wall +=
        path("M12 280V130Q154 52 297 130V280Z", ink, slate, 18) +
        glow(153, 223, 160) +
        many(9, (i) => fire(39 + i * 28, 265, [1, 1.75, 1.3, 2, 2.5, 1.5, 1, 1.7, 0.9][i]!)) +
        many(23, (i) => diamond(44 + ((i * 59) % 218), 93 + ((i * 37) % 130), 2 + (i % 3), gold)) +
        shelf(266);
      front = g(
        155,
        369,
        1,
        path("M-140 -119H118L112 -80Q40 -73 59 -28L94 -12V0H-64L-32 -27Q-8 -78 -56 -80Q-108 -85 -140 -119Z", slate, ink, 5) +
          path("M-140 -119H118V-108H-124Z", paper) +
          line("M-45 -6H82", "#8b979e", 6),
      );
      break;
    case "tolliver":
      wall +=
        g(79, 234, 0.94, cask()) +
        g(230, 234, 0.94, cask()) +
        shelf(302) +
        g(
          150,
          89,
          1,
          turn(
            -19,
            line("M-113 0H168", brass, 11) + path("M-142 -23H-60L-25 0L-60 23H-142Z", paint("wood"), ink, 3) + line("M-137 -16H-61", gold, 3),
          ),
        );
      front = g(74, 368, 1.35, mug()) + g(233, 373, 0.96, mug()) + g(161, 347, 1.4, bottle("#365647"));
      break;
    case "halvard":
      wall +=
        g(163, 0, 1.24, banner("#7f2b32")) +
        g(165, 151, 0.87, shield("#1f374b")) +
        many(2, (i) => g(40 + i * 246, 296, 1, line("M0 0V-212", oak, 11) + path("M0 -266L-13 -210H13Z", slate, paper, 2)));
      front =
        path("M24 326L227 320L329 375L46 393Z", paper, brass, 3) +
        line("M49 374Q185 371 113 348T198 333", "#63969d", 6) +
        g(221, 354, 0.45, sun()) +
        g(56, 362, 0.6, turn(-14, scroll()));
      break;
    case "tobin":
      wall +=
        g(
          163,
          146,
          1,
          oval(0, 0, 121, 121, "#1d344b", ink) +
            ring(114, gold, 4) +
            rays(12, oval(0, -73, 20, 37, paint("glass"), ink) + diamond(0, -86, 10, "#ba5443")) +
            sun(),
        ) +
        glow(163, 145, 128) +
        shelf(277);
      front = g(165, 372, 0.87, book()) + candle(33, 363, 1.65) + candle(297, 360, 1.4);
      break;
    case "maren":
      wall +=
        many(3, (i) => g(72 + i * 100, 47 - (i % 2) * 38, 0.92, windowPane())) +
        g(172, 140, 1.25, sun()) +
        shelf(243) +
        g(17, 316, 0.9, books());
      front = g(138, 363, 1.04, book()) + candle(289, 371, 1.7);
      break;
    case "marta":
      wall +=
        r(33, 54, 273, 191, paint("glass"), ink) +
        path("M33 159L92 122L224 165L305 108V245H33Z", "#45544d") +
        path("M33 196Q144 133 306 177V245H245Q174 147 91 245H33Z", slate, ink, 4) +
        line("M34 193Q154 129 306 173", paper, 5) +
        line("M109 54V245M234 54V245M33 102H306", oak, 12) +
        shelf(245);
      front =
        g(182, 370, 1, book()) +
        g(45, 369, 0.8, bottle("#293139")) +
        path("M47 321Q49 217 132 192Q124 276 47 321", paper, brass, 2) +
        line("M44 328L117 211", brass, 3);
      break;
    case "reeve":
    default: // A clerk's chamber for Greyfen's reeve and visiting speakers.
      wall +=
        g(19, 120, 1, books()) +
        shelf(120) +
        g(21, 213, 0.96, books()) +
        shelf(213) +
        many(4, (i) => g(45 + i * 76, 290, 0.48, scroll())) +
        shelf(290);
      front = g(137, 375, 1.2, turn(-7, scroll())) + g(130, 345, 1, turn(6, scroll())) + candle(276, 367, 1.3);
  }
  const look = guest ?? npcLook(Object.hasOwn(hosts, place) ? hosts[place as Service] : "merchant");
  const counter = outdoors
    ? ""
    : r(0, 327, 640, 73, paint("wood"), ink) + many(4, (i) => line(`M0 ${332 + i * 19}h640`, oak, 2)) + line("M0 329H640", gold, 3);
  return (
    `<svg width="640" height="400" viewBox="0 0 640 400" overflow="hidden"><defs>${defs}</defs>` +
    r(0, 0, 640, 400, ink) +
    wall +
    (outdoors ? `<rect width="640" height="400" opacity="${0.45 * (1 - skyAt(hour).day)}" fill="#101930"/>` : "") +
    (typeof look === "string" ? g(324, 27, 1, look) : g(262, -9, 4.3, townBust(costume(place, look)))) +
    counter +
    front +
    r(0, 0, 640, 400, paint("shade")) +
    "</svg>"
  );
}
