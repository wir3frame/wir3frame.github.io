// The rules side of a module's story: osrlib's own triggers (a pattern the engine watches for,
// conditions, consequences and narrative) and quests (activation, objectives, rewards, and the
// quest whose completion ends the adventure). These live in the adventure document, so they work
// in osr-editor and bxapi too.
import type { LevelSpec, NarrativeBlock, QuestSpec, TriggerSpec } from "../engine/bxapi";
import { h } from "../game/dom";
import { type Ctx, CONSEQUENCES, commandList, parseValue } from "./commands";
import { area, button, check, field, num, row, section, select, text } from "./form";
import { freshId, payloadOf } from "./model";

type Pattern = TriggerSpec["when"];
type Cond = TriggerSpec["conditions"][number];

const PATTERNS: [Pattern["pattern_type"], string][] = [
  ["area_entered", "the party enters an area"],
  ["level_entered", "the party enters a level"],
  ["dungeon_entered", "the party enters a dungeon"],
  ["town_entered", "the party returns to town"],
  ["item_acquired", "the party gets an item"],
  ["monster_defeated", "a monster is defeated"],
  ["flag_set", "a flag is set"],
  ["dawn_dusk", "dawn or dusk"],
  ["feature_used", "the party uses a feature"],
  ["encounter_started", "the party meets monsters"],
  ["parley_answered", "monsters answer a parley"],
  ["stance_changed", "monsters' mood is set or changes"],
  ["encounter_ended", "a meeting or battle ends"],
  ["time_elapsed", "time passes"],
  ["member_joined", "someone joins the party"],
  ["member_left", "someone leaves the party"],
  ["member_died", "a member of the party dies"],
];
const STANCES: [string, string][] = [["", "any"], ["attacks", "attacks"], ["hostile", "hostile"], ["uncertain", "uncertain"], ["indifferent", "indifferent"], ["friendly", "friendly"]];
/** The features of a level the party can use, loose and in its areas. */
const usable = (l: LevelSpec | undefined) => (l ? [...l.features, ...l.areas.flatMap((a) => a.features)].filter((f) => f.use) : []);

function blankPattern(ctx: Ctx, type: Pattern["pattern_type"]): Pattern {
  const p = payloadOf(ctx.doc());
  const d = p.dungeons[0]!;
  const l = d.levels[0]!;
  switch (type) {
    case "area_entered":
      return { pattern_type: type, dungeon_id: d.id, level_number: l.number, area_id: l.areas[0]?.id ?? "" };
    case "level_entered":
      return { pattern_type: type, dungeon_id: d.id, level_number: l.number };
    case "dungeon_entered":
      return { pattern_type: type, dungeon_id: d.id };
    case "town_entered":
      return { pattern_type: type, town_id: null };
    case "hex_entered":
      return { pattern_type: type, at: "0101" };
    case "treasure_sold":
      return { pattern_type: type, item_id: "" };
    case "item_acquired":
      return { pattern_type: type, item_id: p.items[0]?.id ?? ctx.equipment[0]?.id ?? "" };
    case "monster_defeated":
      return { pattern_type: type, template_id: p.monsters[0]?.id ?? ctx.monsters[0]?.id ?? "", outcome: null };
    case "flag_set":
      return { pattern_type: type, key: "a_flag", value: true };
    case "dawn_dusk":
      return { pattern_type: type, moment: "dawn" };
    case "feature_used":
      for (const dd of p.dungeons) for (const ll of dd.levels) for (const f of usable(ll)) return { pattern_type: type, dungeon_id: dd.id, level_number: ll.number, feature_id: f.id, use_id: null, town_id: null };
      return { pattern_type: type, dungeon_id: d.id, level_number: l.number, feature_id: "", use_id: null, town_id: null };
    case "encounter_started":
      return { pattern_type: type, template_id: null };
    case "parley_answered":
      return { pattern_type: type, template_id: null, stance: "friendly" };
    case "stance_changed":
      return { pattern_type: type, template_id: null, stance: null, cause: null };
    case "encounter_ended":
      return { pattern_type: type, template_id: null, outcome: null };
    case "time_elapsed":
      return { pattern_type: type, turns: 6, since_flag: null, repeats: false };
    case "member_joined":
      return { pattern_type: type, character_ref: null, kind: null };
    case "member_left":
      return { pattern_type: type, character_ref: null, reason: null };
    case "member_died":
      return { pattern_type: type, character_ref: null };
  }
}

/** The form for "when": a pattern type and its fields. */
export function patternForm(ctx: Ctx, pat: Pattern, set: (p: Pattern) => void): HTMLElement {
  const p = payloadOf(ctx.doc());
  const put = (patch: Record<string, unknown>) => set({ ...pat, ...patch } as Pattern);
  const dungeons = p.dungeons.map((d) => [d.id, d.name || d.id] as [string, string]);
  const out: (HTMLElement | null)[] = [select<Pattern["pattern_type"]>(PATTERNS, pat.pattern_type, (t) => set(blankPattern(ctx, t)))];
  if ("dungeon_id" in pat) {
    const d = p.dungeons.find((z) => z.id === pat.dungeon_id);
    out.push(
      row(
        field("Dungeon", select<string>(dungeons, pat.dungeon_id ?? "", (x) => put({ dungeon_id: x }))),
        "level_number" in pat ? field("Level", select<string>((d?.levels ?? []).map((l) => [String(l.number), `${l.number}. ${l.name}`] as [string, string]), String(pat.level_number), (x) => put({ level_number: Number(x) }))) : null,
        "area_id" in pat
          ? field("Area", select<string>((d?.levels.find((l) => l.number === pat.level_number)?.areas ?? []).map((a) => [a.id, a.name || a.id] as [string, string]), pat.area_id, (x) => put({ area_id: x })))
          : null,
        pat.pattern_type === "feature_used"
          ? field("Feature", select<string>([["", "Choose a feature…"], ...usable(d?.levels.find((l) => l.number === pat.level_number)).map((f) => [f.id, `${f.use!.label} (${f.id})`] as [string, string])], pat.feature_id, (x) => put({ feature_id: x })), "One with “The party can use it” ticked.")
          : null,
      ),
    );
  }
  const creatures = [...p.monsters.map((m) => [m.id, `${m.name} (this adventure)`] as [string, string]), ...ctx.monsters.map((m) => [m.id, m.name] as [string, string])];
  if (pat.pattern_type === "encounter_started" || pat.pattern_type === "parley_answered" || pat.pattern_type === "stance_changed" || pat.pattern_type === "encounter_ended")
    out.push(
      row(
        field("With", select<string>([["", "any creature"], ...creatures], pat.template_id ?? "", (x) => put({ template_id: x || null }))),
        "stance" in pat ? field("Mood", select<string>(STANCES, pat.stance ?? "", (x) => put({ stance: x || null }))) : null,
        "cause" in pat ? field("Set by", select<string>([["", "anything"], ["opened", "the meeting's start"], ["parley", "a parley"], ["reroll", "a second reaction roll"], ["turn_failed", "a failed turning"]], pat.cause ?? "", (x) => put({ cause: x || null }))) : null,
        "outcome" in pat
          ? field("How", select<string>([["", "any way"], ["victory", "victory"], ["evaded", "the party evades"], ["escaped", "the party escapes"], ["turned", "turned away"], ["parley", "by parley"], ["departed", "they leave"]], pat.outcome ?? "", (x) => put({ outcome: x || null })))
          : null,
      ),
    );
  if (pat.pattern_type === "time_elapsed")
    out.push(
      row(
        field("Turns", num(pat.turns, (x) => put({ turns: x ?? 1 }), { min: 1, max: 4032 }), "Ten minutes each; 144 in a day."),
        field("Counting from this flag", text(pat.since_flag ?? "", (x) => put({ since_flag: x.trim() || null }), "the start of play")),
        check("again and again", pat.repeats, (x) => put({ repeats: x })),
      ),
    );
  if (pat.pattern_type === "item_acquired") out.push(field("Item", select<string>([...p.items.map((i) => [i.id, `${i.name} (this adventure)`] as [string, string]), ...ctx.equipment.map((i) => [i.id, i.name] as [string, string])], pat.item_id, (x) => put({ item_id: x }))));
  if (pat.pattern_type === "monster_defeated")
    out.push(
      row(
        field("Monster", select<string>([...p.monsters.map((m) => [m.id, `${m.name} (this adventure)`] as [string, string]), ...ctx.monsters.map((m) => [m.id, m.name] as [string, string])], pat.template_id, (x) => put({ template_id: x }))),
        field("How", select<string>([["", "slain or routed"], ["slain", "slain"], ["routed", "routed"]], pat.outcome ?? "", (x) => put({ outcome: x || null }))),
      ),
    );
  if (pat.pattern_type === "flag_set") out.push(row(field("Flag", text(pat.key, (x) => put({ key: x.trim() }))), field("Value", text(pat.value === null ? "" : String(pat.value), (x) => put({ value: x.trim() === "" ? null : parseValue(x) }), "any value"))));
  if ("character_ref" in pat) {
    // The adventure's own characters. BX has no form that writes them yet, but an imported module can have some.
    const people = (p.characters ?? []).map((c) => [c.id, c.name || c.id] as [string, string]);
    if (people.length) out.push(field("Who", select<string>([["", "anyone"], ...people], pat.character_ref ?? "", (x) => put({ character_ref: x || null }))));
  }
  if (pat.pattern_type === "dawn_dusk") out.push(field("When", select<"dawn" | "dusk">(["dawn", "dusk"], pat.moment, (x) => put({ moment: x }))));
  return h("div", { class: "ed-pattern" }, ...out);
}

const COND_KINDS: [Cond["condition_type"], string][] = [
  ["flag_equals", "flag equals"],
  ["flag_at_least", "flag at least"],
  ["has_item", "party has item"],
  ["time_of_day", "time of day"],
];

function blankCond(ctx: Ctx, type: Cond["condition_type"]): Cond {
  switch (type) {
    case "flag_equals":
      return { condition_type: type, key: "", value: true, negate: false };
    case "flag_at_least":
      return { condition_type: type, key: "", value: 1, negate: false };
    case "has_item":
      return { condition_type: type, item_id: payloadOf(ctx.doc()).items[0]?.id ?? ctx.equipment[0]?.id ?? "", consumes: false, negate: false };
    case "time_of_day":
      return { condition_type: type, period: "day", negate: false };
    default:
      return { condition_type: "effect_active", kind: "", negate: false };
  }
}

/** One condition's fields, with the button that takes it away. */
function conditionRow(ctx: Ctx, c: Cond, set: (c: Cond | null) => void): HTMLElement {
  const p = payloadOf(ctx.doc());
  const put = (patch: Record<string, unknown>) => ctx.change(() => set({ ...c, ...patch } as Cond));
  const body: (HTMLElement | null)[] = [select<Cond["condition_type"]>(COND_KINDS, c.condition_type, (t) => ctx.change(() => set(blankCond(ctx, t))))];
  if (c.condition_type === "flag_equals") body.push(text(c.key, (x) => put({ key: x.trim() }), "flag"), text(String(c.value), (x) => put({ value: parseValue(x) }), "value"));
  if (c.condition_type === "flag_at_least") body.push(text(c.key, (x) => put({ key: x.trim() }), "flag"), num(c.value, (x) => put({ value: x ?? 0 })));
  if (c.condition_type === "has_item") body.push(select<string>([...p.items.map((it) => [it.id, it.name] as [string, string]), ...ctx.equipment.map((it) => [it.id, it.name] as [string, string])], c.item_id, (x) => put({ item_id: x })), check("used up", c.consumes, (x) => put({ consumes: x })));
  if (c.condition_type === "time_of_day") body.push(select<"day" | "night">(["day", "night"], c.period, (x) => put({ period: x })));
  body.push(check("not", c.negate, (x) => put({ negate: x })), button("✕", () => ctx.change(() => set(null)), "quiet small"));
  return row(...body);
}

export function conditionList(ctx: Ctx, list: Cond[]): HTMLElement {
  return h(
    "div",
    { class: "ed-conds" },
    ...list.map((c, i) => conditionRow(ctx, c, (n) => void (n ? (list[i] = n) : list.splice(i, 1)))),
    button("+ Condition", () => ctx.change(() => void list.push(blankCond(ctx, "flag_equals")))),
  );
}

/** A place for one condition or none, such as a wandering row's or a feature's. */
export function oneCondition(ctx: Ctx, label: string, c: Cond | null, set: (c: Cond | null) => void): HTMLElement {
  if (!c) return button(`+ ${label}…`, () => ctx.change(() => set(blankCond(ctx, "flag_equals"))), "quiet small");
  return h("div", { class: "ed-conds" }, h("span", { class: "dim small", textContent: label }), conditionRow(ctx, c, set));
}

/** Other descriptions for a place, each with the condition it waits for: the first that holds is shown. */
export function descriptionVariants(ctx: Ctx, at: { description_when: { condition: Cond; text: string }[] }): HTMLElement {
  // Documents made before osrlib 2.29 have none.
  const list = at.description_when ?? [];
  const put = (next: typeof list) => void (at.description_when = next);
  return h(
    "div",
    {},
    ...list.map((d, i) =>
      h(
        "div",
        { class: "ed-pattern" },
        h("span", { class: "dim small", textContent: i ? "Or, if" : "Instead, if" }),
        conditionRow(ctx, d.condition, (c) => put(c ? list.map((x, j) => (j === i ? { ...x, condition: c } : x)) : list.filter((_, j) => j !== i))),
        area(d.text, (v) => ctx.change(() => put(list.map((x, j) => (j === i ? { ...x, text: v } : x))), "map"), 2),
      ),
    ),
    button("+ Description that changes", () => ctx.change(() => put([...list, { condition: blankCond(ctx, "flag_equals"), text: "Something has changed here." }])), "quiet small"),
  );
}

const NARRATIVE_FIELDS: Record<string, [keyof NarrativeBlock, string][]> = {
  // What osrlib reads on each (NarrativeBlock's docs): a trigger's journal line is what players
  // see, and its fired line is the referee's alone.
  trigger: [["journal", "Journal line (the players see it when it fires)"], ["speaker", "Speaker"], ["fired", "Referee note (only the referee sees it)"]],
  quest: [["offer", "Offered (shown and journaled when it starts)"], ["completion", "Completed (shown and journaled)"], ["failure", "Failed (shown and journaled)"], ["speaker", "Speaker"]],
  objective: [["offer", "Revealed (for a hidden objective)"], ["progress", "Completed (shown and journaled)"], ["speaker", "Speaker"]],
};

export const blankNarrative = (): NarrativeBlock => ({ refusal: "", success: "", fired: "", offer: "", progress: "", completion: "", failure: "", journal: "", guidance: "", speaker: "" });

function narrativeForm(ctx: Ctx, owner: { narrative: NarrativeBlock | null }, kind: keyof typeof NARRATIVE_FIELDS): HTMLElement {
  const n = owner.narrative ?? blankNarrative();
  const put = (k: keyof NarrativeBlock, v: string) =>
    ctx.change(() => {
      const next = { ...n, [k]: v };
      owner.narrative = Object.values(next).some((x) => x) ? next : null;
    });
  const hint =
    kind === "quest"
      ? h("p", { class: "dim small", textContent: "The offered and completed lines go in the party's journal. A finished quest leaves the quest list, so without them it leaves no trace." })
      : null;
  return section("Narrative", !!owner.narrative || kind === "quest", hint, ...NARRATIVE_FIELDS[kind]!.map(([k, label]) => field(label, k === "speaker" ? text(n[k], (v) => put(k, v)) : area(n[k], (v) => put(k, v), 2))));
}

// ---- Triggers -----------------------------------------------------------------------------------

function triggerPanel(ctx: Ctx, t: TriggerSpec, list: TriggerSpec[]): HTMLElement {
  return h(
    "div",
    { class: "ed-card ed-entity" },
    row(field("Name", text(t.name, (v) => ctx.change(() => void (t.name = v)))), h("span", { class: "dim small", textContent: `id ${t.id}` })),
    h("h4", { textContent: "When" }),
    patternForm(ctx, t.when, (pat) => ctx.change(() => void (t.when = pat))),
    h("h4", { textContent: "Only if" }),
    conditionList(ctx, t.conditions),
    row(
      check("Repeatable", t.repeatable, (v) => ctx.change(() => void (t.repeatable = v))),
      field("Chance in six", num(t.chance_in_six, (v) => ctx.change(() => void (t.chance_in_six = v)), { min: 1, max: 6, blank: true }), "Blank: always."),
    ),
    h("h4", { textContent: "Then" }),
    commandList(ctx, t.consequences as unknown as Record<string, unknown>[], ["@first", "@party", "@carrier"], CONSEQUENCES, "+ Consequence"),
    narrativeForm(ctx, t, "trigger"),
    button("Delete trigger", () => ctx.change(() => void list.splice(list.indexOf(t), 1)), "quiet small danger"),
  );
}

// ---- Quests -------------------------------------------------------------------------------------

function questPanel(ctx: Ctx, q: QuestSpec, list: QuestSpec[]): HTMLElement {
  const clause = (c: { pattern: Pattern; conditions: Cond[] }) => h("div", {}, patternForm(ctx, c.pattern, (pat) => ctx.change(() => void (c.pattern = pat))), conditionList(ctx, c.conditions));
  return h(
    "div",
    { class: "ed-card ed-entity" },
    row(field("Name", text(q.name, (v) => ctx.change(() => void (q.name = v)))), h("span", { class: "dim small", textContent: `id ${q.id}` })),
    h("h4", { textContent: "Starts" }),
    select<string>([["now", "at the start of the game"], ["when", "when something happens"]], q.activation ? "when" : "now", (v) =>
      ctx.change(() => void (q.activation = v === "now" ? null : { pattern: blankPattern(ctx, "flag_set"), conditions: [] })),
    ),
    q.activation ? clause(q.activation as unknown as { pattern: Pattern; conditions: Cond[] }) : null,
    h("h4", { textContent: "Objectives" }),
    ...q.objectives.map((o, i) =>
      h(
        "div",
        { class: "ed-card" },
        row(field("Objective", text(o.name, (v) => ctx.change(() => void (o.name = v)))), h("span", { class: "dim small", textContent: `id ${o.id}` })),
        h("p", { class: "dim small", textContent: "Done when:" }),
        clause(o.when as unknown as { pattern: Pattern; conditions: Cond[] }),
        row(
          check("Hidden at first", o.hidden, (v) =>
            ctx.change(() => {
              o.hidden = v;
              if (!v) o.reveal_when = null;
            }),
          ),
          o.hidden && !o.reveal_when ? button("Reveal when…", () => ctx.change(() => void (o.reveal_when = { pattern: blankPattern(ctx, "flag_set"), conditions: [] }))) : null,
        ),
        o.reveal_when ? h("div", {}, h("p", { class: "dim small", textContent: "Revealed when:" }), clause(o.reveal_when as unknown as { pattern: Pattern; conditions: Cond[] })) : null,
        narrativeForm(ctx, o, "objective"),
        q.objectives.length > 1 ? button("Remove objective", () => ctx.change(() => void q.objectives.splice(i, 1)), "quiet small danger") : null,
      ),
    ),
    button("+ Objective", () =>
      ctx.change(() => void q.objectives.push({ id: freshId("objective", q.objectives.map((o) => o.id)), name: "A new objective", when: { pattern: blankPattern(ctx, "flag_set"), conditions: [] }, hidden: false, reveal_when: null, narrative: null })),
    ),
    row(
      field("Complete when", select<QuestSpec["completion"]>([["all", "all objectives are done"], ["any", "any objective is done"]], q.completion, (v) => ctx.change(() => void (q.completion = v)))),
      check("Ends the adventure", q.concludes_adventure, (v) => ctx.change(() => void (q.concludes_adventure = v)), "The game is won when this quest is complete."),
    ),
    h("h4", { textContent: "Fails" }),
    select<string>([["never", "never"], ["when", "when something happens"]], q.failure ? "when" : "never", (v) =>
      ctx.change(() => void (q.failure = v === "never" ? null : { pattern: blankPattern(ctx, "member_died"), conditions: [] })),
    ),
    q.failure ? clause(q.failure as unknown as { pattern: Pattern; conditions: Cond[] }) : null,
    h("h4", { textContent: "Rewards" }),
    commandList(ctx, q.rewards as unknown as Record<string, unknown>[], ["@first", "@party", "@carrier"], CONSEQUENCES, "+ Reward"),
    narrativeForm(ctx, q, "quest"),
    button("Delete quest", () => ctx.change(() => void list.splice(list.indexOf(q), 1)), "quiet small danger"),
  );
}

let picked: { kind: "quest" | "trigger"; id: string } | null = null;

/** The Quests & triggers page. */
export function questsPage(ctx: Ctx): HTMLElement[] {
  const p = payloadOf(ctx.doc());
  const item = (kind: "quest" | "trigger", id: string, label: string) =>
    h("button", {
      type: "button",
      class: `tree-item${picked?.kind === kind && picked.id === id ? " active" : ""}`,
      textContent: label,
      onclick: () => {
        picked = { kind, id };
        ctx.render();
      },
    });
  const q = picked?.kind === "quest" ? p.quests.find((x) => x.id === picked!.id) : undefined;
  const t = picked?.kind === "trigger" ? p.triggers.find((x) => x.id === picked!.id) : undefined;
  return [
    h("h2", { textContent: "Quests & triggers" }),
    h("p", { class: "dim small", textContent: "osrlib's own story machinery: it runs in the rules engine, so it works in osr-editor and bxapi too. BX events (dialog, choices) can set the flags these react to." }),
    h(
      "div",
      { class: "ed-split" },
      h(
        "nav",
        { class: "ed-list" },
        h("h4", { textContent: "Quests" }),
        ...p.quests.map((x) => item("quest", x.id, `${x.concludes_adventure ? "★ " : ""}${x.name || x.id}`)),
        button("+ Quest", () =>
          ctx.change(() => {
            const id = freshId("quest", p.quests.map((x) => x.id));
            p.quests.push({ id, name: "A new quest", activation: null, failure: null, objectives: [{ id: "objective", name: "The first objective", when: { pattern: blankPattern(ctx, "flag_set"), conditions: [] }, hidden: false, reveal_when: null, narrative: null }], rewards: [], completion: "all", concludes_adventure: false, wins_on: "completion", narrative: null });
            picked = { kind: "quest", id };
          }),
        ),
        h("h4", { textContent: "Triggers" }),
        ...p.triggers.map((x) => item("trigger", x.id, x.name || x.id)),
        button("+ Trigger", () =>
          ctx.change(() => {
            const id = freshId("trigger", p.triggers.map((x) => x.id));
            p.triggers.push({ id, name: "A new trigger", when: blankPattern(ctx, "area_entered"), conditions: [], repeatable: false, chance_in_six: null, consequences: [], narrative: null });
            picked = { kind: "trigger", id };
          }),
        ),
      ),
      h("div", { class: "ed-detail" }, q ? questPanel(ctx, q, p.quests) : t ? triggerPanel(ctx, t, p.triggers) : h("p", { class: "dim", textContent: "Pick a quest or trigger, or add one." })),
    ),
  ];
}
