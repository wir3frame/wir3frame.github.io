// A wallset's isometric battle ground, as the art kit shows it: a small room drawn by the real iso
// renderer (src/iso/iso.ts), with walls, a shut and an open door, an exit, rubble, a web, a pool of
// burning oil, stairs down, a cache, and fixtures on the walls. It's drawn off-screen and its markup
// kept, so it needs a document.
import { IsoView, type IsoField, type Side, type Square } from "../iso/iso";
import type { Wallset } from "../view3d/wallset";

/** The sample room: 8 by 6 squares. */
function room(): IsoField {
  const floor: Square[] = [];
  const blocked: Square[] = [];
  const walls: { square: Square; side: Side }[] = [];
  for (let y = 0; y < 6; y++)
    for (let x = 0; x < 8; x++) {
      if ((x === 5 || x === 6) && (y === 1 || y === 2)) blocked.push([x, y]);
      else floor.push([x, y]);
      if (y === 0 && x !== 3) walls.push({ square: [x, y], side: "north" });
      if (x === 0 && y !== 2) walls.push({ square: [x, y], side: "west" });
      if (y === 5) walls.push({ square: [x, y], side: "south" });
      if (x === 7 && y !== 4) walls.push({ square: [x, y], side: "east" });
    }
  return {
    floor,
    blocked,
    walls,
    doors: [
      { square: [3, 0], side: "north", open: false },
      { square: [0, 2], side: "west", open: true },
    ],
    exits: [{ square: [7, 4], side: "east" }],
    features: [
      { kind: "stairs_down", cell: [3, 2] },
      { kind: "cache", cell: [1, 0] },
    ],
    fixtures: [
      { cell: [0, 0], side: "north", id: "sconce" },
      { cell: [2, 0], side: "north", id: "lever" },
      { cell: [0, 2], side: "west", id: "alcove" },
      { cell: [3, 0], side: "north", id: "plaque" },
    ],
    effects: [
      {
        kind: "web",
        squares: [
          [1, 4],
          [2, 4],
          [1, 3],
          [2, 3],
        ],
      },
      {
        kind: "burning_oil_pool",
        squares: [
          [4, 4],
          [5, 4],
          [4, 5],
          [5, 5],
        ],
      },
    ],
  };
}

/** The room in a wallset, as SVG markup at the given size. */
export function isoSwatch(ws: Wallset, width = 360, height = 220): string {
  if (typeof document === "undefined") return "";
  const host = document.createElement("div");
  host.style.cssText = `position:fixed;left:-10000px;top:0;width:${width}px;height:${height}px`;
  document.body.append(host);
  try {
    const view = new IsoView(host);
    view.setWallset(ws);
    view.setField(room());
    view.fit(2);
    view.svg.setAttribute("width", String(width));
    view.svg.setAttribute("height", String(height));
    // The battle view's stylesheet sizes .iso to fill its box; a swatch keeps its own size.
    view.svg.style.cssText += `;position:static;width:${width}px;height:${height}px;max-width:100%;border-radius:12px;cursor:default`;
    return view.svg.outerHTML;
  } finally {
    host.remove();
  }
}
