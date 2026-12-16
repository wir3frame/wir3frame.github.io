// The first-person viewport: the pure-SVG 3D view of the party's map, a camera that animates to
// wherever the engine puts the party, light from what the party carries (or the sky), the
// wallset and sky for where it is, and the monsters of an encounter.
import { spriteUse } from "../art/sprites";
import type { EncounterGroupView, ExploredLevelView, PlayerView } from "../engine/api";
import { type Action, CameraRig, type Pose } from "../view3d/camera";
import type { Dir, Level } from "../view3d/map";
import { monsterSprite } from "../art/monsters";
import { rgbOf, skyAt, townScene } from "../art/backdrops";
import { SvgView } from "../view3d/svg-view";
import type { Pick } from "../view3d/pick";
import { GREY_STONE, type Wallset, torchLight, wallsetForLevel } from "../view3d/wallset";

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

/** Where the party is, for picking the wallset and the sky. */
export interface Setting {
  light: "dark" | "daylight" | "open_sky";
  levelNumber: number;
  hour: number | null;
  /** The module's choice of wallset for the level, by id. */
  wallset?: string;
}

/** The wallset for a level, until the adventure can name one: outdoors by its light, else by depth. */
export function wallsetFor(setting: Setting): Wallset {
  return wallsetForLevel(setting.light, setting.levelNumber, setting.wallset);
}

export class Viewport {
  readonly el: HTMLElement;
  private view: SvgView;
  private rig: CameraRig | null = null;
  private monsters: SVGGElement;
  private placeKey = "";
  private groups: EncounterGroupView[] = [];
  private raf = 0;
  private skyKey = "";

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
  show(placeKey: string, level: Level, pose: Pose, light: LightKind, jump = false, setting?: Setting) {
    this.setSetting(setting ?? { light: "dark", levelNumber: 1, hour: null });
    this.view.setLevel(level);
    this.view.lightAt = LIGHTS[light];
    const now = performance.now();
    if (!this.rig || jump || placeKey !== this.placeKey) {
      this.rig = new CameraRig(level, pose);
      this.placeKey = placeKey;
    } else {
      this.rig.level = level;
      this.rig.goTo(pose, now);
    }
  }

  private setSetting(setting: Setting) {
    const ws = wallsetFor(setting);
    const hour = Math.floor(setting.hour ?? 12);
    const key = ws.outdoor ? `${ws.id}@${hour}` : ws.id;
    if (key === this.skyKey) return;
    this.skyKey = key;
    if (!ws.outdoor) {
      this.view.setWallset(ws);
      return;
    }
    const sky = skyAt(hour);
    // Distance fades into the horizon's colour.
    this.view.setWallset({ ...ws, fog: rgbOf(sky.horizon) }, sky);
  }

  /** Walk the camera without the rules engine, as the editor does; doors let it through. */
  act(a: Action) {
    this.rig?.act(a);
  }

  /** What's under a point of the view, given in client (page) pixels. */
  pickClient(clientX: number, clientY: number): Pick | null {
    const svg = this.view.el;
    const m = svg.getScreenCTM();
    if (!m) return null;
    const p = new DOMPoint(clientX, clientY).matrixTransform(m.inverse());
    return this.view.pick(p.x, p.y);
  }

  /** Cut the camera to a pose on the level it shows. */
  jumpTo(p: Pose) {
    if (!this.rig) return;
    this.rig = new CameraRig(this.rig.level, p);
  }

  /** Where the camera is going (its pose after the step or turn under way). */
  get pose(): Pose | null {
    return this.rig ? { ...this.rig.pose } : null;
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
    // A group nobody sees (a tactical battle only) has no distance: draw it at 30 feet.
    const feet = (g: EncounterGroupView) => g.distance_feet ?? 30;
    const sorted = [...visible].sort((a, b) => feet(b) - feet(a));
    sorted.forEach((g) => {
      const slot = visible.indexOf(g);
      // Even a monster in melee stands a little ahead of the party's eye, so it fits the view.
      const z = Math.max(1.5, feet(g) / 10 + 1);
      const scale = vp.f / z;
      const floor = vp.h / 2 + (vp.eye / z) * vp.f;
      const n = Math.min(g.count, 5);
      const spread = 0.34;
      const groupX = (slot - (visible.length - 1) / 2) * 0.9;
      const family = g.family_id ?? g.label;
      const sprite = monsterSprite(family, g.fleeing);
      // Sprites are drawn in a 100-unit box, feet at 96; big monsters stand taller.
      const size = scale * 0.82 * Math.min(1.8, Math.max(0.5, sprite.scale));
      for (let i = 0; i < n; i++) {
        const x = groupX + (i - (n - 1) / 2) * spread;
        const sx = vp.w / 2 + (x / z) * vp.f;
        out += `<g class="monster" transform="translate(${(sx - size / 2).toFixed(1)} ${(floor - size * 0.96).toFixed(1)}) scale(${(size / 100).toFixed(3)})"><ellipse cx="50" cy="96" rx="26" ry="4" fill="#000" opacity="0.35"/>${spriteUse(sprite.markup)}</g>`;
      }
    });
    this.monsters.innerHTML = out;
  }

  /** In town: the town scene under the sky of the hour. */
  showTown(name: string, hour: number | null = null, stones: readonly boolean[] = [], visit?: string) {
    this.rig = null;
    this.placeKey = "";
    this.view.setLevel({ width: 1, height: 1, edges: {}, known: new Set() });
    this.view.render({ x: 0.5, y: 0.8, yaw: 0 }, 0);
    this.monsters.innerHTML = visit ?? townScene(name, hour ?? 12, W, H, stones);
  }

  destroy() {
    cancelAnimationFrame(this.raf);
  }
}
