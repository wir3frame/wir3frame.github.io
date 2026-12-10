// The level editor's map: an SVG of one level in osrlib's format, drawn the way the level is
// built (rock, floor, areas, walls, doors, stairs, features, the entrance), and hit-testing that
// tells a pointer position's cell and, near a cell's side, its edge.
import type { LevelSpec } from "../engine/bxapi";
import type { Dir } from "../view3d/map";
import { type Cell, areaAt, edgeAt, featuresAt, isFloor } from "./model";

export interface Hit {
  cell: Cell;
  /** The side of the cell the pointer is close to, if any. */
  side: Dir | null;
}

export interface GridMarks {
  selected?: Cell | null;
  /** The selected door's edge key. */
  door?: string | null;
  /** The selected wall side: its cell and direction. */
  wall?: [number, number, Dir] | null;
  /** The 3D view's camera: its cell and the way it faces. */
  camera?: [number, number, Dir] | null;
  /** Fixtures by wall side ("x,y:dir"), marked inside their cells. */
  fixtures?: Record<string, string>;
  /** The area the area tool paints into. */
  area?: string | null;
  /** Cells of a rectangle being dragged. */
  drag?: { from: Cell; to: Cell } | null;
  hover?: Hit | null;
  /** Cells a validation error points at. */
  flagged?: Cell[];
  /** Cells where a BX event is placed. */
  events?: Cell[];
}

/** A stable colour for an area, from its id. */
export function areaColour(id: string): string {
  // FNV-1a, then the golden angle, so ids that differ by one character still look different.
  let n = 2166136261;
  for (const c of id) n = Math.imul(n ^ c.charCodeAt(0), 16777619) >>> 0;
  return `hsl(${Math.round((n % 1000) * 137.508) % 360} 42% 40%)`;
}

const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);

/** Draw a level as an SVG document string, in cell units (one cell is one unit). */
export function drawLevel(l: LevelSpec, marks: GridMarks = {}): string {
  const out: string[] = [];
  const W = l.width;
  const H = l.height;
  out.push(`<rect x="0" y="0" width="${W}" height="${H}" class="rock"/>`);
  // Floor and areas.
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      if (!isFloor(l, x, y)) continue;
      const a = areaAt(l, x, y);
      const fill = a ? areaColour(a.id) : "";
      const cls = a && a.id === marks.area ? "floor area current" : a ? "floor area" : "floor";
      out.push(`<rect x="${x}" y="${y}" width="1" height="1" class="${cls}"${fill ? ` style="fill:${fill}"` : ""}/>`);
    }
  }
  // Faint grid.
  let grid = "";
  for (let x = 1; x < W; x++) grid += `M${x} 0V${H}`;
  for (let y = 1; y < H; y++) grid += `M0 ${y}H${W}`;
  out.push(`<path d="${grid}" class="gridline"/>`);
  // Walls: every side of a floor cell with no edge entry. Doors across their edge.
  let walls = "";
  const doors: string[] = [];
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const here = isFloor(l, x, y);
      for (const dir of ["north", "west"] as const) {
        const [nx, ny] = dir === "north" ? [x, y - 1] : [x - 1, y];
        const there = nx >= 0 && ny >= 0 && isFloor(l, nx, ny);
        const at = edgeAt(l, x, y, dir);
        const seg = dir === "north" ? `M${x} ${y}H${x + 1}` : `M${x} ${y}V${y + 1}`;
        const e = at?.edge;
        if (e?.kind === "door") {
          const d = e.door;
          const cls = `door${d?.kind === "secret" ? " secret" : ""}${d?.locked ? " locked" : ""}${d?.stuck ? " stuck" : ""}${d?.wizard_lock_level ? " magic" : ""}${at?.key === marks.door ? " picked" : ""}`;
          const [rx, ry, rw, rh] = dir === "north" ? [x + 0.25, y - 0.09, 0.5, 0.18] : [x - 0.09, y + 0.25, 0.18, 0.5];
          doors.push(`<rect x="${rx}" y="${ry}" width="${rw}" height="${rh}" class="${cls}"/>`);
          if (d?.kind === "secret") doors.push(`<text x="${dir === "north" ? x + 0.5 : x}" y="${dir === "north" ? y + 0.07 : y + 0.57}" class="door-mark">S</text>`);
          else if (d?.wizard_lock_level) doors.push(`<text x="${dir === "north" ? x + 0.5 : x}" y="${dir === "north" ? y + 0.07 : y + 0.57}" class="door-mark">✦</text>`);
          else if (d?.locked) doors.push(`<circle cx="${dir === "north" ? x + 0.5 : x}" cy="${dir === "north" ? y : y + 0.5}" r="0.05" class="lock"/>`);
          continue;
        }
        if (e?.kind === "open") continue;
        if (here || there) walls += seg;
      }
      // The level's east and south boundary.
      if (here && x === W - 1) walls += `M${x + 1} ${y}V${y + 1}`;
      if (here && y === H - 1) walls += `M${x} ${y + 1}H${x + 1}`;
    }
  }
  out.push(`<path d="${walls}" class="wall"/>`, ...doors);
  // Area names, at each area's first cell.
  for (const a of l.areas) {
    const [x, y] = a.cells[0];
    out.push(`<text x="${x + 0.08}" y="${y + 0.28}" class="area-name">${esc(a.name || a.id)}</text>`);
  }
  // Marks: entrance, stairs, features.
  if (l.entrance) {
    const [x, y] = l.entrance;
    out.push(`<text x="${x + 0.5}" y="${y + 0.68}" class="mark entrance">⌂</text>`);
  }
  for (const t of l.transitions) {
    const [x, y] = t.position;
    const up = t.kind === "stairs_up";
    const glyph = t.kind === "stairs_up" || t.kind === "stairs_down" ? (up ? "▲" : "▼") : t.kind === "trapdoor" ? "◘" : t.kind === "chute" ? "↧" : "⇢";
    out.push(`<text x="${x + 0.72}" y="${y + 0.9}" class="mark stairs${t.hidden ? " hidden" : ""}">${glyph}</text>`);
  }
  const seen = new Set<string>();
  for (const f of [...l.features, ...l.areas.flatMap((a) => a.features)]) {
    if (!f.cell) continue;
    const k = `${f.cell[0]},${f.cell[1]}`;
    if (seen.has(k)) continue;
    seen.add(k);
    const n = featuresAt(l, f.cell[0], f.cell[1]).length;
    out.push(`<text x="${f.cell[0] + 0.28}" y="${f.cell[1] + 0.9}" class="mark feature">${f.kind === "treasure_cache" ? "$" : "◆"}${n > 1 ? n : ""}</text>`);
  }
  for (const a of l.areas) {
    if (a.encounter) out.push(`<text x="${a.cells[0][0] + 0.92}" y="${a.cells[0][1] + 0.3}" class="mark monster">☠</text>`);
    if (a.trap) out.push(`<text x="${a.cells[0][0] + 0.92}" y="${a.cells[0][1] + 0.62}" class="mark trap">!</text>`);
  }
  for (const [x, y] of marks.events ?? []) out.push(`<text x="${x + 0.1}" y="${y + 0.32}" class="mark event">✦</text>`);
  for (const [x, y] of marks.flagged ?? []) out.push(`<rect x="${x + 0.04}" y="${y + 0.04}" width="0.92" height="0.92" class="flagged"/>`);
  if (marks.drag) {
    const { from, to } = marks.drag;
    const [x0, x1] = [Math.min(from[0], to[0]), Math.max(from[0], to[0])];
    const [y0, y1] = [Math.min(from[1], to[1]), Math.max(from[1], to[1])];
    out.push(`<rect x="${x0}" y="${y0}" width="${x1 - x0 + 1}" height="${y1 - y0 + 1}" class="drag"/>`);
  }
  const hv = marks.hover;
  if (hv) {
    const [x, y] = hv.cell;
    if (hv.side) {
      const seg = { north: `M${x} ${y}H${x + 1}`, south: `M${x} ${y + 1}H${x + 1}`, west: `M${x} ${y}V${y + 1}`, east: `M${x + 1} ${y}V${y + 1}` }[hv.side];
      out.push(`<path d="${seg}" class="hover-edge"/>`);
    } else out.push(`<rect x="${x}" y="${y}" width="1" height="1" class="hover-cell"/>`);
  }
  // Fixtures: a short bar just inside the cell, along the wall it's on.
  for (const key of Object.keys(marks.fixtures ?? {})) {
    const m = /^(\d+),(\d+):(north|east|south|west)$/.exec(key);
    if (!m) continue;
    const [x, y] = [Number(m[1]), Number(m[2])];
    const [rx, ry, rw, rh] = { north: [x + 0.3, y + 0.07, 0.4, 0.1], south: [x + 0.3, y + 0.83, 0.4, 0.1], west: [x + 0.07, y + 0.3, 0.1, 0.4], east: [x + 0.83, y + 0.3, 0.1, 0.4] }[m[3] as Dir];
    out.push(`<rect x="${rx}" y="${ry}" width="${rw}" height="${rh}" rx="0.03" class="fixture"/>`);
  }
  if (marks.wall) {
    const [x, y, dir] = marks.wall;
    const seg = { north: `M${x} ${y}H${x + 1}`, south: `M${x} ${y + 1}H${x + 1}`, west: `M${x} ${y}V${y + 1}`, east: `M${x + 1} ${y}V${y + 1}` }[dir];
    out.push(`<path d="${seg}" class="picked-wall"/>`);
  }
  if (marks.camera) {
    // An arrow in the cell, pointing the way the camera looks.
    const [x, y, dir] = marks.camera;
    const rot = { north: 0, east: 90, south: 180, west: 270 }[dir];
    out.push(`<g transform="translate(${x + 0.5} ${y + 0.5}) rotate(${rot})"><circle r="0.36" class="camera-ring"/><path d="M0 -0.32 L0.22 0.2 L0 0.08 L-0.22 0.2 Z" class="camera"/></g>`);
  }
  if (marks.selected) {
    const [x, y] = marks.selected;
    out.push(`<rect x="${x + 0.02}" y="${y + 0.02}" width="0.96" height="0.96" class="selected"/>`);
  }
  return out.join("");
}

/** Which cell, and which side of it, a point in cell units falls on. Null outside the level. With an
 * axis, only sides along it count: "h" for north and south, "v" for east and west (a wall traced
 * along one grid line). */
export function hitAt(l: LevelSpec, px: number, py: number, edgeZone = 0.22, axis?: "h" | "v"): Hit | null {
  const x = Math.floor(px);
  const y = Math.floor(py);
  if (x < 0 || y < 0 || x >= l.width || y >= l.height) return null;
  const fx = px - x;
  const fy = py - y;
  const sides: [Dir, number][] = [
    ["north", fy],
    ["south", 1 - fy],
    ["west", fx],
    ["east", 1 - fx],
  ];
  const along = sides.filter(([dir]) => !axis || (axis === "h") === (dir === "north" || dir === "south"));
  along.sort((a, b) => a[1] - b[1]);
  const [dir, d] = along[0]!;
  return { cell: [x, y], side: d < edgeZone ? dir : null };
}

/** The side two neighbouring cells share, seen from the first, or null if they don't touch. */
export function sharedSide(a: Cell, b: Cell): Dir | null {
  const dx = b[0] - a[0];
  const dy = b[1] - a[1];
  if (Math.abs(dx) + Math.abs(dy) !== 1) return null;
  return dx === 1 ? "east" : dx === -1 ? "west" : dy === 1 ? "south" : "north";
}

/** The cells of a rectangle between two corners. */
export function rectCells(a: Cell, b: Cell): Cell[] {
  const out: Cell[] = [];
  for (let y = Math.min(a[1], b[1]); y <= Math.max(a[1], b[1]); y++) for (let x = Math.min(a[0], b[0]); x <= Math.max(a[0], b[0]); x++) out.push([x, y]);
  return out;
}
