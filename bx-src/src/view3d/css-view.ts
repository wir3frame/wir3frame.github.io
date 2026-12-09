// Renderer B: CSS 3D. Each wall, door, floor tile and ceiling tile is a DOM element with an SVG
// texture, placed once in a preserve-3d scene. Per frame, only the camera transform and each
// element's light overlay change; the browser does the perspective texture mapping.
import type { Cam } from "./camera";
import { type Face, type Level, levelFaces } from "./map";
import { type Block, DOOR, type Wallset, css, flagstones, hash, stoneLayout, tone, torchLight } from "./wallset";

const S = 200; // pixels per cell in the 3D scene
const TEX = 256; // texture size in its own viewBox units
const RADIUS = 7.5;
const FOV = 72;
const VARIANTS = 4;

function blocksSvg(blocks: Block[], base: readonly [number, number, number], variance: number, flipV: boolean): string {
  // Wall space has v up; SVG has y down.
  return blocks
    .map((b) => {
      const x = b.u0 * TEX;
      const w = (b.u1 - b.u0) * TEX;
      const y = (flipV ? 1 - b.v1 : b.v0) * TEX;
      const h = (b.v1 - b.v0) * TEX;
      return `<rect x="${x.toFixed(1)}" y="${y.toFixed(1)}" width="${w.toFixed(1)}" height="${h.toFixed(1)}" rx="6" fill="${css(tone(base, b.tone, variance))}"/><rect x="${x.toFixed(1)}" y="${y.toFixed(1)}" width="${w.toFixed(1)}" height="${h.toFixed(1)}" rx="6" fill="url(#hl)"/>`;
    })
    .join("");
}

const DEFS = `<defs><linearGradient id="hl" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff" stop-opacity="0.16"/><stop offset="0.35" stop-color="#fff" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity="0.18"/></linearGradient></defs>`;

function svgUrl(body: string): string {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${TEX} ${TEX}" width="${TEX}" height="${TEX}">${DEFS}${body}</svg>`;
  return `url("data:image/svg+xml,${encodeURIComponent(svg)}")`;
}

function wallTexture(ws: Wallset, seed: number, door: boolean): string {
  let body = `<rect width="${TEX}" height="${TEX}" fill="${css(ws.mortar)}"/>` + blocksSvg(stoneLayout(seed), ws.stone, ws.stoneVariance, true);
  if (door) {
    const { frame, leaf, bands, ring, planks } = DOOR;
    const X = (u: number) => (u * TEX).toFixed(1);
    const Y = (v: number) => ((1 - v) * TEX).toFixed(1);
    body += `<rect x="${X(frame.u0)}" y="${Y(frame.v1)}" width="${X(frame.u1 - frame.u0)}" height="${X(frame.v1 - frame.v0)}" rx="10" fill="${css(ws.fog)}"/>`;
    const pw = (leaf.u1 - leaf.u0) / planks;
    for (let i = 0; i < planks; i++) {
      const u0 = leaf.u0 + i * pw + 0.006;
      body += `<rect x="${X(u0)}" y="${Y(leaf.v1)}" width="${X(pw - 0.012)}" height="${X(leaf.v1 - leaf.v0)}" rx="4" fill="${css(tone(ws.wood, (i % 2 ? 0.5 : -0.4) * (i === 2 ? -1 : 1), 0.1))}"/>`;
    }
    body += `<rect x="${X(leaf.u0)}" y="${Y(leaf.v1)}" width="${X(leaf.u1 - leaf.u0)}" height="${X(leaf.v1 - leaf.v0)}" rx="4" fill="url(#hl)"/>`;
    for (const [v0, v1] of bands) {
      body += `<rect x="${X(leaf.u0)}" y="${Y(v1)}" width="${X(leaf.u1 - leaf.u0)}" height="${X(v1 - v0)}" rx="3" fill="${css(ws.iron)}"/>`;
    }
    body += `<circle cx="${X(ring.u)}" cy="${Y(ring.v)}" r="${X(ring.r)}" fill="none" stroke="${css(ws.iron)}" stroke-width="4"/>`;
  }
  return svgUrl(body);
}

function floorTexture(ws: Wallset, seed: number): string {
  return svgUrl(`<rect width="${TEX}" height="${TEX}" fill="${css(ws.floorGap)}"/>` + blocksSvg(flagstones(seed), ws.floor, 0.1, false));
}

interface Item {
  el: HTMLElement;
  shade: HTMLElement;
  /** World points at the u=0 and u=1 ends of the element, and height of its centre. */
  ax: number;
  ay: number;
  bx: number;
  by: number;
  v: number;
  dim: number;
  shown: boolean;
}

export interface CssViewOptions {
  /** "gradient" repaints a light gradient per element per frame; "opacity" only changes opacity. */
  shading: "gradient" | "opacity";
  /** Warm torch tint as a multiply-blend layer over the scene. */
  warmBlend: boolean;
}

export class CssView {
  readonly el: HTMLElement;
  private stage: HTMLElement;
  private world: HTMLElement;
  private items: Item[] = [];
  private f: number;
  stats = { prims: 0 };

  constructor(
    host: HTMLElement,
    private level: Level,
    private ws: Wallset,
    private w = 640,
    private h = 400,
    private opts: CssViewOptions = { shading: "gradient", warmBlend: true },
  ) {
    this.f = w / 2 / Math.tan((FOV * Math.PI) / 360);
    this.el = document.createElement("div");
    this.el.className = "view3d-css";
    this.el.style.cssText = `position:relative;overflow:hidden;aspect-ratio:${w}/${h};background:${css(ws.fog)}`;
    this.stage = document.createElement("div");
    this.stage.style.cssText = `position:absolute;left:0;top:0;width:${w}px;height:${h}px;transform-origin:0 0;perspective:${this.f}px;perspective-origin:50% 50%;overflow:hidden`;
    this.world = document.createElement("div");
    this.world.style.cssText = "position:absolute;left:50%;top:50%;width:0;height:0;transform-style:preserve-3d";
    this.stage.appendChild(this.world);
    const glow = document.createElement("div");
    glow.style.cssText = "position:absolute;inset:0;pointer-events:none;background:radial-gradient(60% 60% at 50% 78%, rgba(255,179,92,.10), transparent),radial-gradient(75% 75% at 50% 55%, transparent 55%, rgba(0,0,0,.55))";
    this.stage.appendChild(glow);
    // Torchlight tint, matching Wallset.warm in the SVG renderer.
    const warm = document.createElement("div");
    const [r, g, b] = ws.warm.map((k) => Math.round(Math.min(1, k) * 255));
    warm.style.cssText = `position:absolute;inset:0;pointer-events:none;mix-blend-mode:multiply;background:rgb(${r},${g},${b})`;
    if (opts.warmBlend) this.stage.appendChild(warm);
    this.el.appendChild(this.stage);
    host.appendChild(this.el);
    new ResizeObserver(() => this.fit()).observe(this.el);
    this.build(levelFaces(level));
  }

  private fit() {
    const k = this.el.clientWidth / this.w;
    this.stage.style.transform = `scale(${k})`;
  }

  private add(transform: string, bg: string, ax: number, ay: number, bx: number, by: number, v: number, dim: number) {
    const el = document.createElement("div");
    el.style.cssText = `position:absolute;left:0;top:0;width:${S}px;height:${S}px;transform-origin:0 0;transform:${transform};background:${bg} 0 0/100% 100%;display:none`;
    const shade = document.createElement("div");
    shade.style.cssText =
      this.opts.shading === "opacity" ? `position:absolute;inset:-1px;background:${css(this.ws.fog)}` : "position:absolute;inset:-1px";
    el.appendChild(shade);
    this.world.appendChild(el);
    this.items.push({ el, shade, ax, ay, bx, by, v, dim, shown: false });
  }

  private build(faces: Face[]) {
    const ws = this.ws;
    const walls = Array.from({ length: VARIANTS }, (_, i) => wallTexture(ws, 1000 + i, false));
    const doors = Array.from({ length: 2 }, (_, i) => wallTexture(ws, 2000 + i, true));
    const floors = Array.from({ length: VARIANTS }, (_, i) => floorTexture(ws, 3000 + i));
    const ceiling = css(ws.ceiling);
    for (const f of faces) {
      const tex = f.kind === "door" ? doors[hash(f.key) % doors.length]! : walls[hash(f.key) % VARIANTS]!;
      // Element top edge is v=1 (css y = -S); it hangs down to the floor at y = 0.
      const t = f.ew
        ? `translate3d(${f.x0 * S}px,${-S}px,${f.y0 * S}px)`
        : `translate3d(${f.x0 * S}px,${-S}px,${f.y0 * S}px) rotateY(-90deg)`;
      this.add(t, tex, f.x0, f.y0, f.x1, f.y1, 0.5, f.ew ? 1 : 0.84);
    }
    for (let y = 0; y < this.level.height; y++) {
      for (let x = 0; x < this.level.width; x++) {
        const tex = floors[hash(`${x},${y}`) % VARIANTS]!;
        this.add(`translate3d(${x * S}px,0px,${y * S}px) rotateX(90deg)`, tex, x, y + 0.5, x + 1, y + 0.5, 0, 1);
        this.add(`translate3d(${x * S}px,${-S}px,${y * S}px) rotateX(90deg)`, ceiling, x, y + 0.5, x + 1, y + 0.5, 1, 1);
      }
    }
  }

  render(cam: Cam, now: number) {
    const yaw = (cam.yaw * 180) / Math.PI;
    this.world.style.transform = `translateZ(${this.f}px) rotateY(${yaw}deg) translate3d(${-cam.x * S}px,${0.5 * S}px,${-cam.y * S}px)`;
    const fog = this.ws.fog;
    let shown = 0;
    for (const it of this.items) {
      const mx = (it.ax + it.bx) / 2;
      const my = (it.ay + it.by) / 2;
      const near = Math.hypot(mx - cam.x, my - cam.y) <= RADIUS;
      if (near !== it.shown) {
        it.el.style.display = near ? "block" : "none";
        it.shown = near;
      }
      if (!near) continue;
      shown++;
      const dv = (it.v - 0.5) * 0.6;
      const la = torchLight(Math.hypot(it.ax - cam.x, it.ay - cam.y, dv), now) * it.dim;
      const lb = torchLight(Math.hypot(it.bx - cam.x, it.by - cam.y, dv), now) * it.dim;
      if (this.opts.shading === "opacity") it.shade.style.opacity = (1 - (la + lb) / 2).toFixed(3);
      else it.shade.style.background = `linear-gradient(to right, ${css(fog, 1 - la)}, ${css(fog, 1 - lb)})`;
    }
    this.stats.prims = shown;
  }
}
