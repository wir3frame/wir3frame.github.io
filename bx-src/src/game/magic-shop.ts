// The magic shop: a scroll of any spell, clerical or arcane, at BX's own (low, for now) price. It's
// BX's service, not osrlib's, so it works as the referee would: take the coins, write the scroll, and
// tell the buyer what's on it (identify it), so it can be read at once.
import type { AnyCommand, BxApi, MemberView } from "../engine/api";
import { itemIcon } from "../art/items";
import { type MagicGood, soldFlag } from "../module/settlement";
import { bookStatus } from "./preparation";
import { act, h } from "./dom";
import { gpWorth, purseOf } from "./sheet";
import type { ShopFeedback } from "./shop-feedback";
import type { Game } from "./store";

/** The price of a scroll, per level of its spell. Low while the game is being tried out. */
export const SCROLL_GP_PER_LEVEL = 10;

export interface ShopSpell {
  id: string;
  name: string;
  level: number;
  spell_list: string;
}

/** The two spell lists, and who reads each list's scrolls. */
export const SPELL_LISTS = [
  { list: "magic_user", title: "Arcane scrolls", readers: "magic-users and elves" },
  { list: "cleric", title: "Clerical scrolls", readers: "clerics" },
] as const;

export const scrollPrice = (s: Pick<ShopSpell, "level">) => SCROLL_GP_PER_LEVEL * s.level;

let spells: ShopSpell[] | null = null;

/** Every spell of the two lists, lowest level first. */
export async function loadShopSpells(api: BxApi): Promise<ShopSpell[]> {
  if (spells) return spells;
  const all: ShopSpell[] = [];
  for (const { list } of SPELL_LISTS) {
    const page = await api.call("list_spells", { query: { class_id: list, limit: 200 } });
    all.push(...page.items.map((s) => ({ id: s.id, name: s.name, level: s.level, spell_list: s.spell_list })));
  }
  spells = all.sort((a, b) => a.level - b.level || a.name.localeCompare(b.name));
  return spells;
}

/** Whether a member's class reads this list's scrolls (as osrlib judges it: by the class's spell list). */
export function canRead(m: MemberView, s: ShopSpell): boolean {
  return s.spell_list === "cleric" ? m.class_id === "cleric" : m.class_id === "magic_user" || m.class_id === "elf";
}

const instances = (m: MemberView | undefined) => ((m?.inventory as { items?: { instance_id?: string }[] } | undefined)?.items ?? []).map((i) => i.instance_id).filter((x): x is string => !!x);

/** Buy a scroll of the spell for the member: pay, write it, identify it. Returns whether it was bought. */
export async function buyScroll(game: Game, m: MemberView, s: ShopSpell): Promise<boolean> {
  const source = "bx:magic-shop";
  const price = scrollPrice(s);
  const paid = await game.referee({ command_type: "remove_coins", source, character_id: m.id, coins: null, value_cp: price * 100 } as AnyCommand);
  if (!paid?.accepted) return false;
  const had = new Set(instances(game.view?.party.find((x) => x.id === m.id)));
  const made = await game.referee({ command_type: "grant_item", source, character_id: m.id, item_id: "spell_scroll_1", quantity: 1, spell_ids: [s.id] } as AnyCommand);
  if (!made?.accepted) {
    // No scroll: the coins go back.
    await game.referee({ command_type: "grant_coins", source, character_id: m.id, coins: { gp: price } } as AnyCommand);
    return false;
  }
  const scroll = instances(game.view?.party.find((x) => x.id === m.id)).find((id) => !had.has(id));
  // Identified, so it's read at once; the buyer knows what they bought, so the engine's words aren't news.
  if (scroll) await game.referee({ command_type: "identify_item", source, character_id: m.id, item_id: scroll } as AnyCommand, { quiet: true });
  game.say(`${m.name} buys a scroll of ${s.name} for ${price} gp.`);
  return true;
}

/** A magic item a town's shop has, as the counter shows it. */
export interface MagicWare extends MagicGood {
  name: string;
  /** How many are left; null when they never run out. */
  left: number | null;
}

/** A town's magic goods, named, less what this game's party has bought. */
export async function loadWares(api: BxApi, session_id: string, town_id: string | null | undefined, goods: MagicGood[]): Promise<MagicWare[]> {
  if (!goods.length) return [];
  const rv = await api.call("get_referee_view", { path: { session_id }, role: "referee" });
  const flags = (rv.flags ?? {}) as Record<string, unknown>;
  return Promise.all(
    goods.map(async (g) => {
      const item = await api.call("get_magic_item", { path: { item_id: g.item } });
      return { ...g, name: (item as { name: string }).name, left: g.count === undefined ? null : Math.max(0, g.count - Number(flags[soldFlag(town_id, g.item)] ?? 0)) };
    }),
  );
}

/** Buy a magic item: pay, take it, know what it is, and cross it off the shelf. Returns whether it was bought. */
export async function buyWare(game: Game, m: MemberView, w: MagicWare, town_id: string | null | undefined): Promise<boolean> {
  const source = "bx:magic-shop";
  if (w.left === 0) return false;
  if (w.price_gp) {
    const paid = await game.referee({ command_type: "remove_coins", source, character_id: m.id, coins: null, value_cp: w.price_gp * 100 } as AnyCommand);
    if (!paid?.accepted) return false;
  }
  const had = new Set(instances(game.view?.party.find((x) => x.id === m.id)));
  const made = await game.referee({ command_type: "grant_item", source, character_id: m.id, item_id: w.item, quantity: 1 } as AnyCommand);
  if (!made?.accepted) {
    if (w.price_gp) await game.referee({ command_type: "grant_coins", source, character_id: m.id, coins: { gp: w.price_gp } } as AnyCommand);
    return false;
  }
  if (w.left !== null) {
    await game.referee({ command_type: "increment_flag", source, key: soldFlag(town_id, w.item), by: 1 } as AnyCommand, { quiet: true });
    w.left--;
  }
  const bought = instances(game.view?.party.find((x) => x.id === m.id)).find((id) => !had.has(id));
  if (bought) await game.referee({ command_type: "identify_item", source, character_id: m.id, item_id: bought } as AnyCommand, { quiet: true });
  game.say(`${m.name} buys ${w.name} for ${w.price_gp} gp.`);
  return true;
}

/** What a town's magic shop has besides scrolls, and how far its scrolls go. */
export interface MagicStock {
  town_id?: string | null;
  wares: MagicWare[] | null;
  scrolls?: number;
}

function wareCards(game: Game, m: MemberView, stock: MagicStock, feedback: ShopFeedback): HTMLElement[] {
  if (!stock.wares?.length) return [];
  const worth = gpWorth(purseOf(m));
  return [
    h(
      "div",
      { class: "item" },
      h("strong", { textContent: "Behind the counter" }),
      h(
        "ul",
        { class: "choices inv" },
        ...stock.wares.map((w) => {
          const why = w.left === 0 ? "Sold out." : w.price_gp > worth ? `Costs ${w.price_gp} gp.` : null;
          const pic = h("span", { class: "item-pic" });
          pic.innerHTML = itemIcon(w.item, { size: 32, title: w.name });
          return h(
            "li",
            { class: why ? "dear" : "" },
            pic,
            h("div", { class: "grow" }, w.name, h("small", { textContent: w.left === 0 ? "sold out" : `${w.price_gp} gp${w.left === null ? "" : ` · ${w.left} left`}${why ? " · can't afford" : ""}` })),
            act("Buy", why, () => void feedback.buy(game, m, w.name, async () => ((await buyWare(game, m, w, stock.town_id)) ? "bought" : false)), "small"),
          );
        }),
      ),
    ),
  ];
}

export function magicShopSheet(game: Game, m: MemberView, all: ShopSpell[] | null, feedback: ShopFeedback, stock: MagicStock = { wares: [] }): HTMLElement[] {
  const list = all && stock.wares ? all.filter((s) => s.level <= (stock.scrolls ?? 9)) : null;
  if (!list) return [h("p", { class: "hint", textContent: "Opening the magic shop…" })];
  const worth = gpWorth(purseOf(m));
  const groups = SPELL_LISTS.flatMap(({ list: id, title, readers }) =>
    [...new Set(list.filter((s) => s.spell_list === id).map((s) => s.level))].map((level) => ({
      head: `${title}, level ${level}`,
      readers,
      spells: list.filter((s) => s.spell_list === id && s.level === level),
    })),
  );
  return [
    feedback.status(m),
    !list.length ? null : h("p", { class: "read", textContent: "A scroll can be read once. In battle, declare it and choose Read on your turn. To learn an eligible arcane spell, open View and choose Record in your pack. Recording a spell consumes the scroll." }),
    h(
      "div",
      { class: "grid shop" },
      ...wareCards(game, m, stock, feedback),
      ...groups.map((g) =>
        h(
          "div",
          { class: "item" },
          h("strong", { textContent: g.head }),
          h("small", { class: "hint", textContent: `For ${g.readers}.` }),
          h(
            "ul",
            { class: "choices inv" },
            ...g.spells.map((s) => {
              const price = scrollPrice(s);
              const study = canRead(m,s) && s.spell_list === "magic_user"
                ? " · " + (bookStatus(m,game.view!,s.id,s.level) ?? "Can record")
                : "";
              const why = price > worth ? `Costs ${price} gp.` : null;
              return h(
                "li",
                { class: why ? "dear" : "" },
                h("div", { class: "grow" }, s.name, h("small", { textContent: `${price} gp${why ? " · can't afford" : ""}${canRead(m, s) ? study : ` · ${m.name} can't read it`}` })),
                act("Buy", why, () => void feedback.buy(game, m, `a scroll of ${s.name}`, async () => (await buyScroll(game, m, s)) ? "bought" : false), "small"),
              );
            }),
          ),
        ),
      ),
    ),
  ].filter(Boolean) as HTMLElement[];
}
