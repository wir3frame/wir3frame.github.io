// The world editor's sheet of hexes (WILDERNESS-PLAN W4): the whole map as the travel screen draws it, with
// the author's marks over it: zones, what's charted at the start, the picked hex, and the stroke being drawn.
import type { ChartView } from "../engine/bxapi";
import { HexBoard, layer } from "../hex/board";
import { drawChart, hexPath } from "../hex/draw";
import { R, TALL, centre } from "../hex/geometry";
import type { WorldDressing } from "../module/sidecar";
import type { RouteKind } from "./world-model";

export interface Overlay {
  zones: { hexes: string[]; colour: string; name: string; active: boolean }[];
  /** Hexes to shade, because the party starts without them. */
  unknown: string[];
  selected: string | null;
  /** How far the picked place can be seen from. */
  seenFrom: string[];
  flagged: string[];
  addresses: boolean;
}

/** Colours for zones, told apart by their order. */
export const zoneColour = (i: number) => ["#d1495b", "#3d7ea6", "#e0a030", "#6a4c93", "#2a9d6f", "#c05aa0", "#8a6d3b", "#4fb0c6"][i % 8]!;

const ROUTE_COLOUR: Record<RouteKind, string> = { road: "#ffe2a0", trail: "#ffe2a0", river: "#8fd0f0" };
const many = (hexes: string[], inset = 0) => hexes.map((at) => hexPath(at, inset)).join("");

export class WorldMap extends HexBoard {
  private chart = layer("hx-chart");
  private over = layer("wm-over");
  private stroke = layer("wm-stroke");
  private drawn = "";
  private lie = "";

  draw(chart: ChartView, dress: WorldDressing | undefined, over: Overlay) {
    const { battlefields: _, ...marks } = dress ?? {};
    const key = JSON.stringify([chart, marks]);
    if (key !== this.drawn) {
      this.drawn = key;
      const lie = `${chart.setting_id}:${chart.width}x${chart.height}`;
      this.spread(chart.width, chart.height);
      if (!this.chart.parentNode) {
        const table = document.createElementNS("http://www.w3.org/2000/svg", "rect");
        for (const [k, v] of Object.entries({ x: -99 * R, y: -99 * TALL, width: 400 * R, height: 300 * TALL, class: "hx-table" })) table.setAttribute(k, String(v));
        this.world.append(table, this.chart, this.over, this.stroke, this.hover);
      }
      this.chart.innerHTML = drawChart(chart, marks);
      this.svg.setAttribute("aria-label", `Map of ${chart.name}, ${chart.width} by ${chart.height} hexes.`);
      if (lie !== this.lie) {
        this.lie = lie;
        this.afar();
      }
    }
    const names = over.zones.map((z) => {
      const mid = z.hexes.map(centre).reduce((a, c) => [a[0] + c[0] / z.hexes.length, a[1] + c[1] / z.hexes.length], [0, 0] as [number, number]);
      const near = [...z.hexes].sort((a, b) => Math.hypot(centre(a)[0] - mid[0], centre(a)[1] - mid[1]) - Math.hypot(centre(b)[0] - mid[0], centre(b)[1] - mid[1]))[0]!;
      return { z, at: centre(near) };
    });
    this.over.innerHTML =
      `<path class="wm-unknown" d="${many(over.unknown)}"/>` +
      over.zones.map((z) => `<path d="${many(z.hexes, 2)}" fill="${z.colour}" fill-opacity="${z.active ? 0.42 : 0.24}" stroke="${z.colour}" stroke-width="${z.active ? 3 : 1.4}"/>`).join("") +
      `<path class="wm-seen" d="${many(over.seenFrom, 4)}"/><path class="wm-flag" d="${many(over.flagged, 5)}"/>` +
      (over.addresses ? `<g class="wm-at">${chart.hexes.map((x) => ((c) => `<text x="${c[0]}" y="${(c[1] - TALL / 2 + 12).toFixed(1)}">${x.at}</text>`)(centre(x.at))).join("")}</g>` : "") +
      (over.selected ? `<path class="wm-picked" d="${hexPath(over.selected, 1)}"/>` : "") +
      `<g class="wm-zones"></g>`;
    // Names come from the author, so they go in as text.
    this.over.lastElementChild!.append(
      ...names.map(({ z, at }) => {
        const t = document.createElementNS("http://www.w3.org/2000/svg", "text");
        t.setAttribute("x", String(at[0]));
        t.setAttribute("y", String(at[1] - 14));
        t.textContent = z.name;
        return t;
      }),
    );
  }

  /** A map not yet seen is shown whole. */
  settle() {
    if (!this.seen()) this.fit();
  }

  /** The room for the map came or changed. */
  protected resized() {
    if (this.seen()) super.resized();
    else this.fit();
  }

  light(at: string | null) {
    this.point(at ? hexPath(at) : null);
  }

  /** Hexes a stroke has covered so far, in the colour they're to have. */
  stain(hexes: string[], colour: string) {
    this.stroke.innerHTML = `<path d="${many(hexes, 1)}" fill="${colour}" fill-opacity=".8" stroke="#fff6e0" stroke-width="1"/>`;
  }

  /** A route being laid. */
  trace(path: string[], kind: RouteKind) {
    this.stroke.innerHTML = `<path d="M${path
      .map((at) =>
        centre(at)
          .map((n) => n.toFixed(1))
          .join(" "),
      )
      .join("L")}" fill="none" stroke="${ROUTE_COLOUR[kind]}" stroke-width="8" stroke-linecap="round" stroke-linejoin="round"${kind === "trail" ? ' stroke-dasharray="4 12"' : ""}/>`;
  }

  clearStroke() {
    this.stroke.innerHTML = "";
  }
}
