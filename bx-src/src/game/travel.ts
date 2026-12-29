// Out on the hex map (WILDERNESS-PLAN W1): the map itself, the panel beside it, and marching. The party
// marches one hex at a time, or along a planned way that stops at anything new. Everything shown comes
// from the player's view: when the party is lost, the marker stands where it thinks it is.
import type { AnyCommand } from "../engine/api";
import type { HexDirection, HexView, MoveView, PlayerView, TravelView } from "../engine/bxapi";
import { type HeardLand, type Plan, TERRAIN_NAME, type Trail, hexPath, hours } from "../hex/draw";
import { directionTo, leaveCost, route } from "../hex/geometry";
import { HexMap } from "../hex/map-view";
import type { WorldDressing } from "../module/sidecar";
import { act, h } from "./dom";
import type { Sea } from "./sailing";
import type { Change, Game } from "./store";
import { firstReason } from "./words";

/** The six ways on the keyboard, laid out as they lie: Q W E above, A S D below. */
const KEYS: Record<string, HexDirection> = { q: "northwest", w: "north", e: "northeast", a: "southwest", s: "south", d: "southeast", arrowup: "north", arrowdown: "south" };
const KEY_OF = Object.fromEntries(
  Object.entries(KEYS)
    .filter(([k]) => k.length === 1)
    .map(([k, d]) => [d, k.toUpperCase()]),
) as Record<HexDirection, string>;
const ARROW: Record<HexDirection, string> = { north: "↑", northeast: "↗", southeast: "↘", south: "↓", southwest: "↙", northwest: "↖" };
const DAY = 8 * 360;

export interface TravelHost {
  dress(): WorldDressing | undefined;
  /** The lands the party has heard of, and how dangerous each is to it now. */
  lands(): HeardLand[];
  /** Whether a module's event has the floor. */
  talking(): boolean;
  /** Wait for what the last command set off: resolves when events are done, or a page needs an answer. */
  settled(): Promise<void>;
  goHome(): Promise<unknown>;
  enter(dungeon_id: string): Promise<unknown>;
  redraw(): void;
  /** The sea, and the party's ship on it. */
  sea: Sea;
}

/** A chase in the open: osrlib rolls a day of it at a time, and this remembers the days for the telling. */
interface Chase extends Trail {
  days: string[];
  over: string | null;
}

export class TravelScreen {
  private map: HexMap;
  private tip = h("div", { class: "hx-tip", hidden: true });
  private plan: Plan | null = null;
  private forced = false;
  private marching = false;
  private stop = false;
  private chase: Chase | null = null;

  constructor(
    private game: Game,
    private el: HTMLElement,
    private host: TravelHost,
  ) {
    this.map = new HexMap(el, { pick: (at) => this.pick(at), hover: (at) => this.describe(at) });
    const tool = (text: string, label: string, run: () => void) => h("button", { type: "button", class: "small", textContent: text, "aria-label": label, title: label, onclick: run });
    el.append(
      h(
        "div",
        { class: "hx-tools" },
        tool("+", "Zoom in", () => this.map.zoom(1.3)),
        tool("−", "Zoom out", () => this.map.zoom(1 / 1.3)),
        tool("◎", "Centre on the party", () => this.map.centreOn()),
      ),
      this.tip,
    );
  }

  /** A game was opened: nothing carries over from the last. */
  reset() {
    this.plan = null;
    this.forced = false;
    this.stop = true;
    this.chase = null;
    this.map.reset();
  }

  get travel(): TravelView | null {
    const t = this.game.view?.travel ?? null;
    return (t && this.host.sea.voyage?.travel(t)) ?? t;
  }

  /** Whether the party is outdoors on the map, on the march or meeting someone. */
  get active() {
    return this.game.view?.location.kind === "wilderness" && !!this.travel;
  }

  /** Whether the map is on show: on the march, or on the run. A meeting or a fight has its own picture. */
  get shows() {
    const v = this.game.view;
    return this.active && v!.mode !== "tactical" && v!.mode !== "battle" && !(v!.mode === "encounter" && v!.encounter?.flight_days == null);
  }

  /** After every change: follow a chase, day by day. */
  update(c: Change) {
    const t = this.travel;
    if (!t || !c.outcome?.accepted) return;
    const before = c.viewBefore?.travel?.at;
    if (this.plan && this.plan.path[0] && !directionTo(t.at, this.plan.path[0], t.chart.width, t.chart.height)) this.plan = null;
    // A chase that's over stays on the map until the party does something else.
    if (this.chase?.over && ["travel", "rest", "enter_town", "enter_dungeon"].includes(c.cmd?.command_type ?? "")) this.chase = null;
    for (const e of c.outcome.events) {
      if (e.event_type === "flight") {
        const foe = this.game.view?.encounter?.groups[0] ?? c.viewBefore?.encounter?.groups[0];
        if (!this.chase || e.day === 1) this.chase = { path: [before ?? t.at], days: [], foe: null, caught: false, over: null };
        const last = this.chase.path.at(-1)!;
        // Finding its bearings on the way puts the whole trail in doubt: start it again from here.
        if (t.at !== last) this.chase.path = directionTo(last, t.at, t.chart.width, t.chart.height) ? [...this.chase.path, t.at] : [t.at];
        this.chase.foe = foe?.family_id ?? foe?.label ?? "goblin";
        this.chase.caught = e.code === "encounter.flight.caught";
        const ran = e.direction ? `ran ${e.direction}` : "had nowhere to run";
        const how = this.chase.caught ? "and was caught" : e.code === "encounter.flight.sheltered" ? "and reached safety" : "with them still behind";
        this.chase.days.push(`Day ${e.day}: the party ${ran}, ${how}.`);
      }
      if (e.event_type === "encounter_ended" && this.chase) {
        const town = t.town_id ? t.chart.hexes.find((x) => x.town_id === t.town_id)?.town_name : "";
        const n = this.chase.days.length;
        const after = `after ${n} ${n === 1 ? "day" : "days"}`;
        this.chase.foe = null;
        this.chase.over = e.outcome === "escaped" && town ? `The gates of ${town} end the chase ${after}.` : e.outcome === "evaded" || e.outcome === "escaped" ? `The party shook them off ${after}.` : `The chase is over ${after}.`;
      }
    }
  }

  /** The days of the chase so far, for the panel beside the map. */
  chaseLines(): HTMLElement[] {
    const c = this.chase;
    if (!c) return [];
    return [h("ol", { class: "hx-chase" }, ...c.days.map((d) => h("li", { textContent: d }))), ...(c.over ? [h("p", { class: "hx-landmark", textContent: c.over })] : [])];
  }

  draw() {
    const t = this.travel;
    this.el.hidden = !this.shows;
    if (!this.shows || !t) return;
    if (!t.day.can_force) this.forced = false;
    const traveling = this.game.view!.mode === "traveling";
    this.map.draw({ travel: t, traveling, hour: this.game.view!.hour, plan: this.plan, forced: this.forced, dress: this.host.dress(), lands: this.host.lands(), trail: this.chase, ship: this.ship() });
  }

  /** Where the map shows the party's ship: where those aboard believe it is, or where they left it. */
  private ship() {
    const s = this.host.sea.voyage?.state;
    if (s?.aboard) return { at: s.reckoned, aboard: true };
    return s?.ship ? { at: s.ship.at, aboard: false } : null;
  }

  // Marching ------------------------------------------------------------------------------------

  /** The player pointed at a hex: go there if it's the next one, else plan the way and wait for a yes. */
  private pick(at: string) {
    const t = this.travel;
    if (!t || this.game.view?.mode !== "traveling" || this.host.talking()) return;
    const { sea } = this.host;
    if (sea.aboard && sea.voyage!.state.passage) return;
    if (this.marching) {
      this.stop = true;
      return;
    }
    if (at === t.at || at === this.plan?.path.at(-1)) {
      const go = at !== t.at;
      if (go) return void this.march();
      this.plan = null;
      return this.host.redraw();
    }
    const move = t.moves.find((m) => m.to === at);
    if (move) return void this.step(move.direction);
    const way = sea.aboard ? sea.voyage!.courseTo(at) : route(t.chart, t.at, at)?.path;
    this.plan = way?.length ? { path: way } : null;
    if (!way) this.game.say(sea.aboard ? "There's no way there by water that anyone aboard knows of." : "The party knows no way there over dry land.", "bad");
    this.host.redraw();
  }

  /** One hex, this way. */
  async step(direction: HexDirection) {
    if (this.marching || this.game.busy || this.host.talking() || !this.game.can("travel")) return;
    this.plan = null;
    if (this.host.sea.aboard) return void (await this.host.sea.sail(direction));
    await this.game.send({ command_type: "travel", direction, forced: this.forced } as AnyCommand);
  }

  /** Follow the plan until it's done, the day is, or something happens. */
  private async march() {
    if (this.marching || !this.plan) return;
    this.marching = true;
    this.stop = false;
    this.host.redraw();
    const session = this.game.session?.id;
    try {
      while (this.plan?.path.length && !this.stop) {
        const t = this.travel!;
        const next = this.plan.path[0]!;
        const direction = directionTo(t.at, next, t.chart.width, t.chart.height);
        if (!direction) {
          this.plan = null;
          break;
        }
        const seen = known(t);
        const { sea } = this.host;
        const out = sea.aboard ? { accepted: await sea.sail(direction) } : await this.game.send({ command_type: "travel", direction, forced: this.forced } as AnyCommand);
        if (this.game.session?.id !== session) return;
        const now = this.travel;
        if (!out?.accepted || !now) break;
        if (now.at === next) this.plan?.path.shift();
        // Anywhere but there: the march fell short, or the party found out where it really is.
        else if (now.at !== t.at) this.plan = null;
        await this.host.settled();
        if (this.game.session?.id !== session) return;
        const more = this.travel;
        const fell_short = now.at === t.at;
        if (fell_short || this.host.talking() || this.game.view?.mode !== "traveling" || !more || known(more).some((x) => !seen.includes(x))) break;
        if (this.plan && !this.plan.path.length) this.plan = null;
        await new Promise((r) => setTimeout(r, 220)); // long enough to watch the marker go
      }
      if (this.plan && !this.plan.path.length) this.plan = null;
    } finally {
      this.marching = false;
      this.host.redraw();
    }
  }

  key(e: KeyboardEvent): boolean {
    if (!this.active || this.game.view?.mode !== "traveling") return false;
    const k = e.key.toLowerCase();
    if (k === "escape" && (this.marching || this.plan)) {
      if (this.marching) this.stop = true;
      else this.plan = null;
      this.host.redraw();
      return true;
    }
    const d = KEYS[k];
    if (d) void this.step(d);
    else if (k === "+" || k === "=") this.map.zoom(1.3);
    else if (k === "-") this.map.zoom(1 / 1.3);
    else return false;
    return true;
  }

  // Words ---------------------------------------------------------------------------------------

  private hex(at: string): HexView | undefined {
    return this.travel?.chart.hexes.find((x) => x.at === at);
  }

  private describe(at: string | null) {
    const t = this.travel;
    this.map.point(at && hexPath(at, 2));
    this.tip.hidden = !at || !t;
    if (!at || !t) return;
    const x = this.hex(at);
    const move = this.game.view?.mode === "traveling" ? t.moves.find((m) => m.to === at) : undefined;
    const name = [x?.town_name, ...t.chart.sites.filter((s) => s.at === at).map((s) => s.name), x?.name].filter(Boolean).join(" · ");
    const time = move?.open && move.rounds !== null ? `${hours(move.rounds)} away${move.follows ? ` by ${move.follows}` : ""}` : "";
    this.tip.replaceChildren(
      h("strong", { textContent: name || (x ? TERRAIN_NAME[x.terrain] : "Not on the chart") }),
      [name && x ? TERRAIN_NAME[x.terrain] : "", at === t.at ? "the party is here" : time]
        .filter(Boolean)
        .map((s) => ` · ${s}`)
        .join(""),
    );
  }

  /** About how long the plan will take: the engine's own time for the first hex, and the rest in proportion. */
  private planTime(path: string[]): string {
    const t = this.travel!;
    if (this.host.sea.aboard) return this.host.sea.time(path);
    const first = t.moves.find((m) => m.to === path[0]);
    const here = this.hex(t.at);
    if (!first?.rounds || !here) return "";
    const cost = leaveCost(here, first.direction) * (1 - t.crossed_percent / 100);
    let total = 0;
    path.slice(0, -1).forEach((at, i) => {
      const x = this.hex(at);
      const d = directionTo(at, path[i + 1]!, t.chart.width, t.chart.height);
      if (x && d) total += leaveCost(x, d);
    });
    return `about ${Math.max(1, Math.round((first.rounds * (1 + total / cost)) / 360))} hours' march`;
  }

  /** The panel beside the map. */
  panel(actions: HTMLElement[]): HTMLElement[] {
    const v = this.game.view!;
    const t = this.travel!;
    if (this.host.sea.aboard) return this.host.sea.panel(actions, this.plan && this.planned(this.plan), () => this.rose(t));
    const x = this.hex(t.at);
    const names = this.game.names;
    const send = (cmd: AnyCommand) => () => void this.game.send(cmd);
    const out: (HTMLElement | null)[] = [];
    const ways = x?.routes.map((r) => r.name).filter(Boolean) ?? [];
    const terrain = x ? TERRAIN_NAME[x.terrain] : "The wilds";
    out.push(h("h2", { textContent: x?.town_name || x?.name || terrain }));
    out.push(h("p", { class: "dim", textContent: [x?.town_name || x?.name ? terrain : "", ...new Set(ways)].filter(Boolean).join(" · ") }));
    if (x?.description) out.push(h("p", { class: "read", textContent: x.description }));
    for (const l of t.landmarks) if (l.directions.length) out.push(h("p", { class: "hx-landmark", textContent: `In sight: ${l.name}, to the ${l.directions.join(" and ")}.` }));

    if (this.chase) out.push(...this.chaseLines());
    const pile = v.piles.pile;
    if (pile) {
      const things = pile.contents.map((c) => (c.quantity > 1 ? `${c.quantity} ${v.item_names_plural[c.item_id] ?? c.item_id}` : (v.item_names[c.item_id] ?? v.valuable_names[c.item_id] ?? c.item_id)));
      if (Object.values(pile.coins).some((n) => n)) things.push(pile.coins_gp_value ? `coins worth ${pile.coins_gp_value} gp` : "a few small coins");
      out.push(h("div", { class: "hx-planned" }, h("p", { textContent: `On the ground: ${things.join(", ") || "odds and ends"}.` }), act("Take it all", this.game.can("take_treasure") ? null : "Not now.", send({ command_type: "take_treasure", feature_id: "pile" } as AnyCommand), "")));
    }

    const doors: HTMLElement[] = [];
    if (t.town_id) doors.push(act(`Enter ${x?.town_name || "the town"}`, firstReason(t.enter_town_rejections, names), () => this.host.goHome(), "primary"));
    for (const e of t.entrances) doors.push(act(`Enter ${e.name}`, firstReason(e.rejections, names), () => this.host.enter(e.dungeon_id), "primary"));
    const quay = this.host.sea.boarding();
    if (quay) doors.push(quay);
    if (doors.length || actions.length) out.push(h("div", { class: "actions" }, ...doors, ...actions));

    out.push(this.plan ? this.planned(this.plan) : this.rose(t));

    const left = this.forced ? t.day.forced_rounds_left : t.day.rounds_left;
    const long = this.forced ? 12 * 360 : DAY;
    out.push(
      h(
        "div",
        { class: "hx-day" },
        h("div", { class: "hpbar" }, h("i", { style: `width:${Math.round((100 * left) / long)}%` })),
        h("span", { textContent: left ? `${hours(left)} of today's march left` : "The day's march is done" }),
        t.day.can_force || this.forced
          ? h(
              "label",
              { title: "March up to twelve hours today. The party must then rest a full day, and fights at -1 until it does." },
              h("input", { type: "checkbox", checked: this.forced, onchange: (e: Event) => ((this.forced = (e.target as HTMLInputElement).checked), this.host.redraw()) }),
              " Forced march",
            )
          : null,
      ),
    );
    if (t.day.rest_owed) out.push(h("p", { class: "bad", textContent: "The party is worn out: -1 to attacks and damage until it rests a full day." }));
    const food = hungry(v);
    if (food) out.push(h("p", { class: "bad", textContent: food }));
    const why = firstReason(t.rest_rejections, names);
    const night = v.rests.find((r) => r.kind === "night");
    out.push(
      h(
        "div",
        { class: "actions" },
        act(`Camp for the night${night ? ` (${Math.round(night.rounds / 360)} h)` : ""}`, why, send({ command_type: "rest", kind: "night" } as AnyCommand), left ? "" : "primary"),
        act("Rest a full day", why, send({ command_type: "rest", kind: "day" } as AnyCommand), t.day.rest_owed ? "primary" : ""),
      ),
    );
    const lands = this.host.lands();
    if (lands.length)
      out.push(
        h(
          "details",
          { class: "hx-heard" },
          h("summary", { textContent: "Lands you've heard of" }),
          h("p", { class: "hint", textContent: "How dangerous each would be to the party as it is now." }),
          h("ul", {}, ...lands.map((l) => h("li", {}, `${l.name}: `, h("span", { class: `danger-word ${l.danger}`, textContent: l.danger })))),
        ),
      );
    return out.filter((e): e is HTMLElement => !!e);
  }

  /** The way laid out on the map, waiting for a yes. */
  private planned(plan: Plan): HTMLElement {
    const t = this.travel!;
    const aboard = this.host.sea.aboard;
    const n = plan.path.length;
    const goal = plan.path.at(-1)!;
    const g = this.hex(goal);
    const name = g?.town_name || t.chart.sites.find((s) => s.at === goal)?.name || g?.name;
    return h(
      "div",
      { class: "hx-planned" },
      h("p", { textContent: `The way${name ? ` to ${name}` : ""}: ${n} ${n === 1 ? "hex" : "hexes"}, ${this.planTime(plan.path)}.` }),
      h(
        "div",
        { class: "actions" },
        this.marching ? act(aboard ? "Heave to" : "Halt", null, () => void (this.stop = true), "") : act(aboard ? "Sail" : "March", this.blocked(plan.path[0]!), () => this.march(), "primary"),
        this.marching ? null : act("Forget it", null, () => ((this.plan = null), this.host.redraw()), ""),
      ),
    );
  }

  private blocked(at: string, m = this.travel?.moves.find((x) => x.to === at)): string | null {
    if (m && this.host.sea.aboard) return this.host.sea.why(m);
    return m ? firstReason(this.forced ? m.forced_rejections : m.rejections, this.game.names) : null;
  }

  /** The six ways as buttons, for touch and for anyone who can't see the map. */
  private rose(t: TravelView): HTMLElement {
    const one = (m: MoveView) => {
      const x = m.to ? this.hex(m.to) : undefined;
      const aboard = this.host.sea.aboard;
      const why = this.blocked(m.to ?? "", m);
      const time = m.rounds === null ? "" : hours(m.rounds);
      const what = x ? x.town_name || x.name || TERRAIN_NAME[x.terrain] : m.to ? "unknown" : "";
      return h(
        "button",
        {
          type: "button",
          class: `small hx-${m.direction}`,
          disabled: !!why,
          title: why ?? `${what}${m.follows ? `, by ${m.follows}` : ""} (${KEY_OF[m.direction]})`,
          "aria-label": `${aboard ? "Sail" : "March"} ${m.direction}: ${why ?? [what, time].filter(Boolean).join(", ")}`,
          onclick: () => void this.step(m.direction),
        },
        h("span", { textContent: ARROW[m.direction] }),
        h("kbd", { textContent: KEY_OF[m.direction] }),
        h("small", { textContent: m.open ? time || "now" : "—" }),
      );
    };
    return h("div", { class: "hx-rose", role: "group", "aria-label": this.host.sea.aboard ? "Sail" : "March" }, ...t.moves.map(one));
  }
}

/** A warning when food or water is short: every day on the map, each traveller eats and drinks. */
export function hungry(v: PlayerView): string | null {
  const s = v.supplies;
  if (!s) return null;
  const none = [s.food_days ? "" : "food", s.water_short_ids.length ? "water" : ""].filter(Boolean);
  if (none.length) return `The party is carrying no ${none.join(" or ")}.`;
  return s.food_days === 1 ? "The party has food for one more day." : null;
}

/** What the party knows of that's worth stopping for: places, towns, ways in and landmarks in sight. */
function known(t: TravelView): string[] {
  return [
    ...t.chart.sites.map((s) => `site:${s.dungeon_id}`),
    ...t.chart.hexes.flatMap((x) => [x.town_id ? `town:${x.town_id}` : "", x.name ? `place:${x.name}` : ""]).filter(Boolean),
    ...t.landmarks.map((l) => `sight:${l.name}`),
  ];
}
