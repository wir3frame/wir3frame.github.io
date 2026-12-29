// Town stage, 640 × 400. Work and wares on the left, a full-size speaker on the right.
import { isPlace, type Place } from "./expedition-towns";
import { skyAt, skyRect, townScene } from "./backdrops";
import { npcLook } from "./npcs";
import { uid } from "./paint";
import { townBust, type PcLook } from "./pcs";
import { ink, gold, paper, teal, rust, many, g, path, line, r, oval, url, grad, diamond } from "./scenery";

export const hosts = {
  shop: "smith",
  smith: "dwarf_smith",
  magic: "hedge_witch",
  temple: "acolyte",
  sell: "merchant",
  tavern: "barmaid",
  inn: "halfling_cook",
  hiring: "captain",
  harbour: "merchant",
};
export type Service = keyof typeof hosts;
/** The rooms a town's people can be met in, for `Npc.room`: the drawings made for BX's own townsfolk. */
export const ROOMS: Record<string, string> = {
  reeve: "Clerk's office",
  halvard: "Guardhouse",
  ada: "Gaol",
  nell: "Forge",
  kit: "Farrier's",
  odo: "Watermill",
  pome: "Cider press",
  hett: "Beehives",
  moss: "Market stall",
  brannoc: "Coach yard",
  quill: "Harbour office",
  fenn: "Boatyard",
  marta: "Room by the bridge",
  tolliver: "Taproom",
  peggy: "Seamen's tavern",
  lucan: "Playhouse",
  ivo: "Fiddle maker's",
  strike: "Clockmaker's",
  post: "Letter office",
  peal: "Bell tower",
  tobin: "Monastery",
  linen: "Chapel",
  maren: "Library",
  volt: "Alchemist's",
  elspeth: "Graveyard",
};
const oak = "#603923",
  brass = "#ae7539",
  slate = "#465561";
const turn = (a: number, body: string) => `<g transform="rotate(${a})">${body}</g>`;
const rays = (n: number, body: string) => many(n, (i) => turn((i * 360) / n, body));
const ring = (radius: number, c: string, w: number) => `<circle r="${radius}" fill="none" stroke="${c}" stroke-width="${w}"/>`;
const shelf = (y: number) => r(0, y, 640, 16, "#271b19") +
  many(5,i=>g(32+136*i,y+9,1,path("M-6 0H6L4 17L0 22L-4 17Z",brass,ink)+oval(0,9,2,2,paper))) + r(0, y, 640, 4, brass) + line(`M0 ${y + 7}h640`, oak, 3);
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
function emblem(town: string) {
  switch (town) {
    case "Siltwick":
      return path("M-43 12H43L24 34H-22ZM-5 -51V5H-39ZM3 -37L37 5H3Z", paper);
    case "Pippin End":
      return (
        oval(-12, 4, 23, 32, rust) + oval(12, 4, 23, 32, rust) + path("M0 -21Q-28 -25 -30 -51Q-7 -49 0 -21M0 -21Q8 -46 31 -43Q27 -23 0 -21", gold)
      );
    case "Vesper Cross":
      return (
        path("M-37 -41Q0 -28 37 -41L31 12Q0 71 -31 12Z", paper) +
        path("M-26 -19L-6 -11Q-22 0 -26 -19M26 -19L6 -11Q22 0 26 -19M-17 9Q0 16 17 9Q0 39 -17 9", ink)
      );
    case "Lastlight":
      return rays(6, line("M0 0V-46M-10 -36L0 -25L10 -36", paper, 4));
    case "Drymere":
      return path("M22 -56L-35 8H-7L-23 55L35 -12H6Z", gold);
    default:
      return path("M0 -62L12 -15L44 -5L12 5L0 62L-12 5L-44 -5L-12 -15Z", gold) + oval(0, -5, 12, 12, brass, paper);
  }
}
const shield = (color: string, town = "") =>
  path("M-65 -68Q0 -90 65 -68L59 14Q48 64 0 92Q-48 64 -59 14Z", color, ink, 8) +
  line("M-59 -63Q0 -83 59 -63L53 13Q44 59 0 85Q-44 59 -53 13Z", gold, 5) +
  emblem(town);
const wheel = (mill: boolean) =>
  rays(12, r(-5, -100, 10, 100, oak, ink) + line("M-3 -95V0", brass, 2) + (mill ? r(-24, -111, 48, 20, oak, ink) + r(-23, -111, 47, 4, brass) : "")) +
  ring(90, ink, 16) +
  ring(90, oak, 11) +
  ring(85, brass, 2) +
  oval(0, 0, 20, 20, brass, ink) +
  oval(0, 0, 12, 12, oak, ink);
const book = () =>
  path("M-125 0L-97 -56H100L125 0L0 12Z", rust, ink, 5) +
  path("M0 4Q-36 -14 -118 -5L-94 -60Q-27 -71 0 -52Q30 -71 94 -60L118 -5Q36 -14 0 4", paper, brass, 3) +
  many(6, (i) => line(`M${-85 - i * 3} ${i * 7 - 53}q42 -4 73 6M12 ${i * 7 - 47}q30 -10 ${72 + i * 3} -6`, "#956946", 2)) +
  path("M-2 -50L-9 23L0 18L8 23Z", rust) +
  path("M-7 13H5M-6 9H5", "none",gold,2) +
  g(-78,-47,1,oval(0,0,12,12,rust,brass)+diamond(0,0,7,gold));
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
  diamond(5, -21, 10, paper) + diamond(5,-21,5,brass) +
  line("M-9 -59H8M-16 -12Q0 -6 16 -12", gold,1.5);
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
    case "strike":
      return { ...look, female: true, style: "braids", hair: "#e0d1bc", garb: "#27606d", extras: ["spectacles", "earrings"] };
    case "post":
      return { ...look, style: "cropped", hair: "#9e5034", garb: "#753237", extras: ["moustache", "cap"] };
    case "peal":
      return { ...look, style: "long", garb: "#2c3d62", extras: ["veil", "wrinkles"] };
    case "volt":
      return { ...look, style: "long", hair: "#c39355", extras: ["spectacles", "long_beard"], garb: "#334e76" };
    case "pome":
      return { ...look, style: "braids", hair: "#51312b", extras: ["circlet", "spectacles"], garb: "#6c2733" };
    case "hett":
      return { ...look, style: "braids", hair: "#cf8a43", extras: ["straw_hat", "apron"] };
    case "lucan":
      return { ...look, style: "long", hair: "#311e28", extras: ["moustache", "earrings", "cap"], garb: "#823951" };
    case "fenn":
      return { ...look, style: "cropped", hair: "#bea487", extras: ["eyepatch", "long_beard", "cap"] };
    case "quill":
      return {
        ...look,
        style: "long",
        extras: ["moustache", "spectacles", "cap"],
      };
    case "peggy":
      return {
        ...look,
        style: "long",
        garb: "#8b3942",
        extras: ["earrings", "apron"],
      };
    case "moss":
      return {
        ...look,
        style: "bald",
        garb: "#315848",
        extras: ["moustache", "apron"],
      };
    case "ivo":
      return { ...look, style: "long", extras: ["wrinkles", "moustache"] };
    case "kit":
      return {
        ...look,
        hair: "#815141",
        style: "cropped",
        extras: ["apron", "moustache"],
      };
    case "linen":
      return {
        ...look,
        style: "long",
        hair: "#aaa4a1",
        extras: ["circlet", "wrinkles"],
      };
    case "elspeth":
      return {
        ...look,
        female: true,
        style: "long",
        extras: ["circlet", "wrinkles"],
      };
    case "nell":
      return {
        ...look,
        classId: "commoner",
        garb: "#863e25",
        style: "braids",
        extras: ["apron", "spectacles"],
      };
    case "halvard":
      return { ...look, style: "cropped", extras: ["cap"] };
    case "brannoc":
      return {
        ...look,
        style: "long",
        extras: ["cap", "moustache", "wrinkles"],
      };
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

const keepers: Record<Place, Partial<Record<Service, string>>> = {
  Siltwick: {
    shop: "guard",
    magic: "hedge_witch",
    temple: "acolyte",
    sell: "fence",
    tavern: "barmaid",
    inn: "innkeeper",
    hiring: "mercenary",
  },
  "Pippin End": {
    shop: "huntsman",
    magic: "hermit",
    temple: "priestess",
    sell: "farmer",
    tavern: "halfling_cook",
    inn: "lady",
    hiring: "elf_scout",
  },
  "Vesper Cross": {
    shop: "knight",
    magic: "elf_mage",
    temple: "priest",
    sell: "merchant",
    tavern: "minstrel",
    inn: "lord",
    hiring: "captain",
  },
  Lastlight: { shop: "smith", magic: "elf_mage", temple: "acolyte", sell: "dwarf_lord", tavern: "halfling_cook", inn: "minstrel", hiring: "guard" },
  Drymere: {
    shop: "dwarf_smith",
    magic: "alchemist",
    temple: "sage",
    sell: "dwarf_lord",
    tavern: "mercenary",
    inn: "apprentice",
    hiring: "captain",
  },
};
function shopWindow(town: Place, hour: number) {
  const view = g(326, 0, 1, townScene(town, hour, 314, 242));
  switch (town) {
    case "Lastlight":
      return (
        view +
        line("M330 0V245H640M330 7H640M482 0V245M330 110H640", oak, 10) +
        many(16, (i) => g(334 + i * 19, 10, 1, path("M0 0L7 " + (13 + ((i * 23) % 41)) + "L14 0Z", "#c8ecf2")))
      );
    case "Siltwick":
      return (
        view +
        line("M327 0V246H640M326 9H640", oak, 18) +
        line("M330 8Q412 89 494 8T658 8", gold, 4) +
        many(7, (i) => line(`M${332 + i * 15} 11l-8 39`, brass, 2))
      );
    case "Pippin End":
      return (
        view +
        many(8, (i) => g(320 + i * 40, 0, 1, path("M0 0H40V33Q20 63 0 33Z", i % 2 ? paper : rust, oak, 2))) +
        line("M332 44V245H640", oak, 11) +
        many(5, (i) => g(346 + 60 * i, 230, 1, oval(0, 0, 14, 13, rust, ink) + path("M0 -10Q0 -28 20 -21Q16 -10 0 -10", "#85a848", ink)))
      );
    case "Vesper Cross":
      return (
        view +
        path("M315 0H640V240H604L615 83Q480 38 354 87L382 242H315L334 84Z", "#641d37", gold, 4) +
        line("M321 0Q485 84 640 0M322 85L359 81M610 80L640 87", gold, 5)
      );
    case "Drymere":
      return (
        view +
        path("M318 250V0H640V250H620V149A137 125 0 0 0 346 149V250Z", "#a76240", ink, 5) +
        line("M329 248V149A154 141 0 0 1 637 149V248", gold, 5) +
        path("M452 0H510L501 44H462Z", brass, ink, 3) +
        path("M480 4L469 24H480L477 40L495 16H484L491 4Z", paper)
      );
  }
}
/** What a built settlement changes about a visit: which room it's in, and the view from a shop's window. */
export interface VisitScene {
  room?: string;
  view?: (hour: number, w: number, h: number) => string;
}
export function townVisit(who: string, guest: PcLook | string | null, hour: number, stones: readonly boolean[], town = "", scene: VisitScene = {}) {
  const place = scene.room && Object.hasOwn(ROOMS, scene.room) ? scene.room : who === "smith" ? "nell" : who === "harbour" ? "quill" : who;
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
    g(x, y, s, oval(0, 0, 27, 6, brass, ink) + r(-10, -60, 20, 59, paper, brass) + r(-9, -58, 5, 54, gold) + glow(0, -68, 77) + g(0, -60, 1, flame));
  const windowPane = () =>
    path("M-46 205V76Q-45 30 0 0Q45 30 46 76V205Z", paint("glass"), ink, 13) +
    line("M0 6V205M-45 78H45M-45 147H45", ink, 5) +
    many(3, (i) => g(0, 78 + i * 35, 1, line("M-45 0L0 35L45 0M-45 35L0 0L45 35", "#4f6361", 2)));
  const sun = () => rays(12, path("M-7 -30L0 -71L7 -30Z", gold, brass)) + oval(0, 0, 31, 31, paint("metal"), paper) + oval(0, 0, 21, 21, gold);
  const outdoors = ["odo", "elspeth", "brannoc", "fenn", "hett", "moss"].includes(place);
  let wall = outdoors
    ? skyRect(id + "sky", skyAt(hour), 640, 250) +
      path("M0 157L87 96L106 107L172 72L311 158L500 93L640 136V288H0Z", "#435666") +
      path("M0 177Q100 116 321 181T640 155V400H0Z", "#39584a") +
      path("M0 223Q223 176 640 237V400H0Z", "#768148")
    : ["temple", "tobin", "nell", "halvard", "maren", "kit", "ada", "linen", "volt"].includes(place)
      ? stone()
      : timber();
  let front = "";
  switch (place) {
    case "quill":
      wall +=
        r(23, 44, 283, 223, paint("glass"), ink) +
        r(24, 190, 281, 78, "#296271") +
        path("M47 188H273L245 221H83Z", oak, ink, 4) +
        line("M157 60V194", oak, 7) +
        path("M148 74L59 171H148ZM167 90L235 167H167Z", paper, oak, 3) +
        many(9, (i) => line(`M${29 + ((i * 93) % 215)} ${229 + i * 4}h49`, teal, 2)) +
        shelf(269);
      front = g(146, 373, 1, book()) + g(294, 366, 0.7, bottle("#193346")) + path("M297 323Q257 286 257 224Q308 252 297 323", gold, brass);
      break;
    case "peggy":
      wall +=
        g(154, 0, 1.21, banner("#24605c")) +
        path("M54 145Q108 183 163 140C135 54 239 56 221 119L262 127L217 137Q251 225 137 225Q79 211 54 145Z", paper, ink, 4) +
        oval(205, 104, 5, 5, ink) +
        path("M158 130L218 142L205 158L162 149L124 173L134 146Z", rust, ink);
      front = g(56, 372, 1, mug()) + g(232, 356, 1.35, mug()) + g(134, 355, 1.3, bottle("#325046"));
      break;
    case "fenn":
      wall +=
        r(0, 205, 640, 198, "#416c75") +
        many(22, (i) => r((i * 97) % 315, 215 + i * 9, 39, 2, "#b1cec4")) +
        path("M9 162Q149 208 330 154L270 238H62Z", oak, ink, 6) +
        line("M10 166Q149 213 329 158", gold, 6) +
        line("M108 180V18", oak, 8) +
        path("M115 30Q198 96 242 154H115Z", paper, brass, 3) +
        path("M100 55L37 155H100Z", rust, ink);
      front = g(123, 382, 1.27, wheel(false)) + line("M0 389H320", oak, 18);
      break;
    case "pome":
      wall +=
        r(42, 43, 26, 292, oak, ink) +
        r(257, 43, 26, 292, oak, ink) +
        r(21, 66, 286, 33, paint("wood"), ink) +
        r(144, 12, 32, 174, oak, ink) +
        many(9, (i) => line(`M143 ${103 + i * 8}l34 -6`, gold, 3)) +
        r(80, 178, 162, 19, brass, ink) +
        many(11, (i) => r(76 + i * 16, 199, 16, 119, oak, ink)) +
        line("M73 214H254M73 291H254", slate, 12);
      front = many(7, (i) =>
        g(
          46 + i * 33,
          353 + (i % 2) * 15,
          1,
          oval(0, 0, 23, 20, i % 3 ? rust : "#989640", oak) + line("M0 -15l-6 -17", oak, 4) + path("M-3 -23Q14 -41 17 -27Z", "#548154"),
        ),
      );
      break;
    case "moss":
      wall +=
        many(7, (i) => path(`M${i * 94} 0h94v75q-47 69 -94 0Z`, i % 2 ? paper : rust, oak, 3)) +
        g(
          139,
          236,
          1,
          oval(0, 0, 95, 69, ink) + oval(0, -28, 96, 23, slate, ink) + oval(0, -28, 86, 16, "#d0893c") + line("M24 -22L111 -129", brass, 13),
        ) +
        shelf(306);
      front =
        oval(162, 365, 133, 18, oak, gold) +
        many(3, (i) => g(82 + i * 80, 344, 1, oval(0, 0, 47, 23, paint("wood"), oak) + line("M-20 -18l-7 17M4 -20l-7 17M28 -17l-7 17", gold, 4)));
      break;
    case "hett":
      wall +=
        many(3, (i) =>
          g(
            55 + i * 104,
            266,
            [0.81, 1.18, 0.92][i]!,
            many(9, (j) => oval(0, -14 * j, 61 - j * j * 0.67, 18, paint("metal"), oak)) + oval(0, -23, 13, 14, ink),
          ),
        ) +
        r(0, 282, 330, 21, oak, ink) +
        many(3, (i) => r(18 + i * 134, 301, 24, 105, oak, ink)) +
        many(10, (i) =>
          g(
            33 + i * 28,
            69 + ((i * 47) % 72),
            0.8,
            oval(-6, -7, 8, 6, paper) + oval(6, -7, 8, 6, paper) + oval(0, 0, 9, 5, gold, ink) + r(-3, -5, 6, 10, ink),
          ),
        );
      break;
    case "lucan":
      wall +=
        r(24, 29, 297, 294, ink) +
        g(173, 128, 1, sun()) +
        [-1, 1]
          .map((k) => g(172 + k * 92, 0, 1, path("M-60 0H60L26 181L68 308H-66L-23 181Z", "#8a2939", gold, 3) + line("M-25 181H26", gold, 12)))
          .join("");
      front = many(5, (i) => candle(34 + i * 61, 371, 0.9 + (i % 2) * 0.25));
      break;
    case "ivo":
      wall +=
        g(
          171,
          167,
          1,
          turn(
            28,
            path("M-16 -51Q-82 -39 -46 4Q-30 26 -59 55Q-104 131 0 137Q104 131 59 55Q30 26 46 4Q82 -39 16 -51Z", paint("wood"), gold, 4) +
              r(-13, -134, 26, 211, ink, brass) +
              oval(0, -137, 21, 19, brass, ink) +
              many(4, (i) => r(-9 + i * 6, -133, 2, 230, paper)) +
              r(-29, 91, 58, 10, oak, ink),
          ),
        ) + line("M58 269L287 38", gold, 5);
      front = g(145, 367, 0.85, book()) + candle(288, 375, 1);
      break;
    case "linen":
      wall += g(163, 14, 1.4, windowPane()) + path("M162 60L221 148L162 233L103 148Z", "#734564", gold, 4) + g(162, 148, 0.58, sun()) + shelf(301);
      front = many(5, (i) => candle(31 + i * 67, 370, i % 2 ? 1.8 : 1.1)) + g(168, 377, 0.78, scroll());
      break;
    case "strike":
      wall +=
        g(
          151,
          127,
          1,
          oval(0, 0, 105, 105, oak, ink) +
            ring(95, gold, 6) +
            oval(0, 0, 87, 87, paper) +
            rays(12, line("M0 -78V-62", ink, 6)) +
            line("M0 -57V0L-17 -69", ink, 7) +
            diamond(0, 0, 9, brass),
        ) +
        line("M127 228V269M174 228V300", gold, 4) +
        oval(127, 275, 11, 24, brass, ink) +
        oval(174, 297, 11, 24, brass, ink);
      front = g(208, 365, 0.94, book()) + candle(46, 365, 1.3);
      break;
    case "post": {
      const letter = r(-39, -21, 78, 42, paper, oak) + line("M-39 -21L0 7L39 -21", brass, 2) + oval(0, 5, 7, 7, rust);
      wall +=
        many(9, (i) => g(67 + (i % 3) * 91, 83 + Math.floor(i / 3) * 74, 1, r(-46, -42, 92, 74, ink, brass) + turn(((i * 13) % 17) - 8, letter))) +
        shelf(264);
      front = g(130, 352, 1.75, turn(-8, letter)) + g(247, 339, 1.27, turn(9, letter));
      break;
    }
    case "peal":
      wall +=
        g(169, 22, 1, windowPane()) +
        r(21, 43, 286, 21, oak, ink) +
        line("M160 59V265", gold, 6) +
        oval(160, 253, 18, 18, brass, ink) +
        path("M68 238Q103 204 103 151C103 52 217 52 217 151Q217 204 252 238Z", paint("metal"), ink, 5) +
        line("M93 212H227M87 222H234", gold, 4);
      front = many(5, (i) => candle(45 + i * 53, 373, 1 + (i % 3) * 0.24));
      break;
    case "ada":
      wall +=
        r(32, 45, 270, 210, paper, oak) +
        many(6, (i) =>
          g(
            54,
            76 + i * 29,
            1,
            many(4, (j) => g(j * 57, 0, 1, line("M0 0V17M10 0V17M20 0V17M30 0V17M-5 16L36 0", i === 5 ? rust : oak, 3))),
          ),
        ) +
        shelf(257);
      front = g(91, 366, 1, scroll()) + g(211, 360, 1.07, mug()) + g(272, 365, 0.74, turn(-12, scroll()));
      break;
    case "kit":
      wall +=
        path("M34 297V164A124 124 0 0 1 282 164V297Z", ink, slate, 14) +
        glow(153, 208, 170) +
        many(7, (i) => fire(63 + i * 30, 293, 1.5 + ((i * 7) % 4) * 0.52)) +
        shelf(294);
      front = g(
        149,
        314,
        1,
        line("M-63 -49C-109 84 109 84 63 -49", ink, 42) +
          line("M-63 -49C-109 84 109 84 63 -49", "#86939a", 32) +
          [-1, 1].map((k) => many(4, (i) => oval(k * [68, 69, 61, 40][i]!, i * 22 - 29, 5, 5, ink))).join(""),
      );
      break;
    case "volt":
      wall +=
        g(
          163,
          162,
          1,
          oval(0, 0, 122, 121, "#23394a", gold) +
            ring(109, brass, 4) +
            rays(24, line("M0 -103V-90", gold, 3)) +
            path("M26 -81L-48 13H-4L-28 79L49 -12H9Z", gold, paper, 3),
        ) + shelf(284);
      front = many(4, (i) => g(49 + i * 64, 366 + (i % 2) * 8, 1 + (i % 2) * 0.3, bottle(["#308578", "#983e25", "#9c7942", "#453279"][i]!)));
      break;
    case "shop":
      wall +=
        shelf(227) +
        g(198, 135, 0.92, shield("#235258", town)) +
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
    case "hiring":
      // The notice board, over a bench with someone's pack left on it.
      wall +=
        r(24, 40, 282, 196, oak, ink) +
        r(37, 53, 256, 170, "#a8794a", "#794127") +
        many(7, (i) => {
          const col = i % 4;
          return g(
            73 + col * 62,
            i < 4 ? 70 : 148,
            1,
            turn(((i * 5) % 9) - 4, r(-24, 0, 48, 62, paper, "#aba893") + line("M-16 16H16M-16 25H12M-16 34H15M-16 43H6", slate, 2) + (i % 3 ? "" : diamond(12, 50, 7, "#9a3b3b")) + oval(0, 4, 4, 4, "#9a3b3b", ink)),
          );
        }) +
        r(18, 292, 294, 17, "#794127", ink) +
        r(39, 308, 15, 42, oak, ink) +
        r(276, 308, 15, 42, oak, ink);
      front = g(92, 292, 1, path("M-34 0V-43Q0 -68 34 -43V0Z", "#7b5b36", ink, 3) + r(-24, -29, 48, 22, "#94704a", ink) + r(-8, -34, 16, 12, brass, ink)) + line("M208 291L262 176", slate, 6) + path("M258 184L272 156L268 188Z", "#aba893", ink, 2) + candle(36, 374, 1.4);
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
        many(3, (i) => g(72 + i * 100, 47 - (i % 2) * 38, 0.92, windowPane())) + g(172, 140, 1.25, sun()) + shelf(243) + g(17, 316, 0.9, books());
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
  const service = Object.hasOwn(hosts, who) ? (who as Service) : null;
  const local = service && isPlace(town) ? town : null;
  if (local) wall += shopWindow(local, hour);
  else if (service && scene.view)
    wall += g(326, 0, 1, scene.view(hour, 314, 242)) + line("M330 0V245H640M330 7H640M482 0V245M330 110H640", oak, 10) + line("M325 0V250H640", brass, 2);
  const look = guest ?? npcLook(service ? ((local && keepers[local][service]) ?? hosts[service]) : "merchant");
  const counter = outdoors
    ? ""
    : r(0, 327, 640, 73, paint("wood"), ink) + many(4, (i) => line(`M0 ${332 + i * 19}h640`, oak, 2)) + line("M0 329H640", gold, 3);
  return (
    `<svg width="640" height="400" viewBox="0 0 640 400" overflow="hidden"><defs>${defs}</defs>` +
    r(0, 0, 640, 400, ink) +
    wall +
    (outdoors ? `<rect width="640" height="400" opacity="${0.45 * (1 - skyAt(hour).day)}" fill="#101930"/>` : "") +
    (typeof look === "string" ? g(324, 27, 1, look) : g(262, -9, 4.3, townBust(place === who ? costume(place, look) : look))) +
    counter +
    front +
    r(0, 0, 640, 400, paint("shade")) +
    "</svg>"
  );
}
