// Renderer A: pure SVG. Every frame, project each visible stone, flagstone and door plank as a
// polygon, lit per piece by distance from the party's torch, and draw far to near.
import type { Cam } from "./camera";
import { type Face, type Level, levelFaces } from "./map";
import { type P3, type Viewport, clipNear, projectPath, toCamera, viewport } from "./project";
import { type Block, DOOR, type RGB, type Wallset, flagstones, hash, lit, stoneLayout, tone, torchLight } from "./wallset";

const RADIUS = 7.5;
const FOV = 72;

interface Prim {
  depth: number;
  svg: string;
}

export class SvgView {
  readonly el: SVGSVGElement;
  private scene: SVGGElement;
  private vp: Viewport;
  private faces: Face[];
  private stones = new Map<string, Block[]>();
  private tiles = new Map<string, Block[]>();
  stats = { prims: 0 };

  constructor(
    host: HTMLElement,
    private level: Level,
    private ws: Wallset,
    w = 640,
    h = 400,
  ) {
    this.vp = viewport(w, h, FOV);
    this.faces = levelFaces(level);
    const NS = "http://www.w3.org/2000/svg";
    this.el = document.createElementNS(NS, "svg");
    this.el.setAttribute("viewBox", `0 0 ${w} ${h}`);
    this.el.setAttribute("class", "view3d-svg");
    this.el.innerHTML = `
      <defs>
        <radialGradient id="svgv-vignette" cx="50%" cy="55%" r="75%">
          <stop offset="55%" stop-color="#000" stop-opacity="0"/>
          <stop offset="100%" stop-color="#000" stop-opacity="0.55"/>
        </radialGradient>
        <radialGradient id="svgv-glow" cx="50%" cy="78%" r="60%">
          <stop offset="0%" stop-color="#ffb35c" stop-opacity="0.10"/>
          <stop offset="100%" stop-color="#ffb35c" stop-opacity="0"/>
        </radialGradient>
      </defs>
      <rect width="${w}" height="${h}" fill="rgb(${ws.fog.join(",")})"/>
      <g></g>
      <rect width="${w}" height="${h}" fill="url(#svgv-glow)"/>
      <rect width="${w}" height="${h}" fill="url(#svgv-vignette)"/>`;
    this.scene = this.el.querySelector("g")!;
    host.appendChild(this.el);
  }

  private quad(cam: Cam, pts: Array<[number, number, number]>): { d: string; depth: number } | null {
    const poly = clipNear(pts.map(([X, Y, V]) => toCamera(cam, X, Y, V)) as P3[]);
    if (poly.length < 3) return null;
    // Reject polygons entirely outside the left or right edge of the view.
    const t = this.vp.w / 2 / this.vp.f + 0.05;
    if (poly.every((p) => p[0] > p[2] * t) || poly.every((p) => p[0] < -p[2] * t)) return null;
    let depth = 0;
    for (const p of poly) depth += p[2];
    return { d: projectPath(this.vp, poly), depth: depth / poly.length };
  }

  render(cam: Cam, now: number) {
    const ws = this.ws;
    const floorPrims: Prim[] = [];
    const wallGroups: Array<{ depth: number; prims: string[] }> = [];
    const dist = (X: number, Y: number, V = 0.5) => Math.hypot(X - cam.x, Y - cam.y, (V - 0.5) * 0.6);

    // Floor and ceiling flagstones of every cell in range.
    const cx = Math.floor(cam.x);
    const cy = Math.floor(cam.y);
    const R = Math.ceil(RADIUS);
    for (let y = Math.max(0, cy - R); y <= Math.min(this.level.height - 1, cy + R); y++) {
      for (let x = Math.max(0, cx - R); x <= Math.min(this.level.width - 1, cx + R); x++) {
        if (dist(x + 0.5, y + 0.5) > RADIUS) continue;
        const key = `${x},${y}`;
        let stones = this.tiles.get(key);
        if (!stones) this.tiles.set(key, (stones = flagstones(hash(key))));
        // Gap colour under the stones.
        for (const [V, base, gap] of [
          [0, ws.floor, ws.floorGap],
          [1, ws.ceiling, ws.ceiling],
        ] as const) {
          const cell = this.quad(cam, [
            [x, y, V],
            [x + 1, y, V],
            [x + 1, y + 1, V],
            [x, y + 1, V],
          ]);
          if (!cell) continue;
          const L = torchLight(dist(x + 0.5, y + 0.5, V), now);
          floorPrims.push({ depth: cell.depth + 0.001, svg: `<path d="${cell.d}" fill="${lit(ws, gap, L)}"/>` });
          if (V === 1) continue; // A plain ceiling reads better than flagstones overhead.
          for (const b of stones) {
            const q = this.quad(cam, [
              [x + b.u0, y + b.v0, V],
              [x + b.u1, y + b.v0, V],
              [x + b.u1, y + b.v1, V],
              [x + b.u0, y + b.v1, V],
            ]);
            if (!q) continue;
            const Lb = torchLight(dist(x + (b.u0 + b.u1) / 2, y + (b.v0 + b.v1) / 2, V), now);
            const r = (0.012 * this.vp.f) / Math.max(q.depth, 0.3);
            floorPrims.push({
              depth: q.depth,
              svg: `<path d="${q.d}" fill="${lit(ws, tone(base, b.tone, 0.1), Lb)}" stroke="${lit(ws, tone(base, b.tone, 0.1), Lb)}" stroke-width="${r.toFixed(1)}" stroke-linejoin="round"/>`,
            });
          }
        }
      }
    }

    // Walls and doors.
    for (const f of this.faces) {
      const mx = (f.x0 + f.x1) / 2;
      const my = (f.y0 + f.y1) / 2;
      if (Math.hypot(mx - cam.x, my - cam.y) > RADIUS) continue;
      const P = (u: number, v: number): [number, number, number] => [f.x0 + (f.x1 - f.x0) * u, f.y0 + (f.y1 - f.y0) * u, v];
      const rect = (u0: number, u1: number, v0: number, v1: number) => this.quad(cam, [P(u0, v0), P(u1, v0), P(u1, v1), P(u0, v1)]);
      const whole = rect(0, 1, 0, 1);
      if (!whole) continue;
      const shade = f.ew ? 1 : 0.84;
      const Lat = (u: number, v: number) => {
        const [X, Y] = P(u, v);
        return torchLight(dist(X, Y, v), now);
      };
      const prims: string[] = [];
      prims.push(`<path d="${whole.d}" fill="${lit(this.ws, ws.mortar, Lat(0.5, 0.5), shade)}"/>`);
      let stones = this.stones.get(f.key);
      if (!stones) this.stones.set(f.key, (stones = stoneLayout(hash(f.key))));
      for (const b of stones) {
        const q = rect(b.u0, b.u1, b.v0, b.v1);
        if (!q) continue;
        const c = lit(ws, tone(ws.stone, b.tone, ws.stoneVariance), Lat((b.u0 + b.u1) / 2, (b.v0 + b.v1) / 2), shade);
        const r = (0.014 * this.vp.f) / Math.max(q.depth, 0.3);
        prims.push(`<path d="${q.d}" fill="${c}" stroke="${c}" stroke-width="${r.toFixed(1)}" stroke-linejoin="round"/>`);
      }
      if (f.kind === "door") this.door(prims, rect, Lat, shade);
      wallGroups.push({ depth: Math.hypot(mx - cam.x, my - cam.y), prims });
    }

    floorPrims.sort((a, b) => b.depth - a.depth);
    wallGroups.sort((a, b) => b.depth - a.depth);
    let out = "";
    for (const p of floorPrims) out += p.svg;
    for (const g of wallGroups) out += g.prims.join("");
    this.scene.innerHTML = out;
    this.stats.prims = floorPrims.length + wallGroups.reduce((n, g) => n + g.prims.length, 0);
  }

  private door(
    prims: string[],
    rect: (u0: number, u1: number, v0: number, v1: number) => { d: string; depth: number } | null,
    Lat: (u: number, v: number) => number,
    shade: number,
  ) {
    const ws = this.ws;
    const { frame, leaf, bands, ring, planks } = DOOR;
    const fr = rect(frame.u0, frame.u1, frame.v0, frame.v1);
    if (fr) prims.push(`<path d="${fr.d}" fill="${lit(ws, ws.fog, 1)}"/>`);
    const pw = (leaf.u1 - leaf.u0) / planks;
    for (let i = 0; i < planks; i++) {
      const u0 = leaf.u0 + i * pw + 0.006;
      const u1 = leaf.u0 + (i + 1) * pw - 0.006;
      const q = rect(u0, u1, leaf.v0, leaf.v1);
      if (!q) continue;
      const base: RGB = tone(ws.wood, (i % 2 ? 0.5 : -0.4) * (i === 2 ? -1 : 1), 0.1);
      prims.push(`<path d="${q.d}" fill="${lit(ws, base, Lat((u0 + u1) / 2, 0.45), shade)}"/>`);
    }
    for (const [v0, v1] of bands) {
      const q = rect(leaf.u0, leaf.u1, v0, v1);
      if (q) prims.push(`<path d="${q.d}" fill="${lit(ws, ws.iron, Lat(0.5, v0), shade)}"/>`);
    }
    const q = rect(ring.u - ring.r, ring.u + ring.r, ring.v - ring.r * 1.6, ring.v + ring.r * 1.6);
    if (q) prims.push(`<path d="${q.d}" fill="none" stroke="${lit(ws, ws.iron, Lat(ring.u, ring.v) * 1.2, shade)}" stroke-width="2" stroke-linejoin="round"/>`);
  }
}
