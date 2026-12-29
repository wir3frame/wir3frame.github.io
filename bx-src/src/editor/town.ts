// The town editor (PLAN Phase 8, WILDERNESS-PLAN W5): one settlement at a time. The builder makes a village,
// town or city from a size and a seed; under it, everything it chose can be changed, and a town the author
// wrote by hand can be filled in the same way. Text, prices and three services are osrlib's and travel with
// the adventure; the rest is BX's, in the sidecar (module/settlement.ts).
import { settlementScene } from "../art/settlement";
import { h } from "../game/dom";
import { TRADES } from "../game/hiring";
import { type CatalogItem, loadCatalog } from "../game/town";
import {
  DANGERS,
  type Danger,
  type District,
  GROUNDS,
  HEALING,
  HOME,
  type HealingId,
  LOOKS,
  type Look,
  type Port,
  OFFERED,
  SERVICE_IDS,
  SERVICE_NAMES,
  type ServiceId,
  type ServiceSpot,
  type Settlement,
  SIZES,
  type Size,
  openServices,
} from "../module/settlement";
import { type HiringRules, MAX_HIRELINGS, type Rumour, TRADE_IDS } from "../module/sidecar";
import { type Ctx, parseValue } from "./commands";
import { magicItems } from "./databases";
import { addEvent, bxConditions, openEvent, triggerText } from "./events";
import { area, button, check, field, keyedSection, num, row, section, select, text } from "./form";
import { freshId, payloadOf } from "./model";
import { LACKS, type TownPlan, buildSettlement, suitedLook, townAt } from "./settlement-generator";
import { zoneName } from "./world-model";
import { FARE_A_DAY, PACKET, SEA_NOTE, SHIP_KINDS, SHIPS, type ShipKind, charterFor, hexesADay } from "../module/sea";
import { SeaWorld } from "../module/seaworld";

const HINTS: Record<ServiceId, string> = {
  shop: "Sells the equipment catalog, less what's struck off below.",
  smith: "Takes weapons and armour over from the shop.",
  magic: "Scrolls, and any magic items listed below.",
  temple: "Pay for cures and raising the dead.",
  sell: "Buys gems and jewellery, and changes coins.",
  tavern: "Rumours, quests and the party's journal.",
  inn: "Rest. Without a tavern, the rumours are told here.",
  hiring: "Hirelings, for wages and a share.",
  harbour: "Passage to other ports, and ships to charter or buy. The town must stand beside water.",
};
const LOOK_NAMES: Record<Look, string> = {
  walls: "Walls",
  harbour: "Harbour",
  river: "River",
  mill: "Mill",
  castle: "Castle",
  temple: "Temple",
  market: "Market",
  lighthouse: "Lighthouse",
  orchard: "Orchard",
  tower: "Tower",
};
const capital = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

/** Which of the map's towns the page shows; the one the party starts in until another is picked. */
let picked = "";
export const pickTown = (id: string) => void (picked = id);

/** The builder's choices for each town, until it's built. */
const plans = new Map<string, TownPlan & { look: NonNullable<TownPlan["look"]> }>();
let plansOf: object | null = null;
let night = false;
let catalog: CatalogItem[] | null = null;

const anew = () => 1 + Math.floor(Math.random() * 9999);

export function townPage(ctx: Ctx, show: () => void): HTMLElement[] {
  const p = payloadOf(ctx.doc());
  const towns = p.setting?.towns ?? [];
  const here = towns.find((x) => x.id === picked) ?? towns.find((x) => x.id === p.placement?.town);
  const id = here?.id ?? HOME;
  const t = here?.town ?? p.town;
  const b = ctx.bx();
  const s = b.settlements?.[id] ?? null;
  if (plansOf !== ctx.project()) {
    plans.clear();
    plansOf = ctx.project();
  }
  if (!catalog)
    void loadCatalog(ctx.api).then((c) => {
      catalog = c;
      ctx.render();
    });
  /** Change what BX adds to this town, which starts being kept with the first change. */
  const mine = (fn: (s: Settlement) => void) =>
    ctx.change(() => {
      const x = ((b.settlements ??= {})[id] ??= {});
      fn(x);
      for (const [k, v] of Object.entries(x)) if (v === undefined) delete (x as Record<string, unknown>)[k];
      if (!Object.keys(x).length) delete b.settlements![id];
      if (!Object.keys(b.settlements!).length) delete b.settlements;
    });
  const open = openServices(t.services, s);
  const scene = (look: { ground: (typeof GROUNDS)[number]; features: Look[]; seed?: number }, size: Size) => {
    const el = h("div", { class: "town-plate" });
    el.innerHTML = settlementScene(look, size, night ? 22 : 12, 640, 400);
    el.append(button(night ? "By day" : "By night", () => ((night = !night), ctx.render()), "quiet small"));
    return el;
  };
  return [
    h("h2", { textContent: t.name || "The town" }),
    ...(here && towns.length > 1
      ? [
          field(
            "Town",
            select<string>(
              towns.map((x) => [x.id, x.town.name || x.id]),
              here.id,
              (v) => (pickTown(v), ctx.render()),
            ),
            "Each town has its own shops, people, hiring and rumours.",
          ),
        ]
      : []),
    builder(ctx, id, s, scene),
    section(
      "The town",
      true,
      field(
        "Name",
        text(t.name, (v) => ctx.change(() => void (t.name = v))),
      ),
      field(
        "Description",
        area(t.description, (v) => ctx.change(() => void (t.description = v)), 4),
        "Shown while the party is in town.",
      ),
      field(
        "Referee notes",
        area(t.referee_notes, (v) => ctx.change(() => void (t.referee_notes = v)), 2),
      ),
      ...(s?.look ? [lookForm(s.look, (look) => mine((x) => void (x.look = { ...x.look!, ...look })))] : []),
    ),
    section("Services", true, ...SERVICE_IDS.map((x) => serviceCard(ctx, x, open.includes(x), s?.services?.[x], t, mine)), otherServices(ctx, t)),
    open.includes("shop") || open.includes("smith") ? goods(s, mine) : null,
    open.includes("magic") ? magic(ctx, s, mine) : null,
    open.includes("temple") ? temple(ctx, t, s, mine) : null,
    hiring(ctx, id, s, mine),
    s?.port && here ? harbour(ctx, id, s.port, mine) : null,
    // On a map it's the hexes between that say how far a dungeon is.
    ...(here
      ? []
      : [
          section(
            "Travel",
            true,
            h("p", { class: "dim small", textContent: "Exploration turns from town to each dungeon's entrance, each way. Torches burn and rations go meanwhile." }),
            ...p.dungeons.map((d) =>
              field(
                d.name || d.id,
                num(t.travel_turns[d.id] ?? 1, (v) => ctx.change(() => void (t.travel_turns[d.id] = v ?? 1)), { min: 0, max: 144 }),
              ),
            ),
          ),
        ]),
    ...(here || s?.rumours
      ? [
          rumourList(
            ctx,
            "here",
            `Rumours in ${t.name || "this town"}`,
            "Told only here. Where there's no tavern, the inn tells them.",
            s?.rumours ?? [],
            (next) => mine((x) => void (x.rumours = next.length ? next : undefined)),
            field(
              "Going round at once",
              num(s?.rumours_at_once ?? null, (v) => mine((x) => void (x.rumours_at_once = v ?? undefined)), { min: 1, max: 99, blank: true }),
              "Blank: all of them. Otherwise the choice changes every week of the game.",
            ),
          ),
        ]
      : []),
    rumourList(
      ctx,
      "everywhere",
      here ? "Rumours in every town" : "Tavern rumours",
      "“Listen for rumours” tells one at random. A rumour can set a flag, so hearing it can start a quest, open a conversation or reveal a dungeon.",
      b.rumours ?? [],
      (next) =>
        ctx.change(() => {
          if (next.length) b.rumours = next;
          else delete b.rumours;
        }),
    ),
    events(ctx, id, !!here, show),
    districts(ctx, id, s, mine),
  ].filter((x): x is HTMLElement => !!x);
}

type Mine = (fn: (s: Settlement) => void) => void;
type Town = ReturnType<typeof townAt>["town"];

/** Choose a size and what's in the picture, and make the whole settlement. */
function builder(ctx: Ctx, id: string, s: Settlement | null, scene: (look: NonNullable<TownPlan["look"]> & { seed?: number }, size: Size) => HTMLElement): HTMLElement {
  const p = payloadOf(ctx.doc());
  const { at } = townAt(ctx.doc(), id);
  let plan = plans.get(id);
  if (!plan) {
    const size = s?.size ?? "village";
    plan = { size, seed: s?.look?.seed ?? 1, look: s?.look ? { ground: s.look.ground, features: [...s.look.features] } : suitedLook(p, at, size) };
    plans.set(id, plan);
  }
  const it = plan;
  const set = (next: Partial<TownPlan>) => (Object.assign(it, next), ctx.render());
  const build = () => {
    const made = s?.built;
    if (
      made &&
      !confirm(
        `Build it again? This replaces what the builder made here, with any changes to it: ${made.npcs.length} people, ${made.events.length} events, the shops, stock, hiring and districts. Your own rumours and events stay.`,
      )
    )
      return;
    ctx.change(() => void buildSettlement(ctx.doc(), ctx.bx(), id, structuredClone(it)));
    const now = townAt(ctx.doc(), id).town;
    ctx.status(`${now.name} is built. Everything below can be changed, and Undo takes it back.`, "ok");
  };
  return keyedSection(
    "town-builder",
    s?.built ? "Build it again" : "Build this settlement",
    !s?.built,
    h("p", {
      class: "dim small",
      textContent: "Makes the services with their names and keepers, the stock, who's for hire, people to visit with errands to run, and rumours about the zones and dungeons nearby.",
    }),
    row(
      field(
        "Size",
        select<Size>(
          SIZES.map((x) => [x, capital(x)] as [Size, string]),
          it.size,
          (size) => set({ size, look: suitedLook(p, at, size) }),
        ),
      ),
      field(
        "Seed",
        num(it.seed, (v) => set({ seed: v ?? 1 }), { min: 1, max: 9999 }),
      ),
      button("Another", () => set({ seed: anew() }), "quiet small"),
    ),
    lookForm(it.look, (look) => set({ look: { ...it.look, ...look } })),
    check("Give it a new name", !!it.rename, (on) => set({ rename: on || undefined }), "A town called “New village” is always named."),
    scene({ ...it.look, seed: it.seed }, it.size),
    row(button(`${s?.built ? "Build again" : "Build"}: ${it.size}`, build, "primary small")),
  );
}

function lookForm(look: { ground: (typeof GROUNDS)[number]; features: Look[] }, set: (next: { ground?: (typeof GROUNDS)[number]; features?: Look[] }) => void): HTMLElement {
  return h(
    "div",
    { class: "town-look" },
    field(
      "The land in its picture",
      select(
        GROUNDS.map((g) => [g, capital(g)] as [(typeof GROUNDS)[number], string]),
        look.ground,
        (ground) => set({ ground }),
      ),
    ),
    row(...LOOKS.map((x) => check(LOOK_NAMES[x], look.features.includes(x), (on) => set({ features: LOOKS.filter((y) => (y === x ? on : look.features.includes(y))) })))),
  );
}

function serviceCard(ctx: Ctx, x: ServiceId, open: boolean, spot: ServiceSpot | undefined, t: Town, mine: Mine): HTMLElement {
  const word = OFFERED[x];
  const toggle = (on: boolean) =>
    // The words are osrlib's and the rest is BX's: both change in one step of undo.
    mine((s) => {
      if (word) t.services = on ? [...new Set([...t.services, word])] : t.services.filter((y) => y !== word);
      const kept = { ...s.services };
      if (on) {
        if (kept[x]) delete kept[x]!.closed;
        if (x === "harbour") s.port ??= { charter: ["boat", "small"] };
        if (x === "smith") kept[x] ??= {};
        else if (kept[x] && !Object.keys(kept[x]!).length) delete kept[x];
      } else if (x === "smith") delete kept[x];
      else if (x === "harbour") delete s.port;
      else if (!word) kept[x] = { ...kept[x], closed: true };
      s.services = Object.keys(kept).length ? kept : undefined;
    });
  const put = (next: Partial<ServiceSpot>) =>
    mine((s) => {
      const now: ServiceSpot = { ...s.services?.[x], ...next };
      for (const [k, v] of Object.entries(now)) if (!v) delete (now as Record<string, unknown>)[k];
      const kept = { ...s.services, [x]: now };
      if (!Object.keys(now).length && x !== "smith") delete kept[x];
      s.services = Object.keys(kept).length ? kept : undefined;
    });
  const people = Object.entries(ctx.bx().npcs ?? {}).map(([id, n]) => [id, n.name || id] as [string, string]);
  return h(
    "div",
    { class: "ed-card" },
    check(SERVICE_NAMES[x], open, toggle, HINTS[x]),
    ...(open
      ? [
          row(
            field(
              "Its name here",
              text(spot?.name ?? "", (v) => put({ name: v.trim() }), SERVICE_NAMES[x]),
            ),
            field(
              "Who serves",
              select<string>([["", "BX's own"], ...people], spot?.keeper ?? "", (v) => put({ keeper: v })),
            ),
          ),
          field(
            "On going in",
            area(spot?.about ?? "", (v) => put({ about: v.trim() }), 2),
          ),
        ]
      : []),
  );
}

const listed = (list: string[]) => (list.length ? list : undefined);

/** What a port sells: passages, ships and charters, and what has to happen before anything sails. */
function harbour(ctx: Ctx, id: string, port: Port, mine: Mine): HTMLElement {
  const put = (next: Partial<Port>) =>
    mine((s) => {
      s.port = { ...s.port, ...next };
      for (const [k, v] of Object.entries(s.port)) if (v === undefined || v === "") delete (s.port as Record<string, unknown>)[k];
    });
  const world = new SeaWorld(ctx.doc(), ctx.bx());
  const here = world.ports.find((x) => x.id === id);
  if (!here) return section("Harbour", true, h("p", { class: "ed-problem", textContent: "This town has no water beside it, so its harbour won't open." }));
  const others = world.ports.flatMap((x) => {
    const way = x.id === id ? null : world.passage(here.at, x.at);
    return way ? [{ ...x, days: Math.max(1, Math.ceil(way.length / hexesADay(SHIPS[PACKET].sails))) }] : [];
  });
  const goes = (x: string) => !port.passage || port.passage.includes(x);
  const ships = (what: "sale" | "charter", label: string, price: (k: ShipKind) => number) =>
    field(
      label,
      h(
        "div",
        {},
        ...SHIP_KINDS.map((k) =>
          check(`${SHIPS[k].name} (${price(k).toLocaleString()} gp)`, !!port[what]?.includes(k), (on) => put({ [what]: listed(SHIP_KINDS.filter((x) => (x === k ? on : port[what]?.includes(x)))) }), `${SHIPS[k].sails} miles a day${SHIPS[k].seaworthy ? "" : ", coastal waters only"}`),
        ),
      ),
    );
  return section(
    "Harbour",
    true,
    h("p", { class: "dim small", textContent: SEA_NOTE }),
    field(
      "Passage to",
      others.length
        ? h("div", {}, ...others.map((x) => check(`${x.name}, ${x.days} ${x.days === 1 ? "day" : "days"}`, goes(x.id), (on) => put({ passage: others.map((y) => y.id).filter((y) => (y === x.id ? on : goes(y))) }))))
        : h("p", { class: "dim small", textContent: "No other port can be reached over water from here." }),
      `${FARE_A_DAY} gp a head for each day at sea.`,
    ),
    row(
      ships("charter", "To charter, by the week", (k) => charterFor(k, false)),
      ships("sale", "For sale", (k) => SHIPS[k].price_gp),
    ),
    field("Nothing sails until", bxConditions(ctx, port.opens_when ?? [], (next) => put({ opens_when: next.length ? next : undefined }))),
    field(
      "What they say until then",
      area(port.sealed ?? "", (v) => put({ sealed: v.trim() || undefined }), 2),
    ),
  );
}

function otherServices(ctx: Ctx, t: Town): HTMLElement {
  const known = Object.values(OFFERED);
  const custom = t.services.filter((x) => !known.includes(x));
  return field(
    "Other services",
    text(custom.join(", "), (v) =>
      ctx.change(() => {
        const extra = v
          .split(",")
          .map((x) => x.trim())
          .filter(Boolean);
        t.services = [...t.services.filter((x) => known.includes(x)), ...extra];
      }),
    ),
    "Comma separated. osrlib lists them; BX shows the ones it knows.",
  );
}

const KINDS: [string, string][] = [
  ["gear", "Gear"],
  ["weapon", "Weapons"],
  ["ammunition", "Ammunition"],
  ["armour", "Armour and shields"],
];

function goods(s: Settlement | null, mine: Mine): HTMLElement {
  const lacks = new Set(s?.lacks);
  const set = (ids: Iterable<string>) => mine((x) => void (x.lacks = [...ids].length ? [...ids].sort() : undefined));
  return keyedSection(
    "town-goods",
    `What's for sale: ${lacks.size ? `everything but ${lacks.size}` : "everything"}`,
    false,
    h("p", { class: "dim small", textContent: "Untick what nobody here sells. On a map, a town without rations or waterskins is a hard place to set out from." }),
    row(...SIZES.map((x) => button(`As in a ${x}`, () => set(LACKS[x]), "quiet small"))),
    ...(catalog
      ? KINDS.map(([kind, label]) =>
          h(
            "div",
            {},
            h("h4", { textContent: label }),
            h(
              "div",
              { class: "town-goods" },
              ...catalog!
                .filter((i) => i.item_type === kind)
                .map((i) => check(`${i.name} · ${i.cost_gp} gp`, !lacks.has(i.id), (on) => set(on ? [...lacks].filter((y) => y !== i.id) : [...lacks, i.id]))),
            ),
          ),
        )
      : [h("p", { class: "dim small", textContent: "Reading the catalog…" })]),
  );
}

function magic(ctx: Ctx, s: Settlement | null, mine: Mine): HTMLElement {
  const items = magicItems(ctx);
  const list = s?.magic?.goods ?? [];
  const put = (next: NonNullable<Settlement["magic"]>) =>
    mine((x) => {
      const now = { ...x.magic, ...next };
      if (now.scrolls === undefined) delete now.scrolls;
      if (!now.goods?.length) delete now.goods;
      x.magic = Object.keys(now).length ? now : undefined;
    });
  const change = (i: number, next: Partial<(typeof list)[number]>) =>
    put({
      goods: list.map((g, j) => {
        const now = j === i ? { ...g, ...next } : g;
        if (now.count === undefined) delete now.count;
        return now;
      }),
    });
  return keyedSection(
    "town-magic",
    `Magic for sale: ${list.length ? `${list.length} item${list.length === 1 ? "" : "s"}` : "scrolls only"}`,
    false,
    field(
      "Scrolls",
      select<string>(
        [["", "every level of spell"], ["0", "none"], ...[1, 2, 3, 4, 5].map((n) => [String(n), `up to level ${n}`] as [string, string])],
        s?.magic?.scrolls === undefined ? "" : String(s.magic.scrolls),
        (v) => put({ scrolls: v === "" ? undefined : Number(v) }),
      ),
    ),
    ...list.map((g, i) =>
      row(
        field(
          "Item",
          select<string>(items.length ? items.map((x) => [x.id, x.name] as [string, string]) : [[g.item, g.item]], g.item, (v) => change(i, { item: v })),
        ),
        field(
          "Price, gp",
          num(g.price_gp, (v) => change(i, { price_gp: v ?? 0 }), { min: 0 }),
        ),
        field(
          "How many",
          num(g.count ?? null, (v) => change(i, { count: v ?? undefined }), { min: 1, max: 99, blank: true }),
        ),
        button("✕", () => put({ goods: list.filter((_, j) => j !== i) }), "quiet small"),
      ),
    ),
    h("p", { class: "dim small", textContent: "How many there are for a whole game; blank never runs out. The buyer is told what each thing is." }),
    button("+ Magic item", () => put({ goods: [...list, { item: "potion_of_healing", price_gp: 200, count: 1 }] })),
  );
}

function temple(ctx: Ctx, t: Town, s: Settlement | null, mine: Mine): HTMLElement {
  const offers = s?.healing ?? HEALING.map(([id]) => id);
  return keyedSection(
    "town-temple",
    "What the temple can do",
    false,
    h("p", { class: "dim small", textContent: "Prices are in gold pieces. Blank: osrlib's standard price. 0: free." }),
    ...HEALING.map(([id, label]) =>
      row(
        check(label, offers.includes(id), (on) =>
          mine((x) => {
            const next = HEALING.map(([y]) => y as HealingId).filter((y) => (y === id ? on : offers.includes(y)));
            x.healing = next.length === HEALING.length ? undefined : next;
          }),
        ),
        h("span", { class: "grow" }),
        num(
          t.healing_prices[id] ?? null,
          (v) =>
            ctx.change(() => {
              if (v === null) delete t.healing_prices[id];
              else t.healing_prices[id] = v;
            }),
          { min: 0, blank: true },
        ),
      ),
    ),
  );
}

function hiring(ctx: Ctx, id: string, s: Settlement | null, mine: Mine): HTMLElement {
  const b = ctx.bx();
  // On a map each town hires for itself. A module with one town keeps its rules where it always has.
  const own = id !== HOME || !!s?.hirelings;
  const rules = s?.hirelings ?? b.hirelings ?? {};
  const most = rules.most ?? MAX_HIRELINGS;
  const trades = rules.trades ?? [...TRADE_IDS];
  const set = (next: HiringRules) => {
    // Only what differs from BX's own choice is kept, so an untouched module says nothing about hirelings.
    const kept: HiringRules = {
      ...(next.most !== undefined && next.most !== MAX_HIRELINGS ? { most: next.most } : {}),
      ...(next.trades && next.trades.length < TRADE_IDS.length ? { trades: next.trades } : {}),
      ...(next.levels_below ? { levels_below: next.levels_below } : {}),
    };
    if (own) return mine((x) => void (x.hirelings = kept));
    ctx.change(() => {
      if (Object.keys(kept).length) b.hirelings = kept;
      else delete b.hirelings;
    });
  };
  return section(
    "Hiring Hall",
    false,
    h("p", { class: "dim small", textContent: "Players can hire help for wages and a share of the treasure. In BX's own adventures, three hirelings about halve the characters lost in a fight." }),
    field(
      "Most hirelings",
      num(most, (v) => set({ ...rules, most: v ?? MAX_HIRELINGS }), { min: 0, max: MAX_HIRELINGS }),
      "How many the party may have, counting those it came with. 0 closes the Hiring Hall.",
    ),
    ...(most
      ? [
          ...TRADES.map((x) => check(x.title, trades.includes(x.id), (on) => set({ ...rules, trades: TRADE_IDS.filter((y) => (y === x.id ? on : trades.includes(y))) }), x.does)),
          field(
            "Levels below the characters",
            num(rules.levels_below ?? 0, (v) => set({ ...rules, levels_below: v ?? 0 }), { min: 0, max: 5 }),
            "Hirelings match the characters' average level, less this. A healer is always at least level 2, to have a spell.",
          ),
        ]
      : []),
  );
}

function rumourList(ctx: Ctx, key: string, title: string, hint: string, list: Rumour[], set: (next: Rumour[]) => void, extra?: HTMLElement): HTMLElement {
  const zones = payloadOf(ctx.doc()).setting?.region.zones ?? [];
  const put = (i: number, next: Partial<Rumour>) =>
    set(
      list.map((r, j) => {
        if (j !== i) return r;
        const now = { ...r, ...next };
        for (const [k, v] of Object.entries(now)) if (v === undefined) delete (now as Record<string, unknown>)[k];
        return now;
      }),
    );
  return keyedSection(
    `town-rumours-${key}`,
    `${title} (${list.length})`,
    true,
    h("p", { class: "dim small", textContent: hint }),
    extra ?? null,
    ...list.map((r, i) =>
      h(
        "div",
        { class: "ed-card" },
        area(r.text, (v) => put(i, { text: v }), 2),
        row(
          zones.length ? select<string>([["", "about no zone"], ...zones.map((z) => [z.id, zoneName(z)] as [string, string])], r.zone ?? "", (v) => put(i, { zone: v || undefined })) : null,
          select<string>([["", "no danger word"], ...DANGERS.map((d) => [d, d] as [string, string])], r.danger ?? "", (v) => put(i, { danger: (v || undefined) as Danger | undefined })),
          check("Untrue", !!r.untrue, (on) => put(i, { untrue: on || undefined })),
          h("span", { class: "grow" }),
          button("✕", () => set(list.filter((_, j) => j !== i)), "quiet small"),
        ),
        r.untrue && r.danger ? h("p", { class: "dim small", textContent: "A tale may be wrong about what's there. If it's wrong about the danger, players have no fair warning." }) : null,
        row(
          check("Sets a flag", !!r.flag, (on) => put(i, { flag: on ? { key: `rumour.${i + 1}`, value: true } : undefined })),
          r.flag ? text(r.flag.key, (v) => put(i, { flag: { ...r.flag!, key: v.trim() } }), "flag") : null,
          r.flag ? text(String(r.flag.value), (v) => put(i, { flag: { ...r.flag!, value: parseValue(v) } }), "value") : null,
        ),
        bxConditions(ctx, r.when ?? [], (when) => put(i, { when: when.length ? when : undefined }), "+ Told only when…"),
      ),
    ),
    button("+ Rumour", () => set([...list, { text: "" }])),
  );
}

/** What can happen in this town: its own events, and those of every town. */
const townEvents = (ctx: Ctx, id: string) =>
  (ctx.bx().events ?? []).filter(({ trigger: t }) =>
    t.on === "town" ? !t.town || t.town === id : t.on === "action" && (t.where === "town" || (typeof t.where === "object" && "town" in t.where && t.where.town === id)),
  );

function events(ctx: Ctx, id: string, map: boolean, show: () => void): HTMLElement {
  const list = townEvents(ctx, id);
  return section(
    `People and town events: ${list.length}`,
    true,
    h("p", {
      class: "dim small",
      textContent: "Each button in town starts an event: someone to talk to, a place to look at. A person's portrait and the room they're met in are set under Events & people.",
    }),
    ...list.map((e) =>
      h(
        "button",
        { type: "button", class: "tree-item ed-li", onclick: () => (openEvent(e.id), show()) },
        h("span", { textContent: e.name || e.id }),
        h("small", { class: "dim", textContent: triggerText(e.trigger, ctx) }),
      ),
    ),
    row(
      button("+ On arriving", () => (ctx.change(() => void addEvent(ctx, { on: "town", ...(map ? { town: id } : {}) }, "Arriving in town")), show())),
      button("+ Button in town", () => (ctx.change(() => void addEvent(ctx, { on: "action", label: "Visit someone", where: map ? { town: id } : "town" }, "A visit in town")), show())),
    ),
  );
}

function districts(ctx: Ctx, id: string, s: Settlement | null, mine: Mine): HTMLElement {
  const list = s?.districts ?? [];
  const set = (next: District[]) => mine((x) => void (x.districts = next.length ? next : undefined));
  const put = (i: number, next: Partial<District>) => set(list.map((d, j) => (j === i ? { ...d, ...next } : d)));
  const buttons = townEvents(ctx, id).filter((e) => e.trigger.on === "action");
  const swap = <T>(all: T[], x: T, on: boolean) => (on ? [...all, x] : all.filter((y) => y !== x));
  return keyedSection(
    "town-districts",
    `Districts (${list.length})`,
    !!list.length,
    h("p", { class: "dim small", textContent: "For a town too big for one screen. Each district has its own services and people. What's in none is on the town's front page." }),
    ...list.map((d, i) =>
      h(
        "div",
        { class: "ed-card" },
        row(
          field(
            "Name",
            text(d.name, (v) => put(i, { name: v.trim() || d.name })),
          ),
          button("✕", () => set(list.filter((_, j) => j !== i)), "quiet small"),
        ),
        field(
          "Description",
          area(d.about ?? "", (v) => put(i, { about: v }), 2),
        ),
        row(...SERVICE_IDS.map((x) => check(SERVICE_NAMES[x], d.services.includes(x), (on) => put(i, { services: swap(d.services, x, on) })))),
        ...buttons.map((e) => check((e.trigger as { label: string }).label, d.events.includes(e.id), (on) => put(i, { events: swap(d.events, e.id, on) }))),
      ),
    ),
    button("+ District", () =>
      set([
        ...list,
        {
          id: freshId(
            "district",
            list.map((d) => d.id),
          ),
          name: "New district",
          services: [],
          events: [],
        },
      ]),
    ),
  );
}
