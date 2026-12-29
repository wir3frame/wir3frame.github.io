// Town services and party management: the Shop (the equipment catalog), the Temple (healing at the
// town's prices), the treasure buyers, the Tavern (the party's journal and quests, for show), the Inn
// (rest), and the marching order and ranks. Temple refusals come straight from the view; the shop's
// are checked against the member's purse first and the engine's word is final.
import { itemIcon } from "../art/items";
import type { AnyCommand, BxApi, MemberView, Rejection } from "../engine/api";
import { calling, hirelings, isHireling } from "./company";
import { act, h } from "./dom";
import { employer, type Offer, owed, type Terms, termsText, unsettled } from "./hiring";
import { lookFor, portraitSvg, svgEl } from "./looks";
import { carriedBy, gpWorth, purseOf, purseText } from "./sheet";
import type { Rumour } from "../module/sidecar";
import { HEALING, heardFlag } from "../module/settlement";
import type { ShopFeedback } from "./shop-feedback";
import type { Game } from "./store";
import { firstReason, money } from "./words";

export interface CatalogItem {
  id: string;
  name: string;
  item_type: string;
  cost_gp: number;
}

let catalog: CatalogItem[] | null = null;

export async function loadCatalog(api: BxApi): Promise<CatalogItem[]> {
  if (catalog) return catalog;
  const items: CatalogItem[] = [];
  for (let offset = 0; ; offset += 200) {
    const page = await api.call("list_equipment", { query: { limit: 200, offset } });
    items.push(...(page.items as CatalogItem[]));
    if (items.length >= page.total || !page.items.length) break;
  }
  catalog = items;
  return catalog;
}

const list = (words: string[]) => (words.length < 2 ? words.join("") : `${words.slice(0, -1).join(", ")} or ${words.at(-1)}`);

const TYPE_NAMES: Record<string, string> = { weapon: "Weapons", armour: "Armour and shields", gear: "Gear", ammunition: "Ammunition" };

/** What a counter sells of the catalog: everything, unless the town says otherwise. */
export interface Stock {
  sells?: (item_type: string) => boolean;
  lacks?: string[];
}

export function shopSheet(game: Game, m: MemberView, catalog: CatalogItem[] | null, feedback: ShopFeedback, stock: Stock = {}): HTMLElement[] {
  const missing = new Set(stock.lacks);
  const items = catalog?.filter((i) => !missing.has(i.id) && (stock.sells?.(i.item_type) ?? true));
  if (!items) return [h("p", { class: "hint", textContent: "Opening the shop…" })];
  const purse = purseOf(m);
  const worth = gpWorth(purse);
  const can = game.can("purchase_equipment");
  const groups = new Map<string, CatalogItem[]>();
  for (const i of items) groups.set(i.item_type, [...(groups.get(i.item_type) ?? []), i]);
  const buy = (i: CatalogItem, equip: boolean) => feedback.buy(game, m, i.name, async () => {
    const out = await game.send({ command_type: "purchase_equipment", character_id: m.id, item_ids: [i.id] } as AnyCommand);
    if (!out?.accepted) return false;
    if (!equip) return "bought";
    const worn = await game.send({ command_type: "equip_item", character_id: m.id, item_id: i.id } as AnyCommand);
    return worn?.accepted ? "equipped" : "packed";
  });
  return [
    feedback.status(m),
    ...(items.length ? [] : [h("p", { class: "hint", textContent: "The shelves are bare." })]),
    h(
      "div",
      { class: "grid shop" },
      ...[...groups].map(([type, list]) =>
        h(
          "div",
          { class: "item" },
          h("strong", { textContent: TYPE_NAMES[type] ?? type }),
          h(
            "ul",
            { class: "choices inv" },
            ...list.map((i) => {
              const why = !can ? "Not now." : i.cost_gp > worth ? `Costs ${i.cost_gp} gp.` : null;
              const wearable = type === "weapon" || type === "armour";
              const button = (label: string, equip: boolean) =>
                h("button", { type: "button", class: "small", textContent: label, disabled: !!why, title: why ?? "", onclick: () => void buy(i, equip) });
              return h(
                "li",
                { class: why ? "dear" : "" },
                (() => {
                  const el = h("span", { class: "item-pic" });
                  el.innerHTML = itemIcon(i.id, { size: 32, title: i.name });
                  return el;
                })(),
                h("div", { class: "grow" }, i.name, h("small", { textContent: `${i.cost_gp} gp${why && can ? " · can't afford" : ""}` })),
                h("div", { class: "acts" }, button("Buy", false), wearable ? button("Buy & equip", true) : null),
              );
            }),
          ),
        ),
      ),
    ),
  ];
}

/** `offers`: what this temple can do, when it can't do everything. */
export function templeSheet(game: Game, offers?: readonly string[]): HTMLElement[] {
  const v = game.view!;
  const names = game.names;
  const prices = v.town_healing_prices as Record<string, number>;
  const rej = v.town_healing_rejections as Record<string, Record<string, Rejection[]>>;
  const modeNames = v.town_healing_mode_names as Record<string, Record<string, string>>;
  const can = game.can("purchase_healing");
  const label = (id: string) => v.spell_names[id] ?? id.replace(/_/g, " ").replace(/^./, (c) => c.toUpperCase());
  const rows = v.party.map((m) => {
    const acts = Object.entries(prices).filter(([service]) => !offers || offers.includes(service)).flatMap(([service, cost]) => {
      // A service that would do nothing for this member isn't worth a button.
      if (rej[m.id]?.[service]?.some((r) => r.code === "town.healing.no_effect")) return [];
      const why = can ? firstReason(rej[m.id]?.[service], names) : "Not now.";
      const modes = Object.entries(modeNames[service] ?? {});
      const send = (mode?: string) => () => game.send({ command_type: "purchase_healing", character_id: m.id, service, ...(mode ? { spell_mode: mode } : {}) } as AnyCommand);
      if (modes.length > 1) return modes.map(([key, text]) => act(`${text} · ${cost} gp`, why, send(key)));
      return [act(`${label(service)} · ${cost} gp`, why, send())];
    });
    return h(
      "div",
      { class: "item" },
      h("strong", { textContent: `${m.name}` }),
      h("p", { class: "hint", textContent: `${Math.max(0, m.current_hp)} of ${m.max_hp} hp${m.conditions.filter((c) => c !== "alive").length ? ` · ${m.conditions.join(", ")}` : ""} · ${purseText(purseOf(m))}` }),
      acts.length ? h("div", { class: "acts" }, ...acts) : h("p", { class: "hint", textContent: "Needs nothing from the temple." }),
    );
  });
  const beyond = offers ? HEALING.filter(([id]) => !offers.includes(id)).map(([, name]) => name.toLowerCase()) : [];
  return [
    h("p", { class: "read", textContent: "The temple's priests cast healing for a donation. Each member pays from their own purse." }),
    beyond.length ? h("p", { class: "hint", textContent: `Nobody here can ${list(beyond)}. A bigger temple might.` }) : null,
    v.town_healing_funds_gp != null ? h("p", { class: "hint", textContent: `The party holds ${v.town_healing_funds_gp} gp between them.` }) : null,
    h("div", { class: "grid" }, ...rows),
  ].filter(Boolean) as HTMLElement[];
}

export function sellSheet(game: Game): HTMLElement[] {
  const v = game.view!;
  const can = game.can("sell_treasure");
  const lots = v.party.flatMap((m) => carriedBy(m, v).filter((t) => t.kind === "valuable" || t.kind === "magic_item").map((t) => ({ m, t })));
  const valuables = lots.filter((l) => l.t.kind === "valuable");
  const total = valuables.reduce((n, l) => n + (l.t.value_gp ?? 0), 0);
  const sell = (refs: string[]) => () => game.send({ command_type: "sell_treasure", item_ids: refs } as AnyCommand);
  return [
    h("p", { class: "read", textContent: "The treasure buyers pay the full value of gems and jewellery in gold. They won't name a price for magic." }),
    lots.length
      ? h(
          "ul",
          { class: "choices inv" },
          ...lots.map(({ m, t }) =>
            h("li", {}, h("div", { class: "grow" }, t.name.charAt(0).toUpperCase() + t.name.slice(1), h("small", { textContent: `${m.name}${t.value_gp ? ` · ${t.value_gp} gp` : ""}` })), act("Sell", can ? null : "Not now.", sell([t.ref]))),
          ),
        )
      : h("p", { class: "hint", textContent: "Nobody carries any treasure to sell." }),
    valuables.length > 1 ? h("div", { class: "acts" }, act(`Sell all gems and jewellery · ${total} gp`, can ? null : "Not now.", sell(valuables.map((l) => l.t.ref)), "small")) : null,
    changerSheet(game),
  ].filter(Boolean) as HTMLElement[];
}

/** Coins weigh one coin each, whatever their worth: changing them into fewer, finer coins lightens the load. */
function changerSheet(game: Game): HTMLElement {
  const v = game.view!;
  const can = game.can("exchange_coins");
  const rows = v.party.map((m) => {
    const purse = purseOf(m);
    const count = Object.values(purse).reduce((n, x) => n + x, 0);
    const enc = m.encumbrance as { carried_coins?: number; max_load_coins?: number } | null;
    const heavy = enc?.max_load_coins && (enc.carried_coins ?? 0) > enc.max_load_coins;
    return h(
      "li",
      {},
      h("div", { class: "grow" }, m.name, h("small", { textContent: `${purseText(purse)}${heavy ? " · too heavy to move" : ""}` })),
      act("Change into the fewest coins", !can ? "Not now." : count < 2 ? "Nothing to change." : null, () => game.send({ command_type: "exchange_coins", character_id: m.id, coins: purse, into: "fewest" } as AnyCommand)),
    );
  });
  return h("div", { class: "item wide" }, h("strong", { textContent: "Money changer" }), h("p", { class: "hint", textContent: "Every coin weighs the same. Platinum and gold carry the most worth for the weight." }), h("ul", { class: "choices inv" }, ...rows));
}

/** Members too loaded down to move at all, by the engine's own movement rate. */
export function overloaded(game: Game): MemberView[] {
  return game.view!.party.filter((m) => !m.conditions.includes("dead") && m.movement_rate_feet === 0);
}

/** Rumours the party has heard this game, by session, so the tables don't repeat themselves at once. */
const heard = new Map<string, Set<string>>();
/** The rumour just told, by session and town: the sheet redraws when its flag is set, and keeps showing it. */
const lastTold = new Map<string, Rumour>();
const tableKey = (game: Game) => `${game.session?.id ?? ""}:${game.view?.town_name ?? ""}`;

const told = (r: Rumour) => [h("p", { class: "read rumour", textContent: /^[“"]/.test(r.text) ? r.text : `“${r.text}”` }), ...(r.danger ? [h("p", { class: `hint danger-word ${r.danger}`, textContent: `By this account: ${r.danger}.` })] : [])];

/** Hear a rumour: one the party hasn't heard lately, at random. Setting its flag is the referee's. */
async function hearRumour(game: Game, rumours: Rumour[], out: HTMLElement) {
  const sid = game.session?.id ?? "";
  const seen = heard.get(sid) ?? new Set<string>();
  heard.set(sid, seen);
  let fresh = rumours.filter((r) => !seen.has(r.text));
  if (!fresh.length) {
    for (const r of rumours) seen.delete(r.text);
    fresh = rumours;
  }
  const r = fresh[Math.floor(Math.random() * fresh.length)]!;
  seen.add(r.text);
  lastTold.set(tableKey(game), r);
  out.replaceChildren(...told(r));
  if (r.flag) await game.referee({ command_type: "set_flag", source: null, key: r.flag.key, value: r.flag.value } as AnyCommand);
  if (r.zone) await game.referee({ command_type: "set_flag", source: null, key: heardFlag(r.zone), value: true } as AnyCommand, { quiet: true });
}

/** Listening at the tables: the button, and what was last heard here. */
function listening(game: Game, rumours: Rumour[]): (HTMLElement | null)[] {
  if (!rumours.length) return [];
  const last = lastTold.get(tableKey(game));
  const said = h("div", { class: "item wide rumours" }, ...(last ? told(last) : []));
  return [h("div", { class: "acts" }, act("Listen for rumours", null, () => hearRumour(game, rumours, said), "small")), said];
}

export function tavernSheet(game: Game, rumours: Rumour[] = [], described = false): HTMLElement[] {
  const v = game.view!;
  const quests = v.quests.map((q) =>
    h(
      "div",
      { class: `item quest${q.status === "failed" ? " failed" : ""}` },
      h("strong", { textContent: `${q.name}${q.status === "failed" ? " (failed)" : ""}` }),
      q.narrative ? h("p", { textContent: q.narrative }) : null,
      h("ul", { class: "objectives" }, ...q.objectives.map((o) => h("li", { class: o.state, textContent: `${o.name}${o.state === "completed" || o.state === "done" ? " ✓" : ""}` }))),
    ),
  );
  const journal = v.journal.slice(-8).map((j) => h("p", { class: "read" }, j.speaker ? h("strong", { textContent: `${j.speaker}: ` }) : null, j.text));
  return [
    described ? null : h("p", { class: "read", textContent: "Smoke, noise and cheap ale. Talk at the tables turns to the party's business." }),
    ...listening(game, rumours),
    quests.length ? h("div", { class: "grid" }, ...quests) : h("p", { class: "hint", textContent: "Nobody has work for the party." }),
    journal.length ? h("div", { class: "item wide" }, h("strong", { textContent: "The party's journal" }), ...journal) : null,
  ].filter(Boolean) as HTMLElement[];
}

/** The Hiring Hall: who's in the party's pay and what they're owed, then the notices on the board. */
export function hallSheet(game: Game, offers: Offer[] | null, most: number, on: { hire: (o: Offer) => unknown; pay: () => unknown; dismiss: (m: MemberView) => unknown; bury: (m: MemberView) => unknown }): HTMLElement[] {
  const v = game.view!;
  const names = game.names;
  const face = (name: string, classId: string) => svgEl(portraitSvg(lookFor(name), 48, classId));
  const hired = hirelings(v).map((m) => {
    const dead = m.conditions.includes("dead");
    const due = m.retainer!.owed_cp;
    return h(
      "li",
      { class: "hand" },
      face(m.name, m.class_id),
      h("div", { class: "grow" }, m.name, h("small", { textContent: `${calling(m)} · ${dead ? "dead" : termsText(m.retainer as Terms)}${!dead && due ? ` · owed ${money(due)}` : ""}` })),
      dead ? act("Bury", null, () => on.bury(m)) : act("Dismiss", firstReason(v.town_dismiss_rejections[m.id], names), () => on.dismiss(m)),
    );
  });
  const full = hired.length >= most;
  const boss = employer(v);
  const why = full ? (most === 1 ? "The party has its hireling." : `The party has its ${most} hirelings.`) : boss ? null : "Nobody is fit to hire.";
  const notices = (offers ?? []).map((o) =>
    h(
      "div",
      { class: "item notice" },
      h("strong", { textContent: o.trade.title }),
      h("div", { class: "hand" }, face(o.doc.name, o.doc.class_id), h("div", { class: "grow" }, o.doc.name, h("small", { textContent: `${o.level ? `Level ${o.level}` : "Not an adventurer"} · ${o.hp} HP` }))),
      h("p", { textContent: o.trade.does }),
      h("p", { class: "hint", textContent: termsText(o.terms) }),
      h("div", { class: "acts" }, act("Hire", why, () => on.hire(o))),
    ),
  );
  const due = owed(v);
  return [
    h("p", { class: "hint", textContent: `${most ? `Take on up to ${most}.` : "Nobody here is looking for work."} The party's purses pay wages each day, and shares of treasure back in town.` }),
    hired.length ? h("div", { class: "item wide" }, h("strong", { textContent: "In your pay" }), h("ul", { class: "choices inv" }, ...hired), unsettled(v) && due ? h("div", { class: "acts" }, act(`Pay what they're owed · ${money(due)}`, null, on.pay)) : null) : null,
    !most ? null : offers ? (notices.length ? h("div", { class: "grid" }, ...notices) : h("p", { class: "hint", textContent: "Nobody is looking for work." })) : h("p", { class: "hint", textContent: "Reading the notices…" }),
  ].filter(Boolean) as HTMLElement[];
}

/** Where there's no tavern, the news is told at the inn. */
export function innSheet(game: Game, rumours: Rumour[] = []): HTMLElement[] {
  const can = game.can("rest");
  const rest = (kind: "night" | "day") => () => game.send({ command_type: "rest", kind } as AnyCommand);
  return [
    h("p", { class: "read", textContent: "Clean beds and a locked door. A night's sleep lets casters prepare their spells; a full day's rest also heals." }),
    h("div", { class: "acts" }, act("Sleep the night", can ? null : "Not now.", rest("night"), "small"), act("Rest a full day", can ? null : "Not now.", rest("day"))),
    ...listening(game, rumours),
  ].filter(Boolean) as HTMLElement[];
}

const COLUMN_WORDS: Record<string, string> = { none: "As wide as the way allows", "1": "Single file", "2": "Two abreast", "3": "Three abreast", "4": "Four abreast", "5": "Five abreast", "6": "Six abreast" };

export function partySheet(game: Game, acting: MemberView | null): HTMLElement[] {
  const v = game.view!;
  const names = game.names;
  // A member who can't act can be relieved of their gear by one who can.
  const takeRej = v.take_items_rejections as Record<string, Record<string, Rejection[]>>;
  const takeFrom = (from: MemberView) => {
    if (!acting || from.id === acting.id || !from.conditions.some((c) => c !== "alive")) return null;
    const things = carriedBy(from, v);
    const purse = purseOf(from);
    if (!things.length && gpWorth(purse) === 0) return null;
    const why = game.can("take_items") ? firstReason(takeRej[acting.id]?.[from.id], names) : "Not now.";
    return act(`${acting.name} takes their things`, why, () =>
      game.send({ command_type: "take_items", character_id: acting.id, from_id: from.id, item_ids: things.map((t) => t.ref), coins: purse } as AnyCommand),
    );
  };
  const ids = v.party.map((m) => m.id);
  const canOrder = game.can("reorder_party");
  const move = (i: number, by: number) => () => {
    const order = [...ids];
    const [x] = order.splice(i, 1);
    order.splice(i + by, 0, x!);
    return game.send({ command_type: "reorder_party", order } as AnyCommand);
  };
  const rows = v.party.map((m, i) =>
    h(
      "li",
      {},
      h("span", { class: "order", textContent: String(i + 1) }),
      h("div", { class: "grow" }, m.name, h("small", { textContent: `${isHireling(m) ? "Hireling · " : ""}${calling(m)}${m.conditions.includes("dead") ? " · dead" : ""}` })),
      h(
        "div",
        { class: "acts" },
        takeFrom(m),
        h("button", { type: "button", class: "small", textContent: "↑", title: "Move up", disabled: !canOrder || i === 0, onclick: () => void move(i, -1)() }),
        h("button", { type: "button", class: "small", textContent: "↓", title: "Move down", disabled: !canOrder || i === ids.length - 1, onclick: () => void move(i, 1)() }),
      ),
    ),
  );
  const colRej = v.party_columns_rejections as Record<string, Rejection[]>;
  const current = v.party_columns == null ? "none" : String(v.party_columns);
  const canCols = game.can("set_party_columns");
  const cols = Object.keys(colRej).map((k) =>
    act(
      COLUMN_WORDS[k] ?? `${k} abreast`,
      !canCols ? "Not now." : k === current ? null : firstReason(colRej[k], names),
      () => game.send({ command_type: "set_party_columns", columns: k === "none" ? null : Number(k) } as AnyCommand),
      k === current ? "small primary" : "small",
    ),
  );
  return [
    h("p", { class: "hint", textContent: "The front rank fights in melee; those behind can use missiles and spells. Order: first is in front." }),
    h("ul", { class: "choices pick" }, ...rows),
    cols.length ? h("div", { class: "item wide" }, h("strong", { textContent: "Ranks" }), h("p", { class: "hint", textContent: v.rank_width ? `The front rank is ${v.rank_width} wide here.` : "How many stand side by side." }), h("div", { class: "acts" }, ...cols)) : null,
  ].filter(Boolean) as HTMLElement[];
}
