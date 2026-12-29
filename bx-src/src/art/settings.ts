// Layered woodcut landscapes in a 96-unit square. Geometry follows the subject,
// independent of the sprite IDs (which change every time a portrait is drawn).
import { hash } from "./paint";

export function setting(subject: string, identity = subject, width = 96, height = 96) {
  let state = hash(identity);
  const pick = (n: number) => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return Math.floor((state * n) / 4294967296);
  };
  const repeat = (n: number, f: (i: number) => string) => Array.from({ length: n }, (_, i) => f(i)).join("");
  const ink = "#111e29",
    gold = "#ebbd72";
  const shape = (d: string, fill = ink) => `<path fill="${fill}" d="${d}"/>`;
  const stroke = (d: string, color = gold) => `<path fill="none" stroke="${color}" stroke-width=".6" d="${d}"/>`;
  const disc = (x: number, y: number, r: number, c = gold) => `<circle cx="${x}" cy="${y}" r="${r}" fill="${c}"/>`;
  const x = 12 + pick(70),
    y = 13 + pick(24);
  const hills = (h: number, c: string) => shape("M0 96" + repeat(10, (i) => "L" + i * 11 + " " + (h + pick(25))) + "V96Z", c);
  const pines = () =>
    repeat(
      14,
      () =>
        `<g transform="translate(${pick(96)} 93) scale(${0.28 + pick(68) / 100})">${shape("M-4 0V-14L-16 -12L-5 -34L-10 -31L0 -70L9 -30L5 -34L17 -12L4 -14V0Z")}</g>`,
    );
  const stars = () => repeat(28, () => disc(pick(96), pick(56), 0.25 + pick(5) / 10, "#efe6c3"));
  const water = () => repeat(24, () => stroke("M" + pick(96) + " " + (50 + pick(44)) + "h" + (3 + pick(22)), "#86aea4"));
  const skyline = () =>
    repeat(8, (i) => {
      const a = i * 13,
        b = 29 + pick(38);
      return shape(`M${a} 96V${b}l6 -${6 + pick(19)} 7 10V96Z`) + stroke(`M${a + 4} ${b + 6}v4m4 -4v4`);
    });
  const lancets = () =>
    repeat(
      5,
      (i) =>
        `<g transform="translate(${i * 21 - 4} ${pick(8)})">${shape("M0 78V24Q0 13 9 6Q18 13 18 24V78Z", pick(2) ? "#a7513d" : "#426271")}${stroke("M1 65V24Q1 14 9 7Q17 14 17 24V65M9 7V76M0 27H18M0 41H18M0 55H18")}${disc(9, 19, 3)}</g>`,
    );
  const sunRadius = 8 + pick(11);
  const sun = `<circle cx="${x}" cy="${y}" r="${sunRadius+3}" stroke="#f6cc80" stroke-width=".55" opacity=".66" fill="none"/>` + disc(x, y, sunRadius);
  const flight = () => repeat(4, (i) => shape(`M${6+pick(78)} ${10+pick(21)}q3 -2 5 1q2 -3 5 -2q-4 2 -5 ${3+i%2}q-2 -3 -5 -2Z`));
  const leaves = () => repeat(16, () => shape(`M${pick(2)?pick(17):79+pick(17)} ${pick(60)}q2 -5 7 -4q-3 6 -7 4`,pick(2)?"#90a05c":"#527356"));
  let art: string;
  if (subject === "abbey") {
    art =
      sun +
      hills(37, "#625c4d") +
      shape("M0 96V42H6V29H12V42H19V25L27 10L35 25V35H65V26L73 13L81 26V43H96V96Z") +
      stroke("M22 32v8m8 -8v8M70 32v8m7 -8v8M3 56H93");
  } else if (subject === "forge") {
    art =
      shape("M0 70V15H96V70Z", "#793b2a") +
      shape("M0 68V26L16 9H80L96 26V68L79 38V15H17V38Z") +
      repeat(22, () => shape(`M${pick(96)} 77l-5 -${pick(48)} 12 40Z`, pick(2) ? "#bd5228" : "#fac567")) +
      stars();
  } else if (subject === "march") {
    art =
      hills(44, "#445865") +
      repeat(5, (i) => shape(`M${3 + i * 21} 80v-${48 + pick(28)}l17 4 -6 5 6 6 -14 -3v56Z`, i % 2 ? "#98442c" : "#c29449")) +
      hills(63, ink);
  } else if (subject === "grove") {
    art =
      disc(48, 32, 35, "#acac7d") +
      repeat(22, () => shape(`M${pick(96)} 0l-7 ${pick(37)} 16 -28Z`, "#2d5146")) +
      shape("M0 96V0H8L12 33L29 18L15 42L24 96ZM96 96V0H90L84 18L57 3L81 27L74 96Z");
  } else if (/gnoll|hyena|jackal/.test(subject)) {
    art = shape("M0 0H96V96H0Z","#ad6041") + sun + hills(26,"#73423b") +
      repeat(5,i=>shape(`M${3+i*22} 90V${15+pick(27)}l4 -9 3 11 -2 3v54Z`)) +
      stroke("M0 18Q26 37 49 22T96 14") + hills(60,ink);
  } else if (/golem|living_statue|gargoyle/.test(subject)) {
    art = repeat(5,i=>`<g transform="translate(${i*22-1} 0)">${shape("M1 0H20V10H17V77H4V10H1Z","#52636b")}${stroke("M1 8H20M6 12V64M9 12V62M2 66H20")}</g>`) + hills(59,ink);
  } else if (/spider|insect|beetle|ant_|scorpion/.test(subject)) {
    art = hills(30,"#384d48") + repeat(7,i=>stroke(`M0 0L${i*18} 89M0 ${i*12}Q${i*10} ${i*9} ${i*16} 0`,"#85a7a2")) + hills(71,ink);
  } else if (/fish|shark|eel|water|sea|whale|squid|octopus|crab|merman|crocodile/.test(subject)) {
    art = shape("M0 0H96L30 77L56 0L4 67Z", "#44717a") + water() + repeat(16, () => stroke(`M${pick(96)} 96q-8 -16 0 -22t1 -${pick(32)}`, "#699381"));
  } else if (/cleric|priest|noble|paladin|bishop|acolyte/.test(subject)) {
    art = lancets() + shape("M0 63H96V96H0Z");
  } else if (/magic|mage|wizard|seer|sorcer|witch|illusion|warlock|elemental/.test(subject)) {
    art =
      stars() +
      disc(x, y, 12, "#ede0b2") +
      disc(x + 5, y - 4, 11, "#213548") +
      repeat(
        3,
        (i) =>
          `<ellipse cx="48" cy="48" rx="45" ry="${16 + pick(12)}" transform="rotate(${i * 60 + pick(25)} 48 48)" fill="none" stroke="#c49261" stroke-width=".7"/>`,
      ) +
      hills(59, ink);
  } else if (/skeleton|zombie|ghoul|wight|ghost|wraith|vampire|mummy|spectre|undead/.test(subject)) {
    art =
      disc(x, y, 18, "#ccd6b5") +
      hills(45, "#50616a") +
      repeat(10, () => shape(`M${pick(96)} 87v-${18 + pick(36)}l4 -4h4l3 4V89Z`)) +
      shape("M0 79Q48 66 96 78V96H0Z");
  } else if (/dragon|drake|wyvern|giant|gr[iy]ff|roc|eagle|hawk|harpy/.test(subject)) {
    art = shape("M0 48L96 12V52L0 69Z", "#a95639") + sun + hills(18, "#724546") + hills(32, "#3c3840") + hills(56, ink);
  } else if (/dwarf|kobold|goblin|orc|troll|ooze|slime|worm|spider|bat|rat|cube|mold/.test(subject)) {
    art = disc(x, 53, 29, "#b46c3e") + repeat(13, (i) => shape(`M${i * 8} 0l4 ${5 + pick(43)}L${i * 8 + 10} 0Z`)) + hills(61, "#403135") + hills(74, ink);
  } else if (/thief|commoner|bandit|merchant|assassin|brigand/.test(subject)) {
    art = stars() + sun + skyline() + shape("M0 0H96V96H88V38Q50 -20 8 38V96H0Z");
  } else if (/fighter|knight|guard|soldier|veteran|warrior|berserker/.test(subject)) {
    art =
      disc(48, 44, 35) +
      repeat(32, (i) => `<path transform="rotate(${i * 11.25} 48 44)" d="M48 7V-${pick(28)}" stroke="#cca168" stroke-width=".65"/>`) +
      hills(63, ink);
  } else if (/snake|toad|lizard|frog|hydra|leech|swamp/.test(subject)) {
    art = sun + hills(33, "#59604c") + water() + repeat(26, () => shape(`M${pick(96)} 96l-3 -${17 + pick(36)} 7 52Z`));
  } else if (/elf|dryad|treant|sprite|pixie|stag|wolf|bear|boar|ape|cat/.test(subject)) {
    art = sun + hills(37, "#46594e") + pines() + shape("M0 0H9L12 29L35 6L13 39L22 96H0Z");
  } else {
    art = (pick(2) ? sun : stars()) + hills(21, "#78524b") + hills(41, "#485263") + (pick(2) ? pines() : skyline());
  }
  if (/fish|shark|eel|squid|whale|octopus|merman/.test(subject))
    art += repeat(15,()=>`<circle cx="${pick(96)}" cy="${pick(78)}" r="${.5+pick(19)/10}" fill="none" stroke="#9bdad2" opacity=".55" stroke-width=".6"/>`);
  else if (/grove|elf|dryad|treant|wolf|bear|stag|boar|pixie/.test(subject)) art += leaves();
  else if (/dragon|wyvern|roc|abbey|march|giant|eagle/.test(subject)) art += flight();
  else if (/wight|ghost|ghoul|mummy|skeleton|vampire|spectre|zombie/.test(subject))
    art += repeat(3,i=>shape(`M0 ${51+i*9}q28 -7 96 -2q-31 -1 -96 5Z`,"#63757e"));
  else if (/forge|dwarf|orc|kobold|slime|ooze|goblin/.test(subject))
    art += repeat(14,()=>stroke(`M${pick(96)} ${20+pick(54)}l1 -${1+pick(4)}`,"#ffbf75"));
  return `<svg width="${width}" height="${height}" viewBox="0 0 96 96" preserveAspectRatio="none" overflow="hidden">${art}<path d="M0 0H96V96H0Z" fill="#101923" opacity=".22"/></svg>`;
}
