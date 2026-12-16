// The magic shop: a scroll of any spell, clerical or arcane, at BX's own (low, for now) price. It's
// BX's service, not osrlib's, so it works as the referee would: take the coins, write the scroll, and
// tell the buyer what's on it (identify it), so it can be read at once.
import type { AnyCommand, BxApi, MemberView } from "../engine/api";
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

export function magicShopSheet(game: Game, m: MemberView, list: ShopSpell[] | null, feedback: ShopFeedback): HTMLElement[] {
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
    h("p", { class: "read", textContent: "A scroll can be read once. In battle, declare it and choose Read on your turn. To learn an eligible arcane spell, open View and choose Record in your pack. Recording a spell consumes the scroll." }),
    h(
      "div",
      { class: "grid shop" },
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
  ];
}
