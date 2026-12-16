// The Brackenford valley, drawn in a 900 by 480 frame. Other towns have a market road.
import type { SkyLook } from "./backdrops";
import { hash, uid } from "./paint";
const ink = "#101921",
  gold = "#e5be79",
  paper = "#f2e3c4",
  teal = "#8de5cd",
  rust = "#b45337";
const many = (n: number, f: (i: number) => string) => Array.from({ length: n }, (_, i) => f(i)).join("");
const g = (x: number, y: number, s: number, body: string, t = "") => `<g transform="translate(${x} ${y}) scale(${s}) ${t}">${body}</g>`;
const path = (d: string, c = ink, l = "none", w = 1) => `<path d="${d}" fill="${c}" stroke="${l}" stroke-width="${w}"/>`;
const line = (d: string, c = gold, w = 1) => path(d, "none", c, w);
const r = (x: number, y: number, w: number, h: number, c: string, l = "none") =>
  `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${c}" stroke="${l}"/>`;
const oval = (x: number, y: number, a: number, b: number, c: string, l = "none") =>
  `<ellipse cx="${x}" cy="${y}" rx="${a}" ry="${b}" fill="${c}" stroke="${l}"/>`;
const url = (id: string) => "url(#" + id + ")";
const grad = (id: string, ...cs: string[]) =>
  `<linearGradient id="${id}" x2="0" y2="1">${cs.map((c, i) => `<stop offset="${i / (cs.length - 1)}" stop-color="${c}"/>`).join("")}</linearGradient>`;
const diamond = (x: number, y: number, s = 5, c = gold) => path(`M${x} ${y - s}l${s} ${s} -${s} ${s} -${s} -${s}Z`, c);
export function landscape(name: string, sky: SkyLook, stones: readonly boolean[], banner = false) {
  const ward = name.toLowerCase().includes("brackenford");
  let seed = 1 + (hash(name) % 1000000);
  function rand() {
    seed = (seed * 16807) % 2147483647;
    return seed / 2147483647;
  }
  function pine(x: number, y: number, s: number, c: string) {
    return g(
      x,
      y,
      s,
      path("M-2 0V-23L-25 -19L-8 -40L-20 -37L-7 -57L-14 -54L-4 -76L-8 -74L0 -104L9 -72L5 -75L16 -54L9 -56L21 -35L10 -38L26 -17L3 -22V0Z", c),
    );
  }
  function house(x: number, y: number, s: number, tower = false) {
    const roof = tower ? "M-25 2L-12 -20L0 -72L11 -22L25 2Z" : "M-34 0L-11 -34H27L44 0Z";
    return g(
      x,
      y,
      s,
      r(-19, -4, 41, 67, "#573e39", ink) +
        r(-18, 0, 18, 60, "#bb8050") +
        (tower ? line("M0 -69V-97", "#412f30", 2) + path("M1 -97Q13 -102 34 -93L21 -91L29 -85L1 -89Z", rust) : r(18, -46, 6, 25, "#543939")) +
        path(roof, "#243340", ink) +
        path(roof, url("etch")) +
        path(tower ? "M-25 2L-12 -20L0 -72L-7 -20L-11 2Z" : "M-34 0L-11 -34L-5 0Z", "#cc7442") +
        line("M-18 4H21M-18 21H20M-2 1V50M-17 23L-2 39M20 23L0 39", "#362f32", 2) +
        many(3, (i) => r(i * 13 - 15, 8, 5, 9, i === 1 ? "#ffc675" : ink, ink)) +
        r(-9, 29, 9, 21, ink),
    );
  }

  const id = uid("land");
  const sun = sky.orb;
  const scene =
    "<defs>" +
    grad("sky", banner ? "#273f53" : sky.top, banner ? "#ea9963" : sky.horizon, "#e0ab78") +
    grad("land", "#9c7342", "#414d3d", "#10202a") +
    '<radialGradient id="glow"><stop stop-color="#ffd47c"/><stop offset="1" stop-color="#fda054" stop-opacity="0"/></radialGradient><pattern id="etch" width="5" height="6" patternUnits="userSpaceOnUse"><path d="M0 6L5 0" stroke="#060e19" opacity=".28"/></pattern></defs>' +
    r(0, 0, 900, 480, url("sky")) +
    many(85, () => diamond(rand() * 900, rand() * 152, rand() * 1.5, sky.stars ? paper : "none")) +
    (sun || banner
      ? g(
          banner ? 0 : sun!.u * 650 - 470,
          banner ? 0 : 26 - sun!.v * 87,
          banner ? 1 : 0.85,
          oval(590, 133, 234, 205, url("glow")) +
            oval(590, 133, 65, 65, sun?.colour ?? "#ffe7a1") +
            many(42, (i) =>
              g(590, 133, 1, line("M0 -71V-" + (82 + rand() * 110), sky.stars ? "none" : "#f6cb82", 0.65), "rotate(" + (i * 360) / 42 + ")"),
            ),
        )
      : "") +
    many(18, () => g(rand() * 900, 50 + rand() * 123, 0.4 + rand(), path("M-90 0L-14 -3L2 -7L19 -4L50 -4L90 0Z", "#ffcf8b88"))) +
    path("M0 85L90 133L174 78L207 115L225 107L340 172L398 117L454 160L504 133L607 202L730 98L766 125L830 67L900 130V300H0Z", "#805054") +
    path("M0 85L90 133L174 78L207 115L225 107L340 172L398 117L454 160L504 133L607 202L730 98L766 125L830 67L900 130V300H0Z", url("etch")) +
    path("M0 128L180 200L263 149L415 232L493 177L602 230L788 145L900 166V310H0Z", "#4c4148") +
    many(130, (i) => pine(i * 7, 273, 0.2 + rand() * 0.45 + 0.5 * Math.cos(i / 15) ** 2, "#303340")) +
    many(9, (i) => g(382 + rand() * 138, 59 + rand() * 60, 0.35 + rand() * 0.55, path("M-12 -3Q-6 -5 0 0Q6 -7 12 -6Q4 -3 0 4Z"))) +
    house(304, 155, 1.35, true) +
    house(366, 192, 1.2, true) +
    house(250, 201, 0.9, true) +
    house(647, 185, 1.05, true) +
    many(18, (i) => house(i * 54, 234 + rand() * 20, 0.8 + rand() * 0.6)) +
    path("M0 280Q280 297 510 277T900 271V480H0Z", url("land")) +
    path("M0 301Q460 262 618 294Q725 304 900 290V320Q737 330 574 302Q433 284 0 314Z", "#daa165") +
    many(80, () => r(rand() * 880, 284 + rand() * 17, rand() * 42, 1, "#ffdc8daa")) +
    many(24, (i) => pine(i % 2 ? 900 - rand() * 125 : rand() * 94, 328 + rand() * 120, 1 + rand() * 3, ink)) +
    (banner
      ? ""
      : ward
        ? oval(455, 385, 251, 44, "#252a29") +
          oval(455, 385, 216, 31, "#111d20", "#93754b") +
          many(6, (i) => {
            const [x, y, s] = [
              [295, 362, 0.8],
              [455, 351, 0.82],
              [615, 362, 0.8],
              [213, 402, 1.05],
              [698, 402, 1.05],
              [455, 439, 1.12],
            ][i]! as [number, number, number];
            return g(
              x,
              y,
              s,
              oval(0, 0, 53, 6, ink) +
                path("M-25 0L-19 -75L-10 -91L12 -95L23 -80L28 0Z", "#364651", ink, 2) +
                path("M-25 0L-19 -75L-10 -91L12 -95L-11 -79L-14 -46Z", "#e4af68") +
                path("M12 -95L23 -80L28 0H12Z", "#1c2831") +
                line("M-9 -43L0 -36L10 -43M0 -36V-15M-6 -30L6 -23", "#a79062", 2) +
                oval(0, -61, 10, 12, ink, gold) +
                (stones[i] ? oval(0, -61, 49, 49, url("glow")) + diamond(0, -61, 10, teal) : ""),
            );
          })
        : path("M396 480Q622 399 466 357T522 307L582 307Q462 331 536 357T634 480Z", "#ac8a58") +
          house(187, 319, 1.7) +
          house(740, 337, 1.9) +
          house(268, 303, 1.1, true)) +
    many(380, () => g(rand() * 900, 393 + rand() * 88, 0.25 + rand(), path("M0 1L-8 -11L0 -5L4 -17L4 -3L12 -8L6 1Z", rand() > 0.8 ? "#ad8348" : ink))) +
    path("M0 402Q207 453 359 462L511 474Q706 465 900 405V480H0Z", ink) +
    r(0, 0, 900, 480, banner ? "#10192122" : "rgba(9,18,42," + (1 - sky.day) * 0.53 + ")");
  return scene.replaceAll('id="', 'id="' + id + "-").replaceAll("url(#", "url(#" + id + "-");
}
