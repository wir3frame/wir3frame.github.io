// Meeting someone in the open (WILDERNESS-PLAN W2): who they are, how far off and in what mood, and the
// ways out of it. Only what the engine would allow is offered, except that the way to run says why when
// it's closed. A party on the run gets the same panel beside the map.
import type { AnyCommand, MemberView } from "../engine/api";
import { act, h } from "./dom";
import type { Game } from "./store";
import { firstReason } from "./words";

const MOOD: Record<string, string> = {
  attacks: "They're coming to attack!",
  hostile: "They look hostile, and won't wait long.",
  uncertain: "They've stopped, and are watching the party.",
  indifferent: "They pay the party little heed.",
  friendly: "They hail the party as friends.",
};

const calm = (stance: string | null) => stance === "indifferent" || stance === "friendly";

/** What running from them means, before the party does it. */
export function odds(e: { stance: string | null; party_surprised: boolean; monsters_surprised: boolean; flight_days: number | null }): string {
  if (e.stance !== "attacks" && e.stance !== "hostile") return "They won't follow if the party slips away now.";
  if (e.monsters_surprised && !e.party_surprised) return "They haven't seen the party: it can slip away for certain.";
  if (e.flight_days) return "Each day on the run costs a day's food and sleep, and leads wherever it leads.";
  return "If they give chase, the party runs for a day, with no choice of where.";
}

export function meetingPanel(game: Game, member: MemberView | null, chase: HTMLElement[], describe: (label: string) => string | undefined, sea: { button: HTMLElement | null; hint: string } | null = null): HTMLElement[] {
  const v = game.view!;
  const e = v.encounter!;
  const names = game.names;
  const send = (cmd: Record<string, unknown>) => () => void game.send(cmd as unknown as AnyCommand);
  const groups = e.groups.filter((g) => !g.fled);
  const who = groups.map((g) => `${g.count} ${g.count === 1 ? g.label : g.label_plural}`).join(" and ");
  const near = Math.min(...groups.map((g) => g.distance_feet ?? Infinity));
  const running = e.flight_days != null;
  const speaker = member && member.current_hp > 0 ? member : v.party.find((m) => m.current_hp > 0);
  const evade = firstReason(e.evade_rejections.none, names);
  const caught = !!e.evade_rejections.none?.some((r) => r.code === "encounter.evade.caught");
  const out: HTMLElement[] = [h("h2", { textContent: running ? (caught ? "Run to ground" : `Day ${e.flight_days} of the chase`) : sea ? "Off the bow" : "In the distance" })];
  out.push(...chase);
  out.push(h("p", { textContent: `${who.charAt(0).toUpperCase()}${who.slice(1)}, ${near} feet ${running ? "behind" : "away"}.` }));
  if (e.description) out.push(h("p", { class: "read", textContent: e.description }));
  if (!running) for (const intro of new Set(groups.map((g) => g.intro || describe(g.label)).filter(Boolean))) out.push(h("p", { class: "read", textContent: intro! }));
  if (e.party_surprised) out.push(h("p", { class: "bad", textContent: "The party is caught off guard." }));
  if (e.monsters_surprised) out.push(h("p", { class: "hx-landmark", textContent: "They haven't noticed the party yet." }));
  if (e.stance) out.push(h("p", { textContent: caught ? "There's no outrunning them now." : running && !calm(e.stance) ? "They haven't given up." : (MOOD[e.stance] ?? `They seem ${e.stance}.`) }));

  const acts: (HTMLElement | null)[] = [];
  if (calm(e.stance) && !running) acts.push(act("Part ways", null, send({ command_type: "part_ways" }), "primary"));
  if (game.can("parley") && speaker) acts.push(act(`Talk (${speaker.name})`, null, send({ command_type: "parley", character_id: speaker.id }), ""));
  if (sea) {
    if (!calm(e.stance)) acts.push(sea.button);
  } else if (!calm(e.stance)) {
    if (!caught) acts.push(act(running ? "Keep running" : "Slip away", evade, send({ command_type: "evade", drop: "none" }), running ? "primary" : ""));
    for (const drop of ["treasure", "food"])
      if (e.evade_rejections[drop]?.length === 0) acts.push(act(`${running ? "Run" : "Slip away"}, dropping ${drop}`, null, send({ command_type: "evade", drop }), ""));
  }
  if (game.can("wait")) acts.push(act(running && !caught ? "Stop and face them" : "Wait", null, send({ command_type: "wait" }), ""));
  if (!e.engage_rejections.length) acts.push(act("Fight", null, send({ command_type: "engage_battle" }), caught ? "primary" : ""));
  if (groups.some((g) => g.categories.includes("undead")))
    for (const [id, r] of Object.entries(e.turn_undead_rejections))
      if (!r?.length) acts.push(act(`Turn undead (${names.get(id) ?? id})`, null, send({ command_type: "turn_undead", character_id: id }), ""));
  out.push(h("div", { class: "actions" }, ...acts));
  if (sea && !calm(e.stance)) out.push(h("p", { class: "hint", textContent: sea.hint }));
  else if (!calm(e.stance) && !evade) out.push(h("p", { class: "hint", textContent: odds(e) }));

  const ready = speaker ? (e.ready_items[speaker.id] ?? []).filter((o) => !o.rejections.length) : [];
  if (speaker && ready.length)
    out.push(
      h(
        "select",
        {
          class: "small",
          "aria-label": `Ready a weapon or shield for ${speaker.name}`,
          onchange: (ev: Event) => {
            const item_id = (ev.target as HTMLSelectElement).value;
            if (item_id) void game.send({ command_type: "ready_item", character_id: speaker.id, item_id } as AnyCommand);
          },
        },
        h("option", { value: "", textContent: `Ready… (${speaker.name})` }),
        ...ready.map((o) => h("option", { value: o.item_id, textContent: v.item_names[o.item_id] ?? o.item_id.replace(/_/g, " ") })),
      ),
    );
  return out;
}
