import { roomShell } from "../iso/room";
// The editor's isometric preview of a set piece (module/setpiece.ts): the field drawn by the battle
// screen's own renderer (src/iso/iso.ts), in the level's wallset, with its pillars, altars, braziers,
// statues and floor clutter, a few of the party at their anchor and the encounter's monsters at
// theirs, and its ways out marked. It shows the author roughly what the players will see when the
// battle opens.
import { spriteUse } from "../art/sprites";
import { defaultGear, monsterFigure, pcFigure } from "../art/figures";
import { type IsoField, type IsoMark, type IsoToken, IsoView, type Side, type Square } from "../iso/iso";
import { compileSetPiece, type SetPiece } from "../module/setpiece";
import { lookFor, pcLookOf } from "../game/looks";
import type { Wallset } from "../view3d/wallset";
import { h } from "../game/dom";

/** A few of a party, to stand at the party's anchor: one of each of the four basic classes. */
const PARTY: [name: string, classId: string][] = [
  ["Brenna", "fighter"],
  ["Tomas", "cleric"],
  ["Wren", "thief"],
  ["Imra", "magic_user"],
];
/** The most monsters the preview stands on the field. */
const MAX_MONSTERS = 8;
const FIGURE = 58;
/** The way the author last turned the view: kept while they edit, since each edit draws the preview anew. */
let lastTurn = 0;

export interface SetPiecePicture {
  field: IsoField;
  /** Squares for the party's figures, nearest the anchor first. */
  party: Square[];
  /** Squares for the monsters' figures, nearest the anchor first. */
  monsters: Square[];
  marks: IsoMark[];
}

/**
 * What the renderer draws for a set piece: its open squares as floor, its rock as rock (or a prop
 * standing on it), its floor props, and its exits; and where `partyCount` and `monsterCount` figures
 * stand, spreading out from each anchor over open squares.
 */
export function setPiecePicture(sp: SetPiece, partyCount: number, monsterCount: number): SetPiecePicture {
  const c = compileSetPiece(sp);
  const { width: w, height: hgt } = c.battlefield;
  const blocked = new Set(c.battlefield.blocked.map(([x, y]) => `${x},${y}`));
  const floor: Square[] = [];
  for (let y = 0; y < hgt; y++) for (let x = 0; x < w; x++) if (!blocked.has(`${x},${y}`)) floor.push([x, y]);
  const exits = c.battlefield.exits.flatMap((k) => {
    const m = /^(-?\d+),(-?\d+):(north|east|south|west)$/.exec(k);
    return m ? [{ square: [Number(m[1]), Number(m[2])] as Square, side: m[3] as Side }] : [];
  });
  const taken = new Set<string>();
  const spread = (from: readonly [number, number], n: number): Square[] => {
    const out: Square[] = [];
    const seen = new Set([`${from[0]},${from[1]}`]);
    const queue: Square[] = [[from[0], from[1]]];
    while (queue.length && out.length < n) {
      const s = queue.shift()!;
      const k = `${s[0]},${s[1]}`;
      if (!taken.has(k)) {
        taken.add(k);
        out.push(s);
      }
      for (let dy = -1; dy <= 1; dy++)
        for (let dx = -1; dx <= 1; dx++) {
          const t: Square = [s[0] + dx, s[1] + dy];
          const tk = `${t[0]},${t[1]}`;
          if (seen.has(tk) || t[0] < 0 || t[1] < 0 || t[0] >= w || t[1] >= hgt || blocked.has(tk)) continue;
          seen.add(tk);
          queue.push(t);
        }
    }
    return out;
  };
  const party = spread(c.party_anchor, partyCount);
  const monsters = spread(c.monster_anchor, monsterCount);
  // Exits marked on the square inside each one. osrlib keys a way out by the square's north or west
  // side, so one off the south or east edge is named from the square beyond the field.
  const marks: IsoMark[] = exits.map((e) => ({ square: [Math.min(e.square[0], w - 1), Math.min(e.square[1], hgt - 1)] as Square, cls: "exit" }));
  return { field: { floor, blocked: c.battlefield.blocked, walls: [], shell: sp.ground ? undefined : roomShell(c), exits, props: c.props }, party, monsters, marks };
}

/** How many of each monster the encounter has, for the preview: fixed counts as they are, dice as two. */
export function monsterFamilies(lines: { template_id: string; count_fixed: number | null }[], familyOf: (id: string) => string): string[] {
  const out: string[] = [];
  for (const l of lines) for (let i = 0; i < (l.count_fixed ?? 2) && out.length < MAX_MONSTERS; i++) out.push(familyOf(l.template_id));
  return out;
}

/** The preview itself: the view, with buttons to turn it and to fit it. */
export function setPieceIsoPreview(sp: SetPiece, wallset: Wallset, families: string[], room?: string): HTMLElement {
  const host = h("div", { class: "setpiece-iso" });
  const iso = new IsoView(host);
  const pic = setPiecePicture(sp, PARTY.length, families.length);
  const c = compileSetPiece(sp);
  iso.setWallset(wallset);
  iso.setField({ ...pic.field, props: c.props.map(p => ({...p, room})) });
  if (lastTurn) iso.rotate(lastTurn);
  const towards = (from: readonly [number, number], to: readonly [number, number]) => {
    const [ux, uy] = iso.screenDir(Math.sign(to[0] - from[0]), Math.sign(to[1] - from[1]) || (to[0] === from[0] ? 1 : 0));
    return { back: uy < -0.05, mirror: ux < -0.05, base: FIGURE };
  };
  const tokens = (): IsoToken[] => [
    ...pic.party.map((square, i) => {
      const [name, classId] = PARTY[i]!;
      return { id: `party-${i}`, square, markup: spriteUse(pcFigure(pcLookOf(lookFor(name), classId), defaultGear(classId), towards(square, c.monster_anchor)).markup) };
    }),
    ...pic.monsters.map((square, i) => ({ id: `monster-${i}`, square, markup: spriteUse(monsterFigure(families[i]!, towards(square, c.party_anchor)).markup) })),
  ];
  const show = () => iso.setDynamic(tokens(), pic.marks);
  show();
  iso.fit(1.2);
  const turn = (by: number) => () => {
    iso.rotate(by);
    lastTurn = (((lastTurn + by) % 4) + 4) % 4;
    show();
  };
  const tools = h(
    "div",
    { class: "setpiece-iso-tools" },
    h("button", { type: "button", class: "quiet small", textContent: "⟲", title: "Turn the view left", onclick: turn(-1) }),
    h("button", { type: "button", class: "quiet small", textContent: "⟳", title: "Turn the view right", onclick: turn(1) }),
    h("button", { type: "button", class: "quiet small", textContent: "Fit", title: "Show the whole field", onclick: () => iso.fit(1.2) }),
  );
  host.append(tools);
  return host;
}
