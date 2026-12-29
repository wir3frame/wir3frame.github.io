// The world editor's document model (WILDERNESS-PLAN W4): everything the map page does to a module's
// setting, placement and map dressing. No drawing and no page here, so tests can build a world with it.
import type { AdventureDocument } from "../engine/api";
import type { Adventure, ChartView, HexDirection, HexSpec, HexView, RegionSpec, RouteSpec, Setting, SettingTown, Terrain, TownSpec, ZoneSpec } from "../engine/bxapi";
import { siteBack } from "../module/site";
import { HEX_DIRS, centre, directionTo, hexAt, neighbour, parseHex } from "../hex/geometry";
import type { MarkId } from "../art/map-marks";
import type { BxEvent, KnownLand, Rumour, Sidecar, Step, WorldDressing } from "../module/sidecar";
import { HOME, allRumours } from "../module/settlement";
import { blankAdventure, freshId, payloadOf } from "./model";

export type RouteKind = RouteSpec["kind"];
export const MAX_SIDE = 99;

/** The letter each terrain gets in a map's rows, unless the map already uses another. */
const LETTERS: Record<Terrain, string> = {
  grassland: "g",
  clear: "c",
  settled: "s",
  city: "C",
  forest: "f",
  hills: "h",
  mountains: "m",
  swamp: "w",
  barren: "b",
  desert: "d",
  jungle: "j",
  water: "~",
};
export const TERRAINS = Object.keys(LETTERS) as Terrain[];

export const settingOf = (doc: AdventureDocument): Setting | null => payloadOf(doc).setting ?? null;

function need(p: Adventure) {
  if (!p.setting || !p.placement) throw new Error("This adventure has no map yet.");
  return { setting: p.setting, region: p.setting.region, placement: p.placement };
}

export const sizeOf = (r: RegionSpec) => ({ width: r.rows[0].length, height: r.rows.length });
export const allHexes = (width: number, height: number) => Array.from({ length: width * height }, (_, i) => hexAt((i % width) + 1, Math.floor(i / width) + 1));

export function onMap(r: RegionSpec, at: string): boolean {
  const hex = parseHex(at);
  return !!hex && hex.row <= r.rows.length && hex.col <= r.rows[0].length;
}

export function terrainAt(r: RegionSpec, at: string): Terrain | null {
  const hex = parseHex(at);
  const letter = hex && r.rows[hex.row - 1]?.[hex.col - 1];
  return letter ? ((r.legend[letter] as Terrain | undefined) ?? null) : null;
}

export const isDry = (r: RegionSpec, at: string) => {
  const t = terrainAt(r, at);
  return t !== null && t !== "water";
};

const around = (r: RegionSpec, at: string) => {
  const { width, height } = sizeOf(r);
  return HEX_DIRS.map((d) => neighbour(at, d, width, height)).filter((x): x is string => !!x);
};

/** The town the adventure starts in: on the map when there is one. */
export function homeTown(p: Adventure): TownSpec {
  return (p.setting?.towns.find((t) => t.id === p.placement?.town)?.town as TownSpec | undefined) ?? p.town;
}

// Making and removing the map ----------------------------------------------------------------------

/** Give a module a map: all one terrain, its town in the middle, and its dungeons close by. */
export function startMap(doc: AdventureDocument, opts: { width: number; height: number; terrain?: Terrain; name?: string }, bx?: Sidecar) {
  const p = payloadOf(doc);
  if (p.setting) throw new Error("This adventure has a map already.");
  const { width, height, terrain = "grassland" } = opts;
  if (width < 3 || height < 3 || width > MAX_SIDE || height > MAX_SIDE) throw new Error(`A map is 3 to ${MAX_SIDE} hexes each way.`);
  if (terrain === "water") throw new Error("Start with land: the town needs somewhere to stand.");
  // The map came with osrlib 3, in its seventh schema.
  Object.assign(doc, { schema_version: 7, engine_version: "4.0.0" });
  const { travel_turns: _, ...town } = p.town;
  const name = opts.name?.trim() || p.name;
  const at = hexAt(Math.ceil(width / 2), Math.ceil(height / 2));
  p.setting = {
    id: freshId(name, []).slice(0, 40).replace(/-$/, ""),
    name,
    region: {
      rows: Array.from({ length: height }, () => LETTERS[terrain].repeat(width)) as RegionSpec["rows"],
      legend: { [LETTERS[terrain]]: terrain },
      routes: [],
      places: [],
      zones: [],
      charted: [],
    },
    towns: [{ id: freshId(town.name || "town", []), at, town }] as unknown as Setting["towns"],
    monsters: [],
    dawn_hour: p.dawn_hour,
    dusk_hour: p.dusk_hour,
  };
  p.placement = { town: p.setting.towns[0].id, dungeons: {}, flags: {}, guided_when: [] };
  if (bx) rekeySettlement(bx, HOME, p.placement.town);
  const region = p.setting.region;
  const near = allHexes(width, height)
    .filter((x) => x !== at)
    .sort((a, b) => hexesApart(a, at) - hexesApart(b, at));
  // Dungeons stand two hexes out where there's room, so the first of them isn't on the doorstep.
  const spots = [...near.filter((x) => hexesApart(x, at) >= 2), ...near];
  p.dungeons.forEach((d, i) => (p.placement!.dungeons[d.id] = { at: spots[i % spots.length]!, charted: true, shown_when: null }));
  region.charted = [at, ...around(region, at), ...Object.values(p.placement.dungeons).map((s) => s!.at)].filter((x, i, l) => l.indexOf(x) === i);
}

/** Take the map away. The home town becomes the adventure's own again, with its dungeons a walk from it. */
export function removeMap(doc: AdventureDocument, bx: Sidecar) {
  const p = payloadOf(doc);
  if (!p.setting) return;
  for (const [id, site] of Object.entries(bx.sites ?? {})) {
    dropBackWay(p, bx, id);
    delete site.built.field;
  }
  const home = homeTown(p);
  p.town = {
    ...blankAdventure("").payload.town,
    ...structuredClone(home),
    features: p.town.features,
    travel_turns: Object.fromEntries(p.dungeons.map((d) => [d.id, p.town.travel_turns?.[d.id] ?? 1])),
  } as Adventure["town"];
  p.dawn_hour = p.setting.dawn_hour;
  p.dusk_hour = p.setting.dusk_hour;
  for (const t of p.setting.towns) if (t.id !== p.placement?.town) dropSettlement(bx, t.id);
  if (p.placement) rekeySettlement(bx, p.placement.town, HOME);
  p.setting = null;
  p.placement = null;
  delete bx.world;
  for (const r of allRumours(bx)) delete r.zone;
}

/** Move what BX adds to a town to another key, with the town events that name it: "town" alone when there's no map. */
function rekeySettlement(bx: Sidecar, from: string, to: string) {
  const s = bx.settlements?.[from];
  if (s) {
    delete bx.settlements![from];
    bx.settlements![to] = s;
  }
  for (const e of bx.events ?? []) {
    const t = e.trigger;
    if (t.on === "action" && typeof t.where === "object" && "town" in t.where && t.where.town === from) t.where = to === HOME ? "town" : { town: to };
    else if (t.on === "action" && t.where === "town" && from === HOME && s?.built?.events.includes(e.id)) t.where = { town: to };
    if (t.on === "town" && t.town === from) {
      if (to === HOME) delete t.town;
      else t.town = to;
    }
  }
}

/** Forget what BX adds to a town, with the people and events the builder made for it. */
export function dropSettlement(bx: Sidecar, id: string) {
  const s = bx.settlements?.[id];
  if (!s) return;
  if (s.built) {
    const { events, npcs } = s.built;
    bx.events = (bx.events ?? []).filter((e) => !events.includes(e.id));
    for (const x of npcs) if (!JSON.stringify(bx.events).includes(`"npc":"${x}"`)) delete bx.npcs?.[x];
  }
  delete bx.settlements![id];
  if (!Object.keys(bx.settlements!).length) delete bx.settlements;
}

// Terrain ------------------------------------------------------------------------------------------

function letterFor(r: RegionSpec, terrain: Terrain): string {
  const used = Object.entries(r.legend).find(([, t]) => t === terrain)?.[0];
  if (used) return used;
  const letter = [LETTERS[terrain], ..."abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ"].find((c) => !(c in r.legend))!;
  r.legend[letter] = terrain;
  return letter;
}

/** What keeps a hex from being water: a town, a way into a dungeon, or a road, trail or river along it. */
export function whyDry(p: Adventure, at: string): string | null {
  const { setting, region, placement } = need(p);
  const town = setting.towns.find((t) => t.at === at);
  if (town) return `${town.town.name} stands there`;
  const site = Object.entries(placement.dungeons).find(([, s]) => s?.at === at)?.[0];
  if (site) return `the way into ${p.dungeons.find((d) => d.id === site)?.name ?? site} is there`;
  const route = region.routes.find((r) => r.path.includes(at));
  return route ? `${route.name || `a ${route.kind}`} runs through it` : null;
}

/** Paint hexes. A hex something stands on can't be water: those are left alone, and returned. */
export function paintTerrain(p: Adventure, hexes: Iterable<string>, terrain: Terrain): string[] {
  const { region } = need(p);
  const kept: string[] = [];
  const rows = region.rows.map((r) => [...r]);
  let letter = "";
  for (const at of new Set(hexes)) {
    if (!onMap(region, at) || terrainAt(region, at) === terrain) continue;
    if (terrain === "water" && whyDry(p, at)) {
      kept.push(at);
      continue;
    }
    const { col, row } = parseHex(at)!;
    rows[row - 1]![col - 1] = letter ||= letterFor(region, terrain);
  }
  region.rows = rows.map((r) => r.join("")) as RegionSpec["rows"];
  tidyLegend(region);
  return kept;
}

function tidyLegend(r: RegionSpec) {
  const used = new Set(r.rows.join(""));
  for (const c of Object.keys(r.legend)) if (!used.has(c)) delete r.legend[c];
}

/** The hexes of one terrain that touch each other, from this one: what the fill tool paints. */
export function sameGround(r: RegionSpec, from: string): string[] {
  const terrain = terrainAt(r, from);
  const seen = new Set([from]);
  for (const at of seen) for (const n of around(r, at)) if (terrainAt(r, n) === terrain) seen.add(n);
  return [...seen];
}

/** This hex and those within `reach` of it. */
export function brush(r: RegionSpec, at: string, reach: number): string[] {
  const seen = new Set([at]);
  for (let i = 0; i < reach; i++) for (const x of [...seen]) for (const n of around(r, x)) seen.add(n);
  return [...seen];
}

/** Hexes between two addresses, by the shortest way over any ground. */
export function hexesApart(a: string, b: string): number {
  const cube = (at: string) => {
    const { col, row } = parseHex(at)!;
    const r = row - (col + (col % 2)) / 2;
    return [col, r, -col - r] as const;
  };
  const [x, y] = [cube(a), cube(b)];
  return Math.max(Math.abs(x[0] - y[0]), Math.abs(x[1] - y[1]), Math.abs(x[2] - y[2]));
}

/** The hexes after `from` on a straight way to `to`, so a quick drag leaves no gaps. */
export function lineTo(r: RegionSpec, from: string, to: string): string[] {
  const out: string[] = [];
  const [tx, ty] = centre(to);
  for (let at = from; at !== to;) {
    const near = hexesApart(at, to) - 1;
    const off = (x: string) => Math.hypot(centre(x)[0] - tx, centre(x)[1] - ty);
    const next = around(r, at)
      .filter((x) => hexesApart(x, to) === near)
      .sort((a, b) => off(a) - off(b))[0];
    if (!next) break;
    out.push((at = next));
  }
  return out;
}

// Roads, trails and rivers -------------------------------------------------------------------------

/**
 * Lay a road, trail or river along neighbouring hexes. One that starts or ends where another of its kind
 * ends carries that one on, name and all. Returns the route's number, or -1 when there was nothing to lay.
 */
export function layRoute(p: Adventure, kind: RouteKind, path: string[], name = ""): number {
  const { region } = need(p);
  const steps = path.filter((at, i) => at !== path[i - 1]);
  if (steps.length < 2) return -1;
  const wet = steps.find((at) => !isDry(region, at));
  if (wet) throw new Error(`Hex ${wet} is water. A ${kind} keeps to dry land${kind === "river" ? ": draw it along the bank" : ""}.`);
  const { width, height } = sizeOf(region);
  steps.forEach((at, i) => {
    if (i && !directionTo(steps[i - 1]!, at, width, height)) throw new Error(`Hexes ${steps[i - 1]} and ${at} aren't neighbours.`);
  });
  const [first, last] = [steps[0]!, steps.at(-1)!];
  if (!name && first !== last)
    for (const [i, r] of region.routes.entries()) {
      if (r.kind !== kind) continue;
      const [a, b] = [r.path[0], r.path.at(-1)!];
      const joined =
        b === first
          ? [...r.path, ...steps.slice(1)]
          : a === last
            ? [...steps, ...r.path.slice(1)]
            : a === first
              ? [...steps.reverse(), ...r.path.slice(1)]
              : b === last
                ? [...r.path, ...steps.reverse().slice(1)]
                : null;
      if (!joined) continue;
      region.routes[i] = { ...r, path: joined as RouteSpec["path"] };
      return i;
    }
  region.routes.push({ kind, name, path: steps as RouteSpec["path"] });
  return region.routes.length - 1;
}

/** Cut routes wherever `gone` says a hex is lost to them. What's left of each keeps its name. */
function cutRoutes(region: RegionSpec, gone: (at: string, r: RouteSpec) => boolean) {
  region.routes = region.routes.flatMap((r) => {
    if (!r.path.some((at) => gone(at, r))) return [r];
    const parts: string[][] = [[]];
    for (const at of r.path) {
      if (gone(at, r)) parts.push([]);
      else parts.at(-1)!.push(at);
    }
    return parts.filter((x) => x.length > 1).map((path) => ({ ...r, path: path as RouteSpec["path"] }));
  });
}

export function eraseRoutes(p: Adventure, hexes: Iterable<string>) {
  const lost = new Set(hexes);
  cutRoutes(need(p).region, (at) => lost.has(at));
}

// Towns and ways into dungeons ---------------------------------------------------------------------

export function addTown(p: Adventure, at: string, name = "New village"): SettingTown {
  const { setting, region } = need(p);
  if (!isDry(region, at)) throw new Error("A town needs dry land.");
  const here = setting.towns.find((t) => t.at === at);
  if (here) throw new Error(`${here.town.name} is on that hex already.`);
  const { travel_turns: _, features: __, ...blank } = payloadOf(blankAdventure("")).town;
  const town = {
    id: freshId(
      name,
      setting.towns.map((t) => t.id),
    ),
    at,
    town: { ...blank, name, features: [] },
  } as unknown as SettingTown;
  setting.towns.push(town);
  return town;
}

export function moveTown(p: Adventure, id: string, at: string) {
  const { setting, region } = need(p);
  if (!isDry(region, at)) throw new Error("A town needs dry land.");
  const there = setting.towns.find((t) => t.at === at && t.id !== id);
  if (there) throw new Error(`${there.town.name} is on that hex already.`);
  setting.towns.find((t) => t.id === id)!.at = at;
}

export function removeTown(p: Adventure, bx: Sidecar, id: string) {
  const { setting, placement } = need(p);
  if (setting.towns.length < 2) throw new Error("A map needs at least one town.");
  setting.towns = setting.towns.filter((t) => t.id !== id) as Setting["towns"];
  if (placement.town === id) placement.town = setting.towns[0].id;
  dropSettlement(bx, id);
  forget(bx, "towns", id, `town:${id}`);
}

/** Forget how a dungeon's floors were dressed. */
export function undress(bx: Sidecar, id: string) {
  for (const list of [bx.levels, bx.set_pieces, bx.art?.areas] as (Record<string, unknown> | undefined)[]) for (const k of Object.keys(list ?? {})) if (k.startsWith(`${id}:`)) delete list![k];
}

/** The site a dungeon is the second way into, if it is one. */
export const backOf = (bx: Sidecar, id: string): string | undefined => Object.entries(bx.sites ?? {}).find(([, s]) => s.built.back === id)?.[0];

/** Take away a built site's second way in (see site-generator.ts): its small dungeon, the hidden door to it, and the talk of it. */
export function dropBackWay(p: Adventure, bx: Sidecar, id: string) {
  const built = bx.sites?.[id]?.built;
  if (!built?.back) return;
  const { back, rumours = [] } = built;
  p.dungeons = p.dungeons.filter((d) => d.id !== back) as Adventure["dungeons"];
  for (const l of p.dungeons.find((d) => d.id === id)?.levels ?? []) l.transitions = l.transitions.filter((t) => t.to_dungeon_id !== back);
  delete p.placement?.dungeons[back];
  delete p.town.travel_turns[back];
  forget(bx, "sites", back, `site:${back}`);
  undress(bx, back);
  const here = (e: BxEvent) => e.trigger.on === "cell" && e.trigger.dungeon === back;
  const gone = (bx.events ?? []).filter((e) => built.events.includes(e.id) && here(e)).map((e) => e.id);
  bx.events = (bx.events ?? []).filter((e) => !gone.includes(e.id));
  built.events = built.events.filter((e) => !gone.includes(e));
  const others = (list: Rumour[]) => list.filter((x) => !(rumours.includes(x.text) && x.flag?.key === siteBack(id)));
  if (bx.rumours) bx.rumours = others(bx.rumours);
  for (const [town, s] of Object.entries(bx.settlements ?? {})) {
    if (!s.rumours) continue;
    s.rumours = others(s.rumours);
    if (!s.rumours.length) delete s.rumours;
    if (!Object.keys(s).length) delete bx.settlements![town];
  }
  if (bx.settlements && !Object.keys(bx.settlements).length) delete bx.settlements;
  delete built.back;
  delete built.rumours;
}

/** Put a dungeon's way in on a hex. With the sidecar, a built site's second way in goes with it. */
export function placeSite(p: Adventure, dungeon: string, at: string, bx?: Sidecar) {
  const { region, placement } = need(p);
  if (!p.dungeons.some((d) => d.id === dungeon)) throw new Error(`There's no dungeon "${dungeon}".`);
  if (!isDry(region, at)) throw new Error("The way into a dungeon needs dry land.");
  placement.dungeons[dungeon] = { charted: true, shown_when: null, ...placement.dungeons[dungeon], at };
  const back = bx?.sites?.[dungeon]?.built.back;
  if (back && placement.dungeons[back]) placement.dungeons[back].at = at;
}

export function removeSite(p: Adventure, bx: Sidecar, dungeon: string) {
  const front = backOf(bx, dungeon);
  if (front) return dropBackWay(p, bx, front);
  dropBackWay(p, bx, dungeon);
  if (p.placement) delete p.placement.dungeons[dungeon];
  forget(bx, "sites", dungeon, `site:${dungeon}`);
}

// Named places -------------------------------------------------------------------------------------

type Dressed = "towns" | "sites" | "places";

/** Drop what the sidecar keeps for something that has left the map: its mark and its battlefield. */
function forget(bx: Sidecar, what: Dressed, key: string, field: string) {
  if (!bx.world) return;
  delete bx.world[what]?.[key];
  delete bx.world.battlefields?.[field];
  tidyWorld(bx);
}

function tidyWorld(bx: Sidecar) {
  const w = bx.world as Record<string, object | undefined> | undefined;
  if (!w) return;
  for (const [k, v] of Object.entries(w)) if (v && !Object.keys(v).length) delete w[k];
  if (!Object.keys(w).length) delete bx.world;
}

export function setMark(bx: Sidecar, what: Dressed, key: string, mark: MarkId | null) {
  const w: WorldDressing = (bx.world ??= {});
  if (mark) (w[what] ??= {})[key] = mark;
  else delete w[what]?.[key];
  tidyWorld(bx);
}

export const placeAt = (p: Adventure, at: string): HexSpec | undefined => p.setting?.region.places.find((x) => x.at === at);

/** Name a hex, or rename it. An empty name takes the place off the map, with all it says. */
export function namePlace(p: Adventure, bx: Sidecar, at: string, name: string) {
  const { region } = need(p);
  const was = placeAt(p, at);
  const now = name.trim();
  if (now === (was?.name ?? "")) return;
  if (!now) {
    region.places = region.places.filter((x) => x !== was);
    return forget(bx, "places", was!.name, `place:${was!.name}`);
  }
  // Marks and battlefields go by a place's name, and a lost party knows a place by it.
  const twin = region.places.find((x) => x.name === now);
  if (twin) throw new Error(`Hex ${twin.at} is called ${now} already. Give each place a name of its own.`);
  if (!was) return void region.places.push({ at, name: now, description: "", referee_notes: "", landmark_range: null });
  const w = bx.world;
  if (w?.places?.[was.name]) {
    w.places[now] = w.places[was.name]!;
    delete w.places[was.name];
  }
  const field = w?.battlefields?.[`place:${was.name}`];
  if (field) {
    w!.battlefields![`place:${now}`] = field;
    delete w!.battlefields![`place:${was.name}`];
  }
  was.name = now;
}

// Zones --------------------------------------------------------------------------------------------

export const zoneAt = (r: RegionSpec, at: string) => r.zones.find((z) => z.hexes.includes(at));
/** osrlib gives a zone no name of its own: its table's label is what the editor calls it. */
export const zoneName = (z: ZoneSpec) => z.table?.label || z.id;

export function addZone(p: Adventure, name: string, hexes: string[]): ZoneSpec {
  const { region } = need(p);
  if (!hexes.length) throw new Error("A zone needs at least one hex.");
  const zone: ZoneSpec = {
    id: freshId(
      name,
      region.zones.map((z) => z.id),
    ),
    hexes: [] as unknown as ZoneSpec["hexes"],
    chance_in_six: 1,
    table: null,
  };
  region.zones.push(zone);
  paintZone(p, null, zone.id, hexes);
  return region.zones.find((z) => z.id === zone.id)!;
}

/**
 * Put hexes in a zone, out of whichever zone had them, or with `id` null out of any. A zone that loses its
 * last hex is gone, since osrlib has no empty zones. Returns the names of those that went.
 */
export function paintZone(p: Adventure, bx: Sidecar | null, id: string | null, hexes: Iterable<string>): string[] {
  const { region } = need(p);
  const moved = new Set([...hexes].filter((at) => onMap(region, at)));
  const gone: ZoneSpec[] = [];
  for (const z of region.zones) {
    const kept = z.hexes.filter((at) => !moved.has(at));
    z.hexes = (z.id === id ? [...kept, ...moved].sort() : kept) as ZoneSpec["hexes"];
    if (!z.hexes.length) gone.push(z);
  }
  for (const z of gone) removeZone(p, bx, z.id);
  return gone.map(zoneName);
}

export function removeZone(p: Adventure, bx: Sidecar | null, id: string) {
  const { region } = need(p);
  region.zones = region.zones.filter((z) => z.id !== id);
  for (const r of bx ? allRumours(bx) : []) if (r.zone === id) delete r.zone;
  if (bx) tellOf(bx, id, null);
}

/** What the players' map would say of a zone, its name written over the middle of it. */
export function landOf(z: ZoneSpec): KnownLand {
  const spots = z.hexes.map((at) => [at, ...centre(at)] as const);
  const mid = [1, 2].map((i) => spots.reduce((n, s) => n + Number(s[i]), 0) / spots.length) as [number, number];
  const at = [...spots].sort((a, b) => Math.hypot(a[1] - mid[0], a[2] - mid[1]) - Math.hypot(b[1] - mid[0], b[2] - mid[1]))[0]![0];
  const low = z.table?.min_level ?? 1;
  return { name: zoneName(z), levels: [low, z.table?.max_level ?? low], at };
}

/** Have the players' map name a zone once they've heard of it, or with null never. */
export function tellOf(bx: Sidecar, id: string, land: KnownLand | null) {
  if (land) ((bx.world ??= {}).lands ??= {})[id] = land;
  else if (bx.world?.lands) delete bx.world.lands[id];
  tidyWorld(bx);
}

export const zoneRumours = (bx: Sidecar, id: string): Rumour[] => allRumours(bx).filter((r) => r.zone === id);

// What the party knows at the start ----------------------------------------------------------------

export function chart(p: Adventure, hexes: Iterable<string>, known: boolean) {
  const { region } = need(p);
  const { width, height } = sizeOf(region);
  const all = allHexes(width, height);
  const now = new Set(region.charted === "all" ? all : region.charted);
  for (const at of hexes)
    if (known) now.add(at);
    else now.delete(at);
  region.charted = now.size === all.length ? "all" : [...now].sort();
}

// Changing the map's size --------------------------------------------------------------------------

/**
 * Every place a module names one hex outside its region: call `put` with the hex and a way to change it. An
 * event for a whole list of hexes, like a zone's border scene, isn't tied to any of them.
 */
function eachHexNamed(p: Adventure, bx: Sidecar, put: (at: string, set: (at: string) => void) => void) {
  const walk = (x: unknown): void => {
    if (Array.isArray(x)) return x.forEach(walk);
    if (!x || typeof x !== "object") return;
    const o = x as Record<string, unknown>;
    if ((o.pattern_type === "hex_entered" || o.on === "hex") && typeof o.at === "string") put(o.at, (at) => (o.at = at));
    if (typeof o.hex === "string" && parseHex(o.hex)) put(o.hex, (at) => (o.hex = at));
    Object.values(o).forEach(walk);
  };
  walk([p.triggers, p.quests, p.dungeons, p.town, p.setting?.towns.map((t) => t.town), bx.events]);
}

/** The hexes a module's events, triggers and quests name. */
export function hexesNamed(p: Adventure, bx: Sidecar): string[] {
  const out: string[] = [];
  eachHexNamed(p, bx, (at) => out.push(at));
  return out;
}

/** Give the map a new size. `east` and `south` say which sides grow or shrink; the others stay put. */
export function resizeMap(p: Adventure, bx: Sidecar, width: number, height: number, east = true, south = true) {
  const { setting, region, placement } = need(p);
  if (width < 3 || height < 3 || width > MAX_SIDE || height > MAX_SIDE) throw new Error(`A map is 3 to ${MAX_SIDE} hexes each way.`);
  const was = sizeOf(region);
  // Even columns sit half a hex lower, so the map can only shift by twos: an odd column goes on the east.
  const dx = east ? 0 : Math.trunc((width - was.width) / 2) * 2;
  const dy = south ? 0 : height - was.height;
  const shift = (at: string): string | null => {
    const { col, row } = parseHex(at)!;
    const [c, r] = [col + dx, row + dy];
    return c < 1 || r < 1 || c > width || r > height ? null : hexAt(c, r);
  };
  const lost = (what: string, at: string) => new Error(`${what} at ${at} would be off the map. Move it first.`);
  for (const t of setting.towns) if (!shift(t.at)) throw lost(t.town.name, t.at);
  for (const [id, s] of Object.entries(placement.dungeons)) if (s && !shift(s.at)) throw lost(p.dungeons.find((d) => d.id === id)?.name ?? id, s.at);
  eachHexNamed(p, bx, (at) => {
    if (onMap(region, at) && !shift(at)) throw lost("An event or trigger", at);
  });

  const old = region.rows.map((r) => [...r]);
  // New land is like the nearest hex that was there, so a coast or a forest carries on.
  const near = (v: number, max: number) => Math.min(max, Math.max(1, v)) - 1;
  region.rows = Array.from({ length: height }, (_, y) => Array.from({ length: width }, (__, x) => old[near(y + 1 - dy, was.height)]![near(x + 1 - dx, was.width)]!).join("")) as RegionSpec["rows"];
  tidyLegend(region);
  cutRoutes(region, (at) => !shift(at));
  for (const r of region.routes) r.path = r.path.map((at) => shift(at)!) as RouteSpec["path"];
  for (const x of region.places.filter((x) => !shift(x.at))) forget(bx, "places", x.name, `place:${x.name}`);
  region.places = region.places.flatMap((x) => (shift(x.at) ? [{ ...x, at: shift(x.at)! }] : []));
  const keep = (l: readonly string[]) => l.map(shift).filter((x): x is string => !!x);
  for (const z of region.zones) z.hexes = keep(z.hexes) as ZoneSpec["hexes"];
  for (const z of region.zones.filter((z) => !z.hexes.length)) removeZone(p, bx, z.id);
  if (region.charted !== "all") region.charted = keep(region.charted);
  for (const t of setting.towns) t.at = shift(t.at)!;
  for (const s of Object.values(placement.dungeons)) if (s) s.at = shift(s.at)!;
  eachHexNamed(p, bx, (at, set) => shift(at) && set(shift(at)!));
  for (const e of bx.events ?? []) if (e.trigger.on === "hex" && typeof e.trigger.at !== "string") e.trigger.at = keep(e.trigger.at);
  for (const [id, x] of Object.entries(bx.world?.lands ?? {})) x.at = shift(x.at) ?? region.zones.find((z) => z.id === id)?.hexes[0] ?? hexAt(1, 1);
  const fields = bx.world?.battlefields;
  if (fields) {
    const next = Object.entries(fields).flatMap(([k, v]) => {
      if (!k.startsWith("hex:") || !parseHex(k.slice(4))) return [[k, v] as const];
      const at = shift(k.slice(4));
      return at ? [[`hex:${at}`, v] as const] : [];
    });
    bx.world!.battlefields = Object.fromEntries(next);
    tidyWorld(bx);
  }
}

// What happens on a hex ----------------------------------------------------------------------------

/** The events that start when the party comes to a hex, or by a button there. */
export const hexEvents = (bx: Sidecar, at: string): BxEvent[] =>
  (bx.events ?? []).filter(
    (e) => (e.trigger.on === "hex" && [e.trigger.at].flat().includes(at)) || (e.trigger.on === "action" && typeof e.trigger.where === "object" && "hex" in e.trigger.where && e.trigger.where.hex === at),
  );

/** The event for coming to a hex, made if there is none. */
export function arrivalEvent(bx: Sidecar, at: string, name: string): BxEvent {
  const events = (bx.events ??= []);
  const found = events.find((e) => e.trigger.on === "hex" && e.trigger.at === at);
  if (found) return found;
  const e: BxEvent = {
    id: freshId(
      name || `hex-${at}`,
      events.map((x) => x.id),
    ),
    name,
    trigger: { on: "hex", at },
    steps: [],
  };
  events.push(e);
  return e;
}

export type SpawnStep = Extract<Step, { do: "referee" }> & {
  command: { command_type: "spawn_monsters"; template_id: string; count_fixed?: number | null; count_dice?: string | null; distance_feet: number; stance?: string };
};
export const isSpawn = (s: Step): s is SpawnStep => s.do === "referee" && (s.command as { command_type: string }).command_type === "spawn_monsters";

/** Monsters that wait on a hex: they come after whatever the scene says, and before an "end" step. */
export function addSpawn(e: BxEvent, template_id: string): SpawnStep {
  const step = { do: "referee", command: { command_type: "spawn_monsters", template_id, count_fixed: 1, distance_feet: 240, aware: true, party_aware: true } } as unknown as SpawnStep;
  const end = e.steps.findIndex((s) => s.do === "end");
  e.steps.splice(end < 0 ? e.steps.length : end, 0, step);
  return step;
}

// The map as the party would draw it, if it knew everything ----------------------------------------

export function wholeChart(p: Adventure): ChartView {
  const { setting, region, placement } = need(p);
  const { width, height } = sizeOf(region);
  const routes = new Map<string, HexView["routes"]>();
  for (const r of region.routes)
    r.path.forEach((at, i) => {
      const directions = [r.path[i - 1], r.path[i + 1]].flatMap((n) => (n ? (directionTo(at, n, width, height) ?? []) : [])) as HexDirection[];
      if (directions.length) routes.set(at, [...(routes.get(at) ?? []), { kind: r.kind, name: r.name, directions: [...new Set(directions)] }] as HexView["routes"]);
    });
  const places = new Map(region.places.map((x) => [x.at, x]));
  const towns = new Map(setting.towns.map((t) => [t.at, t]));
  return {
    setting_id: setting.id,
    name: setting.name,
    width,
    height,
    hexes: allHexes(width, height).map((at) => {
      const terrain = terrainAt(region, at) ?? "clear";
      const place = places.get(at);
      const town = towns.get(at);
      const shore = terrain === "water" ? [] : HEX_DIRS.filter((d) => terrainAt(region, neighbour(at, d, width, height) ?? "") === "water");
      return { at, terrain, routes: routes.get(at) ?? [], shore, name: place?.name ?? "", description: place?.description ?? "", town_id: town?.id ?? null, town_name: town?.town.name ?? "" };
    }),
    sites: Object.entries(placement.dungeons).flatMap(([id, s]) => (s ? [{ adventure: p.name, dungeon_id: id, name: p.dungeons.find((d) => d.id === id)?.name ?? id, at: s.at }] : [])),
    piles: [],
  };
}

// Checks -------------------------------------------------------------------------------------------

export interface WorldNote {
  at?: string;
  zone?: string;
  path: string;
  message: string;
}

/** Where the party can walk from a hex: every dry hex that touches another. */
export function walkable(r: RegionSpec, from: string): Set<string> {
  const seen = new Set(isDry(r, from) ? [from] : []);
  for (const at of seen) for (const n of around(r, at)) if (isDry(r, n)) seen.add(n);
  return seen;
}

/** Where the party can get to from a hex, on foot and by ship: from any port it can walk to, whatever land the water touches. */
export function reachable(p: Adventure, bx: Sidecar, from: string): Set<string> {
  const { region, setting } = need(p);
  const seen = walkable(region, from);
  const ports = setting.towns.filter((t) => bx.settlements?.[t.id]?.port);
  const sea = new Set<string>();
  for (let was = -1; was !== seen.size;) {
    was = seen.size;
    for (const t of ports) if (seen.has(t.at)) for (const n of around(region, t.at)) if (!isDry(region, n)) sea.add(n);
    for (const at of sea)
      for (const n of around(region, at)) {
        if (!isDry(region, n)) sea.add(n);
        else if (!seen.has(n)) for (const x of walkable(region, n)) seen.add(x);
      }
  }
  return seen;
}

/** What osrlib allows but an author probably didn't mean. The zones' tables are checked in world-balance.ts. */
export function worldNotes(p: Adventure, bx: Sidecar): WorldNote[] {
  if (!p.setting || !p.placement) return [];
  const { setting, region, placement } = need(p);
  const out: WorldNote[] = [];
  const home = setting.towns.find((t) => t.id === placement.town) ?? setting.towns[0];
  const reach = reachable(p, bx, home.at);
  const far = `The party can't get there from ${home.town.name}: there's water all the way round, and no harbour to sail from.`;
  for (const t of setting.towns) {
    if (!reach.has(t.at)) out.push({ at: t.at, path: t.town.name, message: far });
    if (setting.towns.length > 1 && !region.routes.some((r) => r.kind === "road" && r.path.includes(t.at)) && !bx.settlements?.[t.id]?.port) out.push({ at: t.at, path: t.town.name, message: "No road goes to this town." });
  }
  for (const d of p.dungeons) {
    const s = placement.dungeons[d.id];
    if (!s) out.push({ path: d.name || d.id, message: "This dungeon isn't on the map, so the party can't get to it. Place it with the Dungeon tool." });
    else if (!reach.has(s.at)) out.push({ at: s.at, path: d.name || d.id, message: far });
  }
  for (const x of region.places) if (isDry(region, x.at) && !reach.has(x.at)) out.push({ at: x.at, path: x.name, message: far });
  for (const z of region.zones) if (z.chance_in_six !== 0 && !zoneRumours(bx, z.id).length) out.push({ at: z.hexes[0], zone: z.id, path: zoneName(z), message: "No rumour warns of this zone." });
  return out;
}
