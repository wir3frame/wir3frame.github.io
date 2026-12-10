// The town editor (PLAN Phase 8): the town's text, which services it offers, what its temple
// charges, how far each dungeon is, and what the tavern talks about. Services and prices are
// osrlib's (they travel with the adventure); rumours are BX's, in the sidecar.
import { h } from "../game/dom";
import type { Rumour } from "../module/sidecar";
import { type Ctx, parseValue } from "./commands";
import { addEvent, openEvent, triggerText } from "./events";
import { area, button, check, field, num, row, section, text } from "./form";
import { payloadOf } from "./model";

/** The services BX's town screen opens. The tavern and inn are always there. */
const KNOWN: [string, string, string][] = [
  ["equipment", "Shop", "Buy and sell the equipment catalog."],
  ["temple healing", "Temple", "Pay for cures and raising the dead."],
  ["treasure buyers", "Treasure buyers", "Sell gems and jewellery, and change coins."],
];

const HEALING: [string, string][] = [
  ["cure_light_wounds", "Cure light wounds"],
  ["cure_serious_wounds", "Cure serious wounds"],
  ["cure_disease", "Cure disease"],
  ["neutralize_poison", "Neutralize poison"],
  ["remove_curse", "Remove curse"],
  ["raise_dead", "Raise dead"],
];

export function townPage(ctx: Ctx, show: () => void): HTMLElement[] {
  const p = payloadOf(ctx.doc());
  const t = p.town;
  const b = ctx.bx();
  const custom = t.services.filter((s) => !KNOWN.some(([k]) => k === s));
  const rumours = b.rumours ?? [];
  const setRumours = (next: Rumour[]) =>
    ctx.change(() => {
      if (next.length) b.rumours = next;
      else delete b.rumours;
    });
  const townEvents = (b.events ?? []).filter((e) => e.trigger.on === "town" || (e.trigger.on === "action" && e.trigger.where === "town"));
  return [
    h("h2", { textContent: t.name || "The town" }),
    section(
      "The town",
      true,
      field("Name", text(t.name, (v) => ctx.change(() => void (t.name = v)))),
      field("Description", area(t.description, (v) => ctx.change(() => void (t.description = v)), 4), "Shown while the party is in town."),
      field("Referee notes", area(t.referee_notes, (v) => ctx.change(() => void (t.referee_notes = v)), 2)),
    ),
    section(
      "Services",
      true,
      h("p", { class: "dim small", textContent: "The tavern and inn are always open. The others open only if the town offers them." }),
      ...KNOWN.map(([id, label, hint]) =>
        check(label, t.services.includes(id), (on) => ctx.change(() => void (t.services = on ? [...t.services, id] : t.services.filter((s) => s !== id))), hint),
      ),
      field(
        "Other services",
        text(custom.join(", "), (v) =>
          ctx.change(() => {
            const extra = v.split(",").map((x) => x.trim()).filter(Boolean);
            t.services = [...t.services.filter((s) => KNOWN.some(([k]) => k === s)), ...extra];
          }),
        ),
        "Comma separated. osrlib lists them; BX shows the ones it knows.",
      ),
    ),
    section(
      "Temple prices",
      t.services.includes("temple healing"),
      h("p", { class: "dim small", textContent: "In gold pieces. Blank: osrlib's standard price. 0 makes the service unavailable." }),
      ...HEALING.map(([id, label]) =>
        field(
          label,
          num(t.healing_prices[id] ?? null, (v) =>
            ctx.change(() => {
              if (v === null) delete t.healing_prices[id];
              else t.healing_prices[id] = v;
            }), { min: 0, blank: true }),
        ),
      ),
    ),
    section(
      "Travel",
      true,
      h("p", { class: "dim small", textContent: "Exploration turns from town to each dungeon's entrance, each way. Torches burn and rations go meanwhile." }),
      ...p.dungeons.map((d) => field(d.name || d.id, num(t.travel_turns[d.id] ?? 1, (v) => ctx.change(() => void (t.travel_turns[d.id] = v ?? 1)), { min: 0, max: 144 }))),
    ),
    section(
      `Tavern rumours (${rumours.length})`,
      true,
      h("p", { class: "dim small", textContent: "The tavern's “Listen for rumours” tells one at random. A rumour can set a flag, so hearing it can start a quest or open a conversation." }),
      ...rumours.map((r, i) =>
        h(
          "div",
          { class: "ed-card" },
          area(r.text, (v) => setRumours(rumours.map((x, j) => (j === i ? { ...x, text: v } : x))), 2),
          row(
            check("Sets a flag", !!r.flag, (on) => setRumours(rumours.map((x, j) => (j === i ? { text: x.text, ...(on ? { flag: { key: `rumour.${i + 1}`, value: true } } : {}) } : x)))),
            r.flag ? text(r.flag.key, (v) => setRumours(rumours.map((x, j) => (j === i ? { ...x, flag: { ...x.flag!, key: v.trim() } } : x))), "flag") : null,
            r.flag ? text(String(r.flag.value), (v) => setRumours(rumours.map((x, j) => (j === i ? { ...x, flag: { ...x.flag!, value: parseValue(v) } } : x))), "value") : null,
            h("span", { class: "grow" }),
            button("✕", () => setRumours(rumours.filter((_, j) => j !== i)), "quiet small"),
          ),
        ),
      ),
      button("+ Rumour", () => setRumours([...rumours, { text: "" }])),
    ),
    section(
      `Town events: ${townEvents.length}`,
      true,
      ...townEvents.map((e) => h("button", { type: "button", class: "tree-item ed-li", onclick: () => (openEvent(e.id), show()) }, h("span", { textContent: e.name || e.id }), h("small", { class: "dim", textContent: triggerText(e.trigger, ctx) }))),
      row(
        button("+ On arriving", () => (ctx.change(() => void addEvent(ctx, { on: "town" }, "Arriving in town")), show())),
        button("+ Button in town", () => (ctx.change(() => void addEvent(ctx, { on: "action", label: "Visit someone", where: "town" }, "A visit in town")), show())),
      ),
    ),
  ];
}
