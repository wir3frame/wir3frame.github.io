// Back in town with hirelings: the experience they cost the characters is made up, and a summary says
// what the adventure brought home, who gained what, and what the hirelings are owed.
import type { AnyCommand, BxApi, CommandOutcome, MemberView, PlayerView } from "../engine/api";
import { sendAsReferee } from "../module/runtime";
import { calling, characters, isHireling } from "./company";
import { act, h } from "./dom";
import { owed } from "./hiring";
import { iconSvg, lookFor } from "./looks";
import { gpWorth, purseOf } from "./sheet";
import { money } from "./words";

type GameEvent = CommandOutcome["events"][number] & Record<string, unknown>;

export interface Homecoming {
  /** What the treasure brought home is worth, in gold pieces, and the experience for foes beaten. */
  treasure: number;
  foes: number;
  /** Each survivor's experience, all told, and the level they reached if it went up. */
  xp: Map<string, { gained: number; level: number | null }>;
  /** Each hireling's share of the treasure, in copper pieces. */
  shares: Map<string, number>;
  /** The experience added to each character for the hirelings' shares of it. */
  madeUp: number;
}

/** What the engine's return to town came to, or null when the trip brought home nothing to tell. */
export function homecoming(events: GameEvent[]): Homecoming | null {
  const award = events.find((e) => e.event_type === "adventure_xp_award");
  const due = events.filter((e) => e.event_type === "treasure_share_due");
  if (!award && !due.length) return null;
  const out: Homecoming = {
    treasure: Number(award?.treasure_xp ?? 0),
    foes: Number(award?.monster_xp ?? 0),
    xp: new Map(),
    shares: new Map(due.map((e) => [String(e.character_id), Number(e.share_cp)])),
    madeUp: 0,
  };
  addXp(out, events);
  return out;
}

function addXp(out: Homecoming, events: GameEvent[]) {
  for (const e of events) {
    const id = String(e.character_id);
    const was = out.xp.get(id) ?? { gained: 0, level: null };
    if (e.event_type === "xp_awarded") out.xp.set(id, { ...was, gained: was.gained + Number(e.gained ?? e.modified_award ?? 0) });
    if (e.event_type === "leveled_up") out.xp.set(id, { ...was, level: Number(e.level_after) || null });
  }
}

/**
 * Give the characters the experience the hirelings' shares took from them. The engine divides an
 * adventure's award evenly among everyone who lived; this adds what each character would have had with
 * only the characters counted. An award raises a character one level at most, and so does this one with
 * the award before it. A module that awards experience at once, not on the return, isn't made up.
 */
export async function makeUpXp(api: BxApi, session_id: string, v: PlayerView, events: GameEvent[], out: Homecoming): Promise<void> {
  const award = events.find((e) => e.event_type === "adventure_xp_award");
  if (!award) return;
  const survivors = award.survivors as string[];
  const heroes = characters(v).filter((m) => survivors.includes(m.id));
  if (!heroes.length || heroes.length === survivors.length) return;
  const extra = Math.floor((out.treasure + out.foes) / heroes.length) - Number(award.share);
  if (extra <= 0) return;
  out.madeUp = extra;
  for (const m of heroes) {
    const got = events.find((e) => e.event_type === "xp_awarded" && e.character_id === m.id);
    let amount = extra;
    if (got?.clamped) continue;
    if (out.xp.get(m.id)?.level && m.xp_next_level != null) {
      // Already up a level: stop a point short of the next, after the class's bonus or penalty.
      const rate = got && Number(got.award) ? Number(got.modified_award) / Number(got.award) : 1;
      amount = Math.min(extra, Math.floor((m.xp_next_level - 1 - m.xp) / Math.max(1, rate)));
    }
    if (amount <= 0) continue;
    const { outcome } = await sendAsReferee(api, session_id, { command_type: "award_xp", source: null, character_id: m.id, amount } as unknown as AnyCommand);
    if (outcome.accepted) addXp(out, outcome.events as GameEvent[]);
  }
}

/** The summary, for the scene over the town: pay the hirelings now, or on setting out. */
export function homecomingPanel(s: Homecoming, v: PlayerView, on: { pay: () => unknown; done: () => unknown }): HTMLElement[] {
  const row = (m: MemberView) => {
    const x = s.xp.get(m.id);
    const share = s.shares.get(m.id);
    if (!x?.gained && !x?.level && !share) return null;
    const pic = h("td", { class: "ab-pic" });
    pic.innerHTML = iconSvg(lookFor(m.name), m.class_id, 30);
    return h(
      "tr",
      {},
      pic,
      h("td", {}, m.name, isHireling(m) ? h("small", { class: "dim ab-hired", textContent: `${calling(m)}, hired` }) : null),
      h("td", { class: "ab-gain", textContent: x?.gained ? `+${x.gained} XP` : "" }),
      h("td", { class: "ab-share" }, share ? money(share) : null, x?.level ? h("span", { class: "tag ab-level", textContent: `Level ${x.level}!` }) : null),
    );
  };
  const rows = v.party.map(row).filter((x): x is HTMLTableRowElement => !!x);
  const due = owed(v);
  const coin = Math.round(v.party.reduce((n, m) => n + gpWorth(purseOf(m)), 0) * 100);
  const shares = [...s.shares.values()].reduce((a, b) => a + b, 0);
  const found = [s.treasure ? `Treasure worth ${s.treasure} gp` : "", s.foes ? `${s.foes} XP for foes beaten` : ""].filter(Boolean).join(" · ");
  const out: (HTMLElement | null)[] = [
    h("div", { class: "ab-head" }, h("h2", { textContent: "Home again" }), h("p", { class: "dim", textContent: found || "The party is back in town." })),
    rows.length ? h("table", { class: "ab-xp" }, h("tbody", {}, ...rows)) : null,
    due > coin || due > shares
      ? h("p", {
          class: "ab-loot",
          textContent: [
            shares ? `The hirelings' shares come to ${money(shares)}${due > shares ? `; with what they were owed before, ${money(due)}` : ""}.` : `The hirelings are owed ${money(due)}.`,
            due > coin ? `The party has ${coin ? money(coin) : "nothing"} in coin: sell some treasure to pay them in full. Setting out pays what there is.` : "",
          ]
            .filter(Boolean)
            .join(" "),
        })
      : null,
    h("div", { class: "actions" }, due && due <= coin ? act(`Pay ${money(due)}`, null, on.pay, "primary") : null, act(due && due <= coin ? "Later" : "Continue", null, on.done, "")),
  ];
  return out.filter((x): x is HTMLElement => !!x);
}
