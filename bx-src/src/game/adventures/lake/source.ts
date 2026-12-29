// "The Day the Lake Went Out": a hex map to explore from the outside in, for six characters of third level, who
// come out of it at seventh. Three depths of the lake bed each hide three brass leaves, and any two of them can be
// read; then come the two wheels, and what's under the plug. Sites may be found and done in any order.
import type { AdventureDocument } from "../../../engine/api";
import { blankAdventure, blankDungeon, payloadOf } from "../../../editor/model";
import { buildSettlement } from "../../../editor/settlement-generator";
import { buildSite } from "../../../editor/site-generator";
import type { Foe } from "../../../editor/world-balance";
import { addTown, chart, hexesApart, layRoute, lineTo, namePlace, setMark, startMap, tellOf } from "../../../editor/world-model";
import { emptySidecar } from "../../../module/bxmod";
import { dangerOf, heardFlag } from "../../../module/settlement";
import { siteDone } from "../../../module/site";
import type { Condition, Sidecar, Step } from "../../../module/sidecar";
import { ask, coins, command, flag, has, lacks, note, read, say } from "../cinder/places";
import { quest, shown } from "../cinder/source";
import { enc } from "../dungeon-kit";
import { DOORS, LAND, LANDS, LEGEND, type LakeLand, TOWNS, WAYS, hexesOf, landOf, zoneFlags, zones } from "./map";
import { BORDERS, PLACES, known } from "./places";
import { ENDING, JOBS, type Job, PLUG, READERS, READINGS, RUMOURS, type Reading, START_TEXT } from "./tales";

export const LAKE_NAME = "The Day the Lake Went Out";
type P = ReturnType<typeof payloadOf>;
type Foes = ReadonlyMap<string, Foe>;

/**
 * What each reading teaches: the whole way from one level to the next on each class's own table, so that an elf
 * and a thief go down together. Whatever else the party earns only brings the next level sooner.
 */
export const TRAINING: Record<string, [number, number, number, number]> = {
  fighter: [4000, 8000, 16000, 32000],
  dwarf: [4400, 8200, 18000, 35000],
  elf: [8000, 16000, 32000, 56000],
  halfling: [4000, 8000, 16000, 32000],
  thief: [2400, 4800, 10400, 20000],
  cleric: [3000, 6000, 13000, 25000],
  magic_user: [5000, 10000, 20000, 40000],
};
/** The site builder's hoards are worth most of a level by themselves. Here the readings teach that, and this is what's left. */
const HOARD = 0.25;

const leaves = (r: Reading) => `${r.id}.leaves`;
const enough = (r: Reading): Condition => ({ flag: leaves(r), at_least: r.needs });
const readingOf = (site: string) => READINGS.find((r) => (r.sites as string[]).includes(site));

export function buildLake(foes: Foes): { doc: AdventureDocument; bx: Sidecar } {
  const doc = blankAdventure(LAKE_NAME);
  const bx = emptySidecar(LAKE_NAME);
  const p = payloadOf(doc);
  p.description =
    "Lake Orrin has gone, all of it, down the middle. Explore sixty miles of lake bed, from the old shore to the plug, find out what drank it, and decide what happens to it now. Three towns, twelve dungeons, three endings. For six characters, from third level to seventh.";
  p.party = { min_level: 3, max_level: 7, min_size: 6, max_size: 6 };
  p.dungeons = [];
  p.hooks = ["Lake Orrin went out on a Tuesday, in the middle of a regatta. Highwater would like it back."] as P["hooks"];
  bx.title = { subtitle: "Six adventurers, four depths and one very large drink, from third level to seventh", credits: "Written for BX.", icon: "lake" };
  bx.ruleset = { combat_mode: "tactical", tactical_side_turns: "combatants" } as Sidecar["ruleset"];
  bx.start_text = START_TEXT;
  bx.npcs = {};
  bx.events = [
    {
      id: "begin",
      name: "What everyone knows",
      trigger: { on: "start" },
      steps: [flag("lake.begun"), flag(heardFlag("shore")), note("Old Pell at the Gauge House in Highwater knows the lake best.")],
    },
  ];

  land(p, doc, bx);
  towns(p, doc, bx);
  for (const job of [...JOBS, PLUG]) site(p, doc, bx, foes, job);
  for (const job of JOBS) if (job.asked) bounty(p, bx, job, job.asked);
  for (const r of READINGS) reading(bx, r);
  ending(p, bx);
  p.placement!.flags = Object.fromEntries(zoneFlags().map((k) => [k, k])) as NonNullable<P["placement"]>["flags"];
  return { doc, bx };
}

function land(p: P, doc: AdventureDocument, bx: Sidecar) {
  p.town.name = TOWNS[0]!.name;
  startMap(doc, { width: LAND[0]!.length, height: LAND.length, name: "The Bed of Lake Orrin" }, bx);
  const { region } = p.setting!;
  Object.assign(region, { rows: LAND, legend: LEGEND, zones: zones(), charted: [] });
  p.setting!.towns = [] as unknown as NonNullable<P["setting"]>["towns"];
  for (const t of TOWNS) {
    const made = addTown(p, t.at, t.name);
    made.id = t.id;
    made.town.description = t.about;
  }
  p.placement!.town = TOWNS[0]!.id;
  for (const [kind, name, ...turns] of WAYS)
    layRoute(
      p,
      kind,
      turns.slice(1).reduce((way, to) => [...way, ...lineTo(region, way.at(-1)!, to)], [turns[0]!]),
      name,
    );
  for (const x of PLACES) {
    namePlace(p, bx, x.at, x.name);
    Object.assign(
      region.places.find((y) => y.at === x.at)!,
      { description: x.about, landmark_range: x.seen ?? null },
    );
    setMark(bx, "places", x.name, x.mark);
    if (x.field) ((bx.world ??= {}).battlefields ??= {})[`place:${x.name}`] = x.field;
    bx.events!.push({ id: `at-${x.at}`, name: x.name, trigger: { on: "hex", at: x.at }, steps: x.steps });
  }
  for (const z of LANDS) tellOf(bx, z.id, { name: z.name, levels: z.levels, at: z.label });
  for (const [id, b] of Object.entries(BORDERS)) {
    const z = LANDS.find((x) => x.id === id)!;
    bx.events!.push({
      id: `border-${id}`,
      name: `Into ${z.name}`,
      trigger: { on: "hex", at: hexesOf(z.part) },
      steps: [flag(heardFlag(id)), { do: "text", title: b.title, text: b.text, pic: { scene: "lake_mark" } }],
    });
  }
  // Everybody knows the shore by the town, and that the old road used to go somewhere. The rest is for finding.
  const road = region.routes[0]!.path;
  chart(p, new Set([...hexesOf("1").filter((at) => hexesApart(at, TOWNS[0]!.at) <= 2), ...road.filter((at) => hexesApart(at, TOWNS[0]!.at) <= hexesApart(TOWNS[1]!.at, TOWNS[0]!.at))]), true);
}

function towns(p: P, doc: AdventureDocument, bx: Sidecar) {
  for (const [id, x] of Object.entries(READERS)) bx.npcs![id] = { name: x.name, portrait: { preset: x.preset }, room: x.room };
  for (const [i, t] of TOWNS.entries()) {
    const s = buildSettlement(doc, bx, t.id, { size: t.size, seed: 61 + i });
    const built = s.built!;
    // The builder's keepers stay behind their counters. Everybody who has something to say is in tales.ts.
    bx.events = bx.events!.filter((e) => !built.events.includes(e.id));
    const keepers = new Set(Object.values(s.services ?? {}).map((x) => x.keeper));
    for (const id of built.npcs) if (!keepers.has(id)) delete bx.npcs![id];
    s.built = { ...built, events: [], npcs: built.npcs.filter((id) => bx.npcs![id]), rumours: [] };
    const here = landOf(t.land).levels[1];
    s.rumours = RUMOURS[t.id]!.map((r) => (r.zone ? { ...r, danger: dangerOf(landOf(r.zone).levels[1], here) } : r));
  }
  bx.settlements!.tilt!.look = { ground: "swamp", features: ["market"], seed: 62 };
  bx.settlements!["nether-orrin"]!.look = { ground: "swamp", features: ["temple", "mill"], seed: 63 };
}

/** The land a site stands in. */
const landAt = (at: string): LakeLand => LANDS.find((z) => hexesOf(z.part).includes(at))!;

function site(p: P, doc: AdventureDocument, bx: Sidecar, foes: Foes, job: Omit<Job, "find"> & { find?: string }) {
  const id = job.site;
  const at = DOORS[id];
  const d = blankDungeon(id, job.name);
  d.description = job.about;
  p.dungeons.push(d);
  p.placement!.dungeons[id] = { at, charted: true, shown_when: shown(known(id)) };
  const { built } = buildSite(doc, bx, id, { ...job.plan, levels: landAt(at).levels, back: false }, foes);
  setMark(bx, "sites", id, job.mark);
  const [room] = Object.keys(bx.set_pieces!).filter((k) => k.startsWith(`${id}:`));
  const unsaid = new Set(Object.keys(job.rooms ?? {}));
  for (const l of d.levels)
    for (const a of l.areas) {
      const last = room === `${id}:${l.number}:${a.id}`;
      unsaid.delete(a.name);
      const words = last ? ([job.last.name, job.last.description] as const) : job.rooms?.[a.name];
      if (words) [a.name, a.description] = words;
      if (last && job.last.foes) a.encounter = enc(job.last.foes, { lair: true, seen: true });
      // Every site's best thing is a different one.
      if (last) for (const f of a.features) if (f.magic_item_ids.length) f.magic_item_ids = [job.last.prize];
      for (const f of a.features) {
        f.coins.gp = Math.floor(f.coins.gp * HOARD);
        f.coins.sp = Math.floor(f.coins.sp * HOARD);
        for (const v of f.valuables) v.value_gp = Math.max(1, Math.floor(v.value_gp * HOARD));
      }
    }
  if (unsaid.size) throw new Error(`${job.name} has no ${[...unsaid].join(" or ")} any more.`);
  if (job.last.field) bx.set_pieces![room!] = job.last.field;
  // Coming on it without having been told of it puts it on the map as well.
  bx.events!.push({
    id: `${id}-seen`,
    name: `${job.name}: come upon`,
    trigger: { on: "hex", at },
    conditions: [lacks(siteDone(id)), ...(id === "plug" ? [has(known(id))] : [])],
    steps: [flag(known(id)), { do: "text", title: job.name, text: job.about }],
  });
  if (id === "plug")
    // Until the wheels are shut there's no going near it.
    bx.events!.push({
      id: "plug-draught",
      name: "The Plug: too soon",
      trigger: { on: "hex", at },
      conditions: [lacks(known(id))],
      repeatable: true,
      steps: [
        read(
          "In the very middle of the lake lies a bronze disc as big as a market square. You can't get within a bowshot. The air is going in under it, all of it, and the mud, and one of your hats. Somewhere the wrights must have had a way to turn this off.",
        ),
      ],
    });
  if (!job.find) return;
  const r = readingOf(id)!;
  const wheel = r.id === "read-4";
  const won = bx.events!.find((e) => built.events.includes(e.id) && e.trigger.on === "area")!;
  // An event counts as played from its first step, so what it gives comes before any page a game can be left on.
  won.steps.push(
    { do: "add", key: leaves(r), by: 1 },
    note(
      wheel
        ? `${job.name} is shut.`
        : `The party has the brass leaf from ${job.name.replace(/^The /, "the ")}. ${READERS[r.npc]!.name} in ${TOWNS.find((t) => t.id === r.town)!.name} can read it, with one other from the same depth.`,
    ),
    { do: "text", title: job.last.name, text: job.find, pic: { scene: wheel ? "lake_wheel" : "lake_leaf" } },
  );
}

function bounty(p: P, bx: Sidecar, job: Job, a: NonNullable<Job["asked"]>) {
  const [asked, done, paid] = [`${job.site}.asked`, siteDone(job.site), `${job.site}.paid`];
  const { id, name, preset, room, label } = a.giver;
  bx.npcs![id] = { name, portrait: { preset }, room };
  const place = job.name.replace(/^The /, "the ");
  const accept = [flag(asked), flag(known(job.site)), note(`${name} asked the party to deal with ${place}.`, id), say(id, a.hint)];
  bx.events!.push({
    id: `${job.site}-job`,
    name: a.title,
    trigger: { on: "action", label, where: { town: a.town } },
    repeatable: true,
    steps: [
      {
        do: "if",
        when: [has(paid)],
        then: [say(id, a.thanks)],
        else: [
          {
            do: "if",
            when: [has(done)],
            then: [say(id, a.thanks), coins(a.gp), flag(asked), flag(paid)],
            else: [{ do: "if", when: [has(asked)], then: [say(id, a.hint)], else: [say(id, a.offer), ask(`There's ${a.gp} gold pieces in it.`, { "We'll do it.": accept, "Not yet.": [] }, id)] }],
          },
        ],
      },
    ],
  });
  p.quests.push(
    quest(
      job.site,
      a.title,
      asked,
      [
        ["win", `Win through to the last room of ${place}`, done],
        ["report", `Report to ${name}`, paid],
      ],
      0,
      { offer: `${name} asked the party to deal with ${place}.`, completion: a.thanks, speaker: name },
    ),
  );
}

/**
 * The first reading teaches the way to fourth level and the last the way to seventh, whichever depths they're of:
 * osrlib gives nobody two levels at once, so a party that began at the bottom would lose what it couldn't use.
 */
const READ = "lake.read";
const teach = (n: number): Step[] => Object.entries(TRAINING).map(([cls, amount]) => command({ command_type: "award_xp", character_id: `@class:${cls}`, amount: amount[n]! }));
const training = (n = READINGS.length - 1): Step[] => (n ? [{ do: "if", when: [{ flag: READ, at_least: n }], then: teach(n), else: training(n - 1) }] : teach(0));

function reading(bx: Sidecar, r: Reading) {
  const met = `${r.id}.met`;
  bx.events!.push({
    id: r.id,
    name: r.name,
    trigger: { on: "action", label: r.label, where: { town: r.town } },
    repeatable: true,
    // The same person hears of the leaves first, and of the wheels after.
    conditions: [...(r.id === "read-4" ? [has("read-3.done")] : []), ...(r.id === "read-3" ? [lacks("read-3.done")] : [])],
    steps: [
      {
        do: "if",
        when: [has(`${r.id}.done`)],
        then: [say(r.npc, r.onward)],
        else: [
          { do: "if", when: [lacks(met)], then: [...(r.hello ? [say(r.npc, r.hello)] : []), flag(met)] },
          {
            do: "if",
            when: [enough(r)],
            then: [
              ...r.read.map((text): Step => ({ do: "text", title: r.name, text, pic: { npc: r.npc } })),
              // Marked before it's paid, so that no save made in the middle of it can pay twice.
              flag(`${r.id}.done`),
              ...training(),
              { do: "add", key: READ, by: 1 },
              ...r.opens.filter((s) => s !== "plug").map((s) => flag(known(s))),
              // Every reading is needed for the way down, in whatever order they came.
              {
                do: "if",
                when: READINGS.map((x) => has(`${x.id}.done`)),
                then: [flag(known("plug")), note("All four readings say the same thing: shut the wheels, go down under the plug in the middle of the lake, and put what's there to bed.")],
              },
              ...r.hears.map((z) => flag(heardFlag(z))),
              say(r.npc, r.onward),
              note(r.onward, r.npc),
            ],
            else: [say(r.npc, r.wants), ...r.sites.map((s) => flag(known(s))), { do: "if", when: [lacks(`${r.id}.noted`)], then: [note(r.wants, r.npc), flag(`${r.id}.noted`)] }],
          },
        ],
      },
    ],
  });
}

function ending(p: P, bx: Sidecar) {
  const won = bx.events!.find((e) => bx.sites!.plug!.built.events.includes(e.id) && e.trigger.on === "area")!;
  // Asked again each time they come in until it's answered: a game can be left with the question still up.
  bx.events!.push({
    id: "plug-ending",
    name: "What becomes of the lake",
    trigger: won.trigger,
    conditions: [has(siteDone("plug")), lacks("lake.settled")],
    repeatable: true,
    steps: [
      ask(
        ENDING.ask,
        Object.fromEntries(
          ENDING.choices.map((c) => [
            c.label,
            [...c.text.map((text): Step => ({ do: "text", title: LAKE_NAME, text, pic: { scene: `lake_${c.id}` } })), note(c.note), { do: "flag", key: "lake.fate", value: c.id } as Step],
          ]),
        ),
      ),
      read(ENDING.over),
      flag("lake.settled"),
    ],
  });
  p.quests.unshift(
    quest(
      "lake",
      "Where the lake went",
      "lake.begun",
      [
        ...READINGS.map((r): [string, string, string] => [
          r.id,
          r.id === "read-4"
            ? "Shut the two wheels in the Deeps, and tell Miss Amory"
            : `Bring ${READERS[r.npc]!.name} in ${TOWNS.find((t) => t.id === r.town)!.name} two brass leaves from ${landOf(r.land).name.replace(/^The /, "the ")}`,
          `${r.id}.done`,
        ]),
        ["plug", "Go down under the plug, and settle what becomes of the lake", "lake.settled"],
      ],
      0,
      {
        offer: "Highwater wants its lake back.",
        completion: "And on the wall of the Gauge House, under three hundred years of HIGH, HIGH, HIGH, Old Pell writes the date, and your six names, and then goes to sharpen his pencil.",
        speaker: "Old Pell",
      },
      true,
    ),
  );
}
