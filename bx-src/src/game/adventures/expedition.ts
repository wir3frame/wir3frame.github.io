// Build a self-contained single-floor expedition with one charter and two optional jobs.
import { blankAdventure, customCopy, payloadOf, type Dir } from "../../editor/model";
import type { LevelSpec, QuestSpec } from "../../engine/bxapi";
import { emptySidecar } from "../../module/bxmod";
import type { Choice, Condition, LevelDressing, Step, Sidecar } from "../../module/sidecar";
import { cache, draw, enc, piece, trap, wandering, type Room, type Link } from "./dungeon-kit";

export type Sponsor = [id: string, name: string, preset: string, place: string, offer: string, hint: string, thanks: string];
export interface Job {
  // One job reveals a particular hidden cache, the other helps with the next expedition.
  boon: { reveal: string } | { supply: string } | { heal: number };
  title: string;
  patron: Sponsor;
  room: string;
  action: string;
  prompt: string;
  choices: [right: string, wrong: string];
  success: string;
  failure: string;
}
export interface Chamber {
  name: string;
  description: string;
  // One mark per ten-foot cell. Each prop goes in one of its four five-foot squares.
  plan: string;
  foes?: [string, number][];
  loot?: [weight: number, treasure: string, magic?: string, detail?: "hidden" | "trap"];
}
export interface Expedition {
  id: string;
  title: string;
  level: number;
  icon: string;
  town: string;
  intro: string;
  dungeon: string;
  style: LevelDressing["wallset"];
  lair: string;
  map: string[];
  paths: string;
  rooms: Record<string, Chamber>;
  patrol: [string, string, string][];
  boss: [template: string, name: string, intro: string];
  proof: string;
  patron: Sponsor;
  jobs: [Job, Job];
  gossip: string[];
}
type Template = Record<string, unknown>;
const narrative = (n: Record<string, string>) => ({
  refusal: "",
  success: "",
  fired: "",
  offer: "",
  progress: "",
  completion: "",
  failure: "",
  journal: "",
  guidance: "",
  speaker: "",
  ...n,
});
const flag = (key: string): Step => ({ do: "flag", key, value: true });
const has = (flag: string): Condition => ({ flag, set: true });
const lacks = (flag: string): Condition => ({ flag, set: true, not: true });
const say = (npc: string, text: string): Step => ({ do: "say", npc, text });
const note = (text: string): Step => ({ do: "journal", text });
const branch = (key: string, then: Step[], otherwise: Step[]): Step => ({ do: "if", when: [has(key)], then, else: otherwise });
const question = (npc: string, text: string, label: string, steps: Step[]): Step => ({
  do: "ask",
  npc,
  text,
  choices: [
    { label, steps },
    { label: "Not yet.", steps: [] },
  ],
});
const onFlag = (key: string) => ({ pattern: { pattern_type: "flag_set" as const, key, value: true }, conditions: [] });
const objective = (id: string, name: string, key: string) => ({ id, name, when: onFlag(key), hidden: false, reveal_when: null, narrative: null });
const slug = (s: string) =>
  s
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/-$/, "");

// Rooms sit on seven-cell centres. Only the named pairs are connected. A trailing
// '*' hides the first door of a shortcut, '+' marks a door, and '-' an open arch.
function floor(s: Expedition, l: LevelSpec, rooms: Record<string, Room>, bx: Sidecar) {
  const w = Math.max(...s.map.map((row) => row.length)) * 7,
    h = s.map.length * 7;
  const grid = Array.from({ length: h }, () => Array<string>(w).fill("."));
  const centres: Record<string, [number, number]> = {};
  const fields: Record<string, string[]> = {};
  s.map.forEach((line, j) =>
    [...line].forEach((letter, i) => {
      if (letter === ".") return;
      const plan = s.rooms[letter]!.plan.split("/");
      const width = plan[0]!.length,
        height = plan.length;
      const cx = i * 7 + 3,
        cy = j * 7 + 3;
      centres[letter] = [cx, cy];
      const field = Array.from({ length: height * 2 }, () => Array<string>(width * 2).fill("."));
      plan.forEach((row, y) => {
        if (row.length !== width) throw Error(letter + " has a ragged floor");
        [...row].forEach((mark, x) => {
          grid[cy + y - Math.floor(height / 2)]![cx + x - Math.floor(width / 2)] = letter;
          field[y * 2 + Number(y >= height / 2)]![x * 2 + Number(x >= width / 2)] = mark;
        });
      });
      field[1]![width] = "M";
      field[height * 2 - 2]![width] = "@";
      fields[letter] = field.map((row) => row.join(""));
    }),
  );
  const links: Link[] = [];
  for (const path of s.paths.split(" ")) {
    const [a, kind, b] = path;
    let [x, y] = centres[a!]!;
    const [u, v] = centres[b!]!;
    if ((x === u) === (y === v) || Math.abs(x - u) + Math.abs(y - v) !== 7) throw Error("Bad connection " + path);
    const dx = Math.sign(u - x),
      dy = Math.sign(v - y);
    const dir: Dir = dx === 1 ? "east" : dx === -1 ? "west" : dy === 1 ? "south" : "north";
    while (grid[y + dy]![x + dx] === a) {
      x += dx;
      y += dy;
    }
    links.push([x, y, dir, kind === "*" ? "secret" : kind === "+" ? "door" : "open"]);
    while (grid[y + dy]![x + dx] !== b) {
      x += dx;
      y += dy;
      grid[y]![x] = "#";
    }
    links.push([x, y, dir, "open"]);
  }
  const map = grid.map((row) => row.join(""));
  const dressing: LevelDressing = { wallset: s.style };
  const [x, y] = centres.A!;
  let last = y;
  while (grid[last + 1]?.[x] === "A") last++;
  l.entrance = [x, last];
  draw(l, map, rooms, links, dressing);
  bx.levels = { [`${s.id}:1`]: dressing };
  bx.set_pieces = {};
  for (const [letter, r] of Object.entries(rooms)) {
    bx.set_pieces[`${s.id}:1:${r.id}`] = piece(
      map,
      letter,
      links,
      r.name,
      fields[letter]!,
      letter === "A" ? { at: [x, last], side: "south" } : undefined,
    );
  }
}

export function buildExpedition(s: Expedition, gear: Template, base: Template, values: Map<string, number>) {
  const doc = blankAdventure(s.title),
    p = payloadOf(doc),
    bx = emptySidecar(s.title);
  const d = p.dungeons[0]!,
    l = d.levels[0]!;
  const budget = 2000 * 2 ** (s.level - 2);
  p.party = { min_level: s.level, max_level: s.level, min_size: 6, max_size: 6 };
  p.description = s.lair;
  p.hooks = [s.patron[4], ...s.jobs.map((j) => j.patron[4])];
  Object.assign(p.town, { name: s.town, description: s.intro, travel_turns: { [s.id]: 1 } });
  d.id = s.id;
  d.name = s.dungeon;
  d.description = s.lair;
  l.name = s.dungeon;
  l.description = s.lair;
  l.wandering = wandering(s.id + "-watch", s.dungeon, s.patrol.concat(s.patrol));
  l.wandering.interval_turns = 5;
  bx.ruleset = { combat_mode: "tactical", tactical_side_turns: "combatants" };
  bx.title = { subtitle: `Six level ${s.level} adventurers · One floor · Advance to level ${s.level + 1}`, icon: s.icon, credits: "Written for BX." };
  bx.start_text = s.intro + " " + s.patron[1] + " is waiting at " + s.patron[3] + ".";
  bx.rumours = s.gossip.map((text) => ({ text }));
  const boss = customCopy("monsters", doc, base, s.boss[1]);
  Object.assign(boss, { display_name: s.boss[1], display_name_plural: s.boss[1], intro: s.boss[2], player_intro: s.boss[2], family_id: base.family_id });
  const proof = customCopy("items", doc, gear, s.proof);
  Object.assign(proof, { display_name: s.proof, display_name_plural: s.proof, cost_gp: 0, lot_size: 1, capacity_coins: null, params: {} });
  const item_id = String(proof.id);
  const rooms: Record<string, Room> = {};
  const all = Object.values(s.rooms);
  const weight = all.reduce((n, r) => n + (r.loot?.[0] ?? 0), 0);
  const xp = all.flatMap((r) => r.foes ?? []).reduce((n, [id, count]) => n + count * Number(values.get(id === "boss" ? s.boss[0] : id)), 0);
  // 81% from the mapped haul and keyed foes, 18% from the charter, 7% per side job.
  const gold = Math.round(6 * budget * 0.81 - xp);
  if (!(gold > 0)) throw Error("Check monster ids and treasure budget for " + s.id);
  for (const [letter, c] of Object.entries(s.rooms)) {
    const r: Room = { name: c.name, id: slug(c.name), description: c.description };
    if (c.foes)
      r.encounter = enc(
        c.foes.map(([id, n]) => [id === "boss" ? String(boss.id) : id, n]),
        { seen: true, lair: true, aware: true },
      );
    if (c.loot) {
      const [share, name, magic, detail] = c.loot;
      const price = Math.round((gold * share) / weight);
      const n = Math.ceil(price / 3000),
        coins = (price % n) + Math.min(30, Math.floor(price / 12)) * n;
      r.features = [
        cache("hoard-" + letter.toLowerCase(), letter === "J" ? s.proof + " and the spoils of the lair." : "A cache of " + name.toLowerCase() + ".", {
          coins: { gp: coins },
          valuables: Array.from({ length: n }, () => ({
            id: "",
            name,
            kind: "gem" as const,
            value_gp: (price - coins) / n,
            phrase: "",
            weight_coins: 0,
          })),
          items: letter === "J" ? [item_id] : [],
          magic: magic ? [magic] : [],
          hidden: detail === "hidden",
          trap: detail === "trap" ? trap("treasure", "open", { damage: s.level < 4 ? "1d4" : "1d8", save: "paralysis" }, { chance: 4 }) : undefined,
        }),
      ];
    }
    rooms[letter] = r;
  }
  floor(s, l, rooms, bx);
  const events = bx.events!,
    npcs: NonNullable<Sidecar["npcs"]> = {};
  bx.npcs = npcs;
  const contact = (patron: Sponsor, steps: Step[]) => {
    const [id, name, preset, place] = patron;
    npcs[id] = { name, portrait: { preset } };
    events.push({ id, name, trigger: { on: "action", where: "town", label: `${name} · ${place}` }, repeatable: true, steps });
  };
  const quest = (id: string, title: string, patron: Sponsor, objectives: QuestSpec["objectives"], fraction: number) => {
    p.quests.push({
      id,
      name: title,
      activation: onFlag(id + ".accepted"),
      failure: null,
      objectives,
      completion: "all",
      concludes_adventure: id === "charter",
      wins_on: "completion",
      rewards: [{ command_type: "award_xp", source: null, character_id: "@party", amount: Math.round(budget * fraction) }],
      narrative: narrative({ speaker: patron[1], offer: patron[4], completion: patron[6] }),
    });
  };
  const [lead, name, , place, offer, hint, end] = s.patron;
  bx.dungeons = {
    [s.id]: {
      label: "Level " + s.level,
      opens_when: [has("charter.accepted")],
      done_when: [has("charter.done")],
      sealed: `Speak to ${name} at ${place}.`,
    },
  };
  p.triggers.push({
    id: "deposit",
    name: s.proof,
    when: { pattern_type: "town_entered", town_id: null },
    conditions: [{ condition_type: "has_item", item_id, consumes: false, negate: false }],
    repeatable: false,
    chance_in_six: null,
    consequences: [{ command_type: "set_flag", source: null, key: "proof.home", value: true }],
    narrative: narrative({ journal: `Deliver ${s.proof} to ${name} when ready to finish.` }),
  });
  quest(
    "charter",
    s.title,
    s.patron,
    [objective("recover", "Bring " + s.proof + " back to town", "proof.home"), objective("report", "Report to " + name, "charter.done")],
    0.18,
  );
  // Class schools pay out their share of the charter as training. The standard
  // elf, magic-user and dwarf XP intervals are 2, 1.25 and ~1.1 fighter intervals.
  const training: Step[] = (["elf", "magic_user", "dwarf"] as const).map((cls) => ({
    do: "referee",
    command: { command_type: "award_xp", character_id: "@class:" + cls, amount: budget * { elf: 1, magic_user: 0.25, dwarf: 0.1 }[cls] },
  }));
  contact(s.patron, [
    branch(
      "charter.accepted",
      [
        branch(
          "proof.home",
          [
            question(
              lead,
              "The guilds have set aside training for the company. Settle our account now? This ends the adventure, including any unfinished jobs.",
              "Finish the adventure",
              [
                say(lead, end),
                { do: "referee", command: { command_type: "remove_item", character_id: "@holder", item_id, quantity: 1 } },
                ...training,
                flag("charter.done"),
              ],
            ),
          ],
          [say(lead, hint)],
        ),
      ],
      [question(lead, offer, "Accept the charter", [flag("charter.accepted"), note(offer + " " + hint), say(lead, hint)])],
    ),
  ]);
  for (const job of s.jobs) {
    const [id, who, , , request, clue, thanks] = job.patron;
    const done = id + ".done",
      ready = id + ".ready",
      taken = id + ".accepted";
    quest(id, job.title, job.patron, [objective("return", job.action + " and report to " + who, done)], 0.07);
    contact(job.patron, [
      branch(
        done,
        [say(id, thanks)],
        [
          branch(
            ready,
            [flag(taken), say(id, thanks), flag(done)],
            [branch(taken, [say(id, clue)], [question(id, request, "Take the job", [flag(taken), note(request + " " + clue), say(id, clue)])])],
          ),
        ],
      ),
    ]);
    const boon = job.boon;
    const reward: Step = {
      do: "referee",
      command:
        "reveal" in boon
          ? {
              command_type: "set_hidden_state",
              dungeon_id: s.id,
              level_number: 1,
              feature_id: "hoard-" + boon.reveal.toLowerCase(),
              x: null,
              y: null,
              side: null,
              found: true,
            }
          : "supply" in boon
            ? { command_type: "grant_item", character_id: "@first", item_id: boon.supply, quantity: 1, spell_ids: [] }
            : { command_type: "heal_member", character_id: "@party", amount: boon.heal },
    };
    const approaches: Choice[] = [
      { label: job.choices[0], steps: [reward, flag(ready), { do: "text", text: job.success }, note(job.success + " Return to " + who + ".")] },
      { label: job.choices[1], steps: [{ do: "text", text: job.failure }] },
    ];
    if ((s.jobs.indexOf(job) + s.level) % 2) approaches.reverse();
    events.push({
      id: id + "-work",
      name: job.title,
      trigger: { on: "action", where: { dungeon: s.id, level: 1, area: rooms[job.room]!.id }, label: job.action },
      conditions: [lacks(ready)],
      repeatable: true,
      steps: [{ do: "ask", text: job.prompt, choices: [...approaches, { label: "Leave it alone", steps: [] }] }],
    });
  }
  events.push({
    id: "arrival",
    trigger: { on: "area", dungeon: s.id, level: 1, area: rooms.A!.id },
    steps: [{ do: "text", title: s.dungeon, text: s.lair }],
  });
  return { doc, bx };
}
