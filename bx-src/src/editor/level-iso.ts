// The editor's isometric preview of a whole level: the level drawn as the battle screen would draw it
// (src/iso/iso.ts), in its wallset, with its stairs, caches and wall fixtures, each set piece's room
// as its set piece lays it out (module/setpiece-place.ts), and the selected cell marked. A click on a square selects its cell,
// as on the map.
import { fieldFromLevel } from "../iso/fields";
import { type IsoField, type IsoMark, IsoView, type Side, type Square } from "../iso/iso";
import type { LevelSpec } from "../engine/bxapi";
import type { LevelDressing } from "../module/sidecar";
import type { SetPiece } from "../module/setpiece";
import { placeSetPiece } from "../module/setpiece-place";
import type { Wallset } from "../view3d/wallset";
import { h } from "../game/dom";

type Cell = [number, number];

/** A set piece and the cells of the room it's fought in. */
export interface PlacedSetPiece {
  areaId?: string;
  cells: readonly (readonly [number, number])[];
  piece: SetPiece;
}

/**
 * Each set piece's rock and props laid over its room, where module/setpiece-place.ts puts them. Only
 * the room's own squares change; the level's walls and doors stay as the map has them. A set piece
 * that can't be used isn't drawn.
 */
export function laySetPieces(field: IsoField, pieces: PlacedSetPiece[], seed = ""): IsoField {
  const blocked = new Map((field.blocked ?? []).map((s) => [`${s[0]},${s[1]}`, s]));
  const props = [...(field.props ?? [])];
  for (const { cells, piece, areaId } of pieces) {
    const placed = placeSetPiece(piece, cells);
    if (!placed) continue;
    for (const t of placed.blocked) blocked.set(`${t[0]},${t[1]}`, t);
    props.push(...[...placed.props, ...placed.fringe ?? []].map(p => areaId ? {...p, room: seed+":"+areaId} : p));
  }
  const floor = field.floor.filter((s) => !blocked.has(`${s[0]},${s[1]}`));
  return { ...field, floor, blocked: [...blocked.values()], props };
}

/** What the preview draws of a level: its ground from the map, the things on it, and its set pieces' rooms. */
export function levelPicture(l: LevelSpec, dressing: LevelDressing | undefined, pieces: PlacedSetPiece[] = [], seed = ""): IsoField {
  const field = laySetPieces(fieldFromLevel(l), pieces, seed);
  const features = [
    ...l.transitions.map((t) => ({ kind: t.kind as string, cell: [t.position[0], t.position[1]] as Square })),
    ...l.features.filter((f) => f.cell && f.kind === "treasure_cache").map((f) => ({ kind: "cache", cell: [f.cell![0], f.cell![1]] as Square })),
  ];
  const fixtures = Object.entries(dressing?.fixtures ?? {}).flatMap(([side, id]) => {
    const m = /^(\d+),(\d+):(north|east|south|west)$/.exec(side);
    return m ? [{ cell: [Number(m[1]), Number(m[2])] as Square, side: m[3] as Side, id }] : [];
  });
  return { ...field, features, fixtures, dress: {seed, walls:dressing?.walls, doors:dressing?.doors} };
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
    const field = levelPicture(l, dressing, pieces, key.split(":").slice(-2).join(":"));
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
