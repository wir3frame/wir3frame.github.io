// The tactical battle screen (TACTICAL-PLAN.md T1 to T3): the battlefield drawn from the view alone (so
// a game saved mid-round draws the same), in isometric view in the level's wallset with a figure for
// everyone on it, or as a plain top-down map. Each command's events play back as animation: walking,
// turning, striking, missiles, wounds and falls. Move, Attack, Quick and Done for the member whose turn
// it is; every choice comes from bxapi's turn preview: the squares a member can reach, the foes they can
// strike. The full Gold Box command bar (T4) comes later.
import { calling, isHireling } from "./company";
import { spriteUse } from "../art/sprites";
import { type Figure, type Gear, armourLook, defaultGear, monsterFigure, pcFigure, weaponLook } from "../art/figures";
import { FLASK, castFlare, impact, lingerMark, projectile, spellFx } from "../art/fx";
import { monsterIcon } from "../art/monsters";
import type { AnyCommand, CommandOutcome, MemberView, Rejection, TacticalAreaPreview, TacticalCombatantView, TacticalDeclarationPreview, TacticalTurnPreview, TacticalView } from "../engine/api";
import { h } from "./dom";
import { iconSvg, lookFor, pcLookOf } from "./looks";
import { fieldFromTactical } from "../iso/fields";
import { type IsoField, type IsoMark, type IsoToken, IsoView } from "../iso/iso";
import { type Aimed, type Beat, FLOAT_MS, type Pt, type Puppet, type Scene, type Spell, beatsFor, runAll, sceneFrom } from "./playback";
import { type Wallset, torchLight } from "../view3d/wallset";
import type { Change, Game } from "./store";
import { carriedBy } from "./sheet";
import {
  CURSOR_KEYS,
  type MagicOption,
  type Square,
  attackTargets,
  bestAttack,
  bounds,
  fieldSquares,
  healingOffer,
  individualInitiative,
  key,
  magicCommand,
  magicUsable,
  matchesDeclaration,
  parseEdge,
  pathTo,
  darkPath,
  FRIENDLY_SPELL,
  quickPartyCommand,
  quickTurn,
  reach,
  readyCommand,
  rearArc,
  sameSquare,
  strikeCommand,
  tacticalOf,
  turnPreview,
} from "./tactical";
import { reason } from "./words";
import { type FloorItems, droppable, floorItemsOn, setFloorItemsOn } from "./floor-items";

const S = 40; // one 5-foot square, in SVG units
const NS = "http://www.w3.org/2000/svg";
const FACING: Record<string, number> = { north: 0, northeast: 45, east: 90, southeast: 135, south: 180, southwest: 225, west: 270, northwest: 315 };
const FACE: Record<string, [number, number]> = { north: [0, -1], northeast: [1, -1], east: [1, 0], southeast: [1, 1], south: [0, 1], southwest: [-1, 1], west: [-1, 0], northwest: [-1, -1] };
/** A figure's height for a man-sized creature, in screen units: a square is 64 wide. */
const FIGURE = 58;

// The point is the anchor, just above the figure's HP and spell indicators.
function turnArrow(x: number, y: number, scale = 1) {
  return `<path class="tg-turn-arrow" pointer-events="none" aria-hidden="true" transform="translate(${x} ${y}) scale(${scale})" d="M0 0L-12 -13H-5V-23H5V-13H12Z" fill="#fff" stroke="#101921" stroke-linejoin="round" stroke-width="2.2"/>`;
}
/** The conditions a figure shows a mark for, and the mark. */
const MARKS: Record<string, Parameters<typeof lingerMark>[0]> = {
  asleep: "asleep",
  held: "held",
  paralysed: "held",
  webbed: "webbed",
  entangled: "webbed",
  charmed: "charmed",
  blessed: "blessed",
  shielded: "shielded",
  hasted: "haste",
  confused: "charm",
};
/** What a square's hazard does to a member who walks into it. */
const HAZARD: Record<string, string> = { web: "web: stuck", burning_oil_pool: "burning oil" };

/** The part of a condition event the grid keeps. */
type ConditionEvent = { event_type: string; target_id?: string; condition?: string };

/** Playback speeds, as a multiple of normal; 0 skips straight to the end. */
const SPEEDS = [1, 2, 4, 0];
const SPEED_NAMES: Record<number, string> = { 1: "1×", 2: "2×", 4: "4×", 0: "Skip" };

/** What a click or Enter does: walk (the default), strike, use magic, or leave the battle. */
type Mode = { kind: "move" } | { kind: "attack"; i: number } | { kind: "magic"; o: MagicOption; i: number; aim: Square | null; picks?: string[] } | { kind: "leave"; i: number };

/** A member's choices in the panel between rounds, as the round preview offers them. */
interface Declaring {
  move: string;
  weapon: string;
  /** "spell:id|0", "spell:id|1" (reversed) or "scroll:instance-id", or "". */
  magic: string;
  gaze: string;
}

const SIDE_LINE: Record<string, [number, number, number, number]> = { north: [0, 0, 1, 0], south: [0, 1, 1, 1], west: [0, 0, 0, 1], east: [1, 0, 1, 1] };

/** Spell modes whose engine names don't read well. */
const MODE_WORDS: Record<string, string> = { single_4_plus: "one creature of 4+1 Hit Dice", hd_budget: "a group, 2d8 Hit Dice", kill_green_slime: "kill green slime", restore_life: "restore life" };

export class TacticalScreen {
  /** The member the player is giving orders to: one of `acting`. */
  private selected: string | null = null;
  private preview: TacticalTurnPreview | null = null;
  private previewKey = "";
  private previewSeq = 0;
  private hover: Square | null = null;
  private sending = false;
  /** Whether hirelings take their own turns, as Quick would play them, once the characters have acted. */
  private handsFight = localStorage.getItem("bx.game.hirelings") !== "player";
  private handsBusy = false;
  /** A hireling whose turn Quick couldn't play this round: left to the player. */
  private handsStuck = "";
  private svg: SVGSVGElement | null = null;
  private iso: IsoView | null = null;
  private isoHost: HTMLElement | null = null;
  /** The game whose battle the iso camera was fitted to, so each battle fits once. */
  private fitted = "";
  /** Isometric, or the plain map; the player's choice, kept between games. */
  private look: "iso" | "map" = localStorage.getItem("bx.game.gridview") === "map" ? "map" : "iso";
  /** The events of the last command, playing back on the field as it stood before it. */
  private show: { field: TacticalView; walked: Square[]; scene: Scene; beats: Beat[]; i: number; begun: boolean; beatAt: number; t0: number; done: () => void; wait: Promise<void> } | null = null;
  /** Numbers still rising off figures after the beats are done. */
  private floats: Scene["floats"] = [];
  private floatClock = 0;
  private raf = 0;
  /** The squares the command being sent aims its area at, for playback. */
  private aimed: Aimed | null = null;
  /** Conditions each monster gained in this battle, from the events (the view gives them per group). */
  private conds = new Map<string, Set<string>>();
  /** The session whose battle's conditions have been read back from its event log. */
  private recalled = "";

  private noteConditions(events: ConditionEvent[]) {
    for (const e of events) {
      if (e.event_type !== "condition_gained" && e.event_type !== "condition_removed") continue;
      const set = this.conds.get(e.target_id!) ?? new Set<string>();
      if (e.event_type === "condition_gained") set.add(e.condition!);
      else set.delete(e.condition!);
      this.conds.set(e.target_id!, set);
    }
  }

  /**
   * Read the battle's conditions back from the session's event log: from the end, a page at a time,
   * to the battle's start. Then draw them.
   */
  private async recallConditions(sid: string) {
    const api = this.game.api;
    const path = { session_id: sid };
    const PAGE = 500;
    const { total } = await api.call("list_events", { path, query: { limit: 1 } });
    const found: ConditionEvent[][] = [];
    for (let end = total, pages = 0; end > 0 && pages < 20; pages++) {
      const after = Math.max(0, end - PAGE);
      const page = (await api.call("list_events", { path, query: { after, limit: end - after } })).events as unknown as ConditionEvent[];
      const start = page.map((e) => e.event_type).lastIndexOf("battle_started");
      found.unshift(page.slice(start + 1));
      if (start >= 0) break;
      end = after;
    }
    if (this.game.session?.id !== sid || !this.t) return;
    this.conds.clear();
    this.noteConditions(found.flat());
    this.draw();
  }
  private mode: Mode = { kind: "move" };
  /** What the side panel lists of the member's options: magic and items, or what they can ready. */
  private magicList: false | "magic" | "ready" = false;
  /** The Items list is open: drop and pick up (emulated, off by default). */
  private itemList = false;
  /** Items on the battlefield, when the player has turned the emulation on. */
  floor: FloorItems | null = null;
  /** A choice that waits for a second press: leaving the battle, an area over members, a touch tap. */
  private armed = "";
  /** The engine's preview of the area under the cursor, cached per aim. */
  private area: { key: string; preview: TacticalAreaPreview | null } | null = null;
  private areaCache = new Map<string, TacticalAreaPreview>();
  /** Between rounds: what each member may declare, and what the player has chosen. */
  private declPreview: TacticalDeclarationPreview | null = null;
  private declKey = "";
  private declaring = new Map<string, Declaring>();
  private declEl: { key: string; preview: TacticalDeclarationPreview | null; el: HTMLElement } | null = null;
  /** The declarations panel while a round is under way. */
  private declWait = h("div", { class: "tg-decl" }, h("strong", { textContent: "Declarations" }), h("span", { class: "dim", textContent: "The next ones are made when this round ends." }));
  private speed = ((n) => (SPEEDS.includes(n) ? n : 1))(Number(localStorage.getItem("bx.game.battlespeed") ?? "1"));

  constructor(
    private game: Game,
    private host: HTMLElement,
    private redraw: () => void,
    /** The wallset of the level the battle is on, and whether it's lit. */
    private ground: () => { wallset: Wallset; lit: boolean; dress?: IsoField["dress"]; shell?: IsoField["shell"]; features?: IsoField["features"]; fixtures?: IsoField["fixtures"]; props?: IsoField["props"] },
    /** The side panel's battle part: the magic list, the combatant card, the turn order. */
    private side: HTMLElement,
    /** The panel beside the log: the declarations, between rounds. */
    private declSide: HTMLElement,
  ) {}

  private get t(): TacticalView | null {
    return tacticalOf(this.game.view);
  }

  get active() {
    return !!this.t || this.busy;
  }

  /** True while a command's events are playing back: the battle waits for them. */
  get busy() {
    return !!this.show;
  }

  /** Called on every change of the game. */
  update(c: Change | null) {
    const before = c?.viewBefore ? tacticalOf(c.viewBefore) : null;
    // A monster's conditions come per group, with counts; the events say which creature has which.
    this.noteConditions((c?.outcome?.events ?? []) as unknown as ConditionEvent[]);
    // A battle this screen didn't see begin (a game opened or restored mid-battle): read back.
    const sid = this.game.session?.id;
    if (this.t && sid && this.recalled !== sid) {
      this.recalled = sid;
      if (!c?.outcome?.events.some((e) => e.event_type === "battle_started")) void this.recallConditions(sid);
    }
    if (before && c?.outcome?.events.length && this.look === "iso") this.play(before, c.outcome.events, this.aimed);
    this.aimed = null;
    const t = this.t;
    if (!t) {
      this.conds.clear();
      this.recalled = "";
      this.fitted = "";
      this.selected = null;
      this.preview = null;
      this.previewKey = "";
      return;
    }
    // The characters come first: the hirelings follow by themselves.
    if (!this.selected || !t.acting.includes(this.selected)) this.selected = t.acting.find((id) => !this.selfActing(id)) ?? t.acting[0] ?? null;
    void this.refreshPreview();
    void this.refreshDeclarations();
    void this.handsTurn();
  }

  private selfActing(id: string) {
    return this.handsFight && !!this.game.view?.party.some((m) => m.id === id && isHireling(m));
  }

  /** Once no character is left to act, the hirelings take their turns, one after another. */
  private async handsTurn() {
    if (this.handsBusy) return;
    this.handsBusy = true;
    try {
      for (let i = 0; i < 60; i++) {
        // The change that called this may still be on its way out: let it finish, and its playback.
        do {
          await new Promise((r) => setTimeout(r, 20));
          await this.played();
        } while (this.t && (this.sending || this.game.busy));
        const v = this.game.view;
        const t = tacticalOf(v);
        const sid = this.game.session?.id;
        if (!t?.round_open || !sid || !t.acting.length || !t.acting.every((id) => this.selfActing(id))) break;
        const id = t.acting[0]!;
        const turn = `${sid}|${t.round}|${id}`;
        if (this.handsStuck === turn) break;
        this.sending = true;
        let accepted = false;
        try {
          const cmd = await quickPartyCommand(this.game.api, sid, v!, id);
          if (cmd) accepted = !!(await this.game.send(cmd))?.accepted;
          // One who flees takes few orders: let their turn go.
          if (!accepted) accepted = !!(await this.game.send({ command_type: "end_tactical_turn", character_id: id } as AnyCommand))?.accepted;
        } finally {
          this.sending = false;
        }
        if (!accepted) {
          this.handsStuck = turn;
          break;
        }
      }
    } finally {
      this.handsBusy = false;
      this.redraw();
    }
  }

  /** Who gives the hirelings their orders in battle: themselves, or the player. */
  private toggleHands() {
    this.handsFight = !this.handsFight;
    localStorage.setItem("bx.game.hirelings", this.handsFight ? "quick" : "player");
    this.handsStuck = "";
    this.redraw();
    void this.handsTurn();
  }

  /** A member's declaration before the player touches it: nothing, or a healing spell from a hired healer who's needed. */
  private newDeclaring(o: TacticalDeclarationPreview["members"][number]): Declaring {
    const t = this.t;
    const spell = t && this.selfActing(o.character_id) ? healingOffer(t, o.character_id, o.spells, this.game.view!.party) : null;
    return { move: "", weapon: "", magic: spell ? `spell:${spell}|0` : "", gaze: "" };
  }

  /** Between rounds, fetch what each member may declare. */
  private async refreshDeclarations() {
    const t = this.t;
    const sid = this.game.session?.id;
    if (!t || !sid || t.round_open) {
      this.declKey = "";
      return;
    }
    const k = JSON.stringify([sid, t.round, t.combatants.map((c) => [c.id, c.square, c.able])]);
    if (k === this.declKey) return;
    this.declKey = k;
    try {
      this.declPreview = await this.game.api.call("preview_tactical_round", { path: { session_id: sid } });
    } catch {
      this.declPreview = null;
    }
    for (const m of this.declPreview?.members ?? []) if (!this.declaring.has(m.character_id)) this.declaring.set(m.character_id, this.newDeclaring(m));
    this.redraw();
  }

  /** Fetch the selected member's turn preview when anything that changes it has changed. */
  private async refreshPreview() {
    const t = this.t;
    const sid = this.game.session?.id;
    if (!t || !sid || !this.selected || !t.round_open) {
      this.preview = null;
      this.previewKey = "";
      this.draw();
      return;
    }
    const id = this.selected;
    const k = JSON.stringify([sid, t.round, id, t.movement_left[id], t.combatants.map((c) => [c.id, c.square, c.able]), t.acting]);
    if (k === this.previewKey) return;
    this.previewKey = k;
    const seq = ++this.previewSeq;
    try {
      const p = await turnPreview(this.game.api, sid, id, t);
      if (seq !== this.previewSeq) return;
      this.preview = p;
      this.mode = { kind: "move" };
      this.armed = "";
    } catch {
      if (seq === this.previewSeq) this.preview = null;
    }
    this.draw();
    this.redraw();
  }

  get actor() {
    if (this.show) return this.show.beats[this.show.i]?.actor ?? null;
    return this.selected;
  }

  canSelect(id: string) {
    const t = this.t;
    return !!t?.round_open && !this.sending && !this.busy && t.acting.includes(id);
  }

  select(id: string) {
    if (!this.canSelect(id) || this.selected === id) return;
    this.selected = id;
    this.declSide.scrollTop = 0;
    this.mode = { kind: "move" };
    this.magicList = false;
    this.preview = null;
    void this.refreshPreview();
    this.redraw();
  }

  private async send(cmd: AnyCommand, aimed: Square[] | null = null) {
    if (this.sending) return;
    this.sending = true;
    // An aimed spell's squares, as the preview gave them, so playback can burst over them.
    const m = this.mode;
    this.aimed = aimed ? { area: aimed } : m.kind === "magic" && m.o.aim && this.area?.preview?.squares.length ? { area: this.area.preview.squares.map((q) => [q[0], q[1]] as Square) } : null;
    this.hover = null;
    this.mode = { kind: "move" };
    this.magicList = false;
    this.armed = "";
    this.area = null;
    try {
      await this.game.send(cmd);
    } finally {
      this.sending = false;
      // The command bar was drawn while the command was still out: draw it again, enabled.
      this.redraw();
    }
  }

  // Drawing ---------------------------------------------------------------------------------------

  draw() {
    // While the battle's last blows play back, the field they fell on stays up.
    const t = this.t ?? this.show?.field ?? null;
    this.host.hidden = !t;
    if (!t) return;
    this.ensureSvg();
    this.svg!.style.display = this.look === "map" ? "" : "none";
    this.isoHost!.hidden = this.look !== "iso";
    if (this.look === "iso") this.drawIso(t);
    else this.drawFlat(t);
    this.drawInfo(t);
    this.drawControls();
    this.drawSide(t);
  }

  private drawFlat(t: TacticalView) {
    const b = bounds(t);
    const x0 = (b.x0 - 1) * S;
    const y0 = (b.y0 - 1) * S;
    const w = (b.x1 - b.x0 + 3) * S;
    const hgt = (b.y1 - b.y0 + 3) * S;
    const svg = this.ensureSvg();
    svg.setAttribute("viewBox", `${x0} ${y0} ${w} ${hgt}`);
    const names = this.game.names;
    const over = this.overlayFor(t);
    const targets = over.targets;
    const rect = (s: readonly number[], cls: string, extra = "") => `<rect class="${cls}" x="${s[0]! * S}" y="${s[1]! * S}" width="${S}" height="${S}" ${extra}/>`;
    const edge = (s: readonly number[], side: string, cls: string) => {
      const [a, c, d, e] = SIDE_LINE[side]!;
      return `<line class="${cls}" x1="${(s[0]! + a) * S}" y1="${(s[1]! + c) * S}" x2="${(s[0]! + d) * S}" y2="${(s[1]! + e) * S}"/>`;
    };

    // Floor under everyone the party sees, too: a foe can stand on ground the party hasn't mapped.
    const seen = new Set(fieldSquares(t).map(key));
    const under = [...t.combatants.map((c) => c.square), ...t.bodies.map((bd) => bd.square)].filter((s) => !seen.has(key(s)));
    let floor = [...fieldSquares(t), ...under].map((s) => rect(s, "tg-floor")).join("");
    floor += t.blocked.map((s) => rect(s, "tg-blocked")).join("");
    for (const fx of t.effects) floor += fx.squares.map((s) => rect(s, `tg-effect ${fx.kind}`)).join("");
    // A set piece's props and dropped items: a mark and a name.
    for (const p of this.ground().props ?? [])
      floor += `<g class="tg-prop ${p.kind}"><circle cx="${(p.square[0] + 0.5) * S}" cy="${(p.square[1] + 0.5) * S}" r="${p.kind === "item" ? 6 : 11}"/><title>${esc(p.kind === "item" ? `${p.count ?? 1} dropped ${(p.count ?? 1) > 1 ? "items" : "item"}` : p.kind)}</title></g>`;
    const reachable = over.marks.map((m) => rect(m.square, `tg-mark ${m.cls}`)).join("");
    let walls = t.walls
      .map((wk) => parseEdge(wk))
      .filter((e) => !!e)
      .map((e) => edge(e.square, e.side, "tg-wall"))
      .join("");
    for (const d of t.doors) for (const s of d.squares) for (const side of d.sides) walls += edge(s, side, `tg-door${d.open ? " open" : ""}`);
    walls += t.exits
      .map((xk) => parseEdge(xk))
      .filter((e) => !!e)
      .map((e) => edge(e.square, e.side, "tg-exit"))
      .join("");

    // The path the cursor's square would take, with its cost.
    let path = "";
    if (over.path) path = `<polyline class="tg-path" points="${over.path.map((s) => `${(s[0] + 0.5) * S},${(s[1] + 0.5) * S}`).join(" ")}"/>`;
    if (over.label) path += `<text class="tg-cost" x="${(over.label.square[0] + 0.5) * S}" y="${(over.label.square[1] + 0.5) * S + 5}">${esc(over.label.text)}</text>`;

    const bodies = t.bodies
      .map(
        (bd) =>
          `<g class="tg-body" transform="translate(${(bd.square[0] + 0.5) * S} ${(bd.square[1] + 0.5) * S})">${spriteUse(this.monsterArt(bd.group_id, 26))}<title>${esc(`The body of ${names.get(bd.id) ?? "a foe"}`)}</title></g>`,
      )
      .join("");
    const active = t.combatants.find((c) => c.id === this.actor && c.able);
    const arrow = active ? turnArrow((active.square[0] + .5) * S, active.square[1] * S + 2, .66) : "";
    const tokens = t.combatants.map((c) => this.token(c, t, targets.has(c.id))).join("");
    svg.innerHTML = `<g>${floor}${reachable}</g><g>${walls}</g><g>${path}</g><g>${bodies}</g><g>${tokens}</g>${arrow}`;
  }

  /** The battlefield in isometric view: the level's wallset, lit by the party's torches. */
  private drawIso(t: TacticalView) {
    const iso = this.iso!;
    const { wallset, lit, features, fixtures, props, dress, shell } = this.ground();
    iso.setWallset(wallset);
    const party = t.combatants.filter((c) => c.side === "party" && c.able).map((c) => c.square);
    const light = (s: Square | readonly [number, number]) => {
      if (lit || !party.length) return 1;
      const d = Math.min(...party.map((p) => Math.max(Math.abs(p[0] - s[0]), Math.abs(p[1] - s[1]))));
      return Math.max(0.32, torchLight(d / 2));
    };
    // While events play back, there's floor wherever a figure stood or walked, seen or not.
    const sh = this.show;
    const ground = sh ? { ...t, bodies: [...t.bodies, ...[...sh.field.combatants.map((c) => c.square), ...sh.walked].map((square) => ({ id: "", group_id: null, square }))] } : t;
    iso.setField({ ...fieldFromTactical(ground as TacticalView), features, fixtures, props, dress, shell }, { light });
    // Each battle opens with the whole field in view; after that the camera is the player's.
    // Keyed to the game, so opening another game's battle (with no moment between them out of
    // battle) fits that one too.
    // A set piece sent as the battle opens replaces the field: fit that one too.
    const game = `${this.game.session?.id ?? "-"}|${t.width}x${t.height}`;
    if (this.fitted !== game) {
      this.fitted = game;
      // An open field is mostly empty ground: open on the two sides, with a few squares to spare.
      const [w, d] = [t.width!, t.height!];
      const near = t.combatants.flatMap(({ square: [x, y] }) => [
        [Math.max(0, x - 3), Math.max(0, y - 3)],
        [Math.min(w - 1, x + 3), Math.min(d - 1, y + 3)],
        [Math.max(0, x - 3), Math.min(d - 1, y + 3)],
        [Math.min(w - 1, x + 3), Math.max(0, y - 3)],
      ]) as Square[];
      iso.fit(1.5, this.game.view?.location.kind === "wilderness" ? near : undefined);
    }
    if (this.show) return iso.setDynamic(this.sceneTokens(this.show.scene, t, new Set()), [], null, null);
    const over = this.overlayFor(t);
    iso.setDynamic(this.sceneTokens(sceneFrom(t), t, over.targets), over.marks, over.path, over.label);
  }

  /** Where a creature is: on the field, or lying there. */
  private squareOf(t: TacticalView, id: string): Square | null {
    const s = t.combatants.find((c) => c.id === id)?.square ?? t.bodies.find((b) => b.id === id)?.square;
    return s ? [s[0], s[1]] : null;
  }

  /** The current target of a mode that cycles targets, or null. */
  private current(t: TacticalView): string | null {
    const p = this.preview;
    const m = this.mode;
    if (!p) return null;
    if (m.kind === "attack") return attackTargets(p)[m.i] ?? null;
    if (m.kind === "magic" && !m.o.aim) return m.o.targets[m.i] ?? null;
    void t;
    return null;
  }

  /**
   * What the field shows for the mode: the tinted squares, the ringed creatures, a path and its label.
   * Both the isometric view and the map draw from this.
   */
  private overlayFor(t: TacticalView) {
    const marks: IsoMark[] = [];
    const targets = new Set<string>();
    let path: Square[] | null = null;
    let label: { square: Square; text: string } | null = null;
    const p = this.sending ? null : this.preview;
    const me = t.combatants.find((c) => c.id === this.selected);
    const mode = this.mode;
    const ring = (id: string, cls: string) => {
      const s = this.squareOf(t, id);
      if (s) marks.push({ square: s, cls });
      targets.add(id);
    };
    if (p && me) {
      if (mode.kind === "move") {
        for (const m of p.moves) marks.push({ square: m.square, cls: m.hazards.length ? "hazard" : m.ends_move ? "ends" : "reach" });
        for (const x of p.exits) marks.push({ square: x.square, cls: "exit" });
        for (const id of attackTargets(p)) ring(id, "target");
        const move = this.hover && p.moves.find((m) => sameSquare(m.square, this.hover!));
        if (move) {
          path = pathTo(p, me.square, move.square);
          label = { square: move.square, text: move.hazards.length ? `${move.cost} · ${move.hazards.map((x) => HAZARD[x] ?? x).join(", ")}` : String(move.cost) };
        } else if (this.hover) {
          // Ground the party hasn't seen: feel the way in, until something stops the member.
          const dark = darkPath(t, p, me.square, this.hover);
          if (dark) {
            path = dark.path;
            label = { square: this.hover, text: `${dark.cost} · into the dark` };
          }
        }
      } else if (mode.kind === "attack") {
        const cur = this.current(t);
        for (const id of attackTargets(p)) ring(id, id === cur ? "target cur" : "target");
        const a = cur ? bestAttack(p, cur) : null;
        const foe = cur ? t.combatants.find((c) => c.id === cur) : null;
        // A thief's back-stab: the squares behind the foe, where the blow comes from.
        if (a?.back_stab && foe) for (const s of rearArc(foe)) marks.push({ square: s, cls: "rear" });
      } else if (mode.kind === "magic") {
        if (mode.o.aim) {
          for (const s of this.area?.preview?.squares ?? []) marks.push({ square: s, cls: "area" });
          for (const id of this.area?.preview?.affected ?? []) ring(id, t.combatants.find((c) => c.id === id)?.side === "party" ? "friendly" : "target cur");
          if (mode.aim) marks.push({ square: mode.aim, cls: "aim" });
        } else {
          const cur = this.current(t);
          for (const id of mode.o.targets) ring(id, id === cur ? "target cur" : "target");
          for (const id of this.area?.preview?.affected ?? []) if (id !== cur) ring(id, t.combatants.find((c) => c.id === id)?.side === "party" ? "friendly" : "target cur");
        }
      } else if (mode.kind === "leave") {
        p.exits.forEach((x, i) => marks.push({ square: x.square, cls: i === mode.i ? "exit cur" : "exit" }));
        const x = p.exits[mode.i];
        if (x) {
          path = sameSquare(x.square, me.square) ? [me.square] : pathTo(p, me.square, x.square);
          label = { square: x.square, text: `${x.cost} ⇥` };
        }
      }
    }
    if (this.hover) marks.push({ square: this.hover, cls: "hover" });
    return { marks, targets, path, label };
  }

  /** The figures for a scene: the view's own, or playback's puppets part way through. */
  private sceneTokens(scene: Scene, t: TacticalView, targets: Set<string>): IsoToken[] {
    const out: IsoToken[] = [];
    for (const p of scene.puppets.values()) {
      if (p.gone && p.opacity <= 0) continue;
      const c = t.combatants.find((x) => x.id === p.id);
      const cls = p.body ? "body" : c ? this.tokenClass(c, t, targets.has(c.id)) : `tg-tok ${p.side}`;
      const { markup, marker } = this.figureMarkup(p);
      out.push({ id: p.id, square: [p.at[0] + p.lunge[0], p.at[1] + p.lunge[1]], lift: p.lift, opacity: p.opacity, cls: `${cls}${p.hit ? " hit" : ""}`, markup, marker });
    }
    return out;
  }

  /**
   * A figure on its square: its shadow, a ring on the floor, a wedge the way it faces, the figure
   * (from behind when it faces away, turned the way it faces), its hit points and the marks of what
   * holds it. A body, or a member who has fallen, lies on the floor.
   */
  private figureMarkup(p: Puppet): { markup: string; marker?: string } {
    const v = this.game.view!;
    const m = v.party.find((x) => x.id === p.id);
    const [fx, fy] = FACE[p.facing] ?? [0, 1];
    const [ux, uy] = this.iso!.screenDir(fx, fy);
    const opts = { back: uy < -0.05, mirror: ux < -0.05, base: FIGURE };
    let fig: Figure;
    let conditions: string[] = [];
    let cls = "";
    if (m) {
      fig = pcFigure(pcLookOf(lookFor(m.name), m.class_id), gearOf(m, v.item_names), opts);
      conditions = m.conditions;
    } else {
      const g = v.encounter?.groups.find((x) => x.id === p.group_id);
      fig = monsterFigure(g?.family_id ?? g?.label ?? "goblin", opts);
      // The group's conditions that all of it has, and what the events say this one has.
      const alive = g?.members.filter((x) => x.status === "alive").length ?? 0;
      conditions = [...(g?.visible_conditions ?? []).filter((c) => (g?.condition_counts[c] ?? 0) >= alive), ...(this.conds.get(p.id) ?? [])];
      if (g?.fleeing) cls = " fleeing";
    }
    if (conditions.includes("invisible")) cls += " invisible";
    if (conditions.includes("hidden")) cls += " hidden";
    const fall = p.fall;
    const pose = fall ? ` transform="translate(${(fig.height * 0.5 * fall).toFixed(1)} 0) scale(1 ${(1 - 0.5 * fall).toFixed(2)}) rotate(${(-90 * fall).toFixed(1)})"` : "";
    if (p.body) return { markup: `<g class="iso-body"><g${pose}>${spriteUse(fig.markup)}</g></g>` };
    const tip = `${(ux * 27).toFixed(1)},${(uy * 13.5).toFixed(1)}`;
    const wing = (sgn: number) => `${(ux * 16 - uy * 9 * sgn).toFixed(1)},${(uy * 8 + ux * 4.5 * sgn).toFixed(1)}`;
    const top = -fig.height - 8;
    const hp =
      m && m.max_hp && !fall
        ? `<rect class="tg-hpbg" x="-16" y="${top.toFixed(1)}" width="32" height="4" rx="2"/><rect class="tg-hp${m.current_hp / m.max_hp < 0.34 ? " low" : ""}" x="-16" y="${top.toFixed(1)}" width="${Math.max(0, (32 * m.current_hp) / m.max_hp).toFixed(1)}" height="4" rx="2"/>`
        : "";
    const t = this.t;
    const order = this.takeOrder().get(p.id);
    const status =
      fall || !t
        ? ""
        : (t.disrupted.includes(p.id)
            ? `<text class="tg-disrupted" x="0" y="${(top - 6).toFixed(1)}">✕ spell lost</text>`
            : t.casting.includes(p.id)
              ? `<g class="tg-casting" transform="translate(0 ${(top - 10).toFixed(1)}) scale(.32)">${castFlare(spellFx("wand"))}</g>`
              : "") + (order ? `<g class="tg-order-badge" transform="translate(-20 ${(top + 2).toFixed(1)})"><circle r="7"/><text y="3.5">${order}</text></g>` : "");
    const marks = fall
      ? ""
      : [...new Set(conditions.map((c) => MARKS[c]).filter((k) => !!k))].map((k, i) => `<g transform="translate(${18 + i * 11} ${(top + 6).toFixed(1)})">${lingerMark(k!)}</g>`).join("");
    const name = this.game.names.get(p.id) ?? p.id;
    const casting = t?.casting.includes(p.id) || t?.disrupted.includes(p.id);
    const marker = p.id === this.actor && !fall && !p.gone ? turnArrow(0, top - (casting ? 24 : 4)) : undefined;
    return { marker, markup: `<ellipse class="iso-shadow" rx="17" ry="8.5"/><ellipse class="tg-ring" rx="22" ry="11"/>${fall ? "" : `<polygon class="tg-facing" points="${tip} ${wing(1)} ${wing(-1)}"/>`}<g class="fig${cls}"${pose}>${spriteUse(fig.markup)}</g>${hp}${marks}${status}<title>${esc(name)}</title>` };
  }

  /** Who the spell being aimed would take, in the order it takes them (sleep: the weakest first). */
  private takeOrder(): Map<string, number> {
    const a = this.mode.kind === "magic" ? this.area?.preview : null;
    const t = this.t;
    if (!a || !t) return new Map();
    // Only worth numbering when the spell takes some of those in its area, not all (sleep, confusion).
    const inArea = new Set(a.squares.map((q) => key(q)));
    const standing = t.combatants.filter((c) => inArea.has(key(c.square))).length;
    if (a.squares.length && a.affected.length >= standing) return new Map();
    if (!a.squares.length && a.affected.length < 2) return new Map();
    return new Map(a.affected.map((id, i) => [id, i + 1]));
  }

  private tokenClass(c: TacticalCombatantView, t: TacticalView, targeted: boolean) {
    return ["tg-tok", c.side, c.able ? "" : "down", c.turn_over ? "spent" : "", t.acting.includes(c.id) ? "acting" : "", c.id === this.actor ? "selected" : "", targeted ? "target" : ""]
      .filter(Boolean)
      .join(" ");
  }

  // Playback --------------------------------------------------------------------------------------

  /** Play a command's events on the field as it was before it. */
  private play(field: TacticalView, events: CommandOutcome["events"], aimed: Aimed | null = null) {
    if (this.show) this.skip();
    if (!this.iso) return;
    const scene = sceneFrom(field);
    const beats = beatsFor(events, scene, aimed);
    if (!beats.length) return;
    let done = () => {};
    const wait = new Promise<void>((r) => (done = r));
    const walked: Square[] = [];
    for (const e of events as unknown as { event_type: string; path?: Square[]; square?: Square }[]) {
      if (e.event_type === "combatant_moved") walked.push(...(e.path ?? []));
      if (e.event_type === "combatant_placed" && e.square) walked.push(e.square);
    }
    this.show = { field, walked, scene, beats, i: 0, begun: false, beatAt: 0, t0: performance.now(), done, wait };
    if (!this.speed) return this.skip();
    this.loop();
  }

  /** Wait for the playback now running, if any. */
  private played(): Promise<void> {
    return this.show?.wait ?? Promise.resolve();
  }

  /** Finish the playback at once: a click or a key while it plays. */
  private skip() {
    const sh = this.show;
    if (!sh) return;
    const rest = sh.beats.slice(sh.i);
    if (sh.begun && rest.length) {
      rest[0]!.at(sh.scene, 1);
      rest.shift();
    }
    runAll(sh.scene, rest);
    this.end();
  }

  private end() {
    const sh = this.show;
    if (!sh) return;
    this.floats = sh.scene.floats.filter((f) => sh.scene.now - f.born < FLOAT_MS).map((f) => ({ ...f, born: f.born - sh.scene.now }));
    this.floatClock = performance.now();
    this.show = null;
    this.iso?.setOverlay("");
    sh.done();
    this.draw();
    this.redraw();
  }

  private loop() {
    cancelAnimationFrame(this.raf);
    const frame = () => {
      const sh = this.show;
      if (sh) {
        const previousActor = this.actor;
        const now = (performance.now() - sh.t0) * this.speed;
        sh.scene.now = now;
        // Run the beats due by now: each starts where the last one ended.
        while (sh.i < sh.beats.length) {
          const b = sh.beats[sh.i]!;
          if (!sh.begun) {
            b.start?.(sh.scene);
            sh.begun = true;
          }
          const u = b.ms ? (now - sh.beatAt) / b.ms : 1;
          if (u < 1) {
            b.at(sh.scene, Math.max(0, u));
            break;
          }
          b.at(sh.scene, 1);
          sh.beatAt += b.ms;
          sh.i++;
          sh.begun = false;
        }
        if (sh.i >= sh.beats.length) {
          this.end();
          this.raf = requestAnimationFrame(frame);
          return;
        }
        if (this.actor !== previousActor) this.redraw();
        const t = this.t ?? sh.field;
        this.iso?.setTokens(this.sceneTokens(sh.scene, t, new Set()));
        this.iso?.setOverlay(this.spellMarkup(sh.scene.spell) + this.overlay(sh.scene.floats, now, sh.scene.missile));
        this.raf = requestAnimationFrame(frame);
        return;
      }
      // After the beats: the last numbers rise and fade.
      const now = performance.now() - this.floatClock;
      this.floats = this.floats.filter((f) => now - f.born < FLOAT_MS);
      this.iso?.setOverlay(this.overlay(this.floats, now, null));
      if (this.floats.length) this.raf = requestAnimationFrame(frame);
    };
    this.raf = requestAnimationFrame(frame);
  }

  /** Numbers rising off figures, and a missile in flight. */
  /** Magic going off: the flare, what flies, and the burst over the squares it covers. */
  private spellMarkup(sp: Spell | null): string {
    const iso = this.iso;
    if (!sp || !iso) return "";
    const fx = spellFx(sp.look);
    const lift = FIGURE * 0.5;
    const pt = (q: Pt, up = lift) => {
      const [x, y] = iso.screenAt(q[0], q[1]);
      return [x, y - up] as const;
    };
    const g = (q: Pt, markup: string, scale = 1, opacity = 1, up = lift) => {
      const [x, y] = pt(q, up);
      return `<g transform="translate(${x.toFixed(1)} ${y.toFixed(1)}) scale(${scale.toFixed(2)})" opacity="${opacity.toFixed(2)}">${markup}</g>`;
    };
    let out = "";
    if (sp.stage === "flare" && sp.from) out += g(sp.from, castFlare(fx), 0.6 + sp.t * 0.5, 1 - sp.t * 0.3);
    if (sp.stage === "fly" && sp.from) {
      if (sp.path === "breath") {
        // A cone (or line) of breath from the mouth to the creatures it catches.
        const [ax, ay] = pt(sp.from);
        for (const q of sp.to) {
          const [bx, by] = pt(q, lift * 0.6);
          const x = ax + (bx - ax) * sp.t;
          const y = ay + (by - ay) * sp.t;
          const w = 10 + 26 * sp.t;
          const a = Math.atan2(y - ay, x - ax) + Math.PI / 2;
          out += `<path class="iso-breath" d="M${ax.toFixed(1)} ${ay.toFixed(1)} L${(x + Math.cos(a) * w).toFixed(1)} ${(y + Math.sin(a) * w).toFixed(1)} L${(x - Math.cos(a) * w).toFixed(1)} ${(y - Math.sin(a) * w).toFixed(1)} Z" fill="${fx.colour}"/>`;
        }
      } else
        for (const q of sp.to) {
          const [ax, ay] = pt(sp.from);
          const [bx, by] = pt(q);
          const arc = sp.path === "arc" ? Math.sin(sp.t * Math.PI) * 60 : 0;
          const x = ax + (bx - ax) * sp.t;
          const y = ay + (by - ay) * sp.t - arc;
          out += `<g transform="translate(${x.toFixed(1)} ${y.toFixed(1)}) rotate(${(sp.t * (sp.path === "arc" ? 540 : 0)).toFixed(0)})">${sp.path === "arc" ? FLASK : projectile(fx)}</g>`;
        }
    }
    if (sp.stage === "burst") {
      const fade = 1 - sp.t;
      // Every square it covers glows, then the burst on each creature it took.
      out += sp.area.map((q) => `<path class="iso-burst" d="${iso.squarePath(q)}" fill="${fx.colour}" opacity="${(0.55 * fade).toFixed(2)}"/>`).join("");
      for (const q of sp.to) out += g(q, impact(fx), 0.5 + sp.t * 0.6, fade);
      if (!sp.to.length && sp.area.length) {
        const c: Pt = [sp.area.reduce((a, q) => a + q[0], 0) / sp.area.length, sp.area.reduce((a, q) => a + q[1], 0) / sp.area.length];
        out += g(c, impact(fx), 0.7 + sp.t * 0.8, fade, 4);
      }
    }
    return out;
  }

  private overlay(floats: Scene["floats"], now: number, missile: Scene["missile"]): string {
    const iso = this.iso;
    if (!iso) return "";
    let out = "";
    for (const f of floats) {
      const age = Math.max(0, (now - f.born) / FLOAT_MS);
      if (age >= 1) continue;
      const [x, y] = iso.screenAt(f.at[0], f.at[1]);
      out += `<text class="iso-float ${f.cls}" x="${x.toFixed(1)}" y="${(y - FIGURE - 6 - age * 26).toFixed(1)}" opacity="${(1 - age * age).toFixed(2)}">${esc(f.text)}</text>`;
    }
    if (missile) {
      const [ax, ay] = iso.screenAt(missile.from[0], missile.from[1]);
      const [bx, by] = iso.screenAt(missile.to[0], missile.to[1]);
      const t = missile.t;
      const x = ax + (bx - ax) * t;
      const y = ay + (by - ay) * t - FIGURE * 0.5 - Math.sin(t * Math.PI) * 26;
      const dy = by - ay - Math.cos(t * Math.PI) * Math.PI * 26;
      const deg = (Math.atan2(dy, bx - ax) * 180) / Math.PI;
      out += `<g class="iso-missile" transform="translate(${x.toFixed(1)} ${y.toFixed(1)}) rotate(${deg.toFixed(1)})"><line x1="-11" y1="0" x2="7" y2="0"/><path d="M7 -3 L13 0 L7 3 Z"/></g>`;
    }
    return out;
  }

  /** Turn the view, flip between isometric and the map, and fit: small buttons in the corner. */
  private drawControls() {
    const box = this.host.querySelector<HTMLElement>(".tg-controls");
    if (!box) return;
    const b = (text: string, title: string, fn: () => void, hidden = false) => h("button", { type: "button", class: "quiet small", title, hidden, onclick: fn, textContent: text });
    box.replaceChildren(
      b("⟲", "Turn the view left ([)", () => this.iso?.rotate(-1), this.look !== "iso"),
      b("⟳", "Turn the view right (])", () => this.iso?.rotate(1), this.look !== "iso"),
      b("Fit", "Show the whole battlefield", () => this.iso?.fit(1.5), this.look !== "iso"),
      h(
        "label",
        {
          class: "quiet small tg-floor-opt",
          title: "BX's stand-in for items on the battlefield, until osrlib has them: drop, pick up, and thrown weapons landing. Kept in this browser beside the game, not in the engine.",
        },
        h("input", {
          type: "checkbox",
          checked: floorItemsOn(),
          onchange: (e: Event) => {
            setFloorItemsOn((e.target as HTMLInputElement).checked);
            this.itemList = false;
            this.redraw();
          },
        }),
        " Floor items (emulated)",
      ),
      b(this.look === "iso" ? "Map" : "3D", this.look === "iso" ? "Show a plain map of the battlefield" : "Show the battlefield in 3D", () => this.setLook(this.look === "iso" ? "map" : "iso")),
    );
  }

  private setLook(look: "iso" | "map") {
    this.look = look;
    localStorage.setItem("bx.game.gridview", look);
    this.fitted = "";
    this.draw();
  }

  private ensureSvg() {
    if (this.svg) return this.svg;
    const svg = document.createElementNS(NS, "svg");
    svg.setAttribute("class", "tgrid");
    svg.setAttribute("preserveAspectRatio", "xMidYMid meet");
    const touch = (e: MouseEvent) => (e as PointerEvent).pointerType === "touch";
    svg.addEventListener("pointermove", (e) => !touch(e) && this.point(this.squareAt(e)));
    svg.addEventListener("pointerleave", (e) => !touch(e) && this.point(null));
    svg.addEventListener("click", (e) => {
      if (this.show) return this.skip();
      void this.press(this.squareAt(e), touch(e));
    });
    // The isometric view, with the same hover and click; a click on a figure means its square.
    const isoHost = h("div", { class: "tg-iso" });
    const iso = new IsoView(isoHost);
    const pick = (e: MouseEvent): Square | null => {
      const id = (e.target as Element | null)?.closest?.("[data-id]")?.getAttribute("data-id");
      const c = id ? this.t?.combatants.find((x) => x.id === id) : null;
      const s = c ? c.square : iso.squareAt(e.clientX, e.clientY);
      return s ? [s[0], s[1]] : null;
    };
    iso.svg.addEventListener("pointermove", (e) => !touch(e) && this.point(pick(e)));
    iso.svg.addEventListener("pointerleave", (e) => !touch(e) && this.point(null));
    iso.svg.addEventListener("click", (e) => {
      if (this.show) return this.skip();
      if (!iso.dragged) void this.press(pick(e), touch(e));
    });
    this.iso = iso;
    this.isoHost = isoHost;
    this.host.replaceChildren(svg, isoHost, h("div", { class: "tg-info" }), h("div", { class: "tg-controls" }));
    this.svg = svg;
    return svg;
  }

  private squareAt(e: MouseEvent): Square | null {
    const svg = this.svg;
    const m = svg?.getScreenCTM();
    if (!svg || !m) return null;
    const pt = new DOMPoint(e.clientX, e.clientY).matrixTransform(m.inverse());
    return [Math.floor(pt.x / S), Math.floor(pt.y / S)];
  }

  private monsterArt(groupId: string | null, size: number) {
    const g = this.game.view?.encounter?.groups.find((x) => x.id === groupId);
    return monsterIcon(g?.family_id ?? g?.label ?? "goblin", size).replace("<svg ", `<svg x="${-size / 2}" y="${-size / 2}" `);
  }

  private token(c: TacticalCombatantView, t: TacticalView, targeted: boolean) {
    const v = this.game.view!;
    const m = v.party.find((x) => x.id === c.id);
    const cx = (c.square[0] + 0.5) * S;
    const cy = (c.square[1] + 0.5) * S;
    const size = S - 8;
    const art = spriteUse(m ? iconSvg(lookFor(m.name), m.class_id, size).replace("<svg ", `<svg x="${-size / 2}" y="${-size / 2}" `) : this.monsterArt(c.group_id, size));
    const cls = this.tokenClass(c, t, targeted);
    const hp =
      m && m.max_hp
        ? `<rect class="tg-hpbg" x="${-S / 2 + 4}" y="${S / 2 - 5}" width="${S - 8}" height="3"/><rect class="tg-hp${m.current_hp / m.max_hp < 0.34 ? " low" : ""}" x="${-S / 2 + 4}" y="${S / 2 - 5}" width="${Math.max(0, ((S - 8) * m.current_hp) / m.max_hp)}" height="3"/>`
        : "";
    const name = this.game.names.get(c.id) ?? c.id;
    return `<g class="${cls}" transform="translate(${cx} ${cy})">
      <g transform="rotate(${FACING[c.facing] ?? 0})"><path class="tg-facing" d="M-6 ${-S / 2 + 3} L0 ${-S / 2 - 3} L6 ${-S / 2 + 3} Z"/></g>
      <circle class="tg-ring" r="${S / 2 - 2}"/>${art}${hp}<title>${esc(name)}</title></g>`;
  }

  /** The panel over the field's corner: whose turn, what the mode will do, and why they can't act. */
  private drawInfo(t: TacticalView) {
    const info = this.host.querySelector<HTMLElement>(".tg-info");
    if (!info) return;
    const names = this.game.names;
    const n = (id: string | null | undefined) => (id ? (names.get(id) ?? id) : "");
    if (this.show) {
      const name = this.actor && names.get(this.actor);
      info.replaceChildren(
        h("strong", { textContent: `Round ${t.round}` }),
        ...(name ? [h("strong", { class: "tg-turn-name", textContent: name })] : []),
        h("span", { class: "dim", textContent: "Click or press Enter to skip" }),
      );
      return;
    }
    if (!t.round_open) {
      info.replaceChildren(
        h("strong", { textContent: t.round ? `Round ${t.round} is over` : "The battle begins" }),
        h("span", { textContent: "Choose what each member declares, then Fight! (Enter)." }),
      );
      return;
    }
    const id = this.selected;
    const m = this.game.view!.party.find((x) => x.id === id);
    const p = this.preview;
    const lines: (HTMLElement | string)[] = [h("strong", { textContent: `Round ${t.round}${t.phase ? ` · ${t.phase}` : ""}` })];
    if (m) lines.push(h("strong", { class: "tg-turn-name", textContent: m.name }));
    const why = (r: Rejection | null | undefined) => (r ? reason(r, names) : "");
    const mode = this.mode;
    if (!m) {
      if (t.side_acting === "monsters") lines.push(h("span", { textContent: "The monsters act…" }));
    } else if (p?.rejection) lines.push(h("span", { class: "bad", textContent: why(p.rejection) }));
    else if (mode.kind === "attack" && p) {
      const cur = this.current(t);
      const a = cur ? bestAttack(p, cur) : null;
      const body = cur && !a ? p.body_attacks.find((x) => x.target_id === cur) : null;
      const weapon = this.itemName(a?.weapon_id ?? body?.weapon_id ?? null) || "bare hands";
      const how = a ? `${a.kind}${a.range_band ? `, ${a.range_band} range` : ""}` : body ? `${body.kind}, a body` : "";
      lines.push(h("span", { textContent: `Attack ${n(cur)} with ${weapon} (${how})` }));
      if (a?.back_stab)
        lines.push(
          h("span", {
            class: "good",
            textContent: `Back-stab: ${a.back_stab === "engaged" ? "from behind a foe someone is fighting" : a.back_stab === "hiding" ? "from hiding" : "in the surprise round"}, +4 to hit, double damage.`,
          }),
        );
      lines.push(h("span", { class: "dim", textContent: "← → choose · Enter strikes · Esc back" }));
    } else if (mode.kind === "magic") {
      lines.push(h("span", { textContent: this.magicLabel(mode.o) }));
      if (mode.o.targetCount) {
        const picks = mode.picks ?? [];
        lines.push(h("span", {}, `Missile ${picks.length + 1} of ${mode.o.targetCount} · ${n(this.current(t))}`));
        if (picks.length) lines.push(h("span", {}, "Assigned to " + picks.map(n).join(", ")));
        lines.push(h("span", {class:"dim"}, "Click a foe for each missile or use ← → and Enter. You can repeat a target. Esc cancels."));
      } else if (mode.o.aim) {
        const a = this.area?.preview;
        if (mode.o.aim.kind === "line" && !mode.aim) lines.push(h("span", { textContent: "Point where the line starts, then Enter." }));
        else if (!this.hover) lines.push(h("span", { textContent: `Point at a square to aim it${mode.o.aim.kind === "direction" ? ": the way it goes" : ""}.` }));
        if (a?.rejections.length) lines.push(h("span", { class: "bad", textContent: why(a.rejections[0]) }));
        else if (a) {
          const caught = a.affected.map(n);
          const friends = a.affected.filter((x) => t.combatants.find((c) => c.id === x)?.side === "party").map(n);
          lines.push(h("span", { textContent: caught.length ? `Catches ${caught.join(", ")}` : "Catches no one the party sees." }));
          if (friends.length) lines.push(h("span", { class: "bad", textContent: `${friends.join(" and ")} ${friends.length > 1 ? "are" : "is"} in it!` }));
        }
        if (mode.o.aim.kind === "line" && mode.aim) lines.push(h("span", { class: "dim", textContent: "Now point the way the line runs." }));
      } else {
        lines.push(h("span", { textContent: mode.o.targets.length ? `At ${n(this.current(t))}` : "" }));
        const took = this.area?.preview?.affected ?? [];
        if (took.length > 1 || (took.length === 1 && took[0] !== this.current(t))) lines.push(h("span", { textContent: `Takes, in order: ${took.map(n).join(", ")}` }));
      }
      if (!mode.o.targetCount) lines.push(
        h("span", {
          class: "dim",
          textContent: this.armed ? "Press Enter again to go ahead · Esc back" : mode.o.aim ? "Point or use the arrows to aim · Enter uses it · Esc back" : "← → choose · Enter uses it · Esc back",
        }),
      );
    } else if (mode.kind === "leave" && p) {
      const x = p.exits[mode.i];
      const e = x ? parseEdge(x.exit) : null;
      lines.push(h("span", { textContent: `Leave by the ${e?.side ?? ""} exit (${x?.cost ?? 0} moves) and take no further part in this battle.` }));
      lines.push(h("span", { class: "dim", textContent: `${p.exits.length > 1 ? "← → other exits · " : ""}Enter leaves · Esc stays` }));
    } else {
      lines.push(h("span", { textContent: `Moves left ${t.movement_left[m.id] ?? 0}` }));
      // B/X: a caster hit before their turn loses the declared spell, and has nothing else to do this round.
      if (t.disrupted.includes(m.id)) lines.push(h("span", { class: "bad", textContent: `Hit before casting. The spell and turn are lost. Press Done (Space) to continue.` }));
      else if (t.casting.includes(m.id)) lines.push(h("span", {textContent: "Choose Cast or Read in the declared magic panel below."}));
      else if (p?.attacks.length) lines.push(h("span", { textContent: `Can strike: ${[...new Set(p.attacks.map((a) => n(a.target_id)))].join(", ")}` }));
      else if (p?.move_rejection) lines.push(h("span", { class: "dim", textContent: why(p.move_rejection) }));
      if (this.armed.startsWith("tap:")) lines.push(h("span", { class: "dim", textContent: "Tap again to go" }));
    }
    info.replaceChildren(...lines);
  }

  // The side panel ---------------------------------------------------------------------------------

  /** The battle's panels: declarations beside the log; the magic list, the card and the order at the side. */
  private drawSide(t: TacticalView) {
    const out: HTMLElement[] = [];
    if (!t.round_open && !this.show) {
      // Kept between redraws, so a list the player has open isn't rebuilt under them.
      if (this.declEl?.key !== this.declKey || this.declEl.preview !== this.declPreview) this.declEl = { key: this.declKey, preview: this.declPreview, el: this.declarationPanel() };
      if (this.declSide.firstChild !== this.declEl.el) this.declSide.replaceChildren(this.declEl.el);
    } else if (this.preview && !this.show && !this.sending && this.preview.character_id === this.selected &&
      (this.magicList === "magic" || (this.mode.kind === "move" && t.casting.includes(this.selected)))) {
      this.declSide.replaceChildren(this.magicPanel(t, this.magicList !== "magic"));
    } else if (this.declSide.firstChild !== this.declWait) this.declSide.replaceChildren(this.declWait);
    if (t.round_open || this.show) {
      if (this.magicList === "ready" && this.preview) out.push(this.magicPanel(t));
      else if (this.itemList && floorItemsOn()) out.push(this.itemPanel(t));
    }
    // The card: the creature under the cursor, else the member giving orders.
    const under = this.hover ? (t.combatants.find((c) => sameSquare(c.square, this.hover!))?.id ?? null) : null;
    const id = (this.show ? null : under) ?? this.actor ?? t.combatants.find((c) => c.side === "party")?.id ?? null;
    if (id) out.push(this.card(t, id));
    out.push(this.orderPanel(t));
    this.side.replaceChildren(...out);
  }

  private card(t: TacticalView, id: string): HTMLElement {
    const v = this.game.view!;
    const c = t.combatants.find((x) => x.id === id);
    const m = v.party.find((x) => x.id === id);
    const names = this.game.names;
    const rows: [string, string][] = [];
    let pic: HTMLElement;
    let title = names.get(id) ?? id;
    let sub = "";
    const tags: string[] = [];
    if (m) {
      pic = svgBox(iconSvg(lookFor(m.name), m.class_id, 44));
      sub = `${calling(m)} · AC ${m.armour_class}`;
      const gear = carriedBy(m, v).filter((x) => x.where === "wielded" || x.where === "shield" || x.where === "armour");
      rows.push(["HP", `${m.current_hp} / ${m.max_hp}`]);
      if (gear.length) rows.push(["Gear", gear.map((x) => x.name).join(" · ")]);
      if (c) rows.push(["Move", `${t.movement_left[id] ?? 0} left`]);
      const d = t.declarations[id] as
        { move?: string | null; spell_id?: string | null; reversed?: boolean; item_id?: string | null; weapon_id?: string | null; gaze_defense?: string | null } | undefined;
      if (d) {
        const parts = [
          d.move?.replace(/_/g, " "),
          d.spell_id ? `cast ${(d.reversed ? v.reversed_spell_names : v.spell_names)[d.spell_id] ?? d.spell_id}` : d.item_id ? `read ${this.itemName(d.item_id)}` : "",
          d.weapon_id ? `slow ${this.itemName(d.weapon_id)}` : "",
          d.gaze_defense?.replace(/_/g, " "),
        ].filter(Boolean);
        if (parts.length) rows.push(["Declared", parts.join(", ")]);
      }
      if (m.conditions.length) tags.push(...m.conditions);
    } else {
      const g = v.encounter?.groups.find((x) => x.id === c?.group_id);
      pic = svgBox(this.monsterArt(c?.group_id ?? null, 44).replace(/ x="[^"]*" y="[^"]*"/, ""));
      sub = g ? g.label : "";
      if (g?.visible_conditions.length) tags.push(...g.visible_conditions);
      if (g?.fleeing) tags.push("fleeing");
    }
    if (c) {
      if (id === this.actor) tags.push("acting");
      else if (c.turn_over) tags.push("turn over");
      if (!c.able) tags.push("down");
      if (t.delayed.includes(id)) tags.push("delayed");
      if (t.casting.includes(id)) tags.push("casting");
      if (t.disrupted.includes(id)) tags.push("spell lost: hit before casting");
      rows.push(["Facing", c.facing]);
    } else if (t.left.includes(id)) tags.push("left the battle");
    else if (t.waiting.includes(id)) tags.push("waiting to enter");
    if (!m && !c) title = names.get(id) ?? id;
    return h(
      "div",
      { class: id === this.actor ? "tg-card tg-current" : "tg-card" },
      h("div", { class: "tg-card-head" }, pic, h("div", {}, h("strong", { textContent: title }), h("span", { class: "dim", textContent: sub }))),
      m ? hpBar(m.current_hp, m.max_hp) : null,
      h("dl", {}, ...rows.flatMap(([k, val]) => [h("dt", { textContent: k }), h("dd", { textContent: val })])),
      tags.length ? h("div", { class: "tg-tags" }, ...tags.map((x) => h("span", { class: "tag", textContent: x }))) : null,
    );
  }

  /** Whose turn: the order under individual initiative, else the side acting and who may act. */
  private orderPanel(t: TacticalView): HTMLElement {
    const names = this.game.names;
    const ids = individualInitiative(t) ? t.order : t.combatants.filter((c) => c.side === "party").map((c) => c.id);
    const playing = this.show && this.actor ? this.show.scene.puppets.get(this.actor) : null;
    const head = playing ? (playing.side === "party" ? "The party's turn" : "The monsters' turn")
      : !t.round_open ? "Between rounds" : individualInitiative(t) ? "Order" : t.side_acting === "monsters" ? "The monsters' turn" : "The party's turn";
    const items = ids.map((id) => {
      const c = t.combatants.find((x) => x.id === id);
      const cls = ["tg-order-item", c?.side ?? "", t.acting.includes(id) ? "acting" : "", c?.turn_over ? "spent" : "", id === this.actor ? "selected" : ""].filter(Boolean).join(" ");
      return h("li", { class: cls, onclick: () => t.acting.includes(id) && this.select(id) }, names.get(id) ?? id);
    });
    return h("div", { class: "tg-order" }, h("strong", { textContent: head }), h("ol", {}, ...items));
  }

  /** Between rounds: each member's declaration, from the round preview. */
  private declarationPanel(): HTMLElement {
    const v = this.game.view!;
    const pv = this.declPreview;
    const names = this.game.names;
    if (!pv) return h("div", { class: "tg-decl" }, h("strong", { textContent: "Declarations" }), h("span", { class: "dim", textContent: "…" }));
    if (pv.rejection) return h("div", { class: "tg-decl" }, h("strong", { textContent: "Declarations" }), h("span", { class: "bad", textContent: reason(pv.rejection, names) }));
    const select = (label: string, value: string, opts: [string, string][], set: (v: string) => void) =>
      h(
        "label",
        {},
        h("span", { textContent: label }),
        h("select", { onchange: (e: Event) => set((e.target as HTMLSelectElement).value) }, ...opts.map(([val, text]) => h("option", { value: val, textContent: text, selected: val === value }))),
      );
    const idle: string[] = [];
    const rows = pv.members.map((o): HTMLElement | null => {
      const d = this.declaring.get(o.character_id) ?? this.newDeclaring(o);
      this.declaring.set(o.character_id, d);
      const fields: HTMLElement[] = [];
      if (o.moves.length) fields.push(select("Move", d.move, [["", "stand and fight"], ...o.moves.map((x): [string, string] => [x, x.replace(/_/g, " ")])], (x) => (d.move = x)));
      if (o.slow_weapons.length)
        fields.push(select("Weapon", d.weapon, [["", "as usual"], ...o.slow_weapons.map((x): [string, string] => [x, `${this.itemName(x)} (slow: acts last)`])], (x) => (d.weapon = x)));
      const magic: [string, string][] = [
        ...o.spells.map((sp): [string, string] => [`spell:${sp.spell_id}|${sp.reversed ? 1 : 0}`, `cast ${(sp.reversed ? v.reversed_spell_names : v.spell_names)[sp.spell_id] ?? sp.spell_id}`]),
        ...o.scrolls.map((x): [string, string] => [`scroll:${x}`, `read ${this.itemName(x)}`]),
      ];
      if (magic.length) fields.push(select("Magic", d.magic, [["", "none"], ...magic], (x) => (d.magic = x)));
      if (o.gaze_defenses.length && v.encounter?.groups.some((g) => /basilisk|medusa|gorgon|cockatrice/.test(g.family_id ?? g.label)))
        fields.push(select("Gaze", d.gaze, [["", "no guard"], ...o.gaze_defenses.map((x): [string, string] => [x, x.replace(/_/g, " ")])], (x) => (d.gaze = x)));
      // Nine rows are a lot to read: those with nothing to choose share a line, and so do hirelings who
      // fight on their own, unless they have magic to offer.
      const name = names.get(o.character_id) ?? o.character_id;
      if (!fields.length || (this.selfActing(o.character_id) && !magic.length)) {
        idle.push(name);
        return null;
      }
      return h("div", { class: "tg-decl-row" }, h("strong", { textContent: name }), ...fields);
    });
    if (idle.length) rows.push(h("div", { class: "tg-decl-row dim", textContent: `Nothing to declare: ${idle.join(", ")}` }));
    return h(
      "div",
      { class: "tg-decl" },
      h("strong", { textContent: "Declarations" }),
      h("small", {class:"hint"}, "Choose magic before Fight. On the caster’s turn, cast or read it here."),
      ...rows.filter((r) => !!r),
    );
  }

  /** Open the round with what the panel says. */
  private fight() {
    return this.send(this.declareCommand());
  }

  /** The round's declarations, as the panel has them (and the panel is cleared for the next round). */
  private declareCommand(): AnyCommand {
    const declarations = [...this.declaring.entries()]
      .filter(([id, d]) => this.declPreview?.members.some((o) => o.character_id === id) && (d.move || d.weapon || d.magic || d.gaze))
      .map(([id, d]) => {
        const delimiter = d.magic.indexOf(":");
        const kind = d.magic.slice(0, delimiter);
        const rest = d.magic.slice(delimiter + 1);
        const [spell, rev] = (rest ?? "").split("|");
        return {
          character_id: id,
          move: d.move || null,
          weapon_id: d.weapon || null,
          spell_id: kind === "spell" ? spell : null,
          reversed: kind === "spell" && rev === "1",
          item_id: kind === "scroll" ? rest : null,
          gaze_defense: d.gaze || null,
        };
      });
    this.declaring.clear();
    this.declSide.scrollTop = 0;
    this.declEl = null;
    return { command_type: "declare_tactical_round", declarations } as AnyCommand;
  }

  /** Items on the floor (emulated): what's in reach to pick up, and what the member can drop. Each spends the turn. */
  private itemPanel(t: TacticalView): HTMLElement {
    const v = this.game.view!;
    const id = this.selected;
    const me = t.combatants.find((c) => c.id === id);
    const m = v.party.find((x) => x.id === id);
    const can = !!this.preview && !this.preview.rejection && !!id && !this.sending;
    const go = (fn: () => Promise<boolean>) => async () => {
      if (this.sending) return;
      this.sending = true;
      this.itemList = false;
      try {
        await fn();
      } finally {
        this.sending = false;
        this.redraw();
      }
    };
    const up = me && this.floor ? this.floor.within(me.square) : [];
    const down = m ? droppable(m, v) : [];
    const row = (label: string, fn: () => Promise<boolean>) => h("button", { type: "button", class: "tg-magic", disabled: !can, onclick: go(fn) }, label);
    return h(
      "div",
      { class: "tg-magic-list" },
      h("strong", { textContent: "Items (emulated)" }),
      h("small", { class: "dim", textContent: "Dropping or picking up takes the turn." }),
      ...up.map((i) => row(`Pick up the ${i.name}${i.quantity > 1 ? ` (${i.quantity} here)` : ""}`, () => this.floor!.pickUp(id!, i))),
      ...down.map((c) => row(`Drop ${c.quantity > 1 ? `a ${v.item_names[c.ref] ?? c.ref}` : `the ${c.name}`}${c.where === "wielded" ? " (in hand)" : ""}`, () => this.floor!.drop(id!, c))),
      ...(!up.length && !down.length ? [h("span", { class: "dim", textContent: "Nothing to drop or pick up." })] : []),
    );
  }

  /** The member's magic: spells declared, items, turning, give and wake, each with why it can't be done. */
  private magicPanel(t: TacticalView, declaredOnly = false): HTMLElement {
    const p = this.preview!;
    const names = this.game.names;
    const ready = this.magicList === "ready" && !declaredOnly;
    const free = this.game.view?.encounter?.readying_takes_action === false;
    const id = p.character_id;
    const declared = (o: MagicOption) => matchesDeclaration(t, id, o);
    const actions: MagicOption[] = p.magic.filter(o => declaredOnly ? declared(o) : (o.action === "ready_item") === ready);
    const panel = h("div", { class: "tg-magic-list" });
    const caster = names.get(id) ?? id;
    const title = ready ? `Ready a weapon or shield${free ? "" : " (takes the turn)"}` : `${caster} · ${declaredOnly ? "Declared magic" : "Magic and items"}`;
    panel.append(h("strong", {}, title));
    if (!ready && t.disrupted.includes(id)) panel.append(h("span",{class:"bad"}, "Hit before casting. The spell is lost this round."));
    else if (!ready && t.casting.includes(id) && !actions.some(declared))
      panel.append(h("span", { class: "why" }, p.rejection ? reason(p.rejection,names) : "Declared magic is unavailable this turn."));
    else if (!ready && !t.casting.includes(id) && !actions.some(declared))
      panel.append(h("small", {class:"hint"}, "To cast or read a scroll, declare it before Fight next round."));
    for (const o of actions.sort((a,b) => Number(declared(b)) - Number(declared(a)))) {
      const usable = magicUsable(o);
      const why = usable ? "" : o.rejection ? reason(o.rejection, names) : "No legal target in range.";
      const hint = why || (o.targetCount ? `Choose ${o.targetCount} missile targets` : declared(o) ? o.aim ? "Aim on the grid" : o.targets.length ? "Choose a target" : "Use immediately" : "");
      panel.append(h("button",
        { type: "button", class: declared(o) ? "tg-magic primary" : "tg-magic", disabled: !usable, title: why, onclick: () => this.chooseMagic(o) },
        this.magicLabel(o), hint ? h("small", {}, hint) : null));
    }
    if (!actions.length && !declaredOnly) panel.append(h("span", {class:"dim"}, ready ? "Nothing in the pack to ready." : "Nothing to cast or use."));
    return panel;
  }

  /** Show or hide one of the lists of the member's options. */
  private toggleList(list: "magic" | "ready") {
    this.magicList = this.magicList === list ? false : list;
    this.declSide.scrollTop = 0;
    this.itemList = false;
    this.redraw();
  }

  private magicLabel(o: MagicOption): string {
    const v = this.game.view!;
    switch (o.action) {
      case "cast": {
        const name = (o.reversed ? v.reversed_spell_names : v.spell_names)[o.spell_id ?? ""] ?? o.spell_id ?? "a spell";
        const same = this.preview?.magic.filter((x) => x.action === "cast" && x.spell_id === o.spell_id && x.reversed === o.reversed).length ?? 0;
        return `Cast ${name}${same > 1 && o.spell_mode ? ` (${MODE_WORDS[o.spell_mode] ?? o.spell_mode.replace(/_/g, " ")})` : ""}`;
      }
      case "use_item": {
        const name = this.itemName(o.item_id);
        const verb = /flask|oil|holy water/i.test(name) ? "Throw" : /scroll/i.test(name) ? "Read" : /potion/i.test(name) ? "Drink" : "Use";
        const same = this.preview?.magic.filter((x) => x.action === "use_item" && x.item_id === o.item_id).length ?? 0;
        return `${verb} ${name}${same > 1 && o.spell_mode ? ` (${o.spell_mode.replace(/_/g, " ")})` : ""}`;
      }
      case "turn_undead":
        return "Turn undead";
      case "give_item":
        return `Give ${this.itemName(o.item_id)}`;
      case "wake":
        return "Wake a sleeper";
      case "ready_item":
        return `Ready ${this.itemName(o.item_id)}${o.puts_away.length ? ` (puts away ${o.puts_away.map((x) => this.itemName(x)).join(" and ")})` : ""}`;
    }
  }

  /** An item's name, from the view's names or whoever carries it. */
  private itemName(id: string | null | undefined): string {
    if (!id) return "";
    const v = this.game.view!;
    // A spell scroll the party has identified says which spells are on it.
    for (const m of v.party) {
      const raw = ((m.inventory as { items?: { instance_id?: string; identified?: boolean; spells?: string[] }[] }).items ?? []).find((i) => i.instance_id === id);
      if (raw?.identified && raw.spells?.length) return `scroll of ${raw.spells.map((sp) => v.spell_names[sp] ?? sp.replace(/_/g, " ")).join(" and ")}`;
    }
    const named = v.item_names[id];
    if (named) return named;
    for (const m of v.party) {
      const found = carriedBy(m, v).find((c) => c.ref === id);
      if (found) return found.name;
    }
    return id.replace(/_/g, " ");
  }

  // Modes ------------------------------------------------------------------------------------------

  private setMode(m: Mode) {
    this.mode = m;
    this.armed = "";
    this.area = null;
    this.draw();
    this.redraw();
    if (m.kind === "magic" && !m.o.aim) void this.previewArea();
  }

  private attackMode() {
    const p = this.preview;
    if (!p || !attackTargets(p).length) return;
    this.magicList = false;
    this.setMode({ kind: "attack", i: 0 });
  }

  private leaveMode() {
    if (!this.preview?.exits.length) return;
    this.magicList = false;
    this.setMode({ kind: "leave", i: 0 });
  }

  private chooseMagic(o: MagicOption) {
    const id = this.selected;
    if (!id || !magicUsable(o)) return;
    this.magicList = false;
    if (o.action === "ready_item") return void this.send(readyCommand(id, o.item_id!, this.game.view?.encounter?.readying_takes_action === false));
    // A turning, or a spell on the caster alone: no target to choose.
    if (o.accepted_untargeted && !o.targets.length && !o.aim) return void this.send(magicCommand(id, o));
    // At a creature: start on the nearest foe it can take, unless it's a spell for friends.
    const t = this.t;
    const me = t?.combatants.find((c) => c.id === id);
    const foes = t && me ? o.targets.map((x, i) => ({ i, c: t.combatants.find((c) => c.id === x) })).filter((x) => x.c?.side === "monsters" && x.c.able) : [];
    const first = me ? foes.sort((a, b) => reach(me.square, a.c!.square) - reach(me.square, b.c!.square))[0] : undefined;
    this.setMode({ kind: "magic", o, i: first && !FRIENDLY_SPELL.test(o.spell_id ?? "") ? first.i : 0, aim: null });
  }

  /** Next or previous target (or exit) in the mode. */
  private cycle(by: number) {
    const m = this.mode;
    const p = this.preview;
    if (!p) return;
    const n = m.kind === "attack" ? attackTargets(p).length : m.kind === "magic" && !m.o.aim ? m.o.targets.length : m.kind === "leave" ? p.exits.length : 0;
    if (!n || m.kind === "move" || (m.kind === "magic" && m.o.aim)) return;
    this.setMode({ ...m, i: (((m.i + by) % n) + n) % n } as Mode);
  }

  /** Enter: do what the mode says, to its current target or the cursor's square. */
  private async confirm(at: Square | null = this.hover) {
    const t = this.t;
    const p = this.preview;
    const id = this.selected;
    const m = this.mode;
    if (!t || !p || !id) return;
    if (m.kind === "attack") {
      const cmd = strikeCommand(id, p, this.current(t) ?? "");
      if (cmd) await this.send(cmd);
      return;
    }
    if (m.kind === "leave") {
      const x = p.exits[m.i];
      const me = t.combatants.find((c) => c.id === id);
      if (!x || !me) return;
      const path = sameSquare(x.square, me.square) ? [me.square] : pathTo(p, me.square, x.square);
      if (path) await this.send({ command_type: "move_combatant", character_id: id, path, exit: x.exit } as AnyCommand);
      return;
    }
    if (m.kind === "magic") {
      const o = m.o;
      if (!o.aim) {
        const target = this.current(t);
        if (o.targetCount && target) {
          const picks = [...(m.picks ?? []), target];
          if (picks.length < o.targetCount) return this.setMode({...m,picks});
          await this.send(magicCommand(id, o, {targets:picks}));
        } else if (target || o.accepted_untargeted) await this.send(magicCommand(id, o, { target }));
        return;
      }
      if (!at) return;
      // A line is aimed twice: where it starts, then the way it runs.
      if (o.aim.kind === "line" && !m.aim) {
        this.setMode({ ...m, aim: at });
        void this.previewArea();
        return;
      }
      const aim = o.aim.kind === "line" ? m.aim : at;
      const toward = o.aim.kind === "line" ? at : null;
      const a = await this.areaFor(o, aim, toward);
      if (a?.rejections.length) return;
      const friends = (a?.affected ?? []).filter((x) => t.combatants.find((c) => c.id === x)?.side === "party");
      const k = `area:${key(aim!)}:${toward ? key(toward) : ""}`;
      if (friends.length && this.armed !== k) {
        this.armed = k;
        this.draw();
        return;
      }
      await this.send(magicCommand(id, o, { aim, toward }));
      return;
    }
    // Move: walk to the square, or strike the foe on it.
    await this.click(at);
  }

  private cancel() {
    if (this.magicList) this.magicList = false;
    if (this.mode.kind !== "move") return this.setMode({ kind: "move" });
    this.armed = "";
    this.draw();
    this.redraw();
  }

  /** The engine's preview of an area, cached for each aim. */
  private async areaFor(o: MagicOption, aim: Square | null, toward: Square | null, target: string | null = null): Promise<TacticalAreaPreview | null> {
    const sid = this.game.session?.id;
    const id = this.selected;
    if (!sid || !id || (!aim && !target)) return null;
    const k = JSON.stringify([this.previewKey, o.action, o.spell_id, o.spell_mode, o.item_id, aim, toward, target]);
    const hit = this.areaCache.get(k);
    if (hit) return hit;
    const body = magicCommand(id, o, { aim, toward, target }).action;
    try {
      const a = await this.game.api.call("preview_tactical_area", { path: { session_id: sid }, body });
      if (this.areaCache.size > 200) this.areaCache.clear();
      this.areaCache.set(k, a);
      return a;
    } catch {
      return null;
    }
  }

  /** Preview the area at the cursor, for the magic mode's shading. */
  private async previewArea() {
    const m = this.mode;
    if (m.kind !== "magic" || m.o.targetCount) return;
    // A spell at a target (sleep at a group): who it would take.
    if (!m.o.aim) {
      const target = m.o.targets[m.i] ?? null;
      const k = JSON.stringify(["target", target]);
      if (!target || this.area?.key === k) return;
      this.area = { key: k, preview: null };
      const a = await this.areaFor(m.o, null, null, target);
      if (this.area?.key !== k) return;
      this.area = { key: k, preview: a };
      return this.draw();
    }
    // A line has no area until it has a start and a way to run.
    if (m.o.aim.kind === "line" && !m.aim) {
      this.area = null;
      return this.draw();
    }
    const aim = m.o.aim.kind === "line" ? m.aim : this.hover;
    const toward = m.o.aim.kind === "line" ? this.hover : null;
    const k = JSON.stringify([aim, toward]);
    if (this.area?.key === k) return;
    this.area = { key: k, preview: this.area?.preview ?? null };
    const a = await this.areaFor(m.o, aim, toward);
    if (this.area?.key !== k) return;
    this.area = { key: k, preview: a };
    this.draw();
  }

  // Input -----------------------------------------------------------------------------------------

  /** The cursor moved to a square (the mouse, a tap, or the keys). */
  private point(s: Square | null) {
    if ((s && this.hover && sameSquare(s, this.hover)) || (!s && !this.hover)) return;
    this.hover = s;
    if (this.armed.startsWith("tap:") || this.armed.startsWith("area:")) this.armed = "";
    void this.previewArea();
    this.draw();
  }

  /** A click on the field, in the mode. A touch taps once to look, again to act. */
  private async press(s: Square | null, touch: boolean) {
    if (!s) return;
    if (touch && this.armed !== `tap:${key(s)}`) {
      this.point(s);
      this.armed = `tap:${key(s)}`;
      this.draw();
      return;
    }
    this.armed = this.armed.startsWith("tap:") ? "" : this.armed;
    const t = this.t;
    const m = this.mode;
    if (!t) return;
    // In a targeting mode, a click on a target takes it.
    if (m.kind === "attack" || (m.kind === "magic" && !m.o.aim)) {
      const list = m.kind === "attack" ? attackTargets(this.preview!) : m.o.targets;
      const i = list.findIndex((id) => sameSquare(this.squareOf(t, id) ?? [NaN, NaN], s));
      if (i < 0) return;
      this.mode = { ...m, i } as Mode;
      return this.confirm();
    }
    if (m.kind === "leave") {
      const i = this.preview?.exits.findIndex((x) => sameSquare(x.square, s)) ?? -1;
      if (i < 0) return;
      if (i !== m.i) return this.setMode({ ...m, i });
      return this.confirm();
    }
    if (m.kind === "magic") return this.confirm(s);
    return this.click(s);
  }

  private async click(s: Square | null) {
    const t = this.t;
    if (!t || !s || this.sending || this.show || this.game.busy) return;
    const who = t.combatants.find((c) => sameSquare(c.square, s));
    // A member whose turn it is: give them the orders.
    if (who && who.side === "party" && t.acting.includes(who.id) && who.id !== this.selected) return this.select(who.id);
    const p = this.preview;
    const id = this.selected;
    if (!p || !id) return;
    if (who && who.side === "monsters") {
      const cmd = strikeCommand(id, p, who.id);
      if (cmd) return this.send(cmd);
      return;
    }
    const body = t.bodies.find((b) => sameSquare(b.square, s));
    if (body && p.body_attacks.some((a) => a.target_id === body.id) && !p.moves.some((m) => sameSquare(m.square, s))) {
      const cmd = strikeCommand(id, p, body.id);
      if (cmd) return this.send(cmd);
    }
    const me = t.combatants.find((c) => c.id === id);
    if (!me) return;
    const route = pathTo(p, me.square, s) ?? darkPath(t, p, me.square, s)?.path ?? null;
    if (route && route.length > 1) await this.send({ command_type: "move_combatant", character_id: id, path: route } as AnyCommand);
  }

  /** Quick for the selected member: strike, close in, or end the turn, from the preview. */
  private async quick() {
    const t = this.t;
    const sid = this.game.session?.id;
    if (!t || !this.preview || !sid) return;
    const q = await quickTurn(this.game.api, sid, t, this.preview, this.game.view!.party);
    await this.send(q.command, q.area);
  }

  /** Quick for the whole party until the round is over (or the battle). */
  private async quickRound() {
    const sid = this.game.session?.id;
    if (!sid || this.sending) return;
    this.sending = true;
    try {
      await this.playRound(sid);
    } finally {
      this.sending = false;
      this.redraw();
    }
  }

  private async playRound(sid: string) {
    const start = this.t?.round ?? 0;
    for (let i = 0; i < 60; i++) {
      const v = this.game.view;
      const t = tacticalOf(v);
      if (!t || (t.round !== start && !t.round_open) || (i > 0 && !t.round_open)) break;
      // Between rounds, what the panel declares opens the round.
      const cmd = !t.round_open && this.declPreview ? this.declareCommand() : await quickPartyCommand(this.game.api, sid, v!);
      if (!cmd) break;
      const out = await this.game.send(cmd);
      if (!out?.accepted) break;
      await this.played();
    }
  }

  private cycleSpeed() {
    this.speed = SPEEDS[(SPEEDS.indexOf(this.speed) + 1) % SPEEDS.length]!;
    localStorage.setItem("bx.game.battlespeed", String(this.speed));
    this.redraw();
  }

  /** The command bar's buttons for the battle. */
  menuItems(): HTMLElement[] {
    const t = this.t;
    if (!t) return [];
    const busy = this.sending || !!this.show;
    const btn = (label: string, hint: string, title: string, fn: () => unknown, cls = "", disabled = false) =>
      h("button", { type: "button", class: cls, title, disabled: busy || disabled, onclick: () => void fn() }, label, hint ? h("kbd", { textContent: hint }) : null);
    const speed = h("button", { type: "button", title: "How fast the monsters' turns play back", onclick: () => this.cycleSpeed() }, `Speed ${SPEED_NAMES[this.speed]}`);
    const party = this.game.view!.party;
    const hands = party.some((m) => isHireling(m) && t.combatants.some((c) => c.id === m.id && c.able))
      ? btn(
          this.handsFight ? "Hirelings: on their own" : "Hirelings: your orders",
          "",
          this.handsFight ? "Hirelings act by themselves after your characters. Click to give their orders yourself." : "You give the hirelings their orders. Click to let them act by themselves.",
          () => this.toggleHands(),
        )
      : null;
    const more = hands ? [hands, speed] : [speed];
    if (!t.round_open)
      return [
        btn(t.round ? "Fight!" : "Fight!", "↵", "Declare and begin the round", () => this.fight()),
        btn("Quick round", "R", "Every member fights as Quick would, for a whole round", () => this.quickRound()),
        ...more,
      ];
    const p = this.preview;
    const m = this.mode;
    const id = this.selected;
    const can = !!p && !p.rejection && !!id;
    const pressed = (on: boolean) => (on ? "on" : "");
    const out: HTMLElement[] = [];
    out.push(btn("Move", "M", "Walk: click a tinted square, or into the dark beyond what's been seen", () => this.setMode({ kind: "move" }), pressed(m.kind === "move"), !can));
    out.push(btn("Attack", "A", "Choose a foe to strike", () => this.attackMode(), pressed(m.kind === "attack"), !can || !attackTargets(p!).length));
    const ready = p?.magic.filter((o) => o.action === "ready_item").length ?? 0;
    if ((p?.magic.length ?? 0) > ready)
      out.push(
        btn(
          "Magic",
          "C",
          "Cast a declared spell, use an item, turn undead, give or wake",
          () => this.toggleList("magic"),
          pressed(this.magicList === "magic" || m.kind === "magic"),
          !can,
        ),
      );
    if (ready) out.push(btn("Ready", "W", "Ready a weapon or shield from the pack", () => this.toggleList("ready"), pressed(this.magicList === "ready"), !can));
    if (floorItemsOn() && this.floor)
      out.push(
        btn(
          "Items",
          "I",
          "Drop an item, or pick one up from beside you (emulated: takes the turn)",
          () => ((this.itemList = !this.itemList), (this.magicList = false), this.redraw()),
          pressed(this.itemList),
          !can,
        ),
      );
    if (p?.can_hide)
      out.push(btn("Hide", "H", "Hide in shadows", () => id && this.send({ command_type: "take_tactical_action", action: { character_id: id, action: "hide" } } as AnyCommand), "", !can));
    for (const d of p?.doors ?? [])
      out.push(
        btn(
          `${d.action === "open_door" ? "Open" : "Close"} ${d.door_side} door`,
          "",
          "",
          () => id && this.send({ command_type: "take_tactical_action", action: { character_id: id, action: d.action, door_side: d.door_side } } as AnyCommand),
          "",
          !can,
        ),
      );
    if (p?.exits.length) out.push(btn("Leave", "L", "Leave the battle by an exit", () => this.leaveMode(), pressed(m.kind === "leave"), !can));
    if (individualInitiative(t))
      out.push(
        btn(
          "Delay",
          "",
          "Act at the end of the round instead",
          () => id && this.send({ command_type: "end_tactical_turn", character_id: id, delay: true } as AnyCommand),
          "",
          !id || t.delayed.includes(id),
        ),
      );
    if (m.kind === "attack" || m.kind === "leave" || (m.kind === "magic" && !m.o.aim)) {
      out.push(
        h("span", { class: "sep" }),
        btn("Prev", "←", "", () => this.cycle(-1)),
        btn("Next", "→", "", () => this.cycle(1)),
      );
      out.push(
        btn(m.kind === "attack" ? "Strike" : m.kind === "leave" ? "Leave the battle" : "Use", "↵", "", () => this.confirm()),
        btn("Cancel", "Esc", "", () => this.cancel()),
      );
    } else if (m.kind === "magic")
      out.push(
        h("span", { class: "sep" }),
        btn("Cancel", "Esc", "", () => this.cancel()),
      );
    out.push(h("span", { class: "sep" }));
    out.push(btn("Quick", "K", "Cast or attack if possible. Others close in; magic-users hold position while anyone else can fight.", () => this.quick()));
    out.push(btn("Done", "␣", "End this member's turn", () => id && this.send({ command_type: "end_tactical_turn", character_id: id } as AnyCommand)));
    out.push(btn("End round", "", "End the turn of every member who may still act", () => this.send({ command_type: "end_tactical_turn" } as AnyCommand)));
    out.push(btn("Quick round", "R", "Every member fights as Quick would, for the rest of the round", () => this.quickRound()));
    out.push(...more);
    return out;
  }

  /** Keys for the battle; true when the key was used. */
  key(e: KeyboardEvent): boolean {
    const k = e.key.toLowerCase();
    // A key while the events play back finishes them.
    if (this.show && (k === "escape" || k === "enter" || k === " ")) return (this.skip(), true);
    const t = this.t;
    if (!t || this.sending || this.show) return false;
    if ((e.target as HTMLElement | null)?.closest?.("select, input, textarea")) return false;
    if ((k === "[" || k === "]") && this.look === "iso") return (this.iso?.rotate(k === "[" ? -1 : 1), true);
    if (!t.round_open) {
      if (k === "enter") return (void this.fight(), true);
      if (k === "r") return (void this.quickRound(), true);
      return false;
    }
    const step = CURSOR_KEYS[e.code] ?? CURSOR_KEYS[e.key];
    const m = this.mode;
    if (step) {
      // In a mode that cycles, the arrows choose; else they move the cursor.
      if ((m.kind === "attack" || m.kind === "leave" || (m.kind === "magic" && !m.o.aim)) && !e.code.startsWith("Numpad")) return (this.cycle(step[0] + step[1] > 0 ? 1 : -1), true);
      const me = t.combatants.find((c) => c.id === this.selected);
      const from = this.hover ?? me?.square;
      if (from) this.point([from[0] + step[0], from[1] + step[1]]);
      return true;
    }
    if (k === "enter") return (void this.confirm(), true);
    if (k === "escape") return (this.cancel(), true);
    if (/^[1-9]$/.test(k) && !e.code.startsWith("Numpad")) {
      const id = t.acting[Number(k) - 1];
      if (id) this.select(id);
      return !!id;
    }
    if (k === "tab" && t.acting.length > 1) {
      const i = t.acting.indexOf(this.selected ?? "");
      this.select(t.acting[(i + (e.shiftKey ? -1 : 1) + t.acting.length) % t.acting.length]!);
      return true;
    }
    if (k === "r") return (void this.quickRound(), true);
    if (k === "k") return (void this.quick(), true);
    if (k === "m") return (this.setMode({ kind: "move" }), true);
    if (k === "a") return (this.attackMode(), true);
    if (k === "c" && this.preview?.magic.some((o) => o.action !== "ready_item")) return (this.toggleList("magic"), true);
    if (k === "w" && this.preview?.magic.some((o) => o.action === "ready_item")) return (this.toggleList("ready"), true);
    if (k === "l") return (this.leaveMode(), true);
    if (k === "i" && floorItemsOn() && this.floor) return ((this.itemList = !this.itemList), (this.magicList = false), this.redraw(), true);
    if (k === "h" && this.preview?.can_hide && this.selected)
      return (void this.send({ command_type: "take_tactical_action", action: { character_id: this.selected, action: "hide" } } as AnyCommand), true);
    if (k === " " && this.selected) return (void this.send({ command_type: "end_tactical_turn", character_id: this.selected } as AnyCommand), true);
    return false;
  }
}

/** A bar for hit points. */
function hpBar(hp: number, max: number): HTMLElement {
  const bar = h("div", { class: "tg-hpbar" }, h("span", {}));
  (bar.firstChild as HTMLElement).style.width = `${Math.max(0, Math.min(100, (100 * hp) / Math.max(1, max)))}%`;
  if (hp / Math.max(1, max) < 0.34) bar.classList.add("low");
  return bar;
}

/** Trusted SVG markup in a box. */
function svgBox(markup: string): HTMLElement {
  const span = h("span", { class: "svgbox" });
  span.innerHTML = markup;
  return span;
}

/** What a member's figure wears and wields, from their inventory. */
export function gearOf(m: MemberView, names: Record<string, string | undefined>): Gear {
  type Raw = { template?: { id?: string }; instance_id?: string; name?: string; display?: string } | null | undefined;
  const inv = m.inventory as { wielded?: Raw[]; worn_armour?: Raw; shield?: Raw };
  const text = (i: Raw) => (i ? [i.template?.id, i.name, i.display, names[i.template?.id ?? ""]].filter(Boolean).join(" ") : "");
  const fallback = defaultGear(m.class_id);
  const wielded = (inv.wielded ?? []).map(text).join(" ");
  return { weapon: wielded ? weaponLook(wielded) : fallback.weapon === "staff" ? "staff" : "none", shield: !!inv.shield, armour: inv.worn_armour ? armourLook(text(inv.worn_armour)) : "none" };
}

function esc(s: string) {
  return s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);
}
