// The sea on screen (WILDERNESS-PLAN W8): the harbour's counter, the panel beside the map while the party is
// aboard, and the way out of a meeting at sea. What happens and what it rolls is module/voyage.ts's.
import type { AnyCommand } from "../engine/api";
import type { AdventureDocument, HexDirection, MoveView } from "../engine/bxapi";
import type { Condition, Sidecar } from "../module/sidecar";
import { rollDice } from "../module/runtime";
import { SAILING_DAY, SEA_NOTE, SHIPS, type ShipKind, WAGES, charterFor, hexesADay, resaleOf, theirShip, wagesFor } from "../module/sea";
import { SeaWorld } from "../module/seaworld";
import { shipDeck } from "../module/ship-deck";
import type { Port } from "../module/settlement";
import { Voyage, partyGold } from "../module/voyage";
import { act, h } from "./dom";
import type { Game } from "./store";

export interface SeaHost {
  /** Whether a module's conditions hold. */
  holds(when: Condition[] | undefined): boolean;
  talking(): boolean;
  settled(): Promise<void>;
  /** Pay the hirelings, whom the engine won't let the party leave town without settling with. */
  ready(): Promise<unknown>;
  goHome(): Promise<unknown>;
  redraw(): void;
}

const capital = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
const days = (n: number) => `${n} ${n === 1 ? "day" : "days"}`;
const gp = (n: number) => `${n.toLocaleString()} gp`;

export class Sea {
  voyage: Voyage | null = null;
  private under = false;
  private stop = false;
  private navigator = false;

  constructor(
    private game: Game,
    private host: SeaHost,
  ) {}

  /** A game was opened: read its sea, if its adventure has ports, and where the party's ship lies. */
  async opened(doc: AdventureDocument | null, bx: Sidecar | null) {
    this.voyage = null;
    this.stop = true;
    if (!doc?.payload.setting) return;
    const world = new SeaWorld(doc, bx);
    if (!world.ports.length) return;
    const game = this.game;
    const host = {
      api: game.api,
      sessionId: () => game.session!.id,
      view: () => game.view!,
      referee: (cmd: AnyCommand, opts?: { quiet?: boolean }) => game.referee(cmd, opts),
      send: (cmd: AnyCommand) => game.send(cmd),
      say: (text: string, kind?: "msg" | "info" | "bad") => game.say(text, kind),
    };
    const voyage = new Voyage(host, world, (dice) => rollDice(this.game.api, this.game.session!.id, dice));
    await voyage.load();
    this.voyage = voyage;
  }

  get aboard() {
    return !!this.voyage?.aboard;
  }
  /** Whether the ship is under way by itself, as on a paid passage. */
  get sailing() {
    return this.under;
  }

  /** What the battlefield is, when the fight is at sea. */
  deck(seed: string) {
    const v = this.voyage;
    const m = v?.state.meeting;
    return v?.vessel && m ? shipDeck(v.vessel.kind, m.kind, m.kind === "ship" ? theirShip(m.id) : null, seed) : null;
  }
  /** Who's out there, for the picture at long range. */
  get foe() {
    return this.aboard ? (this.voyage!.state.meeting?.kind ?? "swimmers") : null;
  }

  // The map ----------------------------------------------------------------------------------------

  /** Why the ship can't go this way, or null. */
  why(m: MoveView): string | null {
    const v = this.voyage!;
    if (v.state.passage) return "The captain sets the course.";
    const stuck = v.stuck();
    if (stuck && !this.gale) return stuck;
    if (!m.to) return "The chart ends there.";
    return m.open ? null : v.world.dry(m.to) ? "That's land." : `A ${SHIPS[v.vessel!.kind].name} keeps to the coast.`;
  }
  private get gale() {
    const v = this.voyage!;
    return v.today?.weather === "gale" && !v.today.made && !v.harboured;
  }

  /** One hex this way, or before the wind. True when it went as planned. */
  async sail(way: HexDirection): Promise<boolean> {
    const v = this.voyage!;
    if (v.state.passage || this.under) return false;
    if (this.gale) {
      await v.run(way);
      this.host.redraw();
      return false;
    }
    const ok = await v.sail(way);
    this.host.redraw();
    return ok;
  }

  /** Let the captain of a paid passage get on with it, until the port or something else comes up. */
  async sailOn() {
    const v = this.voyage;
    if (!v || this.under || this.game.busy || this.host.talking()) return;
    this.under = true;
    this.stop = false;
    this.host.redraw();
    const session = this.game.session?.id;
    try {
      while (!this.stop) {
        const now = await v.leg();
        if (this.game.session?.id !== session) return;
        await this.host.settled();
        if (this.game.session?.id !== session || this.host.talking() || now === "stopped") break;
        if (now === "arrived") {
          if (await v.disembark()) await this.host.goHome();
          break;
        }
        await new Promise((r) => setTimeout(r, 180)); // long enough to watch the ship go
      }
    } finally {
      this.under = false;
      this.host.redraw();
    }
  }

  private land(at: string): string {
    const x = this.game.view!.travel!.chart.hexes.find((y) => y.at === at) ?? this.voyage!.world.sighted(at, 1);
    const seen = this.voyage!.world.sighted(at, 1);
    return x.town_name || seen.town_name || x.name || seen.name || "";
  }

  private async ashore(at: string) {
    const out = await this.voyage!.ashore(at);
    if (out?.port) await this.host.goHome();
    this.host.redraw();
  }

  /** The button for a ship that lies beside the party. */
  boarding(): HTMLElement | null {
    const v = this.voyage;
    if (!v?.beside || this.game.view?.mode !== "traveling") return null;
    return act(`Go aboard the ${v.state.ship!.name}`, null, async () => (await v.board(), this.host.redraw()), "primary");
  }

  /** The panel beside the map, aboard. `planned` is the course laid, and `rose` the six ways. */
  panel(actions: HTMLElement[], planned: HTMLElement | null, rose: () => HTMLElement): HTMLElement[] {
    const v = this.voyage!;
    const view = this.game.view!;
    const ship = v.vessel!;
    const rules = SHIPS[ship.kind];
    const day = v.today;
    const s = v.state;
    const coast = v.world.toLand(s.reckoned, 1);
    const out: (HTMLElement | null)[] = [
      h("h2", { textContent: `Aboard the ${ship.name}` }),
      h("p", { class: "dim", textContent: `${capital(rules.name)} · ${coast ? "close inshore" : "open water"}` }),
    ];
    const weather = !day
      ? "The day's wind will be known when the anchor comes up."
      : day.weather === "calm"
        ? day.reach
          ? "Not a breath of wind. The crew is at the oars."
          : "Not a breath of wind."
        : day.weather === "gale"
          ? day.made
            ? "The gale has blown itself out."
            : v.harboured
              ? "A gale is blowing, and the ship is snug in harbour."
              : "A gale is blowing! A ship can only run before it, and it may not go where it's pointed."
          : "A fair wind.";
    out.push(h("p", { class: this.gale ? "bad" : "", textContent: weather }));

    const pile = view.piles.pile;
    if (pile)
      out.push(
        h(
          "div",
          { class: "hx-planned" },
          h("p", { textContent: "There are things worth having lying about the deck." }),
          act("Take it all", this.game.can("take_treasure") ? null : "Not now.", () => this.game.send({ command_type: "take_treasure", feature_id: "pile" } as AnyCommand)),
        ),
      );

    if (s.passage) {
      const to = v.bound!;
      out.push(
        h("p", { textContent: `Bound for ${to.name}. The captain knows the way, and meals are in the fare.` }),
        h("div", { class: "actions" }, this.under ? act("Speak to the captain", null, () => void (this.stop = true), "") : act("Sail on", null, () => this.sailOn(), "primary"), ...actions),
      );
      out.push(this.dayBar());
    } else {
      const shore = v.landings();
      const doors = shore
        .map((at) => ({ at, name: this.land(at), port: v.world.portAt(at) }))
        .sort((a, b) => Number(!!b.port) - Number(!!a.port) || Number(!!b.name) - Number(!!a.name))
        .map((x) => act(x.port ? `Put into ${x.port.name}` : `Go ashore ${x.name ? `at ${x.name}` : `to the ${this.bearing(x.at)}`}`, null, () => this.ashore(x.at), x.port ? "primary" : ""));
      if (doors.length || actions.length) out.push(h("div", { class: "actions" }, ...doors, ...actions));
      if (this.gale)
        out.push(
          h("p", { class: "hint", textContent: rules.seaworthy ? "Choose which way to run." : "This boat wasn't built for it. She'll swamp four times in five, unless she can be run ashore." }),
        );
      out.push(planned ?? rose());
      out.push(this.dayBar());
      if (!ship.navigator) out.push(h("p", { class: "hint", textContent: "There's no navigator aboard. Out of sight of land, the ship is sure to go astray." }));
      const dark = v.dark;
      const done = !!day && day.made >= day.reach;
      out.push(
        h(
          "div",
          { class: "actions" },
          v.canBeach() ? act("Run her up a beach", null, async () => (await v.beach(), this.host.redraw()), "primary") : null,
          act("Lie at anchor until morning", this.gale ? "Not in this." : null, async () => (await v.anchor("night"), this.host.redraw()), dark || done ? "primary" : ""),
        ),
      );
    }
    out.push(h("p", { class: "hint", textContent: SEA_NOTE }));
    return out.filter((e): e is HTMLElement => !!e);
  }

  private bearing(at: string): string {
    const v = this.voyage!;
    return v.moves().find((m) => m.to === at)?.direction ?? "shore";
  }

  private dayBar(): HTMLElement {
    const v = this.voyage!;
    const day = v.today;
    const reach = day?.reach ?? hexesADay(SHIPS[v.vessel!.kind].sails);
    const left = day ? Math.max(0, day.reach - day.made) : reach;
    return h(
      "div",
      { class: "hx-day" },
      h("div", { class: "hpbar" }, h("i", { style: `width:${reach ? Math.round((100 * left) / reach) : 0}%` })),
      h("span", { textContent: v.dark ? "Too dark to sail" : left && day?.weather !== "gale" ? `About ${left} ${left === 1 ? "hex" : "hexes"} of today's sailing left` : "No more sailing today" }),
    );
  }

  /** How long a course takes, in a fair wind. */
  time(path: string[]): string {
    const n = path.length / hexesADay(SHIPS[this.voyage!.vessel!.kind].sails);
    return n < 1 ? `about ${Math.max(1, Math.round((n * SAILING_DAY) / 360))} hours' sail in a fair wind` : `about ${days(Math.ceil(n))} in a fair wind`;
  }

  // Company ----------------------------------------------------------------------------------------

  /** The way out of a meeting at sea, in place of the engine's, which would run overland. */
  slip(): { button: HTMLElement | null; hint: string } {
    const v = this.voyage!;
    const odds = v.odds();
    if (odds === null) return { button: null, hint: v.state.meeting?.caught ? "They're alongside. There's no outrunning them now." : "There's no time to turn the ship." };
    const go = async () => (await v.slipAway(), this.host.redraw());
    return {
      button: act("Outrun them", null, go, ""),
      hint: odds >= 100 ? "The ship can slip away for certain." : `The ship has ${odds} chances in 100 of outrunning them. If it fails, they come alongside. BX rolls this, by the rules for ships.`,
    };
  }

  // The harbour -------------------------------------------------------------------------------------

  /** The harbour's counter. */
  sheet(port: Port | undefined): HTMLElement[] {
    const v = this.voyage;
    if (!v?.port || !port) return [h("p", { class: "hint", textContent: "The quay is empty." })];
    if (!this.host.holds(port.opens_when)) return [h("p", { class: "read", textContent: port.sealed || "Nothing is sailing at present." })];
    const redraw = () => this.host.redraw();
    const purse = partyGold(this.game.view!);
    const short = (cost: number) => (purse < cost ? `The party has ${gp(purse)}.` : null);
    const card = (title: string, about: string, ...acts: HTMLElement[]) =>
      h("div", { class: "item" }, h("strong", { textContent: title }), h("p", { class: "hint", textContent: about }), h("div", { class: "acts" }, ...acts));
    const out: HTMLElement[] = [];
    const ship = v.state.ship;

    if (ship) {
      const rules = SHIPS[ship.kind];
      const owing = v.owing();
      const left = Math.max(0, Math.floor((ship.until - this.game.view!.clock_rounds) / 8640));
      const one = ship.owned ? wagesFor(ship.kind, ship.navigator) : charterFor(ship.kind, ship.navigator);
      const here = v.beside;
      const paid = ship.owned
        ? owing.gp
          ? `The crew is owed ${gp(owing.gp)}.`
          : `The crew is paid for another ${days(left)}.`
        : owing.gp
          ? `The charter ran out: ${gp(owing.gp)} is owed.`
          : `The charter has ${days(left)} to run.`;
      const back = resaleOf(ship.kind) - owing.gp;
      out.push(
        h("h3", { textContent: "The party's ship" }),
        h(
          "div",
          { class: "grid" },
          card(
            `The ${ship.name}`,
            `${capital(rules.name)}, ${rules.sails} miles a day${ship.navigator ? ", with a navigator" : ""}. ${here ? "She lies at the quay." : "She isn't here."} ${paid}`,
            act(
              "Go aboard",
              here ? (owing.gp ? "Pay what's owed first." : null) : "She isn't here.",
              async () => {
                await this.host.ready();
                await v.board();
                redraw();
              },
              "small primary",
            ),
            act(owing.gp ? `Pay ${gp(owing.gp)}` : `Pay another ${ship.owned ? "month" : "week"} (${gp(one)})`, short(owing.gp || one), async () => (await v.payUp(), redraw())),
            here
              ? act(ship.owned ? `Sell her (${gp(Math.max(0, back))})` : "Give her back", null, async () => {
                  if (ship.owned && !confirm(`Sell the ${ship.name} for ${gp(Math.max(0, back))}?`)) return;
                  await v.partWith();
                  redraw();
                })
              : act("Give her up", ship.owned ? null : short(owing.gp + one), async () => {
                  if (!confirm(ship.owned ? `Give up the ${ship.name}, wherever she lies?` : `Leave the ${ship.name} where she lies? Her owner will charge ${gp(owing.gp + one)}.`)) return;
                  await v.abandon();
                  redraw();
                }),
          ),
        ),
      );
    }

    const ways = v.passages();
    if (ways.length)
      out.push(
        h("h3", { textContent: "Passage" }),
        h(
          "div",
          { class: "grid" },
          ...ways.map((p) =>
            card(
              p.to.name,
              `About ${days(p.days)} in a fair wind, meals included.`,
              act(
                `Go aboard (${gp(p.fare)})`,
                short(p.fare),
                async () => {
                  await this.host.ready();
                  if (await v.buyPassage(p.to.id)) void this.sailOn();
                  redraw();
                },
                "small primary",
              ),
            ),
          ),
        ),
      );

    if (!ship && (port.charter?.length || port.sale?.length)) {
      const hand = (k: ShipKind) => {
        const r = SHIPS[k];
        const crew = [r.captain ? "a captain" : "", r.sailors ? `${r.sailors} ${r.sailors === 1 ? "sailor" : "sailors"}` : ""].filter(Boolean).join(" and ");
        return `${r.sails} miles a day, with ${crew}.${r.seaworthy ? "" : " For coastal waters only: a gale will sink her."}`;
      };
      const need = this.navigator;
      out.push(
        h("h3", { textContent: "Ships" }),
        h(
          "label",
          { class: "check" },
          h("input", { type: "checkbox", checked: need, onchange: (e: Event) => ((this.navigator = (e.target as HTMLInputElement).checked), redraw()) }),
          ` Take on a navigator (${gp(WAGES.navigator)} a month). Without one, a ship out of sight of land always goes astray.`,
        ),
        h(
          "div",
          { class: "grid" },
          ...(port.charter ?? []).map((k) =>
            card(
              `Charter a ${SHIPS[k].name}`,
              hand(k),
              ...[1, 2, 4].map((weeks) =>
                act(
                  `${weeks} ${weeks === 1 ? "week" : "weeks"} (${gp(weeks * charterFor(k, need))})`,
                  short(weeks * charterFor(k, need)),
                  async () => (await v.take(k, { navigator: need, weeks }), redraw()),
                ),
              ),
            ),
          ),
          ...(port.sale ?? []).map((k) => {
            const cost = SHIPS[k].price_gp + wagesFor(k, need);
            return card(
              `Buy a ${SHIPS[k].name}`,
              `${hand(k)} The crew costs ${gp(wagesFor(k, need))} a month.`,
              act(`${gp(cost)}, first month's wages included`, short(cost), async () => {
                if (!confirm(`Buy a ${SHIPS[k].name} for ${gp(cost)}?`)) return;
                await v.take(k, { navigator: need });
                redraw();
              }),
            );
          }),
        ),
      );
    }
    if (!out.length) out.push(h("p", { class: "read", textContent: "Nothing is sailing from here, and nothing is for hire." }));
    out.push(h("p", { class: "hint", textContent: `${SEA_NOTE} Fares, charters and resale prices are BX's; ship prices and wages are the rules'.` }));
    return out;
  }
}
