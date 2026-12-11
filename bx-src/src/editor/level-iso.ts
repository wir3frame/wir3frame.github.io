// The editor's isometric preview of a whole level: the level drawn as the battle screen would draw it
// (src/iso/iso.ts), in its wallset, with its stairs, caches and wall fixtures, each set piece's room
// as its set piece lays it out, and the selected cell marked. A click on a square selects its cell,
// as on the map.
import { fieldFromLevel } from "../iso/fields";
import { type IsoField, type IsoMark, IsoView, type Side, type Square } from "../iso/iso";
import type { LevelSpec } from "../engine/bxapi";
import type { LevelDressing } from "../module/sidecar";
import { compileSetPiece, type SetPiece, setPieceProblems } from "../module/setpiece";
import type { Wallset } from "../view3d/wallset";
import { h } from "../game/dom";

type Cell = [number, number];

/** A set piece and the cells of the room it's fought in. */
export interface PlacedSetPiece {
  cells: readonly (readonly [number, number])[];
  piece: SetPiece;
}

/**
 * A set piece's rock and props laid over its room. A set piece isn't tied to the map, so its open
 * ground (all but the rock joined to its edge) is centred on the room. That rock is the room's
 * surround, which the map's walls already draw, so it isn't drawn; rock standing inside the field is.
 * Only the room's own squares change; the level's walls and doors stay as the map has them. A set
 * piece that can't be used isn't drawn.
 */
export function laySetPieces(field: IsoField, pieces: PlacedSetPiece[]): IsoField {
  const blocked = new Map((field.blocked ?? []).map((s) => [`${s[0]},${s[1]}`, s]));
  const props = [...(field.props ?? [])];
  for (const { cells, piece } of pieces) {
    if (!cells.length || setPieceProblems(piece).length) continue;
    const c = compileSetPiece(piece);
    const { width: w, height: hgt } = c.battlefield;
    const standing = new Set(c.props.map((p) => `${p.square[0]},${p.square[1]}`));
    const rock = new Set(c.battlefield.blocked.map(([x, y]) => `${x},${y}`).filter((k) => !standing.has(k)));
    // The rock joined to the field's edge, through rock.
    const outer = new Set<string>();
    const queue: Square[] = [];
    for (const k of rock) {
      const [x = 0, y = 0] = k.split(",").map(Number);
      if (x === 0 || y === 0 || x === w - 1 || y === hgt - 1) (outer.add(k), queue.push([x, y]));
    }
    while (queue.length) {
      const [x, y] = queue.pop()!;
      for (const [dx, dy] of [
        [1, 0],
        [-1, 0],
        [0, 1],
        [0, -1],
      ] as const) {
        const k = `${x + dx},${y + dy}`;
        if (rock.has(k) && !outer.has(k)) (outer.add(k), queue.push([x + dx, y + dy]));
      }
    }
    // Centre the open ground's box on the room's.
    const inside: Square[] = [];
    for (let y = 0; y < hgt; y++) for (let x = 0; x < w; x++) if (!outer.has(`${x},${y}`)) inside.push([x, y]);
    const box = (sq: readonly (readonly [number, number])[]) => ({
      x0: Math.min(...sq.map((s) => s[0])),
      y0: Math.min(...sq.map((s) => s[1])),
      x1: Math.max(...sq.map((s) => s[0])),
      y1: Math.max(...sq.map((s) => s[1])),
    });
    const roomSquares = cells.flatMap((cell) => squaresOf([cell[0], cell[1]]));
    const r = box(roomSquares);
    const p = box(inside);
    const ox = r.x0 - p.x0 + Math.floor((r.x1 - r.x0 - (p.x1 - p.x0)) / 2);
    const oy = r.y0 - p.y0 + Math.floor((r.y1 - r.y0 - (p.y1 - p.y0)) / 2);
    const room = new Set(roomSquares.map((s) => `${s[0]},${s[1]}`));
    const at = (s: readonly [number, number]): Square | null => {
      const t: Square = [s[0] + ox, s[1] + oy];
      return room.has(`${t[0]},${t[1]}`) ? t : null;
    };
    for (const s of c.battlefield.blocked) {
      if (outer.has(`${s[0]},${s[1]}`)) continue;
      const t = at(s as Square);
      if (t) blocked.set(`${t[0]},${t[1]}`, t);
    }
    for (const pr of c.props) {
      const t = at(pr.square);
      if (t) props.push({ square: t, kind: pr.kind });
    }
  }
  const floor = field.floor.filter((s) => !blocked.has(`${s[0]},${s[1]}`));
  return { ...field, floor, blocked: [...blocked.values()], props };
}

/** What the preview draws of a level: its ground from the map, the things on it, and its set pieces' rooms. */
export function levelPicture(l: LevelSpec, dressing: LevelDressing | undefined, pieces: PlacedSetPiece[] = []): IsoField {
  const field = laySetPieces(fieldFromLevel(l), pieces);
  const features = [
    ...l.transitions.map((t) => ({ kind: t.kind as string, cell: [t.position[0], t.position[1]] as Square })),
    ...l.features.filter((f) => f.cell && f.kind === "treasure_cache").map((f) => ({ kind: "cache", cell: [f.cell![0], f.cell![1]] as Square })),
  ];
  const fixtures = Object.entries(dressing?.fixtures ?? {}).flatMap(([side, id]) => {
    const m = /^(\d+),(\d+):(north|east|south|west)$/.exec(side);
    return m ? [{ cell: [Number(m[1]), Number(m[2])] as Square, side: m[3] as Side, id }] : [];
  });
  return { ...field, features, fixtures };
}

/** The four squares of a 10-foot cell. */
const squaresOf = (c: Cell): Square[] => [
  [c[0] * 2, c[1] * 2],
  [c[0] * 2 + 1, c[1] * 2],
  [c[0] * 2, c[1] * 2 + 1],
  [c[0] * 2 + 1, c[1] * 2 + 1],
];

export class LevelIso {
  readonly el: HTMLElement;
  private view: IsoView;
  /** What was last drawn, so a redraw that changes nothing on the level keeps the view as it is. */
  private drawn = "";

  constructor(onPick: (cell: Cell) => void) {
    const host = h("div", { class: "ed-iso-view" });
    this.view = new IsoView(host);
    this.view.svg.addEventListener("click", (e) => {
      if (this.view.dragged) return;
      const s = this.view.squareAt(e.clientX, e.clientY);
      if (s) onPick([Math.floor(s[0] / 2), Math.floor(s[1] / 2)]);
    });
    this.el = h(
      "div",
      { class: "ed-iso" },
      host,
      h(
        "div",
        { class: "ed-iso-tools" },
        h("button", { type: "button", class: "small quiet", textContent: "⟲", title: "Turn the view left", onclick: () => this.view.rotate(-1) }),
        h("button", { type: "button", class: "small quiet", textContent: "⟳", title: "Turn the view right", onclick: () => this.view.rotate(1) }),
        h("button", { type: "button", class: "small quiet", textContent: "Fit", title: "Show the whole level", onclick: () => this.view.fit(1.5) }),
        h("button", {
          type: "button",
          class: "small quiet",
          textContent: "To selected",
          title: "Centre on the selected cell",
          onclick: () => this.selected && this.view.centreOn(squaresOf(this.selected)[3]!),
        }),
      ),
    );
  }

  private selected: Cell | null = null;

  /** Draw this level (its key names it, so a different level is fitted afresh), with this cell selected. */
  show(key: string, l: LevelSpec, dressing: LevelDressing | undefined, wallset: Wallset, selected: Cell | null, pieces: PlacedSetPiece[] = []) {
    const field = levelPicture(l, dressing, pieces);
    const sig = JSON.stringify([key, wallset.id, field]);
    if (sig !== this.drawn) {
      const sameLevel = this.drawn.startsWith(JSON.stringify([key]).slice(0, -1));
      this.view.setWallset(wallset);
      this.view.setField(field);
      if (!sameLevel) this.view.fit(1.5);
      this.drawn = sig;
    }
    this.selected = selected;
    const marks: IsoMark[] = selected ? squaresOf(selected).map((square) => ({ square, cls: "target" })) : [];
    this.view.setDynamic([], marks);
  }
}
