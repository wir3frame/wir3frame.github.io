// The tactical battle screen (TACTICAL-PLAN.md T1 and T2): the battlefield drawn from the view alone (so
// a game saved mid-round draws the same), in isometric view in the level's wallset, or as a plain
// top-down map. Move, Attack, Quick and Done for the member whose turn it is; every choice comes from
// bxapi's turn preview: the squares a member can reach, the foes they can strike. Figures (T3) and the
// full Gold Box command bar (T4) come later.
import { monsterIcon } from "../art/monsters";
import type { AnyCommand, Rejection, TacticalCombatantView, TacticalTurnPreview, TacticalView } from "../engine/api";
import { h } from "./dom";
import { iconSvg, lookFor } from "./looks";
import { fieldFromTactical } from "../iso/fields";
import { type IsoMark, type IsoToken, IsoView, project, rotVec } from "../iso/iso";
import { type Wallset, torchLight } from "../view3d/wallset";
import type { Change, Game } from "./store";
import { type Square, bestAttack, attackCommand, bounds, fieldSquares, key, parseEdge, pathTo, quickCommand, quickPartyCommand, sameSquare, tacticalOf, turnPreview } from "./tactical";
import { reason } from "./words";

const S = 40; // one 5-foot square, in SVG units
const NS = "http://www.w3.org/2000/svg";
const FACING: Record<string, number> = { north: 0, northeast: 45, east: 90, southeast: 135, south: 180, southwest: 225, west: 270, northwest: 315 };
const FACE: Record<string, [number, number]> = { north: [0, -1], northeast: [1, -1], east: [1, 0], southeast: [1, 1], south: [0, 1], southwest: [-1, 1], west: [-1, 0], northwest: [-1, -1] };
const SIDE_LINE: Record<string, [number, number, number, number]> = { north: [0, 0, 1, 0], south: [0, 1, 1, 1], west: [0, 0, 0, 1], east: [1, 0, 1, 1] };

export class TacticalScreen {
  /** The member the player is giving orders to: one of `acting`. */
  private selected: string | null = null;
  private preview: TacticalTurnPreview | null = null;
  private previewKey = "";
  private previewSeq = 0;
  private hover: Square | null = null;
  private sending = false;
  private svg: SVGSVGElement | null = null;
  private iso: IsoView | null = null;
  private isoHost: HTMLElement | null = null;
  /** Set once the iso camera has been fitted to this battle, so each battle fits once. */
  private fitted = "";
  /** Isometric, or the plain map; the player's choice, kept between games. */
  private look: "iso" | "map" = localStorage.getItem("bx.game.gridview") === "map" ? "map" : "iso";

  constructor(
    private game: Game,
    private host: HTMLElement,
    private redraw: () => void,
    /** The wallset of the level the battle is on, and whether it's lit. */
    private ground: () => { wallset: Wallset; lit: boolean },
  ) {}

  private get t(): TacticalView | null {
    return tacticalOf(this.game.view);
  }

  get active() {
    return !!this.t;
  }

  /** Called on every change of the game. */
  update(_c: Change | null) {
    const t = this.t;
    if (!t) {
      this.fitted = "";
      this.selected = null;
      this.preview = null;
      this.previewKey = "";
      return;
    }
    if (!this.selected || !t.acting.includes(this.selected)) this.selected = t.acting[0] ?? null;
    void this.refreshPreview();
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
      const p = await turnPreview(this.game.api, sid, id);
      if (seq !== this.previewSeq) return;
      this.preview = p;
    } catch {
      if (seq === this.previewSeq) this.preview = null;
    }
    this.draw();
    this.redraw();
  }

  private select(id: string) {
    if (!this.t?.acting.includes(id)) return;
    this.selected = id;
    this.preview = null;
    void this.refreshPreview();
    this.redraw();
  }

  private async send(cmd: AnyCommand) {
    if (this.sending) return;
    this.sending = true;
    this.hover = null;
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
    const t = this.t;
    this.host.hidden = !t;
    if (!t) return;
    this.ensureSvg();
    this.svg!.style.display = this.look === "map" ? "" : "none";
    this.isoHost!.hidden = this.look !== "iso";
    if (this.look === "iso") this.drawIso(t);
    else this.drawFlat(t);
    this.drawInfo(t);
    this.drawControls();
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
    const p = this.preview;
    const reach = new Map((p?.moves ?? []).map((m) => [key(m.square), m]));
    const targets = new Set((p?.attacks ?? []).map((a) => a.target_id));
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
    let reachable = "";
    if (p && !this.sending) for (const m of p.moves) reachable += rect(m.square, `tg-reach${m.ends_move ? " ends" : ""}${m.hazards.length ? " hazard" : ""}`);
    let walls = t.walls.map((wk) => parseEdge(wk)).filter((e) => !!e).map((e) => edge(e.square, e.side, "tg-wall")).join("");
    for (const d of t.doors) for (const s of d.squares) for (const side of d.sides) walls += edge(s, side, `tg-door${d.open ? " open" : ""}`);
    walls += t.exits.map((xk) => parseEdge(xk)).filter((e) => !!e).map((e) => edge(e.square, e.side, "tg-exit")).join("");

    // The path the hovered square would take, with its cost.
    let path = "";
    const me = t.combatants.find((c) => c.id === this.selected);
    if (p && me && this.hover && reach.has(key(this.hover))) {
      const route = pathTo(p, me.square, this.hover);
      if (route) {
        path = `<polyline class="tg-path" points="${route.map((s) => `${(s[0] + 0.5) * S},${(s[1] + 0.5) * S}`).join(" ")}"/>`;
        path += `<text class="tg-cost" x="${(this.hover[0] + 0.5) * S}" y="${(this.hover[1] + 0.5) * S + 5}">${reach.get(key(this.hover))!.cost}</text>`;
      }
    }

    const bodies = t.bodies.map((bd) => `<g class="tg-body" transform="translate(${(bd.square[0] + 0.5) * S} ${(bd.square[1] + 0.5) * S})">${this.monsterArt(bd.group_id, 26)}<title>${esc(`The body of ${names.get(bd.id) ?? "a foe"}`)}</title></g>`).join("");
    const tokens = t.combatants.map((c) => this.token(c, t, targets.has(c.id))).join("");
    svg.innerHTML = `<g>${floor}${reachable}</g><g>${walls}</g><g>${path}</g><g>${bodies}</g><g>${tokens}</g>`;
  }

  /** The battlefield in isometric view: the level's wallset, lit by the party's torches. */
  private drawIso(t: TacticalView) {
    const iso = this.iso!;
    const { wallset, lit } = this.ground();
    iso.setWallset(wallset);
    const party = t.combatants.filter((c) => c.side === "party" && c.able).map((c) => c.square);
    const light = (s: Square | readonly [number, number]) => {
      if (lit || !party.length) return 1;
      const d = Math.min(...party.map((p) => Math.max(Math.abs(p[0] - s[0]), Math.abs(p[1] - s[1]))));
      return Math.max(0.32, torchLight(d / 2));
    };
    iso.setField(fieldFromTactical(t), { light });
    // Each battle opens with the whole field in view; after that the camera is the player's.
    if (!this.fitted) {
      this.fitted = "yes";
      iso.fit(1.5);
    }
    const p = this.sending ? null : this.preview;
    const marks: IsoMark[] = (p?.moves ?? []).map((m) => ({ square: m.square, cls: m.hazards.length ? "hazard" : m.ends_move ? "ends" : "reach" }));
    const targets = new Set((p?.attacks ?? []).map((a) => a.target_id));
    for (const c of t.combatants) if (targets.has(c.id)) marks.push({ square: c.square, cls: "target" });
    let path: Square[] | null = null;
    let label: { square: Square; text: string } | null = null;
    const me = t.combatants.find((c) => c.id === this.selected);
    if (this.hover) {
      const move = p?.moves.find((m) => sameSquare(m.square, this.hover!));
      if (move && me) {
        path = pathTo(p!, me.square, this.hover);
        label = { square: this.hover, text: String(move.cost) };
      }
      marks.push({ square: this.hover, cls: "hover" });
    }
    const tokens: IsoToken[] = t.bodies.map((bd) => ({ id: bd.id, square: bd.square, cls: "body", markup: `<g class="iso-body">${this.monsterArt(bd.group_id, 30).replace("<svg ", '<svg transform="scale(1 .5)" ')}</g>` }));
    for (const c of t.combatants) tokens.push({ id: c.id, square: c.square, cls: this.tokenClass(c, t, targets.has(c.id)), markup: this.standee(c) });
    iso.setDynamic(tokens, marks, path, label);
  }

  /** A figure for T2: a round portrait on a stand, with its shadow, the way it faces, and its hit points. */
  private standee(c: TacticalCombatantView) {
    const m = this.game.view!.party.find((x) => x.id === c.id);
    const size = 40;
    const art = m ? iconSvg(lookFor(m.name), m.class_id, size) : this.monsterArt(c.group_id, size);
    const [fx, fy] = FACE[c.facing] ?? [0, -1];
    const [rx, ry] = rotVec(fx, fy, this.iso?.turn ?? 0);
    const [px, py] = project(rx, ry);
    const len = Math.hypot(px, py) || 1;
    const [ux, uy] = [px / len, py / len];
    const tip = `${(ux * 26).toFixed(1)},${(uy * 13).toFixed(1)}`;
    const wing = (sgn: number) => `${(ux * 15 - uy * 9 * sgn).toFixed(1)},${(uy * 7.5 + ux * 4.5 * sgn).toFixed(1)}`;
    const hp = m && m.max_hp ? `<rect class="tg-hpbg" x="-18" y="-58" width="36" height="4" rx="2"/><rect class="tg-hp${m.current_hp / m.max_hp < 0.34 ? " low" : ""}" x="-18" y="-58" width="${Math.max(0, (36 * m.current_hp) / m.max_hp).toFixed(1)}" height="4" rx="2"/>` : "";
    return `<ellipse class="iso-shadow" rx="17" ry="8.5"/><polygon class="tg-facing" points="${tip} ${wing(1)} ${wing(-1)}"/>
      <path class="iso-stand" d="M-3 0 L-3 -14 L3 -14 L3 0 Z"/>
      <g transform="translate(0 -34)"><circle class="tg-ring" r="21"/>${art.replace("<svg ", `<svg x="${-size / 2}" y="${-size / 2}" `)}</g>${hp}<title>${esc(this.game.names.get(c.id) ?? c.id)}</title>`;
  }

  private tokenClass(c: TacticalCombatantView, t: TacticalView, targeted: boolean) {
    return ["tg-tok", c.side, c.able ? "" : "down", c.turn_over ? "spent" : "", t.acting.includes(c.id) ? "acting" : "", c.id === this.selected ? "selected" : "", targeted ? "target" : ""].filter(Boolean).join(" ");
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
    svg.addEventListener("pointermove", (e) => {
      const s = this.squareAt(e);
      if (s && this.hover && sameSquare(s, this.hover)) return;
      this.hover = s;
      this.draw();
    });
    svg.addEventListener("pointerleave", () => {
      this.hover = null;
      this.draw();
    });
    svg.addEventListener("click", (e) => void this.click(this.squareAt(e)));
    // The isometric view, with the same hover and click; a click on a figure means its square.
    const isoHost = h("div", { class: "tg-iso" });
    const iso = new IsoView(isoHost);
    const pick = (e: MouseEvent): Square | null => {
      const id = (e.target as Element | null)?.closest?.("[data-id]")?.getAttribute("data-id");
      const c = id ? this.t?.combatants.find((x) => x.id === id) : null;
      const s = c ? c.square : iso.squareAt(e.clientX, e.clientY);
      return s ? [s[0], s[1]] : null;
    };
    iso.svg.addEventListener("pointermove", (e) => {
      const s = pick(e);
      if ((s && this.hover && sameSquare(s, this.hover)) || (!s && !this.hover)) return;
      this.hover = s;
      this.draw();
    });
    iso.svg.addEventListener("pointerleave", () => {
      this.hover = null;
      this.draw();
    });
    iso.svg.addEventListener("click", (e) => {
      if (!iso.dragged) void this.click(pick(e));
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
    const art = m ? iconSvg(lookFor(m.name), m.class_id, size).replace("<svg ", `<svg x="${-size / 2}" y="${-size / 2}" `) : this.monsterArt(c.group_id, size);
    const cls = ["tg-tok", c.side, c.able ? "" : "down", c.turn_over ? "spent" : "", t.acting.includes(c.id) ? "acting" : "", c.id === this.selected ? "selected" : "", targeted ? "target" : ""].filter(Boolean).join(" ");
    const hp = m && m.max_hp ? `<rect class="tg-hpbg" x="${-S / 2 + 4}" y="${S / 2 - 5}" width="${S - 8}" height="3"/><rect class="tg-hp${m.current_hp / m.max_hp < 0.34 ? " low" : ""}" x="${-S / 2 + 4}" y="${S / 2 - 5}" width="${Math.max(0, ((S - 8) * m.current_hp) / m.max_hp)}" height="3"/>` : "";
    const name = this.game.names.get(c.id) ?? c.id;
    return `<g class="${cls}" transform="translate(${cx} ${cy})">
      <g transform="rotate(${FACING[c.facing] ?? 0})"><path class="tg-facing" d="M-6 ${-S / 2 + 3} L0 ${-S / 2 - 3} L6 ${-S / 2 + 3} Z"/></g>
      <circle class="tg-ring" r="${S / 2 - 2}"/>${art}${hp}<title>${esc(name)}</title></g>`;
  }

  /** The panel over the grid's corner: whose turn, their movement, and why they can't act. */
  private drawInfo(t: TacticalView) {
    const info = this.host.querySelector<HTMLElement>(".tg-info");
    if (!info) return;
    const names = this.game.names;
    if (!t.round_open) {
      info.replaceChildren(h("strong", { textContent: t.round ? `Round ${t.round} is over` : "The battle begins" }), h("span", { textContent: "Begin the next round when the party is ready." }));
      return;
    }
    const id = this.selected;
    const m = this.game.view!.party.find((x) => x.id === id);
    const p = this.preview;
    const lines: (HTMLElement | string)[] = [h("strong", { textContent: `Round ${t.round}${t.phase ? ` · ${t.phase}` : ""}` })];
    if (m) {
      lines.push(h("span", { textContent: `${m.name}: moves left ${t.movement_left[m.id] ?? 0}` }));
      const why = (r: Rejection | null | undefined) => (r ? reason(r, names) : "");
      if (p?.rejection) lines.push(h("span", { class: "bad", textContent: why(p.rejection) }));
      else {
        if (p?.attacks.length) lines.push(h("span", { textContent: `Can strike: ${[...new Set(p.attacks.map((a) => names.get(a.target_id) ?? a.target_id))].join(", ")}` }));
        else if (p?.move_rejection) lines.push(h("span", { class: "dim", textContent: why(p.move_rejection) }));
      }
    } else if (t.side_acting === "monsters") lines.push(h("span", { textContent: "The monsters act…" }));
    info.replaceChildren(...lines);
  }

  // Input -----------------------------------------------------------------------------------------

  private async click(s: Square | null) {
    const t = this.t;
    if (!t || !s || this.sending || this.game.busy) return;
    const who = t.combatants.find((c) => sameSquare(c.square, s));
    // A member whose turn it is: give them the orders.
    if (who && who.side === "party" && t.acting.includes(who.id) && who.id !== this.selected) return this.select(who.id);
    const p = this.preview;
    const id = this.selected;
    if (!p || !id) return;
    if (who && who.side === "monsters") {
      const a = bestAttack(p, who.id);
      if (a) return this.send(attackCommand(id, a));
      return;
    }
    const me = t.combatants.find((c) => c.id === id);
    if (!me) return;
    const route = pathTo(p, me.square, s);
    if (route && route.length > 1) await this.send({ command_type: "move_combatant", character_id: id, path: route } as AnyCommand);
  }

  /** Quick for the selected member: strike, close in, or end the turn, from the preview. */
  private async quick() {
    const t = this.t;
    if (!t || !this.preview) return;
    await this.send(quickCommand(t, this.preview));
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
      const cmd = await quickPartyCommand(this.game.api, sid, v!);
      if (!cmd) break;
      const out = await this.game.send(cmd);
      if (!out?.accepted) break;
    }
  }

  /** The command bar's buttons for the battle. */
  menuItems(): HTMLElement[] {
    const t = this.t;
    if (!t) return [];
    const busy = this.sending;
    const btn = (label: string, hint: string, title: string, fn: () => unknown, cls = "") =>
      h("button", { type: "button", class: cls, title, disabled: busy, onclick: () => void fn() }, label, hint ? h("kbd", { textContent: hint }) : null);
    if (!t.round_open)
      return [
        btn(t.round ? "Next round" : "Fight", "↵", "Roll initiative and begin the round", () => this.send({ command_type: "declare_tactical_round", declarations: [] } as AnyCommand), "primary"),
        btn("Quick round", "R", "Every member fights as Quick would, for a whole round", () => this.quickRound()),
      ];
    const names = this.game.names;
    const members = t.acting.map((id) =>
      h("button", { type: "button", "aria-pressed": String(id === this.selected), disabled: busy, onclick: () => this.select(id) }, names.get(id) ?? id),
    );
    return [
      ...members,
      h("span", { class: "sep" }),
      btn("Quick", "Q", "Strike if a foe is in reach, else close in", () => this.quick()),
      btn("Done", "␣", "End this member's turn", () => this.selected && this.send({ command_type: "end_tactical_turn", character_id: this.selected } as AnyCommand)),
      btn("End turn", "", "End the turn of every member who may still act", () => this.send({ command_type: "end_tactical_turn" } as AnyCommand)),
      btn("Quick round", "R", "Every member fights as Quick would, for the rest of the round", () => this.quickRound()),
    ];
  }

  /** Keys for the battle; true when the key was used. */
  key(e: KeyboardEvent): boolean {
    const t = this.t;
    if (!t || this.sending) return false;
    const k = e.key.toLowerCase();
    if (!t.round_open && k === "enter") return void this.send({ command_type: "declare_tactical_round", declarations: [] } as AnyCommand), true;
    if (k === "r") return void this.quickRound(), true;
    if ((k === "[" || k === "]") && this.look === "iso") return this.iso?.rotate(k === "[" ? -1 : 1), true;
    if (!t.round_open) return false;
    if (k === "q") return void this.quick(), true;
    if (k === " " && this.selected) return void this.send({ command_type: "end_tactical_turn", character_id: this.selected } as AnyCommand), true;
    if (k === "tab" && t.acting.length > 1) {
      const i = t.acting.indexOf(this.selected ?? "");
      this.select(t.acting[(i + (e.shiftKey ? -1 : 1) + t.acting.length) % t.acting.length]!);
      return true;
    }
    return false;
  }
}

function esc(s: string) {
  return s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);
}
