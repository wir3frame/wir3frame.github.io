// The first-person viewport: the pure-SVG 3D view of the party's map, a camera that animates to
// wherever the engine puts the party, light from what the party carries (or the sky), and
// placeholder figures for the monsters of an encounter.
import type { EncounterGroupView, ExploredLevelView, PlayerView } from "../engine/api";
import { CameraRig, type Pose } from "../view3d/camera";
import type { Dir, Level } from "../view3d/map";
import { SvgView } from "../view3d/svg-view";
import { GREY_STONE, hash, torchLight } from "../view3d/wallset";

const W = 640;
const H = 400;
const NS = "http://www.w3.org/2000/svg";

export type LightKind = "torch" | "magic" | "day" | "dark";

const LIGHTS: Record<LightKind, (d: number, t: number) => number> = {
  torch: torchLight,
  magic: (d) => Math.min(1, 1.2 / (1 + 0.13 * d * d)),
  day: (d) => Math.min(1, 1.05 / (1 + 0.02 * d * d)),
  // No light: the party feels its way. Keep the nearest walls barely visible.
  dark: (d) => 0.17 / (1 + 0.7 * d * d),
};

/** How the party sees where it stands. */
export function lightKind(view: PlayerView, level: ExploredLevelView | null): LightKind {
  if (level?.light === "daylight") return "day";
  if (level?.light === "open_sky" && view.daytime) return "day";
  const s = view.supplies;
  if (s?.light_permanent) return "magic";
  if ((s?.light_burning_rounds ?? 0) > 0) return "torch";
  return "dark";
}

export class Viewport {
  readonly el: HTMLElement;
  private view: SvgView;
  private rig: CameraRig | null = null;
  private monsters: SVGGElement;
  private placeKey = "";
  private groups: EncounterGroupView[] = [];
  private raf = 0;

  constructor(host: HTMLElement) {
    this.el = host;
    const empty: Level = { width: 1, height: 1, edges: {}, known: new Set() };
    this.view = new SvgView(host, empty, GREY_STONE, W, H);
    this.view.el.classList.add("viewport-3d");
    const over = document.createElementNS(NS, "svg");
    over.setAttribute("viewBox", `0 0 ${W} ${H}`);
    over.setAttribute("class", "viewport-over");
    over.setAttribute("aria-hidden", "true");
    this.monsters = document.createElementNS(NS, "g");
    over.appendChild(this.monsters);
    host.appendChild(over);
    const frame = (now: number) => {
      this.raf = requestAnimationFrame(frame);
      if (!this.rig) return;
      this.view.render(this.rig.update(now), now);
    };
    this.raf = requestAnimationFrame(frame);
  }

  /**
   * Show the party on `level` at `pose`. Moves within one level animate; anything else (another
   * level or dungeon, or `jump`, as when a game opens) cuts straight there.
   */
  show(placeKey: string, level: Level, pose: Pose, light: LightKind, jump = false) {
    this.view.setLevel(level);
    this.view.lightAt = LIGHTS[light];
    const now = performance.now();
    if (!this.rig || jump || placeKey !== this.placeKey) {
      this.rig = new CameraRig(level, pose);
      this.placeKey = placeKey;
    } else {
      this.rig.goTo(pose, now);
    }
  }

  /** The party tried to go `dir` and couldn't. */
  bump(dir: Dir) {
    this.rig?.bumpToward(dir, performance.now());
  }

  /** Draw the encounter's monsters ahead of the party, or clear them. */
  setMonsters(groups: EncounterGroupView[]) {
    this.groups = groups;
    this.drawMonsters();
  }

  private drawMonsters() {
    const vp = this.view.viewport;
    const visible = this.groups.filter((g) => !g.fled && g.count > 0);
    let out = "";
    // Far groups first, so near ones overlap them.
    const sorted = [...visible].sort((a, b) => b.distance_feet - a.distance_feet);
    sorted.forEach((g) => {
      const slot = visible.indexOf(g);
      // Even a monster in melee stands a little ahead of the party's eye, so it fits the view.
      const z = Math.max(1.5, g.distance_feet / 10 + 1);
      const scale = vp.f / z;
      const floor = vp.h / 2 + (vp.eye / z) * vp.f;
      const n = Math.min(g.count, 5);
      const spread = 0.34;
      const groupX = (slot - (visible.length - 1) / 2) * 0.9;
      for (let i = 0; i < n; i++) {
        const x = groupX + (i - (n - 1) / 2) * spread;
        const sx = vp.w / 2 + (x / z) * vp.f;
        out += figure(g.family_id ?? g.label, sx, floor, scale * 0.5, g.fleeing);
      }
    });
    this.monsters.innerHTML = out;
  }

  /** A town has no 3D view yet: a quiet placeholder backdrop. */
  showTown(name: string) {
    this.rig = null;
    this.placeKey = "";
    this.view.setLevel({ width: 1, height: 1, edges: {}, known: new Set() });
    this.view.render({ x: 0.5, y: 0.8, yaw: 0 }, 0);
    this.monsters.innerHTML = townBackdrop(name);
  }

  destroy() {
    cancelAnimationFrame(this.raf);
  }
}

function escapeXml(s: string) {
  return s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);
}

/**
 * Placeholder monster art: a rounded silhouette with glowing eyes, its colour picked from the
 * monster family. Phase 5's parametric builder replaces it.
 */
function figure(family: string, x: number, floor: number, size: number, fleeing: boolean): string {
  const hue = hash(family) % 360;
  const body = `hsl(${hue} 32% 34%)`;
  const edge = `hsl(${hue} 40% 52%)`;
  const s = size;
  const w = s * 0.55;
  const top = floor - s;
  const flip = fleeing ? ` transform="translate(${(x * 2).toFixed(1)} 0) scale(-1 1)"` : "";
  return `<g class="monster"${flip}>
    <ellipse cx="${x.toFixed(1)}" cy="${floor.toFixed(1)}" rx="${(w * 0.7).toFixed(1)}" ry="${(s * 0.05).toFixed(1)}" fill="#000" opacity="0.35"/>
    <path d="M${(x - w / 2).toFixed(1)} ${floor.toFixed(1)} Q${(x - w / 2).toFixed(1)} ${(top + s * 0.3).toFixed(1)} ${x.toFixed(1)} ${(top + s * 0.28).toFixed(1)} Q${(x + w / 2).toFixed(1)} ${(top + s * 0.3).toFixed(1)} ${(x + w / 2).toFixed(1)} ${floor.toFixed(1)} Z" fill="${body}" stroke="${edge}" stroke-width="${Math.max(1, s * 0.015).toFixed(1)}"/>
    <circle cx="${x.toFixed(1)}" cy="${(top + s * 0.2).toFixed(1)}" r="${(s * 0.16).toFixed(1)}" fill="${body}" stroke="${edge}" stroke-width="${Math.max(1, s * 0.015).toFixed(1)}"/>
    <circle cx="${(x - s * 0.06).toFixed(1)}" cy="${(top + s * 0.19).toFixed(1)}" r="${(s * 0.025).toFixed(1)}" fill="#ffd166"/>
    <circle cx="${(x + s * 0.06).toFixed(1)}" cy="${(top + s * 0.19).toFixed(1)}" r="${(s * 0.025).toFixed(1)}" fill="#ffd166"/>
  </g>`;
}

function townBackdrop(name: string): string {
  return `<defs><linearGradient id="town-sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#2b3a67"/><stop offset="1" stop-color="#f4a261"/></linearGradient></defs>
    <rect width="${W}" height="${H}" fill="url(#town-sky)"/>
    <circle cx="500" cy="120" r="34" fill="#ffe8a3" opacity="0.9"/>
    <path d="M0 300 L60 300 L60 240 L90 215 L120 240 L120 300 L170 300 L170 220 L200 190 L230 220 L230 300 L300 300 L300 250 L330 228 L360 250 L360 300 L420 300 L420 200 L440 160 L460 200 L460 300 L520 300 L520 245 L560 220 L600 245 L600 300 L640 300 L640 400 L0 400 Z" fill="#1e1b2e"/>
    <rect x="${W / 2 - 150}" y="330" width="300" height="44" rx="22" fill="#0b0a14" opacity="0.72"/>
    <text x="${W / 2}" y="359" class="town-label">${escapeXml(name)}</text>`;
}
