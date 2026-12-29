import { coursesFor } from "../art/furnishings";
// Renderer A: pure SVG. Every frame, project each visible stone, flagstone and door plank as a
// polygon, lit per piece by distance from the party's light (and any torches on the walls), and
// draw far to near. The wallset decides how walls and floors are laid out: stone, brick, planks,
// rough rock, or, outdoors, trees and house fronts under the sky.
import type { Cam } from "./camera";
import { type Pick, pickAt } from "./pick";
import { type DoorLook, type Face, type Level, levelFaces } from "./map";
import { type P3, type Viewport, clipNear, projectPath, toCamera, viewport } from "./project";
import { type Fixture, type FixturePoint, type Side, doorLookOf, fixtureOf, parseSide, sideEdge, wallLookOf } from "./wall-looks";
import { type Block, DOOR, type RGB, type Wallset, floorLayout, toolMark, hash, lit, matColour, tone, torchLight, wallLayout } from "./wallset";

const RADIUS = 7.5;
const BRASS: RGB = [196, 156, 70];
const FOV = 72;
const NS = "http://www.w3.org/2000/svg";

interface Prim {
  depth: number;
  svg: string;
}

interface Arch {
  key: string;
  x0: number;
  y0: number;
  x1: number;
  y1: number;
  ew: boolean;
}

interface Decor {
  face: Face;
  kind: "torch" | "niche";
  /** Which side of the face it is on: +1 is south of an east-west wall, or east of a north-south one. */
  side: 1 | -1;
  /** For a torch: where its flame is, in world space. */
  X: number;
  Y: number;
}

/** A thing on a 5-foot square of the floor (Level.props): its square, and its middle in world space. */
interface Prop {
  room?: string;
  kind: string;
  sx: number;
  sy: number;
  X: number;
  Y: number;
  /** Does the square that way hold the same thing (so a table or altar is one piece)? */
  same: (dx: number, dy: number) => boolean;
}

/** The things that lie flat on the floor, drawn with it. */
const FLAT = new Set(["rubble", "chains", "bones", "straw", "mat", "web"]);

/** A fixture on one side of a wall: an alcove, a sconce, a lever. */
interface Fixed {
  fixture: Fixture;
  /** The edge's segment, as a face. */
  face: Face;
  side: 1 | -1;
  /** Switched on: drawn with the fixture's `on` parts. */
  on: boolean;
}

export interface Sky {
  top: string;
  horizon: string;
  /** Sun or moon: position across the view (0..1), height (0..1), colour and radius. */
  orb?: { u: number; v: number; colour: string; r: number };
  stars?: boolean;
}

type Light = (X: number, Y: number, V?: number) => number;

export class SvgView {
  readonly el: SVGSVGElement;
  private scene: SVGGElement;
  private bg: SVGGElement;
  private vp: Viewport;
  private faces: Face[];
  private arches: Arch[] = [];
  private decor: Decor[] = [];
  private fixed: Fixed[] = [];
  private props: Prop[] = [];
  private stones = new Map<string, Block[]>();
  private tiles = new Map<string, Block[]>();
  stats = { prims: 0 };
  /** The camera of the last frame drawn, for picking what's under the pointer. */
  private lastCam: Cam | null = null;
  /** Brightness 0..1 at `d` cells from the party at time `t`. Torchlight unless the game sets another light. */
  lightAt: (d: number, t: number) => number = torchLight;

  constructor(
    host: HTMLElement,
    private level: Level,
    private ws: Wallset,
    w = 640,
    h = 400,
  ) {
    this.vp = viewport(w, h, FOV);
    this.faces = levelFaces(level);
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
        <radialGradient id="svgv-flame">
          <stop offset="0%" stop-color="#ffcf7a" stop-opacity="0.55"/>
          <stop offset="100%" stop-color="#ff8a3a" stop-opacity="0"/>
        </radialGradient>
        <linearGradient id="svgv-sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#000"/><stop offset="1" stop-color="#000"/></linearGradient>
      </defs>
      <g class="v3-bg"></g>
      <g class="v3-scene"></g>
      <rect class="glow" width="${w}" height="${h}" fill="url(#svgv-glow)"/>
      <rect width="${w}" height="${h}" fill="url(#svgv-vignette)"/>`;
    this.bg = this.el.querySelector("g.v3-bg")!;
    this.scene = this.el.querySelector("g.v3-scene")!;
    this.setLevel(level);
    this.setWallset(ws);
    host.appendChild(this.el);
  }

  /** Draw a different map, such as the party's map after it learned more. */
  setLevel(level: Level) {
    this.level = level;
    this.faces = levelFaces(level);
    this.arches = [];
    for (const key of level.arches ?? []) {
      const m = /^(-?\d+),(-?\d+):(north|west)$/.exec(key);
      if (!m) continue;
      const x = Number(m[1]);
      const y = Number(m[2]);
      this.arches.push(m[3] === "north" ? { key, x0: x, y0: y, x1: x + 1, y1: y, ew: true } : { key, x0: x, y0: y, x1: x, y1: y + 1, ew: false });
    }
    this.placeDecor();
    this.placeFixtures();
    this.placeProps();
  }

  /** The level's things on the floor, in cells the party knows. */
  private placeProps() {
    const known = this.level.known;
    const at = new Map((this.level.props ?? []).map((p) => [`${p.square[0]},${p.square[1]}`, p.kind]));
    this.props = (this.level.props ?? [])
      .filter((p) => !known || known.has(`${Math.floor(p.square[0] / 2)},${Math.floor(p.square[1] / 2)}`))
      .map((p) => {
        const [sx, sy] = p.square;
        const same = (dx: number, dy: number) => at.get(`${sx + dx},${sy + dy}`) === p.kind;
        return { room: p.room, kind: p.kind, sx, sy, X: sx / 2 + 0.25, Y: sy / 2 + 0.25, same };
      });
  }

  /** The module's fixtures, each on its own side of its wall. */
  private placeFixtures() {
    this.fixed = [];
    for (const [key, id] of Object.entries(this.level.dress?.fixtures ?? {})) {
      const fixture = fixtureOf(id);
      const at = parseSide(key);
      if (!fixture || !at) continue;
      const { key: edge, facing } = sideEdge(at.x, at.y, at.dir as Side);
      // Only on a wall: not on a door or an opening the level has since. On the party's map, only on a wall it knows.
      const kind = this.level.edges[edge]?.kind;
      if (this.level.known ? kind !== "wall" : kind === "open" || kind === "door") continue;
      const m = /^(\d+),(\d+):(north|west)$/.exec(edge)!;
      const x = Number(m[1]);
      const y = Number(m[2]);
      const face: Face = m[3] === "north" ? { key: edge, kind: "wall", x0: x, y0: y, x1: x + 1, y1: y, ew: true } : { key: edge, kind: "wall", x0: x, y0: y, x1: x, y1: y + 1, ew: false };
      this.fixed.push({ fixture, face, side: facing, on: !!this.level.dress?.on?.has(key) });
    }
  }

  get wallset(): Wallset {
    return this.ws;
  }

  /** Change the wallset: its materials, its decor, and whether there's a sky. */
  setWallset(ws: Wallset, sky?: Sky) {
    if (ws.id !== this.ws.id) {
      this.stones.clear();
      this.tiles.clear();
    }
    this.ws = ws;
    this.placeDecor();
    this.setSky(sky ?? null);
    this.el.querySelector<SVGRectElement>("rect.glow")?.setAttribute("opacity", ws.outdoor ? "0" : "1");
  }

  /** Paint the background: the sky outdoors, or the colour of unlit space below ground. */
  setSky(sky: Sky | null) {
    const { w, h } = this.vp;
    if (!this.ws.outdoor || !sky) {
      this.bg.innerHTML = `<rect width="${w}" height="${h}" fill="rgb(${this.ws.fog.join(",")})"/>`;
      return;
    }
    const stops = this.el.querySelectorAll("#svgv-sky stop");
    stops[0]?.setAttribute("stop-color", sky.top);
    stops[1]?.setAttribute("stop-color", sky.horizon);
    let out = `<rect width="${w}" height="${h}" fill="url(#svgv-sky)"/>`;
    if (sky.stars) {
      let n = 99991;
      for (let i = 0; i < 60; i++) {
        n = (n * 16807) % 2147483647;
        const x = n % w;
        n = (n * 16807) % 2147483647;
        const y = n % Math.round(h * 0.45);
        out += `<circle cx="${x}" cy="${y}" r="${i % 7 ? 0.8 : 1.4}" fill="#fff" opacity="${0.4 + (i % 5) / 10}"/>`;
      }
    }
    if (sky.orb) {
      const ox = sky.orb.u * w;
      const oy = (1 - sky.orb.v) * h * 0.5;
      out += `<circle cx="${ox}" cy="${oy}" r="${sky.orb.r * 2.2}" fill="${sky.orb.colour}" opacity="0.18"/><circle cx="${ox}" cy="${oy}" r="${sky.orb.r}" fill="${sky.orb.colour}"/>`;
    }
    // Distant hills on the horizon.
    out += `<path d="M0 ${h / 2} Q${w * 0.15} ${h / 2 - 22} ${w * 0.3} ${h / 2 - 8} Q${w * 0.5} ${h / 2 - 30} ${w * 0.7} ${h / 2 - 10} Q${w * 0.85} ${h / 2 - 24} ${w} ${h / 2 - 6} L${w} ${h / 2 + 2} L0 ${h / 2 + 2} Z" fill="#000" opacity="0.22"/>`;
    this.bg.innerHTML = out;
  }

  /** The projection, for drawing things in the same space (monsters, markers). */
  /** What's at (sx, sy) in the view's own pixels, as last drawn. */
  pick(sx: number, sy: number): Pick | null {
    return this.lastCam ? pickAt(this.level, this.lastCam, this.vp, sx, sy) : null;
  }

  get viewport(): Viewport {
    return this.vp;
  }

  /** Pick the walls that carry a torch or a niche, on a side the party can stand on. */
  private placeDecor() {
    this.decor = [];
    if (!this.ws?.decor) return;
    const known = this.level.known;
    for (const f of this.faces) {
      if (f.kind !== "wall") continue;
      const h = hash(f.key + "decor");
      const kind = h % 7 === 0 ? "torch" : h % 11 === 3 ? "niche" : null;
      if (!kind) continue;
      // The cells on either side: +1 is south (or east) of the edge.
      const plus = `${f.x0},${f.y0}`;
      const minus = f.ew ? `${f.x0},${f.y0 - 1}` : `${f.x0 - 1},${f.y0}`;
      const okPlus = !known || known.has(plus);
      const okMinus = !known || known.has(minus);
      let side: 1 | -1 = h & 1 ? 1 : -1;
      if (side === 1 && !okPlus) side = -1;
      if (side === -1 && !okMinus) side = 1;
      if ((side === 1 && !okPlus) || (side === -1 && !okMinus)) continue;
      const mx = (f.x0 + f.x1) / 2;
      const my = (f.y0 + f.y1) / 2;
      this.decor.push({ face: f, kind, side, X: f.ew ? mx : mx + side * 0.12, Y: f.ew ? my + side * 0.12 : my });
    }
  }

  private quadPts(cam: Cam, pts: Array<[number, number, number]>): { d: string; depth: number } | null {
    const poly = clipNear(pts.map(([X, Y, V]) => toCamera(cam, X, Y, V)) as P3[]);
    if (poly.length < 3) return null;
    // Reject polygons entirely outside the left or right edge of the view.
    const t = this.vp.w / 2 / this.vp.f + 0.05;
    if (poly.every((p) => p[0] > p[2] * t) || poly.every((p) => p[0] < -p[2] * t)) return null;
    let depth = 0;
    for (const p of poly) depth += p[2];
    return { d: projectPath(this.vp, poly), depth: depth / poly.length };
  }

  /** A world point on screen, with its depth, or null behind the eye. */
  private point(cam: Cam, X: number, Y: number, V: number): { x: number; y: number; z: number } | null {
    const [x, v, z] = toCamera(cam, X, Y, V);
    if (z < 0.08) return null;
    return { x: this.vp.w / 2 + (x / z) * this.vp.f, y: this.vp.h / 2 - ((v - this.vp.eye) / z) * this.vp.f, z };
  }

  /** Light at a world point: the party's light, or a wall torch if that's brighter. */
  private lightFn(cam: Cam, now: number): Light {
    const near = this.decor.filter((d) => d.kind === "torch" && Math.hypot(d.X - cam.x, d.Y - cam.y) < RADIUS + 3);
    // A brazier or a hearth burns like a torch, a little lower and brighter.
    const fires = this.props.filter((p) => (p.kind === "brazier" || p.kind === "hearth") && Math.hypot(p.X - cam.x, p.Y - cam.y) < RADIUS + 3);
    return (X, Y, V = 0.5) => {
      let L = this.lightAt(Math.hypot(X - cam.x, Y - cam.y, (V - 0.5) * 0.6), now);
      for (const t of near) {
        const d = Math.hypot(X - t.X, Y - t.Y, (V - 0.66) * 0.8);
        L = Math.max(L, 0.82 * torchLight(d * 1.25, now + (hash(t.face.key) % 997)));
      }
      for (const f of fires) {
        const d = Math.hypot(X - f.X, Y - f.Y, (V - 0.45) * 0.8);
        L = Math.max(L, 0.9 * torchLight(d * 1.1, now + (hash(`${f.sx},${f.sy}`) % 997)));
      }
      return L;
    };
  }

  render(cam: Cam, now: number) {
    this.lastCam = cam;
    const ws = this.ws;
    const floorPrims: Prim[] = [];
    const wallGroups: Array<{ depth: number; prims: string[] }> = [];
    const light = this.lightFn(cam, now);

    // Floor and ceiling of every cell in range, and stairs.
    const cx = Math.floor(cam.x);
    const cy = Math.floor(cam.y);
    const R = Math.ceil(RADIUS);
    const stairsAt = new Map((this.level.stairs ?? []).map((s) => [`${s.x},${s.y}`, s.kind]));
    for (let y = Math.max(0, cy - R); y <= Math.min(this.level.height - 1, cy + R); y++) {
      for (let x = Math.max(0, cx - R); x <= Math.min(this.level.width - 1, cx + R); x++) {
        if (Math.hypot(x + 0.5 - cam.x, y + 0.5 - cam.y) > RADIUS) continue;
        const key = `${x},${y}`;
        if (this.level.known && !this.level.known.has(key)) continue;
        let stones = this.tiles.get(key);
        if (!stones) this.tiles.set(key, (stones = floorLayout(ws.style, hash(key))));
        for (const [V, base, gap] of [
          [0, ws.floor, ws.floorGap],
          [1, ws.ceiling, ws.ceiling],
        ] as const) {
          if (V === 1 && ws.outdoor) continue;
          const cell = this.quadPts(cam, [
            [x, y, V],
            [x + 1, y, V],
            [x + 1, y + 1, V],
            [x, y + 1, V],
          ]);
          if (!cell) continue;
          const L = light(x + 0.5, y + 0.5, V);
          floorPrims.push({ depth: cell.depth + 0.001, svg: `<path d="${cell.d}" fill="${lit(ws, gap, L)}"/>` });
          if (V === 1) continue; // A plain ceiling reads better than flagstones overhead.
          for (const b of stones) {
            const pts: Array<[number, number, number]> = b.poly
              ? b.poly.map(([u, v]) => [x + u, y + v, V])
              : [
                  [x + b.u0, y + b.v0, V],
                  [x + b.u1, y + b.v0, V],
                  [x + b.u1, y + b.v1, V],
                  [x + b.u0, y + b.v1, V],
                ];
            const q = this.quadPts(cam, pts);
            if (!q) continue;
            const Lb = light(x + (b.u0 + b.u1) / 2, y + (b.v0 + b.v1) / 2, V);
            const c = lit(ws, tone(b.mat ? matColour(ws, b.mat) : base, b.tone, ws.style === "forest" ? 0.18 : b.mat === "liquid" ? 0.08 : 0.1), Lb);
            const r = (0.012 * this.vp.f) / Math.max(q.depth, 0.3);
            floorPrims.push({ depth: q.depth, svg: `<path d="${q.d}" fill="${c}" stroke="${c}" stroke-width="${r.toFixed(1)}" stroke-linejoin="round"/>` });
          }
        }
        const st = stairsAt.get(key);
        if (st) wallGroups.push(this.stairs(cam, x, y, st, light));
      }
    }

    // Walls and doors.
    for (const f of this.faces) {
      const mx = (f.x0 + f.x1) / 2;
      const my = (f.y0 + f.y1) / 2;
      if (Math.hypot(mx - cam.x, my - cam.y) > RADIUS) continue;
      const P = (u: number, v: number): [number, number, number] => [f.x0 + (f.x1 - f.x0) * u, f.y0 + (f.y1 - f.y0) * u, v];
      const rect = (u0: number, u1: number, v0: number, v1: number) => this.quadPts(cam, [P(u0, v0), P(u1, v0), P(u1, v1), P(u0, v1)]);
      const whole = rect(0, 1, 0, 1);
      if (!whole) continue;
      const shade = f.ew ? 1 : 0.84;
      const Lat = (u: number, v: number) => {
        const [X, Y] = P(u, v);
        return light(X, Y, v);
      };
      const prims: string[] = [];
      // An open door is a hole in the wall: draw the wall around the frame, not across it.
      const open = f.kind === "door" && !!f.look?.open;
      const { frame } = DOOR;
      const backs = open ? [rect(0, frame.u0, 0, 1), rect(frame.u1, 1, 0, 1), rect(frame.u0, frame.u1, frame.v1, 1)] : [whole];
      for (const b of backs) if (b) prims.push(`<path d="${b.d}" fill="${lit(ws, ws.mortar, Lat(0.5, 0.5), shade)}"/>`);
      const dress = this.level.dress;
      const look = wallLookOf(ws.id, dress?.seed ?? "", f.key, dress?.walls?.[f.key]);
      const cacheKey = look ? `${f.key}|${look.id}` : f.key;
      let stones = this.stones.get(cacheKey);
      if (!stones) this.stones.set(cacheKey, (stones = look ? look.layout(hash(`${dress?.seed ?? ""}|${f.key}`)) : wallLayout(ws.style, hash(f.key))));
      for (const b of stones) {
        if (open && b.u1 > frame.u0 && b.u0 < frame.u1 && b.v0 < frame.v1) continue;
        const q = b.poly ? this.quadPts(cam, b.poly.map(([u, v]) => P(u, v))) : rect(b.u0, b.u1, b.v0, b.v1);
        if (!q) continue;
        const base = matColour(ws, b.mat);
        const variance = b.mat && b.mat !== "stone" ? 0.04 : ws.stoneVariance;
        let L = Lat((b.u0 + b.u1) / 2, (b.v0 + b.v1) / 2);
        // A town window glows.
        if (b.mat === "iron" && ws.style === "town") L = Math.max(L, 0.5);
        const c = lit(ws, tone(base, b.tone, variance), L, shade);
        if (b.alpha !== undefined) {
          // Stains, moss and cracks lie over the stones: see-through, with no outline.
          prims.push(`<path d="${q.d}" fill="${c}" fill-opacity="${b.alpha}"/>`);
          continue;
        }
        // Thin mortar joints, with a small lip catching torchlight on dressed blocks.
        if (!b.poly && !ws.outdoor && q.depth < 3 && b.u1-b.u0 > .09 && b.v1-b.v0 > .07) {
          const lip = rect(b.u0, b.u1, b.v1, b.v1+.005);
          if (lip) prims.push(`<path d="${lip.d}" fill="${lit(ws,base,L,shade*1.23)}"/>`);
        }
        const r = (0.009 * this.vp.f) / Math.max(q.depth, 0.3);
        prims.push(`<path d="${q.d}" fill="${c}" stroke="${c}" stroke-width="${r.toFixed(1)}" stroke-linejoin="round"/>`);
        const cut=q.depth<3 && toolMark(b,ws.style);
        if(cut){
          const mark=this.quadPts(cam,cut.map(([u,v])=>P(u,v)));
          if(mark)prims.push(`<path d="${mark.d}" fill="#16121c" fill-opacity=".26"/>`);
        }
      }
      if (f.kind === "door") {
        const shape = (pts: [number, number][]) => this.quadPts(cam, pts.map(([u, v]) => P(u, v)));
        this.door(prims, rect, shape, Lat, shade, f.look ?? {}, doorLookOf(dress?.seed ?? "", f.key, dress?.doors?.[f.key]).id);
      }
      wallGroups.push({ depth: Math.hypot(mx - cam.x, my - cam.y), prims });
    }

    // Things on the floor: flat ones with the floor, standing ones sorted with the walls.
    for (const p of this.props) {
      const d = Math.hypot(p.X - cam.x, p.Y - cam.y);
      if (d > RADIUS) continue;
      const prims = this.propPrims(cam, p, light, now);
      if (!prims.length) continue;
      if (FLAT.has(p.kind)) floorPrims.push({ depth: d - 0.0005, svg: prims.join("") });
      else wallGroups.push({ depth: d, prims });
    }

    // Arches over open edges between areas.
    for (const a of this.arches) {
      const d = Math.hypot((a.x0 + a.x1) / 2 - cam.x, (a.y0 + a.y1) / 2 - cam.y);
      if (d > RADIUS) continue;
      wallGroups.push({ depth: d - 0.01, prims: this.arch(cam, a, light) });
    }

    // Torches and niches, seen only from their own side.
    for (const d of this.decor) {
      const f = d.face;
      const dist = Math.hypot((f.x0 + f.x1) / 2 - cam.x, (f.y0 + f.y1) / 2 - cam.y);
      if (dist > RADIUS) continue;
      const onSide = f.ew ? Math.sign(cam.y - f.y0) === d.side : Math.sign(cam.x - f.x0) === d.side;
      if (!onSide) continue;
      wallGroups.push({ depth: dist - 0.02, prims: this.decorPrims(cam, d, light, now) });
    }

    // Fixtures, likewise.
    for (const x of this.fixed) {
      const f = x.face;
      const dist = Math.hypot((f.x0 + f.x1) / 2 - cam.x, (f.y0 + f.y1) / 2 - cam.y);
      if (dist > RADIUS) continue;
      const onSide = f.ew ? Math.sign(cam.y - f.y0) === x.side : Math.sign(cam.x - f.x0) === x.side;
      if (!onSide) continue;
      wallGroups.push({ depth: dist - 0.02, prims: this.fixturePrims(cam, x, light) });
    }

    floorPrims.sort((a, b) => b.depth - a.depth);
    wallGroups.sort((a, b) => b.depth - a.depth);
    let out = "";
    for (const p of floorPrims) out += p.svg;
    for (const g of wallGroups) out += g.prims.join("");
    this.scene.innerHTML = out;
    this.stats.prims = floorPrims.length + wallGroups.reduce((n, g) => n + g.prims.length, 0);
  }

  /**
   * A box from (x0, y0) to (x1, y1), v0 up to v1, with only the faces the camera can see. `skip` leaves
   * out the sides that meet another square of the same thing (a long table, a 2 × 2 altar).
   */
  private box(cam: Cam, x0: number, y0: number, x1: number, y1: number, v0: number, v1: number, colour: (L: number, shade: number) => string, light: Light, skip: Partial<Record<"n" | "s" | "e" | "w", boolean>> = {}): string[] {
    const out: string[] = [];
    const face = (pts: [number, number, number][], shade: number) => {
      const q = this.quadPts(cam, pts);
      if (!q) return;
      const mx = pts.reduce((a, p) => a + p[0], 0) / 4;
      const my = pts.reduce((a, p) => a + p[1], 0) / 4;
      const mv = pts.reduce((a, p) => a + p[2], 0) / 4;
      const c = colour(light(mx, my, mv), shade);
      out.push(`<path d="${q.d}" fill="${c}" stroke="${c}" stroke-width="0.5" stroke-linejoin="round"/>`);
    };
    if (cam.y < y0 && !skip.n) face([[x0, y0, v0], [x1, y0, v0], [x1, y0, v1], [x0, y0, v1]], 1);
    if (cam.y > y1 && !skip.s) face([[x0, y1, v0], [x1, y1, v0], [x1, y1, v1], [x0, y1, v1]], 1);
    if (cam.x < x0 && !skip.w) face([[x0, y0, v0], [x0, y1, v0], [x0, y1, v1], [x0, y0, v1]], 0.84);
    if (cam.x > x1 && !skip.e) face([[x1, y0, v0], [x1, y1, v0], [x1, y1, v1], [x1, y0, v1]], 0.84);
    if (v1 < 0.5) face([[x0, y0, v1], [x1, y0, v1], [x1, y1, v1], [x0, y1, v1]], 1.12);
    if (v0 > 0.5) face([[x0, y0, v0], [x1, y0, v0], [x1, y1, v0], [x0, y1, v0]], 0.6);
    return out;
  }

  /** A set piece's thing on its square, in 3D: see module/setpiece.ts for what each is. */
  private propPrims(cam: Cam, p: Prop, light: Light, now: number): string[] {
    const ws = this.ws;
    const x = p.sx / 2;
    const y = p.sy / 2;
    const stone = (t: number) => (L: number, sh: number) => lit(ws, tone(ws.stone, t, 0.12), L, sh);
    const wood = (base: RGB) => (L: number, sh: number) => lit(ws, base, L, sh);
    const iron = (L: number, sh: number) => lit(ws, ws.iron, L, sh);
    // A box inset by `a` from the square's sides, joined to the same thing on the sides where it continues.
    const inset = (a: number, v0: number, v1: number, colour: (L: number, sh: number) => string, joined = false) => {
      const j = (dx: number, dy: number) => joined && p.same(dx, dy);
      return this.box(cam, x + (j(-1, 0) ? 0 : a), y + (j(0, -1) ? 0 : a), x + 0.5 - (j(1, 0) ? 0 : a), y + 0.5 - (j(0, 1) ? 0 : a), v0, v1, colour, light, { n: j(0, -1), s: j(0, 1), w: j(-1, 0), e: j(1, 0) });
    };
    const flat = (pts: [number, number][], colour: string) => {
      const q = this.quadPts(cam, pts.map(([u, v]) => [x + u * 0.5, y + v * 0.5, 0.003]));
      return q ? `<path d="${q.d}" fill="${colour}"/>` : "";
    };
    const Lf = light(p.X, p.Y, 0);
    const courses = coursesFor(p.kind, p.room, ws);
    if (courses) {
      const layers = courses.flatMap(([a, bottom, top, colour, joined]) => inset(a/2, bottom, top, wood(colour), joined));
      if (p.kind === "altar" && !p.same(-1,0) && !p.same(0,-1)) {
        const cx = p.X + (p.same(1,0) ? .25 : 0);
        const cy = p.Y + (p.same(0,1) ? .25 : 0);
        if (p.room === "ember-deep:1:ash-sanctum") {
          layers.push(...this.box(cam,cx-.065,cy-.065,cx+.065,cy+.065,.36,.49,()=>"#89d9ef",light));
        } else if (p.room === "greymantle:3:sanctum") {
          layers.push(...this.box(cam,cx-.06,cy-.06,cx+.06,cy+.06,.35,.5,()=>"#ffcb62",light));
          for(const u of [-.105,.105]) for(const v of [-.105,.105]) {
            layers.push(...this.box(cam,cx+u-.01,cy+v-.01,cx+u+.01,cy+v+.01,.35,.6,iron,light));
          }
          layers.push(...this.box(cam,cx-.12,cy-.12,cx+.12,cy+.12,.60,.63,iron,light));
        }
      }
      return layers;
    }
    switch (p.kind) {
      case "table": {
        const legs: string[] = [];
        for (const [u, v] of [[0.08, 0.08], [0.42, 0.08], [0.08, 0.42], [0.42, 0.42]] as const) {
          if ((u < 0.25 ? p.same(-1, 0) : p.same(1, 0)) || (v < 0.25 ? p.same(0, -1) : p.same(0, 1))) continue;
          legs.push(...this.box(cam, x + u - 0.02, y + v - 0.02, x + u + 0.02, y + v + 0.02, 0, 0.33, wood(ws.woodDark), light));
        }
        return [...legs, ...inset(0.03, 0.33, 0.37, wood(ws.wood), true)];
      }
      case "brazier":
        return [...this.box(cam, x + 0.23, y + 0.23, x + 0.27, y + 0.27, 0, 0.36, iron, light), ...this.box(cam, x + 0.14, y + 0.14, x + 0.36, y + 0.36, 0.36, 0.42, iron, light), ...this.flame(cam, p, 0.42, 0.06, now)];
      case "hearth":
        return [...inset(0.02, 0, 0.18, stone(-0.25), true), ...this.flame(cam, p, 0.18, 0.075, now)];
      case "barrel":
        return [...inset(0.09, 0, 0.42, wood(ws.wood)), ...inset(0.085, 0.07, 0.1, iron), ...inset(0.085, 0.31, 0.34, iron)];
      case "crate":
        return inset(0.05, 0, 0.34, wood(tone(ws.wood, 1, 0.1)));
      case "anvil":
        return [...inset(0.15, 0, 0.16, wood(ws.woodDark)), ...this.box(cam, x + 0.06, y + 0.17, x + 0.44, y + 0.33, 0.16, 0.24, iron, light)];
      case "mushroom": {
        // A flared foot and a pale stalk under a broad dome of a cap: its dark gills seen from below
        // the rim, the dome over them, and pale spots.
        const out = [...inset(0.14, 0, 0.06, wood([196, 188, 166])), ...inset(0.18, 0.06, 0.6, wood([206, 198, 176]))];
        const rim = this.point(cam, p.X, p.Y, 0.6);
        const top = this.point(cam, p.X, p.Y, 0.8);
        if (rim && top) {
          const X = (n: number) => n.toFixed(1);
          const rx = (0.3 * this.vp.f) / rim.z;
          const ry = rx * Math.min(0.45, Math.max(0.08, 0.12 / rim.z));
          const L = light(p.X, p.Y, 0.7);
          out.push(`<ellipse cx="${X(rim.x)}" cy="${X(rim.y)}" rx="${X(rx)}" ry="${X(ry)}" fill="${lit(ws, [110, 86, 70], L, 0.7)}"/>`);
          out.push(`<path d="M${X(rim.x - rx)} ${X(rim.y)} Q${X(rim.x - rx)} ${X(top.y)} ${X(rim.x)} ${X(top.y)} Q${X(rim.x + rx)} ${X(top.y)} ${X(rim.x + rx)} ${X(rim.y)} Q${X(rim.x)} ${X(rim.y - ry * 0.6)} ${X(rim.x - rx)} ${X(rim.y)} Z" fill="${lit(ws, [178, 146, 118], L, 1)}"/>`);
          for (const [u, v, r] of [[-0.45, 0.45, 0.09], [0.1, 0.75, 0.07], [0.5, 0.4, 0.08], [-0.1, 0.25, 0.06]] as const)
            out.push(`<circle cx="${X(rim.x + u * rx)}" cy="${X(rim.y - v * (rim.y - top.y))}" r="${X(r * rx)}" fill="${lit(ws, [232, 224, 200], L, 1)}"/>`);
        }
        return out;
      }
      case "web":
        return [flat([[0.05, 0.05], [0.95, 0.9], [0.93, 0.95], [0.03, 0.1]], lit(ws, [220, 220, 228], Lf)), flat([[0.9, 0.05], [0.1, 0.9], [0.07, 0.87], [0.87, 0.03]], lit(ws, [220, 220, 228], Lf))];
      case "straw":
        return [0, 1, 2].map((i) => flat([[0.1 + i * 0.25, 0.2 + i * 0.2], [0.5 + i * 0.15, 0.15 + i * 0.25], [0.52 + i * 0.15, 0.22 + i * 0.25], [0.12 + i * 0.25, 0.27 + i * 0.2]], lit(ws, [196, 168, 92], Lf)));
      case "mat":
        return [flat([[0.15, 0.08], [0.85, 0.08], [0.85, 0.92], [0.15, 0.92]], lit(ws, [112, 64, 52], Lf))];
      case "rubble":
        if (p.room === "rimefang:1:rimefang-lair") return [0,1,2,3,4].map(i => {
          const u=.17+(i%3)*.29, v=.23+(i%2)*.34;
          return flat([[u-.11,v],[u,v-.11],[u+.11,v],[u,v+.11]], lit(ws, [239,181,72], Lf));
        });
        return [flat([[0.15, 0.25], [0.4, 0.18], [0.45, 0.42], [0.2, 0.45]], lit(ws, tone(ws.stone, -0.1, 0.1), Lf)), flat([[0.55, 0.55], [0.8, 0.5], [0.85, 0.78], [0.6, 0.82]], lit(ws, tone(ws.stone, 0.1, 0.1), Lf))];
      case "chains":
        return [flat([[0.2, 0.46], [0.8, 0.5], [0.8, 0.56], [0.2, 0.52]], lit(ws, ws.iron, Lf)), flat([[0.45, 0.2], [0.51, 0.2], [0.55, 0.8], [0.49, 0.8]], lit(ws, ws.iron, Lf))];
      case "bones":
        return [flat([[0.2, 0.35], [0.75, 0.55], [0.72, 0.61], [0.17, 0.41]], lit(ws, [220, 210, 190], Lf)), flat([[0.4, 0.75], [0.62, 0.25], [0.68, 0.28], [0.46, 0.78]], lit(ws, [200, 190, 170], Lf))];
    }
    return [];
  }

  /** A fire burning at height V over a prop's square, `size` its scale. */
  private flame(cam: Cam, p: Prop, V: number, size: number, now: number): string[] {
    const out: string[] = [];
    const f = this.point(cam, p.X, p.Y, V);
    if (!f) return out;
    const s = (size * this.vp.f) / f.z;
    const t = now + (hash(`${p.sx},${p.sy}`) % 997);
    const k = 1 + 0.12 * Math.sin(t * 0.021) + 0.07 * Math.sin(t * 0.047 + 1);
    const sway = Math.sin(t * 0.013) * s * 0.12;
    const X = (n: number) => n.toFixed(1);
    out.push(`<circle cx="${X(f.x)}" cy="${X(f.y - s)}" r="${X(s * 3.4 * k)}" fill="url(#svgv-flame)"/>`);
    out.push(`<path d="M${X(f.x - s)} ${X(f.y)} Q${X(f.x - s + sway)} ${X(f.y - s * 1.6 * k)} ${X(f.x + sway * 2)} ${X(f.y - s * 2.6 * k)} Q${X(f.x + s + sway)} ${X(f.y - s * 1.6 * k)} ${X(f.x + s)} ${X(f.y)} Z" fill="#ff9a3a"/>`);
    out.push(`<path d="M${X(f.x - s * 0.45)} ${X(f.y)} Q${X(f.x + sway)} ${X(f.y - s * 1.7 * k)} ${X(f.x + s * 0.45)} ${X(f.y)} Z" fill="#ffe28a"/>`);
    return out;
  }

  /** An arch: two jambs and a rounded lintel, with a keystone. */
  private arch(cam: Cam, a: Arch, light: Light): string[] {
    const ws = this.ws;
    const P = (u: number, v: number): [number, number, number] => [a.x0 + (a.x1 - a.x0) * u, a.y0 + (a.y1 - a.y0) * u, v];
    const out: string[] = [];
    const shade = a.ew ? 1 : 0.84;
    const stone = ws.style === "forest" ? ws.wood : ws.style === "town" ? ws.woodDark : ws.stone;
    const j = 0.09;
    const curve: [number, number][] = [];
    for (let i = 0; i <= 10; i++) {
      const t = Math.PI - (i / 10) * Math.PI;
      curve.push([0.5 + Math.cos(t) * (0.5 - j), 0.72 + Math.sin(t) * 0.2]);
    }
    const pieces: [number, number][][] = [
      [[0, 0], [j, 0], [j, 0.72], [0, 0.72]],
      [[1 - j, 0], [1, 0], [1, 0.72], [1 - j, 0.72]],
      [[0, 1], [0, 0.72], ...curve, [1, 0.72], [1, 1]],
    ];
    const [X, Y] = P(0.5, 0.8);
    const L = light(X, Y, 0.8);
    for (const pts of pieces) {
      const q = this.quadPts(cam, pts.map(([u, v]) => P(u, v)));
      if (!q) continue;
      const w = ((0.01 * this.vp.f) / Math.max(q.depth, 0.3)).toFixed(1);
      out.push(`<path d="${q.d}" fill="${lit(ws, tone(stone, 0.15, 0.1), L, shade)}" stroke="${lit(ws, ws.mortar, L, shade)}" stroke-width="${w}" stroke-linejoin="round"/>`);
    }
    const k = this.quadPts(cam, [P(0.45, 0.9), P(0.55, 0.9), P(0.57, 1), P(0.43, 1)]);
    if (k) out.push(`<path d="${k.d}" fill="${lit(ws, tone(stone, 0.4, 0.15), L, shade)}"/>`);
    return out;
  }

  /** Stairs: a stairwell going down through the floor, or steps rising across the cell. */
  private stairs(cam: Cam, x: number, y: number, kind: "up" | "down", light: Light): { depth: number; prims: string[] } {
    const ws = this.ws;
    const out: string[] = [];
    const steps = 4;
    const u0 = x + 0.18;
    const u1 = x + 0.82;
    if (kind === "down") {
      const hole = this.quadPts(cam, [[u0, y + 0.15, 0.001], [u1, y + 0.15, 0.001], [u1, y + 0.85, 0.001], [u0, y + 0.85, 0.001]]);
      if (hole) out.push(`<path d="${hole.d}" fill="rgb(${ws.fog.join(",")})"/>`);
      for (let i = 0; i < steps; i++) {
        const v = 0.002;
        const y0 = y + 0.15 + (i * 0.7) / steps;
        const y1 = y0 + 0.7 / steps - 0.03;
        const tread = this.quadPts(cam, [[u0 + 0.02, y0, v], [u1 - 0.02, y0, v], [u1 - 0.02, y1, v], [u0 + 0.02, y1, v]]);
        const L = light(x + 0.5, (y0 + y1) / 2, 0) * (1 - i * 0.2);
        if (tread) out.push(`<path d="${tread.d}" fill="${lit(ws, tone(ws.floor, 0.2, 0.1), L)}"/>`);
      }
      for (const yy of [y + 0.15, y + 0.85]) {
        const q = this.quadPts(cam, [[u0, yy - 0.03, 0.003], [u1, yy - 0.03, 0.003], [u1, yy + 0.03, 0.003], [u0, yy + 0.03, 0.003]]);
        if (q) out.push(`<path d="${q.d}" fill="${lit(ws, tone(ws.stone, 0.3, 0.1), light(x + 0.5, yy))}"/>`);
      }
    } else {
      for (let i = 0; i < steps; i++) {
        const v0 = 0.1 * i;
        const v1 = 0.1 * (i + 1);
        const y1 = y + 0.85 - (i * 0.7) / steps;
        const y0 = y1 - 0.7 / steps;
        const L = light(x + 0.5, (y0 + y1) / 2, v1);
        const riser = this.quadPts(cam, [[u0, y1, v0], [u1, y1, v0], [u1, y1, v1], [u0, y1, v1]]);
        if (riser) out.push(`<path d="${riser.d}" fill="${lit(ws, tone(ws.stone, -0.2, 0.1), L, 0.8)}"/>`);
        const tread = this.quadPts(cam, [[u0, y0, v1], [u1, y0, v1], [u1, y1, v1], [u0, y1, v1]]);
        if (tread) out.push(`<path d="${tread.d}" fill="${lit(ws, tone(ws.floor, 0.3, 0.1), L)}"/>`);
      }
    }
    return { depth: Math.hypot(x + 0.5 - cam.x, y + 0.5 - cam.y) + 0.3, prims: out };
  }

  /** A fixture's parts, standing out from its side of the wall, mirrored so it reads the same way from its side. */
  private fixturePrims(cam: Cam, x: Fixed, light: Light): string[] {
    const ws = this.ws;
    const f = x.face;
    // Seen from this side, does u run right to left? Then mirror it, so a fixture isn't drawn backwards.
    const mirror = f.ew ? x.side === -1 : x.side === 1;
    const P = ([u0, v, out = 0]: FixturePoint): [number, number, number] => {
      const u = mirror ? 1 - u0 : u0;
      const X = f.x0 + (f.x1 - f.x0) * u;
      const Y = f.y0 + (f.y1 - f.y0) * u;
      const o = x.side * (0.004 + out);
      return f.ew ? [X, Y + o, v] : [X + o, Y, v];
    };
    const shade = f.ew ? 1 : 0.84;
    const out: string[] = [];
    for (const part of (x.on && x.fixture.on) || x.fixture.parts) {
      const q = this.quadPts(cam, part.poly.map(P));
      if (!q) continue;
      const mu = part.poly.reduce((a, p) => a + p[0], 0) / part.poly.length;
      const mv = part.poly.reduce((a, p) => a + p[1], 0) / part.poly.length;
      const [X, Y, V] = P([mu, mv]);
      const L = light(X, Y, V) * (part.light ?? 1);
      const c = lit(ws, tone(matColour(ws, part.mat), part.tone ?? 0, part.mat === "stone" ? 0.18 : 0.12), L, shade);
      out.push(part.alpha !== undefined ? `<path d="${q.d}" fill="${c}" fill-opacity="${part.alpha}"/>` : `<path d="${q.d}" fill="${c}" stroke="${c}" stroke-width="0.6" stroke-linejoin="round"/>`);
    }
    return out;
  }

  /** A niche, or a torch in its sconce with a flickering flame. */
  private decorPrims(cam: Cam, d: Decor, light: Light, now: number): string[] {
    const ws = this.ws;
    const f = d.face;
    const off = d.side * 0.005;
    const P = (u: number, v: number, out = 0): [number, number, number] => {
      const X = f.x0 + (f.x1 - f.x0) * u;
      const Y = f.y0 + (f.y1 - f.y0) * u;
      return f.ew ? [X, Y + off + d.side * out, v] : [X + off + d.side * out, Y, v];
    };
    const shade = f.ew ? 1 : 0.84;
    const res: string[] = [];
    const [cx, cy] = P(0.5, 0.5);
    const L = light(cx, cy, 0.5);
    if (d.kind === "niche") {
      const pts: [number, number][] = [[0.38, 0.34], [0.62, 0.34], [0.62, 0.6]];
      for (let i = 1; i < 8; i++) {
        const t = (i / 8) * Math.PI;
        pts.push([0.5 + Math.cos(t) * 0.12, 0.6 + Math.sin(t) * 0.1]);
      }
      pts.push([0.38, 0.6]);
      const q = this.quadPts(cam, pts.map(([u, v]) => P(u, v)));
      if (q) res.push(`<path d="${q.d}" fill="${lit(ws, ws.mortar, L * 0.55, shade)}"/>`);
      const sill = this.quadPts(cam, [P(0.36, 0.31), P(0.64, 0.31), P(0.64, 0.35), P(0.36, 0.35)]);
      if (sill) res.push(`<path d="${sill.d}" fill="${lit(ws, tone(ws.stone, 0.4, 0.1), L, shade)}"/>`);
      // Something on the sill: a skull or a candle stub.
      const thing = this.point(cam, ...P(0.5, 0.4, 0.02));
      if (thing) {
        const s = (0.035 * this.vp.f) / thing.z;
        const x = thing.x;
        const y = thing.y;
        res.push(
          hash(f.key) % 2
            ? `<ellipse cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" rx="${s.toFixed(1)}" ry="${(s * 0.9).toFixed(1)}" fill="${lit(ws, [220, 210, 190], L)}"/><circle cx="${(x - s * 0.35).toFixed(1)}" cy="${y.toFixed(1)}" r="${(s * 0.22).toFixed(1)}" fill="#120e1c"/><circle cx="${(x + s * 0.35).toFixed(1)}" cy="${y.toFixed(1)}" r="${(s * 0.22).toFixed(1)}" fill="#120e1c"/>`
            : `<rect x="${(x - s * 0.3).toFixed(1)}" y="${(y - s).toFixed(1)}" width="${(s * 0.6).toFixed(1)}" height="${(s * 1.4).toFixed(1)}" rx="${(s * 0.2).toFixed(1)}" fill="${lit(ws, [230, 220, 190], L)}"/>`,
        );
      }
      return res;
    }
    // A torch: an iron bracket, the stick, and a flame.
    const bracket = this.quadPts(cam, [P(0.47, 0.5), P(0.53, 0.5), P(0.53, 0.56), P(0.47, 0.56)]);
    if (bracket) res.push(`<path d="${bracket.d}" fill="${lit(ws, ws.iron, L, shade)}"/>`);
    const stick = this.quadPts(cam, [P(0.485, 0.52, 0.01), P(0.515, 0.52, 0.01), P(0.52, 0.66, 0.06), P(0.49, 0.66, 0.06)]);
    if (stick) res.push(`<path d="${stick.d}" fill="${lit(ws, ws.woodDark, Math.max(L, 0.6), shade)}"/>`);
    const p = this.point(cam, ...P(0.505, 0.68, 0.065));
    if (p) {
      const s = (0.09 * this.vp.f) / p.z;
      const t = now + (hash(f.key) % 997);
      const k = 1 + 0.12 * Math.sin(t * 0.021) + 0.07 * Math.sin(t * 0.047 + 1);
      const sway = Math.sin(t * 0.013) * s * 0.12;
      const X = (n: number) => n.toFixed(1);
      res.push(`<circle cx="${X(p.x)}" cy="${X(p.y)}" r="${X(s * 3.4 * k)}" fill="url(#svgv-flame)"/>`);
      res.push(
        `<path d="M${X(p.x - s * 0.42)} ${X(p.y)} Q${X(p.x - s * 0.5 + sway)} ${X(p.y - s * 0.9 * k)} ${X(p.x + sway * 2)} ${X(p.y - s * 1.6 * k)} Q${X(p.x + s * 0.5 + sway)} ${X(p.y - s * 0.9 * k)} ${X(p.x + s * 0.42)} ${X(p.y)} Q${X(p.x)} ${X(p.y + s * 0.3)} ${X(p.x - s * 0.42)} ${X(p.y)} Z" fill="#ff9a3a"/>`,
      );
      res.push(`<path d="M${X(p.x - s * 0.2)} ${X(p.y)} Q${X(p.x + sway)} ${X(p.y - s * k)} ${X(p.x + s * 0.2)} ${X(p.y)} Z" fill="#ffe28a"/>`);
    }
    return res;
  }

  private door(
    prims: string[],
    rect: (u0: number, u1: number, v0: number, v1: number) => { d: string; depth: number } | null,
    shape: (pts: [number, number][]) => { d: string; depth: number } | null,
    Lat: (u: number, v: number) => number,
    shade: number,
    look: DoorLook,
    style: string,
  ) {
    const ws = this.ws;
    const { frame, leaf, bands, ring, planks } = DOOR;
    const arched = style === "arched";
    // An arched door's frame and leaf rise into a half-round top.
    const top = (u0: number, u1: number, v: number, rise: number): [number, number][] => {
      const pts: [number, number][] = [];
      for (let i = 0; i <= 10; i++) {
        const a = Math.PI - (i / 10) * Math.PI;
        pts.push([(u0 + u1) / 2 + (Math.cos(a) * (u1 - u0)) / 2, v + Math.sin(a) * rise]);
      }
      return pts;
    };
    const paint = (q: { d: string } | null, colour: string, extra = "") => q && prims.push(`<path d="${q.d}" fill="${colour}"${extra}/>`);
    if (look.open) {
      // Jambs and lintel, and the leaf swung back against the hinge side.
      for (const [u0, u1, v0, v1] of [
        [frame.u0, frame.u0 + 0.035, 0, frame.v1],
        [frame.u1 - 0.035, frame.u1, 0, frame.v1],
        [frame.u0, frame.u1, frame.v1 - 0.035, frame.v1],
      ] as const) {
        paint(rect(u0, u1, v0, v1), lit(ws, ws.woodDark, Lat((u0 + u1) / 2, v1), shade));
      }
      paint(rect(frame.u0 + 0.035, frame.u0 + 0.09, 0, leaf.v1), lit(ws, style === "iron" ? ws.iron : ws.wood, Lat(frame.u0, 0.45) * 0.8, shade));
      return;
    }
    const L = (u: number, v: number) => Lat(u, v);
    // The frame.
    paint(arched ? shape([[frame.u0, 0], [frame.u1, 0], [frame.u1, 0.72], ...top(frame.u0, frame.u1, 0.72, 0.2).reverse().slice(1, -1), [frame.u0, 0.72]]) : rect(frame.u0, frame.u1, frame.v0, frame.v1), lit(ws, ws.woodDark, L(0.5, 0.5), shade));
    const leafTop = arched ? 0.7 : leaf.v1;
    // The height of the arched leaf's top edge at u.
    const arcV = (u: number) => {
      const c = (leaf.u0 + leaf.u1) / 2;
      const r = (leaf.u1 - leaf.u0) / 2;
      return leafTop + 0.17 * Math.sqrt(Math.max(0, 1 - ((u - c) / r) ** 2));
    };
    const leafShape = (u0: number, u1: number) => {
      if (!arched) return rect(u0, u1, leaf.v0, leaf.v1);
      const pts: [number, number][] = [[u0, leaf.v0], [u1, leaf.v0]];
      for (let i = 0; i <= 6; i++) {
        const u = u1 - ((u1 - u0) * i) / 6;
        pts.push([u, arcV(u)]);
      }
      return shape(pts);
    };
    const rings: number[] = style === "double" ? [0.46, 0.54] : [ring.u];
    if (style === "iron") {
      // Iron plates in two columns of three, riveted along their edges.
      paint(rect(leaf.u0, leaf.u1, leaf.v0, leaf.v1), lit(ws, tone(ws.iron, -0.3, 0.1), L(0.5, 0.45), shade));
      const cols = [leaf.u0 + 0.012, 0.5, leaf.u1 - 0.012];
      const rows = [leaf.v0 + 0.015, 0.29, 0.57, leaf.v1 - 0.015];
      for (let i = 0; i < 2; i++)
        for (let j = 0; j < 3; j++) {
          const [u0, u1] = [cols[i]! + 0.006, cols[i + 1]! - 0.006];
          const [v0, v1] = [rows[j]! + 0.006, rows[j + 1]! - 0.006];
          paint(rect(u0, u1, v0, v1), lit(ws, tone(ws.iron, (i + j) % 2 ? 0.25 : 0.05, 0.2), L((u0 + u1) / 2, (v0 + v1) / 2), shade));
          for (const [ru, rv] of [[u0 + 0.018, v0 + 0.02], [u1 - 0.018, v0 + 0.02], [u0 + 0.018, v1 - 0.02], [u1 - 0.018, v1 - 0.02]] as const)
            paint(rect(ru - 0.007, ru + 0.007, rv - 0.009, rv + 0.009), lit(ws, tone(ws.iron, 0.8, 0.3), L(ru, rv), shade));
        }
      // A pull bar instead of a ring.
      paint(rect(0.64, 0.665, 0.34, 0.52), lit(ws, tone(ws.iron, 0.9, 0.3), L(0.65, 0.43) * 1.1, shade));
    } else {
      // Wooden planks, in one leaf or two.
      const leaves: [number, number][] = style === "double" ? [[leaf.u0, 0.497], [0.503, leaf.u1]] : [[leaf.u0, leaf.u1]];
      for (const [lu0, lu1] of leaves) {
        const n = style === "double" ? 3 : planks;
        const pw = (lu1 - lu0) / n;
        for (let i = 0; i < n; i++) {
          const u0 = lu0 + i * pw + 0.006;
          const u1 = lu0 + (i + 1) * pw - 0.006;
          const base: RGB = tone(ws.wood, (i % 2 ? 0.5 : -0.4) * (i === 2 ? -1 : 1), 0.1);
          paint(leafShape(u0, u1), lit(ws, base, L((u0 + u1) / 2, 0.45), shade));
        }
      }
      const band = (v0: number, v1: number, u0 = leaf.u0, u1 = leaf.u1) => paint(rect(u0, u1, v0, v1), lit(ws, ws.iron, L(0.5, v0), shade));
      const stud = (u: number, v: number, r = 0.011) => paint(rect(u - r, u + r, v - r * 1.3, v + r * 1.3), lit(ws, tone(ws.iron, 0.7, 0.3), L(u, v) * 1.1, shade));
      switch (style) {
        case "banded":
          // Four broad bands, each with a row of rivets, and straps down the hinge side.
          for (const v of [0.08, 0.3, 0.52, 0.72]) {
            band(v, v + 0.09);
            for (let u = leaf.u0 + 0.05; u < leaf.u1 - 0.02; u += 0.1) stud(u, v + 0.045, 0.008);
          }
          paint(rect(leaf.u0, leaf.u0 + 0.05, leaf.v0, leaf.v1), lit(ws, tone(ws.iron, -0.2, 0.2), L(leaf.u0, 0.45), shade));
          break;
        case "studded":
          band(bands[0][0], bands[0][1]);
          band(bands[1][0], bands[1][1]);
          for (let v = 0.08; v < 0.82; v += 0.11) for (let u = leaf.u0 + 0.075; u < leaf.u1 - 0.03; u += 0.15) if (Math.abs(v - 0.215) > 0.05 && Math.abs(v - 0.635) > 0.05) stud(u, v);
          break;
        case "braced": {
          // Two battens and a diagonal brace between them, in darker wood.
          const dark = (q: { d: string } | null, u: number, v: number) => paint(q, lit(ws, tone(ws.woodDark, 0.3, 0.2), L(u, v), shade));
          dark(rect(leaf.u0, leaf.u1, 0.12, 0.2), 0.5, 0.16);
          dark(rect(leaf.u0, leaf.u1, 0.64, 0.72), 0.5, 0.68);
          dark(shape([[leaf.u0 + 0.01, 0.2], [leaf.u0 + 0.09, 0.2], [leaf.u1 - 0.01, 0.64], [leaf.u1 - 0.09, 0.64]]), 0.5, 0.42);
          for (const [u, v] of [[leaf.u0 + 0.05, 0.16], [leaf.u1 - 0.05, 0.16], [leaf.u0 + 0.05, 0.68], [leaf.u1 - 0.05, 0.68]] as const) stud(u, v, 0.009);
          break;
        }
        case "double":
          for (const [u0, u1] of leaves) {
            band(bands[0][0], bands[0][1], u0, u1);
            band(bands[1][0], bands[1][1], u0, u1);
          }
          paint(rect(0.497, 0.503, leaf.v0, leaf.v1), `rgb(${ws.fog.join(",")})`);
          break;
        case "arched":
          band(0.15, 0.21);
          band(0.52, 0.58);
          break;
        default:
          band(bands[0][0], bands[0][1]);
          band(bands[1][0], bands[1][1]);
      }
      for (const u of rings) {
        const q = rect(u - ring.r, u + ring.r, ring.v - ring.r * 1.6, ring.v + ring.r * 1.6);
        if (q) prims.push(`<path d="${q.d}" fill="none" stroke="${lit(ws, ws.iron, L(u, ring.v) * 1.2, shade)}" stroke-width="2" stroke-linejoin="round"/>`);
      }
    }
    if (look.locked) {
      // A brass lock plate with a keyhole, below the (first) handle.
      const lu = style === "double" ? 0.54 : style === "iron" ? 0.652 : ring.u;
      paint(rect(lu - 0.05, lu + 0.05, 0.22, 0.32), lit(ws, BRASS, L(lu, 0.3) * 1.15, shade));
      paint(rect(lu - 0.012, lu + 0.012, 0.24, 0.29), `rgb(${ws.fog.join(",")})`);
    }
    if (look.wedged) paint(rect(leaf.u1 - 0.12, leaf.u1 - 0.04, 0, 0.04), lit(ws, ws.iron, L(leaf.u1, 0) * 1.3, shade));
    if (look.held) {
      // A magical seal: a violet glow over the whole leaf.
      const glow = arched ? leafShape(leaf.u0, leaf.u1) : rect(leaf.u0, leaf.u1, leaf.v0, leaf.v1);
      if (glow) prims.push(`<path d="${glow.d}" fill="rgb(170,120,255)" fill-opacity="0.28" stroke="rgb(200,170,255)" stroke-opacity="0.7" stroke-width="2"/>`);
    }
  }
}
