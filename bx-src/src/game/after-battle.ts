// What a battle came to, shown over the dungeon view once its last blows have played out on the grid:
// the foes beaten (or the fight left behind), the experience each member gained and any new levels,
// and what the fallen left on the floor. A defeat has the game-over screen instead.
import { monsterIcon } from "../art/monsters";
import type { CommandOutcome, PlayerView } from "../engine/api";
import { act, h } from "./dom";
import { iconSvg, lookFor } from "./looks";

type GameEvent = CommandOutcome["events"][number] & Record<string, unknown>;

export interface BattleSummary {
  outcome: "victory" | "away" | "over";
  /** Each group of foes the battle touched, with how many fell and how many fled. */
  foes: { family: string; label: string; plural: string; slain: number; routed: number }[];
  /** Each member who gained experience, and the level they reached if it went up. */
  xp: { id: string; gained: number; level: number | null }[];
  /** What the fallen left on the floor, worded. */
  loot: string[];
  /** Anything else worth a line: a disguised foe revealed, say. */
  notes: string[];
}

/** The summary of the battle that ended in these events, or null when none ended or the party lost. */
export function summarize(events: GameEvent[]): BattleSummary | null {
  const ended = events.find((e) => e.event_type === "battle_ended");
  if (!ended || String(ended.code).endsWith("defeat")) return null;
  const end = events.find((e) => e.event_type === "encounter_ended");
  const how = String(end?.outcome ?? "victory");
  const foes = new Map<string, BattleSummary["foes"][number]>();
  const xp = new Map<string, BattleSummary["xp"][number]>();
  const loot: string[] = [];
  const notes: string[] = [];
  for (const e of events) {
    if (e.event_type === "monster_defeated") {
      const key = String(e.group_id ?? e.template_id);
      const label = String(e.group_label || e.template_id).replace(/_/g, " ");
      const f = foes.get(key) ?? { family: String(e.family_id ?? e.template_id), label, plural: String(e.group_label_plural || `${label}s`), slain: 0, routed: 0 };
      if (e.outcome === "routed") f.routed++;
      else f.slain++;
      foes.set(key, f);
    }
    if (e.event_type === "xp_awarded") {
      const id = String(e.character_id);
      const was = xp.get(id);
      const gained = Number(e.gained ?? e.modified_award) || 0;
      xp.set(id, { id, gained: (was?.gained ?? 0) + gained, level: was?.level ?? null });
    }
    if (e.event_type === "leveled_up") {
      const id = String(e.character_id);
      const was = xp.get(id) ?? { id, gained: 0, level: null };
      xp.set(id, { ...was, level: Number(e.level_after) || null });
    }
    if (e.event_type === "loot_dropped") {
      const names = (e.item_names ?? {}) as Record<string, string>;
      const counts = new Map<string, number>();
      for (const id of (e.item_ids as string[]) ?? []) counts.set(names[id] ?? id, (counts.get(names[id] ?? id) ?? 0) + 1);
      loot.push(...[...counts].map(([name, k]) => (k > 1 ? `${name} ×${k}` : name)));
      if (Number(e.coins_gp_value)) loot.push(`coins worth ${String(e.coins_gp_value)} gp`);
    }
    if (e.event_type === "monster_revealed") notes.push(`It was ${String(e.display_name)}.`);
  }
  return {
    outcome: how === "victory" ? "victory" : how === "fled" || how === "evaded" ? "away" : "over",
    foes: [...foes.values()],
    xp: [...xp.values()].filter((x) => x.gained > 0 || x.level),
    loot,
    notes,
  };
}

/** "4 goblins slain, 1 fled": what became of one group. */
export function foeLine(f: BattleSummary["foes"][number]): string {
  const n = (k: number) => `${k} ${k === 1 ? f.label : f.plural}`;
  const parts = [f.slain ? `${n(f.slain)} slain` : "", f.routed ? `${f.slain ? `${f.routed}` : n(f.routed)} fled` : ""].filter(Boolean);
  return parts.join(", ");
}

const TITLES: Record<BattleSummary["outcome"], [string, string]> = {
  victory: ["Victory", "The fight is won."],
  away: ["Away from the fight", "The party got clear."],
  over: ["The fight is over", "The fighting has stopped."],
};

/** The summary panel, for the scene over the dungeon view. */
export function summaryPanel(s: BattleSummary, v: PlayerView, done: () => void): HTMLElement[] {
  const [title, sub] = TITLES[s.outcome];
  const party = new Map(v.party.map((m) => [m.id, m]));
  const foes = s.foes.length
    ? h(
        "ul",
        { class: "ab-foes" },
        ...s.foes.map((f) => {
          const li = h("li", {}, h("span", { class: "ab-pic" }), h("span", { textContent: foeLine(f) }));
          li.firstElementChild!.innerHTML = monsterIcon(f.family, 36);
          return li;
        }),
      )
    : null;
  const xp = s.xp.length
    ? h(
        "table",
        { class: "ab-xp" },
        h(
          "tbody",
          {},
          ...s.xp.map((x) => {
            const m = party.get(x.id);
            const pic = h("td", { class: "ab-pic" });
            if (m) pic.innerHTML = iconSvg(lookFor(m.name), m.class_id, 30);
            return h(
              "tr",
              {},
              pic,
              h("td", { textContent: m?.name ?? x.id }),
              h("td", { class: "ab-gain", textContent: `+${x.gained} XP` }),
              h("td", {}, x.level ? h("span", { class: "tag ab-level", textContent: `Level ${x.level}!` }) : null),
            );
          }),
        ),
      )
    : null;
  const out: (HTMLElement | null)[] = [
    h("div", { class: "ab-head" }, h("h2", { textContent: title }), h("p", { class: "dim", textContent: sub })),
    foes,
    xp,
    s.loot.length ? h("p", { class: "ab-loot" }, h("strong", { textContent: v.location.kind === "wilderness" ? "Left on the ground: " : "Left on the floor: " }), `${s.loot.join(", ")}.${v.location.kind === "wilderness" ? "" : " Look to take it."}`) : null,
    ...s.notes.map((n) => h("p", { textContent: n })),
    h("div", { class: "actions" }, act("Continue", null, done, "")),
  ];
  return out.filter((x): x is HTMLElement => !!x);
}
