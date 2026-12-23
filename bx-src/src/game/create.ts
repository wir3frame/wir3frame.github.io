// Character creation: roll 3d6 through bxapi's ability roll, choose a class the scores allow, trade
// ability points under the class's limits, then alignment, name, portrait, combat icon and (for
// spell-book classes) the first spell. Every number on the page comes from bxapi's preview.
import { ApiError, type Rejection, type AbilityRoll, type AdjustmentLimits, type BxApi, type CharacterPreview, type ClassDefinition } from "../engine/api";
import { $, act, h } from "./dom";
import { GARBS, HAIRS, HAIR_COLOURS, ICON_COLOURS, type Look, SKINS, defaultLook, iconSvg, portraitSvg, saveLook, svgEl } from "./looks";
import { reason } from "./words";

const ABILITIES = ["str", "int", "wis", "dex", "con", "cha"] as const;
type Ability = (typeof ABILITIES)[number];
const ABILITY_NAMES: Record<Ability, string> = { str: "Strength", int: "Intelligence", wis: "Wisdom", dex: "Dexterity", con: "Constitution", cha: "Charisma" };
const ALIGNMENTS = ["lawful", "neutral", "chaotic"] as const;

interface State {
  roll: AbilityRoll | null;
  classId: string | null;
  limits: AdjustmentLimits | null;
  lowered: Partial<Record<Ability, number>>;
  raised: Partial<Record<Ability, number>>;
  alignment: (typeof ALIGNMENTS)[number];
  name: string;
  look: Look;
  spell: string | null;
  preview: CharacterPreview | null;
  error: string | null;
}

export class CreateScreen {
  private classes: ClassDefinition[] = [];
  private spells = new Map<string, { id: string; name: string }[]>();
  private s: State = this.fresh();
  private previewSeq = 0;

  constructor(
    private api: BxApi,
    private done: (characterId: string | null) => void,
  ) {}

  private fresh(): State {
    return { roll: null, classId: null, limits: null, lowered: {}, raised: {}, alignment: "lawful", name: "", look: defaultLook(String(Math.random())), spell: null, preview: null, error: null };
  }

  async open() {
    this.s = this.fresh();
    if (!this.classes.length) {
      const list = await this.api.call("list_classes", { query: { limit: 100 } });
      // A normal human (level 0) has no class to adventure in: that's someone to hire, not to play.
      const playable = list.items.filter((c) => c.max_level > 0);
      this.classes = await Promise.all(playable.map((c) => this.api.call("get_class", { path: { class_id: c.id } })));
    }
    $("title").hidden = true;
    $("create").hidden = false;
    await this.reroll();
  }

  private close(id: string | null) {
    $("create").hidden = true;
    this.done(id);
  }

  private async reroll() {
    this.s.roll = await this.api.call("create_ability_roll", { body: {} });
    this.s.lowered = {};
    this.s.raised = {};
    if (this.s.classId && !this.s.roll.eligible_class_ids.includes(this.s.classId)) this.s.classId = null;
    await this.pickClass(this.s.classId);
  }

  private async pickClass(id: string | null) {
    this.s.classId = id;
    this.s.lowered = {};
    this.s.raised = {};
    this.s.limits = null;
    this.s.spell = null;
    if (id && this.s.roll) {
      this.s.limits = await this.api.call("get_adjustment_limits", { path: { roll_id: this.s.roll.id }, query: { class_id: id } });
      if (this.bookCapacity(id) && !this.spells.has(id)) {
        const list = await this.api.call("list_spells", { query: { class_id: id, level: 1, limit: 100 } });
        this.spells.set(id, list.items.map((x) => ({ id: x.id, name: x.name })));
      }
    }
    await this.refresh();
  }

  /** How many first-level spells the class starts with in its book (0 for a class without one). */
  private bookCapacity(classId: string): number {
    const c = this.classes.find((x) => x.id === classId);
    if (!c || classId === "cleric") return 0;
    return c.progression[0]?.spell_slots?.[0] ?? 0;
  }

  private score(a: Ability): number {
    const base = (this.s.roll?.scores as Record<Ability, number> | undefined)?.[a] ?? 0;
    return base - (this.s.lowered[a] ?? 0) + (this.s.raised[a] ?? 0);
  }

  private points() {
    const l = this.s.limits;
    const lowered = Object.values(this.s.lowered).reduce((n, x) => n + (x ?? 0), 0);
    const raised = Object.values(this.s.raised).reduce((n, x) => n + (x ?? 0), 0);
    const earned = l ? Math.floor(lowered / l.lower_step) * l.raise_step : 0;
    return { lowered, raised, earned };
  }

  private body() {
    const s = this.s;
    return {
      name: s.name.trim() || "Nameless",
      class_id: s.classId!,
      alignment: s.alignment,
      adjustment: Object.keys(s.lowered).length || Object.keys(s.raised).length ? { lowered: s.lowered, raised: s.raised } : null,
      starting_spell_ids: s.spell ? [s.spell] : [],
    };
  }

  private async refresh() {
    const s = this.s;
    s.preview = null;
    s.error = null;
    this.draw();
    if (!s.roll || !s.classId) return;
    if (this.bookCapacity(s.classId) && !s.spell) {
      s.error = "Choose a first spell for the spell book.";
      this.draw();
      return;
    }
    const seq = ++this.previewSeq;
    try {
      const p = await this.api.call("preview_character", { path: { roll_id: s.roll.id }, body: this.body() });
      if (seq !== this.previewSeq) return;
      s.preview = p;
    } catch (e) {
      if (seq !== this.previewSeq) return;
      s.error = problemText(e);
    }
    this.draw();
  }

  private async create() {
    const s = this.s;
    if (!s.roll || !s.classId || !s.preview) return;
    try {
      const c = await this.api.call("create_character", { body: { ...this.body(), ability_roll_id: s.roll.id } });
      saveLook(c.id, c.name, s.look);
      this.close(c.id);
    } catch (e) {
      s.error = problemText(e);
      this.draw();
    }
  }

  // Drawing -------------------------------------------------------------------------------------

  private draw() {
    $("create-body").replaceChildren(this.scoresCard(), this.classCard(), this.whoCard(), this.previewCard());
  }

  private scoresCard() {
    const s = this.s;
    const l = s.limits;
    const pts = this.points();
    const dice = (s.roll?.rolls as { rolls?: Record<string, number[]> } | undefined)?.rolls ?? {};
    const rows = ABILITIES.map((a) => {
      const lim = (l?.abilities as Record<Ability, { can_lower: boolean; can_raise: boolean; lowest: number; highest: number; lowest_reason: Rejection; highest_reason: Rejection }> | undefined)?.[a];
      const v = this.score(a);
      const changed = (s.lowered[a] ?? 0) - (s.raised[a] ?? 0);
      let lowerWhy: string | null = null;
      let raiseWhy: string | null = null;
      if (!l || !lim) lowerWhy = raiseWhy = "Choose a class first.";
      else {
        if (s.raised[a]) lowerWhy = "Already raised.";
        else if (!lim.can_lower || v - l.lower_step < lim.lowest) lowerWhy = reason(lim.lowest_reason, new Map());
        if (s.lowered[a]) raiseWhy = "Already lowered.";
        else if (!lim.can_raise || v + l.raise_step > lim.highest) raiseWhy = reason(lim.highest_reason, new Map());
        else if (pts.raised + l.raise_step > pts.earned) raiseWhy = `Lower another score by ${l.lower_step} first.`;
        else if (pts.raised + l.raise_step > l.max_points) raiseWhy = reason(l.max_points_reason, new Map());
      }
      const step = (which: "lowered" | "raised", by: number) => () => {
        const map = s[which];
        const n = (map[a] ?? 0) + by;
        if (n <= 0) delete map[a];
        else map[a] = n;
        // Undoing a lowering can leave raised points unpaid for; take them back too.
        while (this.points().raised > this.points().earned) {
          const k = (Object.keys(s.raised) as Ability[]).pop()!;
          if ((s.raised[k] ?? 0) <= (l?.raise_step ?? 1)) delete s.raised[k];
          else s.raised[k]! -= l?.raise_step ?? 1;
        }
        void this.refresh();
      };
      return h(
        "tr",
        { class: changed ? "adjusted" : "" },
        h("th", { textContent: ABILITY_NAMES[a] }),
        h("td", { class: "dice", textContent: (dice[a] ?? []).join(" ") }),
        h("td", { class: "score", textContent: String(v) }),
        h(
          "td",
          { class: "adj" },
          s.raised[a]
            ? h("button", { type: "button", class: "small", textContent: "Undo", onclick: step("raised", -(l?.raise_step ?? 1)) })
            : h("button", { type: "button", class: "small", textContent: `−${l?.lower_step ?? 2}`, disabled: !!lowerWhy, title: lowerWhy ?? `Lower ${ABILITY_NAMES[a]}`, onclick: step("lowered", l?.lower_step ?? 2) }),
          s.lowered[a]
            ? h("button", { type: "button", class: "small", textContent: "Undo", onclick: step("lowered", -(l?.lower_step ?? 2)) })
            : h("button", { type: "button", class: "small", textContent: `+${l?.raise_step ?? 1}`, disabled: !!raiseWhy, title: raiseWhy ?? `Raise ${ABILITY_NAMES[a]}`, onclick: step("raised", l?.raise_step ?? 1) }),
        ),
      );
    });
    return h(
      "section",
      { class: "card" },
      h("h2", { textContent: "Abilities" }),
      h("table", { class: "scores" }, h("tbody", {}, ...rows)),
      l ? h("p", { class: "hint", textContent: `Lower a score by ${l.lower_step} to raise a prime requisite by ${l.raise_step}${l.can_trade ? "" : " (this class can't trade)"}.` }) : null,
      h("div", { class: "row" }, h("button", { type: "button", textContent: "Roll again", onclick: () => void this.reroll() })),
    );
  }

  private classCard() {
    const s = this.s;
    const eligible = new Set(s.roll?.eligible_class_ids ?? []);
    const items = this.classes.map((c) => {
      const req = Object.entries(c.requirements as Record<string, number>).map(([a, n]) => `${a.toUpperCase()} ${n}+`);
      const why = eligible.has(c.id) ? null : req.length ? `Needs ${req.join(", ")}.` : "The scores don't allow it.";
      return h(
        "li",
        { class: `${s.classId === c.id ? "picked" : ""} ${why ? "off" : ""}` },
        h(
          "button",
          { type: "button", class: "pickbtn", disabled: !!why, title: why ?? "", onclick: () => void this.pickClass(c.id) },
          h("strong", { textContent: c.name }),
          h("small", { textContent: [`d${c.hit_die} hit dice`, `prime ${c.prime_requisites.map((p) => p.toUpperCase()).join(", ")}`, c.race !== "human" ? c.race : null].filter(Boolean).join(" · ") }),
          why ? h("span", { class: "why", textContent: why }) : null,
        ),
      );
    });
    return h("section", { class: "card" }, h("h2", { textContent: "Class" }), h("ul", { class: "classes" }, ...items));
  }

  private whoCard() {
    const s = this.s;
    const look = s.look;
    const cycle = (k: "skin" | "hair" | "hairColour" | "garb" | "icon", n: number) => () => {
      look[k] = (look[k] + 1) % n;
      this.draw();
    };
    const name = h("input", {
      type: "text",
      value: s.name,
      maxLength: 40,
      placeholder: "Name",
      "aria-label": "Name",
      oninput: (e: Event) => {
        s.name = (e.target as HTMLInputElement).value;
        const b = document.querySelector<HTMLButtonElement>("#create-make");
        if (b) b.disabled = !s.preview || !s.name.trim();
      },
    });
    const capacity = s.classId ? this.bookCapacity(s.classId) : 0;
    const spells = capacity ? (this.spells.get(s.classId!) ?? []) : [];
    return h(
      "section",
      { class: "card" },
      h("h2", { textContent: "Who" }),
      h("label", { class: "field" }, "Name ", name),
      h(
        "div",
        { class: "acts", role: "radiogroup", "aria-label": "Alignment" },
        ...ALIGNMENTS.map((a) =>
          h("button", {
            type: "button",
            class: `small ${s.alignment === a ? "primary" : ""}`,
            "aria-pressed": String(s.alignment === a),
            textContent: a[0]!.toUpperCase() + a.slice(1),
            onclick: () => {
              s.alignment = a;
              void this.refresh();
            },
          }),
        ),
      ),
      h(
        "div",
        { class: "lookpick" },
        svgEl(portraitSvg(look, 112, s.classId ?? "fighter")),
        h(
          "div",
          { class: "acts col" },
          act(look.female ? "Face: woman" : "Face: man", null, () => {
            look.female = !look.female;
            this.draw();
          }),
          act("Skin", null, cycle("skin", SKINS.length)),
          act("Hair", null, cycle("hair", HAIRS.length)),
          act("Hair colour", null, cycle("hairColour", HAIR_COLOURS.length)),
          act("Clothes", null, cycle("garb", GARBS.length)),
        ),
        h("div", { class: "acts col" }, svgEl(iconSvg(look, s.classId ?? "fighter", 44)), act("Icon colour", null, cycle("icon", ICON_COLOURS.length))),
      ),
      capacity
        ? h(
            "label",
            { class: "field" },
            "First spell ",
            h(
              "select",
              {
                onchange: (e: Event) => {
                  s.spell = (e.target as HTMLSelectElement).value || null;
                  void this.refresh();
                },
              },
              h("option", { value: "", textContent: "Choose…" }),
              ...spells.map((sp) => h("option", { value: sp.id, textContent: sp.name, selected: sp.id === s.spell })),
            ),
          )
        : null,
    );
  }

  private previewCard() {
    const s = this.s;
    const p = s.preview;
    const d = p?.derived as Record<string, unknown> | undefined;
    const ch = p?.character as Record<string, unknown> | undefined;
    const rolls = p?.rolls as { hit_point_roll?: { hit_points?: number }; gold_roll?: { gold_gp?: number; total?: number; rolls?: number[] } } | undefined;
    const hp = (ch?.max_hp as number | undefined) ?? rolls?.hit_point_roll?.hit_points;
    const purse = (ch?.inventory as { purse?: { gp?: number } } | undefined)?.purse?.gp ?? rolls?.gold_roll?.gold_gp;
    const saves = d?.saves as Record<string, number> | undefined;
    const lines: [string, string][] = d
      ? [
          ["Hit points", String(hp ?? "?")],
          ["Armour class", `${d.armour_class} (no armour yet)`],
          ["THAC0", String(d.thac0)],
          ["Saves", saves ? `Death ${saves.death} · Wands ${saves.wands} · Paralysis ${saves.paralysis} · Breath ${saves.breath} · Spells ${saves.spells}` : ""],
          ["Title", String(d.level_title ?? "")],
          ["Experience", `${(d.xp_modifier_pct as number) >= 0 ? "+" : ""}${d.xp_modifier_pct}%`],
          ["Gold", purse !== undefined ? `${purse} gp to spend in town` : "Rolled when created"],
        ]
      : [];
    const make = h("button", { id: "create-make", type: "button", class: "primary", textContent: "Create", disabled: !p || !s.name.trim(), onclick: () => void this.create() });
    return h(
      "section",
      { class: "card" },
      h("h2", { textContent: "Preview" }),
      !s.classId ? h("p", { class: "hint", textContent: "Pick a class to see the character." }) : null,
      s.error ? h("p", { class: "why", textContent: s.error }) : null,
      lines.length ? h("dl", { class: "status" }, ...lines.flatMap(([k, v]) => [h("dt", { textContent: k }), h("dd", { textContent: v })])) : null,
      h("div", { class: "row" }, h("button", { type: "button", class: "quiet", textContent: "Cancel", onclick: () => this.close(null) }), make),
    );
  }
}

function problemText(e: unknown): string {
  if (e instanceof ApiError) {
    const rej = (e.problem as { rejections?: Rejection[] }).rejections;
    if (rej?.length) return rej.map((r) => reason(r, new Map())).join(" ");
    return e.problem.detail ?? e.message;
  }
  return e instanceof Error ? e.message : String(e);
}
