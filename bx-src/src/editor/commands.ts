// Referee commands in the editor: the consequences of osrlib triggers, quest rewards and BX event
// steps. Each command type has a template, and each field gets a control that fits it (a member
// picker, an item or monster picker, coins, a place). Anything else is edited as JSON.
import type { AdventureDocument, BxApi } from "../engine/api";
import { h } from "../game/dom";
import type { FlagValue, Sidecar } from "../module/sidecar";
import { area, button, check, field, num, row, select, text } from "./form";
import { payloadOf } from "./model";

/** What the editor's panels share. */
export interface Ctx {
  api: BxApi;
  doc(): AdventureDocument;
  bx(): Sidecar;
  /** The open module, the same object until another is opened. */
  project(): object | null;
  /** One undo step, then save, validate and redraw. */
  change(fn: () => void, redraw?: "map" | "all"): void;
  status(msg: string, kind?: "" | "bad" | "ok"): void;
  monsters: { id: string; name: string }[];
  equipment: { id: string; name: string }[];
  /** Show a cell on the map. */
  goTo(dungeon: string, level: number, cell?: [number, number]): void;
  render(): void;
}

const COINS0 = { pp: 0, gp: 0, ep: 0, sp: 0, cp: 0 };

/** A starting point for each command an author may add. */
export function commandTemplate(type: string, ctx: Ctx): Record<string, unknown> {
  const p = payloadOf(ctx.doc());
  const d = p.dungeons[0]!;
  const place = { dungeon_id: d.id, level_number: d.levels[0]!.number };
  const t: Record<string, Record<string, unknown>> = {
    set_flag: { key: "a_flag", value: true },
    increment_flag: { key: "a_counter", by: 1 },
    grant_item: { character_id: "@first", item_id: ctx.equipment[0]?.id ?? "", quantity: 1, spell_ids: [] },
    remove_item: { character_id: "@first", item_id: ctx.equipment[0]?.id ?? "", quantity: 1 },
    grant_coins: { character_id: "@first", coins: { ...COINS0, gp: 10 }, coins_dice: null, denomination: "gp" },
    remove_coins: { character_id: "@first", coins: { ...COINS0, gp: 10 }, value_cp: null },
    award_xp: { character_id: "@party", amount: 100 },
    heal_member: { character_id: "@party", amount: null, amount_dice: "1d6", healing_source: "magical" },
    damage_member: { character_id: "@first", amount: null, amount_dice: "1d6", element: null, destructive: false },
    spawn_monsters: { template_id: ctx.monsters.find((m) => m.id === "giant_rat")?.id ?? ctx.monsters[0]?.id ?? "", count_dice: "1d4", count_fixed: null, distance_feet: 30, stance: null, aware: true, party_aware: true, stance_fixed: false },
    spawn_npc_party: { party_kind: "basic", count_dice: null, count_fixed: 4, distance_feet: 30 },
    set_door_state: { ...place, x: 0, y: 0, direction: "north", open: true, wedged: null, discovered: true, unlocked: true, held_turns: null, hold_caster_level: null, wizard_lock_level: null },
    set_hidden_state: { ...place, feature_id: null, x: 0, y: 0, side: "north", found: true },
    set_trap_state: { ...place, area_id: null, feature_id: null, state: "disarmed", witnessed: true },
    resolve_area: { ...place, area_id: d.levels[0]!.areas[0]?.id ?? "" },
    place_party: { location: { kind: "dungeon", ...place, position: [0, 0], facing: "north" } },
    advance_time: { n: 1, n_dice: null, unit: "turn" },
    end_encounter: { outcome: "departed", resolve_area: false },
    grant_valuable: { character_id: "@first", kind: "gem", name: "a gem", phrase: "", value_gp: 50, weight_coins: 1 },
    activate_quest: { quest_id: p.quests[0]?.id ?? "" },
    complete_quest: { quest_id: p.quests[0]?.id ?? "", grant_rewards: true },
    complete_objective: { quest_id: p.quests[0]?.id ?? "", objective_id: p.quests[0]?.objectives[0]?.id ?? "" },
    reveal_objective: { quest_id: p.quests[0]?.id ?? "", objective_id: p.quests[0]?.objectives[0]?.id ?? "" },
    add_journal_entry: { text: "", speaker: null },
    remove_member: { character_id: "@chosen", give_to: null },
  };
  return { command_type: type, source: null, ...(t[type] ?? {}) };
}

/** The commands osrlib takes as trigger consequences and quest rewards. */
export const CONSEQUENCES = [
  "set_flag", "increment_flag", "grant_item", "remove_item", "grant_coins", "remove_coins", "award_xp", "grant_valuable",
  "heal_member", "damage_member", "spawn_monsters", "spawn_npc_party", "set_door_state", "set_hidden_state", "set_trap_state",
  "resolve_area", "place_party", "advance_time", "end_encounter",
];

const ENUMS: Record<string, readonly string[]> = {
  direction: ["north", "east", "south", "west"],
  side: ["north", "east", "south", "west"],
  facing: ["north", "east", "south", "west"],
  denomination: ["gp", "sp", "cp", "ep", "pp"],
  healing_source: ["magical", "natural"],
  unit: ["round", "turn", "day"],
  outcome: ["departed", "parley"],
  party_kind: ["basic", "expert"],
  state: ["armed", "disarmed", "sprung"],
  kind: ["gem", "jewellery"],
  stance: ["", "attacks", "hostile", "uncertain", "indifferent", "friendly"],
  element: ["", "fire", "cold", "electricity", "acid", "poison"],
};

/** Read a flag value typed as text: true, false, a number, or a string. */
export function parseValue(v: string): FlagValue {
  const t = v.trim();
  if (t === "true") return true;
  if (t === "false") return false;
  if (t !== "" && !Number.isNaN(Number(t))) return Number(t);
  return t;
}

const opts = (list: { id: string; name: string }[], current: string): [string, string][] => {
  const out = list.map((x) => [x.id, x.name] as [string, string]);
  if (current && !list.some((x) => x.id === current)) out.unshift([current, `${current} (unknown)`]);
  return out;
};

/**
 * The form for one command. `set` is called with the whole command after any change; `who`
 * lists the member choices for character_id fields.
 */
export function commandForm(ctx: Ctx, cmd: Record<string, unknown>, set: (c: Record<string, unknown>) => void, who: string[], allowed: string[]): HTMLElement {
  const p = payloadOf(ctx.doc());
  const items = [...p.items.map((i) => ({ id: i.id, name: `${i.name} (this adventure)` })), ...ctx.equipment];
  const monsters = [...p.monsters.map((m) => ({ id: m.id, name: `${m.name} (this adventure)` })), ...ctx.monsters];
  const quests = p.quests.map((q) => ({ id: q.id, name: q.name || q.id }));
  const put = (k: string, v: unknown) => set({ ...cmd, [k]: v });
  const type = String(cmd.command_type);
  const fields: HTMLElement[] = [];
  for (const [k, v] of Object.entries(cmd)) {
    if (k === "command_type" || k === "source") continue;
    const label = k.replace(/_/g, " ");
    let control: HTMLElement;
    if (k === "character_id" || k === "give_to") control = select<string>([...who.map((w) => [w, { "@party": "everyone", "@first": "the first member", "@chosen": "the member who tried", "@carrier": "whoever carries the item" }[w] ?? w] as [string, string]), ...(k === "give_to" ? [["", "nobody"] as [string, string]] : [])], String(v ?? ""), (x) => put(k, x || null));
    else if (k === "item_id") control = select<string>(opts(items, String(v)), String(v), (x) => put(k, x));
    else if (k === "template_id") control = select<string>(opts(monsters, String(v)), String(v), (x) => put(k, x));
    else if (k === "quest_id") control = select<string>(opts(quests, String(v)), String(v), (x) => put(k, x));
    else if (k === "objective_id") {
      const q = p.quests.find((z) => z.id === cmd.quest_id);
      control = select<string>(opts((q?.objectives ?? []).map((o) => ({ id: o.id, name: o.name || o.id })), String(v)), String(v), (x) => put(k, x));
    } else if (k === "dungeon_id") control = select<string>(opts(p.dungeons.map((d) => ({ id: d.id, name: d.name || d.id })), String(v)), String(v), (x) => put(k, x));
    else if (k === "value" && type === "set_flag") control = text(String(v), (x) => put(k, parseValue(x)), "true, 3 or a word");
    else if (k === "coins" && v && typeof v === "object") {
      const c = v as Record<string, number>;
      control = h("div", { class: "ed-coins" }, ...(["pp", "gp", "ep", "sp", "cp"] as const).map((d) => field(d, num(c[d] ?? 0, (x) => put(k, { ...c, [d]: x ?? 0 }), { min: 0 }))));
    } else if (k === "location" && v && typeof v === "object") {
      const loc = v as { kind: string; dungeon_id: string | null; level_number: number | null; position: [number, number] | null; facing: string | null };
      const upd = (patch: Partial<typeof loc>) => put(k, { ...loc, ...patch });
      control = h(
        "div",
        {},
        row(
          select<string>([["dungeon", "in a dungeon"], ["town", "in town"]], loc.kind, (x) => upd(x === "town" ? { kind: "town", dungeon_id: null, level_number: null, position: null, facing: null } : { kind: "dungeon", dungeon_id: p.dungeons[0]!.id, level_number: 1, position: [0, 0], facing: "north" })),
          loc.kind === "dungeon" ? select<string>(opts(p.dungeons.map((d) => ({ id: d.id, name: d.name || d.id })), loc.dungeon_id ?? ""), loc.dungeon_id ?? "", (x) => upd({ dungeon_id: x })) : null,
        ),
        loc.kind === "dungeon"
          ? row(
              field("level", num(loc.level_number, (x) => upd({ level_number: x ?? 1 }), { min: 1 })),
              field("x", num(loc.position?.[0] ?? 0, (x) => upd({ position: [x ?? 0, loc.position?.[1] ?? 0] }), { min: 0 })),
              field("y", num(loc.position?.[1] ?? 0, (x) => upd({ position: [loc.position?.[0] ?? 0, x ?? 0] }), { min: 0 })),
              field("facing", select<string>(ENUMS.facing!, loc.facing ?? "north", (x) => upd({ facing: x }))),
            )
          : null,
      );
    } else if (ENUMS[k] && (typeof v === "string" || v === null)) control = select<string>(ENUMS[k]!.map((e) => [e, e || "none"] as [string, string]), String(v ?? ""), (x) => put(k, x || null));
    else if (typeof v === "boolean") control = check(label, v, (x) => put(k, x));
    else if (v === null && /^(open|wedged|discovered|unlocked)$/.test(k)) control = select<string>([["", "unchanged"], ["true", "yes"], ["false", "no"]], "", (x) => put(k, x === "" ? null : x === "true"));
    else if (typeof v === "number" || (v === null && /amount|count_fixed|value_gp|weight_coins|held_turns|level|value_cp|^n$|^x$|^y$/.test(k))) control = num(v as number | null, (x) => put(k, x), { blank: v === null || /amount|count_fixed|value_cp|^n$/.test(k) });
    else if (typeof v === "string" || v === null) control = k === "text" ? area(String(v ?? ""), (x) => put(k, x), 2) : text(String(v ?? ""), (x) => put(k, x.trim() === "" && v === null ? null : x));
    else control = jsonBox(v, (x) => put(k, x));
    fields.push(typeof v === "boolean" ? control : field(label, control));
  }
  const kinds = allowed.includes(type) ? allowed : [type, ...allowed];
  return h(
    "div",
    { class: "ed-command" },
    row(
      select<string>(kinds.map((c) => [c, c.replace(/_/g, " ")] as [string, string]), type, (x) => set(commandTemplate(x, ctx))),
      button("JSON", () => {
        const raw = prompt("The command as JSON:", JSON.stringify(cmd));
        if (raw === null) return;
        try {
          set(JSON.parse(raw) as Record<string, unknown>);
        } catch {
          ctx.status("That isn't valid JSON.", "bad");
        }
      }, "quiet small"),
    ),
    ...fields,
  );
}

/** A JSON text box for a value the form has no control for. */
export function jsonBox(v: unknown, set: (v: unknown) => void, rows = 3): HTMLTextAreaElement {
  const el = area(JSON.stringify(v, null, 1), (x) => {
    try {
      set(JSON.parse(x));
      el.classList.remove("bad");
    } catch {
      el.classList.add("bad");
    }
  }, rows);
  el.classList.add("mono");
  return el;
}

/** A list of commands with add, remove and reorder. */
export function commandList(ctx: Ctx, list: Record<string, unknown>[], who: string[], allowed: string[], addLabel = "+ Command"): HTMLElement {
  return h(
    "div",
    { class: "ed-commands" },
    ...list.map((c, i) =>
      h(
        "div",
        { class: "ed-card" },
        commandForm(ctx, c, (x) => ctx.change(() => void (list[i] = x)), who, allowed),
        row(
          i > 0 ? button("↑", () => ctx.change(() => void list.splice(i - 1, 0, list.splice(i, 1)[0]!)), "quiet small") : null,
          button("Remove", () => ctx.change(() => void list.splice(i, 1)), "quiet small danger"),
        ),
      ),
    ),
    button(addLabel, () => ctx.change(() => void list.push(commandTemplate(allowed[0]!, ctx)))),
  );
}
