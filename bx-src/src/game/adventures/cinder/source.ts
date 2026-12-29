// "The Road to Mount Cinder" (WILDERNESS-PLAN W7): the seven modules BX ships, on one map with six new sites,
// nine towns, the country between them, and the Wardstones as the story through it all. It's built from the
// modules' own files, so a change to one of those comes in when this is built again (see test/cinder.test.ts).
import type { AdventureDocument } from "../../../engine/api";
import type { QuestSpec } from "../../../engine/bxapi";
import { blankAdventure, blankDungeon, payloadOf } from "../../../editor/model";
import { buildSettlement } from "../../../editor/settlement-generator";
import { buildSite } from "../../../editor/site-generator";
import type { Foe } from "../../../editor/world-balance";
import { addTown, chart, hexesApart, namePlace, setMark, startMap, tellOf } from "../../../editor/world-model";
import { emptySidecar } from "../../../module/bxmod";
import { dangerOf, heardFlag } from "../../../module/settlement";
import { siteDone } from "../../../module/site";
import type { BxEvent, Rumour, Sidecar, Step } from "../../../module/sidecar";
import blackspur from "../blackspur.bxmod.json";
import encore from "../encore.bxmod.json";
import honeycomb from "../honeycomb.bxmod.json";
import longyear from "../longyear.bxmod.json";
import lowwater from "../lowwater.bxmod.json";
import stormrent from "../stormrent.bxmod.json";
import wardstones from "../wardstones.bxmod.json";
import { DOORS, type DoorId, LAND, LANDS, LEGEND, TOWNS, type ZoneId, hexesOf, layWays, zoneFlags, zones } from "./map";
import { type Module, merge } from "./merge";
import { BORDERS, HARBOURS, PLACES, SEA_SIGHTS, ask, coins, flag, has, lacks, note, say, xp } from "./places";
import { HELM_NEXT, ONWARD, PLAINLY, QUESTS, RUMOURS, START_TEXT, WARDS } from "./tales";

export const CINDER_NAME = "The Road to Mount Cinder";

type P = ReturnType<typeof payloadOf>;
const NOTHING = { refusal: "", success: "", fired: "", offer: "", progress: "", completion: "", failure: "", journal: "", guidance: "", speaker: "" };
const whenFlag = (key: string) => ({ pattern: { pattern_type: "flag_set", key, value: true }, conditions: [] });
export const quest = (id: string, name: string, start: string, goals: [id: string, name: string, flag: string][], amount: number, words: Partial<typeof NOTHING>, ends = false) =>
  ({
    id,
    name,
    activation: whenFlag(start),
    failure: null,
    objectives: goals.map(([gid, gname, key]) => ({ id: gid, name: gname, when: whenFlag(key), hidden: false, reveal_when: null, narrative: null })),
    completion: "all",
    concludes_adventure: ends,
    wins_on: ends ? "completion" : "return",
    rewards: amount ? [{ command_type: "award_xp", source: null, character_id: "@party", amount }] : [],
    narrative: { ...NOTHING, ...words },
  }) as unknown as QuestSpec;

export const shown = (key: string) => ({ condition_type: "flag_equals" as const, key, value: true as const, negate: false });
const known = (site: string) => `${site}.known`;

/** Every step in a list and in the choices and branches under it. */
function eachStep(steps: Step[], visit: (s: Step) => void) {
  for (const s of steps) {
    visit(s);
    const under = s as unknown as { choices?: { steps: Step[] }[] } & Record<string, unknown>;
    for (const c of under.choices ?? []) eachStep(c.steps, visit);
    for (const k of ["then", "else", "success", "failure", "otherwise"]) if (Array.isArray(under[k])) eachStep(under[k] as Step[], visit);
  }
}
/** Change what a module says, and complain if it no longer says it. */
function reword(e: BxEvent, from: string, to: string) {
  let hits = 0;
  eachStep(e.steps, (s) => {
    const x = s as { text?: string };
    if (!x.text?.includes(from)) return;
    x.text = x.text.replace(from, to);
    hits++;
  });
  if (!hits) throw new Error(`Event "${e.id}" doesn't say "${from}" any more.`);
}
const eventIn = (list: BxEvent[], id: string) => {
  const e = list.find((x) => x.id === id);
  if (!e) throw new Error(`There's no event "${id}".`);
  return e;
};

export function buildCinder(foes: ReadonlyMap<string, Foe>): { doc: AdventureDocument; bx: Sidecar } {
  const doc = blankAdventure(CINDER_NAME);
  const bx = emptySidecar(CINDER_NAME);
  const p = payloadOf(doc);
  p.description =
    "One country, from the turnip fields of Brackenford to the fire under Mount Cinder: nine towns, seven lands, the sea and its islands, nineteen dungeons, and the six wardstones to bring home. For six characters, from first level to seventh.";
  p.party = { min_level: 1, max_level: 7, min_size: 1, max_size: 6 };
  p.dungeons = [];
  p.hooks = [
    "Six wardstones have been stolen from the green at Brackenford, and Mount Cinder has begun to smoke.",
    "Every town on the old roads has trouble of its own, and somebody in it who will pay.",
  ] as P["hooks"];

  land(p, doc, bx);
  towns(p, doc, bx);
  people(p, doc, bx);
  sites(p, doc, bx, foes);
  bx.settlements!.gullhaven!.services!.harbour!.keeper = "vane";
  borders(bx);
  talk(bx);

  p.placement!.flags = Object.fromEntries(zoneFlags().map((k) => [k, k])) as NonNullable<P["placement"]>["flags"];
  bx.title = { subtitle: "Nine towns, seven lands, a sea and one mountain, from first level to seventh", credits: "Written for BX.", icon: "mountain" };
  bx.ruleset = { combat_mode: "tactical", tactical_side_turns: "combatants" } as Sidecar["ruleset"];
  bx.start_text = START_TEXT;
  return { doc, bx };
}

function land(p: P, doc: AdventureDocument, bx: Sidecar) {
  p.town.name = TOWNS[0]!.name;
  startMap(doc, { width: 24, height: LAND.length, name: "The Cinder Country" }, bx);
  const { region } = p.setting!;
  Object.assign(region, { rows: LAND, legend: LEGEND, zones: zones(), charted: [] });
  p.setting!.towns = [] as unknown as NonNullable<P["setting"]>["towns"];
  for (const t of TOWNS) {
    const made = addTown(p, t.at, t.name) as unknown as { id: string; town: { description: string } };
    made.id = t.id;
    made.town.description = t.about;
  }
  p.placement!.town = TOWNS[0]!.id;
  layWays(p);
  for (const x of PLACES) {
    namePlace(p, bx, x.at, x.name);
    const place = region.places.find((y) => y.at === x.at)!;
    Object.assign(place, { description: x.about, landmark_range: x.seen ?? null });
    setMark(bx, "places", x.name, x.mark);
    (bx.events ??= []).push({ id: `at-${x.at}`, name: x.name, trigger: { on: "hex", at: x.at }, steps: x.steps });
  }
  for (const x of SEA_SIGHTS) (bx.events ??= []).push({ id: `sea-${x.id}`, name: x.name, trigger: { on: "hex", at: x.at }, steps: x.steps });
  for (const z of LANDS) tellOf(bx, z.id, { name: z.name, levels: z.levels, at: z.label });
  // Everybody has walked the roads round Brackenford and Ferrow's Crossing, and knows where the others go.
  const roads = region.routes.filter((r) => r.kind === "road").flatMap((r) => r.path);
  const hearth = new Set(hexesOf("1"));
  chart(p, new Set([...hearth].filter((at) => hexesApart(at, "1109") <= 1 || roads.includes(at))), true);
}

function towns(p: P, doc: AdventureDocument, bx: Sidecar) {
  // BX has pictures of its own for these.
  const drawn = new Set(["brackenford", "siltwick", "pippin-end", "vesper-cross", "drymere", "lastlight"]);
  // A town with people from its own module needs only the guard and those with an errand from the builder.
  const full = new Set(["drymere", "gullhaven", "cinderwharf"]);
  for (const [i, t] of TOWNS.entries()) {
    const s = buildSettlement(doc, bx, t.id, { size: t.size, seed: 11 + i });
    const events = s.built!.events.map((id) => eventIn(bx.events!, id));
    const guard = events.find((e) => e.steps.some((x) => x.do === "say" && LANDS.some((z) => x.text.includes(z.name.replace(/^The /, "the ")) || x.text.includes(z.name))) && e.id.includes("guard"));
    if (!guard) throw new Error(`Nobody in ${t.name} warns the party.`);
    const told = guard.steps.flatMap((x) => (x.do === "say" ? LANDS.filter((z) => x.text.toLowerCase().includes(z.name.toLowerCase())) : []));
    const line = guard.steps.find((x) => x.do === "say")!;
    line.text = `“You'll want to know what's out there. People always do, the day before. ${told.map((z) => PLAINLY[z.id][i % 2]).join(" ")}”`;
    guard.steps.push(...told.map((z) => flag(heardFlag(z.id))));
    if (!full.has(t.id)) {
      const keep = events.filter((e) => e === guard || JSON.stringify(e).includes(".errand."));
      const speaks = new Set(keep.flatMap((e) => JSON.stringify(e).match(/"npc":"[^"]+"/g) ?? []).map((x) => x.slice(7, -1)));
      const services = new Set(Object.values(s.services ?? {}).map((x) => x.keeper));
      bx.events = bx.events!.filter((e) => !events.includes(e) || keep.includes(e));
      for (const id of s.built!.npcs) if (!speaks.has(id) && !services.has(id)) delete bx.npcs![id];
      s.built!.npcs = s.built!.npcs.filter((id) => bx.npcs![id]);
      s.built!.events = keep.map((e) => e.id);
    }
    if (HARBOURS[t.id]) s.port = structuredClone(HARBOURS[t.id]);
    if (drawn.has(t.id)) delete s.look;
    s.rumours = [];
    s.built!.rumours = [];
  }
}

function people(p: P, doc: AdventureDocument, bx: Sidecar) {
  const wards = merge(
    doc,
    bx,
    wardstones as unknown as Module,
    "wardstones",
    "brackenford",
    TOWNS.map((t) => t.id),
  );
  const teeth = merge(doc, bx, blackspur as unknown as Module, "blackspur", "ferrows-crossing");
  const from = { lowwater, honeycomb, encore, stormrent, longyear };
  const homes = { lowwater: "siltwick", honeycomb: "pippin-end", encore: "vesper-cross", stormrent: "drymere", longyear: "lastlight" };
  const jobs = Object.entries(from).map(([id, m]) => [id, merge(doc, bx, m as unknown as Module, id, homes[id as keyof typeof homes])] as const);

  // The inns and smithies people of the story already keep.
  const spot = (town: string, service: "tavern" | "inn" | "smith", name: string, keeper: string) => {
    const at = bx.settlements![town]!.services!;
    if (at[service] && !at[service].closed) at[service] = { ...at[service], name, keeper };
  };
  spot("brackenford", "tavern", "The Bent Oar", "tolliver");
  spot("brackenford", "smith", "Ashby's Forge", "nell");
  spot("siltwick", "inn", "The Ferry Inn", "peggy");

  wardring(p, bx, wards.events);

  // Reeve Marta: the hold is a day off here, and what she does next isn't the end.
  const marta = eventIn(teeth.events, "marta");
  reword(marta, "Up the Kingsroad to Blackspur cliff; you can't miss the gate.", "Up Blackspur Lane to the cliff; you can't miss the gate.");
  reword(marta, "The hold's an hour up the road.", "The hold's a day up Blackspur Lane, east of here.");
  eachStep(marta.steps, (s) => {
    if (s.do === "if" && JSON.stringify(s.when).includes("helm.taken"))
      s.then.push(say("marta", HELM_NEXT), flag(heardFlag("thornwood")), note("Reeve Marta says the Iron Teeth had their orders, and their silver, from someone in the west, past Siltwick.", "marta"));
  });

  for (const next of ONWARD) {
    const lead = eventIn(jobs.find(([id]) => id === next.prefix)![1].events, next.npc);
    reword(
      lead,
      "The guilds have set aside training for the company. Settle our account now? This ends the adventure, including any unfinished jobs.",
      "The guilds have set aside training for the company. Shall we settle our account?",
    );
    eachStep(lead.steps, (s) => {
      if (s.do !== "ask") return;
      for (const c of s.choices)
        if (c.label === "Finish the adventure") {
          c.label = "Settle up";
          c.steps.push(say(next.npc, next.text), ...next.zones.map((z) => flag(heardFlag(z))), note(next.journal, next.npc));
        }
    });
    lead.steps = [{ do: "if", when: [has(`${next.prefix}.charter.done`)], then: [say(next.npc, next.text)], else: lead.steps }];
  }
  for (const x of p.triggers) if (x.id.endsWith(".deposit") && x.narrative) x.narrative.journal = x.narrative.journal.replace(" when ready to finish", "");
}

/** The Wardstones, with a waystone on every green so that a stone goes home from wherever the party is. */
function wardring(p: P, bx: Sidecar, events: BxEvent[]) {
  const zoneAfter: (ZoneId | null)[] = ["thornwood", "downs", "rimefang", "marches", "cinder", null];
  WARDS.forEach((w, i) => {
    const e = eventIn(events, `ceremony-${i + 1}`);
    const zone = zoneAfter[i];
    for (const s of e.steps) {
      if (s.do === "text") Object.assign(s, { title: w.title, text: w.text });
      if (s.do === "say") s.text = w.says;
      if (s.do === "journal" && zone) s.text = `${w.title.replace("stone", "wardstone")} went home through a waystone. Its light points to the next: ${LANDS.find((z) => z.id === zone)!.name}.`;
    }
    if (zone) e.steps.push(flag(heardFlag(zone)));
  });
  for (const q of p.quests) for (const o of q.objectives) if (o.name === "Set it in its socket in the Wardring") o.name = "Take it to the waystone in any town";

  const elspeth = eventIn(events, "elspeth");
  reword(
    elspeth,
    "Each stone, set back in its socket, will show us where the next one is.",
    "You needn't walk home with each one. There's a waystone on the green of every town on the old roads, and each is a door to this ring. Set a stone in any of them, and it will show us where the next one is.",
  );
  eachStep(elspeth.steps, (s) => {
    if (s.do !== "if" || !s.when.some((c) => c.flag === "ward6.set")) return;
    s.then = [
      { do: "say", npc: "elspeth", text: "Look at them. All six. I come out here at night just to look at them. Thank you, all of you." },
      ask(
        "I'm writing it all down, the way Fenwright's friends did for him. Shall I write that this is where it ends? Or is there more road in you?",
        {
          "This is where it ends.": [
            {
              do: "text",
              title: "The sixth stone burns",
              text: "She writes it. Then she turns the book round, so that each of you can sign. That night there's dancing on the green, and nobody looks south.",
            },
            flag("story.ended"),
          ],
          "There's more road.": [say("elspeth", "I hoped you'd say that. I'll leave some pages.")],
        },
        "elspeth",
      ),
    ];
  });
  p.quests.push(
    quest(
      "epilogue",
      "The End of the Road",
      "ward6.set",
      [["end", "Tell Warden Elspeth when the story is over", "story.ended"]],
      0,
      {
        offer: "Warden Elspeth is writing the story down. She'll want to know where it ends.",
        completion: "Six stones, six friends, one long road. The Ashen King sleeps, and in Brackenford they're still singing the song. It has fourteen verses now, and it still isn't good.",
        speaker: "Warden Elspeth",
      },
      true,
    ),
  );
  (bx.events ??= []).push({ id: "begin", name: "What everyone knows", trigger: { on: "start" }, steps: [flag(heardFlag("hearthlands"))] });
}

/** Which flag puts each dungeon of the modules on the party's map. Blackspur is on it from the start. */
const OPENS: Partial<Record<DoorId, string>> = {
  undercroft: "ch1.open",
  thornwood: "ch2.open",
  barrow: "ch3.open",
  rimefang: "ch4.open",
  varnholt: "ch5.open",
  "ember-deep": "ch6.open",
  lowwater: "lowwater.charter.accepted",
  honeycomb: "honeycomb.charter.accepted",
  encore: "encore.charter.accepted",
  stormrent: "stormrent.charter.accepted",
  longyear: "longyear.charter.accepted",
};
const MARKS: Partial<Record<DoorId, Parameters<typeof setMark>[3]>> = {
  undercroft: "dungeon",
  blackspur: "fort",
  thornwood: "lair",
  barrow: "barrow",
  rimefang: "cave",
  varnholt: "keep",
  "ember-deep": "dungeon",
  lowwater: "wreck",
  honeycomb: "cave",
  encore: "ruin",
  stormrent: "keep",
  longyear: "cave",
};

function sites(p: P, doc: AdventureDocument, bx: Sidecar, foes: ReadonlyMap<string, Foe>) {
  const doors = p.placement!.dungeons;
  for (const [id, at] of Object.entries(DOORS) as [DoorId, string][]) {
    const job = QUESTS.find((q) => q.site === id);
    if (job) {
      const d = blankDungeon(id, job.name);
      d.description = job.about;
      p.dungeons.push(d);
    }
    const key = job ? known(id) : OPENS[id];
    doors[id] = { at, charted: true, shown_when: key ? shown(key) : null };
    if (MARKS[id]) setMark(bx, "sites", id, MARKS[id]);
  }
  for (const q of QUESTS) {
    const zone = LANDS.find((z) => hexesOf(z.part).includes(DOORS[q.site]))!;
    buildSite(doc, bx, q.site, { ...q.plan, levels: zone.levels }, foes);
    bounty(p, bx, q);
  }
}

function bounty(p: P, bx: Sidecar, q: (typeof QUESTS)[number]) {
  const [asked, done, paid] = [`${q.site}.asked`, siteDone(q.site), `${q.site}.paid`];
  const { id, name, preset, room, label } = q.giver;
  if (bx.npcs![id]) throw new Error(`There's a "${id}" already.`);
  bx.npcs![id] = { name, portrait: { preset }, room };
  const place = q.name.replace(/^The /, "the ");
  const take = [flag(asked), flag(known(q.site)), note(`${name} asked the party to deal with ${place}.`, id), say(id, q.hint)];
  const settle = [say(id, q.thanks), coins(q.gp), flag(asked), flag(paid)];
  bx.events!.push(
    {
      id: `${q.site}-job`,
      name: q.title,
      trigger: { on: "action", label, where: { town: q.town } },
      repeatable: true,
      steps: [
        {
          do: "if",
          when: [has(paid)],
          then: [say(id, q.thanks)],
          else: [
            {
              do: "if",
              when: [has(done)],
              then: settle,
              else: [{ do: "if", when: [has(asked)], then: [say(id, q.hint)], else: [say(id, q.offer), ask(`There's ${q.gp} gold pieces in it.`, { "We'll do it.": take, "Not yet.": [] }, id)] }],
            },
          ],
        },
      ],
    },
    {
      id: `${q.site}-seen`,
      name: `${q.name}: come upon`,
      trigger: { on: "hex", at: DOORS[q.site] },
      conditions: [lacks(done)],
      steps: [{ do: "text", title: q.name, text: q.about }, flag(known(q.site))],
    },
  );
  p.quests.push(
    quest(
      q.site,
      q.title,
      asked,
      [
        ["win", `Win through to the last room of ${place}`, done],
        ["report", `Report to ${name}`, paid],
      ],
      q.xp,
      { offer: `${name} asked the party to deal with ${place}.`, completion: q.thanks, speaker: name },
    ),
  );
}

function borders(bx: Sidecar) {
  for (const [id, b] of Object.entries(BORDERS)) {
    const z = LANDS.find((x) => x.id === id)!;
    bx.events!.push({
      id: `border-${id}`,
      name: `Into ${z.name.replace(/^The /, "the ")}`,
      trigger: { on: "hex", at: hexesOf(z.part) },
      steps: [{ do: "text", title: b.title, text: b.text }, flag(heardFlag(id))],
    });
  }
}

function talk(bx: Sidecar) {
  const zoneOf = (at: string) => LANDS.find((z) => hexesOf(z.part).includes(at))!;
  const put = (town: string, r: Rumour) => {
    const from = zoneOf(TOWNS.find((t) => t.id === town)!.at);
    const land = LANDS.find((z) => z.id === r.zone);
    (bx.settlements![town]!.rumours ??= []).push(land ? { ...r, danger: dangerOf(land.levels[1], from.levels[1]) } : r);
  };
  for (const [town, list] of Object.entries(RUMOURS)) for (const r of list) put(town, r);
  // What the modules' own towns said, there and (for the Wardstones) in Brackenford.
  const homes = { brackenford: wardstones, "ferrows-crossing": blackspur, siltwick: lowwater, "pippin-end": honeycomb, "vesper-cross": encore, drymere: stormrent, lastlight: longyear };
  for (const [town, m] of Object.entries(homes)) for (const r of (m as unknown as { bx: Sidecar }).bx.rumours ?? []) put(town, structuredClone(r));
}
