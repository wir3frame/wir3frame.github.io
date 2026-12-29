// A sheet of hexes on the page: it pans, zooms and says what is under the pointer. The travel map
// (hex/map-view.ts) and the world editor's map (editor/world-map.ts) both lie on one.
import { type Point, R, TALL, centre, extent, hexUnder } from "./geometry";

export const NS = "http://www.w3.org/2000/svg";
const MAX_ZOOM = 3;

export interface BoardEvents {
  pick: (at: string) => void;
  hover: (at: string | null) => void;
  /**
   * A drag that draws. "down" answers whether it takes the drag, which would pan the map otherwise. Every
   * drag it takes ends in "up", or in "cancel" when a second finger comes down to pinch.
   */
  stroke?: (phase: "down" | "move" | "up" | "cancel", at: string | null) => boolean;
}

export class HexBoard {
  readonly svg = document.createElementNS(NS, "svg");
  protected world = layer("hx-world");
  protected hover = document.createElementNS(NS, "path");
  private size: Point = [1, 1];
  private grid: [number, number] = [1, 1];
  private view = { x: 0, y: 0, k: 0 };
  private pointers = new Map<number, Point>();
  private dragged = 0;
  private drawing = false;
  /** A drag with the middle or right button moves the map whatever tool is in hand. */
  private panning = false;

  constructor(
    protected host: HTMLElement,
    private on: BoardEvents,
  ) {
    this.svg.setAttribute("class", "hexmap");
    this.svg.setAttribute("role", "img");
    this.hover.setAttribute("class", "hx-hover");
    this.svg.append(this.world);
    host.append(this.svg);
    new ResizeObserver(() => this.resized()).observe(host);
    this.svg.addEventListener(
      "wheel",
      (e) => {
        e.preventDefault();
        this.zoom(Math.exp(-e.deltaY * (e.ctrlKey ? 0.01 : 0.0015)), this.local(e));
      },
      { passive: false },
    );
    if (on.stroke) this.svg.addEventListener("contextmenu", (e) => e.preventDefault());
    this.svg.addEventListener("pointerdown", (e) => {
      if (e.button && !on.stroke) return;
      this.pointers.set(e.pointerId, this.local(e));
      if (this.pointers.size > 1) return this.stopDrawing("cancel", null);
      this.dragged = 0;
      this.panning = e.button > 0;
      this.drawing = !this.panning && !!on.stroke?.("down", this.under(this.local(e)));
      if (this.drawing) this.svg.setPointerCapture(e.pointerId);
    });
    this.svg.addEventListener("pointermove", (e) => this.move(e));
    this.svg.addEventListener("pointerup", (e) => {
      const alone = this.pointers.size === 1 && this.pointers.delete(e.pointerId);
      this.pointers.delete(e.pointerId);
      const at = this.under(this.local(e));
      if (this.drawing) return this.stopDrawing("up", at);
      if (alone && !this.panning && this.dragged < 6 && at) on.pick(at);
    });
    for (const gone of ["pointercancel", "pointerleave"] as const)
      this.svg.addEventListener(gone, (e) => {
        this.pointers.delete(e.pointerId);
        this.stopDrawing("cancel", null);
        on.hover(null);
      });
  }

  private stopDrawing(phase: "up" | "cancel", at: string | null) {
    if (!this.drawing) return;
    this.drawing = false;
    this.on.stroke!(phase, at);
  }

  /** The room for the map has changed. */
  protected resized() {
    if (this.view.k) this.apply();
  }

  /** Lay out a map this many hexes each way, and say how big it is. */
  protected spread(width: number, height: number): Point {
    this.grid = [width, height];
    this.size = extent(width, height);
    return this.size;
  }

  /** Forget how near the map was, so the next look at it starts afresh. */
  protected afar() {
    this.view.k = 0;
  }

  /** Whether the map has been shown yet. */
  protected seen() {
    return this.view.k > 0;
  }

  centreOn(at: string | null) {
    const { clientWidth: w, clientHeight: h } = this.host;
    if (!at || !w || !h) return;
    // First seen, about four hexes show each way from the middle.
    if (!this.view.k) this.view.k = Math.min(1.6, Math.max(this.least(), h / (TALL * 5)));
    const [x, y] = centre(at);
    this.view.x = w / 2 - x * this.view.k;
    this.view.y = h / 2 - y * this.view.k;
    this.apply();
  }

  /** Show the whole map. */
  fit() {
    const { clientWidth: w, clientHeight: h } = this.host;
    if (!w || !h) return;
    const k = Math.min(1.6, this.least());
    this.view = { k, x: (w - this.size[0] * k) / 2, y: (h - this.size[1] * k) / 2 };
    this.apply();
  }

  zoom(by: number, about?: Point) {
    if (!this.view.k) return;
    const [px, py] = about ?? [this.host.clientWidth / 2, this.host.clientHeight / 2];
    const k = Math.min(MAX_ZOOM, Math.max(Math.min(1, this.least()), this.view.k * by));
    const f = k / this.view.k;
    this.view = { k, x: px - (px - this.view.x) * f, y: py - (py - this.view.y) * f };
    this.apply();
  }

  /** Light up the hex under the pointer. */
  point(d: string | null) {
    this.hover.setAttribute("d", d ?? "");
  }

  private least() {
    return Math.min(1, this.host.clientWidth / this.size[0], this.host.clientHeight / this.size[1]) * 0.92;
  }

  private apply() {
    const { clientWidth: w, clientHeight: h } = this.host;
    // Off the page it has no size, and no place to keep the map in.
    if (!w || !h) return;
    const v = this.view;
    // The map can't be dragged out of sight: its nearest edge stops at the middle.
    v.x = Math.min(w / 2, Math.max(w / 2 - this.size[0] * v.k, v.x));
    v.y = Math.min(h / 2, Math.max(h / 2 - this.size[1] * v.k, v.y));
    this.world.setAttribute("transform", `translate(${v.x.toFixed(1)} ${v.y.toFixed(1)}) scale(${v.k.toFixed(4)})`);
    this.svg.classList.toggle("far", v.k < 0.55);
  }

  private local(e: MouseEvent): Point {
    const r = this.svg.getBoundingClientRect();
    return [e.clientX - r.left, e.clientY - r.top];
  }

  private under([x, y]: Point) {
    if (!this.view.k) return null;
    return hexUnder([(x - this.view.x) / this.view.k, (y - this.view.y) / this.view.k], ...this.grid);
  }

  private move(e: PointerEvent) {
    const now = this.local(e);
    const was = this.pointers.get(e.pointerId);
    if (!was || this.drawing) this.on.hover(this.under(now));
    if (!was) return;
    const other = [...this.pointers].find(([id]) => id !== e.pointerId)?.[1];
    this.pointers.set(e.pointerId, now);
    if (this.drawing) return void this.on.stroke!("move", this.under(now));
    this.dragged += Math.hypot(now[0] - was[0], now[1] - was[1]);
    if (other) {
      this.dragged = 99; // a pinch never picks a hex
      const gap = (p: Point) => Math.hypot(p[0] - other[0], p[1] - other[1]);
      this.zoom(gap(now) / Math.max(1, gap(was)), [(now[0] + other[0]) / 2, (now[1] + other[1]) / 2]);
    } else if (this.dragged >= 6) {
      if (!this.svg.hasPointerCapture(e.pointerId)) this.svg.setPointerCapture(e.pointerId);
      this.view.x += now[0] - was[0];
      this.view.y += now[1] - was[1];
      this.apply();
    }
  }
}

export function layer(cls: string): SVGGElement {
  const el = document.createElementNS(NS, "g");
  el.setAttribute("class", cls);
  return el;
}
