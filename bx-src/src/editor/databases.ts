// The databases (PLAN Phase 8): osrlib's built-in monsters, equipment, spells and magic items,
// read-only, and the custom ones this adventure bundles (`payload.monsters`, `items`, `spells`).
// A custom entry starts as a copy of a built-in one, so every field osrlib needs is there; the
// form edits the fields authors change most, and the JSON box edits the rest. Monsters and items
// get their art here too.
import type { MonsterTemplate, SpellTemplate } from "../engine/bxapi";
import { h } from "../game/dom";
import { itemArtPicker, itemThumb, monsterArtPicker, monsterThumb } from "./art";
import { type Ctx, jsonBox } from "./commands";
import { area, button, field, num, row, section, select, text } from "./form";
import { customCopy, payloadOf } from "./model";

type Tab = "monsters" | "items" | "spells" | "magic";
type Item = ReturnType<typeof payloadOf>["items"][number];
type Entry = { id: string; name: string };

let tab: Tab = "monsters";
let picked: { custom: boolean; id: string } | null = null;
let filter = "";
/** A built-in template, fetched when picked. */
let shown: { key: string; t: Record<string, unknown> } | null = null;
const lists: Partial<Record<"spells" | "magic", Entry[]>> = {};

async function listAll(ctx: Ctx, op: "list_spells" | "list_magic_items"): Promise<Entry[]> {
  const out: Entry[] = [];
  for (let offset = 0; ; offset += 200) {
    const page = await ctx.api.call(op, { query: { limit: 200, offset } });
    out.push(...(page.items as Entry[]).map((x) => ({ id: x.id, name: x.name })));
    if (page.items.length < 200) break;
  }
  return out.sort((a, b) => a.name.localeCompare(b.name));
}

function catalog(ctx: Ctx): Entry[] | null {
  if (tab === "monsters") return ctx.monsters;
  if (tab === "items") return ctx.equipment;
  const key = tab;
  if (!lists[key]) {
    lists[key] = [];
    void listAll(ctx, key === "spells" ? "list_spells" : "list_magic_items").then((l) => {
      lists[key] = l;
      ctx.render();
    });
    return null;
  }
  return lists[key]!;
}

/** The built-in magic items, once they've been fetched; the page is drawn again when they have. */
export function magicItems(ctx: Ctx): Entry[] {
  if (!lists.magic) {
    lists.magic = [];
    void listAll(ctx, "list_magic_items").then((l) => {
      lists.magic = l;
      ctx.render();
    });
  }
  return lists.magic;
}

async function fetchTemplate(ctx: Ctx, id: string): Promise<Record<string, unknown>> {
  switch (tab) {
    case "monsters":
      return (await ctx.api.call("get_monster", { path: { monster_id: id } })) as unknown as Record<string, unknown>;
    case "items":
      return (await ctx.api.call("get_equipment_item", { path: { item_id: id } })) as unknown as Record<string, unknown>;
    case "spells":
      return (await ctx.api.call("get_spell", { path: { spell_id: id } })) as unknown as Record<string, unknown>;
    case "magic":
      return (await ctx.api.call("get_magic_item", { path: { item_id: id } })) as unknown as Record<string, unknown>;
  }
}

function customs(ctx: Ctx): Record<string, unknown>[] {
  const p = payloadOf(ctx.doc());
  if (tab === "monsters") return p.monsters as unknown as Record<string, unknown>[];
  if (tab === "items") return p.items as unknown as Record<string, unknown>[];
  if (tab === "spells") return p.spells as unknown as Record<string, unknown>[];
  return [];
}

// ---- Read-only views --------------------------------------------------------------------------

function stats(t: Record<string, unknown>): [string, string][] {
  const out: [string, string][] = [];
  const add = (label: string, v: unknown) => v !== undefined && v !== null && v !== "" && out.push([label, typeof v === "object" ? JSON.stringify(v) : String(v)]);
  if (tab === "monsters") {
    const m = t as unknown as MonsterTemplate;
    add("AC", `${m.ac} [${m.ac_ascending}]`);
    add("Hit dice", `${m.hit_dice.count}d${m.hit_dice.die}${m.hit_dice.modifier ? (m.hit_dice.modifier > 0 ? "+" : "") + m.hit_dice.modifier : ""}${"*".repeat(m.hit_dice.asterisks)} (${m.hit_dice.average_hp} hp)`);
    add("Attacks", m.attacks.flatMap((r) => r.attacks.map((a) => `${a.count}× ${a.name} ${a.damage ?? ""}`)).join(", "));
    add("Movement", m.movement.map((x) => `${x.rate_feet}' (${x.encounter_rate_feet}')${x.descriptor ? ` ${x.descriptor}` : ""}`).join(", "));
    add("Morale", m.morale);
    add("XP", m.xp);
    add("Appearing", `${m.number_appearing.dungeon?.dice ?? m.number_appearing.dungeon?.fixed ?? "–"} (lair ${m.number_appearing.lair?.dice ?? m.number_appearing.lair?.fixed ?? "–"})`);
    add("Treasure", m.treasure.letters.join(" "));
    add("Abilities", m.abilities.map((a) => a.name).join(", "));
    add("Family", m.family_id);
  } else if (tab === "spells") {
    const s = t as unknown as SpellTemplate;
    add("List", s.spell_list);
    add("Level", s.level);
    add("Duration", s.duration);
    add("Range", s.range);
  } else {
    for (const k of ["item_type", "category", "cost_gp", "weight_coins", "damage", "ac", "ac_bonus", "qualities", "attack_bonus", "damage_bonus", "charges_dice", "usable_by"]) add(k.replace(/_/g, " "), t[k]);
  }
  add("Description", t.player_intro || t.intro);
  return out;
}

function builtinPanel(ctx: Ctx, id: string): HTMLElement {
  const key = `${tab}:${id}`;
  if (shown?.key !== key) {
    void fetchTemplate(ctx, id).then((t) => {
      shown = { key, t };
      ctx.render();
    }, (e: unknown) => ctx.status(String(e), "bad"));
    return h("p", { class: "dim", textContent: "Loading…" });
  }
  const t = shown.t;
  const canCopy = tab !== "magic";
  return h(
    "div",
    { class: "ed-entity" },
    h(
      "div",
      { class: "ed-say" },
      tab === "monsters" ? monsterThumb(String(t.family_id)) : tab === "items" || tab === "magic" ? itemThumb(id) : null,
      h("div", { class: "grow" }, h("h3", { textContent: String(t.name) }), h("p", { class: "dim small", textContent: `Built in · id ${id} · read-only` })),
    ),
    h("dl", { class: "ed-stats" }, ...stats(t).flatMap(([k, v]) => [h("dt", { textContent: k }), h("dd", { textContent: v })])),
    canCopy
      ? button("Make a custom copy", () => {
          const name = `${String(t.name)} (custom)`;
          ctx.change(() => {
            const c = customCopy(tab as "monsters", ctx.doc(), t, name);
            picked = { custom: true, id: String(c.id) };
          });
        }, "primary small")
      : h("p", { class: "dim small", textContent: "osrlib can't bundle magic items in an adventure, so these are read-only. Treasure caches and referee commands can give them by id." }),
    tab === "items" || tab === "magic" ? section("Art", false, itemArtPicker(ctx, id)) : null,
    tab === "monsters" ? section("Art", false, monsterArtPicker(ctx, String(t.family_id))) : null,
  );
}

// ---- Custom entries ---------------------------------------------------------------------------

/** A guess at the plural, which the author can correct. */
function plural(word: string): string {
  if (/(s|x|z|ch|sh)$/.test(word)) return `${word}es`;
  if (/[^aeiou]y$/.test(word)) return `${word.slice(0, -1)}ies`;
  return `${word}s`;
}

function setMove(m: MonsterTemplate, feet: number) {
  const first = m.movement[0];
  if (!first) return;
  first.rate_feet = feet;
  first.encounter_rate_feet = Math.round(feet / 3);
}

function customPanel(ctx: Ctx, t: Record<string, unknown>, list: Record<string, unknown>[]): HTMLElement {
  const set = (k: string, v: unknown) => ctx.change(() => void (t[k] = v));
  const fields: (HTMLElement | null)[] = [
    row(field("Name", text(String(t.name), (v) => ctx.change(() => {
      t.name = v.trim() || t.name;
      if ("display_name" in t) t.display_name = String(t.name).toLowerCase();
      if ("display_name_plural" in t) t.display_name_plural = plural(String(t.name).toLowerCase());
    }))), h("span", { class: "dim small", textContent: `id ${String(t.id)}` })),
  ];
  if ("display_name_plural" in t) fields.push(field("Plural", text(String(t.display_name_plural ?? ""), (v) => set("display_name_plural", v))));
  if (tab === "monsters") {
    const m = t as unknown as MonsterTemplate;
    const hd = m.hit_dice;
    fields.push(
      row(
        field("AC", num(m.ac, (v) => ctx.change(() => ((m.ac = v ?? 9), (m.ac_ascending = 19 - (v ?? 9)))), { min: -10, max: 9 })),
        field("Hit dice", num(hd.count, (v) => ctx.change(() => ((hd.count = v ?? 1), (hd.average_hp = Math.max(1, Math.floor((hd.count * (hd.die + 1)) / 2) + hd.modifier)))), { min: 0, max: 30 })),
        field("HD +", num(hd.modifier, (v) => ctx.change(() => ((hd.modifier = v ?? 0), (hd.average_hp = Math.max(1, Math.floor((hd.count * (hd.die + 1)) / 2) + hd.modifier)))), { min: -10, max: 30 })),
        field("Morale", num(m.morale, (v) => set("morale", v ?? 7), { min: 2, max: 12 })),
        field("XP", num(m.xp, (v) => set("xp", v ?? 0), { min: 0 })),
      ),
      row(
        field("Move (feet)", num(m.movement[0]?.rate_feet ?? 120, (v) => ctx.change(() => setMove(m, v ?? 120)), { min: 0, step: 30 })),
        field("Appearing", text(m.number_appearing.dungeon?.dice ?? "", (v) => ctx.change(() => void (m.number_appearing.dungeon = { dice: v.trim() || null, fixed: v.trim() ? null : 1, see_below: false })), "e.g. 2d4")),
        field("Family (art)", text(m.family_id, (v) => set("family_id", v.trim() || m.family_id))),
      ),
      h("p", { class: "dim small", textContent: "Attacks, saves, abilities and the rest are in the JSON below." }),
    );
  } else if (tab === "items") {
    const it = t as unknown as Item & Record<string, unknown>;
    fields.push(
      row(
        field("Cost (gp)", num(Number(it.cost_gp), (v) => set("cost_gp", v ?? 0), { min: 0, step: 0.01 })),
        "weight_coins" in it ? field("Weight (coins)", num(Number(it.weight_coins), (v) => set("weight_coins", v ?? 0), { min: 0 })) : null,
        "damage" in it ? field("Damage", text(String(it.damage), (v) => set("damage", v.trim()))) : null,
        "ac" in it && it.ac !== null ? field("AC", num(Number(it.ac), (v) => ctx.change(() => ((it.ac = v), (it.ac_ascending = v === null ? null : 19 - v))), { min: -10, max: 9 })) : null,
        "ac_bonus" in it && it.ac_bonus !== null ? field("AC bonus", num(Number(it.ac_bonus), (v) => set("ac_bonus", v ?? 0))) : null,
      ),
    );
  } else if (tab === "spells") {
    const s = t as unknown as SpellTemplate;
    fields.push(
      row(
        field("List", select<string>(["magic_user", "cleric"], s.spell_list, (v) => set("spell_list", v))),
        field("Level", num(s.level, (v) => set("level", v ?? 1), { min: 1, max: 6 })),
        field("Duration", text(s.duration, (v) => set("duration", v))),
        field("Range", text(s.range, (v) => set("range", v))),
      ),
      h("p", { class: "dim small", textContent: "Duration and range here are the words players read; duration_spec, range_spec and the modes below are what osrlib runs." }),
    );
  }
  if ("intro" in t) fields.push(field("Description", area(String(t.player_intro || t.intro || ""), (v) => ctx.change(() => void Object.assign(t, tab === "monsters" ? { intro: v, player_intro: v } : { intro: v })), 3)));
  const json = { ...t };
  return h(
    "div",
    { class: "ed-entity" },
    tab === "monsters" ? row(monsterThumb(String(t.family_id)), h("strong", { textContent: "Custom monster" })) : tab === "items" ? row(itemThumb(String(t.id)), h("strong", { textContent: "Custom item" })) : h("strong", { textContent: "Custom spell" }),
    ...fields,
    tab === "monsters" ? section("Art", true, monsterArtPicker(ctx, String(t.family_id))) : null,
    tab === "items" ? section("Art", true, itemArtPicker(ctx, String(t.id))) : null,
    section(
      "All fields (JSON)",
      false,
      h("p", { class: "dim small", textContent: "osrlib's template, as the adventure bundles it. The checker reports anything osrlib refuses." }),
      jsonBox(json, (v) =>
        ctx.change(() => {
          if (!v || typeof v !== "object" || Array.isArray(v)) return;
          const next = v as Record<string, unknown>;
          if (next.id !== t.id) next.id = t.id;
          for (const k of Object.keys(t)) delete t[k];
          Object.assign(t, next);
        }), 14),
    ),
    button(`Delete ${String(t.name)}`, () => {
      const uses = JSON.stringify({ d: ctx.doc(), b: ctx.bx() }).split(`"${String(t.id)}"`).length - 2;
      if (!confirm(uses > 0 ? `${String(t.name)} is named ${uses} more time${uses === 1 ? "" : "s"} in the module. Delete anyway?` : `Delete ${String(t.name)}?`)) return;
      ctx.change(() => {
        list.splice(list.indexOf(t), 1);
        picked = null;
      });
    }, "quiet small danger"),
  );
}

// ---- The page ---------------------------------------------------------------------------------

export function databasesPage(ctx: Ctx): HTMLElement[] {
  const mine = customs(ctx);
  const cat = catalog(ctx);
  const q = filter.toLowerCase();
  const matches = (cat ?? []).filter((e) => !q || e.name.toLowerCase().includes(q) || e.id.includes(q));
  const tabBtn = (t: Tab, label: string) =>
    h("button", {
      type: "button",
      class: `small${tab === t ? " primary" : " quiet"}`,
      textContent: label,
      onclick: () => {
        tab = t;
        picked = null;
        ctx.render();
      },
    });
  const item = (e: Entry, custom: boolean) =>
    h(
      "button",
      {
        type: "button",
        class: `tree-item ed-li${picked?.custom === custom && picked.id === e.id ? " active" : ""}`,
        onclick: () => {
          picked = { custom, id: e.id };
          ctx.render();
        },
      },
      h("span", { textContent: e.name }),
      h("small", { class: "dim", textContent: e.id }),
    );
  const search = h("input", { type: "search", value: filter, placeholder: "Search…" }) as HTMLInputElement;
  search.addEventListener("input", () => {
    filter = search.value;
    const pos = search.selectionStart;
    ctx.render();
    const again = document.querySelector<HTMLInputElement>(".ed-list input[type=search]");
    again?.focus();
    if (again && pos !== null) again.setSelectionRange(pos, pos);
  });
  const custom = picked?.custom ? mine.find((x) => x.id === picked!.id) : undefined;
  return [
    h("h2", { textContent: "Databases" }),
    row(tabBtn("monsters", "Monsters"), tabBtn("items", "Equipment"), tabBtn("spells", "Spells"), tabBtn("magic", "Magic items")),
    h(
      "div",
      { class: "ed-split" },
      h(
        "nav",
        { class: "ed-list" },
        tab === "magic" ? null : h("h4", { textContent: `This adventure (${mine.length})` }),
        ...mine.map((x) => item({ id: String(x.id), name: String(x.name) }, true)),
        tab !== "magic" && !mine.length ? h("p", { class: "dim small", textContent: "None yet. Pick a built-in one and make a custom copy." }) : null,
        h("h4", { textContent: `Built in${cat ? ` (${cat.length})` : ""}` }),
        search,
        ...(cat ? matches.slice(0, 150).map((e) => item(e, false)) : [h("p", { class: "dim small", textContent: "Loading…" })]),
        matches.length > 150 ? h("p", { class: "dim small", textContent: `${matches.length - 150} more: search to narrow.` }) : null,
      ),
      h("div", { class: "ed-detail" }, custom ? customPanel(ctx, custom, mine) : picked && !picked.custom ? builtinPanel(ctx, picked.id) : h("p", { class: "dim", textContent: "Pick an entry. Built-in ones are read-only; make a custom copy to change one and bundle it with the adventure." })),
    ),
  ];
}
