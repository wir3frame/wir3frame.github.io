// The sea of one adventure, read from its document and sidecar: what's water, who wanders where, and which
// towns are ports. The players never see this: module/voyage.ts shows them what their ship has seen.
//
// While a ship is at sea the engine, which has none, holds the party on its last port's hex. Nothing must
// wander up to it there, so the document osrlib plays has those hexes in zones of their own with no chance of
// a meeting (`calmHarbours`). They go back when the adventure comes out again, as set pieces' cells do.
import type { AdventureDocument, HexDirection, HexView, RegionSpec, Terrain, ZoneSpec } from "../engine/bxapi";
import { HEX_DIRS, neighbour, parseHex } from "../hex/geometry";
import { closeSetPieceCells, reopenSetPieceCells } from "./setpiece-place";
import type { Port } from "./settlement";
import type { Sidecar } from "./sidecar";

export interface PortTown {
  id: string;
  name: string;
  at: string;
  port: Port;
}

export class SeaWorld {
  readonly width: number;
  readonly height: number;
  readonly ports: PortTown[];
  /** The setting's flags, by the name the zones' tables use, as the game's flags. */
  readonly flags: Record<string, string>;
  private region: RegionSpec;
  private towns = new Map<string, { id: string; name: string }>();

  constructor(doc: AdventureDocument, bx: Sidecar | null) {
    const p = doc.payload;
    if (!p.setting) throw new Error("An adventure without a map has no sea.");
    this.region = p.setting.region;
    this.width = this.region.rows[0]!.length;
    this.height = this.region.rows.length;
    this.flags = { ...((p.placement?.flags ?? {}) as Record<string, string>) };
    for (const t of p.setting.towns) this.towns.set(t.at, { id: t.id, name: t.town.name });
    this.ports = p.setting.towns.flatMap((t) => {
      const port = bx?.settlements?.[t.id]?.port;
      return port && this.shores(t.at).length ? [{ id: t.id, name: t.town.name, at: t.at, port }] : [];
    });
  }

  terrain(at: string): Terrain | null {
    const h = parseHex(at);
    const letter = h && this.region.rows[h.row - 1]?.[h.col - 1];
    return letter ? (this.region.legend[letter] as Terrain) : null;
  }
  wet = (at: string | null): at is string => !!at && this.terrain(at) === "water";
  dry = (at: string | null): at is string => !!at && this.terrain(at) !== null && this.terrain(at) !== "water";
  next(at: string, d: HexDirection): string | null {
    return neighbour(at, d, this.width, this.height);
  }
  around = (at: string): string[] => HEX_DIRS.map((d) => this.next(at, d)).filter((x): x is string => !!x);
  /** The water beside a hex. */
  shores = (at: string): string[] => this.around(at).filter(this.wet);
  zone = (at: string): ZoneSpec | undefined => this.region.zones.find((z) => z.hexes.includes(at));
  townAt = (at: string) => this.towns.get(at) ?? null;
  portAt = (at: string) => this.ports.find((p) => p.at === at) ?? null;

  /** Every hex up to so many from this one, with how far each is. */
  within(at: string, reach: number): Map<string, number> {
    const seen = new Map([[at, 0]]);
    for (const [x, n] of seen) if (n < reach) for (const y of this.around(x)) if (!seen.has(y)) seen.set(y, n + 1);
    return seen;
  }
  /** How many hexes off the nearest land is, or null when it's further than `reach`. */
  toLand(at: string, reach: number): { at: string; hexes: number } | null {
    for (const [x, hexes] of this.within(at, reach)) if (this.dry(x)) return { at: x, hexes };
    return null;
  }

  /** The shortest way over water, as the hexes after `from`, to the first that `there` accepts. */
  way(from: string, there: (at: string) => boolean): string[] | null {
    return waterWay(from, there, (at) => this.around(at).filter(this.wet));
  }
  /** The way between two ports: the water beside the first, and on to the water beside the second. */
  passage(from: string, to: string): string[] | null {
    const ends = new Set(this.shores(to));
    let best: string[] | null = null;
    for (const start of this.shores(from)) {
      const w = ends.has(start) ? [] : this.way(start, (at) => ends.has(at));
      if (w && (!best || w.length + 1 < best.length)) best = [start, ...w];
    }
    return best;
  }

  /** A hex as the players' chart holds it, seen from the water: its ground, and its name from close by. */
  sighted(at: string, hexes: number): HexView {
    const town = hexes <= 2 ? this.townAt(at) : null;
    const place = hexes <= 1 ? this.region.places.find((x) => x.at === at) : undefined;
    return {
      at,
      terrain: this.terrain(at)!,
      routes: [],
      shore: this.dry(at) ? HEX_DIRS.filter((d) => this.wet(this.next(at, d))) : [],
      name: place?.name ?? "",
      description: place?.description ?? "",
      town_id: town?.id ?? null,
      town_name: town?.name ?? "",
    };
  }
}

/** The shortest way from one hex to the first that `there` accepts, given each hex's neighbours. */
export function waterWay(from: string, there: (at: string) => boolean, around: (at: string) => string[]): string[] | null {
  const back = new Map<string, string | null>([[from, null]]);
  for (const at of back.keys()) {
    if (there(at)) {
      const path: string[] = [];
      for (let x: string | null = at; x && x !== from; x = back.get(x) ?? null) path.unshift(x);
      return path;
    }
    for (const n of around(at)) if (!back.has(n)) back.set(n, at);
  }
  return null;
}

// Harbours, as osrlib plays them ---------------------------------------------------------------------

const CALM = "bx-harbour.";
/** A zone that is nothing but its port, with the chance it had: osrlib has no empty zones to leave behind. */
const ALONE = /^bx-port\.(\d?)\.(.*)$/;

function calmHarbours(doc: AdventureDocument, bx: Sidecar | null | undefined): AdventureDocument {
  const region = doc.payload.setting?.region;
  if (!region) return doc;
  const ports = new Set(doc.payload.setting!.towns.filter((t) => bx?.settlements?.[t.id]?.port).map((t) => t.at));
  if (!ports.size) return doc;
  const calm = (id: string, hexes: string[]): ZoneSpec => ({ id: `${CALM}${id}`, hexes: hexes as ZoneSpec["hexes"], chance_in_six: 0, table: null });
  const zones = region.zones.flatMap((z) => {
    const [here, rest] = [z.hexes.filter((at) => ports.has(at)), z.hexes.filter((at) => !ports.has(at))];
    here.forEach((at) => ports.delete(at));
    if (!here.length) return [z];
    return rest.length ? [{ ...z, hexes: rest as ZoneSpec["hexes"] }, calm(z.id, here)] : [{ ...z, id: `bx-port.${z.chance_in_six ?? ""}.${z.id}`, chance_in_six: 0 }];
  });
  if (ports.size) zones.push(calm("", [...ports]));
  return withZones(doc, zones);
}

function openHarbours(doc: AdventureDocument): AdventureDocument {
  const region = doc.payload.setting?.region;
  if (!region?.zones.some((z) => z.id.startsWith(CALM) || ALONE.test(z.id))) return doc;
  const kept = new Map(region.zones.filter((z) => z.id.startsWith(CALM)).map((z) => [z.id.slice(CALM.length), z.hexes]));
  return withZones(
    doc,
    region.zones
      .filter((z) => !z.id.startsWith(CALM))
      .map((z) => {
        const alone = ALONE.exec(z.id);
        if (alone) return { ...z, id: alone[2]!, chance_in_six: alone[1] ? Number(alone[1]) : null };
        return kept.has(z.id) ? { ...z, hexes: [...z.hexes, ...kept.get(z.id)!].sort() as ZoneSpec["hexes"] } : z;
      }),
  );
}

const withZones = (doc: AdventureDocument, zones: ZoneSpec[]): AdventureDocument => {
  const setting = doc.payload.setting!;
  return { ...doc, payload: { ...doc.payload, setting: { ...setting, region: { ...setting.region, zones } } } };
};

/** The adventure as osrlib plays it: set pieces' cells closed, and nothing wandering in the harbours. */
export const playable = (doc: AdventureDocument, bx: Sidecar | null | undefined) => calmHarbours(closeSetPieceCells(doc, bx), bx);
/** The author's adventure back from the one osrlib played. */
export const authored = (doc: AdventureDocument, bx: Sidecar | null | undefined) => reopenSetPieceCells(openHarbours(doc), bx);
