// The party at sea (WILDERNESS-PLAN W8): passage on somebody else's ship, and sailing one of its own. The rules
// and their dice are in module/sea.ts. The engine has no ships, so while the party is aboard it stays on the
// last port's hex in the engine's books, and this keeps the ship: where it is, where its navigator believes it
// is, and what today's rolls came to. All of it lives in one session flag, so a saved game has it too.
//
// The engine is only told what it can understand: time passes, meals are eaten, creatures come, and the party
// is put down on a hex of dry land. No drawing here: game/sailing.ts and game/harbour.ts are the screens.
import type { AnyCommand, BxApi, CommandOutcome, PlayerView } from "../engine/api";
import type { ChartView, HexDirection, HexView, MoveView, TravelView } from "../engine/bxapi";
import { HEX_DIRS, directionTo } from "../hex/geometry";
import {
  COASTAL,
  FARE_A_DAY,
  type FoeKind,
  MEETING_IN_SIX,
  MONTH,
  OCEAN,
  PACKET,
  type Roll,
  SAILING_DAY,
  SHIPS,
  SIGHT,
  SIGHTED,
  SURPRISED,
  SWAMPED,
  type ShipKind,
  WEEK,
  WRECK,
  type Weather,
  awayInHundred,
  beachInSix,
  charterFor,
  foeKind,
  galeWay,
  hexesADay,
  lostInSix,
  reach,
  resaleOf,
  theirShip,
  turned,
  wagesFor,
  weatherOf,
} from "./sea";
import type { PortTown, SeaWorld } from "./seaworld";

export const SEA_FLAG = "bx.sea";
const DAY = 8640;
const SOURCE = "bx:sea";

export interface Ship {
  kind: ShipKind;
  name: string;
  owned: boolean;
  navigator: boolean;
  /** The water it lies on. */
  at: string;
  /** The clock's round its crew is paid to, or its charter runs out. */
  until: number;
}

interface Day {
  /** Which day of the game these rolls are for. */
  n: number;
  weather: Weather;
  /** How many hexes the ship can make today, and has. */
  reach: number;
  made: number;
  /** Something is met once this many hexes are behind the ship, or at anchor tonight. */
  meets: number | null;
  /** How far off its course the ship goes, in sixths of a turn. The crew don't know. */
  astray: number;
}

/** Whoever has been sighted. */
export interface Meeting {
  id: string;
  kind: FoeKind;
  name: string;
  /** Feet a round. */
  speed: number;
  /** They've closed: there's no slipping away any more. */
  caught: boolean;
}

export interface SeaState {
  ship: Ship | null;
  aboard: boolean;
  /** A paid passage, while it lasts. */
  passage: { to: string; ship: string } | null;
  /** The port whose hex the engine holds the party on. */
  hold: string;
  /** Where the ship is, and where those aboard believe it is. */
  at: string;
  reckoned: string;
  day: Day | null;
  meeting: Meeting | null;
  /** Where the party has looked out from the water. */
  looks: string[];
}

const ASHORE: SeaState = { ship: null, aboard: false, passage: null, hold: "", at: "", reckoned: "", day: null, meeting: null, looks: [] };

export interface VoyageHost {
  api: BxApi;
  sessionId(): string;
  view(): PlayerView;
  referee(cmd: AnyCommand, opts?: { quiet?: boolean }): Promise<CommandOutcome | null>;
  /** Send a command as the player. */
  send(cmd: AnyCommand): Promise<CommandOutcome | null>;
  say(text: string, kind?: "msg" | "info" | "bad"): void;
}

/** Which day of the game it is, turning at midnight. */
export const dayOf = (v: Pick<PlayerView, "clock_rounds" | "hour">) => Math.ceil((v.clock_rounds / 360 - (v.hour ?? 12)) / 24) + 0;

type Purse = Record<"pp" | "gp" | "ep" | "sp" | "cp", number>;
const worthCp = (m: PlayerView["party"][number]) => {
  const p = ((m.inventory as { purse?: Purse }).purse ?? {}) as Partial<Purse>;
  return (p.pp ?? 0) * 500 + (p.gp ?? 0) * 100 + (p.ep ?? 0) * 50 + (p.sp ?? 0) * 10 + (p.cp ?? 0);
};
export const partyGold = (v: PlayerView) => Math.floor(v.party.filter((m) => m.current_hp > 0).reduce((n, m) => n + worthCp(m), 0) / 100);

export class Voyage {
  state: SeaState = structuredClone(ASHORE);
  /** One order at a time. */
  busy = false;

  constructor(
    private host: VoyageHost,
    readonly world: SeaWorld,
    /** Rolls dice on the record. */
    private roll: Roll,
  ) {}

  /** Read where things stood from the session's flags. */
  async load() {
    const rv = await this.host.api.call("get_referee_view", { path: { session_id: this.host.sessionId() }, role: "referee" });
    const kept = (rv.flags as Record<string, unknown>)[SEA_FLAG];
    this.state = structuredClone(ASHORE);
    if (typeof kept !== "string") return;
    try {
      this.state = { ...this.state, ...(JSON.parse(kept) as Partial<SeaState>) };
    } catch {
      this.host.say("The ship's log can't be read, so the party is ashore.", "bad");
    }
  }

  private async keep() {
    await this.host.referee({ command_type: "set_flag", source: SOURCE, key: SEA_FLAG, value: JSON.stringify(this.state) } as AnyCommand, { quiet: true });
  }

  // What the screens ask -----------------------------------------------------------------------------

  private get v() {
    return this.host.view();
  }
  get aboard() {
    return this.state.aboard;
  }
  /** The ship under the party's feet: its own, or the one it bought passage on. */
  get vessel(): { kind: ShipKind; name: string; navigator: boolean } | null {
    const { aboard, passage, ship } = this.state;
    if (!aboard) return null;
    return passage ? { kind: PACKET, name: passage.ship, navigator: true } : ship;
  }
  /** Whether the party has gone wrong. For the rules only: the screens must not show it. */
  private get lost() {
    return this.state.at !== this.state.reckoned;
  }
  /** Today's weather, once it has been rolled. */
  get today(): Day | null {
    return this.state.day?.n === dayOf(this.v) ? this.state.day : null;
  }
  /** Whether the ship lies beside a port, out of the weather. */
  get harboured() {
    return this.world.around(this.state.at).some((x) => !!this.world.portAt(x));
  }
  get dark() {
    const hour = this.v.hour ?? 12;
    return hour < 5 || hour >= 20;
  }

  /** Dry hexes beside the ship, where the party could go ashore. A lost crew has to find out where it is first. */
  landings(): string[] {
    return this.state.aboard && !this.lost ? this.world.around(this.state.at).filter(this.world.dry) : [];
  }

  /** Whether the party stands beside its own ship. */
  get beside(): boolean {
    const { ship, aboard } = this.state;
    const here = this.v.location.kind === "town" ? this.world.ports.find((p) => p.id === this.v.location.town_id)?.at : this.v.travel?.at;
    return !!ship && !aboard && !!here && this.world.around(here).includes(ship.at);
  }

  /** Why the ship can't move just now, or null. */
  stuck(): string | null {
    const s = this.state;
    if (!s.aboard) return "The party is ashore.";
    if (s.meeting) return "Not with strangers alongside.";
    if (this.dark) return "It's too dark to sail. Lie at anchor until morning.";
    const day = this.today;
    if (!day) return null;
    if (day.weather === "gale")
      return day.made ? "The storm is spent, and so is the crew." : this.harboured ? "A gale is blowing. Nobody leaves harbour in this." : "A gale is blowing: run before it.";
    if (!day.reach) return "There isn't a breath of wind.";
    return day.made >= day.reach ? "That's the day's sailing done." : null;
  }

  /** The six ways on, as the travel screen shows a march. */
  moves(): MoveView[] {
    const s = this.state;
    const kind = this.vessel?.kind ?? "small";
    const per = this.today?.reach || reach(kind, "fair");
    return HEX_DIRS.map((direction) => {
      const to = this.world.next(s.reckoned, direction);
      const known = !!to && (this.world.wet(to) || !this.looked().has(to));
      const why = !known ? "land" : this.coastalWhy(to);
      return {
        direction,
        to,
        open: known && !why,
        follows: null,
        rounds: known ? Math.round(SAILING_DAY / per) : null,
        arrives_today: true,
        arrives_today_forced: true,
        rejections: [],
        forced_rejections: [],
      } as MoveView;
    });
  }

  private coastalWhy(at: string): string | null {
    const kind = this.vessel?.kind;
    return kind && !SHIPS[kind].seaworthy && !this.world.toLand(at, COASTAL) ? `A ${SHIPS[kind].name} keeps to the coast.` : null;
  }

  private seen: { of: string; hexes: Map<string, number> } = { of: "", hexes: new Map() };
  /** Every hex seen from the water, with how close the ship came to it. */
  private looked(): Map<string, number> {
    const of = this.state.looks.join();
    if (of !== this.seen.of) {
      const hexes = new Map<string, number>();
      for (const at of this.state.looks) for (const [x, n] of this.world.within(at, SIGHT)) hexes.set(x, Math.min(n, hexes.get(x) ?? 99));
      this.seen = { of, hexes };
    }
    return this.seen.hexes;
  }

  /** The party's chart with what it has seen from the water added. The engine's own hexes come first. */
  chart(c: ChartView): ChartView {
    if (!this.state.looks.length) return c;
    const have = new Map<string, HexView>(c.hexes.map((x) => [x.at, x]));
    for (const [at, n] of this.looked()) if (!have.has(at)) have.set(at, this.world.sighted(at, n));
    return { ...c, hexes: [...have.values()] };
  }

  /** The travel view as it is aboard: the ship's place on the chart, and the ways it can sail. */
  travel(t: TravelView): TravelView {
    const s = this.state;
    const of = JSON.stringify([s.aboard, s.reckoned, s.looks.length, s.day, s.meeting, this.vessel]);
    if (this.shown?.t !== t || this.shown.of !== of) this.shown = { t, of, view: this.asSeen(t) };
    return this.shown.view;
  }
  private shown: { t: TravelView; of: string; view: TravelView } | null = null;
  private asSeen(t: TravelView): TravelView {
    const chart = this.chart(t.chart);
    if (!this.state.aboard) return { ...t, chart };
    return { ...t, chart, at: this.state.reckoned, crossed_percent: 0, landmarks: [], town_id: null, entrances: [], moves: this.moves() };
  }

  /** The way over water to a hex, or to the water beside it, as far as the party knows what's water. */
  courseTo(to: string): string[] | null {
    const looked = this.looked();
    const may = (at: string) => (this.world.wet(at) || !looked.has(at)) && !this.coastalWhy(at);
    const goal = this.world.dry(to) && looked.has(to) ? new Set(this.world.around(to).filter(may)) : new Set([to]);
    const from = this.state.reckoned;
    if (goal.has(from)) return null;
    const back = new Map<string, string>([[from, ""]]);
    for (const at of back.keys()) {
      if (goal.has(at)) {
        const path: string[] = [];
        for (let x = at; x !== from; x = back.get(x)!) path.unshift(x);
        return path;
      }
      for (const n of this.world.around(at)) if (!back.has(n) && may(n)) back.set(n, at);
    }
    return null;
  }

  // Money --------------------------------------------------------------------------------------------

  /** Take gold from the party, from whoever has it. All of it or none. */
  private async pay(gp: number): Promise<boolean> {
    if (partyGold(this.v) < gp) {
      this.host.say(`That costs ${gp} gp, and the party has ${partyGold(this.v)}.`, "bad");
      return false;
    }
    let due = gp * 100;
    for (const m of this.v.party.filter((x) => x.current_hp > 0)) {
      const value_cp = Math.min(due, worthCp(m));
      if (value_cp <= 0) continue;
      const out = await this.host.referee({ command_type: "remove_coins", source: SOURCE, character_id: m.id, coins: null, value_cp } as AnyCommand, { quiet: true });
      if (out?.accepted) due -= value_cp;
    }
    return due <= 0;
  }

  private async give(gp: number) {
    const m = this.v.party.find((x) => x.current_hp > 0);
    if (m && gp > 0) await this.host.referee({ command_type: "grant_coins", source: SOURCE, character_id: m.id, coins: { gp } } as AnyCommand, { quiet: true });
  }

  /** Do one thing at a time, and write down where it left the ship. */
  private async order<T>(work: () => Promise<T>): Promise<T | null> {
    if (this.busy) return null;
    this.busy = true;
    try {
      return await work();
    } finally {
      this.busy = false;
    }
  }

  // In port ------------------------------------------------------------------------------------------

  /** The port the party is in. */
  get port(): PortTown | null {
    return this.v.mode === "town" ? (this.world.ports.find((p) => p.id === this.v.location.town_id) ?? null) : null;
  }

  /** Where passage can be had to from here, how long it takes in fair weather, and what it costs everyone. */
  passages(): { to: PortTown; days: number; fare: number }[] {
    const here = this.port;
    if (!here) return [];
    const heads = this.v.party.filter((m) => m.current_hp > 0).length;
    return this.world.ports.flatMap((to) => {
      if (to === here || (here.port.passage && !here.port.passage.includes(to.id))) return [];
      const way = this.world.passage(here.at, to.at);
      if (!way) return [];
      const days = Math.max(1, Math.ceil(way.length / hexesADay(SHIPS[PACKET].sails)));
      return [{ to, days, fare: days * FARE_A_DAY * heads }];
    });
  }

  /** Pay for passage and go aboard. The party has set out by the time this comes back. */
  async buyPassage(to: string): Promise<boolean> {
    return !!(await this.order(async () => {
      const here = this.port;
      const p = this.passages().find((x) => x.to.id === to);
      if (!here || !p || partyGold(this.v) < p.fare) return false;
      const start = this.world.passage(here.at, p.to.at)![0]!;
      // Out of the gate first: if the engine keeps the party in town, nobody has paid for anything.
      if (!(await this.host.send({ command_type: "set_out" } as AnyCommand))?.accepted) return false;
      if (!(await this.pay(p.fare))) return false;
      const name = PACKETS[(start.charCodeAt(1) + start.charCodeAt(3) + dayOf(this.v)) % PACKETS.length]!;
      Object.assign(this.state, { aboard: true, passage: { to, ship: name }, hold: here.at, at: start, reckoned: start, day: null, meeting: null });
      this.look();
      await this.keep();
      this.host.say(`The party pays ${p.fare} gp and goes aboard the ${name}, bound for ${p.to.name}.`);
      return true;
    }));
  }

  /** Buy a ship, with its crew's first month, or charter one for so many weeks. It lies at the quay. */
  async take(kind: ShipKind, how: { navigator: boolean; weeks?: number }): Promise<boolean> {
    return !!(await this.order(async () => {
      const here = this.port;
      if (!here || this.state.ship) return false;
      const owned = !how.weeks;
      const cost = owned ? SHIPS[kind].price_gp + wagesFor(kind, how.navigator) : charterFor(kind, how.navigator) * how.weeks!;
      if (!(await this.pay(cost))) return false;
      const at = this.world.shores(here.at)[0]!;
      const name = SHIP_NAMES[(this.v.clock_rounds + cost) % SHIP_NAMES.length]!;
      this.state.ship = { kind, name, owned, navigator: how.navigator, at, until: this.v.clock_rounds + (owned ? MONTH : WEEK * how.weeks!) };
      this.state.hold = here.at;
      await this.keep();
      this.host.say(
        owned ? `The ${name} is the party's, for ${cost} gp with her crew's first month.` : `The party charters the ${name} for ${how.weeks} ${how.weeks === 1 ? "week" : "weeks"}, for ${cost} gp.`,
      );
      return true;
    }));
  }

  /** What the crew or the owner is owed: months of wages, or weeks past the end of a charter. */
  owing(): { periods: number; gp: number } {
    const s = this.state.ship;
    if (!s || this.v.clock_rounds < s.until) return { periods: 0, gp: 0 };
    const periods = Math.floor((this.v.clock_rounds - s.until) / (s.owned ? MONTH : WEEK)) + 1;
    return { periods, gp: periods * (s.owned ? wagesFor(s.kind, s.navigator) : charterFor(s.kind, s.navigator)) };
  }

  /** Pay what's owed, or a month or week ahead when nothing is. */
  async payUp(): Promise<boolean> {
    return !!(await this.order(async () => {
      const s = this.state.ship;
      if (!s || !this.port) return false;
      const one = s.owned ? wagesFor(s.kind, s.navigator) : charterFor(s.kind, s.navigator);
      const { periods, gp } = this.owing();
      if (!(await this.pay(gp || one))) return false;
      s.until += (periods || 1) * (s.owned ? MONTH : WEEK);
      await this.keep();
      this.host.say(`${s.owned ? "The crew is paid" : "The charter is paid"}: ${gp || one} gp.`);
      return true;
    }));
  }

  /** Sell the ship, or give a chartered one back. What's owed on it is settled out of the price, or the party's purse as far as that goes. */
  async partWith(): Promise<boolean> {
    return !!(await this.order(async () => {
      const s = this.state.ship;
      if (!s || !this.port || !this.beside) return false;
      const { gp } = this.owing();
      const net = (s.owned ? resaleOf(s.kind) : 0) - gp;
      if (net < 0) await this.pay(Math.min(-net, partyGold(this.v)));
      else await this.give(net);
      this.state.ship = null;
      await this.keep();
      this.host.say(s.owned ? `The ${s.name} is sold, for ${Math.max(0, net)} gp.` : `The ${s.name} goes back to her owner.`);
      return true;
    }));
  }

  /** Give up a ship that was left somewhere else. A charter's owner sends for it, and charges a week more. */
  async abandon(): Promise<boolean> {
    return !!(await this.order(async () => {
      const s = this.state.ship;
      if (!s || !this.port || this.beside) return false;
      if (!s.owned && !(await this.pay(this.owing().gp + charterFor(s.kind, s.navigator)))) return false;
      this.state.ship = null;
      await this.keep();
      this.host.say(s.owned ? `The party gives up the ${s.name}, wherever she lies.` : `The owner sends for the ${s.name}, and isn't pleased.`);
      return true;
    }));
  }

  /** Go aboard the party's own ship, from the quay or from the shore beside it. */
  async board(): Promise<boolean> {
    return !!(await this.order(async () => {
      const s = this.state;
      if (!s.ship || !this.beside) return false;
      if (this.port && this.owing().gp) {
        this.host.say(s.ship.owned ? "The crew won't sail until it's paid." : "The charter has run out. Pay for more time, or give the ship back.", "bad");
        return false;
      }
      if (this.v.mode === "town") {
        s.hold = this.port!.at;
        if (!(await this.host.send({ command_type: "set_out" } as AnyCommand))?.accepted) return false;
      }
      if (this.v.mode !== "traveling") return false;
      Object.assign(s, { aboard: true, passage: null, at: s.ship.at, reckoned: s.ship.at, meeting: null });
      this.look();
      // Aboard first, so that nothing on the shore takes the party's arrival in the engine's books for a visit.
      await this.keep();
      if (this.v.travel?.at !== s.hold) await this.place(s.hold);
      this.host.say(`The party goes aboard the ${s.ship.name}.`);
      return true;
    }));
  }

  private async place(hex: string) {
    const out = await this.host.referee({ command_type: "place_party", source: SOURCE, location: { kind: "wilderness" }, hex } as AnyCommand, { quiet: true });
    if (!out?.accepted) throw new Error(`The party can't be put ashore at ${hex}.`);
  }

  /** Go ashore on a hex beside the ship. Returns the port there, for the screen to go into. */
  async ashore(at: string): Promise<{ port: PortTown | null } | null> {
    return this.order(async () => {
      if (!this.landings().includes(at) || this.state.meeting) return null;
      return this.land(at);
    });
  }

  private async land(at: string): Promise<{ port: PortTown | null }> {
    const s = this.state;
    const port = this.world.portAt(at);
    if (s.ship && !s.passage) s.ship.at = s.at;
    Object.assign(s, { aboard: false, passage: null, meeting: null });
    if (port) s.hold = at;
    await this.place(at);
    await this.keep();
    return { port };
  }

  // Under way ----------------------------------------------------------------------------------------

  private look() {
    // A lost crew writes nothing down: it would put the coast in the wrong place.
    if (!this.lost && !this.state.looks.includes(this.state.at)) this.state.looks.push(this.state.at);
  }

  private findBearings(why: string) {
    if (this.lost) this.host.say(`${why} The ship isn't where the party thought. It finds its place on the chart again.`, "info");
    this.state.reckoned = this.state.at;
    if (this.state.day) this.state.day.astray = 0;
    this.look();
  }

  /** The day's rolls: wind, course and company. They're made once, when the day first matters. */
  private async dawn(): Promise<Day> {
    const had = this.today;
    if (had) return had;
    const { kind, navigator } = this.vessel!;
    const s = this.state;
    const n = dayOf(this.v);
    const weather = weatherOf(await this.roll("2d6"));
    const far = reach(kind, weather);
    const land = !!this.world.toLand(s.at, SIGHT);
    if (land) this.findBearings("There's land in sight at first light.");
    const chance = this.world.zone(s.at)?.chance_in_six ?? MEETING_IN_SIX;
    const meets = (await this.roll("1d6")) <= chance ? (far && weather === "fair" ? await this.roll(`1d${far}`) : 0) : null;
    // A packet's captain has sailed this way a thousand times.
    const astray = !s.passage && (await this.roll("1d6")) <= lostInSix(land, navigator) ? ((await this.roll("1d2")) === 1 ? 1 : -1) : 0;
    s.day = { n, weather, reach: far, made: 0, meets, astray };
    await this.keep();
    const words: Record<Weather, string> = {
      calm: far ? "There's no wind. The oars go out." : "There's no wind. The sails hang like washing.",
      fair: "",
      gale: this.harboured ? "A gale comes in off the sea. Every ship in the harbour doubles its ropes." : "The sky goes black in the west. A gale is coming.",
    };
    if (words[weather]) this.host.say(words[weather], weather === "gale" ? "bad" : "info");
    return s.day;
  }

  /**
   * Let time pass at sea. The ship's stores feed everyone: rations for each meal due go into a pack just
   * before the engine takes them out again, and there's a waterskin to drink from.
   */
  private async stores(rounds: number) {
    const v = this.v;
    const eaters = v.party.filter((m) => m.current_hp > 0);
    const meals = Math.floor((v.clock_rounds + rounds) / DAY) - Math.floor(v.clock_rounds / DAY);
    const cook = eaters[0];
    if (!cook || meals <= 0) return;
    const grant = (item_id: string, quantity: number) => this.host.referee({ command_type: "grant_item", source: SOURCE, character_id: cook.id, item_id, quantity } as AnyCommand, { quiet: true });
    await grant("rations_standard", meals * eaters.length);
    if (v.supplies?.water_short_ids.length) await grant("waterskin", 1);
  }

  private async pass(rounds: number) {
    if (rounds <= 0) return;
    await this.stores(rounds);
    await this.host.referee({ command_type: "advance_time", source: SOURCE, n: rounds, unit: "round" } as AnyCommand, { quiet: true });
  }

  /** Sail one hex this way. True when the ship moved and nothing came of it. */
  async sail(way: HexDirection): Promise<boolean> {
    return !!(await this.order(async () => {
      if (this.stuck()) return this.no(this.stuck()!);
      const day = await this.dawn();
      if (this.stuck()) return this.no(this.stuck()!);
      const s = this.state;
      const meant = this.world.next(s.reckoned, way);
      if (!meant) return this.no("The chart ends there.");
      if (!this.lost && this.world.dry(meant)) return this.no("That's land. Go ashore instead.");
      const coast = this.coastalWhy(meant);
      if (coast) return this.no(coast);
      const course = turned(way, day.astray);
      const to = this.world.next(s.at, course) ?? this.world.next(s.at, way);
      if (!to || !this.world.wet(to) || !this.world.wet(meant)) {
        // The coast is where it shouldn't be, or isn't where it should.
        if (this.lost || day.astray) {
          this.findBearings("There are breakers ahead where there should be open water.");
          await this.keep();
          return false;
        }
        return this.no("That's land. Go ashore instead.");
      }
      const had = this.world.toLand(s.at, SIGHT);
      s.at = to;
      s.reckoned = meant;
      day.made++;
      if (s.ship && !s.passage) s.ship.at = to;
      if (this.lost && (this.world.toLand(to, 1) || (!had && this.world.toLand(to, SIGHT)))) this.findBearings("Land!");
      this.look();
      await this.keep();
      await this.pass(Math.round(SAILING_DAY / day.reach));
      if (day.meets !== null && day.made >= day.meets) {
        await this.meet();
        return false;
      }
      return true;
    }));
  }

  private no(why: string): false {
    this.host.say(why, "bad");
    return false;
  }

  /** Go where the gale goes, more or less this way. */
  async run(way: HexDirection): Promise<void> {
    await this.order(async () => {
      const day = await this.dawn();
      if (day.weather !== "gale" || day.made || this.state.meeting || this.harboured) return;
      const s = this.state;
      const kind = this.vessel!.kind;
      day.made = day.reach;
      if (!SHIPS[kind].seaworthy) {
        await this.pass(SAILING_DAY);
        if ((await this.roll("1d100")) <= SWAMPED) return this.wreck(`The seas come over the side faster than anyone can bail. The ${this.vessel!.name} fills, and goes down.`);
        this.host.say("By some miracle the boat is still afloat when the wind drops.", "info");
        return this.afterStorm(day);
      }
      const course = galeWay(way, await this.roll("1d6"));
      let land: string | null = null;
      for (let i = 0; i < day.reach; i++) {
        const to = this.world.next(s.at, course);
        if (!to) break;
        if (this.world.dry(to)) {
          land = to;
          break;
        }
        s.at = to;
      }
      if (s.ship && !s.passage) s.ship.at = s.at;
      await this.keep();
      await this.pass(SAILING_DAY);
      if (land && (await this.roll("1d100")) <= WRECK) return this.wreck(`The gale drives the ${this.vessel!.name} ${course}, and there's land in the way. She strikes, and breaks her back.`);
      this.host.say(
        land ? `The gale drives the ship ${course}, to within a stone's throw of the rocks, and there she finds shelter.` : `The ship runs ${course} before the gale until it blows itself out.`,
        "info",
      );
      return this.afterStorm(day);
    });
  }

  private async afterStorm(day: Day) {
    const s = this.state;
    if (this.world.toLand(s.at, SIGHT)) this.findBearings("The sky clears, and there's land.");
    this.look();
    await this.keep();
    if (day.meets !== null) await this.meet();
  }

  /** Whether an open boat could be run up a beach to save it. */
  canBeach(): boolean {
    const kind = this.vessel?.kind;
    return !!kind && !SHIPS[kind].seaworthy && this.today?.weather === "gale" && !this.today.made && !!this.world.toLand(this.state.at, SIGHT);
  }

  async beach(): Promise<void> {
    await this.order(async () => {
      const day = this.today;
      const land = this.world.toLand(this.state.at, SIGHT);
      if (!this.canBeach() || !day || !land) return;
      day.made = day.reach;
      if ((await this.roll("1d6")) > beachInSix(this.world.terrain(land.at)!)) {
        await this.pass(SAILING_DAY);
        if ((await this.roll("1d100")) <= SWAMPED) return this.wreck(`There's nowhere to land, only rocks. The ${this.vessel!.name} fills, and goes down.`);
        this.host.say("There's nowhere to land, but the boat lives through it.", "info");
        return this.afterStorm(day);
      }
      const beside = this.world.shores(land.at).sort((a, b) => (this.world.toLand(a, 9)?.hexes ?? 9) - (this.world.toLand(b, 9)?.hexes ?? 9))[0]!;
      this.state.at = this.state.reckoned = beside;
      await this.pass(SAILING_DAY);
      this.host.say("The crew runs the boat up the beach, turns her over, and sits out the storm underneath.", "info");
      day.meets = null;
      return this.afterStorm(day);
    });
  }

  /** The ship is gone. Everyone aboard comes ashore on the nearest land, with what they carried. */
  private async wreck(how: string) {
    const s = this.state;
    const reachable = this.world.toLand(s.at, this.world.width + this.world.height);
    const land = reachable?.at ?? s.hold;
    if (!s.passage) s.ship = null;
    this.host.say(`${how} The party is washed ashore, half drowned, with what it was carrying.`, "bad");
    Object.assign(s, { aboard: false, passage: null, meeting: null, day: null, reckoned: s.at });
    await this.place(land);
    await this.keep();
  }

  /** Lie at anchor until morning, or a whole day. Whatever hasn't come yet today comes now. */
  async anchor(kind: "night" | "day" = "night"): Promise<boolean> {
    return !!(await this.order(async () => {
      if (!this.state.aboard || this.state.meeting || this.v.mode !== "traveling") return false;
      const day = await this.dawn();
      if (day.weather === "gale" && !day.made && !this.harboured) return this.no("Nobody can lie at anchor in this. Run before the gale, or make for land.");
      if (day.meets !== null && !this.harboured) {
        this.host.say("The lookout calls down, just as the anchor bites.", "info");
        await this.meet();
        return false;
      }
      const rounds = this.v.rests.find((r) => r.kind === kind)?.rounds ?? DAY;
      await this.stores(rounds);
      return !!(await this.host.send({ command_type: "rest", kind } as AnyCommand))?.accepted;
    }));
  }

  /** The next hex of a paid passage, or null when the port is alongside. */
  nextOfPassage(): HexDirection | null {
    const p = this.state.passage;
    const port = p && this.world.ports.find((x) => x.id === p.to);
    if (!port || this.world.around(port.at).includes(this.state.at)) return null;
    const ends = new Set(this.world.shores(port.at));
    const way = this.world.way(this.state.at, (at) => ends.has(at));
    return way?.[0] ? directionTo(this.state.at, way[0], this.world.width, this.world.height) : null;
  }

  /**
   * One leg of a paid passage: a hex, a night, or a storm. "arrived" when the port is alongside, "stopped" when
   * the party is needed.
   */
  async leg(): Promise<"on" | "arrived" | "stopped"> {
    const s = this.state;
    if (!s.passage || s.meeting || this.v.mode !== "traveling") return "stopped";
    const way = this.nextOfPassage();
    if (!way) return "arrived";
    if (this.dark) return (await this.anchor()) ? "on" : "stopped";
    await this.order(() => this.dawn());
    const day = this.today!;
    if (day.weather === "gale" && !day.made && !this.harboured) await this.run(way);
    else if (day.made >= day.reach) return (await this.anchor()) ? "on" : "stopped";
    else await this.sail(way);
    return this.state.passage && !this.state.meeting && this.v.mode === "traveling" ? "on" : "stopped";
  }

  /** The port a passage is bound for. */
  get bound(): PortTown | null {
    return this.world.ports.find((p) => p.id === this.state.passage?.to) ?? null;
  }

  /** Step off at the end of a passage. */
  async disembark(): Promise<PortTown | null> {
    return this.order(async () => {
      const port = this.bound;
      if (!port || this.nextOfPassage()) return null;
      await this.land(port.at);
      this.host.say(`The party goes ashore at ${port.name}.`);
      return port;
    });
  }

  // Company -------------------------------------------------------------------------------------------

  /** Whether a zone's row can come now, by the flags it asks about. */
  private async comes(requires: unknown): Promise<boolean> {
    const c = requires as { condition_type?: string; key?: string; value?: unknown; negate?: boolean } | null;
    if (!c || c.condition_type !== "flag_equals" || !c.key) return true;
    const rv = await this.host.api.call("get_referee_view", { path: { session_id: this.host.sessionId() }, role: "referee" });
    const now = (rv.flags as Record<string, unknown>)[this.world.flags[c.key] ?? c.key];
    return (now === c.value) !== !!c.negate;
  }

  /** Who it is, from the zone's own table or the ocean's. */
  private async who(): Promise<{ id: string; count_dice?: string; count_fixed?: number } | null> {
    const table = this.world.zone(this.state.at)?.table;
    if (table) {
      const n = await this.roll(table.dice);
      const row = table.rows.find((r) => n >= r.roll && n <= (r.roll_max ?? r.roll));
      if (!row || row.entry.kind !== "monster" || !(await this.comes(row.requires))) return null;
      const ids = row.entry.monster_ids;
      const id = ids.length > 1 ? ids[(await this.roll(`1d${ids.length}`)) - 1]! : ids[0]!;
      return { id, ...(row.count_fixed !== null ? { count_fixed: row.count_fixed } : { count_dice: row.count_dice ?? "1" }) };
    }
    if ((await this.roll("1d8")) <= OCEAN.people) return { id: OCEAN.person[(await this.roll("1d12")) - 1]!, count_dice: OCEAN.crew };
    const id = OCEAN.swimmer[(await this.roll("1d12")) - 1]!;
    return { id, ...(OCEAN.beasts[id] ? { count_dice: OCEAN.beasts[id] } : { count_fixed: 1 }) };
  }

  private async meet(): Promise<void> {
    const s = this.state;
    if (s.day) s.day.meets = null;
    const who = await this.who();
    if (!who) return this.keep();
    await this.bring(who);
  }

  /** Bring somebody up over the horizon. An event of the module's may do this too. */
  async bring(who: { id: string; count_dice?: string; count_fixed?: number }): Promise<void> {
    const t = await this.host.api.call("get_monster", { path: { monster_id: who.id } }).catch(() => null);
    const own = t as { name?: string; categories?: string[]; movement?: { encounter_rate_feet: number }[] } | null;
    const kind = foeKind(who.id, own?.categories ?? []);
    const speed = kind === "ship" ? SHIPS[theirShip(who.id)].speed : Math.max(20, ...(own?.movement ?? []).map((m) => m.encounter_rate_feet));
    const party_aware = (await this.roll("1d6")) > SURPRISED;
    const aware = kind === "swimmers" || (await this.roll("1d6")) > SURPRISED;
    const distance_feet = (await this.roll(party_aware && aware ? SIGHTED.dice : SIGHTED.surprised)) * SIGHTED.feet;
    this.state.meeting = { id: who.id, kind, name: own?.name ?? who.id, speed, caught: false };
    await this.keep();
    await this.spawn({ template_id: who.id, ...(who.count_dice ? { count_dice: who.count_dice } : { count_fixed: who.count_fixed ?? 1 }), distance_feet, aware, party_aware });
    if (this.v.mode === "traveling") {
      this.state.meeting = null;
      await this.keep();
    }
  }

  private spawn(how: Record<string, unknown>) {
    return this.host.referee({ command_type: "spawn_monsters", source: SOURCE, ...how } as unknown as AnyCommand);
  }

  /** The chance in a hundred of slipping away, or null when there's none to be had. */
  odds(): number | null {
    const [m, e, ship] = [this.state.meeting, this.v.encounter, this.vessel];
    if (!m || !e || !ship || m.caught || this.v.mode !== "encounter") return null;
    if (e.party_surprised && !e.monsters_surprised) return null;
    return e.monsters_surprised || (e.stance !== "attacks" && e.stance !== "hostile") ? 100 : awayInHundred(SHIPS[ship.kind].speed, m.speed);
  }

  /** Try to leave them behind. If they keep up they come alongside, and there's no second try. */
  async slipAway(): Promise<boolean> {
    return !!(await this.order(async () => {
      const odds = this.odds();
      const m = this.state.meeting;
      if (odds === null || !m) return false;
      const count_fixed = this.v.encounter!.groups.filter((g) => !g.fled).reduce((n, g) => n + g.count, 0);
      const away = odds >= 100 || (await this.roll("1d100")) <= odds;
      m.caught = !away;
      if (!away && !m.id) {
        await this.keep();
        this.host.say("They keep up. There's no leaving them behind.", "bad");
        return false;
      }
      await this.stores(60);
      await this.host.referee({ command_type: "end_encounter", source: SOURCE, outcome: "departed" } as AnyCommand, { quiet: true });
      if (away) {
        this.state.meeting = null;
        await this.keep();
        this.host.say("The ship leaves them behind, and the horizon closes over them.");
        return true;
      }
      await this.keep();
      this.host.say(m.kind === "ship" ? "They have the wind of you. Grapples come over the rail." : "They're faster. Something bumps along the hull, and then it's climbing.", "bad");
      await this.spawn({ template_id: m.id, count_fixed, distance_feet: 60, stance: "attacks", aware: true, party_aware: true });
      return false;
    }));
  }

  /** After any change: a meeting that's over, or a party that something else has put ashore. */
  async settle() {
    if (this.busy || !this.state.aboard) return;
    const v = this.v;
    // A module's event brought somebody: how they come at a ship is worked out from who they are.
    const g = v.encounter?.groups.find((x) => !x.fled);
    if (v.mode === "encounter" && !this.state.meeting && g) {
      const kind = foeKind(g.family_id ?? "", g.categories);
      this.state.meeting = { id: "", kind, name: g.label, speed: kind === "ship" ? SHIPS.warship.speed : 60, caught: false };
      return void (await this.order(() => this.keep()));
    }
    const gone = v.mode === "town" || v.mode === "exploring" || (v.mode === "traveling" && !!v.travel && v.travel.at !== this.state.hold);
    if (!gone && !(this.state.meeting && v.mode === "traveling")) return;
    await this.order(async () => {
      if (gone) Object.assign(this.state, { aboard: false, passage: null });
      this.state.meeting = null;
      await this.keep();
    });
  }
}

const SHIP_NAMES = ["Second Thought", "Grey Goose", "Widow's Mite", "Cormorant", "Fair Exchange", "Margery Daw", "Honest Ann", "Tern", "Late Supper", "Bright Penny"];
const PACKETS = ["Patience", "Good Intent", "Herring Queen", "Two Brothers"];
