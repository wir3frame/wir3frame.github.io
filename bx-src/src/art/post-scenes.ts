// Still lifes for the four dispatches. The rook on the wax is the sign of the post.
import { glow, lin, type Scene } from "./scene-kit";

export const postSeal = `<g stroke-linejoin="round"><path d="M-12 -3Q-11 -15 1 -13Q12 -14 13 -1Q16 10 4 13Q-10 15 -12 5Z" fill="#9f2d29" stroke="#451726" stroke-width="1.5"/><circle r="10" fill="#bc3930" stroke="#ed8553"/><path d="M-6 -6h3v3h2v-3h2v3h2v-3h3v5l-2 2 1 5H-5l1 -5 -2 -2Z" fill="#762028" stroke="#ffad6d" stroke-width=".85"/><path d="M-1 5V2Q0 0 1 2V5" fill="#eba460"/></g>`;

const letter = `<path d="M0 0H56V35H0Z" fill="#efcf91" stroke="#3b2630" stroke-width="2"/><path d="M1 34L24 14M55 34L33 14M0 0L28 21L56 0" fill="none" stroke="#a06b46" stroke-width="1.5"/><path d="M2 1H54L28 18Z" fill="#fff0bf"/><g transform="translate(28 20) scale(.55)">${postSeal}</g>`;
const proofs = Array.from(
  { length: 8 },
  (_, i) => `<path d="M0 ${i * 4}h${42 - (i % 3) * 5}" stroke="#412834" stroke-width="1.8" stroke-dasharray="6 1 3 2 9 1"/>`,
).join("");
const stillLife = (name: string, colour: string, objects: string): Scene => ({
  name,
  about: name,
  light: { x: 45, y: 28, c: "#ffdc8f", motes: "dust" },
  draw: (u) => ({
    defs:
      lin(u + "-alcove", [
        [0, "#101c2a"],
        [1, colour],
      ]) + glow(u + "-beam", "#ffdc90"),
    body: `<rect width="160" height="120" fill="url(#${u}-alcove)"/><circle cx="42" cy="26" r="80" fill="url(#${u}-beam)"/>
 <path d="M0 67L160 55V120H0Z" fill="#57352e"/><path d="M0 69L160 57M0 88L160 74M0 112L160 95" stroke="#301c27" stroke-width="3"/>
 <path d="M0 67L160 55M0 86L160 72M0 110L160 93" stroke="#b57c48"/>
 <ellipse cx="84" cy="87" rx="64" ry="14" fill="#1c1120" opacity=".6"/>${objects}`,
  }),
});

export const POST_SCENES: Record<string, Scene> = {
  post_rook: stillLife(
    "The blue mailbag",
    "#305777",
    `
 <path d="M25 80Q6 11 78 22T127 77" stroke="#4c2b23" stroke-width="9" fill="none"/>
 <g transform="rotate(-7 76 70)" stroke="#131d31" stroke-width="2"><rect x="25" y="38" width="103" height="53" fill="#203957" rx="8"/><path d="M25 45L18 24Q72 10 127 22L128 44Z" fill="#528ca2"/>
 <path d="M27 48H127L121 87H30Z" fill="#345c82"/><path d="M39 48V88M110 48V88" stroke="#905631" stroke-width="9"/><path d="M39 53V84M110 53V84" stroke="#ecc171" stroke-dasharray="2 3"/></g>
 <g transform="translate(41 42) rotate(-18)">${letter}</g><g transform="translate(72 63) rotate(9)">${letter}</g>`,
  ),
  post_vat: stillLife(
    "The printer’s proof",
    "#335b50",
    `
 <g transform="translate(61 13) rotate(11)"><rect width="68" height="83" fill="#d6ad70" stroke="#392636" stroke-width="3"/><rect x="4" y="5" width="60" height="72" stroke="#623931" fill="#f6dc9f"/><path d="M11 14H56M17 20H50" stroke="#52252e" stroke-width="4"/>
 <g transform="translate(12 29)">${proofs}</g><circle cx="50" cy="63" r="7" fill="#1a2932"/><path d="M44 61Q41 50 28 47L46 51L51 61" fill="#1a2932"/></g>
 <path d="M34 72Q9 27 42 8Q60 28 34 72Z" fill="#dde2bc"/><path d="M42 12L33 76M37 40L27 28M36 51L46 38" stroke="#784835"/><path d="M23 66H44V75L50 81V97H16V81L23 75Z" fill="#13202e" stroke="#d49c57" stroke-width="2"/><path d="M20 86L26 80V93H20Z" fill="#599091"/>`,
  ),
  post_writ: stillLife(
    "The judge’s dispatch box",
    "#644451",
    `
 <path d="M32 63L26 19L116 10L126 56Z" fill="#25192a" stroke="#bc8849" stroke-width="4"/><path d="M39 54L35 26L110 18L116 48Z" fill="#833344"/><path d="M22 61L125 50L140 62V87L43 101L22 88Z" fill="#16202d" stroke="#d2a859" stroke-width="2"/>
 <g transform="translate(48 52) rotate(-6)">${letter}</g><path d="M40 70L140 60V87L40 101Z" fill="#243440" stroke="#dca95f" stroke-width="2"/><path d="M52 70V99M125 63V89" stroke="#c38f56" stroke-width="7"/><path d="M80 66H96V85H80Z" fill="#edc574"/><path d="M88 73v7" stroke="#402331" stroke-width="4"/>`,
  ),
  post_wax: stillLife(
    "The great seal",
    "#973e2b",
    `
 <path d="M4 90L101 56L155 84L68 115Z" fill="#efd59b"/><g transform="translate(28 86) rotate(-14)">${proofs}</g>
 <path d="M81 67C112 49 70 33 87 17Q103 2 118 17C135 34 95 46 120 67Z" fill="#632830" stroke="#261b26" stroke-width="3"/><path d="M89 24Q91 16 101 15M95 39Q101 46 94 58" stroke="#dd875a" stroke-width="4" fill="none"/>
 <path d="M77 59H124L132 81H69Z" fill="#dfa94f" stroke="#603926" stroke-width="3"/><path d="M74 71H127M81 62H120" stroke="#fff0aa" stroke-width="2"/><g transform="translate(80 86) scale(1.55)">${postSeal}</g>`,
  ),
};
