// The tactical battle screen, T1 of TACTICAL-PLAN.md: a plain top-down grid drawn from the view alone
// (so a game saved mid-round draws the same), with Move, Attack, Quick and Done for the member whose turn
// it is. Every choice comes from bxapi's turn preview: the squares a member can reach, the foes they can
// strike. The isometric renderer (T2), figures (T3) and the full Gold Box command bar (T4) come later.
import { monsterIcon } from "../art/monsters";
import type { AnyCommand, Rejection, TacticalCombatantView, TacticalTurnPreview, TacticalView } from "../engine/api";
import { h } from "./dom";
import { iconSvg, lookFor } from "./looks";
import type { Change, Game } from "./store";
import { type Square, bestAttack, attackCommand, bounds, fieldSquares, key, parseEdge, pathTo, quickCommand, quickPartyCommand, sameSquare, tacticalOf, turnPreview } from "./tactical";
import { reason } from "./words";

const S = 40; // one 5-foot square, in SVG units
const NS = "http://www.w3.org/2000/svg";
const FACING: Record<string, number> = { north: 0, northeast: 45, east: 90, southeast: 135, south: 180, southwest: 225, west: 270, northwest: 315 };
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

  constructor(
    private game: Game,
    private host: HTMLElement,
    private redraw: () => void,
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
    this.drawInfo(t);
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
    this.host.replaceChildren(svg, h("div", { class: "tg-info" }));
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
