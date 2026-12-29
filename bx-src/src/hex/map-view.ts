// The hex map on the travel screen. It draws what it's given (hex/draw.ts) and reports the hex the player
// picks; the travel screen decides what picking one means.
import type { TravelView } from "../engine/bxapi";
import type { WorldDressing } from "../module/sidecar";
import { type HeardLand, PARTY, type Plan, SHIP, type Trail, drawChart, drawLands, drawOrders, drawTrail, nightfall } from "./draw";
import { HexBoard, NS, layer } from "./board";
import { R, TALL, centre } from "./geometry";

export interface MapState {
  travel: TravelView;
  traveling: boolean;
  hour: number | null;
  plan: Plan | null;
  forced: boolean;
  dress?: WorldDressing;
  /** The lands the party has heard of. */
  lands?: readonly HeardLand[];
  /** A chase, while there is one to show. */
  trail?: Trail | null;
  /** The party's ship: under it, or lying somewhere. */
  ship?: { at: string; aboard: boolean } | null;
}

export class HexMap extends HexBoard {
  private chart = layer("hx-chart");
  private lands = layer("hx-lands");
  private night = document.createElementNS(NS, "rect");
  private orders = layer("hx-orders");
  private party = layer("hx-party");
  private moored = layer("hx-moored");
  private marker = PARTY;
  private drawn = "";
  private at: string | null = null;

  constructor(host: HTMLElement, on: { pick: (at: string) => void; hover: (at: string | null) => void }) {
    super(host, on);
    this.night.setAttribute("class", "hx-night");
    this.party.innerHTML = PARTY;
  }

  protected resized() {
    if (this.at) this.centreOn(this.at);
  }

  draw(s: MapState) {
    const { chart, at } = s.travel;
    const key = JSON.stringify([chart, s.dress]);
    if (key !== this.drawn) {
      // The whole chart is drawn again: a party that finds its bearings moves what it wrote down.
      this.drawn = key;
      const [w, h] = this.spread(chart.width, chart.height);
      this.world.innerHTML = `<defs><pattern id="hx-fog" width="${3 * R}" height="${TALL}" patternUnits="userSpaceOnUse"><path d="M0 ${TALL / 2}L${R / 2} 0H${1.5 * R}L${2 * R} ${TALL / 2}L${1.5 * R} ${TALL}H${R / 2}ZM${2 * R} ${TALL / 2}H${3 * R}" class="hx-blank"/></pattern></defs><rect x="${-w}" y="${-h}" width="${w * 3}" height="${h * 3}" class="hx-table"/><rect width="${w}" height="${h}" fill="url(#hx-fog)"/>`;
      this.chart.innerHTML = drawChart(chart, s.dress);
      for (const [k, v] of Object.entries({ x: -w, y: -h, width: w * 3, height: h * 3 })) this.night.setAttribute(k, String(v));
      this.world.append(this.chart, this.lands, this.night, this.hover, this.orders, this.moored, this.party);
    }
    this.lands.innerHTML = drawLands(s.lands ?? []);
    this.night.style.opacity = String(nightfall(s.hour));
    this.orders.innerHTML = (s.trail ? drawTrail(s.trail) : "") + drawOrders(s.travel, s.traveling, s.plan, s.forced);
    const marker = s.ship?.aboard ? SHIP : PARTY;
    if (marker !== this.marker) this.party.innerHTML = this.marker = marker;
    const [mx, my] = s.ship && !s.ship.aboard ? centre(s.ship.at) : [0, 0];
    this.moored.innerHTML = s.ship && !s.ship.aboard ? `<g transform="translate(${mx} ${my})">${SHIP}</g>` : "";
    const [x, y] = centre(at);
    this.party.style.transform = `translate(${x}px, ${y}px)`;
    this.svg.setAttribute("aria-label", `Map of ${chart.name}. ${chart.hexes.length} hexes charted.`);
    if (at !== this.at) {
      const first = this.at === null;
      this.at = at;
      if (first) this.afar();
      this.centreOn(at);
    }
  }

  /** Forget where the last game's map was. */
  reset() {
    this.at = null;
    this.drawn = "";
  }

  centreOn(at: string | null = this.at) {
    super.centreOn(at);
  }
}
