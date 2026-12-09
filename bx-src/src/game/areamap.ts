// The overhead Area view: the party's map of the level it stands on, drawn from `explored`. It
// shows the known cells, walls and doors (with what the party knows of them), the rooms it has
// entered, known traps, features, stairs, the entrance and the party.
import type { ExploredLevelView } from "../engine/api";
import { type Here, type LoreBook, doorLook } from "./map";

const ARROW: Record<string, number> = { north: 0, east: 90, south: 180, west: 270 };

export function areaMap(ex: ExploredLevelView, party: Here | null, lore: LoreBook): SVGSVGElement {
  const NS = "http://www.w3.org/2000/svg";
  let maxX = 0;
  let maxY = 0;
  let minX = Infinity;
  let minY = Infinity;
  for (const [x, y] of ex.cells) {
    maxX = Math.max(maxX, x);
    maxY = Math.max(maxY, y);
    minX = Math.min(minX, x);
    minY = Math.min(minY, y);
  }
  if (!Number.isFinite(minX)) minX = minY = 0;
  const pad = 0.6;
  const svg = document.createElementNS(NS, "svg");
  svg.setAttribute("viewBox", `${minX - pad} ${minY - pad} ${maxX - minX + 1 + pad * 2} ${maxY - minY + 1 + pad * 2}`);
  svg.setAttribute("class", "areamap");
  svg.setAttribute("role", "img");
  svg.setAttribute("aria-label", `Map of ${ex.name || `level ${ex.level_number}`}`);

  const roomOf = new Map<string, string>();
  for (const a of ex.areas) for (const [x, y] of a.cells) roomOf.set(`${x},${y}`, a.id);

  let cells = "";
  for (const [x, y] of ex.cells) {
    const room = roomOf.has(`${x},${y}`);
    cells += `<rect x="${x + 0.03}" y="${y + 0.03}" width="0.94" height="0.94" rx="0.12" class="${room ? "cell room" : "cell"}"/>`;
  }

  let walls = "";
  let doors = "";
  for (const [key, e] of Object.entries(ex.edges)) {
    if (!e || e.kind === "open") continue;
    const m = /^(-?\d+),(-?\d+):(north|west)$/.exec(key);
    if (!m) continue;
    const x = Number(m[1]);
    const y = Number(m[2]);
    const [x0, y0, x1, y1] = m[3] === "north" ? [x, y, x + 1, y] : [x, y, x, y + 1];
    if (e.kind !== "door") {
      walls += `M${x0} ${y0}L${x1} ${y1}`;
      continue;
    }
    const look = doorLook(e, lore[`${ex.dungeon_id}:${ex.level_number}:${key}`]);
    const state = look.open ? "open" : look.held ? "held" : look.locked ? "locked" : look.stuck ? "stuck" : "closed";
    const mx = (x0 + x1) / 2;
    const my = (y0 + y1) / 2;
    const horiz = m[3] === "north";
    const w = 0.5;
    const t = 0.16;
    doors += `<rect x="${horiz ? mx - w / 2 : mx - t / 2}" y="${horiz ? my - t / 2 : my - w / 2}" width="${horiz ? w : t}" height="${horiz ? t : w}" rx="0.04" class="door ${state}"><title>Door: ${state}</title></rect>`;
    if (e.trap_state) doors += trapMark(mx, my, e.trap_state);
  }

  let marks = "";
  for (const a of ex.areas) {
    if (a.trap_state && a.cells[0]) marks += trapMark(a.cells[0][0] + 0.8, a.cells[0][1] + 0.2, a.trap_state);
  }
  for (const f of ex.features) {
    if (!f.cell) continue;
    const [x, y] = f.cell;
    const cls = f.emptied ? "feature emptied" : "feature";
    if (f.kind === "treasure_cache" || f.kind === "generated_cache") {
      marks += `<g class="${cls}"><rect x="${x + 0.3}" y="${y + 0.38}" width="0.4" height="0.28" rx="0.05"/><path d="M${x + 0.3} ${y + 0.48}h0.4"/><title>${escapeXml(f.description || "Treasure")}</title></g>`;
    } else {
      marks += `<circle cx="${x + 0.5}" cy="${y + 0.5}" r="0.12" class="${cls}"><title>${escapeXml(f.description || "Something here")}</title></circle>`;
    }
    if (f.trap_state) marks += trapMark(x + 0.78, y + 0.22, f.trap_state);
  }
  for (const t of ex.transitions) {
    const [x, y] = t.position;
    const down = t.kind === "stairs_down" || t.kind === "trapdoor" || t.kind === "chute";
    marks += `<g class="stairs"><path d="M${x + 0.25} ${y + 0.72}h0.17v-0.15h0.17v-0.15h0.17v-0.15"/><text x="${x + 0.5}" y="${y + 0.32}">${down ? "▼" : "▲"}</text><title>${t.kind.replace("_", " ")}</title></g>`;
  }
  if (ex.entrance) {
    const [x, y] = ex.entrance;
    marks += `<path class="entrance" d="M${x + 0.12} ${y + 0.88}v-0.3a0.2 0.2 0 0 1 0.4 0v0.3"><title>Entrance</title></path>`;
  }
  let partyMark = "";
  if (party && party.dungeon === ex.dungeon_id && party.level === ex.level_number) {
    partyMark = `<path class="party" transform="translate(${party.x + 0.5} ${party.y + 0.5}) rotate(${ARROW[party.facing] ?? 0})" d="M0 -0.32L0.24 0.22L0 0.1L-0.24 0.22Z"><title>The party</title></path>`;
  }
  let labels = "";
  for (const a of ex.areas) {
    const c = a.cells[0];
    if (c) labels += `<text class="room-label" x="${c[0] + 0.5}" y="${c[1] + 0.92}">${escapeXml(a.name)}</text>`;
  }
  svg.innerHTML = `${cells}<path class="walls" d="${walls}"/>${doors}${marks}${labels}${partyMark}`;
  return svg;
}

function trapMark(x: number, y: number, state: string) {
  return `<g class="trap ${state}"><path d="M${x} ${y - 0.14}L${x + 0.13} ${y + 0.1}L${x - 0.13} ${y + 0.1}Z"/><title>Trap: ${state}</title></g>`;
}

function escapeXml(s: string) {
  return s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);
}
