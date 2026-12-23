// The character sheet: scores, fighting values, saves, thief skills, encumbrance, the inventory with
// equip, unequip, give and drop, coins, and the spell book. Item names come from the view, which
// masks unidentified magic items ("a potion"), so BX never shows what the party hasn't learned.
import { spriteSvg } from "../art/sprites";
import { itemIcon } from "../art/items";
import type { AnyCommand, MemberView, PlayerView } from "../engine/api";
import { bookStatus } from "./preparation";
import { act, h } from "./dom";
import { lookFor, portraitSvg, svgEl } from "./looks";
import type { Game } from "./store";

/** A carried thing's icon, as an element for a list row. */
export function itemPic(t: Carried): HTMLElement {
  const el = h("span", { class: "item-pic" });
  const id = t.kind === "item" ? t.ref : t.name;
  el.innerHTML = spriteSvg(itemIcon(id, { size: 32, magic: t.kind === "magic_item", seed: t.ref, kind: t.kind === "valuable" ? "gem" : t.type, title: t.name }));
  return el;
}

export interface Carried {
  /** What commands call it: the catalog id for ordinary gear, the instance id for magic items and valuables. */
  ref: string;
  name: string;
  quantity: number;
  kind: "item" | "magic_item" | "valuable";
  type: string;
  where: "pack" | "armour" | "shield" | "wielded" | "ring" | "valuable";
  value_gp?: number | null;
  weight?: number | null;
  spells?: string[];
}

type RawItem = {
  instance_type?: string;
  instance_id?: string;
  template?: { id?: string; item_type?: string; weight_coins?: number };
  quantity?: number;
  display?: string;
  identified?: boolean;
  /** A spell scroll's spells. */
  spells?: string[];
  name?: string;
  phrase?: string;
  value_gp?: number | null;
  weight_coins?: number;
};
type RawInventory = {
  items?: RawItem[];
  worn_armour?: RawItem | null;
  shield?: RawItem | null;
  wielded?: RawItem[];
  rings?: RawItem[];
  valuables?: RawItem[];
  purse?: Record<string, number>;
};

/** Everything a member carries, named as the view names it. */
export function carriedBy(m: MemberView, v: PlayerView): Carried[] {
  const inv = m.inventory as RawInventory;
  const one = (i: RawItem, where: Carried["where"]): Carried => {
    const kind = (i.instance_type as Carried["kind"]) ?? "item";
    const ref = kind === "item" ? (i.template?.id ?? "") : (i.instance_id ?? "");
    const q = i.quantity ?? 1;
    const name =
      kind === "valuable"
        ? (v.valuable_names[ref] ?? i.name ?? "valuable")
        : q > 1
          ? `${q} ${v.item_names_plural[ref] ?? v.item_names[ref] ?? ref}`
          : kind === "magic_item" && i.identified && i.spells?.length
            ? // A spell scroll the party has identified says which spells are on it.
              `Scroll of ${i.spells.map((sp) => v.spell_names[sp] ?? sp.replace(/_/g, " ")).join(" and ")}`
            : (v.item_names[ref] ?? i.display ?? ref);
    return { ref, name, quantity: q, kind, spells: kind === "magic_item" && i.identified ? i.spells : undefined, type: i.template?.item_type ?? (kind === "magic_item" ? "magic" : kind), where, value_gp: i.value_gp, weight: i.template?.weight_coins ?? i.weight_coins };
  };
  return [
    ...(inv.wielded ?? []).map((i) => one(i, "wielded")),
    ...(inv.worn_armour ? [one(inv.worn_armour, "armour")] : []),
    ...(inv.shield ? [one(inv.shield, "shield")] : []),
    ...(inv.rings ?? []).map((i) => one(i, "ring")),
    ...(inv.items ?? []).map((i) => one(i, "pack")),
    ...(inv.valuables ?? []).map((i) => one(i, "valuable")),
  ];
}

/** Learn first so a rejected attempt never costs a scroll. The spell id
 * alone cannot identify which copy the player picked in the pack. */
export async function recordScroll(game: Game, memberId: string, scrollId: string, spellId: string): Promise<boolean> {
  const view = game.view;
  const member = view?.party.find(m => m.id === memberId);
  if (!view || !member || !game.can("learn_spell") || !member.learnable_spells.includes(spellId)) return false;
  const scroll = carriedBy(member, view).find(t => t.where === "pack" && t.ref === scrollId && t.spells?.includes(spellId));
  if (!scroll) return false;

  const learned = await game.send({ command_type: "learn_spell", character_id: memberId, spell_id: spellId });
  if (!learned?.accepted) return false;
  game.busy = true;
  try {
    const removed = await game.referee({
      command_type: "remove_item", source: "bx:record-scroll", character_id: memberId, item_id: scroll.ref, quantity: 1,
    });
    if (removed?.accepted) return true;
  } catch {
    // Learning and inventory removal are separate engine commands.
  } finally {
    game.busy = false;
  }
  game.say(`${member.name} learned ${view.spell_names[spellId] ?? spellId}, but scroll removal could not be confirmed. Check the pack.`, "bad");
  return false;
}

export function purseOf(m: MemberView): Record<string, number> {
  return (m.inventory as RawInventory).purse ?? {};
}

/** The purse's worth in gold pieces. */
export function gpWorth(purse: Record<string, number>): number {
  return (purse.pp ?? 0) * 5 + (purse.gp ?? 0) + (purse.ep ?? 0) / 2 + (purse.sp ?? 0) / 10 + (purse.cp ?? 0) / 100;
}

export function purseText(purse: Record<string, number>): string {
  const parts = ["pp", "gp", "ep", "sp", "cp"].filter((k) => (purse[k] ?? 0) > 0).map((k) => `${purse[k]} ${k}`);
  return parts.join(", ") || "no coins";
}

const SAVE_NAMES: Record<string, string> = { death: "Death ray or poison", wands: "Magic wands", paralysis: "Paralysis or turn to stone", breath: "Dragon breath", spells: "Rods, staves or spells" };
const SKILL_NAMES: Record<string, string> = {
  open_locks: "Open locks",
  find_remove_treasure_traps: "Find or remove treasure traps",
  pick_pockets: "Pick pockets",
  move_silently: "Move silently",
  climb_sheer_surfaces: "Climb sheer surfaces",
  hide_in_shadows: "Hide in shadows",
  hear_noise: "Hear noise",
};
const WHERE: Record<Carried["where"], string> = { wielded: "in hand", armour: "worn", shield: "carried as a shield", ring: "worn on a finger", pack: "", valuable: "" };

export function characterSheet(game: Game, m: MemberView, select: (id: string) => void): HTMLElement[] {
  const v = game.view!;
  const send = (cmd: AnyCommand) => () => void game.send(cmd);
  const can = (t: string) => game.can(t);
  const others = v.party.filter((p) => p.id !== m.id && !p.conditions.includes("dead"));
  const scores = m.scores as Record<string, number>;
  const saves = m.saves as Record<string, number>;
  const skills = Object.entries((m.thief_skills ?? {}) as Record<string, number | string>);
  const enc = m.encumbrance as { carried_coins?: number; max_load_coins?: number; carrying_treasure?: boolean } | null;
  const things = carriedBy(m, v);
  const purse = purseOf(m);

  const header = h(
    "div",
    { class: "sheethead" },
    svgEl(portraitSvg(lookFor(m.name), 120, m.class_id)),
    h(
      "div",
      {},
      h("strong", { class: "record-name", textContent: m.name }),
      h("p", { class: "read", textContent: `${m.class_id === "normal_human" ? "human porter" : `${m.race && m.race !== "human" ? "" : "human "}${m.class_name} of level ${m.level}`}${m.title ? ` (${m.title})` : ""}, ${m.alignment}.` }),
      h("p", { class: "hint", textContent: `XP ${m.xp}${m.xp_next_level ? ` · next level at ${m.xp_next_level}` : ""} · moves ${m.movement_rate_feet}′ a turn · speaks ${m.languages.map((l) => l.replace(/^alignment_/, "").replace(/_/g, " ")).join(", ")}` }),
      h("div", { class: "acts" }, ...v.party.map((p) => act(p.name, null, () => select(p.id), p.id === m.id ? "small primary" : "small"))),
    ),
  );

  const stats = h(
    "div",
    { class: "grid" },
    h("div", { class: "item" }, h("strong", { textContent: "Abilities" }), h("table", { class: "kv" }, h("tbody", {}, ...Object.entries(scores).map(([k, n]) => h("tr", {}, h("th", { textContent: k.toUpperCase() }), h("td", { textContent: String(n) })))))),
    h(
      "div",
      { class: "item" },
      h("strong", { textContent: "Fighting" }),
      h(
        "table",
        { class: "kv" },
        h(
          "tbody",
          {},
          ...(
            [
              ["Hit points", `${m.current_hp} of ${m.max_hp}`],
              ["Armour class", String(m.armour_class)],
              ["Attack bonus", signed(m.attack_bonus)],
              ["Melee", signed(m.melee_modifier)],
              ["Missiles", signed(m.missile_modifier)],
              ["Open doors", `${m.open_doors_chance} in 6`],
            ] as [string, string][]
          ).map(([k, val]) => h("tr", {}, h("th", { textContent: k }), h("td", { textContent: val }))),
        ),
      ),
    ),
    h("div", { class: "item" }, h("strong", { textContent: "Saving throws" }), h("table", { class: "kv" }, h("tbody", {}, ...Object.entries(saves).map(([k, n]) => h("tr", {}, h("th", { textContent: SAVE_NAMES[k] ?? k }), h("td", { textContent: String(n) })))))),
    skills.length
      ? h("div", { class: "item" }, h("strong", { textContent: "Thief skills" }), h("table", { class: "kv" }, h("tbody", {}, ...skills.map(([k, n]) => h("tr", {}, h("th", { textContent: SKILL_NAMES[k] ?? cap(k.replace(/_/g, " ")) }), h("td", { textContent: typeof n === "number" && k !== "hear_noise" ? `${n}%` : `${n} in 6` }))))))
      : null,
  );

  // The inventory ---------------------------------------------------------------------------------
  const giveTo = (thing: Carried) =>
    others.length && can("give_items")
      ? h(
          "select",
          {
            class: "small",
            "aria-label": `Give ${thing.name} to`,
            onchange: (e: Event) => {
              const to = (e.target as HTMLSelectElement).value;
              if (to) void game.send({ command_type: "give_items", character_id: m.id, recipient_id: to, item_ids: [thing.ref] } as AnyCommand);
            },
          },
          h("option", { value: "", textContent: thing.quantity > 1 ? "Give one to…" : "Give to…" }),
          ...others.map((o) => h("option", { value: o.id, textContent: o.name })),
        )
      : null;
  // An unidentified magic item shows only its kind ("a potion"); potions, scrolls and wands aren't worn.
  const equippable = (t: Carried) => (t.kind === "magic_item" ? !/\b(potion|scroll|wand|staff|rod)s?\b/i.test(t.name) : t.type === "weapon" || t.type === "armour");
  const rows = things.map((t) => {
    const acts: (HTMLElement | null)[] = [];
    if (t.where === "pack" && t.kind === "magic_item" && /\bpotion\b/i.test(t.name) && (v.mode === "town" || can("use_item"))) {
      acts.push(act("Drink", m.current_hp > 0 ? null : "Cannot drink now", send({ command_type: "use_item", character_id: m.id, item_id: t.ref, target_id: m.id })));
    }
    if (t.where === "pack" && equippable(t)) acts.push(act("Equip", can("equip_item") ? null : "Not now", send({ command_type: "equip_item", character_id: m.id, item_id: t.ref } as AnyCommand)));
    if (t.where !== "pack" && t.where !== "valuable") acts.push(act("Unequip", can("unequip_item") ? null : "Not now", send({ command_type: "unequip_item", character_id: m.id, item_id: t.ref } as AnyCommand)));
    for (const id of t.where === "pack" ? t.spells ?? [] : []) {
      const status = bookStatus(m, v, id);
      if (status) acts.push(h("small", { class: "hint" }, status));
      else {
        acts.push(act(`Record ${v.spell_names[id] ?? id}`, can("learn_spell") ? null : "Cannot record now", () => void recordScroll(game, m.id, t.ref, id)));
      }
    }
    acts.push(giveTo(t));
    if (can("drop_items")) acts.push(act("Drop", null, send({ command_type: "drop_items", character_id: m.id, item_ids: [t.ref] } as AnyCommand)));
    const note = [WHERE[t.where], t.spells?.some(id => m.learnable_spells.includes(id)) ? "Recording consumes the whole scroll" : "", t.kind === "valuable" && t.value_gp ? `worth ${t.value_gp} gp` : ""].filter(Boolean).join(", ");
    return h("li", {}, itemPic(t), h("div", { class: "grow" }, cap(t.name), note ? h("small", { textContent: note }) : null), h("div", { class: "acts" }, ...acts));
  });
  const coinGive =
    others.length && can("give_items") && (purse.gp ?? 0) > 0
      ? (() => {
          const amount = h("input", { type: "number", min: 1, max: purse.gp, value: Math.min(10, purse.gp ?? 0), "aria-label": "Gold pieces to give", class: "num" });
          const to = h("select", { class: "small", "aria-label": "Give gold to" }, ...others.map((o) => h("option", { value: o.id, textContent: o.name })));
          return h(
            "div",
            { class: "acts" },
            amount,
            h("span", { textContent: "gp to" }),
            to,
            act("Give", null, () => game.send({ command_type: "give_items", character_id: m.id, recipient_id: to.value, coins: { gp: Number(amount.value) || 0 } } as AnyCommand)),
          );
        })()
      : null;
  const load = enc?.max_load_coins ? Math.round(((enc.carried_coins ?? 0) / enc.max_load_coins) * 100) : 0;
  const inventory = h(
    "div",
    { class: "item wide" },
    h("strong", { textContent: "Carrying" }),
    h("ul", { class: "choices inv" }, ...rows),
    things.length ? null : h("p", { class: "hint", textContent: "Nothing. The shop in town sells gear." }),
    h("p", {}, `Coins: ${purseText(purse)}.`),
    coinGive,
    enc ? h("p", { class: "hint" }, `Load ${enc.carried_coins ?? 0} of ${enc.max_load_coins} coins' weight`, h("span", { class: "loadbar" }, h("i", { style: `width:${Math.min(100, load)}%` }))) : null,
  );

  // The spell book --------------------------------------------------------------------------------
  const spellName = (id: string) => `L${v.spell_levels[id] ?? "?"} ${v.spell_names[id] ?? id}`;
  const memorized = m.memorized_spells.map(s => s.reversed ? v.reversed_spell_names[String(s.spell_id)] : spellName(String(s.spell_id)));
  const book =
    m.spell_book.length || m.learnable_spells.length || m.spell_slots.some((n) => n > 0)
      ? h(
          "div",
          { class: "item wide" },
          h("strong", { textContent: "Spells" }),
          h("p", { textContent: `Slots by level: ${m.spell_slots.filter((n, i) => n > 0 || i === 0).join(" / ")}.` }),
          m.spell_book.length ? h("p", { textContent: `Spell book: ${m.spell_book.map(spellName).join(", ")}.` }) : m.learnable_spells.length ? h("p", {}, "Your spell book is empty.") : null,
          h("p", { textContent: memorized.length ? `Memorized: ${memorized.join(", ")}.` : m.needs_sleep_to_prepare ? "Nothing memorized: needs a night's sleep, then prepare in Cast." : "Nothing memorized: prepare spells in Cast." }),
          m.spell_book.length || m.learnable_spells.length
            ? h("small", { class: "hint" }, "Buy an arcane scroll at the Magic shop, then choose Record in your pack to consume the scroll and learn the spell. Each level holds as many spells as you have slots. Open Cast to prepare spells. Rest overnight between preparations.")
            : null,
        )
      : null;

  return [header, stats, h("div", { class: "grid" }, inventory, book)];
}

function signed(n: number) {
  return n > 0 ? `+${n}` : String(n);
}

function cap(s: string) {
  return s.charAt(0).toUpperCase() + s.slice(1);
}
