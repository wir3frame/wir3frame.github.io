// The world editor (WILDERNESS-PLAN W4): the hex map with tools to paint land, roads, towns, zones and what's
// charted, and beside it a panel for the picked hex, the zones, the roads or the whole map. Every change goes
// through world-model.ts in one undo step; a drag is one change, made when the pointer lifts.
import type { Terrain, WanderingRow, WanderingTable, ZoneSpec } from "../engine/bxapi";
import { MAP_MARKS, type MarkId, markIcon } from "../art/map-marks";
import { h } from "../game/dom";
import { GROUND, TERRAIN_NAME } from "../hex/draw";
import type { BxEvent, Step } from "../module/sidecar";
import { battlefieldsPanel, openField } from "./battlefields";
import type { Ctx } from "./commands";
import { openEvent, picPicker, triggerText } from "./events";
import { area, button, check, field, num, row, section, select, text } from "./form";
import { addDungeon, payloadOf } from "./model";
import { BUDGET, type Foe, PARTY, RATINGS, type Rating, type Trial, average, foeOf, rate, rateRow, shares, tableNotes, tryDays, zoneMonsters } from "./world-balance";
import { type Climate, LAND_PLAN, type LandPlan, type Side, makeLand } from "./world-generator";
import { WorldMap, zoneColour } from "./world-map";
import {
  MAX_SIDE,
  type RouteKind,
  TERRAINS,
  type WorldNote,
  addSpawn,
  addTown,
  addZone,
  allHexes,
  arrivalEvent,
  backOf,
  brush,
  chart,
  eraseRoutes,
  hexEvents,
  hexesNamed,
  isDry,
  isSpawn,
  layRoute,
  lineTo,
  moveTown,
  namePlace,
  onMap,
  paintTerrain,
  paintZone,
  placeAt,
  placeSite,
  removeMap,
  removeSite,
  removeTown,
  removeZone,
  resizeMap,
  sameGround,
  setMark,
  sizeOf,
  startMap,
  terrainAt,
  wholeChart,
  worldNotes,
  landOf,
  tellOf,
  zoneAt,
  zoneName,
  zoneRumours,
} from "./world-model";

/** Ways out of this page. */
export interface WorldNav {
  events(): void;
  town(id: string): void;
  dungeon(id: string): void;
  /** A dungeon's own page, where the site builder is. */
  site(id: string): void;
}

type Tool = "select" | "land" | "fill" | "road" | "trail" | "river" | "erase" | "town" | "site" | "zone" | "chart";
const TOOLS: { id: Tool; label: string; key: string; tip: string }[] = [
  { id: "select", label: "Select", key: "v", tip: "Click a hex to describe it. Drag to move the map." },
  { id: "land", label: "Land", key: "b", tip: "Click or drag to paint terrain. Hexes with a town, a dungeon or a road on them can't be water." },
  { id: "fill", label: "Fill", key: "g", tip: "Click to repaint all the touching hexes of one terrain." },
  { id: "road", label: "Road", key: "r", tip: "Drag from hex to hex. Start where a road ends to carry it on." },
  { id: "trail", label: "Trail", key: "t", tip: "Drag from hex to hex. A trail keeps the party from getting lost, but is no quicker than the land." },
  { id: "river", label: "River", key: "w", tip: "Drag along the bank, on dry land. The party can follow a river without getting lost." },
  { id: "erase", label: "Erase ways", key: "x", tip: "Click or drag to take roads, trails and rivers off hexes." },
  { id: "town", label: "Town", key: "o", tip: "Click a hex for a new town." },
  { id: "site", label: "Dungeon", key: "e", tip: "Click the hex where the way into this dungeon is." },
  { id: "zone", label: "Zone", key: "z", tip: "Click or drag to put hexes in a zone. A hex is in one zone at most." },
  { id: "chart", label: "Charted", key: "c", tip: "Click or drag over what the party's map shows at the start. The rest is blank until they go there." },
];
type Tab = "hex" | "zones" | "ways" | "map";

// What the author is doing ------------------------------------------------------------------------

let ctx: Ctx;
let nav: WorldNav;
let tool: Tool = "select";
let tab: Tab = "map";
let selected: string | null = null;
let terrain: Terrain = "forest";
let reach = 0;
let site = "";
/** The zone being painted, "" for a new one, or null to take hexes out of their zones. */
let zone: string | null = "";
let known = true;
let showZones = true;
let showChart = false;
let addresses = true;
let land: LandPlan = { ...LAND_PLAN };
let size = { width: 16, height: 12, east: true, south: true };
let sized = "";
let trial: { zone: string; level: number; out: Trial } | null = null;
let flagged: WorldNote[] = [];
/** Whose module this is, so another one starts afresh. */
let whose: unknown = null;
/** Another page picked a hex to show, so the first look at a module's map keeps it. */
let asked = false;
let stroke: string[] = [];

const adventure = () => payloadOf(ctx.doc());
const region = () => adventure().setting!.region;

/** The picked hex, while the module has a map with it. */
export const selectedHex = (c: Ctx): string | null => {
  const r = payloadOf(c.doc()).setting?.region;
  return r && selected && onMap(r, selected) ? selected : null;
};

/** Show a hex or a zone, from the list of problems or another page. */
export function pickHex(at: string | null, zoneId?: string) {
  asked = true;
  if (at) selected = at;
  tab = zoneId ? "zones" : at ? "hex" : "map";
  if (zoneId) zone = zoneId;
  tool = "select";
}

// Monsters' numbers --------------------------------------------------------------------------------

const catalog = new Map<string, Foe | null>();
let asking = "";

export function foes(c: Ctx): Map<string, Foe> {
  const p = payloadOf(c.doc());
  const out = new Map([...catalog].flatMap(([id, f]) => (f ? [[id, f] as const] : [])));
  for (const m of [...(p.setting?.monsters ?? []), ...p.monsters]) out.set(m.id, foeOf(m));
  return out;
}

/** Ask the rules engine about monsters it hasn't told of yet. True when something new was learnt. */
export async function meet(c: Ctx, ids: string[]): Promise<boolean> {
  const fresh = ids.filter((id) => id && !catalog.has(id) && c.monsters.some((m) => m.id === id));
  await Promise.all(
    fresh.map(async (id) => {
      try {
        catalog.set(id, foeOf(await c.api.call("get_monster", { path: { monster_id: id } })));
      } catch {
        catalog.set(id, null);
      }
    }),
  );
  return fresh.length > 0;
}

const spawned = (c: Ctx) => (c.bx().events ?? []).flatMap((e) => (e.steps ?? []).filter(isSpawn).map((s) => s.command.template_id));

/** What looks wrong with the world, for the page's list of problems. */
export async function worldChecks(c: Ctx): Promise<WorldNote[]> {
  const p = payloadOf(c.doc());
  if (!p.setting) return [];
  await meet(c, [...zoneMonsters(p), ...spawned(c)]);
  const known = foes(c);
  return [...worldNotes(p, c.bx()), ...p.setting.region.zones.flatMap((z) => tableNotes(z, known))];
}

/** The hexes the problems name, to ring on the map. */
export function flagHexes(notes: WorldNote[]) {
  flagged = notes;
}

// The page -----------------------------------------------------------------------------------------

let board: { host: HTMLElement; map: WorldMap; tip: HTMLElement } | null = null;
let sideTop = 0;

export function worldPage(c: Ctx, n: WorldNav): HTMLElement[] {
  ctx = c;
  nav = n;
  if (whose !== c.project()) {
    whose = c.project();
    if (!asked) [selected, tab, zone] = [null, "map", ""];
    [tool, trial, stroke, flagged] = ["select", null, [], []];
  }
  asked = false;
  const p = adventure();
  if (!p.setting) return [h("h2", { textContent: "World map" }), newMapForm()];
  const r = region();
  if (selected && !onMap(r, selected)) selected = null;
  if (zone && !r.zones.some((z) => z.id === zone)) zone = "";
  if (!p.dungeons.some((d) => d.id === site)) site = p.dungeons.find((d) => !p.placement!.dungeons[d.id])?.id ?? p.dungeons[0]?.id ?? "";
  const wanted = [...zoneMonsters(p), ...spawned(c)];
  if (asking !== wanted.join()) {
    asking = wanted.join();
    void meet(c, wanted).then((news) => news && c.render());
  }
  const side = h(
    "div",
    { class: "wm-side" },
    tabs(),
    ...(tab === "hex" ? hexPanel() : tab === "zones" ? zonesPanel() : tab === "ways" ? waysPanel() : mapPanel()).filter((x): x is HTMLElement => !!x),
  );
  side.addEventListener("scroll", () => (sideTop = side.scrollTop));
  requestAnimationFrame(() => (side.scrollTop = sideTop));
  const page = [toolbar(), h("div", { class: "wm" }, mapBox(), side), ...[battlefieldsPanel(ctx)].filter((x): x is HTMLElement => !!x)];
  drawMap();
  // The page isn't in the document yet, so a map seen for the first time waits to know its room.
  requestAnimationFrame(() => board?.map.settle());
  return page;
}

function setTab(t: Tab) {
  if (t !== tab) sideTop = 0;
  tab = t;
}

function tabs(): HTMLElement {
  const names: [Tab, string][] = [
    ["hex", selected ? `Hex ${selected}` : "Hex"],
    ["zones", `Zones (${region().zones.length})`],
    ["ways", `Ways (${region().routes.length})`],
    ["map", "Whole map"],
  ];
  return h(
    "div",
    { class: "wm-tabs", role: "tablist" },
    ...names.map(([id, label]) =>
      h("button", {
        type: "button",
        role: "tab",
        "aria-selected": String(tab === id),
        class: `small quiet${tab === id ? " active" : ""}`,
        textContent: label,
        onclick: () => (setTab(id), ctx.render()),
      }),
    ),
  );
}

function mapBox(): HTMLElement {
  if (!board) {
    const host = h("div", { class: "wm-map" });
    const map = new WorldMap(host, { pick, hover, stroke: onStroke });
    const tip = h("div", { class: "hx-tip", hidden: true });
    const tools = h(
      "div",
      { class: "hx-tools" },
      h("button", { type: "button", textContent: "+", title: "Zoom in", "aria-label": "Zoom in", onclick: () => map.zoom(1.3) }),
      h("button", { type: "button", textContent: "−", title: "Zoom out", "aria-label": "Zoom out", onclick: () => map.zoom(1 / 1.3) }),
      h("button", { type: "button", textContent: "⤢", title: "Show the whole map", "aria-label": "Show the whole map", onclick: () => map.fit() }),
    );
    host.append(tip, tools);
    board = { host, map, tip };
  }
  return board.host;
}

function drawMap() {
  if (!board) return;
  const p = adventure();
  const r = region();
  const { width, height } = sizeOf(r);
  const charted = new Set(r.charted === "all" ? [] : r.charted);
  const place = selected && tab === "hex" ? placeAt(p, selected) : undefined;
  const range = place?.landmark_range;
  board.map.draw(wholeChart(p), ctx.bx().world, {
    zones: showZones || tool === "zone" || tab === "zones" ? r.zones.map((z, i) => ({ hexes: z.hexes, colour: zoneColour(i), name: zoneName(z), active: z.id === zone })) : [],
    unknown: (showChart || tool === "chart") && r.charted !== "all" ? allHexes(width, height).filter((at) => !charted.has(at)) : [],
    selected,
    seenFrom: place && range ? brush(r, place.at, range) : [],
    flagged: flagged.flatMap((n) => (n.at && !n.zone && onMap(r, n.at) ? [n.at] : [])),
    addresses,
  });
  board.host.dataset.tool = tool;
}

function hover(at: string | null) {
  if (!board) return;
  board.map.light(at);
  board.tip.hidden = !at;
  if (!at || !adventure().setting) return;
  const p = adventure();
  const t = terrainAt(region(), at);
  const here = [p.setting!.towns.find((x) => x.at === at)?.town.name, ...p.dungeons.filter((d) => p.placement!.dungeons[d.id]?.at === at).map((d) => d.name), placeAt(p, at)?.name];
  const z = zoneAt(region(), at);
  board.tip.textContent = [`${at} ${t ? TERRAIN_NAME[t] : ""}`, ...here.filter(Boolean), z ? `Zone: ${zoneName(z)}` : ""].filter(Boolean).join(" · ");
}

// Drawing on the map -------------------------------------------------------------------------------

function pick(at: string) {
  const p = adventure();
  if (tool === "town" || tool === "site") {
    ctx.change(() => {
      if (tool === "town") addTown(p, at, "New village");
      else placeSite(p, site, at, ctx.bx());
      // One click, one town: the next click picks a hex.
      tool = "select";
      selected = at;
      setTab("hex");
    });
    return;
  }
  selected = at;
  if (tab !== "hex") setTab("hex");
  sideTop = 0;
  ctx.render();
}

const isWay = (t: Tool): t is RouteKind => t === "road" || t === "trail" || t === "river";

function onStroke(phase: "down" | "move" | "up" | "cancel", at: string | null): boolean {
  if (tool === "select" || tool === "town" || tool === "site") return false;
  const r = region();
  if (phase === "down") {
    if (!at) return false;
    stroke = [];
    cover(at);
    return true;
  }
  if (phase === "move") {
    if (at && at !== stroke.at(-1)) cover(at);
    return true;
  }
  const hexes = stroke;
  stroke = [];
  board!.map.clearStroke();
  if (phase === "cancel" || !hexes.length) return true;
  const p = adventure();
  const painted = [...new Set(hexes.flatMap((x) => brush(r, x, tool === "fill" ? 0 : reach)))];
  ctx.change(() => {
    let kept: string[] = [];
    if (isWay(tool)) layRoute(p, tool, hexes);
    else if (tool === "land") kept = paintTerrain(p, painted, terrain);
    else if (tool === "fill") kept = paintTerrain(p, sameGround(r, hexes[0]!), terrain);
    else if (tool === "erase") eraseRoutes(p, painted);
    else if (tool === "chart") chart(p, painted, known);
    else if (tool === "zone") {
      if (zone === "") {
        const named = addZone(p, `Zone ${r.zones.length + 1}`, painted);
        named.table = newTable(named.id, `Zone ${r.zones.length}`, 1, 3);
        zone = named.id;
      } else {
        const gone = paintZone(p, ctx.bx(), zone, painted);
        if (gone.length) ctx.status(`${gone.join(" and ")} lost its last hex, so it's gone. Undo brings it back.`);
      }
      setTab("zones");
    }
    if (kept.length) ctx.status(`${kept.length === 1 ? `Hex ${kept[0]} stays` : `${kept.length} hexes stay`} dry: a town, a dungeon or a road, trail or river is there.`);
  });
  return true;
}

function cover(at: string) {
  const r = region();
  const last = stroke.at(-1);
  if (isWay(tool)) {
    // Going back over the last hex takes it up again.
    if (stroke.length > 1 && stroke.at(-2) === at) stroke.pop();
    else stroke.push(...(last ? lineTo(r, last, at) : [at]));
    board!.map.trace(stroke, tool);
    return;
  }
  if (tool === "fill") stroke = [at];
  else stroke.push(...(last ? lineTo(r, last, at) : [at]));
  const hexes = tool === "fill" ? sameGround(r, at) : [...new Set(stroke.flatMap((x) => brush(r, x, reach)))];
  const i = region().zones.findIndex((z) => z.id === zone);
  board!.map.stain(
    hexes,
    tool === "land" || tool === "fill" ? GROUND[terrain] : tool === "zone" && zone !== null ? zoneColour(i < 0 ? r.zones.length : i) : tool === "chart" && known ? "#f1ce89" : "#20303a",
  );
}

function takeUp(t: Tool) {
  tool = t;
  // The Dungeon tool starts with one that has yet to be placed.
  const p = adventure();
  if (t === "site") site = p.dungeons.find((d) => !p.placement!.dungeons[d.id])?.id ?? site;
}

/** The tools' keys, while this page is open. */
export function worldKey(k: string): boolean {
  const t = TOOLS.find((x) => x.key === k);
  if (!t || !ctx || !adventure().setting) return false;
  takeUp(t.id);
  ctx.render();
  return true;
}

function toolbar(): HTMLElement {
  const p = adventure();
  const now = TOOLS.find((t) => t.id === tool)!;
  const pickTool = (t: Tool) => {
    takeUp(t);
    ctx.render();
  };
  const again =
    <T>(set: (v: T) => void) =>
    (v: T) => {
      set(v);
      ctx.render();
    };
  const width = () =>
    field(
      "Brush",
      select<string>(
        [
          ["0", "1 hex"],
          ["1", "3 across"],
          ["2", "5 across"],
          ["3", "7 across"],
        ],
        String(reach),
        again((v) => (reach = Number(v))),
      ),
    );
  const options: (HTMLElement | null)[] =
    tool === "land" || tool === "fill"
      ? [
          h(
            "div",
            { class: "wm-lands", role: "radiogroup", "aria-label": "Terrain" },
            ...TERRAINS.map((t) =>
              h(
                "button",
                { type: "button", role: "radio", "aria-checked": String(t === terrain), class: `small wm-land${t === terrain ? " active" : ""}`, onclick: () => ((terrain = t), ctx.render()) },
                h("i", { style: `background:${GROUND[t]}` }),
                TERRAIN_NAME[t],
              ),
            ),
          ),
          tool === "land" ? width() : null,
        ]
      : tool === "erase"
        ? [width()]
        : tool === "site"
          ? [
              field(
                "Which",
                select<string>(
                  p.dungeons.map((d) => [d.id, `${d.name || d.id}${p.placement!.dungeons[d.id] ? "" : " (not on the map)"}`]),
                  site,
                  again((v) => (site = v)),
                ),
              ),
            ]
          : tool === "zone"
            ? [
                field(
                  "Zone",
                  select<string>(
                    [["", "A new zone"], ...region().zones.map((z) => [z.id, zoneName(z)] as [string, string]), ["-", "None: take hexes out"]],
                    zone ?? "-",
                    again((v) => (zone = v === "-" ? null : v)),
                  ),
                ),
                width(),
              ]
            : tool === "chart"
              ? [
                  field(
                    "Paint",
                    select<string>(
                      [
                        ["yes", "On the party's map"],
                        ["no", "Blank"],
                      ],
                      known ? "yes" : "no",
                      again((v) => (known = v === "yes")),
                    ),
                  ),
                  width(),
                ]
              : [];
  return h(
    "div",
    { class: "wm-bar" },
    h(
      "div",
      { class: "ed-tools", role: "toolbar", "aria-label": "Map tools" },
      ...TOOLS.map((t) =>
        h("button", {
          type: "button",
          class: `tool${t.id === tool ? " active" : ""}`,
          title: `${t.tip} (${t.key.toUpperCase()})`,
          "aria-pressed": String(t.id === tool),
          textContent: t.label,
          onclick: () => pickTool(t.id),
        }),
      ),
    ),
    h(
      "div",
      { class: "wm-options" },
      ...options.filter((x): x is HTMLElement => !!x),
      h("span", { class: "dim small grow", textContent: `${now.tip}${tool === "select" ? "" : " The right button moves the map."}` }),
      check(
        "Zones",
        showZones,
        again((v) => (showZones = v)),
      ),
      check(
        "What's charted",
        showChart,
        again((v) => (showChart = v)),
        "Darken what the party's map doesn't show at the start.",
      ),
      check(
        "Addresses",
        addresses,
        again((v) => (addresses = v)),
      ),
    ),
  );
}

// A new map ----------------------------------------------------------------------------------------

const number = (label: string, value: number, set: (v: number) => void, min: number, max: number, hint?: string) =>
  field(
    label,
    num(value, (v) => set(v ?? value), { min, max }),
    hint,
  );

function newMapForm(): HTMLElement {
  return h(
    "div",
    { class: "wm-new" },
    h("p", { textContent: "This adventure has no map: the party goes straight from its town to its dungeons. Give it a map of six-mile hexes, and they travel over it instead." }),
    row(
      number("Hexes across", size.width, (v) => (size.width = v), 3, MAX_SIDE),
      number("Hexes down", size.height, (v) => (size.height = v), 3, MAX_SIDE),
    ),
    h("p", { class: "dim small", textContent: "Good road takes a party about four hexes in a day, so 16 by 12 is five or six days' walk from corner to corner. You can change the size later." }),
    landForm(),
    row(
      button("Make the map with this land", () => ctx.change(() => (startMap(ctx.doc(), size, ctx.bx()), makeLand(adventure(), land), begun())), "primary small"),
      button("Start with plain grass", () => ctx.change(() => (startMap(ctx.doc(), size, ctx.bx()), begun()))),
    ),
  );
}

function begun() {
  setTab("map");
  selected = null;
  ctx.status("The town is in the middle, with the dungeons a little way off. Pick a hex to describe it.", "ok");
}

function landForm(): HTMLElement {
  const sides: Side[] = ["north", "east", "south", "west"];
  const share = (label: string, key: "heights" | "wet") =>
    field(
      label,
      select<string>(
        [
          ["0.1", "a little"],
          ["0.3", "some"],
          ["0.4", "plenty"],
          ["0.6", "most of it"],
        ],
        String(land[key]),
        (v) => (land[key] = Number(v)),
      ),
    );
  return h(
    "div",
    { class: "wm-form" },
    field("Sea on the", row(...sides.map((s) => check(s, land.coast.includes(s), (on) => (land.coast = sides.filter((x) => (x === s ? on : land.coast.includes(x))))))) as HTMLElement),
    row(
      field(
        "Climate",
        select<Climate>(
          [
            ["mild", "Mild"],
            ["cold", "Cold and bare"],
            ["hot", "Hot: desert and jungle"],
          ],
          land.climate,
          (v) => (land.climate = v),
        ),
      ),
      number("Rivers", land.rivers, (v) => (land.rivers = v), 0, 12),
    ),
    row(
      share("Hills and mountains", "heights"),
      share("Woods and marsh", "wet"),
      number("Seed", land.seed, (v) => (land.seed = v), 0, 999999, "The same number gives the same land."),
    ),
  );
}

// The whole map ------------------------------------------------------------------------------------

function mapPanel(): (HTMLElement | null)[] {
  const p = adventure();
  const s = p.setting!;
  const r = s.region;
  const now = sizeOf(r);
  const key = `${now.width}x${now.height}`;
  if (sized !== key) {
    sized = key;
    size = { ...size, ...now };
  }
  const change = (fn: () => void) => ctx.change(fn);
  return [
    field(
      "Name",
      text(s.name, (v) => change(() => void (s.name = v.trim() || s.name))),
    ),
    row(
      field(
        "Dawn",
        num(s.dawn_hour, (v) => change(() => void (s.dawn_hour = v ?? 6)), { min: 0, max: 23 }),
      ),
      field(
        "Dusk",
        num(s.dusk_hour, (v) => change(() => void (s.dusk_hour = v ?? 18)), { min: 0, max: 23 }),
      ),
    ),
    section(
      "Towns and dungeons",
      true,
      ...s.towns.map((t) => jump(`${t.town.name}${t.id === p.placement!.town ? " (where the party starts)" : ""}`, t.at)),
      ...p.dungeons.map((d) => jump(d.name || d.id, p.placement!.dungeons[d.id]?.at ?? null)),
    ),
    section(`Named places (${r.places.length})`, false, ...r.places.map((x) => jump(x.name, x.at)), r.places.length ? null : h("p", { class: "dim small", textContent: "Pick a hex and name it." })),
    section(
      "What the party's map shows",
      false,
      h("p", { class: "dim small", textContent: r.charted === "all" ? "All of it." : `${r.charted.length} of ${now.width * now.height} hexes. Paint more with the Charted tool.` }),
      row(
        button("All of it", () => change(() => void (r.charted = "all"))),
        button("Only round the first town", () => change(() => void (r.charted = brush(r, s.towns.find((t) => t.id === p.placement!.town)!.at, 1).sort()))),
        button("Roads and trails too", () =>
          change(() =>
            chart(
              p,
              r.routes.filter((x) => x.kind !== "river").flatMap((x) => x.path),
              true,
            ),
          ),
        ),
      ),
    ),
    section(
      "Size",
      false,
      row(
        number("Hexes across", size.width, (v) => (size.width = v), 3, MAX_SIDE),
        number("Hexes down", size.height, (v) => (size.height = v), 3, MAX_SIDE),
      ),
      row(
        field(
          "Add or cut on the",
          select<string>(
            [
              ["east", "east side"],
              ["west", "west side"],
            ],
            size.east ? "east" : "west",
            (v) => (size.east = v === "east"),
          ),
        ),
        field(
          "and the",
          select<string>(
            [
              ["south", "south side"],
              ["north", "north side"],
            ],
            size.south ? "south" : "north",
            (v) => (size.south = v === "south"),
          ),
        ),
      ),
      button("Change the size", () => change(() => resizeMap(p, ctx.bx(), size.width, size.height, size.east, size.south))),
      h("p", { class: "dim small", textContent: "Everything keeps its place on the land, so its address changes when the north or west side moves. The west side moves two columns at a time." }),
    ),
    section(
      "Make new land",
      false,
      landForm(),
      button("Make the land", () => change(() => makeLand(p, land, hexesNamed(p, ctx.bx())))),
      button("Another like it", () => change(() => ((land = { ...land, seed: land.seed + 1 }), makeLand(p, land, hexesNamed(p, ctx.bx())))), "quiet small"),
      h("p", { class: "dim small", textContent: "Draws new terrain and rivers over the whole map. Towns, dungeons, roads, trails, places and zones stay." }),
    ),
    button(
      "Take the map away",
      () => confirm("Take the whole map away? The party will go straight from the first town to the dungeons.") && change(() => removeMap(ctx.doc(), ctx.bx())),
      "quiet small danger",
    ),
  ];
}

const jump = (label: string, at: string | null) =>
  h(
    "button",
    { type: "button", class: "tree-item ed-li", disabled: !at, onclick: () => (pickHex(at), board?.map.centreOn(at), ctx.render()) },
    h("span", { textContent: label }),
    h("small", { class: "dim", textContent: at ? `Hex ${at}` : "Not on the map: place it with the Dungeon tool" }),
  );

// Roads, trails and rivers -------------------------------------------------------------------------

function waysPanel(): HTMLElement[] {
  const r = region();
  if (!r.routes.length) return [h("p", { class: "dim", textContent: "No roads, trails or rivers yet. Pick Road, Trail or River and drag from hex to hex." })];
  return r.routes.map((w, i) =>
    h(
      "div",
      { class: "ed-card" },
      row(
        select<RouteKind>(["road", "trail", "river"], w.kind, (v) => ctx.change(() => void (w.kind = v))),
        text(w.name, (v) => ctx.change(() => void (w.name = v.trim())), "no name"),
        button("✕", () => ctx.change(() => void r.routes.splice(i, 1)), "quiet small"),
      ),
      h("small", { class: "dim", textContent: `${w.path.length} hexes, from ${w.path[0]} to ${w.path.at(-1)}` }),
    ),
  );
}

// One hex ------------------------------------------------------------------------------------------

/** The map marks for one kind of thing, with those of the other kinds after them. */
function markPicker(kind: "settlement" | "site" | "place", value: MarkId | undefined, usual: MarkId | null, set: (m: MarkId | null) => void): HTMLElement {
  const order = [...MAP_MARKS].filter((m) => m.id !== "unknown").sort((a, b) => Number(b.kind === kind) - Number(a.kind === kind));
  const now = value ?? usual;
  return h(
    "div",
    { class: "wm-marks", role: "radiogroup", "aria-label": "Map mark" },
    usual ? null : h("button", { type: "button", role: "radio", "aria-checked": String(!now), title: "No mark, only the name", class: now ? "" : "on", textContent: "Aa", onclick: () => set(null) }),
    ...order.map((m) =>
      h("button", {
        type: "button",
        role: "radio",
        "aria-checked": String(now === m.id),
        title: m.name,
        "aria-label": m.name,
        class: now === m.id ? "on" : "",
        innerHTML: markIcon(m.id, 34),
        onclick: () => set(m.id === usual ? null : (m.id as MarkId)),
      }),
    ),
  );
}

function hexPanel(): (HTMLElement | null)[] {
  if (!selected) return [h("p", { class: "dim", textContent: "Pick a hex on the map with Select." })];
  const at = selected;
  const p = adventure();
  const s = p.setting!;
  const r = s.region;
  const bx = ctx.bx();
  const change = (fn: () => void) => ctx.change(fn);
  const place = placeAt(p, at);
  const town = s.towns.find((t) => t.at === at);
  const sites = p.dungeons.filter((d) => p.placement!.dungeons[d.id]?.at === at);
  const z = zoneAt(r, at);
  const dry = isDry(r, at);
  const move = (what: string, to: (hex: string) => void) => {
    const hex = prompt(`Move ${what} to which hex?`, at)?.trim();
    if (!hex || hex === at) return;
    change(() => {
      if (!onMap(r, hex)) throw new Error(`There's no hex ${hex} on this map.`);
      to(hex);
      selected = hex;
    });
  };
  return [
    row(
      field(
        "Terrain",
        select<Terrain>(
          TERRAINS.map((t) => [t, TERRAIN_NAME[t]]),
          terrainAt(r, at) ?? "clear",
          (v) => change(() => void (paintTerrain(p, [at], v).length && ctx.status("Something stands on this hex or runs through it, so it can't be water.", "bad"))),
        ),
      ),
      z ? button(`Zone: ${zoneName(z)}`, () => (pickHex(at, z.id), ctx.render()), "quiet small") : h("small", { class: "dim", textContent: "In no zone" }),
    ),
    section(
      "Name and description",
      true,
      field(
        "Name",
        text(place?.name ?? "", (v) => change(() => namePlace(p, bx, at, v)), town ? "a second name, if it needs one" : "no name"),
        place ? "Clear the name to take the place off the map." : "Name the hex to describe it.",
      ),
      place
        ? field(
            "Description",
            area(place.description, (v) => change(() => void (place.description = v)), 3),
            "Players read it once the hex is on their map.",
          )
        : null,
      place
        ? field(
            "Referee's notes",
            area(place.referee_notes, (v) => change(() => void (place.referee_notes = v)), 2),
          )
        : null,
      place ? check("A landmark", place.landmark_range !== null, (on) => change(() => void (place.landmark_range = on ? 2 : null)), "A party that can see it can't get lost walking toward it.") : null,
      place && place.landmark_range !== null
        ? field(
            "Seen from (hexes away)",
            num(place.landmark_range, (v) => change(() => void (place.landmark_range = v ?? 1)), { min: 0, max: MAX_SIDE }),
            "0: only on its own hex.",
          )
        : null,
      place
        ? field(
            "Map mark",
            markPicker("place", bx.world?.places?.[place.name], null, (m) => change(() => setMark(bx, "places", place.name, m))),
          )
        : null,
    ),
    town
      ? section(
          `Town: ${town.town.name}`,
          true,
          field(
            "Name",
            text(town.town.name, (v) => change(() => void (town.town.name = v.trim() || town.town.name))),
          ),
          field(
            "Description",
            area(town.town.description, (v) => change(() => void (town.town.description = v)), 3),
          ),
          field(
            "Map mark",
            markPicker("settlement", bx.world?.towns?.[town.id], "town", (m) => change(() => setMark(bx, "towns", town.id, m))),
          ),
          check("The party starts here", p.placement!.town === town.id, () => change(() => void (p.placement!.town = town.id))),
          row(
            button("Build it, or change what's in it…", () => nav.town(town.id), "quiet small"),
            button("Move…", () => move(town.town.name, (hex) => moveTown(p, town.id, hex)), "quiet small"),
            s.towns.length > 1 ? button("Remove", () => confirm(`Take ${town.town.name} off the map?`) && change(() => removeTown(p, bx, town.id)), "quiet small danger") : null,
          ),
        )
      : null,
    ...sites.map((d) => {
      const where = p.placement!.dungeons[d.id]!;
      return section(
        `Dungeon: ${d.name || d.id}`,
        true,
        check("On the party's map from the start", where.charted, (on) => change(() => void (where.charted = on)), "Otherwise the party finds it by coming to this hex."),
        field(
          "Map mark",
          markPicker("site", bx.world?.sites?.[d.id], "dungeon", (m) => change(() => setMark(bx, "sites", d.id, m))),
        ),
        row(
          button("Open the dungeon", () => nav.dungeon(d.id), "quiet small"),
          backOf(bx, d.id) ? null : button(bx.sites?.[d.id] ? "Build it again…" : "Build it…", () => nav.site(d.id), "quiet small"),
          button("Move…", () => move(d.name || d.id, (hex) => placeSite(p, d.id, hex, bx)), "quiet small"),
          button("Take off the map", () => change(() => removeSite(p, bx, d.id)), "quiet small danger"),
        ),
      );
    }),
    dry && !town ? button("+ A town here", () => change(() => void addTown(p, at, "New village")), "quiet small") : null,
    ...(dry ? p.dungeons.filter((d) => !p.placement!.dungeons[d.id]).map((d) => button(`+ The way into ${d.name || d.id} here`, () => change(() => placeSite(p, d.id, at, bx)), "quiet small")) : []),
    dry
      ? button(
          "+ A new site here",
          () => {
            let made = "";
            change(() => {
              made = addDungeon(ctx.doc(), "New dungeon").id;
              placeSite(p, made, at, bx);
            });
            if (made) nav.site(made);
          },
          "quiet small",
        )
      : null,
    dry ? scenePanel(at, place?.name || town?.town.name || "") : null,
    dry
      ? section(
          "Battlefield",
          false,
          h("p", { class: "dim small", textContent: "A fight here is on ground made for the terrain. Draw a field of your own for a place that matters: it opens under the map." }),
          button(fieldFor(at) in (bx.world?.battlefields ?? {}) ? "Open its battlefield" : "Draw a battlefield", () => openField(ctx, fieldFor(at)), "quiet small"),
        )
      : null,
  ];
}

/** The key a hex's battlefield goes under. The game looks for a place first, then a dungeon's door, a town, and the hex. */
function fieldFor(at: string): string {
  const p = adventure();
  const place = placeAt(p, at);
  const site = Object.entries(p.placement!.dungeons).find(([, s]) => s?.at === at)?.[0];
  const town = p.setting!.towns.find((t) => t.at === at);
  return place ? `place:${place.name}` : site ? `site:${site}` : town ? `town:${town.id}` : `hex:${at}`;
}

/** What meets the party on a hex: words and a picture, then monsters. Anything longer is the event editor's. */
function scenePanel(at: string, name: string): HTMLElement {
  const bx = ctx.bx();
  const change = (fn: () => void) => ctx.change(fn);
  const events = hexEvents(bx, at);
  // A scene for a list of hexes, like a border's, belongs to no one of them.
  const e = events.find((x) => x.trigger.on === "hex" && typeof x.trigger.at === "string");
  const others = events.filter((x) => x !== e);
  const scene = e?.steps.find((s): s is Extract<Step, { do: "text" }> => s.do === "text");
  const make = () => arrivalEvent(bx, at, name ? `Coming to ${name}` : `Hex ${at}`);
  const open = (ev: BxEvent) => {
    openEvent(ev.id);
    nav.events();
  };
  const more = e ? e.steps.filter((s) => s !== scene && !isSpawn(s)).length : 0;
  return section(
    "When the party comes here",
    true,
    e ? null : h("p", { class: "dim small", textContent: "Nothing special happens." }),
    scene
      ? field(
          "They read",
          area(scene.text, (v) => change(() => void (scene.text = v)), 4),
        )
      : null,
    scene
      ? field(
          "Title",
          text(scene.title ?? "", (v) => change(() => (v.trim() ? void (scene.title = v.trim()) : void delete scene.title))),
        )
      : null,
    scene
      ? field(
          "Picture",
          picPicker(ctx, scene.pic, (pic) => change(() => (pic ? void (scene.pic = pic) : void delete scene.pic))),
        )
      : null,
    ...(e?.steps ?? []).flatMap((st) => (isSpawn(st) ? [spawnCard(e!, st, at)] : [])),
    more ? h("p", { class: "dim small", textContent: `${more} more step${more === 1 ? "" : "s"} in the event.` }) : null,
    e ? check("Every time they come, not only the first", !!e.repeatable, (on) => change(() => (on ? void (e.repeatable = true) : void delete e.repeatable))) : null,
    row(
      scene ? null : button("+ A scene", () => change(() => void make().steps.unshift({ do: "text", title: name, text: "Describe what the party sees." }))),
      button("+ Monsters", () => change(() => void addSpawn(make(), ctx.monsters.find((m) => m.id === "goblin")?.id ?? ctx.monsters[0]?.id ?? ""))),
      e ? button("Open the event…", () => open(e), "quiet small") : null,
      e ? button("Remove", () => change(() => void (bx.events = bx.events!.filter((x) => x !== e))), "quiet small danger") : null,
    ),
    ...others.map((x) =>
      h(
        "button",
        { type: "button", class: "tree-item ed-li", onclick: () => open(x) },
        h("span", { textContent: x.name || x.id }),
        h("small", { class: "dim", textContent: triggerText(x.trigger, ctx) }),
      ),
    ),
  );
}

const monsterOptions = (): [string, string][] => {
  const p = adventure();
  return [...[...(p.setting?.monsters ?? []), ...p.monsters].map((m) => [m.id, `${m.name} (this adventure)`] as [string, string]), ...ctx.monsters.map((m) => [m.id, m.name] as [string, string])];
};

function badge(r: Rating, title: string): HTMLElement {
  return h("span", { class: `wm-rate ${r.toLowerCase()}`, title, textContent: r });
}

/** The levels a hex is meant for: its zone's, or the adventure's. */
function levelsAt(at: string): [number, number] {
  const t = zoneAt(region(), at)?.table;
  const party = adventure().party;
  const low = t?.min_level ?? party?.min_level ?? 1;
  return [low, Math.max(low, t?.max_level ?? party?.max_level ?? low)];
}

function spawnCard(e: BxEvent, st: Extract<Step, { do: "referee" }>, at: string): HTMLElement {
  if (!isSpawn(st)) return h("div");
  const c = st.command;
  const change = (fn: () => void) => ctx.change(fn);
  const count = c.count_fixed != null ? String(c.count_fixed) : (c.count_dice ?? "1");
  const foe = foes(ctx).get(c.template_id);
  const [low] = levelsAt(at);
  const hd = foe ? foe.hd * average(count) : 0;
  return h(
    "div",
    { class: "ed-card" },
    row(
      field(
        "Monster",
        select<string>(monsterOptions(), c.template_id, (v) => change(() => void (c.template_id = v))),
      ),
      field(
        "How many",
        text(count, (v) => change(() => setCount(c, v)), "3 or 1d6"),
      ),
    ),
    row(
      field(
        "Distance (feet)",
        num(c.distance_feet, (v) => change(() => void (c.distance_feet = v ?? 240)), { min: 10, max: 2000 }),
      ),
      field(
        "Mood",
        select<string>(
          [
            ["", "rolled"],
            ["friendly", "friendly"],
            ["indifferent", "indifferent"],
            ["uncertain", "uncertain"],
            ["hostile", "hostile"],
            ["attacks", "attacking"],
          ],
          c.stance ?? "",
          (v) => change(() => (v ? void (c.stance = v) : void delete c.stance)),
        ),
      ),
    ),
    row(
      foe ? badge(rate(hd, low, foe.perils.length), `${hd.toFixed(1)} Hit Dice against ${PARTY} characters of level ${low}`) : null,
      h("small", { class: "dim grow", textContent: foe ? `for a party of level ${low}${foe.perils.length ? `, with ${foe.perils.join(" and ")}` : ""}` : "" }),
      button("✕", () => change(() => void (e.steps = e.steps.filter((x) => x !== st))), "quiet small"),
    ),
  );
}

function setCount(c: { count_fixed?: number | null; count_dice?: string | null }, v: string) {
  const n = v.trim();
  if (!/^(\d+|\d*d\d+\s*([-+*]\s*\d+)?)$/i.test(n) || Number(n) === 0) throw new Error("Say how many as a number, such as 3, or as dice, such as 1d6.");
  const fixed = /^\d+$/.test(n);
  c.count_fixed = fixed ? Number(n) : null;
  c.count_dice = fixed ? null : n;
}

// Zones --------------------------------------------------------------------------------------------

const STARTERS: [string, string, string][] = [
  ["Bandits", "bandit", "1d6"],
  ["Goblins", "goblin", "1d6"],
  ["Kobolds", "kobold", "2d4"],
  ["Wolves", "normal_wolf", "1d3"],
  ["Orcs", "orc", "1d4"],
  ["Merchants", "trader", "1d4"],
];
const newRow = (roll: number, [name, id, dice]: [string, string, string]): WanderingRow =>
  ({ roll, roll_max: null, name, entry: { kind: "monster", monster_ids: [id], variant_dice: null }, count_dice: dice, count_fixed: null, requires: null }) as WanderingRow;
const newTable = (id: string, label: string, min_level: number, max_level: number): WanderingTable =>
  ({ id, label, min_level, max_level, dice: "1d6", rows: STARTERS.map((s, i) => newRow(i + 1, s)), overrides_applied: [] }) as unknown as WanderingTable;

function zonesPanel(): (HTMLElement | null)[] {
  const r = region();
  const z = r.zones.find((x) => x.id === zone);
  return [
    ...r.zones.map((x, i) => {
      const t = x.table;
      const levels = t ? `levels ${t.min_level}${t.max_level !== null && t.max_level !== t.min_level ? ` to ${t.max_level}` : ""}` : "osrlib's tables";
      return h(
        "button",
        { type: "button", class: `tree-item ed-li wm-zone${x === z ? " active" : ""}`, style: `border-left:6px solid ${zoneColour(i)}`, onclick: () => ((zone = x.id), (sideTop = 0), ctx.render()) },
        h("span", { textContent: zoneName(x) }),
        h("small", { class: "dim", textContent: `${x.hexes.length} hexes, ${levels}` }),
      );
    }),
    button("+ A new zone", () => ((zone = ""), (tool = "zone"), ctx.status("Drag over the hexes of the new zone."), ctx.render())),
    z ? zoneForm(z) : h("p", { class: "dim small", textContent: "Outside every zone, osrlib's own chances and tables for the terrain apply, whatever the party's level." }),
  ];
}

function zoneForm(z: ZoneSpec): HTMLElement {
  const p = adventure();
  const bx = ctx.bx();
  const t = z.table;
  const change = (fn: () => void) => ctx.change(fn);
  const known = foes(ctx);
  const top = t?.max_level ?? t?.min_level ?? 1;
  const told = zoneRumours(bx, z.id);
  const chanceNow = z.chance_in_six;
  /** Its name and levels are the zone's own: keep what the players see in step. */
  const retell = () => void (bx.world?.lands?.[z.id] && tellOf(bx, z.id, { ...landOf(z), at: bx.world.lands[z.id]!.at }));
  return h(
    "div",
    { class: "wm-form" },
    h("h3", { textContent: zoneName(z) }),
    t
      ? field(
          "Name",
          text(t.label, (v) => change(() => ((t.label = v.trim() || z.id), retell()))),
        )
      : null,
    t
      ? row(
          number("For levels", t.min_level ?? 1, (v) => change(() => ((t.min_level = v), (t.max_level = Math.max(v, t.max_level ?? v)), retell())), 1, 14),
          number("to", top, (v) => change(() => ((t.max_level = Math.max(v, t.min_level ?? 1)), retell())), 1, 14),
        )
      : null,
    t
      ? check(
          "On the players' map once they've heard of it",
          !!bx.world?.lands?.[z.id],
          (v) => change(() => tellOf(bx, z.id, v ? landOf(z) : null)),
          "Its name, with a word for how dangerous it is to them now. They hear of it by a rumour of this zone, or an event that sets heard." + z.id + ".",
        )
      : null,
    row(
      field(
        "Chance a day",
        select<string>(
          [...(t ? [["", "the terrain's own"] as [string, string]] : []), ...[0, 1, 2, 3, 4, 5, 6].map((n) => [String(n), n ? `${n} in 6` : "never"] as [string, string])],
          chanceNow === null ? "" : String(chanceNow),
          (v) => change(() => void (z.chance_in_six = v === "" ? null : Number(v))),
        ),
      ),
      field(
        "Who comes",
        select<string>(
          [
            ["", "osrlib's table for the terrain"],
            ["own", "This zone's own table"],
          ],
          t ? "own" : "",
          (v) => {
            if (!v && !confirm("Drop this zone's own table, with its name and levels?")) return ctx.render();
            change(() => {
              z.table = v ? newTable(z.id, z.id, p.party?.min_level ?? 1, p.party?.max_level ?? 3) : null;
              // osrlib wants a zone to change something: the chance, the table, or both.
              if (!v) z.chance_in_six ??= 1;
            });
          },
        ),
      ),
    ),
    t ? tableForm(t, known, top) : null,
    row(
      button("Try 500 days", () => void runTrial(z), "small"),
      t
        ? field(
            "at level",
            select<string>(levelList(t.min_level ?? 1, top), String(trialLevel(z)), (v) => void runTrial(z, Number(v))),
          )
        : null,
    ),
    trial?.zone === z.id ? trialView(trial.out, trial.level, !!t) : null,
    section(
      `Rumours: ${told.length}`,
      true,
      h("p", { class: "dim small", textContent: "What the taverns say about this zone, so nobody walks into it unwarned." }),
      ...told.map((x) =>
        h(
          "div",
          { class: "ed-card" },
          area(x.text, (v) => change(() => void (x.text = v)), 2),
          row(
            h("span", { class: "grow" }),
            button("✕", () => change(() => dropRumour(x)), "quiet small"),
          ),
        ),
      ),
      button("+ Rumour", () => change(() => void (bx.rumours ??= []).push({ text: `“Nobody who goes to ${zoneName(z)} alone comes back.”`, zone: z.id }))),
    ),
    row(
      button("Paint its hexes", () => ((tool = "zone"), ctx.render()), "quiet small"),
      button("Delete zone", () => confirm(`Delete ${zoneName(z)} and its table?`) && change(() => removeZone(p, bx, z.id)), "quiet small danger"),
    ),
  );
}

function dropRumour(x: unknown) {
  const bx = ctx.bx();
  bx.rumours = (bx.rumours ?? []).filter((y) => y !== x);
  if (!bx.rumours.length) delete bx.rumours;
}

const levelList = (low: number, high: number): [string, string][] => Array.from({ length: high - low + 1 }, (_, i) => [String(low + i), String(low + i)]);
const percent = (n: number) => `${Math.round(n * 100)}%`;

function tableForm(t: WanderingTable, known: Map<string, Foe>, top: number): HTMLElement {
  const change = (fn: () => void) => ctx.change(fn);
  const low = t.min_level ?? 1;
  const share = shares(t, known, low);
  return h(
    "div",
    { class: "ed-table wm-table" },
    field(
      "Dice",
      select<string>([...new Set(["1d6", "1d8", "2d6", "1d10", "1d12", "1d20", "1d100", t.dice])], t.dice, (v) => change(() => void (t.dice = v))),
    ),
    h("div", { class: "wm-row wm-head" }, ...["Roll", "to", "Monster", "How many", `At ${low}`, `At ${top}`, ""].map((x) => h("small", { class: "dim", textContent: x }))),
    ...t.rows.map((r, i) => {
      const rated = rateRow(r, known, low, top);
      const why = rated ? `${rated.hd.toFixed(1)} Hit Dice${rated.perils.length ? `, with ${rated.perils.join(" and ")}` : ""}` : "";
      const entry = r.entry;
      return h(
        "div",
        { class: "wm-row" },
        num(r.roll, (v) => change(() => void (r.roll = v ?? 1)), { min: 1, max: 100 }),
        num(r.roll_max, (v) => change(() => void (r.roll_max = v)), { min: 1, max: 100, blank: true }),
        select<string>(
          [...monsterOptions(), ["@basic", "Rival adventurers, levels 1 to 3"], ["@expert", "Rival adventurers, seasoned"]],
          entry.kind === "monster" ? entry.monster_ids[0] : `@${entry.party_kind}`,
          (v) =>
            change(() => {
              r.entry = v.startsWith("@") ? { kind: "npc_party", party_kind: v.slice(1) as "basic" } : { kind: "monster", monster_ids: [v], variant_dice: null };
              r.name = v.startsWith("@")
                ? "Adventurers"
                : (monsterOptions()
                    .find(([id]) => id === v)?.[1]
                    .replace(/ \(this adventure\)$/, "") ?? v);
              if (v.startsWith("@")) [r.count_dice, r.count_fixed] = [null, 1];
            }),
        ),
        entry.kind === "monster"
          ? text(r.count_fixed !== null ? String(r.count_fixed) : (r.count_dice ?? ""), (v) => change(() => setCount(r, v)), "1d6")
          : h("small", { class: "dim", textContent: "a party" }),
        rated ? badge(rated.low, `${why}, against ${PARTY} characters of level ${low}`) : h("span"),
        rated ? badge(rated.high, `${why}, against ${PARTY} characters of level ${top}`) : h("span"),
        button("✕", () => change(() => t.rows.length > 1 && void t.rows.splice(i, 1)), "quiet small"),
      );
    }),
    button("+ Row", () => change(() => void t.rows.push(newRow(Math.max(0, ...t.rows.map((r) => r.roll_max ?? r.roll)) + 1, STARTERS[1]!)))),
    h("p", {
      class: "small",
      textContent: `At level ${low}: ${RATINGS.map((x) => `${x} ${percent(share[x])} (aim for ${percent(BUDGET[x])})`).join(", ")}${share.none > 0.005 ? `. ${percent(share.none)} of rolls have no row` : ""}.`,
    }),
  );
}

const trialLevel = (z: ZoneSpec) => (trial?.zone === z.id ? trial.level : (z.table?.min_level ?? adventure().party?.min_level ?? 1));

let rules: Record<string, { encounter_in_six: number } | undefined> | null = null;

/** A zone that keeps its terrain's chances has several, so its days are shared out between its hexes. */
async function runTrial(z: ZoneSpec, level = trialLevel(z)) {
  try {
    if (z.chance_in_six === null) rules ??= (await ctx.api.call("get_wilderness_rules", {})).terrains;
    const r = region();
    const chances = z.hexes.map((at) => z.chance_in_six ?? rules?.[terrainAt(r, at) ?? ""]?.encounter_in_six ?? 0);
    const chance = chances.reduce((a, b) => a + b, 0) / chances.length;
    trial = { zone: z.id, level, out: tryDays(z, chance, foes(ctx), level) };
    ctx.render();
  } catch (e) {
    ctx.status(`Couldn't try it: ${e instanceof Error ? e.message : String(e)}`, "bad");
  }
}

function trialView(t: Trial, level: number, own: boolean): HTMLElement {
  const most = Math.max(1, ...t.rows.map((r) => r.met));
  return h(
    "div",
    { class: "ed-card wm-trial" },
    h("p", { textContent: `${t.days} days: ${t.meetings} meetings, one every ${t.meetings ? (t.days / t.meetings).toFixed(1) : "—"} days.` }),
    own
      ? h("p", { class: "small" }, ...RATINGS.flatMap((x) => [badge(x, `For a party of level ${level}`), ` ${t.ratings[x]} (${percent(t.meetings ? t.ratings[x] / t.meetings : 0)}) `]))
      : h("p", { class: "dim small", textContent: "Who comes is rolled on osrlib's table for the terrain, which takes no account of level." }),
    ...t.rows.map((r) =>
      h(
        "div",
        { class: "wm-bar-row" },
        h("span", { textContent: r.name }),
        h("i", { style: `width:${Math.round((r.met / most) * 100)}%` }),
        h("small", { class: "dim", textContent: `${r.met}, at most ${r.most} at once` }),
      ),
    ),
  );
}
