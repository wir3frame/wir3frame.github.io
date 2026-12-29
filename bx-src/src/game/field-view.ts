// A meeting in the open, and the fight at long range that may come of it (WILDERNESS-PLAN W2): the two
// sides seen across the country between them, and the party's orders for each round. When the fight
// closes to 120 feet osrlib moves it to the grid, and the battle screen takes over.
import type { AnyCommand } from "../engine/api";
import type { BattleRoundPreview } from "../engine/bxapi";
import { monsterFigure, pcFigure } from "../art/figures";
import { castFlare, fxFor, projectile } from "../art/fx";
import { esc, f1 } from "../art/paint";
import { drawField, placeAt, theirHull } from "../hex/field";
import { act, h } from "./dom";
import { gearOf } from "./grid";
import { type Choice, type Orders, PLANS, type PlanId, candidates, choices, keyOf, nearestFirst, quickPlan, roundOrders } from "./long-range";
import { lookFor, pcLookOf } from "./looks";
import type { Change, Game } from "./store";
import { firstReason } from "./words";

const NS = "http://www.w3.org/2000/svg";
const SHOWN = 8;
type GameEvent = { event_type: string } & Record<string, unknown>;
const pause = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

export class FieldView {
  private svg = document.createElementNS(NS, "svg");
  private back = layer("lr-back");
  private people = layer("lr-people");
  private air = layer("lr-air");
  private backKey = "";
  private tokens = new Map<string, { el: SVGGElement; drawn: string }>();
  /** Where each creature stood when last drawn, for what flies between them. */
  private spots = new Map<string, { x: number; y: number }>();

  private plan: PlanId = "shoot";
  /** Members with orders of their own, by the key of their choice. */
  private own = new Map<string, string>();
  private preview: BattleRoundPreview | null = null;
  private previewFor = "";
  private refused: Record<string, string> = {};
  private failed: string | null = null;
  private playing = 0;
  private quick = false;
  private sending = false;

  constructor(
    private game: Game,
    private host: HTMLElement,
    private redraw: () => void,
    /** At sea: how whoever is out there came. The engine still has the party in port. */
    private atSea: () => "ship" | "swimmers" | null = () => null,
  ) {
    this.svg.setAttribute("class", "lr");
    this.svg.setAttribute("role", "img");
    this.svg.append(this.back, this.people, this.air);
    host.append(this.svg);
    new ResizeObserver(() => !host.hidden && this.draw()).observe(host);
  }

  reset() {
    this.plan = "shoot";
    this.own.clear();
    this.preview = null;
    this.previewFor = "";
    this.quick = false;
    this.playing = 0;
    this.tokens.clear();
    this.spots.clear();
    this.people.replaceChildren();
  }

  private get v() {
    return this.game.view!;
  }

  /** A fight at long range is on. */
  get fighting() {
    return this.game.view?.mode === "battle";
  }

  /** The last round's shots are still in the air. */
  get busy() {
    return this.playing > 0;
  }

  /** Whether the country is on show: a meeting in the open that hasn't become a chase, or a fight at long range. */
  get shows() {
    const v = this.game.view;
    if (v?.location.kind !== "wilderness") return false;
    return this.busy || v.mode === "battle" || (v.mode === "encounter" && v.encounter?.flight_days == null);
  }

  /** After every change of the game: play what flew, and ask the engine about the new round. */
  update(c: Change) {
    const events = (c.outcome?.events ?? []) as unknown as GameEvent[];
    if (c.viewBefore?.mode === "battle" && this.game.view?.mode !== "tactical") void this.play(events);
    if (c.viewBefore?.mode !== "battle" && this.fighting) {
      this.own.clear();
      this.plan = "shoot";
    }
    if (!this.fighting) this.quick = false;
    else void this.ask();
  }

  // The engine's answers --------------------------------------------------------------------------

  private get roundKey() {
    const e = this.v.encounter;
    return `${this.game.session?.id}:${e?.battle_round}:${e?.groups.map((g) => `${g.id}${g.count}@${g.distance_feet}`).join()}`;
  }

  /** Ask what each member may do, then whether the engine would take the round as it stands. */
  private async ask(): Promise<boolean> {
    const session = this.game.session;
    if (!session || !this.fighting) return false;
    const key = this.roundKey;
    const path = { session_id: session.id };
    try {
      if (this.previewFor !== key || !this.preview) {
        this.preview = null;
        const p = await this.game.api.call("preview_battle_round", { path, body: { declarations: [], candidates: candidates(this.v) } });
        if (key !== this.roundKey || !this.fighting) return false;
        this.preview = p;
        this.previewFor = key;
      }
      const sum = `${this.plan}${[...this.own].join()}`;
      const p = await this.game.api.call("preview_battle_round", { path, body: { declarations: roundOrders(this.plan, this.own, this.v, this.preview), candidates: [] } });
      if (key !== this.roundKey || !this.fighting || sum !== `${this.plan}${[...this.own].join()}`) return false;
      this.refused = Object.fromEntries(Object.entries(p.rejections).flatMap(([id, r]) => (r?.length ? [[id, firstReason(r, this.game.names) ?? "Not allowed."]] : [])));
      this.failed = null;
    } catch (e) {
      this.failed = e instanceof Error ? e.message : String(e);
    }
    this.redraw();
    return !this.failed;
  }

  // Orders ----------------------------------------------------------------------------------------

  private setPlan(plan: PlanId) {
    this.plan = plan;
    this.quick = false;
    if (plan === "withdraw" || plan === "run") this.own.clear();
    void this.ask();
    this.redraw();
  }

  /** Fight the round as ordered. Anyone the engine would refuse holds instead. */
  private async round() {
    if (!this.fighting || this.sending || this.game.busy || !this.preview || this.previewFor !== this.roundKey) return;
    this.sending = true;
    try {
      const orders = roundOrders(this.plan, this.own, this.v, this.preview).map((x): Orders => (this.refused[x.character_id] ? { character_id: x.character_id, action: "hold" } : x));
      const spent = orders.filter((x) => x.action !== "attack" && x.action !== "hold").map((x) => x.character_id);
      const out = await this.game.send({ command_type: "resolve_battle_round", declarations: orders } as AnyCommand);
      // A spell or a readied weapon is ordered once. A shot goes on until the player says otherwise.
      if (out?.accepted) for (const id of spent) this.own.delete(id);
    } finally {
      this.sending = false;
      this.redraw();
    }
  }

  /** Fight on by itself until the grid, the end, a member falls, or the player stops it. */
  private async runQuick() {
    if (this.quick) return;
    this.quick = true;
    this.own.clear();
    let last: number | null = null;
    const up = () => this.game.view?.party.filter((m) => m.current_hp > 0).length ?? 0;
    const began = up();
    const session = this.game.session?.id;
    this.redraw();
    while (this.quick && this.fighting && this.game.session?.id === session && up() === began) {
      this.plan = "shoot";
      if (!(await this.ask())) {
        await pause(30);
        if (this.failed) break;
        continue;
      }
      this.plan = quickPlan(this.v, this.preview, last);
      if (!(await this.ask())) continue;
      last = nearestFirst(this.v)[0]?.distance_feet ?? null;
      const was = this.roundKey;
      await this.round();
      if (this.fighting && this.roundKey === was) break; // refused: the player decides
      while (this.busy) await pause(50);
      await pause(250);
    }
    this.quick = false;
    if (this.fighting) this.redraw();
  }

  /** Nobody falls back or runs from a ship's deck. */
  private get plans() {
    return this.atSea() ? PLANS.filter((p) => p.id !== "withdraw" && p.id !== "run") : PLANS;
  }

  key(e: KeyboardEvent): boolean {
    if (!this.fighting) return false;
    const k = e.key.toLowerCase();
    if (k === "q" || (k === "escape" && this.quick)) {
      if (this.quick) this.quick = false;
      else void this.runQuick();
      return true;
    }
    if (k === "enter" && !(e.target instanceof HTMLButtonElement)) {
      void this.round();
      return true;
    }
    const plan = this.plans.find((p) => p.key === k);
    if (!plan) return false;
    this.setPlan(plan.id);
    return true;
  }

  /** The panel beside the field while the fight is at long range. */
  panel(): HTMLElement[] {
    const v = this.v;
    const enc = v.encounter!;
    const near = nearestFirst(v);
    const ready = this.previewFor === this.roundKey && !!this.preview;
    const orders = ready ? roundOrders(this.plan, this.own, v, this.preview) : [];
    const together = this.plan === "withdraw" || this.plan === "run";
    const plans = this.plans.map((p) =>
      h(
        "button",
        {
          type: "button",
          class: p.id === this.plan ? "small primary" : "small",
          "aria-pressed": String(p.id === this.plan),
          title: `${p.hint} (${p.key.toUpperCase()})`,
          disabled: this.quick,
          onclick: () => this.setPlan(p.id),
        },
        p.name,
      ),
    );
    const row = (id: string) => {
      const m = v.party.find((p) => p.id === id)!;
      const options = choices(m, v, this.preview);
      const mine = orders.find((x) => x.character_id === id);
      const now = mine ? keyOf(mine) : "";
      const listed: Choice[] = mine && !options.some((c) => c.key === now) ? [{ key: now, label: this.plan === "run" ? "Run" : "Fall back", orders: mine, why: null }, ...options] : options;
      const pickOne = h(
        "select",
        {
          class: "small",
          "aria-label": `Orders for ${m.name}`,
          disabled: this.quick || together || !ready,
          onchange: (e: Event) => {
            this.own.set(id, (e.target as HTMLSelectElement).value);
            void this.ask();
            this.redraw();
          },
        },
        ...listed.map((c) => {
          const why = c.why ? firstReason([c.why], this.game.names) : null;
          return h("option", { value: c.key, selected: c.key === now, disabled: !!why, textContent: why ? `${c.label}: ${why.replace(/\.$/, "").toLowerCase()}` : c.label });
        }),
      );
      return h("li", {}, h("span", { textContent: m.name }), pickOne, this.refused[id] ? h("small", { class: "bad", textContent: `${this.refused[id]} Holds instead.` }) : null);
    };
    const idle = v.party.filter((m) => m.current_hp > 0 && !enc.declarers.includes(m.id)).map((m) => m.name);
    const wait = this.failed ?? (ready ? null : "Working out what each can do…");
    return [
      h("h2", { textContent: "At long range" }),
      h("p", { textContent: near.map((g) => `${g.count} ${g.count === 1 ? g.label : g.label_plural}, ${g.distance_feet}′ away${g.fleeing ? ", running" : ""}`).join(". ") + "." }),
      ...(enc.party_free_round ? [h("p", { class: "hx-landmark", textContent: "They're caught off guard: the party has this round to itself." })] : []),
      h("div", { class: "lr-plans", role: "group", "aria-label": "The party's plan" }, ...plans),
      h("p", { class: "hint", textContent: PLANS.find((p) => p.id === this.plan)!.hint }),
      h(
        "div",
        { class: "actions" },
        this.quick ? act("Stop", null, () => ((this.quick = false), this.redraw()), "primary") : act("Fight the round", wait, () => this.round(), "primary"),
        this.quick ? null : act("Quick", wait, () => void this.runQuick(), ""),
      ),
      h("ul", { class: "lr-orders" }, ...enc.declarers.map(row)),
      ...(idle.length ? [h("p", { class: "hint", textContent: `Can't act: ${idle.join(", ")}.` })] : []),
    ];
  }

  // Drawing ---------------------------------------------------------------------------------------

  draw() {
    this.host.hidden = !this.shows;
    if (!this.shows) return;
    const v = this.v;
    const [w, ht] = [this.host.clientWidth, this.host.clientHeight];
    if (!w || !ht) return;
    const at = v.travel?.at;
    // The ground the party believes it's on: a lost party must not read the truth off the scenery.
    const foe = this.atSea();
    const terrain = foe ? "water" : v.travel?.chart.hexes.find((x) => x.at === at)?.terrain ?? "clear";
    const hour = v.hour ?? 12;
    const key = `${foe ? "sea" : terrain}:${hour}:${w}x${ht}`;
    if (key !== this.backKey) {
      this.backKey = key;
      this.svg.setAttribute("viewBox", `0 0 ${w} ${ht}`);
      this.back.innerHTML = drawField(terrain === "water" && !foe ? "clear" : terrain, hour, w, ht);
    }
    const enc = v.encounter;
    if (!enc) return; // the fight is over: the last shots land on the field as it was
    this.svg.setAttribute("aria-label", `${enc.groups.map((g) => `${g.count} ${g.count === 1 ? g.label : g.label_plural}, ${g.distance_feet} feet off`).join("; ")}.`);
    const there = new Set<string>();
    const token = (id: string, markup: string, x: number, y: number, k: number) => {
      there.add(id);
      let t = this.tokens.get(id);
      if (!t) {
        t = { el: layer("lr-token"), drawn: "" };
        this.tokens.set(id, t);
        this.people.append(t.el);
      }
      if (t.drawn !== markup) {
        t.drawn = markup;
        t.el.innerHTML = markup;
      }
      t.el.style.transform = `translate(${f1(x)}px, ${f1(y)}px) scale(${k.toFixed(3)})`;
      t.el.dataset.y = String(y);
    };
    this.spots.clear();
    const groups = enc.groups.filter((g) => !g.fled && g.count > 0);
    groups.forEach((g, gi) => {
      const p = placeAt(g.distance_feet ?? 0, w, ht);
      const y = p.y + (gi - (groups.length - 1) / 2) * p.size * 0.7;
      const k = p.size / 60;
      const n = Math.min(SHOWN, g.count);
      const per = Math.min(4, n);
      const fig = monsterFigure(g.family_id ?? g.label, { mirror: !g.fleeing });
      const alive = g.members.filter((x) => x.status === "alive");
      let body = foe === "ship" ? theirHull(Math.min(4, n) * 30) : "";
      for (let i = n - 1; i >= 0; i--) {
        const [fx, fy] = [((i % per) - (Math.min(per, n - Math.floor(i / per) * per) - 1) / 2) * 30, -Math.floor(i / per) * 14];
        body += `<g transform="translate(${f1(fx)} ${fy})"><ellipse rx="15" ry="4" fill="#000" opacity=".3"/>${fig.markup}</g>`;
      }
      alive.forEach((x, i) => this.spots.set(x.id, { x: p.x + ((i % per) - (per - 1) / 2) * 30 * k, y: y - 26 * k }));
      this.spots.set(g.id, { x: p.x, y: y - 26 * k });
      token(g.id, body, p.x, y, k);
      // The name keeps its size however far off they are.
      const text = `${g.count} ${g.count === 1 ? g.label : g.label_plural} · ${g.distance_feet}′`;
      const wide = text.length * 7 + 18;
      const lx = Math.min(w - wide / 2 - 6, Math.max(wide / 2 + 6, p.x));
      token(
        `${g.id}:name`,
        `<rect x="${f1(-wide / 2)}" y="-22" width="${f1(wide)}" height="20" rx="4"/><text y="-7.5">${esc(text)}</text>`,
        lx,
        y - (fig.height + 14 * Math.floor((n - 1) / per)) * k - 6,
        1,
      );
    });
    const ranks = enc.ranks.length ? enc.ranks : [v.party.filter((m) => m.current_hp > 0).map((m) => m.id)];
    ranks.forEach((row, r) =>
      row.forEach((id, i) => {
        const m = v.party.find((p) => p.id === id);
        if (!m) return;
        const p = placeAt(Math.max(0, enc.advance_feet[id] ?? 0), w, ht);
        const k = p.size / 60;
        const x = p.x - (r * 30 - i * 13 - 4) * k * 0.95;
        const y = p.y + (i * 11 - r * 4) * k;
        const fig = pcFigure(pcLookOf(lookFor(m.name), m.class_id), gearOf(m, v.item_names), {});
        this.spots.set(id, { x, y: y - 28 * k });
        token(id, `<ellipse rx="15" ry="4" fill="#000" opacity=".3"/>${fig.markup}`, x, y, k * 0.82);
      }),
    );
    for (const [id, t] of this.tokens)
      if (!there.has(id)) {
        t.el.remove();
        this.tokens.delete(id);
      }
    // Nearer things stand in front, and names over everyone.
    const order = [...this.tokens].sort(([a, x], [b, y]) => Number(a.endsWith(":name")) - Number(b.endsWith(":name")) || Number(x.el.dataset.y) - Number(y.el.dataset.y)).map(([, t]) => t.el);
    if (order.some((el, i) => this.people.children[i] !== el)) this.people.append(...order);
  }

  /** What flew in the round just fought: arrows, spells, and what they did. */
  private async play(events: GameEvent[]) {
    const spots = new Map(this.spots);
    const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
    const shots: (() => void)[] = [];
    const say = (id: string, text: string, cls: string) => {
      const p = spots.get(id);
      if (!p) return;
      const el = layer(`lr-say ${cls}`);
      el.innerHTML = `<text x="${f1(p.x)}" y="${f1(p.y - 14)}">${esc(text)}</text>`;
      this.air.append(el);
      setTimeout(() => el.remove(), 1100);
    };
    const fly = (from: string, to: string, markup: string, turned: boolean) => {
      const [a, b] = [spots.get(from), spots.get(to)];
      if (!a || !b || still) return;
      const el = layer("lr-shot");
      el.innerHTML = markup;
      this.air.append(el);
      const lift = Math.min(90, Math.abs(b.x - a.x) * 0.22);
      const steps = Array.from({ length: 13 }, (_, i) => {
        const t = i / 12;
        const deg = turned ? (Math.atan2(b.y - a.y - Math.cos(t * Math.PI) * Math.PI * lift, b.x - a.x) * 180) / Math.PI : 0;
        return { transform: `translate(${f1(a.x + (b.x - a.x) * t)}px, ${f1(a.y + (b.y - a.y) * t - Math.sin(t * Math.PI) * lift)}px) rotate(${f1(deg)}deg)` };
      });
      el.animate(steps, { duration: 420, fill: "forwards" });
      setTimeout(() => el.remove(), 430);
    };
    for (const e of events) {
      if (e.event_type === "attack_rolled" && e.missile) {
        const [a, d] = [String(e.attacker_id), String(e.defender_id)];
        const hit = e.total == null || (e.required != null && Number(e.total) >= Number(e.required));
        shots.push(() => {
          fly(a, d, `<path d="M-11 0H9" stroke="#f3e6c4" stroke-width="2.2" stroke-linecap="round"/><path d="M12 0l-6 -3v6Z" fill="#dfe6ea"/>`, true);
          if (!hit) setTimeout(() => say(d, "miss", "miss"), 400);
        });
      } else if (e.event_type === "spell_cast") {
        const fx = fxFor(String(e.spell_id));
        const to = (e.target_ids as string[]) ?? [];
        shots.push(() => {
          const from = String(e.caster_id);
          const p = spots.get(from);
          if (p && !still) {
            const el = layer("lr-flare");
            el.innerHTML = `<g transform="translate(${f1(p.x)} ${f1(p.y)})">${castFlare(fx)}</g>`;
            this.air.append(el);
            setTimeout(() => el.remove(), 500);
          }
          for (const id of new Set(to)) if (id !== from) fly(from, id, projectile(fx), false);
        });
      } else if (e.event_type === "damage_dealt") {
        const last = shots.at(-1);
        const show = () => setTimeout(() => say(String(e.target_id), `−${String(e.amount)}`, "dmg"), 400);
        if (last) shots[shots.length - 1] = () => (last(), void show());
        else shots.push(() => void show());
      }
    }
    if (!shots.length) return;
    this.playing++;
    this.redraw();
    const gap = this.quick ? 60 : Math.min(160, 1200 / shots.length);
    for (const s of shots) {
      s();
      await pause(gap);
    }
    await pause(this.quick ? 450 : 900);
    this.playing = Math.max(0, this.playing - 1);
    this.redraw();
  }
}

function layer(cls: string): SVGGElement {
  const el = document.createElementNS(NS, "g");
  el.setAttribute("class", cls);
  return el;
}
