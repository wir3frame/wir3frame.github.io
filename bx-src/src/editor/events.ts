// BX events in the editor (PLAN Phase 8): where an event starts (a cell, an area, a button, a flag,
// town or the start of the game), its conditions, and its steps, drawn as a tree of nodes. A
// question's choices, a password's answers and a roll's success and failure are branches, each
// with its own steps, so a dialog tree reads top to bottom. Pictures and NPC portraits preview as
// the game will draw them. Also the cast: the NPCs events show and quote.
import { CLASS_IDS } from "../art/pcs";
import { FAMILIES } from "../art/monsters";
import { NPC_PRESETS } from "../art/npcs";
import { ROOMS } from "../art/town-scenes";
import { SCENES, SCENE_IDS } from "../art/scenes";
import { h } from "../game/dom";
import { npcPortrait, picMarkup } from "../game/pictures";
import { ABILITIES, type BxEvent, type Condition, EVENT_COMMANDS, type FlagValue, type Npc, type Pic, type Step, type Trigger } from "../module/sidecar";
import { type Ctx, commandForm, commandTemplate, parseValue } from "./commands";
import { area, button, check, field, keyedSection, num, row, section, select, text } from "./form";
import { areaAt, freshId, levelOf, payloadOf } from "./model";
import { type Side, parseSide, sideKey } from "../view3d/wall-looks";

let pickedEvent: string | null = null;
let pickedNpc: string | null = null;
/** Steps the author folded away, by their path in the event. */
const folded = new Set<string>();

export function openEvent(id: string | null) {
  pickedEvent = id;
  pickedNpc = null;
}

const familyNames = () => Object.keys(FAMILIES).sort();

// ---- Describing things ------------------------------------------------------------------------

export function triggerText(t: Trigger, ctx?: Ctx): string {
  const areaName = (d: string, l: number, a: string) => {
    const lv = ctx ? levelOf(ctx.doc(), d, l) : undefined;
    return lv?.areas.find((z) => z.id === a)?.name || a;
  };
  switch (t.on) {
    case "start":
      return "When a new game starts";
    case "town":
      return t.town ? `When the party reaches the town ${t.town}` : "When the party reaches town";
    case "hex":
      return typeof t.at === "string" ? `When the party comes to hex ${t.at}` : `When the party first comes to any of ${t.at.length} hexes`;
    case "area":
      return `On entering ${areaName(t.dungeon, t.level, t.area)} (${t.dungeon} ${t.level})`;
    case "cell":
      return `On stepping onto ${t.x},${t.y} (${t.dungeon} ${t.level})`;
    case "flag":
      return `When ${t.key} ${t.value === undefined ? "is set" : `becomes ${String(t.value)}`}`;
    case "action":
      return `Button “${t.label}” ${t.where === "town" ? "in town" : "town" in t.where ? `in the town ${t.where.town}` : "hex" in t.where ? `on hex ${t.where.hex}` : "wall" in t.where ? `at the ${wallName(t.where.wall)} (${t.where.dungeon} ${t.where.level})` : `in ${areaName(t.where.dungeon, t.where.level, t.where.area)}`}`;
  }
}

/** One hex, or a list of them, as typed. */
const hexList = (v: string): string | string[] => {
  const all = v.split(/[\s,]+/).filter(Boolean);
  return all.length > 1 ? all : (all[0] ?? "");
};

/** "the north wall of 3,1", for a wall side "3,1:north". */
export function wallName(side: string): string {
  const at = parseSide(side);
  return at ? `${at.dir} wall of ${at.x},${at.y}` : side;
}

const STEP_KINDS: [Step["do"], string][] = [
  ["text", "Text"],
  ["say", "NPC says"],
  ["ask", "Question"],
  ["input", "Password"],
  ["who_tries", "Who tries"],
  ["random", "Chance"],
  ["if", "If flags"],
  ["chain", "Chain to event"],
  ["flag", "Set flag"],
  ["add", "Add to flag"],
  ["journal", "Journal"],
  ["referee", "Referee command"],
  ["battlefield", "Battlefield"],
  ["end", "End event"],
];

const kindName = (k: Step["do"]) => STEP_KINDS.find(([d]) => d === k)?.[1] ?? k;

function ensureNpc(ctx: Ctx): string {
  const b = ctx.bx();
  b.npcs ??= {};
  const first = Object.keys(b.npcs)[0];
  if (first) return first;
  b.npcs.stranger = { name: "A stranger" };
  return "stranger";
}

/** The battlefields drawn for events to call for, by name. */
const eventFields = (ctx: Ctx) =>
  Object.keys(ctx.bx().world?.battlefields ?? {})
    .filter((k) => k.startsWith("event:"))
    .map((k) => k.slice(6));

function blankStep(ctx: Ctx, kind: Step["do"]): Step {
  switch (kind) {
    case "text":
      return { do: "text", text: "" };
    case "say":
      return { do: "say", npc: ensureNpc(ctx), text: "" };
    case "ask":
      return { do: "ask", text: "", choices: [{ label: "Yes", steps: [] }, { label: "No", steps: [] }] };
    case "input":
      return { do: "input", text: "", answers: [{ match: ["friend"], steps: [] }], otherwise: [] };
    case "who_tries":
      return { do: "who_tries", text: "", ability: "str", success: [], failure: [] };
    case "random":
      return { do: "random", chance_in_six: 3, success: [], failure: [] };
    case "if":
      return { do: "if", when: [{ flag: "", set: true }], then: [], else: [] };
    case "chain":
      return { do: "chain", event: ctx.bx().events?.find((e) => e.id !== pickedEvent)?.id ?? "" };
    case "flag":
      return { do: "flag", key: "", value: true };
    case "add":
      return { do: "add", key: "", by: 1 };
    case "journal":
      return { do: "journal", text: "" };
    case "referee":
      return { do: "referee", command: commandTemplate("grant_item", ctx) as Step & { command_type: string } };
    case "battlefield":
      return { do: "battlefield", field: eventFields(ctx)[0] ?? "" };
    case "end":
      return { do: "end" };
  }
}

// ---- Small controls ---------------------------------------------------------------------------

function preview(markup: string, cls = "ed-preview"): HTMLElement {
  const el = h("div", { class: cls });
  el.innerHTML = markup;
  return el;
}

function npcSelect(ctx: Ctx, value: string | undefined, set: (v: string | undefined) => void, optional: boolean): HTMLSelectElement {
  const npcs = Object.entries(ctx.bx().npcs ?? {}).map(([id, n]) => [id, n.name || id] as [string, string]);
  if (value && !npcs.some(([id]) => id === value)) npcs.unshift([value, `${value} (missing)`]);
  return select<string>([...(optional ? [["", "nobody"] as [string, string]] : []), ...npcs], value ?? "", (v) => set(v || undefined));
}

/** A picture: none, an NPC, a monster family, an item, a scene or an imported SVG, with its preview. */
export function picPicker(ctx: Ctx, pic: Pic | undefined, set: (p: Pic | undefined) => void): HTMLElement {
  const kind = !pic ? "" : "npc" in pic ? "npc" : "monster" in pic ? "monster" : "item" in pic ? "item" : "scene" in pic ? "scene" : "svg";
  const b = ctx.bx();
  const ids: Record<string, [string, string][]> = {
    npc: Object.entries(b.npcs ?? {}).map(([id, n]) => [id, n.name || id]),
    monster: familyNames().map((f) => [f, f.replace(/_/g, " ")]),
    item: [...payloadOf(ctx.doc()).items.map((i) => [i.id, `${i.name} (this adventure)`] as [string, string]), ...ctx.equipment.map((i) => [i.id, i.name] as [string, string])],
    scene: SCENE_IDS.map((id) => [id, `${SCENES[id]!.name}: ${SCENES[id]!.about.toLowerCase()}`]),
    svg: Object.keys(b.svgs ?? {}).map((id) => [id, id]),
  };
  const current = pic ? (Object.values(pic)[0] as string) : "";
  const make = (k: string, id: string): Pic | undefined => (k ? ({ [k]: id } as Pic) : undefined);
  return h(
    "div",
    { class: "ed-pic" },
    row(
      select<string>([["", "no picture"], ["npc", "an NPC"], ["monster", "a monster"], ["item", "an item"], ["scene", "a scene"], ["svg", "an imported picture"]], kind, (k) => set(make(k, ids[k]?.[0]?.[0] ?? ""))),
      kind ? select<string>(ids[kind]!.length ? ids[kind]! : [["", "(none yet)"]], current, (id) => set(make(kind, id))) : null,
    ),
    pic ? preview(picMarkup(b, pic)) : null,
  );
}

/** BX conditions: a flag equals a value, is at least a number, or is set at all. */
export function bxConditions(ctx: Ctx, list: Condition[], set: (l: Condition[]) => void, label = "+ Condition"): HTMLElement {
  return h(
    "div",
    { class: "ed-conds" },
    ...list.map((c, i) => {
      const op = "equals" in c ? "equals" : "at_least" in c ? "at_least" : "set";
      const value = "equals" in c ? String(c.equals) : "at_least" in c ? String(c.at_least) : "";
      const put = (next: Condition) => set(list.map((x, j) => (j === i ? next : x)));
      const base = { flag: c.flag, ...(c.not ? { not: true } : {}) };
      return row(
        text(c.flag, (v) => put({ ...c, flag: v.trim() }), "flag"),
        select<string>([["equals", "equals"], ["at_least", "is at least"], ["set", "is set"]], op, (o) =>
          put(o === "equals" ? { ...base, equals: true } : o === "at_least" ? { ...base, at_least: 1 } : { ...base, set: true }),
        ),
        op === "set" ? null : text(value, (v) => put(op === "equals" ? { ...base, equals: parseValue(v) } : { ...base, at_least: Number(v) || 0 }), "value"),
        check("not", !!c.not, (v) => put({ ...c, not: v || undefined } as Condition)),
        button("✕", () => set(list.filter((_, j) => j !== i)), "quiet small"),
      );
    }),
    button(label, () => set([...list, { flag: "", set: true }]), "quiet small"),
  );
}

// ---- The trigger ------------------------------------------------------------------------------

function placeFields(ctx: Ctx, at: { dungeon: string; level: number }, set: (patch: { dungeon?: string; level?: number }) => void): HTMLElement[] {
  const p = payloadOf(ctx.doc());
  const d = p.dungeons.find((z) => z.id === at.dungeon);
  return [
    field("Dungeon", select<string>(p.dungeons.map((z) => [z.id, z.name || z.id] as [string, string]), at.dungeon, (v) => set({ dungeon: v, level: p.dungeons.find((z) => z.id === v)?.levels[0]?.number ?? 1 }))),
    field("Level", select<string>((d?.levels ?? []).map((l) => [String(l.number), `${l.number}. ${l.name}`] as [string, string]), String(at.level), (v) => set({ level: Number(v) }))),
  ];
}

function areaOptions(ctx: Ctx, dungeon: string, level: number): [string, string][] {
  return (levelOf(ctx.doc(), dungeon, level)?.areas ?? []).map((a) => [a.id, a.name || a.id]);
}

function triggerForm(ctx: Ctx, e: BxEvent): HTMLElement {
  const p = payloadOf(ctx.doc());
  const d0 = p.dungeons[0]!;
  const l0 = d0.levels[0]!;
  const set = (t: Trigger) => ctx.change(() => void (e.trigger = t));
  const t = e.trigger;
  const fresh = (on: Trigger["on"]): Trigger => {
    const place = { dungeon: d0.id, level: l0.number };
    switch (on) {
      case "start":
      case "town":
        return { on };
      case "hex":
        return { on, at: p.setting?.towns[0]?.at ?? "0101" };
      case "area":
        return { on, ...place, area: l0.areas[0]?.id ?? "" };
      case "cell":
        return { on, ...place, x: l0.entrance?.[0] ?? 0, y: l0.entrance?.[1] ?? 0 };
      case "flag":
        return { on, key: "" };
      case "action":
        return { on, label: "Look around", where: "town" };
    }
  };
  const out: (HTMLElement | null)[] = [
    select<Trigger["on"]>(
      [["cell", "the party steps onto a cell"], ["area", "the party enters an area"], ["action", "the player presses a button"], ["flag", "a flag is set"], ["town", "the party reaches town"], ...(p.setting ? [["hex", "the party comes to a hex"] as [Trigger["on"], string]] : []), ["start", "a new game starts"]],
      t.on,
      (on) => set(fresh(on)),
    ),
  ];
  if (t.on === "area" || t.on === "cell") {
    out.push(row(...placeFields(ctx, t, (patch) => set({ ...t, ...patch, ...(t.on === "area" && patch.level !== undefined ? { area: areaOptions(ctx, patch.dungeon ?? t.dungeon, patch.level)[0]?.[0] ?? "" } : {}) } as Trigger))));
    if (t.on === "area") out.push(field("Area", select<string>(areaOptions(ctx, t.dungeon, t.level), t.area, (v) => set({ ...t, area: v }))));
    else
      out.push(
        row(
          field("x", num(t.x, (v) => set({ ...t, x: v ?? 0 }), { min: 0 })),
          field("y", num(t.y, (v) => set({ ...t, y: v ?? 0 }), { min: 0 })),
          button("Show on map", () => ctx.goTo(t.dungeon, t.level, [t.x, t.y]), "quiet small"),
        ),
      );
  }
  const towns = (p.setting?.towns ?? []).map((x) => [x.id, x.town.name || x.id] as [string, string]);
  if (t.on === "town" && towns.length > 1) out.push(field("Which town", select<string>([["", "any of them"], ...towns], t.town ?? "", (v) => set({ on: "town", ...(v ? { town: v } : {}) }))));
  if (t.on === "hex") out.push(field("Hex", text([t.at].flat().join(" "), (v) => set({ on: "hex", at: hexList(v) }), "0304, or several: 0304 0305")));
  if (t.on === "flag") out.push(row(field("Flag", text(t.key, (v) => set({ ...t, key: v.trim() }))), field("Value", text(t.value === undefined ? "" : String(t.value), (v) => set({ on: "flag", key: t.key, ...(v.trim() ? { value: parseValue(v) } : {}) }), "any value"))));
  if (t.on === "action") {
    const w = t.where;
    out.push(
      field("Button", text(t.label, (v) => set({ ...t, label: v.trim() || t.label }))),
      field(
        "Where",
        select<string>([["town", towns.length > 1 ? "in any town" : "in town"], ...(p.setting ? [["one", "in one town"], ["hex", "on a hex"]] as [string, string][] : []), ["area", "in an area"], ["wall", "facing a wall"]], w === "town" ? "town" : "town" in w ? "one" : "hex" in w ? "hex" : "wall" in w ? "wall" : "area", (v) =>
          set({
            ...t,
            where:
              v === "town"
                ? "town"
                : v === "one"
                ? { town: towns[0]![0] }
                : v === "hex"
                ? { hex: p.setting!.towns[0].at }
                : v === "wall"
                  ? { dungeon: d0.id, level: l0.number, wall: `${l0.entrance?.[0] ?? 0},${l0.entrance?.[1] ?? 0}:north` }
                  : { dungeon: d0.id, level: l0.number, area: l0.areas[0]?.id ?? "" },
          }),
        ),
      ),
    );
    if (w !== "town" && "town" in w) out.push(field("Which town", select<string>(towns, w.town, (v) => set({ ...t, where: { town: v } }))));
    if (w !== "town" && "hex" in w) out.push(field("Hex", text(w.hex, (v) => set({ ...t, where: { hex: v.trim() } }), "0304")));
    if (w !== "town" && "wall" in w) {
      const at = parseSide(w.wall) ?? { x: 0, y: 0, dir: "north" as Side };
      const put = (patch: Partial<typeof at>) => {
        const n = { ...at, ...patch };
        set({ ...t, where: { ...w, wall: sideKey(n.x, n.y, n.dir) } });
      };
      out.push(row(...placeFields(ctx, w, (patch) => set({ ...t, where: { ...w, ...patch } }))));
      out.push(
        row(
          field("x", num(at.x, (v) => put({ x: v ?? 0 }), { min: 0 })),
          field("y", num(at.y, (v) => put({ y: v ?? 0 }), { min: 0 })),
          field("Wall", select<Side>(["north", "east", "south", "west"], at.dir, (v) => put({ dir: v }))),
          button("Show on map", () => ctx.goTo(w.dungeon, w.level, [at.x, at.y]), "quiet small"),
        ),
      );
    } else if (w !== "town" && "area" in w) {
      out.push(row(...placeFields(ctx, w, (patch) => set({ ...t, where: { ...w, ...patch, area: areaOptions(ctx, patch.dungeon ?? w.dungeon, patch.level ?? w.level)[0]?.[0] ?? "" } }))));
      out.push(field("Area", select<string>(areaOptions(ctx, w.dungeon, w.level), w.area, (v) => set({ ...t, where: { ...w, area: v } }))));
    }
  }
  return h("div", { class: "ed-pattern" }, ...out);
}

// ---- Steps as nodes ---------------------------------------------------------------------------

/** One branch: a label, and its own list of steps. */
function branch(ctx: Ctx, label: string, steps: Step[], path: string, extra: (HTMLElement | null)[] = []): HTMLElement {
  return h("div", { class: "ed-branch" }, h("div", { class: "ed-branch-head" }, h("span", { class: "ed-branch-label", textContent: label }), ...extra), stepList(ctx, steps, path));
}

/** A one-line summary of a step, shown when it's folded. */
function stepSummary(ctx: Ctx, s: Step): string {
  const cut = (t: string) => (t.length > 60 ? `${t.slice(0, 57)}…` : t);
  switch (s.do) {
    case "text":
    case "ask":
    case "input":
    case "who_tries":
    case "journal":
      return cut(s.text || "(no text)");
    case "say":
      return `${ctx.bx().npcs?.[s.npc]?.name ?? s.npc}: ${cut(s.text)}`;
    case "random":
      return `${s.chance_in_six} in 6`;
    case "if":
      return s.when.map((c) => c.flag).join(", ");
    case "chain":
      return s.event;
    case "flag":
      return `${s.key} = ${String(s.value)}`;
    case "add":
      return `${s.key} + ${s.by}`;
    case "referee":
      return String(s.command.command_type).replace(/_/g, " ");
    case "battlefield":
      return s.field;
    case "end":
      return "";
  }
}

function stepNode(ctx: Ctx, list: Step[], i: number, path: string): HTMLElement {
  const s = list[i]!;
  const here = `${path}.${i}`;
  const isFolded = folded.has(here);
  const put = (patch: Partial<Step>) => ctx.change(() => void (list[i] = { ...s, ...patch } as Step));
  const head = h(
    "div",
    { class: "ed-node-head" },
    h("button", {
      type: "button",
      class: "ed-fold",
      textContent: isFolded ? "▸" : "▾",
      title: isFolded ? "Unfold" : "Fold",
      onclick: () => {
        if (isFolded) folded.delete(here);
        else folded.add(here);
        ctx.render();
      },
    }),
    h("span", { class: `ed-node-kind k-${s.do}`, textContent: kindName(s.do) }),
    isFolded ? h("span", { class: "dim small ed-node-sum", textContent: stepSummary(ctx, s) }) : h("span", { class: "grow" }),
    i > 0 ? button("↑", () => ctx.change(() => void list.splice(i - 1, 0, list.splice(i, 1)[0]!)), "quiet small") : null,
    i < list.length - 1 ? button("↓", () => ctx.change(() => void list.splice(i + 1, 0, list.splice(i, 1)[0]!)), "quiet small") : null,
    button("⧉", () => ctx.change(() => void list.splice(i + 1, 0, JSON.parse(JSON.stringify(s)) as Step)), "quiet small"),
    button("✕", () => ctx.change(() => void list.splice(i, 1)), "quiet small danger"),
  );
  if (isFolded) return h("div", { class: `ed-node k-${s.do}` }, head);
  const body: (HTMLElement | null)[] = [];
  switch (s.do) {
    case "text":
      body.push(
        field("Title", text(s.title ?? "", (v) => put({ title: v || undefined }))),
        field("Text", area(s.text, (v) => put({ text: v }), 3)),
        field("Picture", picPicker(ctx, s.pic, (pic) => put({ pic }))),
      );
      break;
    case "say":
      body.push(
        h(
          "div",
          { class: "ed-say" },
          preview(npcPortrait(ctx.bx(), s.npc, 64), "ed-preview small"),
          h("div", { class: "grow" }, field("Who", npcSelect(ctx, s.npc, (v) => put({ npc: v ?? s.npc }), false)), area(s.text, (v) => put({ text: v }), 3)),
        ),
      );
      break;
    case "ask":
      body.push(
        row(field("Asked by", npcSelect(ctx, s.npc, (v) => put({ npc: v }), true)), s.npc ? preview(npcPortrait(ctx.bx(), s.npc, 48), "ed-preview tiny") : null),
        field("Question", area(s.text, (v) => put({ text: v }), 2)),
        s.npc ? null : field("Picture", picPicker(ctx, s.pic, (pic) => put({ pic }))),
        h(
          "div",
          { class: "ed-branches" },
          ...s.choices.map((c, j) =>
            h(
              "div",
              { class: "ed-branch" },
              h(
                "div",
                { class: "ed-branch-head" },
                text(c.label, (v) => ctx.change(() => void (c.label = v.trim() || c.label)), "button label"),
                s.choices.length > 1 ? button("✕", () => ctx.change(() => void s.choices.splice(j, 1)), "quiet small") : null,
              ),
              keyedSection(`if ${here}.${j}`, `Shown only if${c.if?.length ? ` (${c.if.length})` : ""}`, !!c.if?.length, bxConditions(ctx, c.if ?? [], (l) => ctx.change(() => void (c.if = l.length ? l : undefined)))),
              stepList(ctx, c.steps, `${here}.c${j}`),
            ),
          ),
          button("+ Choice", () => ctx.change(() => void s.choices.push({ label: `Choice ${s.choices.length + 1}`, steps: [] })), "quiet small"),
        ),
      );
      break;
    case "input":
      body.push(
        row(field("Asked by", npcSelect(ctx, s.npc, (v) => put({ npc: v }), true))),
        field("Prompt", area(s.text, (v) => put({ text: v }), 2)),
        h(
          "div",
          { class: "ed-branches" },
          ...s.answers.map((a, j) =>
            branch(ctx, "Answer", a.steps, `${here}.a${j}`, [
              text(a.match.join(", "), (v) => ctx.change(() => void (a.match = v.split(",").map((x) => x.trim()).filter(Boolean))), "words, comma separated"),
              s.answers.length > 1 ? button("✕", () => ctx.change(() => void s.answers.splice(j, 1)), "quiet small") : null,
            ]),
          ),
          button("+ Answer", () => ctx.change(() => void s.answers.push({ match: [], steps: [] })), "quiet small"),
          branch(ctx, "Anything else", s.otherwise, `${here}.o`),
        ),
      );
      break;
    case "who_tries":
      body.push(
        field("Text", area(s.text, (v) => put({ text: v }), 2)),
        row(
          field("Ability", select<string>(ABILITIES, s.ability, (v) => put({ ability: v as typeof s.ability }))),
          field("Modifier", num(s.modifier ?? 0, (v) => put({ modifier: v || undefined }), { min: -10, max: 10 }), "Added to the roll."),
        ),
        h("div", { class: "ed-branches two" }, branch(ctx, "Success", s.success, `${here}.s`), branch(ctx, "Failure", s.failure, `${here}.f`)),
      );
      break;
    case "random":
      body.push(
        field("Chance in six", num(s.chance_in_six, (v) => put({ chance_in_six: v ?? 3 }), { min: 0, max: 6 })),
        h("div", { class: "ed-branches two" }, branch(ctx, "It happens", s.success, `${here}.s`), branch(ctx, "It doesn't", (s.failure ??= []), `${here}.f`)),
      );
      break;
    case "if":
      body.push(
        bxConditions(ctx, s.when, (l) => put({ when: l }), "+ Flag test"),
        h("div", { class: "ed-branches two" }, branch(ctx, "Then", s.then, `${here}.t`), branch(ctx, "Else", (s.else ??= []), `${here}.e`)),
      );
      break;
    case "chain": {
      const events = (ctx.bx().events ?? []).map((e) => [e.id, e.name || e.id] as [string, string]);
      body.push(row(field("Event", select<string>(events, s.event, (v) => put({ event: v }))), button("Open", () => (openEvent(s.event), ctx.render()), "quiet small")));
      break;
    }
    case "flag":
      body.push(row(field("Flag", text(s.key, (v) => put({ key: v.trim() }))), field("Value", text(String(s.value), (v) => put({ value: parseValue(v) as FlagValue })))));
      break;
    case "add":
      body.push(row(field("Flag", text(s.key, (v) => put({ key: v.trim() }))), field("Add", num(s.by, (v) => put({ by: v ?? 1 })))));
      break;
    case "journal":
      body.push(field("Entry", area(s.text, (v) => put({ text: v }), 2)), field("Said by", npcSelect(ctx, s.npc, (v) => put({ npc: v }), true)));
      break;
    case "referee":
      body.push(commandForm(ctx, s.command, (c) => put({ command: c as typeof s.command }), ["@chosen", "@first", "@party"], [...EVENT_COMMANDS]));
      break;
    case "battlefield":
      body.push(
        field("Field", select<string>([...new Set([s.field, ...eventFields(ctx)])].map((f) => [f, f || "none drawn"] as [string, string]), s.field, (v) => put({ field: v })), "The next meeting in the open is fought here. Put this step before the monsters come. Draw fields for events under Adventure settings."),
      );
      break;
    case "end":
      body.push(h("p", { class: "dim small", textContent: "The event stops here." }));
      break;
  }
  return h("div", { class: `ed-node k-${s.do}` }, head, h("div", { class: "ed-node-body" }, ...body));
}

function stepList(ctx: Ctx, steps: Step[], path: string): HTMLElement {
  return h(
    "div",
    { class: "ed-steps" },
    ...steps.map((_, i) => stepNode(ctx, steps, i, path)),
    select<string>([["", "+ Step…"], ...STEP_KINDS], "", (k) => k && ctx.change(() => void steps.push(blankStep(ctx, k as Step["do"])))),
  );
}

// ---- NPCs -------------------------------------------------------------------------------------

function npcPanel(ctx: Ctx, id: string, n: Npc): HTMLElement {
  const b = ctx.bx();
  const p = n.portrait;
  const kind = !p ? "look" : "monster" in p ? "monster" : "svg" in p ? "svg" : "preset" in p ? "preset" : "look";
  const look = p && !("monster" in p) && !("svg" in p) && !("preset" in p) ? p : {};
  const setPortrait = (next: Npc["portrait"]) => ctx.change(() => void (n.portrait = next));
  const used = JSON.stringify(b.events ?? []).split(`"npc":"${id}"`).length - 1;
  return h(
    "div",
    { class: "ed-card ed-entity ed-npc" },
    h(
      "div",
      { class: "ed-say" },
      preview(npcPortrait(b, id, 96), "ed-preview"),
      h(
        "div",
        { class: "grow" },
        field("Name", text(n.name, (v) => ctx.change(() => void (n.name = v.trim() || n.name)))),
        h("p", { class: "dim small", textContent: `id ${id} · in ${used} step${used === 1 ? "" : "s"}` }),
      ),
    ),
    field(
      "Portrait",
      select<string>([["preset", "a townsperson"], ["look", "a person (class)"], ["monster", "a monster"], ["svg", "an imported picture"]], kind, (k) =>
        setPortrait(k === "look" ? undefined : k === "preset" ? { preset: "innkeeper" } : k === "monster" ? { monster: familyNames()[0]! } : { svg: Object.keys(b.svgs ?? {})[0] ?? "" }),
      ),
    ),
    kind === "look"
      ? row(
          field("Class", select<string>(CLASS_IDS.map((c) => [c, c.replace(/_/g, " ")] as [string, string]), look.class_id ?? "fighter", (v) => setPortrait({ ...look, class_id: v }))),
          check("Female", !!look.female, (v) => setPortrait({ ...look, female: v })),
          field("Hair", select<string>(["", "cropped", "long", "bald", "hood", "braids", "helm"], look.style ?? "", (v) => setPortrait({ ...look, style: v || undefined }))),
        )
      : null,
    kind === "look" ? row(...(["skin", "hair", "garb"] as const).map((k) => field(k, colour(look[k], (v) => setPortrait({ ...look, [k]: v }))))) : null,
    p && "preset" in p
      ? h(
          "div",
          {},
          field("Who", select<string>(Object.entries(NPC_PRESETS).map(([id, n]) => [id, `${n.name} · ${n.role}`] as [string, string]), p.preset, (v) => setPortrait({ ...p, preset: v }))),
          row(...(["skin", "hair", "garb"] as const).map((k) => field(k, colour(p[k], (v) => setPortrait({ ...p, [k]: v }))))),
        )
      : null,
    field("Met in", select<string>([["", "a room BX picks"], ...Object.entries(ROOMS)], n.room ?? "", (v) => ctx.change(() => (v ? void (n.room = v) : void delete n.room))), "The room behind them when the party calls on them in town."),
    p && "monster" in p ? field("Monster", select<string>(familyNames().map((f) => [f, f.replace(/_/g, " ")] as [string, string]), p.monster, (v) => setPortrait({ monster: v }))) : null,
    p && "svg" in p ? field("Picture", select<string>(Object.keys(b.svgs ?? {}).map((s) => [s, s] as [string, string]), p.svg, (v) => setPortrait({ svg: v })), "Import pictures on the Art page.") : null,
    button("Delete NPC", () => {
      if (used && !confirm(`${n.name} is in ${used} step${used === 1 ? "" : "s"}. Delete anyway?`)) return;
      ctx.change(() => {
        delete b.npcs![id];
        pickedNpc = null;
      });
    }, "quiet small danger"),
  );
}

function colour(value: string | undefined, set: (v: string | undefined) => void): HTMLElement {
  const el = h("input", { type: "color", value: value ?? "#888888" }) as HTMLInputElement;
  el.addEventListener("change", () => set(el.value));
  return row(el, value ? button("✕", () => set(undefined), "quiet small") : h("span", { class: "dim small", textContent: "auto" }));
}

// ---- The page ---------------------------------------------------------------------------------

function eventPanel(ctx: Ctx, e: BxEvent): HTMLElement {
  const b = ctx.bx();
  const users = (b.events ?? []).filter((x) => x.id !== e.id && JSON.stringify(x.steps).includes(`"event":"${e.id}"`));
  return h(
    "div",
    { class: "ed-entity" },
    row(field("Name", text(e.name ?? "", (v) => ctx.change(() => void (e.name = v || undefined)))), h("span", { class: "dim small", textContent: `id ${e.id}` })),
    h("h4", { textContent: "Starts" }),
    triggerForm(ctx, e),
    row(
      check("Repeatable", !!e.repeatable, (v) => ctx.change(() => void (e.repeatable = v || undefined)), "Fire every time; otherwise once per game."),
      field("Chance in six", num(e.chance_in_six ?? null, (v) => ctx.change(() => void (e.chance_in_six = v ?? undefined)), { min: 0, max: 6, blank: true }), "Blank: always."),
    ),
    section(`Only if${e.conditions?.length ? ` (${e.conditions.length})` : ""}`, !!e.conditions?.length, bxConditions(ctx, e.conditions ?? [], (l) => ctx.change(() => void (e.conditions = l.length ? l : undefined)))),
    users.length ? h("p", { class: "dim small" }, "Chained from: ", ...users.map((u) => h("a", { href: "#", textContent: `${u.name || u.id} `, onclick: (ev: Event) => (ev.preventDefault(), openEvent(u.id), ctx.render()) }))) : null,
    h("h4", { textContent: "Steps" }),
    stepList(ctx, e.steps, e.id),
    row(
      button("Duplicate", () =>
        ctx.change(() => {
          const copy = JSON.parse(JSON.stringify(e)) as BxEvent;
          copy.id = freshId(e.id, (b.events ?? []).map((x) => x.id));
          copy.name = `${e.name || e.id} (copy)`;
          b.events!.push(copy);
          pickedEvent = copy.id;
        }), "quiet small"),
      button("Delete event", () => {
        if (!confirm(`Delete ${e.name || e.id}?`)) return;
        ctx.change(() => {
          b.events = (b.events ?? []).filter((x) => x !== e);
          pickedEvent = null;
        });
      }, "quiet small danger"),
    ),
  );
}

/** Add an event and open it. */
export function addEvent(ctx: Ctx, trigger: Trigger, name: string): string {
  const b = ctx.bx();
  b.events ??= [];
  const id = freshId("event", b.events.map((e) => e.id));
  b.events.push({ id, name, trigger, steps: [{ do: "text", text: "" }] });
  openEvent(id);
  return id;
}

export function eventsPage(ctx: Ctx): HTMLElement[] {
  const b = ctx.bx();
  const events = b.events ?? [];
  const e = events.find((x) => x.id === pickedEvent);
  const npc = pickedNpc ? b.npcs?.[pickedNpc] : undefined;
  const item = (label: string, sub: string, active: boolean, onclick: () => void) =>
    h("button", { type: "button", class: `tree-item ed-li${active ? " active" : ""}`, onclick }, h("span", { textContent: label }), h("small", { class: "dim", textContent: sub }));
  return [
    h("h2", { textContent: "Events & people" }),
    h("p", { class: "dim small", textContent: "BX events show text, pictures and choices, and act through referee commands and flags. Place one on a cell or area from the map, or add one here." }),
    h(
      "div",
      { class: "ed-split" },
      h(
        "nav",
        { class: "ed-list" },
        h("h4", { textContent: "Events" }),
        ...events.map((x) =>
          item(x.name || x.id, triggerText(x.trigger, ctx), x === e, () => {
            openEvent(x.id);
            ctx.render();
          }),
        ),
        button("+ Event", () => ctx.change(() => void addEvent(ctx, { on: "town" }, "A new event")), "quiet small"),
        h("h4", { textContent: "People" }),
        ...Object.entries(b.npcs ?? {}).map(([id, n]) =>
          item(n.name || id, id, pickedNpc === id, () => {
            pickedNpc = id;
            pickedEvent = null;
            ctx.render();
          }),
        ),
        button("+ NPC", () =>
          ctx.change(() => {
            b.npcs ??= {};
            const id = freshId("npc", Object.keys(b.npcs));
            b.npcs[id] = { name: "Someone new" };
            pickedNpc = id;
            pickedEvent = null;
          }), "quiet small"),
      ),
      h("div", { class: "ed-detail" }, e ? eventPanel(ctx, e) : npc ? npcPanel(ctx, pickedNpc!, npc) : h("p", { class: "dim", textContent: "Pick an event or a person, or add one." })),
    ),
  ];
}

// ---- On the map -------------------------------------------------------------------------------

/** Events that start at this cell or in its area, for the map's cell panel. */
export function eventsAt(ctx: Ctx, dungeon: string, level: number, x: number, y: number): BxEvent[] {
  const l = levelOf(ctx.doc(), dungeon, level);
  const a = l ? areaAt(l, x, y) : undefined;
  return (ctx.bx().events ?? []).filter((e) => {
    const t = e.trigger;
    if (t.on === "cell") return t.dungeon === dungeon && t.level === level && t.x === x && t.y === y;
    if (t.on === "area") return !!a && t.dungeon === dungeon && t.level === level && t.area === a.id;
    if (t.on === "action" && t.where !== "town" && "dungeon" in t.where) {
      const w = t.where;
      if (w.dungeon !== dungeon || w.level !== level) return false;
      return "wall" in w ? w.wall.startsWith(`${x},${y}:`) : !!a && w.area === a.id;
    }
    return false;
  });
}

/** Cells with an event placed on them, for the map. */
export function eventCells(ctx: Ctx, dungeon: string, level: number): [number, number][] {
  const out: [number, number][] = [];
  const l = levelOf(ctx.doc(), dungeon, level);
  for (const e of ctx.bx().events ?? []) {
    const t = e.trigger;
    if (t.on === "cell" && t.dungeon === dungeon && t.level === level) out.push([t.x, t.y]);
    if (t.on === "action" && t.where !== "town" && "wall" in t.where) {
      const at = parseSide(t.where.wall);
      if (at && t.where.dungeon === dungeon && t.where.level === level) out.push([at.x, at.y]);
      continue;
    }
    const where = t.on === "area" ? t : t.on === "action" && t.where !== "town" && "area" in t.where ? t.where : null;
    if (where && where.dungeon === dungeon && where.level === level) {
      const a = l?.areas.find((z) => z.id === where.area);
      if (a?.cells[0]) out.push(a.cells[0] as [number, number]);
    }
  }
  return out;
}

/** The map's cell panel: events here, and buttons to place new ones. */
export function cellEventsPanel(ctx: Ctx, dungeon: string, level: number, x: number, y: number, show: () => void): HTMLElement {
  const l = levelOf(ctx.doc(), dungeon, level)!;
  const a = areaAt(l, x, y);
  const here = eventsAt(ctx, dungeon, level, x, y);
  const open = (id: string) => {
    openEvent(id);
    show();
  };
  return section(
    `Events here: ${here.length}`,
    true,
    ...here.map((e) => h("button", { type: "button", class: "tree-item ed-li", onclick: () => open(e.id) }, h("span", { textContent: e.name || e.id }), h("small", { class: "dim", textContent: triggerText(e.trigger, ctx) }))),
    row(
      button("+ On this cell", () => (ctx.change(() => void addEvent(ctx, { on: "cell", dungeon, level, x, y }, `At ${x},${y}`)), show())),
      a ? button("+ On entering the area", () => (ctx.change(() => void addEvent(ctx, { on: "area", dungeon, level, area: a.id }, `Entering ${a.name || a.id}`)), show())) : null,
      a ? button("+ Button in the area", () => (ctx.change(() => void addEvent(ctx, { on: "action", label: "Talk", where: { dungeon, level, area: a.id } }, `Talk in ${a.name || a.id}`)), show())) : null,
    ),
  );
}
